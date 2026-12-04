#!/usr/bin/env python3
"""Interactive, TLS-only smoke test for an isolated POP3 test mailbox."""

import email
import getpass
import poplib
import ssl
import sys
from contextlib import contextmanager

TEST_SUBJECT = "OpsFlow POP3 test"
MAX_TEST_BYTES = 64 * 1024


class CheckFailed(Exception):
    """A safe to report local validation failure."""


@contextmanager
def session(host, port, username, password):
    connection = poplib.POP3_SSL(
        host, port, timeout=15, context=ssl.create_default_context()
    )
    try:
        connection.user(username)
        connection.pass_(password)
        yield connection
    finally:
        try:
            connection.quit()
        except (OSError, poplib.error_proto):
            connection.close()


def one_message(connection):
    _, rows, _ = connection.uidl()
    if len(rows) != 1:
        raise CheckFailed("Use an isolated test mailbox with exactly one message.")
    row = rows[0].split()
    if len(row) != 2 or not row[0].isdigit():
        raise CheckFailed("Unexpected UIDL response; stop and check server support.")
    return int(row[0]), row[1]


def verify(host, port, username, password):
    with session(host, port, username, password) as connection:
        number, uid = one_message(connection)
        size_line = connection.list(number).split()
        if (
            len(size_line) != 3
            or not size_line[2].isdigit()
            or int(size_line[2]) > MAX_TEST_BYTES
        ):
            raise CheckFailed("Use a short synthetic message without attachments.")
        _, lines, _ = connection.retr(number)
        message = email.message_from_bytes(b"\r\n".join(lines))
        if message.get("Subject") != TEST_SUBJECT:
            raise CheckFailed("Test subject did not match; stop.")
    with session(host, port, username, password) as connection:
        _, current_uid = one_message(connection)
        if current_uid != uid:
            raise CheckFailed("UIDL changed between sessions; do not enable polling.")


def main():
    if not sys.stdin.isatty():
        print("Run interactively in an SSH terminal.", file=sys.stderr)
        return 2
    try:
        host = input("Test POP3 TLS hostname: ").strip()
        port = int(input("Implicit TLS port [995]: ").strip() or "995")
        username = input("Approved test mailbox username: ").strip()
        password = getpass.getpass("Approved test mailbox password: ")
        if not (host and username and password and 0 < port < 65536):
            raise CheckFailed("Provide a hostname, test credentials and a valid port.")
        verify(host, port, username, password)
    except CheckFailed as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        return 1
    except ssl.SSLCertVerificationError:
        print("FAIL: TLS certificate or hostname verification.", file=sys.stderr)
        return 1
    except poplib.error_proto:
        print("FAIL: POP3 command rejected. Check account, auth mode or UIDL support.", file=sys.stderr)
        return 1
    except OSError:
        print("FAIL: Connection, TLS or server response timeout.", file=sys.stderr)
        return 1
    except (ValueError, EOFError, KeyboardInterrupt):
        print("Stopped: invalid input or cancelled.", file=sys.stderr)
        return 2
    print("PASS: TLS verified, synthetic mail fetched, UIDL unchanged after reconnect.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
