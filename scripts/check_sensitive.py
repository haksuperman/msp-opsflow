#!/usr/bin/env python3
"""Check changes for values that must not reach this public repository.

The check never prints the matched text. It prints the rule name and where the
match is (file and line, commit message or PR text), because Actions logs of a
public repository are public too.

Modes (pick one):
  --staged              staged changes (pre-commit hook)
  --range BASE HEAD     lines added between BASE and HEAD, plus commit messages
  --tree                every tracked file in the working tree
  --history             every commit on every branch, plus commit messages

Extra text to check (any mode):
  --env-text NAME       check the text in environment variable NAME
                        (used for the pull request title and body)

Project-specific patterns (real Jira space keys, company names and so on) are
never stored in this repository. They are read, one regular expression per
line, from:
  - the environment variable OPSFLOW_SENSITIVE_PATTERNS (a GitHub Actions
    secret in CI), and
  - the file .secrets/sensitive-patterns.txt (ignored by Git) on a workstation.
Empty lines and lines starting with # are skipped.

A line that contains the marker `sensitive-scan: allow` is skipped. Use it only
for a synthetic value that a reviewer has checked.

Exit status: 0 clean, 1 findings, 2 usage or Git error.
"""

import argparse
import ipaddress
import os
import re
import subprocess
import sys

ALLOW_MARKER = "sensitive-scan: allow"
PATTERN_ENV = "OPSFLOW_SENSITIVE_PATTERNS"
PATTERN_FILE = os.path.join(".secrets", "sensitive-patterns.txt")

