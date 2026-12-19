#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""OpsFlow 로그인 계정 파일 관리(Phase 5F, 5F.2.6).

사용자 파일(파일럿: <PILOT_DIR>/intake-web/auth/users)에 계정을 추가·변경·삭제한다.
비밀번호는 화면에 보이지 않게 입력받고, PBKDF2-SHA256 해시만 저장한다.
로그인 처리(deploy/nginx/njs/opsflow-auth.js)가 같은 형식을 읽는다.

  sudo python3 opsflow-passwd.py set    <사용자 파일>          계정 추가 또는 비밀번호 변경(ID와 비밀번호를 물어봄)
  sudo python3 opsflow-passwd.py delete <사용자 파일> <로그인 ID>
  sudo python3 opsflow-passwd.py list   <사용자 파일>          로그인 ID만 보여 줌

Python 3.6 이상(Oracle Linux 기본 python3)에서 표준 라이브러리만 쓴다.
"""
import base64
import getpass
import hashlib
import os
import re
import secrets
import sys
import tempfile

LOGIN_RE = re.compile(r"^[A-Za-z0-9._@-]{2,64}$")
ITERATIONS = 600000
MIN_PASSWORD = 10


def fail(msg):
    sys.stderr.write("오류: " + msg + "\n")
    sys.exit(1)


def read_lines(path):
    if os.path.isdir(path):
        fail(path + " 가 폴더입니다. 사용자 파일 경로를 주세요.")
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return [line.rstrip("\n") for line in f if line.strip()]


def write_lines(path, lines):
    folder = os.path.dirname(os.path.abspath(path))
    if not os.path.isdir(folder):
        fail(folder + " 폴더가 없습니다.")
    fd, tmp = tempfile.mkstemp(dir=folder, prefix=".users-")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write("".join(line + "\n" for line in lines))
    os.chmod(tmp, 0o644)
    os.replace(tmp, path)


def make_hash(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS)
    return "pbkdf2_sha256${}${}${}".format(
        ITERATIONS, base64.b64encode(salt).decode(), base64.b64encode(digest).decode())


def login_of(line):
    return line.split(":", 1)[0]


def cmd_set(path):
    lines = read_lines(path)
    login = input("login: ").strip()
    if not LOGIN_RE.match(login):
        fail("로그인 ID는 영문자, 숫자, . _ @ - 만 쓰고 2~64자여야 합니다.")
    password = getpass.getpass("password: ")
    if len(password) < MIN_PASSWORD:
        fail("비밀번호는 {}자 이상이어야 합니다.".format(MIN_PASSWORD))
    if len(password) > 256:
        fail("비밀번호는 256자 이하여야 합니다.")
    if getpass.getpass("password again: ") != password:
        fail("두 비밀번호가 다릅니다.")
    existed = any(login_of(line) == login for line in lines)
    lines = [line for line in lines if login_of(line) != login]
    lines.append(login + ":" + make_hash(password))
    write_lines(path, lines)
    print(("changed: " if existed else "added: ") + login)


def cmd_delete(path, login):
    lines = read_lines(path)
    kept = [line for line in lines if login_of(line) != login]
    if len(kept) == len(lines):
        fail(login + " 계정이 없습니다.")
    write_lines(path, kept)
    print("deleted: " + login)


def cmd_list(path):
    for line in read_lines(path):
        print(login_of(line))


def main(argv):
    if len(argv) == 3 and argv[1] == "set":
        cmd_set(argv[2])
    elif len(argv) == 4 and argv[1] == "delete":
        cmd_delete(argv[2], argv[3])
    elif len(argv) == 3 and argv[1] == "list":
        cmd_list(argv[2])
    else:
        sys.stderr.write(__doc__)
        sys.exit(2)


if __name__ == "__main__":
    main(sys.argv)
