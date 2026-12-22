# Phase 5F guide: admin page

[English](#phase-5f-guide-admin-page) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Status (2026-12-22):** in operation on the operations VM since 2026-12-20: sign-in, settings page, member list and guides (steps 5F.2 to 5F.5.4). Customers are connected and holidays registered there. 5F.8 is off; 5F.7 is not built. The entries below are the records from the pilot.
- **On the pilot (2026-12-19), steps 5F.2.1 to 5F.2.9:** the sign-in page and the browser check were recorded after the change to the OpsFlow sign-in page; the curl checks of step 5F.2.8 were run on the earlier Basic version only. Stage 5F.2, the access skeleton, revised the same day for one OpsFlow sign-in (Phase 5G, step 5G.1): migration [`0007_member_access.sql`](../../db/migrations/0007_member_access.sql) with the member table `opsflow_member` shared by the intake web and the admin page; the [frontend nginx template](../../deploy/nginx/templates/frontend.conf.template), now one entry that serves the intake web at `/` and the admin page at `/admin/` behind one sign-in (an OpsFlow sign-in page at `/login/` since 2026-12-19, replacing the browser's Basic authentication box); the [Compose override](../../deploy/compose/compose.override.yaml) with no separate `admin-web` service; the admin API `/me` in [`workflows/opsflow-admin-api/`](https://github.com/haksuperman/opsflow-repo/blob/e3792a3f18566bd744cf2d179501fc9667d5caef/workflows/opsflow-admin-api/), and a page in [`web/admin/`](../../web/admin/) that shows the signed-in user and role. The local checks are recorded in the [rollout plan, Phase 5F](../oci-rollout-plan.md#phase-5f-admin-page).
- **Moved to a backend container (2026-12-20, owner decision), checked locally, on the operations VM:** stages 5F.3 to 5F.5 (with the member screen of 5G.4) are served by the container `backend` in [`services/backend/`](../../services/backend/) instead of n8n: `GET /api/backend/v1/me` and `/overview`, `POST /api/backend/v1/route` and `/settings`, with migration [`0008_settings_admin.sql`](../../db/migrations/0008_settings_admin.sql). The settings page shows the overview, connects customers (connect, change channel, switch and owners, test message, disconnect), and changes the global switches, the Jira link address, the AI judgements, holidays and members (steps 5F.3.1 to 5F.5.1). The n8n branch of 5F.2.4 is retired in step 5F.3.4; its files stay in [`workflows/opsflow-admin-api/`](https://github.com/haksuperman/opsflow-repo/blob/e3792a3f18566bd744cf2d179501fc9667d5caef/workflows/opsflow-admin-api/) as history. Day-to-day use is in the [operations runbook](../operations-runbook.md).
- **Changed 2026-12-20 (owner decisions), checked locally, on the operations VM (step 5F.5.1):** the three global switches (morning briefing, AI analysis, 14:00 check) apply to every customer and are not turned off from the page; a special case is handled with the per-customer switch. The AI judges every open issue each morning ([Phase 5D, step 5D.13](phase-5d.md)), so **AI 판단 다시 하기** is gone (migration [`0010_drop_ai_reset.sql`](../../db/migrations/0010_drop_ai_reset.sql)). **최근 실행** is no longer on the page; runs stay in `alert_run` and n8n ([admin manual, *Look at run history*](../operations-runbook.md)). Only the logo and *OpsFlow* at the top left link home; the account button shows the name only.
- **Guide menus (2026-12-20, owner request), checked locally, on the operations VM (step 5F.5.2):** **사용자 가이드** and **관리자 가이드** left of the gear open the manuals inside OpsFlow at `/help/`; the top bar of the intake page and the settings page no longer shift.
- **Top bar flicker and guide readability (2026-12-20, owner request), checked locally, on the operations VM (step 5F.5.3):** the top bar no longer flashes between pages; the guides use task titles instead of R1/U1 codes and open with a table of contents.
- **Slack names next to IDs (2026-12-20, owner request), checked locally, on the operations VM (step 5F.5.4):** the settings page shows `이름(ID)` for channels and owners; needs the Slack scopes `users:read`, `channels:read`, `groups:read`. Replaces the 2026-12-19 choice of IDs only.
- **Optional, off (owner decision 2026-12-20):** stage 5F.8, the quiet-failure alert in `backend` ([`watch.js`](../../services/backend/src/watch.js), migration [`0009_ops_watch.sql`](../../db/migrations/0009_ops_watch.sql)): an operations channel is told when the morning briefing or the daytime check did not run or could not post (step 5F.8.1).
- **Not built:** 5F.7 (picking owners from a Slack list). Single sign-on is [Phase 5G](../oci-rollout-plan.md#phase-5g-sign-in-and-members), 5G.5. If the settings page is down, set customer routes and owners with `psql` ([Phase 5B, step 5B.5](phase-5b.md), [Phase 5E, step 5E.3](phase-5e.md#5e3-set-each-customers-owners)).
- Requirements: AD-01 to AD-10 in [5. Admin page](../requirements.md#5-admin-page) and MB-01 to MB-06 in [6. Sign-in and members](../requirements.md#6-sign-in-and-members).
- **After this stage the intake web also asks for a sign-in.** Everyone who uses it needs an account in the sign-in file (5F.2.6); one shared team account is enough. The intake APIs do not check `opsflow_member` yet; that is step 5G.2.
- **Step numbers:** the rollout plan splits 5F into stages 5F.1 to 5F.7. Steps in this guide carry the stage first, so 5F.2.3 is step 3 of stage 5F.2.
- **Source:** every step below is *Reconstructed*: written from the files in this repository and the vendor documentation, and checked locally. The result is in use on the operations VM, but the step-by-step output was not recorded for each step; change a label to *Recorded* when its output is recorded.

## Before you start

- Phases [5B](phase-5b.md) and [5E](phase-5e.md) are built, so `alert_route`, `alert_setting`, `alert_run`, `alert_message` and `alert_holiday` exist (migrations 0001 to 0006).
- The intake web runs ([Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-frontend)); the repository is cloned at `~/opsflow-repo` on the VM.
- A VM shell in `<PILOT_DIR>` and the n8n editor through the SSH forward ([Phase 1, step 1.8](phase-1.md#18-save-the-connection-in-tabby)).

> **Placeholder** `<PILOT_DIR>`: the folder of the pilot Compose project ([Phase 3, step 3.1](phase-3.md#31-identify-the-original-compose-project)).

## Workflow at a glance

Browser → `frontend` nginx (`127.0.0.1:8080`, one sign-in page `/login/` and session cookie for `/` and `/admin/`, sets `X-OpsFlow-User` and the admin key on `/api/backend/`) → since 5F.3: the container `backend` (`backend:8090` on the Docker network, no port on the VM) → PostgreSQL as `opsflow_backend`, Slack `chat.postMessage` for test messages, Jira create metadata for the Customer options.

Until step 5F.3.3 the same paths went to the n8n workflow `opsflow-admin-api` built in 5F.2.4:

`Webhook - 내 정보 요청 수신` → `Code - 회원 요청 확인` → `Postgres - 회원 역할 조회` → `Code - 내 정보 응답 구성` → `If - 접근 허용` → `Respond - 내 정보` (200) or `Respond - 접근 거부` (403)

## Steps

### 5F.2.1 Add the keys to `.env` and create the database role

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** add two new values to `.env` without printing them: the admin webhook key and the password of the new database role `opsflow_backend`. Then create the role as the database superuser. The password goes through standard input, so it does not appear in the process list.
- **Paste:**

  ```bash
  cd <PILOT_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo grep -q '^OPSFLOW_BACKEND_KEY=' .env || printf 'OPSFLOW_BACKEND_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -q '^OPSFLOW_BACKEND_DB_PASSWORD=' .env || printf 'OPSFLOW_BACKEND_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_BACKEND_KEY=\|^OPSFLOW_BACKEND_DB_PASSWORD=' .env
  pw=$(sudo grep '^OPSFLOW_BACKEND_DB_PASSWORD=' .env | cut -d= -f2-)
  printf "CREATE ROLE opsflow_backend LOGIN PASSWORD '%s';\nGRANT CONNECT ON DATABASE opsflow TO opsflow_backend;\n" "$pw" \
    | sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1
  unset pw
  sudo docker compose exec -T postgres psql -U postgres -d postgres -c "SELECT rolname, rolcanlogin, rolsuper FROM pg_roles WHERE rolname = 'opsflow_backend';"
  ```

- **Success:** the `grep -c` line prints `2`; `CREATE ROLE` and `GRANT`; the last query shows `opsflow_backend | t | f`.
- **If it fails:** `role "opsflow_backend" already exists`: the role was made before; skip the `CREATE ROLE` line or set its password again with `ALTER ROLE opsflow_backend PASSWORD '…'` through the same `printf … |` pattern. `psql: … role "postgres" does not exist`: the superuser has another name; read `POSTGRES_USER` in `compose.yaml` (the pilot script uses the default `postgres`).
- **Source:** Recorded on the pilot (2026-12-19); before that, the role commands were checked on a local PostgreSQL 16.

### 5F.2.2 Apply migration 0007 and register the first admin

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** pull the repository, apply [`0007_member_access.sql`](../../db/migrations/0007_member_access.sql) once as `opsflow_n8n`, then add yourself as the first admin member and record that in `admin_audit`. The first admin is the only member added with `psql`; later members come from the member screen of the admin page (5G.4).
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0007_member_access.sql
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 <<'SQL'
  INSERT INTO opsflow_member (login, role, display_name) VALUES ('<ADMIN_LOGIN>', 'admin', '<ADMIN_DISPLAY_NAME>');
  INSERT INTO admin_audit (actor, action, target, after, reason)
    VALUES ('<ADMIN_LOGIN>', 'member.bootstrap', '<ADMIN_LOGIN>', '{"role": "admin"}', '첫 관리자 등록(psql)');
  SELECT login, role, enabled FROM opsflow_member;
  SQL
  ```

- **Success:** the migration prints `BEGIN`, `CREATE TABLE` twice, `CREATE INDEX`, several `GRANT` and `COMMIT`; the last query shows `<ADMIN_LOGIN> | admin | t`.
- **If it fails:** `role "opsflow_backend" does not exist`: step 5F.2.1 did not run; the whole migration rolled back, so run 5F.2.1 and repeat. `relation "opsflow_member" already exists`: the migration already ran; do not run it again. `violates check constraint "opsflow_member_login_check"`: the login may use only letters, digits, `.`, `_`, `@` and `-`, 2 to 64 characters.
- **Source:** Recorded on the pilot (2026-12-19); before that, migrations 0001 to 0007 and these inserts were checked on a local PostgreSQL 16.

> **Placeholders**
> - `<ADMIN_LOGIN>`: the sign-in ID you will use in OpsFlow (intake web and admin page), for example your company account name without the domain. It must be exactly the user name you create in step 5F.2.6.
> - `<ADMIN_DISPLAY_NAME>`: the name shown at the top of the page. It stays in the private database only.

### 5F.2.3 Create the two n8n credentials

> **Retired 2026-12-20:** steps 5F.2.3 to 5F.2.5 built the n8n workflow `opsflow-admin-api`, which the `backend` container replaced in 5F.3. On a new build skip them and do 5F.3.1 to 5F.3.3 right after 5F.2.2; the checks of 5F.2.8 then go to `backend`. The steps stay as the record of the pilot. The workflow files were removed from the repository; the links point to the last version that had them.

- **Where:** n8n → **Overview** → **Create** → **Credential**.
- **Do:** create both, with the names exactly as below.

  | Name | Type | Values |
  | --- | --- | --- |
  | `opsflow-admin-webhook-key` | Header Auth | **Name** `X-OpsFlow-Backend-Key`, **Value** `<BACKEND_KEY>` |
  | `opsflow-admin-postgres` | Postgres | **Host** `postgres`, **Database** `opsflow`, **User** `opsflow_backend`, **Password** `<ADMIN_DB_PASSWORD>`, **Port** `5432`, **SSL** *Disable* |

- **Success:** both save; the Postgres credential passes **Test**.
- **If it fails:** Postgres *password authentication failed*: copy the value again from `.env` (no spaces or line break). *permission denied for database*: the `GRANT CONNECT` of 5F.2.1 did not run.
- **Source:** Recorded on the pilot (2026-12-19); written from the existing credentials in [Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials).

> **Placeholders** (show each only on your own screen)
> - `<BACKEND_KEY>`: `sudo grep '^OPSFLOW_BACKEND_KEY=' .env | cut -d= -f2-`. It differs from the intake key, so an intake call cannot reach the admin API.
> - `<ADMIN_DB_PASSWORD>`: `sudo grep '^OPSFLOW_BACKEND_DB_PASSWORD=' .env | cut -d= -f2-`.

### 5F.2.4 Build the workflow `opsflow-admin-api`

- **Where:** n8n → **Overview** → **Create workflow**.
- **Do:** name `opsflow-admin-api`, tags `opsflow`, `admin`, `api`. Add the nodes in this order.
  1. **Webhook**, named `Webhook - 내 정보 요청 수신`: **HTTP Method** `GET`; **Path** `opsflow/admin/v1/me`; **Authentication** *Header Auth*, credential `opsflow-admin-webhook-key`; **Respond** *Using 'Respond to Webhook' Node*.
  2. **Code**, named `Code - 회원 요청 확인`: *Run Once for All Items*, *JavaScript*; paste all of [`code-member-check.js`](https://github.com/haksuperman/opsflow-repo/blob/e3792a3f18566bd744cf2d179501fc9667d5caef/workflows/opsflow-admin-api/code-member-check.js).
  3. **Postgres**, named `Postgres - 회원 역할 조회`: **Credential** `opsflow-admin-postgres`; **Operation** *Execute Query*; **Query** from [`member-role.sql`](https://github.com/haksuperman/opsflow-repo/blob/e3792a3f18566bd744cf2d179501fc9667d5caef/workflows/opsflow-admin-api/member-role.sql) (the `SELECT` lines); **Options** → **Query Parameters** (Expression):

     ```text
     {{ [ $json.login ] }}
     ```

     **Settings** → **Always Output Data** on, so an unknown login still reaches the next node.
  4. **Code**, named `Code - 내 정보 응답 구성`: *Run Once for All Items*, *JavaScript*; paste all of [`code-me-response.js`](https://github.com/haksuperman/opsflow-repo/blob/e3792a3f18566bd744cf2d179501fc9667d5caef/workflows/opsflow-admin-api/code-me-response.js).
  5. **If**, named `If - 접근 허용`. Condition: **Boolean** → `{{ $json.allowed }}` → *is true*.
  6. On **true**, **Respond to Webhook**, named `Respond - 내 정보`: **Respond With** *JSON*; **Response Code** `200`; **Response Body** (Expression):

     ```text
     {{ JSON.stringify($json.body) }}
     ```

  7. On **false**, **Respond to Webhook**, named `Respond - 접근 거부`: the same, with **Response Code** `403`.
- **Success:** **Execute workflow**, then from the VM shell call the test URL that the Webhook node shows with the headers of step 5F.2.5: the run goes through every node and ends in one of the two Respond nodes.
- **If it fails:** `Code - 회원 요청 확인` returns `login: ""` while you sent the header: the node name in the first line of the code must match the Webhook node name exactly. `Postgres - 회원 역할 조회` stops the run with no output: **Always Output Data** is off.
- **Source:** Recorded on the pilot (2026-12-19); before that, the two Code files were checked locally with Node against seven cases (admin, engineer without a display name, viewer, unregistered, disabled, no header, malformed header).

### 5F.2.5 Publish and check 403 and 200 from the VM

- **Where:** n8n editor → **Publish**, then VM shell in `<PILOT_DIR>`.
- **Do:** publish with **Version name** `v1.0.0 - 관리자 API 로그인 확인` and **Describe changes** `Webhook·관리자 요청 확인·역할 조회·응답 구성·If·Respond 노드 구성` ([publish rules](../../workflows/README.md#publish-versions)). Then call the production URL directly.
- **Paste:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/admin/v1/me
  curl -sS -o /dev/null -w 'no key: HTTP %{http_code}\n' "$url"
  key=$(sudo grep '^OPSFLOW_BACKEND_KEY=' .env | cut -d= -f2-)
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Backend-Key: $key" "$url"
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Backend-Key: $key" -H 'X-OpsFlow-User: not-registered' "$url"
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Backend-Key: $key" -H 'X-OpsFlow-User: <ADMIN_LOGIN>' "$url"
  unset key
  ```

- **Success:**
  - `no key: HTTP 403`.
  - `{"status":"forbidden","reason":"no_login"} HTTP 403`.
  - `{"status":"forbidden","reason":"not_registered","login":"not-registered"} HTTP 403`.
  - `{"status":"ok","login":"<ADMIN_LOGIN>","role":"admin","role_label":"관리자","display_name":"<ADMIN_DISPLAY_NAME>","can_intake":true,"can_write":true} HTTP 200`.
- **If it fails:** `404` with `The requested webhook "GET opsflow/admin/v1/me" is not registered`: the workflow is not published, or the method is not `GET`. `Authorization data is wrong!` with `403` even with the key: the Webhook node uses another credential (for example `opsflow-frontendhook-key`) or the credential **Value** differs from `.env`; fix it, **Save** and publish again (a fix, so raise Z: `v1.0.1 - …`). `500`: open **Executions** and check the failing node; *Wrong type: 'true ' is a string* in `If - 접근 허용` means a space after `{{ $json.allowed }}` in the condition; remove it (or turn on **Convert types where required**) and publish again.
- **Source:** Recorded on the pilot (2026-12-19).

> **Placeholder** `<ADMIN_LOGIN>`: see [step 5F.2.2](#5f22-apply-migration-0007-and-register-the-first-admin).

### 5F.2.6 Create the sign-in account and session key

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** add the session key `OPSFLOW_SESSION_SECRET` to `.env` (it signs the sign-in cookie), create the folder `frontend/auth/` and add the first account to its file `users` with the repository script. The script asks for the login and the password twice without echo and stores only a PBKDF2-SHA256 hash. One shared team account is fine (see *Notes*); add more accounts the same way.
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo grep -q '^OPSFLOW_SESSION_SECRET=' .env || printf 'OPSFLOW_SESSION_SECRET=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_SESSION_SECRET=' .env
  sudo mkdir -p frontend/auth frontend/admin frontend/login frontend/njs
  sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py set frontend/auth/users
  sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py list frontend/auth/users
  ls -l frontend/auth/users
  ```

- **Success:** `grep -c` prints `1`; the script prints `added: <ADMIN_LOGIN>`; `list` shows the login; `ls -l` starts with `-rw-r--r--` (a file, not a directory).
- **If it fails:** `비밀번호는 10자 이상이어야 합니다`: use a longer password. `… 가 폴더입니다`: an earlier start created a directory named `users`; `sudo rmdir frontend/auth/users` and run the `set` line again. `python3: command not found`: install it with `sudo dnf install -y python3`.
- **Notes:** the login must be exactly the `opsflow_member.login` of step 5F.2.2 (case counts). Change a password with the same `set` line; remove an account with `sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py delete frontend/auth/users <LOGIN>`. Both take effect on the next request without a restart, and the old sign-in of that account stops working at once. `<PILOT_DIR>` is readable only by its owner, so mode `644` does not expose the hashes to other VM users; the container's nginx user needs to read the file.
- **Source:** Recorded on the pilot (2026-12-19); before that, the script's hash was accepted by the login check in the same `nginx:stable-alpine` image locally (2026-12-19).

### 5F.2.7 Serve the sign-in page, the admin page and the intake web from one entry

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** copy the sign-in page, the admin page, the intake web's `index.html` and `app.css` (they load the sign-out button), the sign-in code (`njs`), the main nginx settings `nginx.conf` and the template, replace the Compose override with the repository version, and recreate `frontend`. From now on the intake web also opens only after sign-in.
- **Paste:**

  ```bash
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp ~/opsflow-repo/web/intake/assets/app.css frontend/html/assets/app.css
  sudo cp ~/opsflow-repo/deploy/nginx/njs/opsflow-auth.js frontend/njs/
  sudo cp ~/opsflow-repo/deploy/nginx/nginx.conf frontend/nginx.conf
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  ls -ld frontend/nginx.conf frontend/auth/users
  sudo docker compose config --services
  sudo docker compose up -d --no-deps --force-recreate frontend
  sudo docker compose ps frontend
  sudo ss -ltnp | grep ':8080'
  ```

- **Success:** both `ls -ld` lines start with `-` (files); `config --services` lists `postgres`, `n8n` and `frontend`; `frontend` is *running*; the only listener is `127.0.0.1:8080`.
- **If it fails:**
  - `OPSFLOW_SESSION_SECRET is required` or `OPSFLOW_BACKEND_KEY is required`: step 5F.2.6 or 5F.2.1 did not add the value. Every `docker compose` command reads the whole override, so fix this first.
  - `frontend` restarts in a loop and `sudo docker compose logs --tail 20 frontend` shows `nginx.conf … Is a directory` or `pread() … failed (21: Is a directory)`: the container started before the file was copied, and Docker created an empty directory with that name. `sudo docker compose stop frontend`, `sudo rmdir` that path, copy the file again and run the `up -d` line again.
  - `dlopen() … ngx_http_js_module.so failed`: the image is not the official `nginx:stable-alpine`; keep the image of the override.
  - To go back: copy the two `.bak-…` files over the template and override and run the `up -d` line again.
- **Coming from the Basic sign-in version (pilot, 2026-12-19):** do steps 5F.2.6 and 5F.2.7 as written, then remove the old file with `sudo rm -rf frontend/htpasswd`.
- **Updates later:** `git -C ~/opsflow-repo pull --ff-only`, repeat the first eight `cp` lines, `sudo docker compose restart frontend`. Updating the intake web itself stays as in [Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-frontend).
- **Source:** Recorded on the pilot (2026-12-19); written from [Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-frontend); the configuration was started locally in the same `nginx:stable-alpine` image (nginx 1.30, njs 1.0).

### 5F.2.8 Check sign-in and headers through nginx

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** sign in with curl like the browser does (a cookie file in `/tmp`, deleted at the end) and check every door.
- **Paste:** the script asks for the login and password.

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
  curl -s -o /dev/null -b "$j" -w 'POST: %{http_code}\n' -X POST "$h/api/backend/v1/me"
  for x in /rest/login /webhook-test/x /admin/x; do printf '%s ' "$x"; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h$x"; done
  printf 'sign out '; curl -s -o /dev/null -b "$j" -c "$j" -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' "$h/auth/logout"
  printf 'after sign out '; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h/api/backend/v1/me"
  rm -f "$j"; unset u j
  ```

- **Success:** without sign-in `/` is `302 …/login/`, `/admin/` is `302 …/login/?next=/admin/`, `/assets/app.js` and `/api/backend/v1/me` are `401`, `/login/` is `200`; `wrong password 401`; `sign in 200`; the three pages `200`; both `/me` calls return your own `"status":"ok"` body with `HTTP 200` (the header sent by curl is replaced by nginx); `POST: 403`; the three other paths `404`; `sign out 200`; `after sign out 401`. The redirect lines show no password.
- **If it fails:** `sign in 500`: `sudo docker compose logs --tail 20 frontend` names the cause (`OPSFLOW_SESSION_SECRET is missing…` or `cannot read /etc/nginx/opsflow/users`). `sign in 401` with the right password: the login differs from the line in `users` (case counts). `429`: more than ten attempts in a minute; wait a minute. `sign in 400`: the password contains `"` or `\`, which this curl line does not escape; check in the browser instead (step 5F.2.9). The second `/me` call shows `not-registered`: the template in `frontend/templates/` is not the repository version. `502`: nginx cannot reach `n8n` on the Compose network. `/me` returns `403` with `not_registered`: the login in `users` and `opsflow_member.login` differ.
- **Source:** Reconstructed; the same checks passed locally in the `nginx:stable-alpine` image with a stand-in for n8n (2026-12-19), including a changed cookie (401), a cookie moved to another login (401), a password change that ends the old sign-in, and the attempt limit (429).

### 5F.2.9 Sign in from the browser

- **Where:** the Windows browser, through the existing intake web forward ([Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-frontend)). No new forward is needed.
- **Do:** open `http://localhost:<INTAKE_LOCAL_PORT>/admin/`. The OpsFlow sign-in page opens; enter the login and password of step 5F.2.6. Then click **접수 화면으로** above the title (or the OpsFlow logo), then the gear icon at the top right, and finally the account name → **로그아웃**.
- **Success:** the sign-in page has the intake web's look (dark top band, a white card with *로그인*, the two fields and a green **로그인** button); a wrong password shows a red *로그인 ID 또는 비밀번호가 맞지 않습니다.* After sign-in the settings page opens. Both pages show the same group at the top right: the gear icon (설정; green on the settings page) and the account button (a round initial, `<ADMIN_DISPLAY_NAME>` and ▾). Clicking the account button shows the display name, the login, the role tag (관리자) and **로그아웃**. The intake page opens from **접수 화면으로** or the OpsFlow logo without asking again, and its step indicator (1·2·3) sits above the title. **로그아웃** returns to the sign-in page with *로그아웃했습니다.* A login in `users` but not in `opsflow_member` sees *접근 권한 없음* on the settings page.
- **If it fails:** the browser's own grey sign-in box appears: the old template is still in use; repeat step 5F.2.7. *로그인 시도가 너무 많습니다*: wait a minute. *확인하지 못함 (HTTP 404)* on the settings page: the workflow is not published. A sign-in lasts 12 hours; after that the next action returns to the sign-in page with *로그인이 만료되었습니다*.
- **Source:** Recorded on the pilot (2026-12-19); before that, the flow was checked locally in Chromium through the `nginx:stable-alpine` image (2026-12-19).

> **Placeholder** `<INTAKE_LOCAL_PORT>`: the local port of the Tabby forward to `127.0.0.1:8080` that you already use for the intake web. Check it in Tabby → *Private VM* profile → **Ports**.

### 5F.3.1 Put the backend values in `.env`

From stage 5F.3 the settings page talks to its own small server, the container `backend` ([`services/backend/`](../../services/backend/), Node.js), instead of n8n (owner decision 2026-12-20: the settings change often, so the code is deployed from the repository with `git pull` and a rebuild, not built node by node in n8n). One container serves everything the settings page needs: who is signed in (`/me`), the overview (5F.3), customer routes (5F.4), and switches, Jira address, AI reset, holidays and members (5F.5). nginx keeps the sign-in and passes only signed-in requests, with the shared key and the user ID, over the Docker network; the container opens no port on the VM.

The container needs a Slack bot token for test messages and a read-only Jira token for the Customer options. n8n keeps its own copies; the values here are only for `backend`.

- **Where:** Slack app settings, Atlassian Administration, then VM shell in `<PILOT_DIR>`.
- **Do:**
  1. Copy the Slack **Bot User OAuth Token** (`xoxb-…`) from the OpsFlow app's **OAuth & Permissions** page ([Phase 5B, step 5B.2](phase-5b.md)).
  2. In Atlassian Administration → **Directory** → **Service accounts** → `opsflow-bot` → **Create credentials**, create an API token named `opsflow-backend-read`, app Jira, classic scope `read:jira-work` only, expiry `2027-06-30` ([Phase 3, step 3.7](phase-3.md#37-create-the-service-account-and-its-api-tokens)). Copy it once.
  3. Add the values to `.env` without showing them on screen. Each `read` asks for one value.
- **Paste:**

  ```bash
  cd <PILOT_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  add() { sudo grep -q "^$1=" .env || printf '%s=%s\n' "$1" "$2" | sudo tee -a .env >/dev/null; }
  read -r -s -p 'Slack bot token: ' v; echo; add OPSFLOW_SLACK_BOT_TOKEN "$v"
  read -r -s -p 'Jira read token: ' v; echo; add OPSFLOW_JIRA_API_TOKEN "$v"
  read -r -p 'Jira API base (https://api.atlassian.com/ex/jira/...): ' v; add OPSFLOW_JIRA_API_BASE "$v"
  read -r -p 'service account email: ' v; add OPSFLOW_JIRA_EMAIL "$v"
  read -r -p 'project key: ' v; add OPSFLOW_JIRA_PROJECT_KEY "$v"
  read -r -p 'issue type ID: ' v; add OPSFLOW_JIRA_ISSUE_TYPE_ID "$v"
  read -r -p 'customer field ID (customfield_...): ' v; add OPSFLOW_JIRA_CUSTOMER_FIELD "$v"
  unset v; unset -f add
  sudo grep -o '^OPSFLOW_SLACK_BOT_TOKEN=\|^OPSFLOW_JIRA_[A-Z_]*=' .env | sort | uniq -c
  ```

- **Success:** eight lines, each starting with `1`: the seven keys above and `OPSFLOW_JIRA_BROWSE_BASE=` from the intake web ([Phase 5A](phase-5a.md)). Values are not printed.
- **If it fails:** a `2` in front of a key: it was already there; open `.env` with `sudo vi .env` and keep one line for it. `OPSFLOW_JIRA_BROWSE_BASE` missing: the intake web was set up differently; it is not needed by `backend`.
- **Source:** Reconstructed.

> **Placeholders**
> - `<JIRA_API_BASE>` (asked as *Jira API base*): `https://api.atlassian.com/ex/jira/<CLOUD_ID>` ([Phase 3, step 3.5](phase-3.md#35-find-the-cloud-id)).
> - `<SERVICE_ACCOUNT_EMAIL>` (asked as *service account email*): the email of `opsflow-bot` on its service account page ([Phase 3, step 3.7](phase-3.md#37-create-the-service-account-and-its-api-tokens)).
> - `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`, `<CF_CUSTOMER>` (project key, issue type ID, customer field ID): [Phase 3, step 3.4](phase-3.md#34-read-create-metadata-and-note-the-ids), the same values the draft API uses.

### 5F.3.2 Apply migration 0008 and start `backend`

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** apply [`0008_settings_admin.sql`](../../db/migrations/0008_settings_admin.sql) once (it lets `opsflow_backend` add and delete holidays and delete, not read, AI judgements), copy the server code, replace the Compose override with the repository version (it adds the `backend` service), and build and start the container.
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0008_settings_admin.sql
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose config --services
  sudo docker compose up -d --build backend
  sleep 5; sudo docker compose ps backend
  sudo docker compose exec backend wget -qO- http://127.0.0.1:8090/healthz; echo
  sudo docker compose logs --tail 5 backend
  ```

- **Success:** the migration prints `BEGIN`, `GRANT`, `GRANT`, `COMMIT`; `config --services` lists `backend` with the others; `backend` is `Up` (later `healthy`); `healthz` prints `{"status":"ok"}`; the log shows `opsflow-backend listening on 8090`.
- **If it fails:**
  - `npm error` during the build: the VM cannot reach `registry.npmjs.org`; check outbound HTTPS from the VM.
  - `{"status":"db_unavailable"}` or `password authentication failed` in the log: `OPSFLOW_BACKEND_DB_PASSWORD` in `.env` differs from the `opsflow_backend` password of step 5F.2.1.
  - `OPSFLOW_BACKEND_KEY가 없거나 너무 짧습니다`: `OPSFLOW_BACKEND_KEY` is missing from `.env`.
  - To go back: copy the `.bak-…` override back and run `sudo docker compose up -d --remove-orphans`.
- **Source:** Reconstructed; the image was built from this folder and run locally (2026-12-20): `healthz` `200`, the process runs as `node`, not root.

### 5F.3.3 Point nginx at `backend` and update the pages

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** copy the template (its four `/api/backend/v1/` locations now go to `backend:8090` instead of n8n), the settings page and the shared top bar, restart `frontend`, and check through nginx.
- **Paste:**

  ```bash
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp ~/opsflow-repo/web/intake/assets/app.css frontend/html/assets/app.css
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo docker compose up -d --no-deps --force-recreate frontend
  h=http://127.0.0.1:8080; j=$(mktemp)
  read -r -p 'login: ' u; read -r -s -p 'password: ' p; echo
  printf '{"login":"%s","password":"%s"}' "$u" "$p" | curl -s -o /dev/null -c "$j" -w 'sign in %{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' --data-binary @- "$h/auth/login"
  unset p
  curl -s -b "$j" -w ' HTTP %{http_code}\n' "$h/api/backend/v1/me"
  curl -s -b "$j" -o /dev/null -w 'overview %{http_code}\n' "$h/api/backend/v1/overview"
  curl -s -b "$j" "$h/api/backend/v1/overview" | grep -o '"jira_error":"[^"]*"'
  curl -s -b "$j" -o /dev/null -w 'settings without header %{http_code}\n' -X POST -H 'Content-Type: application/json' -d '{}' "$h/api/backend/v1/settings"
  rm -f "$j"; unset u j
  ```

- **Success:** `sign in 200`; `/me` answers your member with `"role":"admin"` and `HTTP 200`; `overview 200`; `"jira_error":""`; `settings without header 403`.
- **If it fails:**
  - `/me` `502`: nginx cannot reach `backend`; check `sudo docker compose ps backend`.
  - `/me` `403` with `"reason":"bad_key"`: `frontend` and `backend` read different keys; recreate both with `sudo docker compose up -d --force-recreate frontend backend`.
  - `"jira_error":"Jira HTTP 401"`: the email or the read token of 5F.3.1 is wrong (the whole service account email is needed). `"jira_error":"고객사 필드를 찾지 못했습니다."`: `OPSFLOW_JIRA_CUSTOMER_FIELD` is not the field ID. After changing `.env`, run `sudo docker compose up -d backend`.
- **Source:** Reconstructed; the same template, pages and image were run locally with `nginx:stable-alpine` on one Docker network (2026-12-20): sign-in, `/me`, overview, a holiday added and deleted through nginx and in Chromium, `403` without the request header, and `/me` still `200` after `backend` restarted (nginx finds the new address through Docker DNS).

### 5F.3.4 Retire the n8n workflow `opsflow-admin-api`

- **Where:** n8n.
- **Do:** open `opsflow-admin-api` (built in 5F.2.4, `v1.0.2`) → **Unpublish**, then delete the workflow (it is no longer kept in the repository). Then delete the credentials `opsflow-admin-webhook-key` and `opsflow-admin-postgres` (**Overview** → **Credentials**). Nothing calls them any more. Keep the `.env` keys `OPSFLOW_BACKEND_KEY` and `OPSFLOW_BACKEND_DB_PASSWORD`; `backend` uses them.
- **Success:** `curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5678/webhook/opsflow/admin/v1/me` on the VM prints `404`, and the settings page still opens.
- **If it fails:** the settings page shows *확인하지 못함* after this step: step 5F.3.3 was not done, so nginx still sends to n8n.
- **Source:** Reconstructed.

### 5F.3.5 Read the settings page

- **Where:** the browser, `http://localhost:<INTAKE_LOCAL_PORT>/admin/` (Ctrl+Shift+R).
- **Do:** read the sections from top to bottom.
- **Success:** **고객사 연결** lists every Jira Customer option with *연결됨*, *꺼짐*, *채널 없음* or *Jira에 없음*, channel and owners; **알림 설정** shows the three switches, the Jira link address and the AI judgement row; **휴무일** and (for an `admin`) **회원** are filled; **변경 기록** shows the last changes. (After step 5F.5.1 the switches read *기본 적용* and **최근 실행** is gone.) With `?mock=viewer` there are no buttons.
- **If it fails:** a yellow note *Jira 고객사 선택지를 읽지 못해…*: see 5F.3.3. *현황을 불러오지 못했습니다* with **다시 시도**: `backend` is not running.
- **Source:** Reconstructed; checked locally in Chromium (2026-12-20).

### 5F.4.1 Connect a customer from the settings page

Stage 5F.4 lets `admin` and `operator` members connect a customer to a Slack channel, change the channel, the per-customer switch and the main and backup owner, send a test message, and disconnect a customer. The API `POST /api/backend/v1/route` is already in `backend`; this step only checks it. Owners are Slack member IDs, checked by the mention in the test message (owner decision 2026-12-19: no new Slack scope).

- **Where:** the browser, `http://localhost:<INTAKE_LOCAL_PORT>/admin/`.
- **Do:**
  1. In **고객사 연결**, B고객사 shows *채널 없음* and a green **연결하기** button. Click it; a panel opens on the right with the four steps for a new customer.
  2. **Slack 채널 ID** `<TEST_CHANNEL_ID>`, **정 담당 멤버 ID** `<OWNER_SLACK_MEMBER_ID>`, **변경 사유** `5F.4 확인`.
  3. Click **테스트 메시지**. Check the Slack channel: the message mentions the right person.
  4. Click **저장**.
  5. Open B고객사 again (**수정**), click **연결 해제**, then **해제** in the red box. It asks for a reason; type `5F.4 확인 끝` and click **해제** again. This puts the pilot back to B고객사 without a channel.
- **Success:** after step 3 a green note *테스트 메시지를 보냈습니다…*; after step 4 *B고객사 연결을 저장했습니다.*, B고객사 is *연결됨*, and **변경 기록** shows `route.test` and `route.create`; after step 5 B고객사 is *채널 없음* again and the record shows `route.delete` with the reason.
- **If it fails:** *보내지 못했습니다(not_in_channel)…*: run `/invite @OpsFlow` in the channel. *(not_configured)*: `OPSFLOW_SLACK_BOT_TOKEN` is not in `.env`; add it and run `sudo docker compose up -d backend`. *(invalid_auth)*: the token is wrong. A field turns red: the value is a channel name or a display name instead of an ID.
- **Source:** Reconstructed; the API was checked by the automated tests of `backend` against PostgreSQL 16 with a stand-in Slack (2026-12-20): field errors, test sent and `not_in_channel`, create with quotes and `$$` in the name, channel change without a reason refused, disconnect and second disconnect, and the `admin_audit` rows in order.

> **Placeholders**
> - `<TEST_CHANNEL_ID>`: a Slack channel for this check with the bot invited (`/invite @OpsFlow`), not a customer's channel. Slack → the channel name → **About** → **Channel ID** (starts with `C`).
> - `<OWNER_SLACK_MEMBER_ID>`: your own Slack member ID: your profile → **⋮** → **Copy member ID** ([Phase 5E, step 5E.3](phase-5e.md#5e3-set-each-customers-owners)).

### 5F.5.1 Update the pilot and use holidays, members and the Jira address

Stage 5F.5 (with the member screen of Phase 5G, step 5G.4) moves the last everyday `psql` work to the settings page. This step also brings the owner decisions of 2026-12-20 to the pilot. Who may do what:

| Action | What it changes | Roles |
| --- | --- | --- |
| Global switch **켜기** (shown only when one is off, which only `psql` could do) | `alert_setting.enabled`, `ai_enabled`, `check_enabled`; turning one off is refused | `admin` |
| Per-customer **이 고객사 알림 받기** (special cases only) | `alert_route.enabled` (step 5F.4.1) | `admin`, `operator` |
| Jira link address **바꾸기** | `alert_setting.jira_site_url` | `admin` |
| **휴무일** add and delete | `alert_holiday` | `admin`, `operator` |
| **회원** add and change | `opsflow_member`; the last enabled `admin` cannot be demoted or turned off | `admin` |

Every change writes one `admin_audit` row with the previous and new values in the same statement.

- **Where:** VM shell in `<PILOT_DIR>`, then the browser `http://localhost:<INTAKE_LOCAL_PORT>/admin/` signed in with an `admin` member.
- **Do:**
  1. Paste the block below: it applies migration 0010 (takes back the delete right the removed AI reset used), rebuilds `backend` and copies the pages.
  2. Update the two Code nodes of the morning briefing: [Phase 5D, step 5D.13](phase-5d.md).
  3. Reload the settings page (Ctrl+Shift+R). **알림 설정** shows *기본 적용* on the three switches with no button, and no **다시 하기** row.
  4. **Jira 링크 주소** → **바꾸기**: the box shows the current address. Click **취소**.
  5. **휴무일**: pick a date, type a name and click **추가**; then **삭제** it.
  6. **회원**: open your own row, choose another role and click **저장**: while you are the only admin, it answers *마지막 관리자입니다…*. Click **취소**.
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0010_drop_ai_reset.sql
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sleep 5; sudo docker compose ps backend; sudo docker compose logs --tail 3 backend
  ```

- **Success:** the migration prints `BEGIN`, `REVOKE`, `COMMIT`; `backend` is `Up`. On the page: the top left shows the logo and *OpsFlow* as the home link and *설정* as plain text; the gear is not highlighted; the account button shows the name only. Each change shows a short note at the bottom and appears in **변경 기록** (`holiday.add`, `holiday.delete`).
- **If it fails:** the old page (with **끄기** or **최근 실행**): the browser cache; reload with Ctrl+Shift+R. *관리자만 바꿀 수 있는 설정입니다*: the signed-in member is not `admin`. `permission denied for table alert_holiday` in `sudo docker compose logs backend`: migration 0008 of step 5F.3.2 was not applied.
- **Source:** Reconstructed; the rules were checked by the automated tests of `backend` against PostgreSQL 16 (2026-12-20): admin-only actions refused for an operator, turning a global switch off refused and turning one on saved, AI reset refused as an unknown action, Jira address cleaned of a trailing `/` and capitals, holiday add, delete and delete of a missing date, the last admin kept, a member created; the page was checked in Chromium with `?mock=admin` at desktop and phone width.

> **Note:** a member added here still needs a line in the sign-in file to sign in ([admin manual, *Add a person*](../operations-runbook.md)). With one shared team account, members are rarely needed.

### 5F.5.2 Add the guide menus and align the top bar

Added 2026-12-20 at the owner's request. **사용자 가이드** and **관리자 가이드** sit left of the gear on every page and open the Korean part of the [user manual](../user-manual.md) and the [admin manual](../operations-runbook.md) inside OpsFlow (`/help/?doc=user`, `/help/?doc=admin`), behind the same sign-in. On a phone they move into the account menu. The manuals are copied to the server, so the page shows the version that is deployed. The intake page and the settings page also keep the same top bar position now: the long settings page used to shift by the width of the scrollbar.

- **Where:** VM shell in `<PILOT_DIR>`, then the browser.
- **Do:** paste the block below. It copies the guide page and the two manuals into the intake web folder, the new nginx template and the shared page files, then recreates `frontend`.
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo mkdir -p frontend/html/help
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo cp ~/opsflow-repo/docs/user-manual.md frontend/html/help/user-manual.md
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp ~/opsflow-repo/web/intake/assets/app.css frontend/html/assets/app.css
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 3; sudo docker compose ps frontend
  curl -s -o /dev/null -w 'help without sign-in %{http_code}\n' http://127.0.0.1:8080/help/
  curl -s -o /dev/null -w 'manual without sign-in %{http_code}\n' http://127.0.0.1:8080/help/user-manual.md
  ```

- **Success:** `frontend` is `Up`; `help without sign-in 302` and `manual without sign-in 401`. In the browser (Ctrl+Shift+R) the top bar shows **사용자 가이드** and **관리자 가이드** left of the gear; each opens its guide with tables and code blocks; the top bar of the intake page and the settings page sit in the same place.
- **If it fails:** *가이드를 불러오지 못했습니다(HTTP 404)*: the manual files are not in `frontend/html/help/`. `frontend` is `Restarting`: `sudo docker compose logs --tail 20 frontend`; to go back, copy the `.bak-…` template to its name and recreate `frontend`.
- **Source:** Reconstructed; checked locally on 2026-12-20 with the `nginx:stable-alpine` image and the same template: `/help/` without sign-in `302` to the sign-in page and back to the same guide after signing in, manual `200` as `text/markdown` when signed in and `401` without; the page in Chromium at desktop and phone width.

> **Note:** after a manual changes in the repository, run the three `cp` lines for `help` again; no restart is needed.

### 5F.5.3 Stop the top bar flicker and make the guides easier to read

Added 2026-12-20 at the owner's request, after 5F.5.2 was on the pilot. Clicking **사용자 가이드**, **관리자 가이드** or the gear used to flash the top bar: the menu was drawn by a script after the page appeared, and the account name pushed the menu sideways when it arrived. Now the menu is part of each page, the account name from the last page is shown at once, and the name has a fixed minimum width. The guides lose their R1 and U1 codes: each section is named by the task (for example 「신규 고객사 등록」), headings are larger and numbered like the table of contents at the top (1., 1.1; added later the same day).

- **Where:** VM shell in `<PILOT_DIR>`, then the browser.
- **Do:** paste the block below. It copies only page files and the two manuals; nginx is not restarted.
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo cp ~/opsflow-repo/docs/user-manual.md frontend/html/help/user-manual.md
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  ```

- **Success:** in the browser (Ctrl+Shift+R once) moving between the intake page, the settings page and the two guides keeps the top bar still. Each guide opens with a table of contents and section names instead of codes.
- **If it fails:** the top bar still flashes: the old `session.js` is cached; refresh with Ctrl+Shift+R. The guide still shows codes: the manual files were not copied.
- **Source:** Reconstructed; checked locally on 2026-12-20 with the `nginx:stable-alpine` image: on every move between pages, 0 frames without the menu and the menu at the same position; `backend` tests pass (the message text of the quiet-failure alert now names the section).

### 5F.5.4 Show Slack names next to IDs

Added 2026-12-20 at the owner's request. The settings page shows `이름(ID)` for each Slack channel and owner, for example `박가상(U…)` and `#a고객사-알림(C…)`, and shows the name under each ID field of the edit panel as you type. `backend` asks Slack (`users.info`, `conversations.info`) through a new read-only `GET /api/backend/v1/slack-names` and remembers names for ten minutes. This reverses the 2026-12-19 choice of IDs only, and needs three Slack read scopes.

- **Where:** Slack app settings, then the VM shell in `<PILOT_DIR>`, then the browser.
- **Do:**
  1. Add the scopes: admin manual *Add the Slack scopes for names* (`users:read`, `channels:read`, `groups:read`) and reinstall the app.
  2. Paste the block below. It rebuilds `backend`, copies the settings page, the guide, the nginx template and the Compose override (the template since 2026-12-20 needs the gateway variables of the override; on the pilot they keep their defaults), then recreates `frontend`.
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 5; sudo docker compose ps backend frontend
  curl -s -o /dev/null -w 'names without sign-in %{http_code}\n' 'http://127.0.0.1:8080/api/backend/v1/slack-names?ids=U00000000'
  ```

- **Success:** both containers are `Up`; `names without sign-in 401`. In the browser (Ctrl+Shift+R) **고객사 연결** shows names with IDs in brackets; in **수정** a check mark and the name appear under each ID.
- **If it fails:** a yellow note *Slack 이름을 보려면 봇에 … 권한이 필요합니다*: the scope it names is missing or the app was not reinstalled; IDs still work. *Slack에서 찾지 못함*: the ID is wrong or from another workspace. `names without sign-in 404`: the nginx template was not copied.
- **Source:** Reconstructed; checked locally on 2026-12-20: `backend` tests with a fake Slack server (names, unknown IDs, missing scope, cache, unregistered user 403) and the `nginx:stable-alpine` template (401 without sign-in, query passed to `backend`, POST 403); the page in Chromium with the preview data.

### 5F.8.1 Turn on the quiet-failure alert (optional, off)

**Not applied on the pilot (owner decision 2026-12-20):** the team checks runs with the [admin manual](../operations-runbook.md) (*Check every business day*, *Look at run history*) instead. The code stays in `backend` and does nothing while `OPSFLOW_OPS_CHANNEL_ID` is empty. Follow this step only if the team decides to turn it on later.

Stage 5F.8 (owner request 2026-12-20) tells the team when the morning briefing or the daytime check stops quietly. `backend` checks every five minutes, apart from n8n, so it also notices when n8n is down. On a business day (Monday to Friday, not in **휴무일**) it posts once to an operations channel when:

| Run | Deadline (KST) | Alert when | Not expected when |
| --- | --- | --- | --- |
| Morning briefing (09:00) | 09:30 | no `alert_run` row today, or the last one has customers it could not send to | **알림** switch off |
| Daytime check (14:00) | 14:30 | the same for the check | **알림** or **업무 중 확인** switch off |

Each kind is posted at most once a day ([`0009_ops_watch.sql`](../../db/migrations/0009_ops_watch.sql) keeps the record); if Slack refuses the post, it tries again five minutes later. The watch does not cover `backend` itself being down; the daily checks of the admin manual (*Check every business day*, *Look at run history*) cover that.

- **Where:** Slack, then VM shell in `<PILOT_DIR>`.
- **Do:**
  1. In Slack create a private channel for OpsFlow operations (for example *opsflow-ops*), add the people who should be told, and run `/invite @OpsFlow` in it. Copy its channel ID (channel name → **About** → **Channel ID**).
  2. Apply the migration, add the channel ID to `.env`, and recreate `backend`.
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0009_ops_watch.sql
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -p 'ops channel ID: ' v; sudo grep -q '^OPSFLOW_OPS_CHANNEL_ID=' .env || printf 'OPSFLOW_OPS_CHANNEL_ID=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose up -d --build backend
  sleep 5; sudo docker compose logs --tail 5 backend
  ```

- **Success:** the migration prints `BEGIN`, `CREATE TABLE`, `GRANT`, `COMMIT`; the log shows `watch on: briefing 09:30, check 14:30 KST`.
- **Check once (optional, on a business day before 14:00):** set the check deadline to now so the missing 14:00 run triggers an alert, then put it back:

  ```bash
  echo "OPSFLOW_WATCH_CHECK_AT=$(TZ=Asia/Seoul date +%H:%M)" | sudo tee -a .env >/dev/null
  sudo docker compose up -d backend; sleep 45; sudo docker compose logs --tail 3 backend
  sudo sed -i '/^OPSFLOW_WATCH_CHECK_AT=/d' .env
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "DELETE FROM ops_watch_alert WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date AND kind = 'check';"
  sudo docker compose up -d backend
  ```

  The operations channel gets *[OpsFlow 운영 알림] … 업무 중 확인(14:00) 실행 기록이 …까지 없습니다.* and the log shows `watch check missing: sent`. The `DELETE` lets the real 14:30 check run as usual.
- **If it fails:**
  - `watch off: OPSFLOW_OPS_CHANNEL_ID not set`: the ID is missing or is a channel name; it starts with `C` or `G`.
  - `watch check missing: slack not_in_channel` in the log: run `/invite @OpsFlow` in the operations channel. `slack not_configured`: `OPSFLOW_SLACK_BOT_TOKEN` is missing (5F.3.1).
  - `permission denied for table ops_watch_alert`: the migration was not applied.
  - No alert in the optional check: the **알림** or **업무 중 확인** switch is off, today is a holiday, or a check already ran today.
- **Source:** Reconstructed; the rules were checked by unit tests and, as `opsflow_backend`, on PostgreSQL 16 and 17 (2026-12-20): before the deadline, weekends and holidays stay quiet, switches off are not expected, yesterday's run does not count, briefing and check are told apart, failed customers are listed, a later successful run clears it, one alert a day, and a refused Slack post is retried.

> **Placeholder:** the operations channel ID is read by the prompt *ops channel ID*. It is not a customer channel; keep it out of the repository.

### Update `backend` later

- **Where:** VM shell in `<PILOT_DIR>`.
- **Paste:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo docker compose logs --tail 3 backend
  ```

- **Success:** the log ends with `opsflow-backend listening on 8090`. nginx does not need a restart. When a change also touches `web/admin/`, copy that folder too (5F.3.3).

## Exit check

Stage 5F.2 is complete when, on the pilot: without sign-in the intake web and the admin page go to the sign-in page and the admin API answers `401`; one sign-in opens both pages; a signed-in login that is not in `opsflow_member` gets `403` from the admin API; your login gets `200` with the `admin` role; a user header sent by the client is ignored; the admin API answers `403` without the admin key; and `frontend` listens only on `127.0.0.1:8080`. Stages 5F.3 to 5F.5 run in `backend` (built and `healthy`, the n8n branch unpublished). Stage 5F.3 is complete when every enabled member, `viewer` included, sees the switches, every Jira Customer option with its connection state, the recent runs and the change record, and a Jira failure still shows the database values. Stage 5F.4 is complete when an `operator` connects a customer from the page, its test message mentions the right owners, the next morning briefing reaches that channel, a disconnect stops it, every change is in `admin_audit` with previous and new values, and `engineer` and `viewer` members see no edit buttons and get `403` from the route API. Stage 5F.5 is complete when an `admin` turns a switch off and the next scheduled run stops at its first If, a holiday added on the page is skipped by the morning briefing, members are added and changed on the page, the last admin cannot be demoted, every change is in `admin_audit`, and an `operator` can change holidays but not the switches. Stage 5F.8 is complete when `backend` logs `watch on` and a missing run reaches the operations channel once. Record the results in the [rollout plan](../oci-rollout-plan.md#phase-5f-admin-page).

## Notes

- **Same look as the intake web (2026-12-19, owner request):** the admin page (shown as *설정*, owner request 2026-12-19: it is the place for what was done with `psql`, not a separate admin console) uses the intake web's colours, Pretendard font (loaded from the intake web's `/assets/fonts/`, so it is not copied), dark top band and white panels, so both read as one system. The values are copied into `web/admin/assets/app.css`; change both files together.
- **OpsFlow sign-in page instead of the browser box (2026-12-19, owner request):** the browser's Basic authentication box cannot be styled and has no sign-out. The entry now shows its own page in the intake web's look; nginx checks the password itself with njs (built into the official image), so n8n is not called for sign-in or for every file. Passwords are stored only as PBKDF2-SHA256 hashes; the cookie is HttpOnly and SameSite=Strict, lasts 12 hours, and is signed with the account's hash, so a password change or a removed account ends the sign-in at once. Ten attempts per minute per address.
- **One shared team account (2026-12-19, owner plan):** the owner plans one shared account, with the network limited to the company. This works: create one account in `users` and one `opsflow_member` row (role `admin` or `operator`). The change record (`admin_audit.actor`) then shows the shared login, not the person, so ask for a clear *사유* on changes; separate accounts can be added later without other changes. If the entry is opened beyond SSH forwarding to the company network, put HTTPS in front of it first: over plain HTTP the password and cookie cross the network unencrypted (the cookie gets `Secure` automatically when served over HTTPS).
- **Why one entry (2026-12-19, owner decision):** with two nginx servers on two ports the browser keeps a separate Basic sign-in for each, so people signed in twice. Both pages now sit behind one server and one sign-in; what each person may do comes only from their role in `opsflow_member`. Both stay on the VM's loopback address and are reached through SSH forwarding, so a second port added no protection.
- **Why a backend container (2026-12-20, owner decision):** the settings are not a fixed workflow; they change as customers are added. In n8n every change meant rebuilding nodes by hand, where one wrong node name or a trailing space in an If broke it (seen on the pilot in 5F.2.5). `backend` is plain code in the repository with automated tests (`npm test`, PostgreSQL 16 with stand-in Slack and Jira) and is updated with `git pull` and `docker compose up -d --build backend`. The cost is one more container and a second copy of the Slack bot token and a separate read-only Jira token in `.env` ([operations runbook, Credentials](../operations-runbook.md#credentials)). The briefing, the check and the intake APIs stay in n8n.
- **Roles:** `admin` (everything, including members), `operator` (customer channels, owners, per-customer switches, intake), `engineer` (intake; admin page read only), `viewer` (admin page read only; no intake). The admin API returns `can_intake` and `can_write` for the screens; the intake APIs start checking them in step 5G.2.
- **Why a separate database role:** `opsflow_backend` can write only `opsflow_member`, `admin_audit` (insert only), `alert_route` and `alert_setting`, and read `alert_run`, `alert_message` and `alert_holiday`. Since migration 0008 it can also add and delete holidays and delete, but not read, AI judgements. It cannot read mail records. `opsflow_n8n` still owns every table, so a person with the VM shell can change anything; the change record covers changes made through the admin page.
- **Single sign-on later (5G.5):** only the entry changes. A proxy in front of `frontend` sets `X-OpsFlow-User` to the SSO user ID, and `opsflow_member.login` is updated to that ID.

---

## 한국어

### 상태와 범위

- **상태 (2026-12-22):** 2026-12-20부터 운영 VM에서 운영 중: 로그인, 설정 화면, 회원 목록, 가이드(5F.2~5F.5.4). 고객사를 연결했고 휴무일을 등록했습니다. 5F.8은 꺼 둠, 5F.7은 미구축. 아래는 파일럿 때의 기록입니다.
- **파일럿 반영(2026-12-19), 5F.2.1~5F.2.9:** OpsFlow 로그인 페이지로 바꾼 뒤 로그인과 브라우저 확인을 기록했습니다. 5F.2.8의 curl 확인은 예전 Basic 버전에서만 했습니다. 5F.2 단계인 접근제어 뼈대. 같은 날 OpsFlow 로그인 하나로 고침(Phase 5G의 5G.1): 접수 웹과 관리자 페이지가 함께 쓰는 회원 테이블 `opsflow_member`를 만드는 마이그레이션 [`0007_member_access.sql`](../../db/migrations/0007_member_access.sql), 접수 웹(`/`)과 관리자 페이지(`/admin/`)를 로그인 하나 뒤에 여는 입구 하나가 된(2026-12-19부터 브라우저 Basic 인증 창 대신 `/login/`의 OpsFlow 로그인 페이지) [frontend nginx 템플릿](../../deploy/nginx/templates/frontend.conf.template), 별도 `admin-web` 서비스가 없는 [Compose override](../../deploy/compose/compose.override.yaml), [`workflows/opsflow-admin-api/`](https://github.com/haksuperman/opsflow-repo/blob/e3792a3f18566bd744cf2d179501fc9667d5caef/workflows/opsflow-admin-api/)의 관리자 API `/me`, 로그인한 사용자와 역할을 보여 주는 [`web/admin/`](../../web/admin/) 화면. 로컬 확인 결과는 [구축 계획 Phase 5F](../oci-rollout-plan.md#phase-5f-관리자-페이지)에 있습니다.
- **백엔드 컨테이너로 옮김(2026-12-20, 소유자 결정), 로컬 확인, 운영 VM 반영:** 5F.3~5F.5 단계(5G.4 회원 화면 포함)는 n8n 대신 [`services/backend/`](../../services/backend/)의 `backend` 컨테이너가 맡습니다: `GET /api/backend/v1/me`, `/overview`, `POST /api/backend/v1/route`, `/settings`와 마이그레이션 [`0008_settings_admin.sql`](../../db/migrations/0008_settings_admin.sql). 설정 화면에서 현황을 보고, 고객사를 연결하고(연결, 채널·켜기와 끄기·담당자 변경, 테스트 메시지, 연결 해제), 전체 스위치, Jira 링크 주소, AI 판단, 휴무일, 회원을 바꿉니다(5F.3.1~5F.5.1). 5F.2.4의 n8n 가지는 5F.3.4에서 정리하고, 그 파일은 기록으로 [`workflows/opsflow-admin-api/`](https://github.com/haksuperman/opsflow-repo/blob/e3792a3f18566bd744cf2d179501fc9667d5caef/workflows/opsflow-admin-api/)에 남깁니다. 평소 사용법은 [운영 매뉴얼](../operations-runbook.md#한국어)에 있습니다.
- **2026-12-20 변경(소유자 결정), 로컬 확인, 운영 VM 반영(5F.5.1):** 전체 스위치 세 개(아침 브리핑, AI 분석, 14:00 확인)는 모든 고객사에 기본 적용되고 화면에서 끄지 않습니다. 특수한 경우는 고객사별 스위치로 끕니다. AI가 매일 아침 열린 이슈를 모두 판단하므로([Phase 5D의 5D.13](phase-5d.md#한국어)) **AI 판단 다시 하기**를 없앴습니다(마이그레이션 [`0010_drop_ai_reset.sql`](../../db/migrations/0010_drop_ai_reset.sql)). **최근 실행**은 화면에서 빼고, 실행 기록은 `alert_run`과 n8n에 남습니다([관리자 매뉴얼 「실행 기록 보기」](../operations-runbook.md#한국어)). 왼쪽 위는 로고와 *OpsFlow*만 홈 링크이고, 계정 버튼은 이름만 보입니다.
- **가이드 메뉴(2026-12-20 소유자 요청), 로컬 확인, 운영 VM 반영(5F.5.2):** 톱니바퀴 왼쪽 **사용자 가이드**, **관리자 가이드**가 OpsFlow 안의 `/help/`에서 매뉴얼을 엽니다. 접수 화면과 설정 화면의 상단이 더 이상 밀리지 않습니다.
- **상단 깜빡임과 가이드 가독성(2026-12-20 소유자 요청), 로컬 확인, 운영 VM 반영(5F.5.3):** 화면을 옮겨도 상단이 깜빡이지 않습니다. 가이드는 R1/U1 번호 대신 하는 일 제목을 쓰고 맨 위에 목차가 있습니다.
- **Slack ID 옆 이름(2026-12-20 소유자 요청), 로컬 확인, 운영 VM 반영(5F.5.4):** 설정 화면이 채널과 정·부 담당을 `이름(ID)`로 보여 줍니다. Slack 권한 `users:read`, `channels:read`, `groups:read`가 필요합니다. 2026-12-19의 "ID만" 결정을 바꿉니다.
- **선택, 꺼 둠(2026-12-20 소유자 결정):** 5F.8 단계인 `backend`의 조용한 실패 알림([`watch.js`](../../services/backend/src/watch.js), 마이그레이션 [`0009_ops_watch.sql`](../../db/migrations/0009_ops_watch.sql)): 아침 브리핑이나 업무 중 확인이 돌지 않았거나 보내지 못하면 운영 채널에 알림(5F.8.1).
- **미구축:** 5F.7(Slack 목록에서 담당자 고르기). SSO는 [Phase 5G](../oci-rollout-plan.md#phase-5g-로그인과-회원)의 5G.5. 설정 화면을 쓸 수 없을 때는 고객사 경로와 담당자를 `psql`로 넣습니다([Phase 5B의 5B.5](phase-5b.md#한국어), [Phase 5E의 5E.3](phase-5e.md#한국어)).
- 요구사항: [5. 관리자 페이지](../requirements.md#5-관리자-페이지)의 AD-01~10과 [6. 로그인과 회원](../requirements.md#6-로그인과-회원)의 MB-01~06.
- **이 단계부터 접수 웹도 로그인을 묻습니다.** 접수 웹을 쓰는 사람은 로그인 파일(5F.2.6)의 계정으로 들어갑니다. 팀 공용 계정 하나로도 됩니다. 접수 API가 `opsflow_member`를 확인하는 것은 5G.2입니다.
- **단계 번호:** 구축 계획은 5F를 5F.1~5F.7 단계로 나눕니다. 이 가이드의 단계 번호는 그 단계를 앞에 붙여, 5F.2.3은 5F.2 단계의 3번째 작업입니다.
- **근거:** 아래 모든 단계는 *재구성*입니다. 이 저장소의 파일과 공식 문서로 쓰고 로컬에서 확인했지만 파일럿에서는 아직 실행하지 않았습니다. 파일럿에서 화면을 확인하고 통과하면 *기록됨*으로 바꿉니다.

### 시작 전에

- [5B](phase-5b.md#한국어)와 [5E](phase-5e.md#한국어)가 구축되어 `alert_route`, `alert_setting`, `alert_run`, `alert_message`, `alert_holiday`가 있습니다(마이그레이션 0001~0006).
- 접수 웹이 실행 중이고([Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)), VM의 `~/opsflow-repo`에 저장소가 있습니다.
- `<PILOT_DIR>`의 VM 셸과 SSH 포워딩으로 연 n8n 편집기([Phase 1의 1.8](phase-1.md#18-tabby에-접속-저장하기)).

> **자리표시자** `<PILOT_DIR>`: 파일럿 Compose 프로젝트 폴더([Phase 3의 3.1](phase-3.md#31-원본-compose-프로젝트-확인)).

### 워크플로 한눈에 보기

브라우저 → `frontend` nginx(`127.0.0.1:8080`, `/`와 `/admin/`에 로그인 페이지 `/login/`과 세션 쿠키 하나, `/api/backend/`에 `X-OpsFlow-User`와 관리자 키를 붙임) → 5F.3부터 `backend` 컨테이너(Docker 내부망의 `backend:8090`, VM에 포트 없음) → `opsflow_backend`로 PostgreSQL, 테스트 메시지는 Slack `chat.postMessage`, 고객사 선택지는 Jira 생성 메타데이터.

5F.3.3 전까지는 같은 경로가 5F.2.4에서 만든 n8n 워크플로 `opsflow-admin-api`로 갔습니다:

`Webhook - 내 정보 요청 수신` → `Code - 회원 요청 확인` → `Postgres - 회원 역할 조회` → `Code - 내 정보 응답 구성` → `If - 접근 허용` → `Respond - 내 정보`(200) 또는 `Respond - 접근 거부`(403)

### 단계

#### 5F.2.1 `.env`에 키 추가와 DB 계정 만들기

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 화면에 출력하지 않고 `.env`에 두 값을 추가합니다: 관리자 Webhook 키와 새 DB 계정 `opsflow_backend`의 비밀번호. 그다음 DB 슈퍼유저로 계정을 만듭니다. 비밀번호는 표준 입력으로 넘겨 프로세스 목록에 보이지 않게 합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <PILOT_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo grep -q '^OPSFLOW_BACKEND_KEY=' .env || printf 'OPSFLOW_BACKEND_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -q '^OPSFLOW_BACKEND_DB_PASSWORD=' .env || printf 'OPSFLOW_BACKEND_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_BACKEND_KEY=\|^OPSFLOW_BACKEND_DB_PASSWORD=' .env
  pw=$(sudo grep '^OPSFLOW_BACKEND_DB_PASSWORD=' .env | cut -d= -f2-)
  printf "CREATE ROLE opsflow_backend LOGIN PASSWORD '%s';\nGRANT CONNECT ON DATABASE opsflow TO opsflow_backend;\n" "$pw" \
    | sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1
  unset pw
  sudo docker compose exec -T postgres psql -U postgres -d postgres -c "SELECT rolname, rolcanlogin, rolsuper FROM pg_roles WHERE rolname = 'opsflow_backend';"
  ```

- **성공 시:** `grep -c` 줄이 `2`를 출력하고, `CREATE ROLE`과 `GRANT`가 나오며, 마지막 조회가 `opsflow_backend | t | f`입니다.
- **실패 시 확인:** `role "opsflow_backend" already exists`: 이미 만들었습니다. `CREATE ROLE` 줄을 빼거나, 같은 `printf … |` 방식으로 `ALTER ROLE opsflow_backend PASSWORD '…'`를 실행해 비밀번호를 다시 맞춥니다. `role "postgres" does not exist`: 슈퍼유저 이름이 다릅니다. `compose.yaml`의 `POSTGRES_USER`를 확인합니다(파일럿 준비 스크립트는 기본값 `postgres`).
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 계정 명령은 로컬 PostgreSQL 16에서 확인.

#### 5F.2.2 마이그레이션 0007 적용과 첫 관리자 등록

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 저장소를 받고 [`0007_member_access.sql`](../../db/migrations/0007_member_access.sql)을 `opsflow_n8n`으로 한 번 적용한 뒤, 자신을 첫 관리자 회원으로 넣고 `admin_audit`에 기록합니다. `psql`로 넣는 회원은 첫 관리자 하나뿐이고, 이후 회원은 관리자 페이지의 회원 관리 화면(5G.4)에서 넣습니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0007_member_access.sql
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 <<'SQL'
  INSERT INTO opsflow_member (login, role, display_name) VALUES ('<ADMIN_LOGIN>', 'admin', '<ADMIN_DISPLAY_NAME>');
  INSERT INTO admin_audit (actor, action, target, after, reason)
    VALUES ('<ADMIN_LOGIN>', 'member.bootstrap', '<ADMIN_LOGIN>', '{"role": "admin"}', '첫 관리자 등록(psql)');
  SELECT login, role, enabled FROM opsflow_member;
  SQL
  ```

- **성공 시:** 마이그레이션이 `BEGIN`, `CREATE TABLE` 두 번, `CREATE INDEX`, 여러 `GRANT`, `COMMIT`을 출력하고, 마지막 조회가 `<ADMIN_LOGIN> | admin | t`입니다.
- **실패 시 확인:** `role "opsflow_backend" does not exist`: 5F.2.1을 하지 않았습니다. 마이그레이션 전체가 되돌려졌으니 5F.2.1을 하고 다시 실행합니다. `relation "opsflow_member" already exists`: 이미 적용했습니다. 다시 실행하지 않습니다. `violates check constraint "opsflow_member_login_check"`: 로그인 ID는 영문, 숫자, `.`, `_`, `@`, `-`만 2~64자입니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 마이그레이션 0001~0007과 이 입력은 로컬 PostgreSQL 16에서 확인.

> **자리표시자**
> - `<ADMIN_LOGIN>`: OpsFlow(접수 웹과 관리자 페이지)에서 쓸 로그인 ID. 예: 도메인을 뺀 회사 계정 이름. 5F.2.6에서 만드는 사용자 이름과 정확히 같아야 합니다.
> - `<ADMIN_DISPLAY_NAME>`: 화면 위에 보일 이름. 비공개 DB에만 둡니다.

#### 5F.2.3 n8n 자격 증명 두 개 만들기

> **사용 종료(2026-12-20):** 5F.2.3~5F.2.5는 n8n 워크플로 `opsflow-admin-api`를 만드는 단계였고, 5F.3에서 `backend` 컨테이너가 대신합니다. 새로 구축할 때는 건너뛰고 5F.2.2 바로 뒤에 5F.3.1~5F.3.3을 합니다. 그러면 5F.2.8 확인은 `backend`로 갑니다. 파일럿 기록으로 단계만 남겨 둡니다. 워크플로 파일은 저장소에서 지웠고, 링크는 파일이 있던 마지막 버전을 가리킵니다.

- **화면:** n8n → **Overview** → **Create** → **Credential**.
- **할 일:** 아래 이름 그대로 두 개를 만듭니다.

  | 이름 | 유형 | 값 |
  | --- | --- | --- |
  | `opsflow-admin-webhook-key` | Header Auth | **Name** `X-OpsFlow-Backend-Key`, **Value** `<BACKEND_KEY>` |
  | `opsflow-admin-postgres` | Postgres | **Host** `postgres`, **Database** `opsflow`, **User** `opsflow_backend`, **Password** `<ADMIN_DB_PASSWORD>`, **Port** `5432`, **SSL** *Disable* |

- **성공 시:** 둘 다 저장되고 Postgres는 **Test**를 통과합니다.
- **실패 시 확인:** Postgres *password authentication failed*: `.env`에서 값을 다시 복사합니다(공백·줄바꿈 없이). *permission denied for database*: 5F.2.1의 `GRANT CONNECT`를 하지 않았습니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 [Phase 3의 3.8](phase-3.md#38-n8n-자격-증명-만들기) 기존 자격 증명을 바탕으로 씀.

> **자리표시자**(각각 내 화면에서만 확인)
> - `<BACKEND_KEY>`: `sudo grep '^OPSFLOW_BACKEND_KEY=' .env | cut -d= -f2-`. 접수 웹 키와 달라서 접수 API 호출로는 관리자 API에 닿지 못합니다.
> - `<ADMIN_DB_PASSWORD>`: `sudo grep '^OPSFLOW_BACKEND_DB_PASSWORD=' .env | cut -d= -f2-`.

#### 5F.2.4 워크플로 `opsflow-admin-api` 만들기

- **화면:** n8n → **Overview** → **Create workflow**.
- **할 일:** 이름 `opsflow-admin-api`, 태그 `opsflow`, `admin`, `api`. 아래 순서로 노드를 추가합니다.
  1. **Webhook**, 이름 `Webhook - 내 정보 요청 수신`: **HTTP Method** `GET`, **Path** `opsflow/admin/v1/me`, **Authentication** *Header Auth*, 자격 증명 `opsflow-admin-webhook-key`, **Respond** *Using 'Respond to Webhook' Node*.
  2. **Code**, 이름 `Code - 회원 요청 확인`: *Run Once for All Items*, *JavaScript*. [`code-member-check.js`](https://github.com/haksuperman/opsflow-repo/blob/e3792a3f18566bd744cf2d179501fc9667d5caef/workflows/opsflow-admin-api/code-member-check.js) 전체를 붙여 넣습니다.
  3. **Postgres**, 이름 `Postgres - 회원 역할 조회`: **Credential** `opsflow-admin-postgres`, **Operation** *Execute Query*, **Query**는 [`member-role.sql`](https://github.com/haksuperman/opsflow-repo/blob/e3792a3f18566bd744cf2d179501fc9667d5caef/workflows/opsflow-admin-api/member-role.sql)의 `SELECT` 줄들, **Options** → **Query Parameters**(Expression):

     ```text
     {{ [ $json.login ] }}
     ```

     **Settings** → **Always Output Data** 켬. 등록되지 않은 로그인도 다음 노드로 넘어가게 합니다.
  4. **Code**, 이름 `Code - 내 정보 응답 구성`: *Run Once for All Items*, *JavaScript*. [`code-me-response.js`](https://github.com/haksuperman/opsflow-repo/blob/e3792a3f18566bd744cf2d179501fc9667d5caef/workflows/opsflow-admin-api/code-me-response.js) 전체를 붙여 넣습니다.
  5. **If**, 이름 `If - 접근 허용`. 조건: **Boolean** → `{{ $json.allowed }}` → *is true*.
  6. **true** 쪽에 **Respond to Webhook**, 이름 `Respond - 내 정보`: **Respond With** *JSON*, **Response Code** `200`, **Response Body**(Expression):

     ```text
     {{ JSON.stringify($json.body) }}
     ```

  7. **false** 쪽에 **Respond to Webhook**, 이름 `Respond - 접근 거부`: 같게 하되 **Response Code** `403`.
- **성공 시:** **Execute workflow**를 누르고 VM 셸에서 Webhook 노드에 보이는 테스트 URL을 5F.2.5의 헤더로 부르면, 모든 노드를 지나 두 Respond 노드 중 하나에서 끝납니다.
- **실패 시 확인:** 헤더를 보냈는데 `Code - 회원 요청 확인`이 `login: ""`을 돌려주면, 코드 첫 줄의 노드 이름과 Webhook 노드 이름이 정확히 같은지 봅니다. `Postgres - 회원 역할 조회`에서 출력 없이 멈추면 **Always Output Data**가 꺼져 있습니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 두 Code 파일은 로컬 Node로 일곱 경우(관리자, 표시 이름 없는 엔지니어, 조회, 미등록, 꺼진 회원, 헤더 없음, 형식이 틀린 헤더)를 확인.

#### 5F.2.5 Publish하고 VM에서 403·200 확인

- **화면:** n8n 편집기 → **Publish**, 이어서 `<PILOT_DIR>`의 VM 셸.
- **할 일:** **Version name** `v1.0.0 - 관리자 API 로그인 확인`, **Describe changes** `Webhook·관리자 요청 확인·역할 조회·응답 구성·If·Respond 노드 구성`으로 Publish합니다([Publish 규칙](../../workflows/README.md#publish-버전)). 그다음 운영 URL을 직접 부릅니다.
- **붙여 넣을 내용:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/admin/v1/me
  curl -sS -o /dev/null -w 'no key: HTTP %{http_code}\n' "$url"
  key=$(sudo grep '^OPSFLOW_BACKEND_KEY=' .env | cut -d= -f2-)
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Backend-Key: $key" "$url"
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Backend-Key: $key" -H 'X-OpsFlow-User: not-registered' "$url"
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Backend-Key: $key" -H 'X-OpsFlow-User: <ADMIN_LOGIN>' "$url"
  unset key
  ```

- **성공 시:**
  - `no key: HTTP 403`.
  - `{"status":"forbidden","reason":"no_login"} HTTP 403`.
  - `{"status":"forbidden","reason":"not_registered","login":"not-registered"} HTTP 403`.
  - `{"status":"ok","login":"<ADMIN_LOGIN>","role":"admin","role_label":"관리자","display_name":"<ADMIN_DISPLAY_NAME>","can_intake":true,"can_write":true} HTTP 200`.
- **실패 시 확인:** `The requested webhook "GET opsflow/admin/v1/me" is not registered`와 `404`: Publish하지 않았거나 메서드가 `GET`이 아닙니다. 키를 넣었는데도 `Authorization data is wrong!`와 `403`: Webhook 노드가 다른 자격 증명(예: `opsflow-frontendhook-key`)을 쓰거나 자격 증명 **Value**가 `.env`와 다릅니다. 고친 뒤 **Save**하고 다시 Publish합니다(수정이라 Z를 올림: `v1.0.1 - …`). `500`: **Executions**에서 실패한 노드를 봅니다. `If - 접근 허용`에서 *Wrong type: 'true ' is a string*이면 조건의 `{{ $json.allowed }}` 뒤에 공백이 있습니다. 지우고(또는 **Convert types where required** 켜기) 다시 Publish합니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에

> **자리표시자** `<ADMIN_LOGIN>`: [5F.2.2](#5f22-마이그레이션-0007-적용과-첫-관리자-등록) 참고.

#### 5F.2.6 로그인 계정과 세션 키 만들기

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 로그인 쿠키에 서명하는 세션 키 `OPSFLOW_SESSION_SECRET`을 `.env`에 넣고, `frontend/auth/` 폴더를 만든 뒤 저장소 스크립트로 그 안의 `users` 파일에 첫 계정을 넣습니다. 스크립트는 로그인 ID와 비밀번호(두 번)를 화면에 보이지 않게 묻고 PBKDF2-SHA256 해시만 저장합니다. 팀 공용 계정 하나만 두어도 됩니다(*참고* 참고). 계정을 더 둘 때도 같은 방법으로 넣습니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo grep -q '^OPSFLOW_SESSION_SECRET=' .env || printf 'OPSFLOW_SESSION_SECRET=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_SESSION_SECRET=' .env
  sudo mkdir -p frontend/auth frontend/admin frontend/login frontend/njs
  sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py set frontend/auth/users
  sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py list frontend/auth/users
  ls -l frontend/auth/users
  ```

- **성공 시:** `grep -c`가 `1`, 스크립트가 `added: <ADMIN_LOGIN>`, `list`에 그 로그인, `ls -l`이 `-rw-r--r--`로 시작(폴더가 아니라 파일).
- **실패 시 확인:** `비밀번호는 10자 이상이어야 합니다`: 더 긴 비밀번호를 씁니다. `… 가 폴더입니다`: 예전에 컨테이너가 먼저 떠서 `users` 폴더가 생겼습니다. `sudo rmdir frontend/auth/users` 후 `set` 줄을 다시 실행합니다. `python3: command not found`: `sudo dnf install -y python3`로 설치합니다.
- **참고:** 로그인 ID는 5F.2.2의 `opsflow_member.login`과 정확히 같아야 합니다(대소문자 구분). 비밀번호는 같은 `set` 줄로 바꾸고, 계정은 `sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py delete frontend/auth/users <LOGIN>`으로 지웁니다. 둘 다 재시작 없이 다음 요청부터 적용되고, 그 계정의 기존 로그인은 바로 풀립니다. `<PILOT_DIR>`은 소유자만 읽을 수 있어 `644`로 두어도 다른 VM 사용자에게 해시가 보이지 않습니다. 컨테이너의 nginx 사용자가 읽어야 해서 이 권한이 필요합니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 스크립트로 만든 해시를 같은 `nginx:stable-alpine` 이미지의 로그인 처리가 받아들이는 것을 로컬에서 확인(2026-12-19).

#### 5F.2.7 로그인 페이지·관리자 페이지·접수 웹을 입구 하나로 띄우기

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 로그인 페이지, 관리자 화면, 접수 웹의 `index.html`과 `app.css`(로그아웃 버튼을 불러옴), 로그인 처리 코드(`njs`), nginx 기본 설정 `nginx.conf`, 템플릿을 복사하고 Compose override를 저장소 버전으로 바꾼 뒤 `frontend`를 다시 만듭니다. 이제부터 접수 웹도 로그인한 뒤에만 열립니다.
- **붙여 넣을 내용:**

  ```bash
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp ~/opsflow-repo/web/intake/assets/app.css frontend/html/assets/app.css
  sudo cp ~/opsflow-repo/deploy/nginx/njs/opsflow-auth.js frontend/njs/
  sudo cp ~/opsflow-repo/deploy/nginx/nginx.conf frontend/nginx.conf
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  ls -ld frontend/nginx.conf frontend/auth/users
  sudo docker compose config --services
  sudo docker compose up -d --no-deps --force-recreate frontend
  sudo docker compose ps frontend
  sudo ss -ltnp | grep ':8080'
  ```

- **성공 시:** `ls -ld` 두 줄이 `-`로 시작(파일), `config --services`에 `postgres`, `n8n`, `frontend`, `frontend`가 *running*, 수신 주소는 `127.0.0.1:8080` 하나뿐.
- **실패 시 확인:**
  - `OPSFLOW_SESSION_SECRET is required`나 `OPSFLOW_BACKEND_KEY is required`: 5F.2.6이나 5F.2.1에서 값을 넣지 않았습니다. 모든 `docker compose` 명령이 override 전체를 읽으므로 이것부터 고칩니다.
  - `frontend`가 계속 재시작하고 `sudo docker compose logs --tail 20 frontend`에 `nginx.conf … Is a directory`나 `pread() … failed (21: Is a directory)`: 파일을 복사하기 전에 컨테이너가 떠서 Docker가 같은 이름의 빈 폴더를 만들었습니다. `sudo docker compose stop frontend`, 그 경로를 `sudo rmdir`, 파일을 다시 복사하고 `up -d` 줄을 다시 실행합니다.
  - `dlopen() … ngx_http_js_module.so failed`: 공식 `nginx:stable-alpine` 이미지가 아닙니다. override의 이미지를 그대로 씁니다.
  - 되돌리기: `.bak-…` 파일 두 개를 템플릿과 override 자리에 복사하고 `up -d` 줄을 다시 실행합니다.
- **Basic 인증 버전에서 바꿀 때(파일럿, 2026-12-19):** 5F.2.6과 5F.2.7을 그대로 한 뒤 `sudo rm -rf frontend/htpasswd`로 예전 파일을 지웁니다.
- **나중에 갱신할 때:** `git -C ~/opsflow-repo pull --ff-only`, 앞의 `cp` 여덟 줄 반복, `sudo docker compose restart frontend`. 접수 웹 자체 갱신은 [Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)와 같습니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 [Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)를 바탕으로 쓰고, 같은 `nginx:stable-alpine` 이미지(nginx 1.30, njs 1.0)에서 이 설정으로 시작하는 것을 로컬에서 확인.

#### 5F.2.8 nginx로 로그인과 헤더 확인

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 브라우저처럼 curl로 로그인해서(쿠키 파일은 `/tmp`에 두고 끝에 지움) 모든 문을 확인합니다.
- **붙여 넣을 내용:** 로그인 ID와 비밀번호를 묻습니다.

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
  curl -s -o /dev/null -b "$j" -w 'POST: %{http_code}\n' -X POST "$h/api/backend/v1/me"
  for x in /rest/login /webhook-test/x /admin/x; do printf '%s ' "$x"; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h$x"; done
  printf 'sign out '; curl -s -o /dev/null -b "$j" -c "$j" -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' "$h/auth/logout"
  printf 'after sign out '; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h/api/backend/v1/me"
  rm -f "$j"; unset u j
  ```

- **성공 시:** 로그인 없이 `/`는 `302 …/login/`, `/admin/`은 `302 …/login/?next=/admin/`, `/assets/app.js`와 `/api/backend/v1/me`는 `401`, `/login/`은 `200`. `wrong password 401`, `sign in 200`, 세 화면 `200`, 두 `/me` 호출 모두 내 `"status":"ok"` 응답과 `HTTP 200`(curl이 보낸 헤더는 nginx가 바꿈), `POST: 403`, 나머지 세 경로 `404`, `sign out 200`, `after sign out 401`. 이동 주소 줄에 비밀번호가 보이지 않습니다.
- **실패 시 확인:** `sign in 500`: `sudo docker compose logs --tail 20 frontend`에 원인이 나옵니다(`OPSFLOW_SESSION_SECRET is missing…`이나 `cannot read /etc/nginx/opsflow/users`). 맞는 비밀번호인데 `sign in 401`: 로그인 ID가 `users`의 줄과 다릅니다(대소문자 구분). `429`: 1분에 10번 넘게 시도했습니다. 1분 기다립니다. `sign in 400`: 비밀번호에 `"`나 `\`가 있으면 이 curl 줄이 처리하지 못합니다. 브라우저(5F.2.9)로 확인합니다. 두 번째 `/me`가 `not-registered`: `frontend/templates/`의 템플릿이 저장소 버전이 아닙니다. `502`: nginx가 Compose 네트워크에서 `n8n`에 닿지 못합니다. `/me`가 `403`과 `not_registered`: `users`의 로그인과 `opsflow_member.login`이 다릅니다.
- **근거:** 재구성. 같은 확인을 로컬에서 `nginx:stable-alpine` 이미지와 n8n 대용 서버로 통과(2026-12-19). 쿠키를 고친 경우(401), 다른 로그인으로 바꾼 경우(401), 비밀번호를 바꾸면 기존 로그인이 풀리는 것, 시도 횟수 제한(429)도 확인.

#### 5F.2.9 브라우저에서 로그인

- **화면:** 접수 웹에 쓰던 기존 포워딩([Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기))으로 연 Windows 브라우저. 새 포워딩은 필요 없습니다.
- **할 일:** `http://localhost:<INTAKE_LOCAL_PORT>/admin/`을 엽니다. OpsFlow 로그인 페이지가 열리면 5F.2.6의 로그인 ID와 비밀번호를 넣습니다. 그다음 제목 위 **접수 화면으로**(또는 왼쪽 OpsFlow 로고), 오른쪽 위 톱니바퀴 아이콘을 차례로 누르고, 마지막으로 계정 이름 → **로그아웃**을 누릅니다.
- **성공 시:** 로그인 페이지가 접수 웹과 같은 모양(어두운 상단 띠, *로그인* 제목과 입력 칸 두 개, 초록 **로그인** 버튼이 있는 흰 카드)입니다. 비밀번호가 틀리면 빨간 *로그인 ID 또는 비밀번호가 맞지 않습니다.*가 보입니다. 로그인하면 설정 화면이 열립니다. 두 화면 모두 오른쪽 위에 같은 묶음이 있습니다. 톱니바퀴 아이콘(설정, 설정 화면에서는 초록색)과 계정 버튼(이름 첫 글자 동그라미, `<ADMIN_DISPLAY_NAME>`, ▾)입니다. 계정 버튼을 누르면 표시 이름, 로그인 ID, 역할 표시(관리자), **로그아웃**이 나옵니다. **접수 화면으로**나 OpsFlow 로고는 다시 묻지 않고 접수 웹을 열고, 접수 웹의 단계 표시(1·2·3)는 제목 위에 있습니다. **로그아웃**하면 로그인 페이지로 돌아가 *로그아웃했습니다.*가 보입니다. `users`에는 있지만 `opsflow_member`에 없는 로그인은 설정 화면에서 *접근 권한 없음*을 봅니다.
- **실패 시 확인:** 브라우저 기본 회색 로그인 창이 뜨면 예전 템플릿이 쓰이고 있습니다. 5F.2.7을 다시 합니다. *로그인 시도가 너무 많습니다*: 1분 기다립니다. 설정 화면의 *확인하지 못함 (HTTP 404)*: 워크플로를 Publish하지 않았습니다. 로그인은 12시간 유지되고, 지나면 다음 동작에서 *로그인이 만료되었습니다*와 함께 로그인 페이지로 돌아갑니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 로컬에서 `nginx:stable-alpine` 이미지를 거쳐 Chromium으로 확인(2026-12-19).

> **자리표시자** `<INTAKE_LOCAL_PORT>`: 접수 웹에 이미 쓰는 Tabby 포워딩(→ `127.0.0.1:8080`)의 내 PC 쪽 포트. Tabby → *Private VM* 프로필 → **Ports**에서 확인합니다.

#### 5F.3.1 `.env`에 백엔드 값 넣기

5F.3 단계부터 설정 화면은 n8n 대신 전용 작은 서버인 `backend` 컨테이너([`services/backend/`](../../services/backend/), Node.js)와 이야기합니다(2026-12-20 소유자 결정: 설정 기능은 자주 바뀌므로 n8n 화면에서 노드를 하나씩 만들지 않고 저장소 코드를 `git pull`과 다시 빌드로 반영). 컨테이너 하나가 설정 화면에 필요한 것을 모두 맡습니다: 로그인한 사람 확인(`/me`), 현황(5F.3), 고객사 연결(5F.4), 스위치·Jira 주소·AI 다시 하기·휴무일·회원(5F.5). nginx는 로그인을 그대로 맡고, 로그인한 요청만 공용 키와 사용자 ID를 붙여 Docker 내부망으로 넘깁니다. 컨테이너는 VM에 포트를 열지 않습니다.

컨테이너에는 테스트 메시지용 Slack 봇 토큰과 고객사 선택지를 읽을 Jira 읽기 토큰이 필요합니다. n8n은 자기 자격 증명을 그대로 쓰고, 여기 값은 `backend`만 씁니다.

- **화면:** Slack 앱 설정, Atlassian Administration, 그다음 `<PILOT_DIR>`의 VM 셸.
- **할 일:**
  1. OpsFlow 앱의 **OAuth & Permissions** 화면에서 **Bot User OAuth Token**(`xoxb-…`)을 복사합니다([Phase 5B의 5B.2](phase-5b.md#한국어)).
  2. Atlassian Administration → **Directory** → **Service accounts** → `opsflow-bot` → **Create credentials**에서 API 토큰을 만듭니다. 이름 `opsflow-backend-read`, 앱 Jira, classic 스코프는 `read:jira-work` 하나만, 만료 `2027-06-30`([Phase 3의 3.7](phase-3.md#한국어)). 토큰은 한 번만 보이니 바로 복사합니다.
  3. 값을 화면에 보이지 않게 `.env`에 넣습니다. `read`마다 값 하나를 묻습니다.
- **붙여 넣을 내용:**

  ```bash
  cd <PILOT_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  add() { sudo grep -q "^$1=" .env || printf '%s=%s\n' "$1" "$2" | sudo tee -a .env >/dev/null; }
  read -r -s -p 'Slack bot token: ' v; echo; add OPSFLOW_SLACK_BOT_TOKEN "$v"
  read -r -s -p 'Jira read token: ' v; echo; add OPSFLOW_JIRA_API_TOKEN "$v"
  read -r -p 'Jira API base (https://api.atlassian.com/ex/jira/...): ' v; add OPSFLOW_JIRA_API_BASE "$v"
  read -r -p 'service account email: ' v; add OPSFLOW_JIRA_EMAIL "$v"
  read -r -p 'project key: ' v; add OPSFLOW_JIRA_PROJECT_KEY "$v"
  read -r -p 'issue type ID: ' v; add OPSFLOW_JIRA_ISSUE_TYPE_ID "$v"
  read -r -p 'customer field ID (customfield_...): ' v; add OPSFLOW_JIRA_CUSTOMER_FIELD "$v"
  unset v; unset -f add
  sudo grep -o '^OPSFLOW_SLACK_BOT_TOKEN=\|^OPSFLOW_JIRA_[A-Z_]*=' .env | sort | uniq -c
  ```

- **성공 시:** 여덟 줄이 모두 `1`로 시작합니다. 위의 키 일곱 개와 접수 웹이 쓰는 `OPSFLOW_JIRA_BROWSE_BASE=`([Phase 5A](phase-5a.md#한국어))입니다. 값은 나오지 않습니다.
- **실패 시 확인:** 앞 숫자가 `2`인 키: 이미 있던 키입니다. `sudo vi .env`로 열어 한 줄만 남깁니다. `OPSFLOW_JIRA_BROWSE_BASE`가 없음: 접수 웹을 다르게 구성한 경우이며 `backend`에는 필요 없습니다.
- **근거:** 재구성.

> **참고 자리표시자**
> - `<JIRA_API_BASE>`(*Jira API base*로 물음): `https://api.atlassian.com/ex/jira/<CLOUD_ID>`([Phase 3의 3.5](phase-3.md#한국어)).
> - `<SERVICE_ACCOUNT_EMAIL>`(*service account email*로 물음): 서비스 계정 화면에 있는 `opsflow-bot`의 이메일([Phase 3의 3.7](phase-3.md#한국어)).
> - `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`, `<CF_CUSTOMER>`(프로젝트 키, 이슈 유형 ID, 고객사 필드 ID): [Phase 3의 3.4](phase-3.md#한국어). 초안 API가 쓰는 값과 같습니다.

#### 5F.3.2 마이그레이션 0008 적용과 `backend` 띄우기

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** [`0008_settings_admin.sql`](../../db/migrations/0008_settings_admin.sql)을 한 번만 적용합니다(`opsflow_backend`가 휴무일을 추가·삭제하고, AI 판단을 읽지는 못하고 지우기만 할 수 있게 함). 서버 코드를 복사하고, Compose override를 저장소 버전으로 바꾸고(`backend` 서비스가 추가됨), 컨테이너를 빌드해 띄웁니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0008_settings_admin.sql
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose config --services
  sudo docker compose up -d --build backend
  sleep 5; sudo docker compose ps backend
  sudo docker compose exec backend wget -qO- http://127.0.0.1:8090/healthz; echo
  sudo docker compose logs --tail 5 backend
  ```

- **성공 시:** 마이그레이션이 `BEGIN`, `GRANT`, `GRANT`, `COMMIT`을 출력합니다. `config --services`에 다른 서비스와 함께 `backend`가 있습니다. `backend`가 `Up`(잠시 뒤 `healthy`)이고, `healthz`가 `{"status":"ok"}`를 출력하고, 로그에 `opsflow-backend listening on 8090`이 보입니다.
- **실패 시 확인:**
  - 빌드 중 `npm error`: VM이 `registry.npmjs.org`에 닿지 못합니다. VM의 바깥 HTTPS 연결을 확인합니다.
  - `{"status":"db_unavailable"}`나 로그의 `password authentication failed`: `.env`의 `OPSFLOW_BACKEND_DB_PASSWORD`가 5F.2.1에서 만든 `opsflow_backend` 비밀번호와 다릅니다.
  - `OPSFLOW_BACKEND_KEY가 없거나 너무 짧습니다`: `.env`에 `OPSFLOW_BACKEND_KEY`가 없습니다.
  - 되돌리기: `.bak-…` override를 원래 이름으로 복사하고 `sudo docker compose up -d --remove-orphans`를 실행합니다.
- **근거:** 재구성. 이 폴더로 이미지를 빌드해 로컬에서 실행함(2026-12-20): `healthz` `200`, 프로세스는 root가 아닌 `node` 사용자.

#### 5F.3.3 nginx를 `backend`로 돌리고 화면 갱신

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 템플릿(`/api/backend/v1/` 경로 네 개가 이제 n8n 대신 `backend:8090`으로 감), 설정 화면, 공통 상단 띠를 복사하고 `frontend`를 다시 띄운 뒤 nginx를 거쳐 확인합니다.
- **붙여 넣을 내용:**

  ```bash
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp ~/opsflow-repo/web/intake/assets/app.css frontend/html/assets/app.css
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo docker compose up -d --no-deps --force-recreate frontend
  h=http://127.0.0.1:8080; j=$(mktemp)
  read -r -p 'login: ' u; read -r -s -p 'password: ' p; echo
  printf '{"login":"%s","password":"%s"}' "$u" "$p" | curl -s -o /dev/null -c "$j" -w 'sign in %{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' --data-binary @- "$h/auth/login"
  unset p
  curl -s -b "$j" -w ' HTTP %{http_code}\n' "$h/api/backend/v1/me"
  curl -s -b "$j" -o /dev/null -w 'overview %{http_code}\n' "$h/api/backend/v1/overview"
  curl -s -b "$j" "$h/api/backend/v1/overview" | grep -o '"jira_error":"[^"]*"'
  curl -s -b "$j" -o /dev/null -w 'settings without header %{http_code}\n' -X POST -H 'Content-Type: application/json' -d '{}' "$h/api/backend/v1/settings"
  rm -f "$j"; unset u j
  ```

- **성공 시:** `sign in 200`, `/me`가 내 회원과 `"role":"admin"`, `HTTP 200`, `overview 200`, `"jira_error":""`, `settings without header 403`.
- **실패 시 확인:**
  - `/me`가 `502`: nginx가 `backend`에 닿지 못합니다. `sudo docker compose ps backend`를 봅니다.
  - `/me`가 `403`과 `"reason":"bad_key"`: `frontend`와 `backend`가 다른 키를 읽고 있습니다. `sudo docker compose up -d --force-recreate frontend backend`로 둘 다 다시 만듭니다.
  - `"jira_error":"Jira HTTP 401"`: 5F.3.1의 이메일이나 읽기 토큰이 틀렸습니다(서비스 계정 이메일 전체가 필요). `"jira_error":"고객사 필드를 찾지 못했습니다."`: `OPSFLOW_JIRA_CUSTOMER_FIELD`가 필드 ID가 아닙니다. `.env`를 고친 뒤 `sudo docker compose up -d backend`를 실행합니다.
- **근거:** 재구성. 같은 템플릿, 화면, 이미지를 `nginx:stable-alpine`과 한 Docker 네트워크에서 로컬로 실행함(2026-12-20): 로그인, `/me`, 현황, nginx를 거친 휴무일 추가·삭제와 Chromium 화면, 요청 헤더 없이 `403`, `backend`를 다시 시작한 뒤에도 `/me` `200`(nginx가 Docker DNS로 새 주소를 찾음).

#### 5F.3.4 n8n 워크플로 `opsflow-admin-api` 정리

- **화면:** n8n.
- **할 일:** `opsflow-admin-api`(5F.2.4에서 만든 `v1.0.2`)를 열고 **Unpublish**한 뒤 워크플로를 삭제합니다(저장소에도 더 이상 없습니다). 그다음 자격 증명 `opsflow-admin-webhook-key`와 `opsflow-admin-postgres`를 지웁니다(**Overview** → **Credentials**). 이제 이것들을 부르는 곳이 없습니다. `.env`의 `OPSFLOW_BACKEND_KEY`와 `OPSFLOW_BACKEND_DB_PASSWORD`는 `backend`가 쓰므로 그대로 둡니다.
- **성공 시:** VM에서 `curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5678/webhook/opsflow/admin/v1/me`가 `404`를 출력하고, 설정 화면은 계속 열립니다.
- **실패 시 확인:** 이 단계 뒤에 설정 화면이 *확인하지 못함*을 보이면 5F.3.3을 하지 않아 nginx가 아직 n8n으로 보내고 있는 것입니다.
- **근거:** 재구성.

#### 5F.3.5 설정 화면 읽기

- **화면:** 브라우저 `http://localhost:<INTAKE_LOCAL_PORT>/admin/`(Ctrl+Shift+R).
- **할 일:** 위에서 아래로 영역을 읽습니다.
- **성공 시:** **고객사 연결**에 Jira 고객사 선택지마다 *연결됨*, *꺼짐*, *채널 없음*, *Jira에 없음* 중 하나와 채널, 담당자가 보입니다. **알림 설정**에 스위치 세 개, Jira 링크 주소, AI 판단 줄이 있습니다. **휴무일**과 (`admin`이면) **회원**이 채워져 있습니다. **변경 기록**에 최근 변경이 보입니다(5F.5.1 뒤에는 스위치가 *기본 적용*으로 보이고 **최근 실행**은 없습니다). `?mock=viewer`로 열면 버튼이 없습니다.
- **실패 시 확인:** 노란 안내 *Jira 고객사 선택지를 읽지 못해…*: 5F.3.3을 봅니다. **다시 시도**가 있는 *현황을 불러오지 못했습니다*: `backend`가 실행 중이 아닙니다.
- **근거:** 재구성. 로컬 Chromium에서 확인함(2026-12-20).

#### 5F.4.1 설정 화면에서 고객사 연결

5F.4 단계에서는 `admin`과 `operator` 회원이 고객사를 Slack 채널에 연결하고, 채널·고객사별 켜기와 끄기·정·부 담당을 바꾸고, 테스트 메시지를 보내고, 연결을 해제합니다. API `POST /api/backend/v1/route`는 이미 `backend`에 있으므로 이 단계는 확인만 합니다. 담당자는 Slack 멤버 ID로 넣고 테스트 메시지의 멘션으로 확인합니다(2026-12-19 소유자 결정: Slack 권한을 늘리지 않음).

- **화면:** 브라우저 `http://localhost:<INTAKE_LOCAL_PORT>/admin/`.
- **할 일:**
  1. **고객사 연결**에서 B고객사가 *채널 없음*과 초록 **연결하기** 버튼으로 보입니다. 누르면 오른쪽에 새 고객사 네 단계가 있는 패널이 열립니다.
  2. **Slack 채널 ID** `<TEST_CHANNEL_ID>`, **정 담당 멤버 ID** `<OWNER_SLACK_MEMBER_ID>`, **변경 사유** `5F.4 확인`.
  3. **테스트 메시지**를 누르고 Slack 채널에서 맞는 사람이 멘션됐는지 봅니다.
  4. **저장**을 누릅니다.
  5. B고객사를 다시 열고(**수정**) **연결 해제** → 빨간 상자의 **해제**를 누릅니다. 사유를 물으면 `5F.4 확인 끝`을 넣고 **해제**를 한 번 더 누릅니다. 파일럿을 채널 없는 B고객사로 되돌리는 단계입니다.
- **성공 시:** 3번 뒤 초록 안내 *테스트 메시지를 보냈습니다…*, 4번 뒤 *B고객사 연결을 저장했습니다.*와 B고객사 *연결됨*, **변경 기록**에 `route.test`와 `route.create`. 5번 뒤 B고객사가 다시 *채널 없음*이고 기록에 사유와 함께 `route.delete`.
- **실패 시 확인:** *보내지 못했습니다(not_in_channel)…*: 채널에서 `/invite @OpsFlow`. *(not_configured)*: `.env`에 `OPSFLOW_SLACK_BOT_TOKEN`이 없습니다. 넣고 `sudo docker compose up -d backend`. *(invalid_auth)*: 토큰이 틀렸습니다. 칸이 빨개지면 ID가 아니라 채널 이름이나 표시 이름을 넣은 것입니다.
- **근거:** 재구성. `backend`의 자동 테스트로 PostgreSQL 16과 가짜 Slack에 확인함(2026-12-20): 칸 오류, 테스트 전송과 `not_in_channel`, 이름에 따옴표와 `$$`가 있는 연결, 사유 없는 채널 변경 거부, 연결 해제와 두 번째 해제, `admin_audit` 행 순서.

> **참고 자리표시자**
> - `<TEST_CHANNEL_ID>`: 봇을 초대한(`/invite @OpsFlow`) 확인용 Slack 채널. 고객사 채널이 아닙니다. Slack → 채널 이름 → **정보** → **채널 ID**(`C`로 시작).
> - `<OWNER_SLACK_MEMBER_ID>`: 내 Slack 멤버 ID. 프로필 → **⋮** → **멤버 ID 복사**([Phase 5E의 5E.3](phase-5e.md#한국어)).

#### 5F.5.1 파일럿 갱신과 휴무일·회원·Jira 주소 쓰기

5F.5 단계(Phase 5G의 5G.4 회원 화면 포함)는 평소 `psql`로 하던 남은 작업을 설정 화면으로 옮깁니다. 이 단계에서 2026-12-20 소유자 결정도 파일럿에 반영합니다. 누가 무엇을 할 수 있는지는 이렇습니다.

| 작업 | 바뀌는 곳 | 역할 |
| --- | --- | --- |
| 전체 스위치 **켜기**(꺼져 있을 때만 보임. 끄는 것은 `psql`로만 가능했음) | `alert_setting.enabled`, `ai_enabled`, `check_enabled`. 끄기는 거부 | `admin` |
| 고객사별 **이 고객사 알림 받기**(특수한 경우만) | `alert_route.enabled`(5F.4.1) | `admin`, `operator` |
| Jira 링크 주소 **바꾸기** | `alert_setting.jira_site_url` | `admin` |
| **휴무일** 추가·삭제 | `alert_holiday` | `admin`, `operator` |
| **회원** 추가·변경 | `opsflow_member`. 마지막으로 켜진 `admin`은 역할을 내리거나 끌 수 없음 | `admin` |

모든 변경은 같은 문장 안에서 이전 값과 새 값을 담은 `admin_audit` 행 하나를 남깁니다.

- **화면:** `<PILOT_DIR>`의 VM 셸, 그다음 `admin` 회원으로 로그인한 브라우저 `http://localhost:<INTAKE_LOCAL_PORT>/admin/`.
- **할 일:**
  1. 아래 블록을 붙여 넣습니다. 마이그레이션 0010(없앤 AI 다시 하기가 쓰던 삭제 권한 회수)을 적용하고, `backend`를 다시 빌드하고, 화면 파일을 복사합니다.
  2. 아침 브리핑의 Code 노드 두 개를 바꿉니다: [Phase 5D의 5D.13](phase-5d.md#한국어).
  3. 설정 화면을 강력 새로 고침(Ctrl+Shift+R)합니다. **알림 설정**의 스위치 세 개가 버튼 없이 *기본 적용*이고, **다시 하기** 줄이 없습니다.
  4. **Jira 링크 주소** → **바꾸기**: 상자에 지금 주소가 보입니다. **취소**를 누릅니다.
  5. **휴무일**: 날짜를 고르고 이름을 넣어 **추가**. 그다음 **삭제**.
  6. **회원**: 내 줄을 열어 다른 역할을 고르고 **저장**: 관리자가 나 하나뿐이면 *마지막 관리자입니다…*로 답합니다. **취소**를 누릅니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0010_drop_ai_reset.sql
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sleep 5; sudo docker compose ps backend; sudo docker compose logs --tail 3 backend
  ```

- **성공 시:** 마이그레이션이 `BEGIN`, `REVOKE`, `COMMIT`을 출력하고 `backend`가 `Up`입니다. 화면 왼쪽 위는 로고와 *OpsFlow*만 홈 링크이고 *설정*은 누를 수 없는 글자입니다. 톱니바퀴는 강조되지 않고, 계정 버튼은 이름만 보입니다. 변경마다 아래쪽에 짧은 안내가 뜨고 **변경 기록**에 남습니다(`holiday.add`, `holiday.delete`).
- **실패 시 확인:** 예전 화면(**끄기**나 **최근 실행**이 보임): 브라우저 캐시입니다. Ctrl+Shift+R로 새로 고칩니다. *관리자만 바꿀 수 있는 설정입니다*: 로그인한 회원이 `admin`이 아닙니다. `sudo docker compose logs backend`에 `permission denied for table alert_holiday`: 5F.3.2의 마이그레이션 0008을 적용하지 않았습니다.
- **근거:** 재구성. `backend`의 자동 테스트로 PostgreSQL 16에서 규칙을 확인함(2026-12-20): `operator`의 관리자 전용 작업 거부, 전체 스위치 끄기 거부와 켜기 저장, AI 다시 하기는 없는 작업으로 거부, 끝의 `/`와 대문자를 정리한 Jira 주소, 휴무일 추가·삭제·없는 날짜 삭제, 마지막 관리자 유지, 회원 추가. 화면은 Chromium에서 `?mock=admin`으로 데스크톱·휴대폰 폭 확인.

> **참고:** 여기서 추가한 회원도 로그인하려면 로그인 파일에 한 줄이 있어야 합니다([관리자 매뉴얼 「사람 추가」](../operations-runbook.md#한국어)). 공용 계정 하나로 쓰면 회원을 추가할 일은 드뭅니다.

#### 5F.5.2 가이드 메뉴 넣기와 상단 위치 맞추기

2026-12-20 소유자 요청으로 추가. 모든 화면의 톱니바퀴 왼쪽에 **사용자 가이드**와 **관리자 가이드**가 있고, [사용자 매뉴얼](../user-manual.md#한국어)과 [관리자 매뉴얼](../operations-runbook.md#한국어)의 한국어 부분을 OpsFlow 안에서 같은 로그인 뒤로 보여 줍니다(`/help/?doc=user`, `/help/?doc=admin`). 휴대폰에서는 계정 메뉴 안으로 들어갑니다. 매뉴얼은 서버에 복사하므로 배포된 버전이 보입니다. 접수 화면과 설정 화면의 상단 위치도 이제 같습니다. 긴 설정 화면은 스크롤바 폭만큼 상단이 밀렸었습니다.

- **화면:** `<PILOT_DIR>`의 VM 셸, 그다음 브라우저.
- **할 일:** 아래 블록을 붙여 넣습니다. 가이드 화면과 매뉴얼 두 개를 접수 웹 폴더에, 새 nginx 템플릿과 공통 화면 파일을 복사하고 `frontend`를 다시 만듭니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo mkdir -p frontend/html/help
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo cp ~/opsflow-repo/docs/user-manual.md frontend/html/help/user-manual.md
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp ~/opsflow-repo/web/intake/assets/app.css frontend/html/assets/app.css
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 3; sudo docker compose ps frontend
  curl -s -o /dev/null -w 'help without sign-in %{http_code}\n' http://127.0.0.1:8080/help/
  curl -s -o /dev/null -w 'manual without sign-in %{http_code}\n' http://127.0.0.1:8080/help/user-manual.md
  ```

- **성공 시:** `frontend`가 `Up`, `help without sign-in 302`, `manual without sign-in 401`. 브라우저(Ctrl+Shift+R)에서 톱니바퀴 왼쪽에 **사용자 가이드**와 **관리자 가이드**가 보이고, 누르면 표와 코드 블록이 있는 가이드가 열립니다. 접수 화면과 설정 화면의 상단이 같은 자리에 있습니다.
- **실패 시 확인:** *가이드를 불러오지 못했습니다(HTTP 404)*: `frontend/html/help/`에 매뉴얼 파일이 없습니다. `frontend`가 `Restarting`: `sudo docker compose logs --tail 20 frontend`. 되돌리려면 `.bak-…` 템플릿을 원래 이름으로 복사하고 `frontend`를 다시 만듭니다.
- **근거:** 재구성. 2026-12-20 `nginx:stable-alpine` 이미지와 같은 템플릿으로 로컬 확인: 로그인 없이 `/help/`는 로그인 페이지로 `302`, 로그인 뒤 같은 가이드로 돌아옴, 로그인하면 매뉴얼 `200`(`text/markdown`), 로그인 없으면 `401`. 화면은 Chromium에서 데스크톱·휴대폰 폭 확인.

> **참고:** 저장소에서 매뉴얼이 바뀌면 `help` 줄의 `cp` 세 줄만 다시 실행합니다. 재시작은 필요 없습니다.

#### 5F.5.3 상단 깜빡임 없애기와 가이드 읽기 쉽게

2026-12-20 소유자 요청으로 추가(5F.5.2 파일럿 반영 뒤). **사용자 가이드**, **관리자 가이드**, 톱니바퀴를 누를 때마다 상단이 깜빡였습니다. 화면이 뜬 뒤에 스크립트가 메뉴를 그렸고, 계정 이름이 늦게 들어오면서 메뉴를 옆으로 밀었기 때문입니다. 이제 메뉴는 화면에 처음부터 있고, 이전 화면의 계정 이름을 바로 보여 주며, 이름 자리 폭을 고정했습니다. 가이드에서는 R1, U1 같은 번호를 빼고 하는 일 제목(예: 「신규 고객사 등록」)으로 바꿨고, 제목을 크게 하고 맨 위 목차와 같은 번호(1., 1.1)를 본문 제목에도 붙였습니다(같은 날 추가).

- **화면:** `<PILOT_DIR>`의 VM 셸, 그다음 브라우저.
- **할 일:** 아래 블록을 붙여 넣습니다. 화면 파일과 매뉴얼 두 개만 복사하고 nginx는 재시작하지 않습니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo cp ~/opsflow-repo/docs/user-manual.md frontend/html/help/user-manual.md
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  ```

- **성공 시:** 브라우저에서 Ctrl+Shift+R을 한 번 한 뒤, 접수 화면, 설정 화면, 두 가이드를 오가도 상단이 그대로 있습니다. 가이드는 목차와 하는 일 제목으로 열립니다.
- **실패 시 확인:** 상단이 계속 깜빡이면 예전 `session.js`가 캐시에 있습니다. Ctrl+Shift+R로 새로 고칩니다. 가이드에 번호가 그대로면 매뉴얼 파일이 복사되지 않았습니다.
- **근거:** 재구성. 2026-12-20 `nginx:stable-alpine` 이미지로 로컬 확인: 화면을 옮길 때마다 메뉴 없는 프레임 0개, 메뉴 위치 동일. `backend` 테스트 통과(조용한 실패 알림 문구가 번호 대신 제목을 가리킴).

#### 5F.5.4 Slack ID 옆에 이름 보이기

2026-12-20 소유자 요청으로 추가. 설정 화면이 Slack 채널과 정·부 담당을 `이름(ID)`로 보여 줍니다. 예: `박가상(U…)`, `#a고객사-알림(C…)`. 수정 패널에서는 ID를 입력하면 칸 아래에 이름이 나옵니다. `backend`가 새 조회 전용 `GET /api/backend/v1/slack-names`로 Slack(`users.info`, `conversations.info`)에 묻고, 이름을 10분 동안 기억합니다. 2026-12-19의 "ID만" 결정을 바꾸는 것이라 Slack 읽기 권한 세 개가 필요합니다.

- **화면:** Slack 앱 설정, 그다음 `<PILOT_DIR>`의 VM 셸, 그다음 브라우저.
- **할 일:**
  1. 권한 추가: 관리자 매뉴얼 「Slack 이름 보기 권한 추가」(`users:read`, `channels:read`, `groups:read`)를 하고 앱을 다시 설치합니다.
  2. 아래 블록을 붙여 넣습니다. `backend`를 다시 빌드하고, 설정 화면·가이드·nginx 템플릿·Compose override를 복사한 뒤 `frontend`를 다시 만듭니다(2026-12-20 이후 템플릿은 override의 Gateway 변수가 필요합니다. 파일럿에서는 기본값 그대로입니다).
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 5; sudo docker compose ps backend frontend
  curl -s -o /dev/null -w 'names without sign-in %{http_code}\n' 'http://127.0.0.1:8080/api/backend/v1/slack-names?ids=U00000000'
  ```

- **성공 시:** 두 컨테이너가 `Up`, `names without sign-in 401`. 브라우저(Ctrl+Shift+R) **고객사 연결**에 이름과 괄호 안 ID가 보이고, **수정**에서 ID 칸 아래에 체크 표시와 이름이 나옵니다.
- **실패 시 확인:** 노란 안내 *Slack 이름을 보려면 봇에 … 권한이 필요합니다*: 안내에 나온 권한이 없거나 앱을 다시 설치하지 않았습니다. ID는 그대로 동작합니다. *Slack에서 찾지 못함*: ID가 틀렸거나 다른 워크스페이스의 ID입니다. `names without sign-in 404`: nginx 템플릿이 복사되지 않았습니다.
- **근거:** 재구성. 2026-12-20 로컬 확인: 가짜 Slack 서버로 `backend` 테스트(이름, 없는 ID, 권한 없음, 기억, 미등록 사용자 403), `nginx:stable-alpine` 템플릿(로그인 없이 401, 쿼리가 `backend`로 전달, POST 403), 미리보기 데이터로 Chromium 화면 확인.

#### 5F.8.1 조용한 실패 알림 켜기(선택, 꺼 둠)

**파일럿에는 적용하지 않습니다(2026-12-20 소유자 결정).** 실행 확인은 [관리자 매뉴얼](../operations-runbook.md#한국어)(「영업일마다 확인할 것」, 「실행 기록 보기」)로 합니다. 코드는 `backend`에 남아 있고, `OPSFLOW_OPS_CHANNEL_ID`가 비어 있으면 아무것도 하지 않습니다. 나중에 켜기로 하면 이 단계를 따릅니다.

5F.8 단계(2026-12-20 소유자 요청)는 아침 브리핑이나 업무 중 확인이 조용히 멈추면 팀에 알립니다. `backend`가 n8n과 따로 5분마다 확인하므로 n8n이 멈춘 것도 알아챕니다. 영업일(월~금, **휴무일** 제외)에 다음 경우 운영 채널에 한 번 알립니다.

| 실행 | 마감(KST) | 알리는 경우 | 기대하지 않는 경우 |
| --- | --- | --- | --- |
| 아침 브리핑(09:00) | 09:30 | 오늘 `alert_run` 기록이 없거나, 마지막 실행에 보내지 못한 고객사가 있음 | **알림** 스위치 꺼짐 |
| 업무 중 확인(14:00) | 14:30 | 확인에 대해 같은 경우 | **알림**이나 **업무 중 확인** 스위치 꺼짐 |

종류마다 하루 한 번만 보냅니다([`0009_ops_watch.sql`](../../db/migrations/0009_ops_watch.sql)이 기록). Slack이 전송을 거절하면 5분 뒤 다시 보냅니다. `backend` 자체가 멈춘 것은 이 감시가 잡지 못하므로, 관리자 매뉴얼의 매일 확인(「영업일마다 확인할 것」, 「실행 기록 보기」)이 맡습니다.

- **화면:** Slack, 그다음 `<PILOT_DIR>`의 VM 셸.
- **할 일:**
  1. Slack에 OpsFlow 운영용 비공개 채널(예: *opsflow-ops*)을 만들고, 알림을 받을 사람을 넣고, 채널에서 `/invite @OpsFlow`를 실행합니다. 채널 ID를 복사합니다(채널 이름 → **정보** → **채널 ID**).
  2. 마이그레이션을 적용하고, `.env`에 채널 ID를 넣고, `backend`를 다시 만듭니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0009_ops_watch.sql
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -p 'ops channel ID: ' v; sudo grep -q '^OPSFLOW_OPS_CHANNEL_ID=' .env || printf 'OPSFLOW_OPS_CHANNEL_ID=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose up -d --build backend
  sleep 5; sudo docker compose logs --tail 5 backend
  ```

- **성공 시:** 마이그레이션이 `BEGIN`, `CREATE TABLE`, `GRANT`, `COMMIT`을 출력하고, 로그에 `watch on: briefing 09:30, check 14:30 KST`가 보입니다.
- **한 번 확인(선택, 영업일 14:00 전):** 확인 마감을 지금으로 바꿔 아직 없는 14:00 실행으로 알림이 가게 한 뒤 되돌립니다.

  ```bash
  echo "OPSFLOW_WATCH_CHECK_AT=$(TZ=Asia/Seoul date +%H:%M)" | sudo tee -a .env >/dev/null
  sudo docker compose up -d backend; sleep 45; sudo docker compose logs --tail 3 backend
  sudo sed -i '/^OPSFLOW_WATCH_CHECK_AT=/d' .env
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "DELETE FROM ops_watch_alert WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date AND kind = 'check';"
  sudo docker compose up -d backend
  ```

  운영 채널에 *[OpsFlow 운영 알림] … 업무 중 확인(14:00) 실행 기록이 …까지 없습니다.*가 오고, 로그에 `watch check missing: sent`가 보입니다. `DELETE`는 실제 14:30 확인이 평소대로 돌게 합니다.
- **실패 시 확인:**
  - `watch off: OPSFLOW_OPS_CHANNEL_ID not set`: ID가 없거나 채널 이름을 넣었습니다. ID는 `C`나 `G`로 시작합니다.
  - 로그에 `watch check missing: slack not_in_channel`: 운영 채널에서 `/invite @OpsFlow`. `slack not_configured`: `OPSFLOW_SLACK_BOT_TOKEN`이 없습니다(5F.3.1).
  - `permission denied for table ops_watch_alert`: 마이그레이션을 적용하지 않았습니다.
  - 선택 확인에서 알림이 없음: **알림**이나 **업무 중 확인** 스위치가 꺼졌거나, 오늘이 휴무일이거나, 오늘 확인이 이미 돌았습니다.
- **근거:** 재구성. 단위 테스트와 `opsflow_backend`로 PostgreSQL 16·17에서 규칙을 확인함(2026-12-20): 마감 전·주말·휴무일에는 조용함, 스위치가 꺼지면 기대하지 않음, 어제 실행은 치지 않음, 브리핑과 확인 구분, 보내지 못한 고객사 목록, 나중에 다시 성공하면 알리지 않음, 하루 한 번, Slack 거절 시 다시 보냄.

> **참고 자리표시자:** 운영 채널 ID는 *ops channel ID* 질문에 넣습니다. 고객사 채널이 아니며 저장소에 넣지 않습니다.

#### 나중에 `backend` 갱신하기

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/opsflow-repo pull --ff-only
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo docker compose logs --tail 3 backend
  ```

- **성공 시:** 로그가 `opsflow-backend listening on 8090`으로 끝납니다. nginx는 다시 시작하지 않아도 됩니다. 변경이 `web/admin/`도 건드리면 그 폴더도 복사합니다(5F.3.3).

### 완료 확인

파일럿에서 다음이 모두 맞으면 5F.2 단계를 마칩니다: 로그인 없이 접수 웹·관리자 페이지는 로그인 페이지로 가고 관리자 API는 `401`, 한 번 로그인으로 두 화면이 모두 열림, 로그인했지만 `opsflow_member`에 없는 계정은 관리자 API에서 `403`, 내 로그인은 `admin` 역할로 `200`, 클라이언트가 보낸 사용자 헤더는 무시됨, 관리자 키 없이 관리자 API는 `403`, `frontend`는 `127.0.0.1:8080`에서만 수신. 5F.3~5F.5 단계는 `backend`에서 돌아갑니다(빌드되어 `healthy`, n8n 가지는 Unpublish). 5F.3 단계는 `viewer`를 포함한 켜진 회원 누구나 스위치, Jira 고객사 선택지 전부와 연결 상태, 최근 실행, 변경 기록을 보고, Jira가 실패해도 DB 값이 보이면 마칩니다. 5F.4 단계는 `operator`가 화면에서 고객사를 연결하고, 테스트 메시지가 맞는 담당자를 멘션하고, 다음 아침 브리핑이 그 채널로 오고, 연결 해제로 멈추고, 모든 변경이 이전·새 값과 함께 `admin_audit`에 남고, `engineer`와 `viewer`는 수정 버튼이 없고 수정 API에서 `403`을 받으면 마칩니다. 5F.5 단계는 `admin`이 스위치를 끄면 다음 예약 실행이 첫 If에서 멈추고, 화면에서 넣은 휴무일을 아침 브리핑이 건너뛰고, 화면에서 회원을 추가·변경하고, 마지막 관리자는 역할을 내릴 수 없고, 모든 변경이 `admin_audit`에 남고, `operator`는 휴무일은 바꾸지만 스위치는 못 바꾸면 마칩니다. 5F.8 단계는 `backend` 로그에 `watch on`이 보이고, 빠진 실행 알림이 운영 채널에 한 번 오면 마칩니다. 결과는 [구축 계획](../oci-rollout-plan.md#phase-5f-관리자-페이지)에 기록합니다.

### 참고

- **접수 웹과 같은 모양(2026-12-19, 소유자 요청):** 관리자 화면(화면 이름은 *설정*. 2026-12-19 소유자 요청: 따로 된 관리 콘솔이 아니라 `psql`로 하던 일을 하는 곳)은 접수 웹의 색, Pretendard 글꼴(접수 웹의 `/assets/fonts/`에서 읽어 따로 복사하지 않음), 어두운 상단 띠, 흰 패널을 그대로 써서 한 시스템으로 보입니다. 값은 `web/admin/assets/app.css`에 옮겨 두었으니 바꿀 때는 두 파일을 함께 고칩니다.
- **브라우저 창 대신 OpsFlow 로그인 페이지(2026-12-19, 소유자 요청):** 브라우저의 Basic 인증 창은 모양을 바꿀 수 없고 로그아웃도 없습니다. 이제 입구가 접수 웹 모양의 자체 페이지를 보여 주고, 비밀번호는 nginx가 njs(공식 이미지에 포함)로 직접 확인해서 로그인이나 파일마다 n8n을 부르지 않습니다. 비밀번호는 PBKDF2-SHA256 해시로만 저장합니다. 쿠키는 HttpOnly, SameSite=Strict, 12시간이며 그 계정의 해시로 서명해서, 비밀번호를 바꾸거나 계정을 지우면 로그인이 바로 풀립니다. 주소마다 1분에 10번까지 시도할 수 있습니다.
- **팀 공용 계정 하나(2026-12-19, 소유자 계획):** 소유자는 공용 계정 하나를 두고 네트워크로 사내 접근만 허용할 계획입니다. 이대로 됩니다. `users`에 계정 하나, `opsflow_member`에 행 하나(역할 `admin`이나 `operator`)를 만듭니다. 이때 변경 기록(`admin_audit.actor`)에는 사람이 아니라 공용 로그인이 남으므로 변경할 때 *사유*를 분명히 적게 합니다. 나중에 계정을 사람별로 더해도 다른 것은 바꿀 필요가 없습니다. SSH 포워딩이 아니라 사내망에 입구를 열 때는 먼저 HTTPS를 앞에 둡니다. 일반 HTTP로는 비밀번호와 쿠키가 암호화되지 않고 네트워크를 지나갑니다(HTTPS로 열면 쿠키에 `Secure`가 자동으로 붙음).
- **입구를 하나로 둔 이유(2026-12-19, 소유자 결정):** nginx 서버 두 개를 다른 포트에 두면 브라우저가 Basic 로그인을 포트마다 따로 기억해서 두 번 로그인해야 했습니다. 이제 두 화면이 서버 하나, 로그인 하나 뒤에 있고, 사람마다 할 수 있는 일은 `opsflow_member`의 역할로만 정합니다. 둘 다 VM 루프백 주소에만 열리고 SSH 포워딩으로 접속하므로 포트를 따로 두어 얻는 보호는 없었습니다.
- **백엔드 컨테이너로 한 이유(2026-12-20, 소유자 결정):** 설정은 고정된 워크플로가 아니라 고객사가 늘면서 계속 바뀝니다. n8n에서는 바꿀 때마다 노드를 손으로 다시 만들어야 했고, 노드 이름 한 글자나 If 값 끝의 공백 하나로 실패했습니다(파일럿 5F.2.5에서 겪음). `backend`는 저장소의 일반 코드이고 자동 테스트(`npm test`, PostgreSQL 16과 가짜 Slack·Jira)가 있으며, `git pull`과 `docker compose up -d --build backend`로 갱신합니다. 대신 컨테이너가 하나 늘고, `.env`에 Slack 봇 토큰 사본과 따로 만든 Jira 읽기 토큰이 들어갑니다([운영 매뉴얼의 인증 정보](../operations-runbook.md#한국어)). 브리핑, 업무 중 확인, 접수 API는 n8n에 그대로 둡니다.
- **역할:** `admin`(회원 관리 포함 전부), `operator`(고객사 채널·담당자·고객사별 켜기와 끄기, 접수), `engineer`(접수, 관리자 페이지는 읽기만), `viewer`(관리자 페이지 읽기만, 접수 안 됨). 관리자 API는 화면용으로 `can_intake`, `can_write`를 돌려주고, 접수 API는 5G.2부터 이를 확인합니다.
- **DB 계정을 따로 둔 이유:** `opsflow_backend`는 `opsflow_member`, `admin_audit`(추가만), `alert_route`, `alert_setting`만 쓰고 `alert_run`, `alert_message`, `alert_holiday`는 읽기만 합니다. 마이그레이션 0008부터 휴무일 추가·삭제와 AI 판단 삭제(읽기는 안 됨)도 할 수 있습니다. 메일 기록은 읽지 못합니다. 모든 테이블의 소유자는 여전히 `opsflow_n8n`이라 VM 셸 권한이 있는 사람은 무엇이든 바꿀 수 있고, 변경 기록은 관리자 페이지로 한 변경을 남깁니다.
- **나중의 SSO(5G.5):** 입구만 바뀝니다. `frontend` 앞의 프록시가 `X-OpsFlow-User`에 SSO 사용자 ID를 넣고, `opsflow_member.login`을 그 ID로 바꿉니다.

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
- [n8n: Webhook node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/), [Respond to Webhook node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.respondtowebhook/), [Postgres node: query parameters](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.postgres/)
- [Slack API: chat.postMessage (errors such as `not_in_channel`)](https://api.slack.com/methods/chat.postMessage), [Formatting: mentioning users](https://api.slack.com/reference/surfaces/formatting#mentioning-users)
- [MDN: CORS preflight request](https://developer.mozilla.org/en-US/docs/Glossary/Preflight_request), [OWASP: CSRF prevention, custom request headers](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [Docker Compose: `build` and `up --build`](https://docs.docker.com/reference/compose-file/build/), [Docker: HEALTHCHECK](https://docs.docker.com/reference/dockerfile/#healthcheck)
- [node-postgres: parameterized queries](https://node-postgres.com/features/queries#parameterized-query), [Node.js: test runner](https://nodejs.org/api/test.html)
- [Jira Cloud REST: get create field metadata for a project and issue type](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-createmeta-projectidorkey-issuetypes-issuetypeid-get)
- [nginx: `resolver` and variables in `proxy_pass`](https://nginx.org/en/docs/http/ngx_http_core_module.html#resolver)
- [PostgreSQL: data-modifying statements in WITH](https://www.postgresql.org/docs/current/queries-with.html#QUERIES-WITH-MODIFYING), [INSERT … ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT)