ALLOWED_EMAIL_DOMAINS = (
    "example.com",
    "example.org",
    "example.net",
    "anthropic.com",
    "users.noreply.github.com",
    "github.com",
)
ALLOWED_EMAIL_SUFFIXES = (".example", ".invalid", ".test", ".localhost")
ALLOWED_ATLASSIAN_SITES = {"example", "your-site", "your-domain", "yoursite", "mysite"}
ALLOWED_UUIDS = {"00000000-0000-0000-0000-000000000000"}

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)")
ATLASSIAN_RE = re.compile(r"\b([a-z0-9][a-z0-9-]*)\.atlassian\.net\b", re.IGNORECASE)
OCID_RE = re.compile(r"\bocid1\.[a-z0-9]+\.[a-z0-9-]*\.[a-z0-9-]*\.[a-z0-9]{20,}", re.IGNORECASE)
UUID_RE = re.compile(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", re.IGNORECASE)
IPV4_RE = re.compile(r"(?<![\d.])(\d{1,3}(?:\.\d{1,3}){3})(?![\d.])")
SLACK_WEBHOOK_RE = re.compile(r"hooks\.slack\.com/(?:services|workflows|triggers)/", re.IGNORECASE)
SLACK_ID_RE = re.compile(r"\b[CGDW][A-Z0-9]{8,10}\b")
PRIVATE_KEY_RE = re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")
BEARER_RE = re.compile(r"\b(?:Bearer|Basic)\s+[A-Za-z0-9+/=._-]{20,}")

ALLOWED_NETWORKS = [
    ipaddress.ip_network(n)
    for n in (
        "127.0.0.0/8",  # loopback
        "0.0.0.0/32",  # bind address
        "192.0.2.0/24",  # documentation (RFC 5737)
        "198.51.100.0/24",
        "203.0.113.0/24",
        "169.254.169.254/32",  # cloud metadata endpoint
        "255.255.255.0/24",  # netmasks
    )
]


def email_hit(line):
    for m in EMAIL_RE.finditer(line):
        domain = m.group(1).lower()
        if domain in ALLOWED_EMAIL_DOMAINS or domain.endswith(ALLOWED_EMAIL_SUFFIXES):
            continue
        return True
    return False


def atlassian_hit(line):
    return any(m.group(1).lower() not in ALLOWED_ATLASSIAN_SITES for m in ATLASSIAN_RE.finditer(line))


def uuid_hit(line):
    return any(m.group(0).lower() not in ALLOWED_UUIDS for m in UUID_RE.finditer(line))


def ipv4_hit(line):
    for m in IPV4_RE.finditer(line):
        try:
            addr = ipaddress.ip_address(m.group(1))
        except ValueError:
            continue  # not an address, for example a version number
        if any(addr in net for net in ALLOWED_NETWORKS):
            continue
        if str(addr).endswith(".0"):
            continue  # network address of a CIDR block, for example 10.0.0.0/16
        return True
    return False


def slack_id_hit(line):
    # Slack channel IDs start with C, G, D or W and mix capital letters and digits.
    return any(re.search(r"\d", m.group(0)[1:]) and re.search(r"[A-Z]", m.group(0)[1:])
               for m in SLACK_ID_RE.finditer(line))


BUILTIN_RULES = [
    ("email address", email_hit),
    ("Atlassian site address", atlassian_hit),
    ("OCI OCID", lambda s: bool(OCID_RE.search(s))),
    ("UUID (cloudId or other ID)", uuid_hit),
    ("IPv4 address", ipv4_hit),
    ("Slack webhook URL", lambda s: bool(SLACK_WEBHOOK_RE.search(s))),
    ("Slack channel ID", slack_id_hit),
    ("private key", lambda s: bool(PRIVATE_KEY_RE.search(s))),
    ("Authorization header value", lambda s: bool(BEARER_RE.search(s))),
]


def load_custom_rules():
    raw = []
    env = os.environ.get(PATTERN_ENV, "")
    raw.extend(env.splitlines())
    if os.path.isfile(PATTERN_FILE):
        with open(PATTERN_FILE, encoding="utf-8") as fh:
            raw.extend(fh.read().splitlines())
    rules = []
    for i, pat in enumerate(p.strip() for p in raw):
        if not pat or pat.startswith("#"):
            continue
        try:
            rx = re.compile(pat)
        except re.error:
            print(f"error: custom pattern #{len(rules) + 1} is not a valid regular expression", file=sys.stderr)
            sys.exit(2)
        rules.append((f"custom pattern #{len(rules) + 1}", lambda s, rx=rx: bool(rx.search(s))))
    return rules


def git(*args):
    try:
        out = subprocess.run(["git", *args], check=True, capture_output=True)
    except subprocess.CalledProcessError as exc:
        print(f"error: git {' '.join(args)} failed: {exc.stderr.decode(errors='replace').strip()}", file=sys.stderr)
        sys.exit(2)
    return out.stdout.decode("utf-8", errors="replace")


def diff_lines(diff_text, label_prefix=""):
    """Yield (location, text) for each added line of a unified diff with -U0."""
    path = None
    lineno = 0
    for line in diff_text.splitlines():
        if line.startswith("commit "):
            label_prefix = f"commit {line.split()[1][:12]} "
        elif line.startswith("+++ "):
            path = line[6:] if line.startswith("+++ b/") else None
        elif line.startswith("@@"):
            m = re.search(r"\+(\d+)", line)
            lineno = int(m.group(1)) if m else 0
        elif line.startswith("+") and path:
            yield f"{label_prefix}{path}:{lineno}", line[1:]
            lineno += 1


def message_lines(rev_range_args):
    out = git("log", "--format=%x00%H%n%B", *rev_range_args)
    for block in out.split("\x00"):
        if not block.strip():
            continue
        sha, _, body = block.partition("\n")
        for n, text in enumerate(body.splitlines(), 1):
            yield f"commit message {sha[:12]} line {n}", text


def tree_lines():
    for path in git("ls-files", "-z").split("\0"):
        if not path or not os.path.isfile(path):
            continue
        with open(path, "rb") as fh:
            data = fh.read()
        if b"\0" in data[:8000]:
            continue  # binary file
        for n, text in enumerate(data.decode("utf-8", errors="replace").splitlines(), 1):
            yield f"{path}:{n}", text


def collect(args):
    if args.staged:
        yield from diff_lines(git("diff", "--cached", "-U0", "--no-color", "--no-ext-diff"))
    elif args.range:
        base, head = args.range
        yield from diff_lines(git("diff", "-U0", "--no-color", "--no-ext-diff", f"{base}...{head}"))
        yield from message_lines([f"{base}..{head}"])
    elif args.tree:
        yield from tree_lines()
    elif args.history:
        yield from diff_lines(git("log", "--all", "-p", "-U0", "--no-color", "--no-ext-diff", "--format=commit %H"))
        yield from message_lines(["--all"])
    for name in args.env_text or []:
        for n, text in enumerate(os.environ.get(name, "").splitlines(), 1):
            yield f"{name} line {n}", text


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--staged", action="store_true")
    mode.add_argument("--range", nargs=2, metavar=("BASE", "HEAD"))
    mode.add_argument("--tree", action="store_true")
    mode.add_argument("--history", action="store_true")
    parser.add_argument("--env-text", action="append", metavar="NAME")
    parser.add_argument("--require-custom", action="store_true", help="fail when no project-specific pattern is set")
    args = parser.parse_args()
    if not (args.staged or args.range or args.tree or args.history or args.env_text):
        parser.error("choose --staged, --range, --tree, --history or --env-text")

    custom = load_custom_rules()
    if not custom:
        msg = f"no project-specific patterns: set {PATTERN_ENV} (Actions secret SENSITIVE_PATTERNS) or {PATTERN_FILE}"
        if args.require_custom:
            print(f"error: {msg}", file=sys.stderr)
            return 2
        print(f"warning: {msg}; only the built-in rules ran", file=sys.stderr)
    rules = BUILTIN_RULES + custom

    findings = 0
    for location, text in collect(args):
        if ALLOW_MARKER in text:
            continue
        for name, hit in rules:
            if hit(text):
                findings += 1
                print(f"FOUND {name}: {location}")
    if findings:
        print(f"\n{findings} finding(s). The matched text is not printed. Open each location, replace the value "
              "with a <PLACEHOLDER>, and amend the commit or pull request text.")
        return 1
    print(f"Sensitive value check passed ({len(BUILTIN_RULES)} built-in rules, {len(custom)} project-specific patterns).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
