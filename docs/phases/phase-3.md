# Phase 3 guide: web entry and sign-in

[English](#phase-3-guide-web-entry-and-sign-in) · [한국어](#한국어) · [All phases](README.md)

## Scope

- **What you build:** one nginx entry, `frontend`, that serves the intake web (`/`), the settings page (`/admin/`) and the guides (`/help/`) behind one sign-in, and the container `backend` ([`services/backend/`](../../services/backend/), Node.js) that the settings page talks to.
- **When to do it:** after Phase 2B and before Phase 4A. The intake web of Phase 4 and the settings page of [Phase 6](phase-6.md) are served through this entry.
- Requirements: AD-01 to AD-10 in [5. Admin page](../requirements.md#5-admin-page) and MB-01 to MB-06 in [6. Sign-in and members](../requirements.md#6-sign-in-and-members).
- **Everyone who uses OpsFlow needs an account** in the sign-in file (3.3); one shared team account is enough. The intake APIs do not check `opsflow_member`.

## Before you start

- [Phase 1C](phase-1c.md) is complete: the role `opsflow_backend` and all tables exist.
- [Phase 2B](phase-2b.md) values: cloud ID, project key, issue type ID, customer field ID and the service account.
- A VM shell in `<OPS_DIR>`, with the repository at `~/opsflow-repo` (`git -C ~/opsflow-repo pull --ff-only` for the latest version).

> **Placeholder** `<OPS_DIR>`: the folder of the Compose project ([Phase 1C, step 1C.1](phase-1c.md)).

## Workflow at a glance

Browser → `frontend` nginx (`127.0.0.1:8080`, one sign-in page `/login/` and one session cookie for every page) → `/api/backend/` with `X-OpsFlow-User` and the shared key → container `backend` (`backend:8090` on the Docker network, no port on the VM) → PostgreSQL as `opsflow_backend`, Slack `chat.postMessage` for test messages, Jira create metadata for the Customer options. The intake APIs go from the same nginx to n8n.

## Steps

### 3.1 Add the backend key to `.env`

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** add the key that nginx and `backend` share, the key that nginx sends to the n8n intake webhooks, and an empty Jira link line (filled in step 4B.9), without printing them.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo grep -q '^OPSFLOW_BACKEND_KEY=' .env || printf 'OPSFLOW_BACKEND_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -q '^OPSFLOW_INTAKE_WEBHOOK_KEY=' .env || printf 'OPSFLOW_INTAKE_WEBHOOK_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -q '^OPSFLOW_JIRA_BROWSE_BASE=' .env || echo 'OPSFLOW_JIRA_BROWSE_BASE=' | sudo tee -a .env >/dev/null
  sudo grep -o '^OPSFLOW_BACKEND_KEY=\|^OPSFLOW_BACKEND_DB_PASSWORD=\|^OPSFLOW_INTAKE_WEBHOOK_KEY=\|^OPSFLOW_JIRA_BROWSE_BASE=' .env | sort | uniq -c
  ```

- **Success:** four lines, each starting with `1`.
- **If it fails:** `OPSFLOW_BACKEND_DB_PASSWORD` missing: do [Phase 1C, step 1C.6](phase-1c.md#1c6-create-the-database-role-for-backend). A count of `2`: the key is in `.env` twice; delete one line with `sudo nano .env`.

### 3.2 Register the first admin

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** add yourself as the first admin member and record that in `admin_audit`. Only this first member is added with `psql`; add later members on the settings page (6.2).
- **Paste:**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 <<'SQL'
  INSERT INTO opsflow_member (login, role, display_name) VALUES ('<ADMIN_LOGIN>', 'admin', '<ADMIN_DISPLAY_NAME>');
  INSERT INTO admin_audit (actor, action, target, after, reason)
    VALUES ('<ADMIN_LOGIN>', 'member.bootstrap', '<ADMIN_LOGIN>', '{"role": "admin"}', '첫 관리자 등록(psql)');
  SELECT login, role, enabled FROM opsflow_member;
  SQL
  ```

- **Success:** `INSERT 0 1` twice, then `<ADMIN_LOGIN> | admin | t`.
- **If it fails:** `relation "opsflow_member" does not exist`: do [Phase 1C, step 1C.7](phase-1c.md#1c7-create-every-table). `violates check constraint "opsflow_member_login_check"`: the login may use only letters, digits, `.`, `_`, `@` and `-`, 2 to 64 characters.

> **Placeholders**
> - `<ADMIN_LOGIN>`: the sign-in ID you will use in OpsFlow, for example your company account name without the domain. It must be exactly the user name you create in step 3.3.
> - `<ADMIN_DISPLAY_NAME>`: the name shown at the top of the page. It stays in the private database only.

### 3.3 Create the sign-in account and session key

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** add the session key `OPSFLOW_SESSION_SECRET` to `.env` (it signs the sign-in cookie), create the folder `frontend/auth/` and add the first account to its file `users` with the repository script. The script asks for the login and the password twice without echo and stores only a PBKDF2-SHA256 hash. One shared team account is fine (see *Notes*); add more accounts the same way.
- **Paste:**

  ```bash
  sudo grep -q '^OPSFLOW_SESSION_SECRET=' .env || printf 'OPSFLOW_SESSION_SECRET=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_SESSION_SECRET=' .env
  sudo mkdir -p frontend/auth
  sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py set frontend/auth/users
  sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py list frontend/auth/users
  ls -l frontend/auth/users
  ```

- **Success:** `grep -c` prints `1`; the script prints `added: <ADMIN_LOGIN>`; `list` shows the login; `ls -l` starts with `-rw-r--r--` (a file, not a directory).
- **If it fails:** `비밀번호는 10자 이상이어야 합니다`: use a longer password. `… 가 폴더입니다`: an earlier start created a directory named `users`; `sudo rmdir frontend/auth/users` and run the `set` line again. `python3: command not found`: install it with `sudo dnf install -y python3`.
- **Notes:** the login must be exactly the `opsflow_member.login` of step 3.2 (case counts). Change a password with the same `set` line; remove an account with `sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py delete frontend/auth/users <LOGIN>`. Both take effect on the next request without a restart, and the old sign-in of that account stops working at once. `<OPS_DIR>` is readable only by its owner, so mode `644` does not expose the hashes to other VM users; the container's nginx user needs to read the file.

### 3.4 Put the backend values in `.env`

`backend` needs a read-only Jira token for the Customer options and a Slack bot token for test messages and names. n8n keeps its own credentials; the values here are only for `backend`.

- **Where:** Atlassian Administration, Slack app settings, then VM shell in `<OPS_DIR>`.
- **Do:**
  1. In Atlassian Administration → **Directory** → **Service accounts** → `opsflow-bot` → **Create credentials**, create an API token named `opsflow-backend-read`, app Jira, classic scope `read:jira-work` only, with an expiry date you will track ([Phase 2B, step 2B.7](phase-2b.md#2b7-create-the-service-account-and-its-api-tokens)). It is shown once, so copy it now.
  2. If the Slack app exists already, copy its **Bot User OAuth Token** (`xoxb-…`) from **OAuth & Permissions**. If not, press Enter at the Slack question; step 6.1 adds it.
  3. Paste the block. Each `read` asks for one value; tokens are not shown.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  put() { sudo sed -i "/^$1=/d" .env; printf '%s=%s\n' "$1" "$2" | sudo tee -a .env >/dev/null; }
  read -r -s -p 'Slack bot token: ' v; echo; put OPSFLOW_SLACK_BOT_TOKEN "$v"
  read -r -s -p 'Jira read token: ' v; echo; put OPSFLOW_JIRA_API_TOKEN "$v"
  read -r -p 'Jira API base (https://api.atlassian.com/ex/jira/...): ' v; put OPSFLOW_JIRA_API_BASE "$v"
  read -r -p 'service account email: ' v; put OPSFLOW_JIRA_EMAIL "$v"
  read -r -p 'project key: ' v; put OPSFLOW_JIRA_PROJECT_KEY "$v"
  read -r -p 'issue type ID: ' v; put OPSFLOW_JIRA_ISSUE_TYPE_ID "$v"
  read -r -p 'customer field ID (customfield_...): ' v; put OPSFLOW_JIRA_CUSTOMER_FIELD "$v"
  unset v; unset -f put
  sudo grep -o '^OPSFLOW_SLACK_BOT_TOKEN=\|^OPSFLOW_JIRA_[A-Z_]*=' .env | sort | uniq -c
  ```

- **Success:** eight lines, each starting with `1`: the seven keys above and `OPSFLOW_JIRA_BROWSE_BASE=` of step 3.1. Values are not printed.
- **If it fails:** a wrong value: run the block again; it replaces the old line.

> **Placeholders**
> - *Jira API base*: `https://api.atlassian.com/ex/jira/<CLOUD_ID>` ([Phase 2B, step 2B.5](phase-2b.md#2b5-find-the-cloud-id)).
> - *service account email*: the whole email of `opsflow-bot` on its service account page ([Phase 2B, step 2B.7](phase-2b.md#2b7-create-the-service-account-and-its-api-tokens)).
> - *project key*, *issue type ID*, *customer field ID*: [Phase 2B, step 2B.4](phase-2b.md#2b4-read-create-metadata-and-note-the-ids), the same values the draft API uses.

### 3.5 Start `backend`

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** copy the server code and the Compose override (it adds `frontend` and `backend` to the project), then build and start the container.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose config --services
  sudo docker compose up -d --build backend
  sleep 5; sudo docker compose ps backend
  sudo docker compose exec backend wget -qO- http://127.0.0.1:8090/healthz; echo
  sudo docker compose logs --tail 5 backend
  ```

- **Success:** `config --services` lists `postgres`, `n8n`, `backend` and `frontend`; `backend` is `Up` (later `healthy`); `healthz` prints `{"status":"ok"}`; the log shows `opsflow-backend listening on 8090`.
- **If it fails:**
  - `… is required`: that key is missing from `.env` (3.1 or 3.3). Every `docker compose` command reads the whole override, so fix this first.
  - `npm error` during the build: the VM cannot reach `registry.npmjs.org`; check outbound HTTPS from the VM.
  - `{"status":"db_unavailable"}` or `password authentication failed` in the log: `OPSFLOW_BACKEND_DB_PASSWORD` differs from the password of the role; see [Phase 1C, step 1C.6](phase-1c.md#1c6-create-the-database-role-for-backend).

### 3.6 Serve every page from one entry

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** copy the intake web, the sign-in page, the settings page, the guides and the nginx files, then start `frontend`. The files must exist before the container starts, because Docker creates an empty folder for a missing file. Run the same block again to update any page later.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo mkdir -p frontend/html/help frontend/admin frontend/login frontend/njs frontend/templates
  sudo cp -r ~/opsflow-repo/web/intake/. frontend/html/
  sudo rm -rf frontend/html/README.md frontend/html/vendor-src
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo cp ~/opsflow-repo/docs/user-manual.md frontend/html/help/user-manual.md
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo cp ~/opsflow-repo/deploy/nginx/njs/opsflow-auth.js frontend/njs/
  sudo cp ~/opsflow-repo/deploy/nginx/nginx.conf frontend/nginx.conf
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  ls -ld frontend/nginx.conf frontend/auth/users
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 3; sudo docker compose ps frontend
  sudo ss -ltnp | grep ':8080'
  ```

- **Success:** both `ls -ld` lines start with `-` (files); `frontend` is `Up`; the only listener is `127.0.0.1:8080`.
- **If it fails:**
  - `frontend` restarts and `sudo docker compose logs --tail 20 frontend` shows `Is a directory`: the container started before the file was copied. `sudo docker compose stop frontend`, `sudo rmdir` that path, and run the block again.
  - `dlopen() … ngx_http_js_module.so failed`: the image is not the official `nginx:stable-alpine`; keep the image of the override.

### 3.7 Check sign-in and headers through nginx

- **Where:** VM shell.
- **Do:** sign in with curl like the browser does (a cookie file in `/tmp`, deleted at the end) and check every door. The script asks for the login and password.
- **Paste:**

  ```bash
  h=http://127.0.0.1:8080; j=$(mktemp)
  for x in / /admin/ /assets/app.js /api/backend/v1/me /login/; do printf 'no login %s ' "$x"; curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "$h$x"; done
  read -r -p 'login: ' u; read -r -s -p 'password: ' p; echo
  printf 'wrong password '; curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' -d "{\"login\":\"$u\",\"password\":\"not-the-password\"}" "$h/auth/login"
  printf 'sign in '; printf '{"login":"%s","password":"%s"}' "$u" "$p" | curl -s -o /dev/null -c "$j" -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' --data-binary @- "$h/auth/login"
  unset p
  for x in / /admin/ /admin/assets/app.js; do printf '%s ' "$x"; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h$x"; done
  curl -s -b "$j" -w ' HTTP %{http_code}\n' "$h/api/backend/v1/me"
  curl -s -b "$j" -w ' HTTP %{http_code}\n' -H 'X-OpsFlow-User: not-registered' "$h/api/backend/v1/me"
  curl -s -o /dev/null -b "$j" -w 'overview %{http_code}\n' "$h/api/backend/v1/overview"
  curl -s -b "$j" "$h/api/backend/v1/overview" | grep -o '"jira_error":"[^"]*"'
  curl -s -o /dev/null -b "$j" -w 'help %{http_code}\n' "$h/help/user-manual.md"
  curl -s -o /dev/null -b "$j" -w 'POST: %{http_code}\n' -X POST "$h/api/backend/v1/me"
  for x in /rest/login /webhook-test/x /admin/x; do printf '%s ' "$x"; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h$x"; done
  printf 'sign out '; curl -s -o /dev/null -b "$j" -c "$j" -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' "$h/auth/logout"
  printf 'after sign out '; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h/api/backend/v1/me"
  rm -f "$j"; unset u j
  ```

- **Success:** without sign-in `/` is `302 …/login/`, `/admin/` is `302 …/login/?next=/admin/`, `/assets/app.js` and `/api/backend/v1/me` are `401`, `/login/` is `200`; `wrong password 401`; `sign in 200`; the three pages `200`; both `/me` calls return your own `"status":"ok"` body with `"role":"admin"` and `HTTP 200` (nginx replaces the header sent by curl); `overview 200`; `"jira_error":""`; `help 200`; `POST: 403`; the three other paths `404`; `sign out 200`; `after sign out 401`.
- **If it fails:**
  - `sign in 500`: `sudo docker compose logs --tail 20 frontend` names the cause (`OPSFLOW_SESSION_SECRET is missing…` or `cannot read /etc/nginx/opsflow/users`).
  - `sign in 401` with the right password: the login differs from the line in `users` (case counts). `400`: the password contains `"` or `\`, which this line does not escape; check in the browser. `429`: more than ten attempts in a minute; wait a minute.
  - `/me` `502`: `backend` is not running. `403` with `not_registered`: the login in `users` and `opsflow_member.login` differ. `403` with `bad_key`: recreate both with `sudo docker compose up -d --force-recreate frontend backend`.
  - `"jira_error":"Jira HTTP 401"`: the email or token of 3.4 is wrong. `"고객사 필드를 찾지 못했습니다."`: the customer field ID is wrong. Run 3.4 again, then `sudo docker compose up -d backend`.

### Sign-in helper for curl checks

Later phases check APIs through the entry with `-b "$j"`. Run this first in the same shell; it keeps the sign-in in the cookie file `$j`. Remove it afterwards with `rm -f "$j"`.

- **Paste:**

  ```bash
  h=http://127.0.0.1:8080; j=$(mktemp)
  read -r -p 'login: ' u; read -r -s -p 'password: ' p; echo
  printf '{"login":"%s","password":"%s"}' "$u" "$p" | curl -s -o /dev/null -c "$j" -w 'sign in %{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' --data-binary @- "$h/auth/login"
  unset p u
  ```

- **Success:** `sign in 200`.
- **If it fails:** see 3.7. After [Phase 8](phase-8.md) the entry no longer listens on `127.0.0.1`; use `h=https://<GATEWAY_HOST>` instead.

> **Placeholder** `<GATEWAY_HOST>`: the public host name chosen in [Phase 8](phase-8.md).

### 3.8 Read the settings page

- **Where:** Tabby *Private VM* profile, then the Windows browser.
- **Do:**
  1. In Tabby → *Private VM* profile → **Ports**, add a *Local* forward `<INTAKE_LOCAL_PORT>` → `127.0.0.1:8080` and reconnect ([Phase 1B, step 1B.8](phase-1b.md#1b8-save-the-connection-in-tabby)).
  2. Open `http://localhost:<INTAKE_LOCAL_PORT>/admin/` and sign in with the account of step 3.3.
  3. Read the sections from top to bottom, click the *OpsFlow* logo, then the gear icon, **사용자 가이드** and **관리자 가이드**, and finally the account name → **로그아웃**.
- **Success:** **고객사 연결** lists every Jira Customer option (*채널 없음* until step 6.1); **알림 설정** shows three switches with *기본 적용* and the Jira link address; **휴무일**, **회원** and **변경 기록** open. The logo opens the intake web without asking again, both guides open, and **로그아웃** returns to the sign-in page with *로그아웃했습니다.*
- **If it fails:** a yellow note *Jira 고객사 선택지를 읽지 못해…*: see `jira_error` in 3.7. *현황을 불러오지 못했습니다*: `backend` is not running. *접근 권한 없음*: the login is not in `opsflow_member` (3.2). *가이드를 불러오지 못했습니다(HTTP 404)*: the manuals were not copied (3.6). A sign-in lasts 12 hours; after that the page asks again.

> **Placeholder** `<INTAKE_LOCAL_PORT>`: any free port on your PC, the same one as in [Phase 4B, step 4B.10](phase-4b.md#4b10-submit-from-the-browser).

## Exit check

- Without sign-in every page goes to the sign-in page and the APIs answer `401`; one sign-in opens the intake web, the settings page and the guides.
- A signed-in login that is not in `opsflow_member` gets `403`; your login gets `200` with the `admin` role; a user header sent by the client is ignored.
- `frontend` is the only listener, on `127.0.0.1:8080`; `backend` is `healthy`.
## Notes

- **Guides:** `/help/` draws the Korean part of the two manuals. Edit `docs/user-manual.md` and `docs/operations-runbook.md`, not the page. A list whose items start with **화면:**, **할 일:**, **붙여 넣을 내용:**, **성공 시:** or **실패 시 확인:** becomes a step box, `<details>` becomes a fold, and 「제목」 links to that heading. Links to other repository documents, such as these phase guides, are drawn as plain text, because the build steps stay on GitHub. The settings page links to headings, so when you rename one, search `web/` for the old address.
- **Look:** the settings page uses the intake web's colours, font (from `/assets/fonts/`) and top bar. The values are copied into `web/admin/assets/app.css`; change both files together.
- **Sign-in:** nginx checks the password itself with njs. Passwords are stored only as PBKDF2-SHA256 hashes. The cookie is HttpOnly and SameSite=Strict, lasts 12 hours and is signed with the account's hash, so a password change or a removed account ends the sign-in at once. Ten attempts per minute per address.
- **One shared team account:** create one account in `users` and one `opsflow_member` row (role `admin` or `operator`). The change record then shows the shared login, not the person, so write a clear *사유*. Separate accounts can be added later.
- **HTTPS before a wider network:** on `127.0.0.1` the entry is reached only through SSH forwarding. Before opening it to a network, put HTTPS in front ([Phase 8](phase-8.md)).
- **Why `backend` is code and not an n8n workflow:** settings change often, and plain code can be tested (`npm test`) and updated with a rebuild. The briefing, the check and the intake APIs stay in n8n.
- **Roles:** `admin` (everything, including members), `operator` (customer channels, owners, per-customer switches, intake), `engineer` (intake; settings read only), `viewer` (settings read only; no intake).
- **Separate database role:** `opsflow_backend` gets only the rights that the migrations grant; for example it cannot read mail records. `opsflow_n8n` owns every table, so a person with the VM shell can change anything; the change record covers changes made on the settings page.
- **If the settings page is down:** set customer routes and owners with `psql` ([Phase 5A, step 5A.5](phase-5a.md), [Phase 5C, step 5C.3](phase-5c.md#5c3-set-each-customers-owners)).
- **Single sign-on later:** only the entry changes. A proxy in front of `frontend` sets `X-OpsFlow-User` to the SSO user ID, and `opsflow_member.login` is updated to that ID.

## 한국어

### 범위

- **만드는 것:** 접수 웹(`/`), 설정 화면(`/admin/`), 가이드(`/help/`)를 로그인 하나로 여는 nginx 입구 `frontend`와, 설정 화면이 부르는 `backend` 컨테이너([`services/backend/`](../../services/backend/), Node.js).
- **하는 때:** Phase 2B 다음, Phase 4A 전에 합니다. Phase 4의 접수 웹과 [Phase 6](phase-6.md#한국어)의 설정 화면이 이 입구로 열립니다.
- 요구사항: [5. 관리자 페이지](../requirements.md#5-관리자-페이지)의 AD-01~10과 [6. 로그인과 회원](../requirements.md#6-로그인과-회원)의 MB-01~06.
- **OpsFlow를 쓰는 사람은 모두 로그인 파일(3.3)의 계정이 필요합니다.** 팀 공용 계정 하나로도 됩니다. 접수 API는 `opsflow_member`를 확인하지 않습니다.

### 시작 전에

- [Phase 1C](phase-1c.md#한국어)를 마쳐 `opsflow_backend` 계정과 모든 테이블이 있습니다.
- [Phase 2B](phase-2b.md#한국어)의 값: cloud ID, 프로젝트 키, 이슈 유형 ID, 고객사 필드 ID, 서비스 계정.
- `<OPS_DIR>`의 VM 셸과 `~/opsflow-repo`의 저장소(최신으로 받기: `git -C ~/opsflow-repo pull --ff-only`).

> **참고** `<OPS_DIR>`: Compose 프로젝트 폴더([Phase 1C의 1C.1](phase-1c.md#한국어)).

### 워크플로 한눈에 보기

브라우저 → `frontend` nginx(`127.0.0.1:8080`, 로그인 페이지 `/login/`과 모든 화면이 함께 쓰는 세션 쿠키 하나) → `/api/backend/`에 `X-OpsFlow-User`와 공용 키를 붙임 → `backend` 컨테이너(Docker 내부망의 `backend:8090`, VM에 포트 없음) → `opsflow_backend`로 PostgreSQL, 테스트 메시지는 Slack `chat.postMessage`, 고객사 선택지는 Jira 생성 메타데이터. 접수 API는 같은 nginx에서 n8n으로 갑니다.

### 단계

#### 3.1 `.env`에 백엔드 키 추가

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** nginx와 `backend`가 함께 쓰는 키, nginx가 n8n 접수 웹훅에 보내는 키, 비어 있는 Jira 링크 줄(4B.9에서 채움)을 값이 보이지 않게 넣습니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo grep -q '^OPSFLOW_BACKEND_KEY=' .env || printf 'OPSFLOW_BACKEND_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -q '^OPSFLOW_INTAKE_WEBHOOK_KEY=' .env || printf 'OPSFLOW_INTAKE_WEBHOOK_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -q '^OPSFLOW_JIRA_BROWSE_BASE=' .env || echo 'OPSFLOW_JIRA_BROWSE_BASE=' | sudo tee -a .env >/dev/null
  sudo grep -o '^OPSFLOW_BACKEND_KEY=\|^OPSFLOW_BACKEND_DB_PASSWORD=\|^OPSFLOW_INTAKE_WEBHOOK_KEY=\|^OPSFLOW_JIRA_BROWSE_BASE=' .env | sort | uniq -c
  ```

- **성공 시:** 네 줄이 모두 `1`로 시작합니다.
- **실패 시 확인:** `OPSFLOW_BACKEND_DB_PASSWORD`가 없음: [Phase 1C의 1C.6](phase-1c.md#1c6-backend용-db-계정-만들기)을 합니다. 숫자가 `2`: 같은 키가 `.env`에 두 번 있습니다. `sudo nano .env`로 한 줄을 지웁니다.

#### 3.2 첫 관리자 등록

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** 자신을 첫 관리자 회원으로 넣고 `admin_audit`에 기록합니다. `psql`로 넣는 회원은 이 한 명뿐이고, 이후 회원은 설정 화면(6.2)에서 넣습니다.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 <<'SQL'
  INSERT INTO opsflow_member (login, role, display_name) VALUES ('<ADMIN_LOGIN>', 'admin', '<ADMIN_DISPLAY_NAME>');
  INSERT INTO admin_audit (actor, action, target, after, reason)
    VALUES ('<ADMIN_LOGIN>', 'member.bootstrap', '<ADMIN_LOGIN>', '{"role": "admin"}', '첫 관리자 등록(psql)');
  SELECT login, role, enabled FROM opsflow_member;
  SQL
  ```

- **성공 시:** `INSERT 0 1`이 두 번, 이어서 `<ADMIN_LOGIN> | admin | t`.
- **실패 시 확인:** `relation "opsflow_member" does not exist`: [Phase 1C의 1C.7](phase-1c.md#1c7-테이블-모두-만들기)을 합니다. `violates check constraint "opsflow_member_login_check"`: 로그인 ID는 영문, 숫자, `.`, `_`, `@`, `-`만 2~64자입니다.

> **참고**
> - `<ADMIN_LOGIN>`: OpsFlow에서 쓸 로그인 ID. 예: 도메인을 뺀 회사 계정 이름. 3.3에서 만드는 사용자 이름과 정확히 같아야 합니다.
> - `<ADMIN_DISPLAY_NAME>`: 화면 위에 보일 이름. 비공개 DB에만 둡니다.

#### 3.3 로그인 계정과 세션 키 만들기

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** 로그인 쿠키에 서명하는 세션 키 `OPSFLOW_SESSION_SECRET`을 `.env`에 넣고, `frontend/auth/` 폴더를 만든 뒤 저장소 스크립트로 그 안의 `users` 파일에 첫 계정을 넣습니다. 스크립트는 로그인 ID와 비밀번호(두 번)를 화면에 보이지 않게 묻고 PBKDF2-SHA256 해시만 저장합니다. 팀 공용 계정 하나만 두어도 됩니다(*참고* 참고). 계정을 더 둘 때도 같은 방법으로 넣습니다.
- **붙여 넣을 내용:**

  ```bash
  sudo grep -q '^OPSFLOW_SESSION_SECRET=' .env || printf 'OPSFLOW_SESSION_SECRET=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_SESSION_SECRET=' .env
  sudo mkdir -p frontend/auth
  sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py set frontend/auth/users
  sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py list frontend/auth/users
  ls -l frontend/auth/users
  ```

- **성공 시:** `grep -c`가 `1`, 스크립트가 `added: <ADMIN_LOGIN>`, `list`에 그 로그인, `ls -l`이 `-rw-r--r--`로 시작(폴더가 아니라 파일).
- **실패 시 확인:** `비밀번호는 10자 이상이어야 합니다`: 더 긴 비밀번호를 씁니다. `… 가 폴더입니다`: 예전에 컨테이너가 먼저 떠서 `users` 폴더가 생겼습니다. `sudo rmdir frontend/auth/users` 후 `set` 줄을 다시 실행합니다. `python3: command not found`: `sudo dnf install -y python3`로 설치합니다.
- **참고:** 로그인 ID는 3.2의 `opsflow_member.login`과 정확히 같아야 합니다(대소문자 구분). 비밀번호는 같은 `set` 줄로 바꾸고, 계정은 `sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py delete frontend/auth/users <LOGIN>`으로 지웁니다. 둘 다 재시작 없이 다음 요청부터 적용되고, 그 계정의 기존 로그인은 바로 풀립니다. `<OPS_DIR>`은 소유자만 읽을 수 있어 `644`로 두어도 다른 VM 사용자에게 해시가 보이지 않습니다. 컨테이너의 nginx 사용자가 읽어야 해서 이 권한이 필요합니다.

#### 3.4 `.env`에 백엔드 값 넣기

`backend`에는 고객사 선택지를 읽을 Jira 읽기 토큰과, 테스트 메시지와 이름 조회에 쓸 Slack 봇 토큰이 필요합니다. n8n은 자기 자격 증명을 쓰고, 여기 값은 `backend`만 씁니다.

- **화면:** Atlassian Administration, Slack 앱 설정, 그다음 `<OPS_DIR>`의 VM 셸.
- **할 일:**
  1. Atlassian Administration → **Directory** → **Service accounts** → `opsflow-bot` → **Create credentials**에서 API 토큰을 만듭니다. 이름 `opsflow-backend-read`, 앱 Jira, classic 스코프는 `read:jira-work` 하나만, 만료일은 관리할 수 있는 날짜로 정합니다([Phase 2B의 2B.7](phase-2b.md#한국어)). 한 번만 보이니 바로 복사합니다.
  2. Slack 앱이 이미 있으면 **OAuth & Permissions**에서 **Bot User OAuth Token**(`xoxb-…`)을 복사합니다. 없으면 Slack 질문에서 Enter만 누르고, 6.1에서 넣습니다.
  3. 아래 블록을 붙여 넣습니다. `read`마다 값 하나를 묻고, 토큰은 화면에 보이지 않습니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  put() { sudo sed -i "/^$1=/d" .env; printf '%s=%s\n' "$1" "$2" | sudo tee -a .env >/dev/null; }
  read -r -s -p 'Slack bot token: ' v; echo; put OPSFLOW_SLACK_BOT_TOKEN "$v"
  read -r -s -p 'Jira read token: ' v; echo; put OPSFLOW_JIRA_API_TOKEN "$v"
  read -r -p 'Jira API base (https://api.atlassian.com/ex/jira/...): ' v; put OPSFLOW_JIRA_API_BASE "$v"
  read -r -p 'service account email: ' v; put OPSFLOW_JIRA_EMAIL "$v"
  read -r -p 'project key: ' v; put OPSFLOW_JIRA_PROJECT_KEY "$v"
  read -r -p 'issue type ID: ' v; put OPSFLOW_JIRA_ISSUE_TYPE_ID "$v"
  read -r -p 'customer field ID (customfield_...): ' v; put OPSFLOW_JIRA_CUSTOMER_FIELD "$v"
  unset v; unset -f put
  sudo grep -o '^OPSFLOW_SLACK_BOT_TOKEN=\|^OPSFLOW_JIRA_[A-Z_]*=' .env | sort | uniq -c
  ```

- **성공 시:** 여덟 줄이 모두 `1`로 시작합니다. 위의 키 일곱 개와 3.1의 `OPSFLOW_JIRA_BROWSE_BASE=`입니다. 값은 나오지 않습니다.
- **실패 시 확인:** 값을 잘못 넣었으면 블록을 다시 실행합니다. 예전 줄을 바꿔 넣습니다.

> **참고**
> - *Jira API base*: `https://api.atlassian.com/ex/jira/<CLOUD_ID>`([Phase 2B의 2B.5](phase-2b.md#한국어)).
> - *service account email*: 서비스 계정 화면에 있는 `opsflow-bot`의 이메일 전체([Phase 2B의 2B.7](phase-2b.md#한국어)).
> - *project key*, *issue type ID*, *customer field ID*: [Phase 2B의 2B.4](phase-2b.md#한국어). 초안 API가 쓰는 값과 같습니다.

#### 3.5 `backend` 띄우기

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** 서버 코드와 Compose override(프로젝트에 `frontend`와 `backend`를 더함)를 복사하고 컨테이너를 빌드해 띄웁니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose config --services
  sudo docker compose up -d --build backend
  sleep 5; sudo docker compose ps backend
  sudo docker compose exec backend wget -qO- http://127.0.0.1:8090/healthz; echo
  sudo docker compose logs --tail 5 backend
  ```

- **성공 시:** `config --services`에 `postgres`, `n8n`, `backend`, `frontend`가 있습니다. `backend`가 `Up`(잠시 뒤 `healthy`)이고, `healthz`가 `{"status":"ok"}`를 출력하고, 로그에 `opsflow-backend listening on 8090`이 보입니다.
- **실패 시 확인:**
  - `… is required`: 그 키가 `.env`에 없습니다(3.1이나 3.3). 모든 `docker compose` 명령이 override 전체를 읽으므로 먼저 고칩니다.
  - 빌드 중 `npm error`: VM이 `registry.npmjs.org`에 닿지 못합니다. VM의 바깥 HTTPS 연결을 확인합니다.
  - `{"status":"db_unavailable"}`나 로그의 `password authentication failed`: `OPSFLOW_BACKEND_DB_PASSWORD`가 DB 계정의 비밀번호와 다릅니다. [Phase 1C의 1C.6](phase-1c.md#1c6-backend용-db-계정-만들기)을 봅니다.

#### 3.6 화면을 입구 하나로 띄우기

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** 접수 웹, 로그인 페이지, 설정 화면, 가이드, nginx 파일을 복사하고 `frontend`를 띄웁니다. 파일이 없는 채로 컨테이너를 띄우면 Docker가 같은 이름의 빈 폴더를 만들기 때문에 복사를 먼저 합니다. 나중에 화면을 갱신할 때도 같은 블록을 다시 실행합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo mkdir -p frontend/html/help frontend/admin frontend/login frontend/njs frontend/templates
  sudo cp -r ~/opsflow-repo/web/intake/. frontend/html/
  sudo rm -rf frontend/html/README.md frontend/html/vendor-src
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo cp ~/opsflow-repo/docs/user-manual.md frontend/html/help/user-manual.md
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo cp ~/opsflow-repo/deploy/nginx/njs/opsflow-auth.js frontend/njs/
  sudo cp ~/opsflow-repo/deploy/nginx/nginx.conf frontend/nginx.conf
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  ls -ld frontend/nginx.conf frontend/auth/users
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 3; sudo docker compose ps frontend
  sudo ss -ltnp | grep ':8080'
  ```

- **성공 시:** `ls -ld` 두 줄이 모두 `-`로 시작하고(파일), `frontend`가 `Up`이고, 열린 포트는 `127.0.0.1:8080` 하나입니다.
- **실패 시 확인:**
  - `frontend`가 계속 재시작하고 `sudo docker compose logs --tail 20 frontend`에 `Is a directory`: 파일을 복사하기 전에 컨테이너가 떴습니다. `sudo docker compose stop frontend`, 그 경로를 `sudo rmdir`로 지우고 블록을 다시 실행합니다.
  - `dlopen() … ngx_http_js_module.so failed`: 이미지가 공식 `nginx:stable-alpine`이 아닙니다. override의 이미지를 그대로 씁니다.

#### 3.7 nginx로 로그인과 헤더 확인

- **화면:** VM 셸.
- **할 일:** 브라우저처럼 curl로 로그인해서(쿠키 파일은 `/tmp`에 두고 끝에 지움) 모든 문을 확인합니다. 로그인 ID와 비밀번호를 묻습니다.
- **붙여 넣을 내용:**

  ```bash
  h=http://127.0.0.1:8080; j=$(mktemp)
  for x in / /admin/ /assets/app.js /api/backend/v1/me /login/; do printf 'no login %s ' "$x"; curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "$h$x"; done
  read -r -p 'login: ' u; read -r -s -p 'password: ' p; echo
  printf 'wrong password '; curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' -d "{\"login\":\"$u\",\"password\":\"not-the-password\"}" "$h/auth/login"
  printf 'sign in '; printf '{"login":"%s","password":"%s"}' "$u" "$p" | curl -s -o /dev/null -c "$j" -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' --data-binary @- "$h/auth/login"
  unset p
  for x in / /admin/ /admin/assets/app.js; do printf '%s ' "$x"; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h$x"; done
  curl -s -b "$j" -w ' HTTP %{http_code}\n' "$h/api/backend/v1/me"
  curl -s -b "$j" -w ' HTTP %{http_code}\n' -H 'X-OpsFlow-User: not-registered' "$h/api/backend/v1/me"
  curl -s -o /dev/null -b "$j" -w 'overview %{http_code}\n' "$h/api/backend/v1/overview"
  curl -s -b "$j" "$h/api/backend/v1/overview" | grep -o '"jira_error":"[^"]*"'
  curl -s -o /dev/null -b "$j" -w 'help %{http_code}\n' "$h/help/user-manual.md"
  curl -s -o /dev/null -b "$j" -w 'POST: %{http_code}\n' -X POST "$h/api/backend/v1/me"
  for x in /rest/login /webhook-test/x /admin/x; do printf '%s ' "$x"; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h$x"; done
  printf 'sign out '; curl -s -o /dev/null -b "$j" -c "$j" -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' "$h/auth/logout"
  printf 'after sign out '; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h/api/backend/v1/me"
  rm -f "$j"; unset u j
  ```

- **성공 시:** 로그인 없이 `/`는 `302 …/login/`, `/admin/`은 `302 …/login/?next=/admin/`, `/assets/app.js`와 `/api/backend/v1/me`는 `401`, `/login/`은 `200`. `wrong password 401`, `sign in 200`, 세 화면 `200`. 두 `/me` 호출 모두 내 `"status":"ok"` 응답에 `"role":"admin"`과 `HTTP 200`(curl이 보낸 헤더는 nginx가 바꿈). `overview 200`, `"jira_error":""`, `help 200`, `POST: 403`, 나머지 세 경로 `404`, `sign out 200`, `after sign out 401`.
- **실패 시 확인:**
  - `sign in 500`: `sudo docker compose logs --tail 20 frontend`에 원인이 나옵니다(`OPSFLOW_SESSION_SECRET is missing…`이나 `cannot read /etc/nginx/opsflow/users`).
  - 맞는 비밀번호인데 `sign in 401`: 로그인 ID가 `users`의 줄과 다릅니다(대소문자 구분). `400`: 비밀번호의 `"`나 `\`를 이 줄이 처리하지 못합니다. 브라우저로 확인합니다. `429`: 1분에 10번 넘게 시도했습니다. 1분 기다립니다.
  - `/me`가 `502`: `backend`가 실행 중이 아닙니다. `403`과 `not_registered`: `users`의 로그인과 `opsflow_member.login`이 다릅니다. `403`과 `bad_key`: `sudo docker compose up -d --force-recreate frontend backend`로 둘 다 다시 만듭니다.
  - `"jira_error":"Jira HTTP 401"`: 3.4의 이메일이나 토큰이 틀렸습니다. `"고객사 필드를 찾지 못했습니다."`: 고객사 필드 ID가 틀렸습니다. 3.4을 다시 하고 `sudo docker compose up -d backend`를 실행합니다.

#### curl 확인용 로그인

뒤 Phase에서는 입구를 거친 API를 `-b "$j"`로 확인합니다. 같은 셸에서 아래를 먼저 실행하면 로그인이 쿠키 파일 `$j`에 남습니다. 확인을 마치면 `rm -f "$j"`로 지웁니다.

- **붙여 넣을 내용:**

  ```bash
  h=http://127.0.0.1:8080; j=$(mktemp)
  read -r -p 'login: ' u; read -r -s -p 'password: ' p; echo
  printf '{"login":"%s","password":"%s"}' "$u" "$p" | curl -s -o /dev/null -c "$j" -w 'sign in %{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' --data-binary @- "$h/auth/login"
  unset p u
  ```

- **성공 시:** `sign in 200`.
- **실패 시 확인:** 3.7를 봅니다. [Phase 8](phase-8.md#한국어) 뒤에는 입구가 `127.0.0.1`에서 받지 않으므로 `h=https://<GATEWAY_HOST>`로 바꿉니다.

> **참고** `<GATEWAY_HOST>`: [Phase 8](phase-8.md#한국어)에서 정한 공개 호스트 이름.

#### 3.8 설정 화면 읽기

- **화면:** Tabby *Private VM* 프로필, 이어서 Windows 브라우저.
- **할 일:**
  1. Tabby → *Private VM* 프로필 → **Ports**에 *Local* 포워딩 `<INTAKE_LOCAL_PORT>` → `127.0.0.1:8080`을 추가하고 다시 접속합니다([Phase 1B의 1B.8](phase-1b.md#1b8-tabby에-접속-저장하기)).
  2. `http://localhost:<INTAKE_LOCAL_PORT>/admin/`을 열고 3.3의 계정으로 로그인합니다.
  3. 위에서 아래로 영역을 읽고, *OpsFlow* 로고, 톱니바퀴, **사용자 가이드**, **관리자 가이드**를 차례로 누른 뒤 계정 이름 → **로그아웃**을 누릅니다.
- **성공 시:** **고객사 연결**에 Jira 고객사 선택지가 모두 보입니다(6.1 전에는 *채널 없음*). **알림 설정**에 *기본 적용*인 스위치 세 개와 Jira 링크 주소가 있고, **휴무일**, **회원**, **변경 기록**이 열립니다. 로고를 누르면 다시 묻지 않고 접수 웹이 열리고, 두 가이드가 열리고, **로그아웃**하면 로그인 페이지에 *로그아웃했습니다.*가 보입니다.
- **실패 시 확인:** 노란 안내 *Jira 고객사 선택지를 읽지 못해…*: 3.7의 `jira_error`를 봅니다. *현황을 불러오지 못했습니다*: `backend`가 실행 중이 아닙니다. *접근 권한 없음*: 로그인 ID가 `opsflow_member`에 없습니다(3.2). *가이드를 불러오지 못했습니다(HTTP 404)*: 매뉴얼이 복사되지 않았습니다(3.6). 로그인은 12시간 유지되고, 지나면 다시 묻습니다.

> **참고** `<INTAKE_LOCAL_PORT>`: 내 PC에서 비어 있는 포트. [Phase 4B의 4B.10](phase-4b.md#한국어)과 같은 포트를 씁니다.

### 완료 확인

- 로그인 없이는 모든 화면이 로그인 페이지로 가고 API는 `401`입니다. 한 번 로그인하면 접수 웹, 설정 화면, 가이드가 모두 열립니다.
- 로그인했지만 `opsflow_member`에 없는 계정은 `403`, 내 로그인은 `admin` 역할로 `200`입니다. 클라이언트가 보낸 사용자 헤더는 무시됩니다.
- 열린 포트는 `127.0.0.1:8080`의 `frontend` 하나이고, `backend`는 `healthy`입니다.

### 참고

- **가이드:** `/help/`는 두 매뉴얼의 한국어 부분을 그립니다. 화면이 아니라 `docs/user-manual.md`와 `docs/operations-runbook.md`를 고칩니다. **화면:**, **할 일:**, **붙여 넣을 내용:**, **성공 시:**, **실패 시 확인:**으로 시작하는 목록은 단계 상자로, `<details>`는 접는 칸으로, 「제목」은 그 제목으로 가는 링크로 보입니다. 구축 단계는 GitHub에만 두므로, Phase 가이드 같은 저장소의 다른 문서로 가는 링크는 글자만 보입니다. 설정 화면이 제목으로 링크하므로 제목을 바꾸면 `web/`에서 옛 주소를 찾아 고칩니다.
- **모양:** 설정 화면은 접수 웹의 색, 글꼴(`/assets/fonts/`), 상단 띠를 그대로 씁니다. 값은 `web/admin/assets/app.css`에 옮겨 두었으니 바꿀 때 두 파일을 함께 고칩니다.
- **로그인:** 비밀번호는 nginx가 njs로 직접 확인하고 PBKDF2-SHA256 해시로만 저장합니다. 쿠키는 HttpOnly, SameSite=Strict, 12시간이며 그 계정의 해시로 서명해서, 비밀번호를 바꾸거나 계정을 지우면 로그인이 바로 풀립니다. 주소마다 1분에 10번까지 시도할 수 있습니다.
- **팀 공용 계정 하나:** `users`에 계정 하나, `opsflow_member`에 행 하나(역할 `admin`이나 `operator`)를 만듭니다. 변경 기록에는 사람이 아니라 공용 로그인이 남으므로 *사유*를 분명히 적습니다. 계정은 나중에 사람별로 더할 수 있습니다.
- **더 넓은 망에 열기 전에 HTTPS:** `127.0.0.1`에서는 SSH 포워딩으로만 접속합니다. 다른 망에 열기 전에 HTTPS를 앞에 둡니다([Phase 8](phase-8.md#한국어)).
- **`backend`를 n8n이 아니라 코드로 둔 이유:** 설정은 자주 바뀌고, 코드는 자동 테스트(`npm test`)를 하고 다시 빌드해 갱신할 수 있습니다. 브리핑, 업무 중 확인, 접수 API는 n8n에 있습니다.
- **역할:** `admin`(회원 관리 포함 전부), `operator`(고객사 채널·담당자·고객사별 켜기와 끄기, 접수), `engineer`(접수, 설정은 읽기만), `viewer`(설정 읽기만, 접수 안 됨).
- **DB 계정을 따로 둔 이유:** `opsflow_backend`는 마이그레이션이 준 권한만 갖습니다. 예를 들어 메일 기록은 읽지 못합니다. 모든 테이블의 소유자는 `opsflow_n8n`이라 VM 셸 권한이 있는 사람은 무엇이든 바꿀 수 있고, 변경 기록은 설정 화면으로 한 변경을 남깁니다.
- **설정 화면을 쓸 수 없을 때:** 고객사 경로와 담당자를 `psql`로 넣습니다([Phase 5A의 5A.5](phase-5a.md#한국어), [Phase 5C의 5C.3](phase-5c.md#한국어)).
- **나중의 SSO:** 입구만 바뀝니다. `frontend` 앞의 프록시가 `X-OpsFlow-User`에 SSO 사용자 ID를 넣고, `opsflow_member.login`을 그 ID로 바꿉니다.

---

**References / 참고 문서**

- [nginx: njs scripting language (`js_import`, `js_set`, `js_content`)](https://nginx.org/en/docs/njs/)
- [njs: WebCrypto (`crypto.subtle.deriveBits`, PBKDF2)](https://nginx.org/en/docs/njs/reference.html#builtin_crypto)
- [nginx: ngx_http_limit_req_module](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html)
- [OWASP: Password Storage Cheat Sheet (PBKDF2)](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [MDN: Set-Cookie (`HttpOnly`, `SameSite`, `Secure`)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie)
- [nginx: ngx_http_proxy_module (`proxy_set_header`)](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header)
- [nginx Docker image: using environment variables in templates](https://hub.docker.com/_/nginx)
- [PostgreSQL: GRANT](https://www.postgresql.org/docs/current/sql-grant.html), [CREATE ROLE](https://www.postgresql.org/docs/current/sql-createrole.html)
- [Slack API: chat.postMessage (errors such as `not_in_channel`)](https://api.slack.com/methods/chat.postMessage), [Formatting: mentioning users](https://api.slack.com/reference/surfaces/formatting#mentioning-users)
- [MDN: CORS preflight request](https://developer.mozilla.org/en-US/docs/Glossary/Preflight_request), [OWASP: CSRF prevention, custom request headers](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [Docker Compose: `build` and `up --build`](https://docs.docker.com/reference/compose-file/build/), [Docker: HEALTHCHECK](https://docs.docker.com/reference/dockerfile/#healthcheck)
- [node-postgres: parameterized queries](https://node-postgres.com/features/queries#parameterized-query), [Node.js: test runner](https://nodejs.org/api/test.html)
- [Jira Cloud REST: get create field metadata for a project and issue type](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-createmeta-projectidorkey-issuetypes-issuetypeid-get)
- [nginx: `resolver` and variables in `proxy_pass`](https://nginx.org/en/docs/http/ngx_http_core_module.html#resolver)
- [PostgreSQL: data-modifying statements in WITH](https://www.postgresql.org/docs/current/queries-with.html#QUERIES-WITH-MODIFYING), [INSERT … ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT)
