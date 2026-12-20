# Phase 5F guide: admin page

[English](#phase-5f-guide-admin-page) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **On the pilot (2026-12-19), steps 5F.2.1 to 5F.2.9:** the sign-in page and the browser check were recorded after the change to the OpsFlow sign-in page; the curl checks of step 5F.2.8 were run on the earlier Basic version only. Stage 5F.2, the access skeleton, revised the same day for one OpsFlow sign-in (Phase 5G, step 5G.1): migration [`0007_member_access.sql`](../../db/migrations/0007_member_access.sql) with the member table `opsflow_member` shared by the intake web and the admin page; the [intake-web nginx template](../../deploy/nginx/templates/intake-web.conf.template), now one entry that serves the intake web at `/` and the admin page at `/admin/` behind one sign-in (an OpsFlow sign-in page at `/login/` since 2026-12-19, replacing the browser's Basic authentication box); the [Compose override](../../deploy/compose/compose.override.yaml) with no separate `admin-web` service; the admin API `/me` in [`workflows/opsflow-admin-api/`](../../workflows/opsflow-admin-api/), and a page in [`web/admin/`](../../web/admin/) that shows the signed-in user and role. The local checks are recorded in the [rollout plan, Phase 5F](../oci-rollout-plan.md#phase-5f-admin-page).
- **Written, checked locally (2026-12-19), not on the pilot:** stage 5F.3, read-only overview: the API `GET /api/admin/v1/overview` ([`overview.sql`](../../workflows/opsflow-admin-api/overview.sql), [`code-overview-gate.js`](../../workflows/opsflow-admin-api/code-overview-gate.js), [`code-overview-response.js`](../../workflows/opsflow-admin-api/code-overview-response.js)) and the switches, customer connection state, recent runs and change record on the admin page (steps 5F.3.1 to 5F.3.4).
- **Written, checked locally (2026-12-19), not on the pilot:** stage 5F.4, customer routes from the settings page: the API `POST /api/admin/v1/route` ([`route-request.sql`](../../workflows/opsflow-admin-api/route-request.sql), [`code-route-validate.js`](../../workflows/opsflow-admin-api/code-route-validate.js), [`code-route-test-result.js`](../../workflows/opsflow-admin-api/code-route-test-result.js), [`code-route-response.js`](../../workflows/opsflow-admin-api/code-route-response.js)) and the **연결하기**/**수정** panel: connect, change channel, switch and owners, test message, disconnect (steps 5F.4.1 to 5F.4.4). Day-to-day use is in the [operations runbook](../operations-runbook.md).
- **Written, checked locally (2026-12-20), not on the pilot:** stage 5F.5 with the member screen of 5G.4: the API `POST /api/admin/v1/settings` ([`settings-request.sql`](../../workflows/opsflow-admin-api/settings-request.sql), [`code-settings-validate.js`](../../workflows/opsflow-admin-api/code-settings-validate.js), [`code-settings-response.js`](../../workflows/opsflow-admin-api/code-settings-response.js), migration [`0008_settings_admin.sql`](../../db/migrations/0008_settings_admin.sql)) and, on the settings page, the global switches, the Jira link address, clearing the AI judgements, holidays and members (steps 5F.5.1 to 5F.5.5).
- **Not built:** 5F.7 (picking owners from a Slack list). Single sign-on is [Phase 5G](../oci-rollout-plan.md#phase-5g-sign-in-and-members), 5G.5. Until 5F.4 is on the pilot, customer routes and owners are still set with `psql` ([Phase 5B, step 5B.5](phase-5b.md), [Phase 5E, step 5E.3](phase-5e.md#5e3-set-each-customers-owners)).
- Requirements: AD-01 to AD-09 in [5. Admin page](../requirements.md#5-admin-page) and MB-01 to MB-06 in [6. Sign-in and members](../requirements.md#6-sign-in-and-members).
- **After this stage the intake web also asks for a sign-in.** Everyone who uses it needs an account in the sign-in file (5F.2.6); one shared team account is enough. The intake APIs do not check `opsflow_member` yet; that is step 5G.2.
- **Step numbers:** the rollout plan splits 5F into stages 5F.1 to 5F.7. Steps in this guide carry the stage first, so 5F.2.3 is step 3 of stage 5F.2.
- **Source:** every step below is *Reconstructed*: written from the files in this repository and the vendor documentation, and checked locally, but not yet run on the pilot. Confirm each screen on the pilot and change the label to *Recorded* when it passes.

## Before you start

- Phases [5B](phase-5b.md) and [5E](phase-5e.md) are built, so `alert_route`, `alert_setting`, `alert_run`, `alert_message` and `alert_holiday` exist (migrations 0001 to 0006).
- The intake web runs ([Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-intake-web)); the repository is cloned at `~/msp-opsflow` on the VM.
- A VM shell in `<PILOT_DIR>` and the n8n editor through the SSH forward ([Phase 1, step 1.8](phase-1.md#18-save-the-connection-in-tabby)).

> **Placeholder** `<PILOT_DIR>`: the folder of the pilot Compose project ([Phase 3, step 3.1](phase-3.md#31-identify-the-original-compose-project)).

## Workflow at a glance

Browser → `intake-web` nginx (`127.0.0.1:8080`, one sign-in page `/login/` and session cookie for `/` and `/admin/`, sets `X-OpsFlow-User` and the admin webhook key on `/api/admin/`) → n8n `opsflow-admin-api`:

`Webhook - 내 정보 요청 수신` → `Code - 회원 요청 확인` → `Postgres - 회원 역할 조회` → `Code - 내 정보 응답 구성` → `If - 접근 허용`

- true → `Respond - 내 정보` (200)
- false → `Respond - 접근 거부` (403)

## Steps

### 5F.2.1 Add the keys to `.env` and create the database role

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** add two new values to `.env` without printing them: the admin webhook key and the password of the new database role `opsflow_admin`. Then create the role as the database superuser. The password goes through standard input, so it does not appear in the process list.
- **Paste:**

  ```bash
  cd <PILOT_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo grep -q '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env || printf 'OPSFLOW_ADMIN_WEBHOOK_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -q '^OPSFLOW_ADMIN_DB_PASSWORD=' .env || printf 'OPSFLOW_ADMIN_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_ADMIN_WEBHOOK_KEY=\|^OPSFLOW_ADMIN_DB_PASSWORD=' .env
  pw=$(sudo grep '^OPSFLOW_ADMIN_DB_PASSWORD=' .env | cut -d= -f2-)
  printf "CREATE ROLE opsflow_admin LOGIN PASSWORD '%s';\nGRANT CONNECT ON DATABASE opsflow TO opsflow_admin;\n" "$pw" \
    | sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1
  unset pw
  sudo docker compose exec -T postgres psql -U postgres -d postgres -c "SELECT rolname, rolcanlogin, rolsuper FROM pg_roles WHERE rolname = 'opsflow_admin';"
  ```

- **Success:** the `grep -c` line prints `2`; `CREATE ROLE` and `GRANT`; the last query shows `opsflow_admin | t | f`.
- **If it fails:** `role "opsflow_admin" already exists`: the role was made before; skip the `CREATE ROLE` line or set its password again with `ALTER ROLE opsflow_admin PASSWORD '…'` through the same `printf … |` pattern. `psql: … role "postgres" does not exist`: the superuser has another name; read `POSTGRES_USER` in `compose.yaml` (the pilot script uses the default `postgres`).
- **Source:** Recorded on the pilot (2026-12-19); before that, the role commands were checked on a local PostgreSQL 16.

### 5F.2.2 Apply migration 0007 and register the first admin

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** pull the repository, apply [`0007_member_access.sql`](../../db/migrations/0007_member_access.sql) once as `opsflow_app`, then add yourself as the first admin member and record that in `admin_audit`. The first admin is the only member added with `psql`; later members come from the member screen of the admin page (5G.4).
- **Paste:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_app -d opsflow -v ON_ERROR_STOP=1 < ~/msp-opsflow/db/migrations/0007_member_access.sql
  sudo docker compose exec -T postgres psql -U opsflow_app -d opsflow -v ON_ERROR_STOP=1 <<'SQL'
  INSERT INTO opsflow_member (login, role, display_name) VALUES ('<ADMIN_LOGIN>', 'admin', '<ADMIN_DISPLAY_NAME>');
  INSERT INTO admin_audit (actor, action, target, after, reason)
    VALUES ('<ADMIN_LOGIN>', 'member.bootstrap', '<ADMIN_LOGIN>', '{"role": "admin"}', '첫 관리자 등록(psql)');
  SELECT login, role, enabled FROM opsflow_member;
  SQL
  ```

- **Success:** the migration prints `BEGIN`, `CREATE TABLE` twice, `CREATE INDEX`, several `GRANT` and `COMMIT`; the last query shows `<ADMIN_LOGIN> | admin | t`.
- **If it fails:** `role "opsflow_admin" does not exist`: step 5F.2.1 did not run; the whole migration rolled back, so run 5F.2.1 and repeat. `relation "opsflow_member" already exists`: the migration already ran; do not run it again. `violates check constraint "opsflow_member_login_check"`: the login may use only letters, digits, `.`, `_`, `@` and `-`, 2 to 64 characters.
- **Source:** Recorded on the pilot (2026-12-19); before that, migrations 0001 to 0007 and these inserts were checked on a local PostgreSQL 16.

> **Placeholders**
> - `<ADMIN_LOGIN>`: the sign-in ID you will use in OpsFlow (intake web and admin page), for example your company account name without the domain. It must be exactly the user name you create in step 5F.2.6.
> - `<ADMIN_DISPLAY_NAME>`: the name shown at the top of the page. It stays in the private database only.

### 5F.2.3 Create the two n8n credentials

- **Where:** n8n → **Overview** → **Create** → **Credential**.
- **Do:** create both, with the names exactly as below.

  | Name | Type | Values |
  | --- | --- | --- |
  | `opsflow-admin-webhook-key` | Header Auth | **Name** `X-OpsFlow-Admin-Key`, **Value** `<ADMIN_WEBHOOK_KEY>` |
  | `opsflow-admin-postgres` | Postgres | **Host** `postgres`, **Database** `opsflow`, **User** `opsflow_admin`, **Password** `<ADMIN_DB_PASSWORD>`, **Port** `5432`, **SSL** *Disable* |

- **Success:** both save; the Postgres credential passes **Test**.
- **If it fails:** Postgres *password authentication failed*: copy the value again from `.env` (no spaces or line break). *permission denied for database*: the `GRANT CONNECT` of 5F.2.1 did not run.
- **Source:** Recorded on the pilot (2026-12-19); written from the existing credentials in [Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials).

> **Placeholders** (show each only on your own screen)
> - `<ADMIN_WEBHOOK_KEY>`: `sudo grep '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env | cut -d= -f2-`. It differs from the intake key, so an intake call cannot reach the admin API.
> - `<ADMIN_DB_PASSWORD>`: `sudo grep '^OPSFLOW_ADMIN_DB_PASSWORD=' .env | cut -d= -f2-`.

### 5F.2.4 Build the workflow `opsflow-admin-api`

- **Where:** n8n → **Overview** → **Create workflow**.
- **Do:** name `opsflow-admin-api`, tags `opsflow`, `admin`, `api`. Add the nodes in this order.
  1. **Webhook**, named `Webhook - 내 정보 요청 수신`: **HTTP Method** `GET`; **Path** `opsflow/admin/v1/me`; **Authentication** *Header Auth*, credential `opsflow-admin-webhook-key`; **Respond** *Using 'Respond to Webhook' Node*.
  2. **Code**, named `Code - 회원 요청 확인`: *Run Once for All Items*, *JavaScript*; paste all of [`code-member-check.js`](../../workflows/opsflow-admin-api/code-member-check.js).
  3. **Postgres**, named `Postgres - 회원 역할 조회`: **Credential** `opsflow-admin-postgres`; **Operation** *Execute Query*; **Query** from [`member-role.sql`](../../workflows/opsflow-admin-api/member-role.sql) (the `SELECT` lines); **Options** → **Query Parameters** (Expression):

     ```text
     {{ [ $json.login ] }}
     ```

     **Settings** → **Always Output Data** on, so an unknown login still reaches the next node.
  4. **Code**, named `Code - 내 정보 응답 구성`: *Run Once for All Items*, *JavaScript*; paste all of [`code-me-response.js`](../../workflows/opsflow-admin-api/code-me-response.js).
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
  key=$(sudo grep '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env | cut -d= -f2-)
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Admin-Key: $key" "$url"
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Admin-Key: $key" -H 'X-OpsFlow-User: not-registered' "$url"
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Admin-Key: $key" -H 'X-OpsFlow-User: <ADMIN_LOGIN>' "$url"
  unset key
  ```

- **Success:**
  - `no key: HTTP 403`.
  - `{"status":"forbidden","reason":"no_login"} HTTP 403`.
  - `{"status":"forbidden","reason":"not_registered","login":"not-registered"} HTTP 403`.
  - `{"status":"ok","login":"<ADMIN_LOGIN>","role":"admin","role_label":"관리자","display_name":"<ADMIN_DISPLAY_NAME>","can_intake":true,"can_write":true} HTTP 200`.
- **If it fails:** `404` with `The requested webhook "GET opsflow/admin/v1/me" is not registered`: the workflow is not published, or the method is not `GET`. `Authorization data is wrong!` with `403` even with the key: the Webhook node uses another credential (for example `opsflow-intake-webhook-key`) or the credential **Value** differs from `.env`; fix it, **Save** and publish again (a fix, so raise Z: `v1.0.1 - …`). `500`: open **Executions** and check the failing node; *Wrong type: 'true ' is a string* in `If - 접근 허용` means a space after `{{ $json.allowed }}` in the condition; remove it (or turn on **Convert types where required**) and publish again.
- **Source:** Recorded on the pilot (2026-12-19).

> **Placeholder** `<ADMIN_LOGIN>`: see [step 5F.2.2](#5f22-apply-migration-0007-and-register-the-first-admin).

### 5F.2.6 Create the sign-in account and session key

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** add the session key `OPSFLOW_SESSION_SECRET` to `.env` (it signs the sign-in cookie), create the folder `intake-web/auth/` and add the first account to its file `users` with the repository script. The script asks for the login and the password twice without echo and stores only a PBKDF2-SHA256 hash. One shared team account is fine (see *Notes*); add more accounts the same way.
- **Paste:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo grep -q '^OPSFLOW_SESSION_SECRET=' .env || printf 'OPSFLOW_SESSION_SECRET=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_SESSION_SECRET=' .env
  sudo mkdir -p intake-web/auth intake-web/admin intake-web/login intake-web/njs
  sudo python3 ~/msp-opsflow/deploy/nginx/opsflow-passwd.py set intake-web/auth/users
  sudo python3 ~/msp-opsflow/deploy/nginx/opsflow-passwd.py list intake-web/auth/users
  ls -l intake-web/auth/users
  ```

- **Success:** `grep -c` prints `1`; the script prints `added: <ADMIN_LOGIN>`; `list` shows the login; `ls -l` starts with `-rw-r--r--` (a file, not a directory).
- **If it fails:** `비밀번호는 10자 이상이어야 합니다`: use a longer password. `… 가 폴더입니다`: an earlier start created a directory named `users`; `sudo rmdir intake-web/auth/users` and run the `set` line again. `python3: command not found`: install it with `sudo dnf install -y python3`.
- **Notes:** the login must be exactly the `opsflow_member.login` of step 5F.2.2 (case counts). Change a password with the same `set` line; remove an account with `sudo python3 ~/msp-opsflow/deploy/nginx/opsflow-passwd.py delete intake-web/auth/users <LOGIN>`. Both take effect on the next request without a restart, and the old sign-in of that account stops working at once. `<PILOT_DIR>` is readable only by its owner, so mode `644` does not expose the hashes to other VM users; the container's nginx user needs to read the file.
- **Source:** Recorded on the pilot (2026-12-19); before that, the script's hash was accepted by the login check in the same `nginx:stable-alpine` image locally (2026-12-19).

### 5F.2.7 Serve the sign-in page, the admin page and the intake web from one entry

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** copy the sign-in page, the admin page, the intake web's `index.html` and `app.css` (they load the sign-out button), the sign-in code (`njs`), the main nginx settings `nginx.conf` and the template, replace the Compose override with the repository version, and recreate `intake-web`. From now on the intake web also opens only after sign-in.
- **Paste:**

  ```bash
  sudo cp -r ~/msp-opsflow/web/login/. intake-web/login/
  sudo cp -r ~/msp-opsflow/web/admin/. intake-web/admin/
  sudo cp ~/msp-opsflow/web/intake/index.html intake-web/html/index.html
  sudo cp ~/msp-opsflow/web/intake/assets/app.css intake-web/html/assets/app.css
  sudo cp ~/msp-opsflow/deploy/nginx/njs/opsflow-auth.js intake-web/njs/
  sudo cp ~/msp-opsflow/deploy/nginx/nginx.conf intake-web/nginx.conf
  sudo cp -p intake-web/templates/intake-web.conf.template intake-web/templates/intake-web.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/nginx/templates/intake-web.conf.template intake-web/templates/
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/compose/compose.override.yaml compose.override.yaml
  ls -ld intake-web/nginx.conf intake-web/auth/users
  sudo docker compose config --services
  sudo docker compose up -d --no-deps --force-recreate intake-web
  sudo docker compose ps intake-web
  sudo ss -ltnp | grep ':8080'
  ```

- **Success:** both `ls -ld` lines start with `-` (files); `config --services` lists `postgres`, `n8n` and `intake-web`; `intake-web` is *running*; the only listener is `127.0.0.1:8080`.
- **If it fails:**
  - `OPSFLOW_SESSION_SECRET is required` or `OPSFLOW_ADMIN_WEBHOOK_KEY is required`: step 5F.2.6 or 5F.2.1 did not add the value. Every `docker compose` command reads the whole override, so fix this first.
  - `intake-web` restarts in a loop and `sudo docker compose logs --tail 20 intake-web` shows `nginx.conf … Is a directory` or `pread() … failed (21: Is a directory)`: the container started before the file was copied, and Docker created an empty directory with that name. `sudo docker compose stop intake-web`, `sudo rmdir` that path, copy the file again and run the `up -d` line again.
  - `dlopen() … ngx_http_js_module.so failed`: the image is not the official `nginx:stable-alpine`; keep the image of the override.
  - To go back: copy the two `.bak-…` files over the template and override and run the `up -d` line again.
- **Coming from the Basic sign-in version (pilot, 2026-12-19):** do steps 5F.2.6 and 5F.2.7 as written, then remove the old file with `sudo rm -rf intake-web/htpasswd`.
- **Updates later:** `git -C ~/msp-opsflow pull --ff-only`, repeat the first eight `cp` lines, `sudo docker compose restart intake-web`. Updating the intake web itself stays as in [Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-intake-web).
- **Source:** Recorded on the pilot (2026-12-19); written from [Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-intake-web); the configuration was started locally in the same `nginx:stable-alpine` image (nginx 1.30, njs 1.0).

### 5F.2.8 Check sign-in and headers through nginx

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** sign in with curl like the browser does (a cookie file in `/tmp`, deleted at the end) and check every door.
- **Paste:** the script asks for the login and password.

  ```bash
  h=http://127.0.0.1:8080; j=$(mktemp)
  for x in / /admin/ /assets/app.js /api/admin/v1/me /login/; do printf 'no login %s ' "$x"; curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "$h$x"; done
  read -r -p 'login: ' u; read -r -s -p 'password: ' p; echo
  printf 'wrong password '; curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' -d "{\"login\":\"$u\",\"password\":\"not-the-password\"}" "$h/auth/login"
  printf 'sign in '; printf '{"login":"%s","password":"%s"}' "$u" "$p" | curl -s -o /dev/null -c "$j" -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' --data-binary @- "$h/auth/login"
  unset p
  for x in / /admin/ /admin/assets/app.js; do printf '%s ' "$x"; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h$x"; done
  curl -s -b "$j" -w ' HTTP %{http_code}\n' "$h/api/admin/v1/me"
  curl -s -b "$j" -w ' HTTP %{http_code}\n' -H 'X-OpsFlow-User: not-registered' "$h/api/admin/v1/me"
  curl -s -o /dev/null -b "$j" -w 'POST: %{http_code}\n' -X POST "$h/api/admin/v1/me"
  for x in /rest/login /webhook-test/x /admin/x; do printf '%s ' "$x"; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h$x"; done
  printf 'sign out '; curl -s -o /dev/null -b "$j" -c "$j" -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' "$h/auth/logout"
  printf 'after sign out '; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h/api/admin/v1/me"
  rm -f "$j"; unset u j
  ```

- **Success:** without sign-in `/` is `302 …/login/`, `/admin/` is `302 …/login/?next=/admin/`, `/assets/app.js` and `/api/admin/v1/me` are `401`, `/login/` is `200`; `wrong password 401`; `sign in 200`; the three pages `200`; both `/me` calls return your own `"status":"ok"` body with `HTTP 200` (the header sent by curl is replaced by nginx); `POST: 403`; the three other paths `404`; `sign out 200`; `after sign out 401`. The redirect lines show no password.
- **If it fails:** `sign in 500`: `sudo docker compose logs --tail 20 intake-web` names the cause (`OPSFLOW_SESSION_SECRET is missing…` or `cannot read /etc/nginx/opsflow/users`). `sign in 401` with the right password: the login differs from the line in `users` (case counts). `429`: more than ten attempts in a minute; wait a minute. `sign in 400`: the password contains `"` or `\`, which this curl line does not escape; check in the browser instead (step 5F.2.9). The second `/me` call shows `not-registered`: the template in `intake-web/templates/` is not the repository version. `502`: nginx cannot reach `n8n` on the Compose network. `/me` returns `403` with `not_registered`: the login in `users` and `opsflow_member.login` differ.
- **Source:** Reconstructed; the same checks passed locally in the `nginx:stable-alpine` image with a stand-in for n8n (2026-12-19), including a changed cookie (401), a cookie moved to another login (401), a password change that ends the old sign-in, and the attempt limit (429).

### 5F.2.9 Sign in from the browser

- **Where:** the Windows browser, through the existing intake web forward ([Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-intake-web)). No new forward is needed.
- **Do:** open `http://localhost:<INTAKE_LOCAL_PORT>/admin/`. The OpsFlow sign-in page opens; enter the login and password of step 5F.2.6. Then click **접수 화면으로** above the title (or the OpsFlow logo), then the gear icon at the top right, and finally the account name → **로그아웃**.
- **Success:** the sign-in page has the intake web's look (dark top band, a white card with *로그인*, the two fields and a green **로그인** button); a wrong password shows a red *로그인 ID 또는 비밀번호가 맞지 않습니다.* After sign-in the settings page opens. Both pages show the same group at the top right: the gear icon (설정; green on the settings page) and the account button (a round initial, `<ADMIN_DISPLAY_NAME>` and ▾). Clicking the account button shows the display name, the login, the role tag (관리자) and **로그아웃**. The intake page opens from **접수 화면으로** or the OpsFlow logo without asking again, and its step indicator (1·2·3) sits above the title. **로그아웃** returns to the sign-in page with *로그아웃했습니다.* A login in `users` but not in `opsflow_member` sees *접근 권한 없음* on the settings page.
- **If it fails:** the browser's own grey sign-in box appears: the old template is still in use; repeat step 5F.2.7. *로그인 시도가 너무 많습니다*: wait a minute. *확인하지 못함 (HTTP 404)* on the settings page: the workflow is not published. A sign-in lasts 12 hours; after that the next action returns to the sign-in page with *로그인이 만료되었습니다*.
- **Source:** Recorded on the pilot (2026-12-19); before that, the flow was checked locally in Chromium through the `nginx:stable-alpine` image (2026-12-19).

> **Placeholder** `<INTAKE_LOCAL_PORT>`: the local port of the Tabby forward to `127.0.0.1:8080` that you already use for the intake web. Check it in Tabby → *Private VM* profile → **Ports**.

### 5F.3.1 Add the overview branch to `opsflow-admin-api`

Stage 5F.3 adds one read-only API, `GET /api/admin/v1/overview`, and four read-only sections to the admin page: alert switches, customer connection state, recent runs and the change record. Every enabled member may read it, `viewer` included; nothing on the page can change a setting yet.

- **Where:** n8n → workflow `opsflow-admin-api` (the same workflow as 5F.2.4; node names only need to be unique inside it).
- **Do:** add a second branch with these nodes, in order.
  1. **Webhook**, named `Webhook - 현황 요청 수신`: **HTTP Method** `GET`; **Path** `opsflow/admin/v1/overview`; **Authentication** *Header Auth*, credential `opsflow-admin-webhook-key`; **Respond** *Using 'Respond to Webhook' Node*.
  2. **Postgres**, named `Postgres - 현황 조회`: **Credential** `opsflow-admin-postgres`; **Operation** *Execute Query*; **Query**: the `SELECT` of [`overview.sql`](../../workflows/opsflow-admin-api/overview.sql); **Options** → **Query Parameters** (Expression):

     ```text
     {{ [ String($json.headers['x-opsflow-user'] ?? '') ] }}
     ```

     The query always returns one row, so **Always Output Data** is not needed.
  3. **Code**, named `Code - 현황 접근 확인`: *Run Once for All Items*, *JavaScript*; paste all of [`code-overview-gate.js`](../../workflows/opsflow-admin-api/code-overview-gate.js).
  4. **If**, named `If - 현황 접근 허용`. Condition: **Boolean** → `{{ $json.allowed }}` → *is true*.
  5. On **false**, **Respond to Webhook**, named `Respond - 현황 접근 거부`: **Respond With** *JSON*; **Response Code** `403`; **Response Body** (Expression) `{{ JSON.stringify($json.body) }}`.
  6. On **true**, **HTTP Request**, named `Jira - 고객사 선택지 조회`: the same **Method**, **URL** and credential as `Jira - 생성 메타데이터 조회` in [Phase 4, step 4.6](phase-4.md#46-read-jira-create-metadata) (copy that node and rename it). **Settings**: **Always Output Data** on, **On Error** *Continue (regular output)*, so a Jira failure still shows the database values.
  7. **Code**, named `Code - 현황 응답 구성`: *Run Once for All Items*, *JavaScript*; paste all of [`code-overview-response.js`](../../workflows/opsflow-admin-api/code-overview-response.js) and replace `<CF_CUSTOMER>` with the Customer field ID.
  8. **Respond to Webhook**, named `Respond - 현황`: *JSON*; **Response Code** `200`; **Response Body** (Expression) `{{ JSON.stringify($json) }}`.
- **Success:** with a test call (step 5F.3.2 with the test URL) the run ends in `Respond - 현황`, and `Code - 현황 응답 구성` shows `customers` with one entry per Jira Customer option.
- **If it fails:** `jira_error` says `고객사 필드를 찾지 못했습니다.`: `<CF_CUSTOMER>` is not the field ID; copy it from `Code - 초안 응답 구성` of the draft API. `permission denied for table …` in `Postgres - 현황 조회`: migration 0007 was not applied, or the credential does not use `opsflow_admin`.
- **Source:** Reconstructed; the query ran on a local PostgreSQL 16 as `opsflow_admin`, and the two Code files were checked locally with Node (viewer allowed; unregistered, disabled and missing logins refused; Jira failure keeps database rows; states *connected*, *off*, *no channel* and *not in Jira*).

> **Placeholder** `<CF_CUSTOMER>`: the Jira field ID of 고객사 ([Phase 3, step 3.4](phase-3.md#34-read-create-metadata-and-note-the-ids)), the same value as in `Code - 초안 응답 구성` of the draft API.

### 5F.3.2 Publish and check from the VM

- **Where:** n8n editor → **Publish**, then VM shell in `<PILOT_DIR>`.
- **Do:** check the last version in the Publish timeline (`v1.0.0` from 5F.2.5) and publish with **Version name** `v1.1.0 - 관리자 현황 조회 추가` and **Describe changes** `Webhook - 현황 요청 수신, Postgres - 현황 조회, Code - 현황 접근 확인·현황 응답 구성, Jira - 고객사 선택지 조회 추가`.
- **Paste:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/admin/v1/overview
  curl -sS -o /dev/null -w 'no key: HTTP %{http_code}\n' "$url"
  key=$(sudo grep '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env | cut -d= -f2-)
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Admin-Key: $key" -H 'X-OpsFlow-User: not-registered' "$url"
  curl -sS -H "X-OpsFlow-Admin-Key: $key" -H 'X-OpsFlow-User: <ADMIN_LOGIN>' "$url" | python3 -c 'import json,sys; o=json.load(sys.stdin); print(o["status"], repr(o["jira_error"])); [print(c["name"], c["state"]) for c in o["customers"]]'
  unset key
  ```

- **Success:** `no key: HTTP 403`; `{"status":"forbidden","reason":"not_registered","login":"not-registered"} HTTP 403`; then `ok ''` and one line per customer, for example `B고객사 no_channel` and `A고객사 connected`.
- **If it fails:** `jira_error` is not empty: the Jira credential or URL (see 5F.3.1). A customer you routed shows `not_in_jira`: its `customer_option_id` in `alert_route` is not a current option ID; check it against the create metadata.
- **Source:** Reconstructed.

### 5F.3.3 Update the admin page and nginx

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** copy the new admin page and the template (it adds `location = /api/admin/v1/overview`), then restart `intake-web`.
- **Paste:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo cp -r ~/msp-opsflow/web/admin/. intake-web/admin/
  sudo cp -p intake-web/templates/intake-web.conf.template intake-web/templates/intake-web.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/nginx/templates/intake-web.conf.template intake-web/templates/
  sudo docker compose restart intake-web
  u=http://127.0.0.1:8080
  curl -s -o /dev/null -w 'no login: %{http_code}\n' "$u/api/admin/v1/overview"
  read -r -s -p 'password: ' p; echo
  curl -s -o /dev/null -w 'overview: %{http_code}\n' -u "<ADMIN_LOGIN>:$p" "$u/api/admin/v1/overview"
  curl -s -o /dev/null -w 'POST: %{http_code}\n' -u "<ADMIN_LOGIN>:$p" -X POST "$u/api/admin/v1/overview"
  unset p
  ```

- **Success:** `no login: 401`, `overview: 200`, `POST: 403`.
- **If it fails:** `404` for `overview`: the template in `intake-web/templates/` is the old one; copy it again and restart. `504`: Jira took longer than 40 seconds; try again and check `Jira - 고객사 선택지 조회` in **Executions**.
- **Source:** Reconstructed; the same calls passed locally with nginx 1.24 and a stand-in for n8n (2026-12-19).

### 5F.3.4 Read the page

- **Where:** the browser, `http://localhost:<INTAKE_LOCAL_PORT>/admin/` (reload with Ctrl+Shift+R).
- **Do:** check the four panels, from the top: 고객사 연결, 알림 설정, 최근 실행, 변경 기록. `?mock=admin` shows the same sections with synthetic values and no API call.
- **Success:**
  - **고객사 연결:** every Jira Customer option, with *채널 없음* first (no row in `alert_route`, so its issues get no alert), then *Jira에 없음* (a route whose option no longer exists), *꺼짐* and *연결됨*; the Slack channel, main and backup owner IDs, and whether today's briefing was sent. With the pilot's synthetic data, A고객사 is *연결됨* and B고객사 *채널 없음*.
  - **알림 설정:** 아침 브리핑·알림, AI 분석 and 업무 중 확인(14:00) as 켜짐 or 꺼짐, matching `alert_setting`, and the Jira link address.
  - **최근 실행:** the last ten runs in KST, 아침 브리핑 or 업무 중 확인, with counts and the customers without a channel or with a failed send.
  - **변경 기록:** the last thirty `admin_audit` rows, starting with the first admin of 5F.2.2.
  - A `viewer` sees the same and no edit buttons (there are none yet).
- **If it fails:** A box *현황을 불러오지 못했습니다* with **다시 시도** and the small line *HTTP 404 · …*: the workflow version from 5F.3.2 is not published. Publish it, then click **다시 시도**. A yellow note *Jira 고객사 선택지를 읽지 못해…*: the Jira call failed; the table then lists only customers in `alert_route`.
- **Source:** Reconstructed; checked locally through nginx with the response built by the two Code files and with `?mock=admin`.

### 5F.4.1 Add the customer route branch to `opsflow-admin-api`

Stage 5F.4 lets `admin` and `operator` members connect a customer to a Slack channel, change the channel, the per-customer switch and the main and backup owner, send a test message, and disconnect a customer, all from the settings page instead of `psql`. One API, `POST /api/admin/v1/route`, carries the three actions `save`, `test` and `disconnect`. Every save and disconnect writes the change and an `admin_audit` row (previous and new values) in one SQL statement; a test message is recorded as `route.test`. Owners are entered as Slack member IDs and checked by the mention in the test message (owner decision 2026-12-19: no new Slack scope).

- **Where:** n8n → workflow `opsflow-admin-api`.
- **Do:** add a third branch with these nodes.
  1. **Webhook**, named `Webhook - 연결 수정 요청 수신`: **HTTP Method** `POST`; **Path** `opsflow/admin/v1/route`; **Authentication** *Header Auth*, credential `opsflow-admin-webhook-key`; **Respond** *Using 'Respond to Webhook' Node*.
  2. **Postgres**, named `Postgres - 수정 요청자 조회`: **Credential** `opsflow-admin-postgres`; **Operation** *Execute Query*; **Query**: the `SELECT` of [`route-request.sql`](../../workflows/opsflow-admin-api/route-request.sql); **Options** → **Query Parameters** (Expression):

     ```text
     {{ [ String($json.headers['x-opsflow-user'] ?? ''), String($json.body?.option_id ?? '') ] }}
     ```

  3. **Code**, named `Code - 수정 요청 확인`: *Run Once for All Items*, *JavaScript*; paste all of [`code-route-validate.js`](../../workflows/opsflow-admin-api/code-route-validate.js).
  4. **If**, named `If - 수정 허용`. Condition: **Boolean** → `{{ $json.allowed }}` → *is true*.
  5. On **false**, **Respond to Webhook**, named `Respond - 수정 거부`: **Respond With** *JSON*; **Response Body** (Expression) `{{ JSON.stringify($json.body) }}`; **Options** → **Response Code** (Expression) `{{ $json.status_code }}`.
  6. On **true**, **If**, named `If - 테스트 메시지인지`. Condition: **String** → `{{ $json.action }}` → *is equal to* → `test`.
  7. On its **true**, **Slack** → *Send a message*, named `Slack - 테스트 메시지`: credential `opsflow-followup-slack-bot`; **Send Message To** `Channel`; **Channel** *By ID*, Expression `{{ $json.test.channel_id }}`; **Message Type** `Simple Text Message`; **Message Text** (Expression) `{{ $json.test.text }}`; **Add option** → **Include Link to Workflow** off. **Settings** → **On Error** *Continue (regular output)*, so a channel without the bot returns a readable error.
  8. **Code**, named `Code - 테스트 결과 기록`: *Run Once for All Items*, *JavaScript*; paste all of [`code-route-test-result.js`](../../workflows/opsflow-admin-api/code-route-test-result.js).
  9. **Postgres** → *Execute a SQL query*, named `Postgres - 연결 쓰기`: **Credential** `opsflow-admin-postgres`; **Query** (Expression) `{{ $json.sql }}`. Connect **both** the **false** output of `If - 테스트 메시지인지` and `Code - 테스트 결과 기록` to it.
  10. **Code**, named `Code - 수정 응답 구성`: *Run Once for All Items*, *JavaScript*; paste all of [`code-route-response.js`](../../workflows/opsflow-admin-api/code-route-response.js).
  11. **Respond to Webhook**, named `Respond - 수정 결과`: *JSON*; **Response Body** (Expression) `{{ JSON.stringify($json.body) }}`; **Options** → **Response Code** (Expression) `{{ $json.status_code }}`.
- **Success:** with the test URL and the calls of step 5F.4.2, an invalid channel ends in `Respond - 수정 거부`, and a test message ends in `Respond - 수정 결과` after `Slack - 테스트 메시지`.
- **If it fails:** `Code - 수정 요청 확인` says the node `Webhook - 연결 수정 요청 수신` does not exist: the Webhook name differs from the first line of the code. `permission denied for table alert_route` in `Postgres - 연결 쓰기`: the credential is `opsflow-postgres` instead of `opsflow-admin-postgres`. The Respond node answers `200` for a refusal: **Response Code** is not an Expression.
- **Source:** Reconstructed; the three Code files and the generated SQL were run locally (Node and PostgreSQL 16 as `opsflow_admin`) for fourteen cases: viewer and unregistered refused, a channel name and a wrong member ID rejected per field, the same person as main and backup rejected, create, update with quotes and `$$` in the name, test sent, test to a channel without the bot (`not_in_channel`), disconnect without a reason rejected, disconnect, disconnect of a customer already disconnected, a channel change without a reason rejected and with a reason saved, and an owner change without a reason saved. Not built in n8n; whether **Response Code** accepts an Expression in the pilot's n8n version is not checked.

### 5F.4.2 Publish and check from the VM

- **Where:** n8n editor → **Publish**, then VM shell in `<PILOT_DIR>`.
- **Do:** check the last version in the Publish timeline (`v1.1.0` from 5F.3.2) and publish with **Version name** `v1.2.0 - 고객사 연결 수정 추가` and **Describe changes** `Webhook - 연결 수정 요청 수신, Postgres - 수정 요청자 조회·연결 쓰기, Code - 수정 요청 확인·테스트 결과 기록·수정 응답 구성, Slack - 테스트 메시지 추가`. Then send one invalid request and one test message. Nothing is saved yet.
- **Paste:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/admin/v1/route
  key=$(sudo grep '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env | cut -d= -f2-)
  h=(-H "X-OpsFlow-Admin-Key: $key" -H 'X-OpsFlow-User: <ADMIN_LOGIN>' -H 'Content-Type: application/json')
  curl -sS -w ' HTTP %{http_code}\n' "${h[@]}" -d '{"action":"save","option_id":"<B_OPTION_ID>","customer_name":"B고객사","channel_id":"general"}' "$url"
  curl -sS -w ' HTTP %{http_code}\n' "${h[@]}" -d '{"action":"test","option_id":"<B_OPTION_ID>","customer_name":"B고객사","channel_id":"<TEST_CHANNEL_ID>","owner":"<OWNER_SLACK_MEMBER_ID>"}' "$url"
  unset key h
  ```

- **Success:** the first call answers `{"status":"invalid","reason":"invalid_input","errors":{"channel_id":"채널 ID는 C로 시작…"}} HTTP 400`; the second answers `{"status":"ok","result":"tested",…,"slack":{"ok":true}} HTTP 200`, and the test channel shows `[OpsFlow 설정 확인] 이 채널로 B고객사 알림이 옵니다.` with the owner's name as a mention.
- **If it fails:** `"slack":{"ok":false,"error":"not_in_channel"}`: run `/invite @OpsFlow` in the test channel. `"reason":"read_only"`: `<ADMIN_LOGIN>` has the role `engineer` or `viewer`.
- **Source:** Reconstructed.

> **Placeholders**
> - `<B_OPTION_ID>`: the Jira Customer option ID of B고객사, shown on the settings page under the customer name when you open it (*Jira 고객사 선택지 ID …*), or in the `5F.3.2` output.
> - `<TEST_CHANNEL_ID>`: a Slack channel for this check with the bot invited (`/invite @OpsFlow`), not a customer's channel. Slack → the channel name → **About** → **Channel ID** (starts with `C`).
> - `<OWNER_SLACK_MEMBER_ID>`: your own Slack member ID: your profile → **⋮** → **Copy member ID** ([Phase 5E, step 5E.3](phase-5e.md#5e3-set-each-customers-owners)).

### 5F.4.3 Update the settings page and nginx

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** copy the page and the template (it adds `location = /api/admin/v1/route`), restart `intake-web`, and check the nginx guards. The route accepts only `POST` with `Content-Type: application/json` and the header `X-OpsFlow-Request: 1`, so another web site cannot use your browser's sign-in to change settings.
- **Paste:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo cp -r ~/msp-opsflow/web/admin/. intake-web/admin/
  sudo cp -p intake-web/templates/intake-web.conf.template intake-web/templates/intake-web.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/nginx/templates/intake-web.conf.template intake-web/templates/
  sudo docker compose restart intake-web
  u=http://127.0.0.1:8080/api/admin/v1/route
  read -r -s -p 'password: ' p; echo
  a=(-s -o /dev/null -u "<ADMIN_LOGIN>:$p")
  echo "GET: $(curl "${a[@]}" -w '%{http_code}' "$u")"
  echo "no header: $(curl "${a[@]}" -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' "$u")"
  echo "form: $(curl "${a[@]}" -w '%{http_code}' -X POST -H 'X-OpsFlow-Request: 1' -d 'a=b' "$u")"
  echo "json: $(curl "${a[@]}" -w '%{http_code}' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' -d '{}' "$u")"
  unset p a
  ```

- **Success:** `GET: 403`, `no header: 403`, `form: 415`, `json: 400` (the request reached the admin API, which rejected the empty action).
- **If it fails:** `json: 404`: the template in `intake-web/templates/` is the old one. `json: 403` with your admin login: check the `<ADMIN_LOGIN>` role with `SELECT login, role, enabled FROM opsflow_member;`.
- **Source:** Reconstructed; the same calls passed locally with nginx 1.24 and a stand-in for n8n (2026-12-19), plus `413` for a body over 8 KB, `401` without sign-in when the two headers are sent, and the client's `X-OpsFlow-User` replaced by the signed-in user.

### 5F.4.4 Connect a customer from the settings page

- **Where:** the browser, `http://localhost:<INTAKE_LOCAL_PORT>/admin/` (Ctrl+Shift+R).
- **Do:**
  1. In **고객사 연결**, B고객사 shows *채널 없음* and a green **연결하기** button. Click it; a panel opens on the right with the four steps for a new customer.
  2. **Slack 채널 ID** `<TEST_CHANNEL_ID>`, **정 담당 멤버 ID** `<OWNER_SLACK_MEMBER_ID>`, **변경 사유** `5F.4 확인`.
  3. Click **테스트 메시지**. Check the Slack channel: the message mentions the right person.
  4. Click **저장**.
  5. Open B고객사 again (**수정**), click **연결 해제**, then **해제** in the red box. It asks for a reason; type `5F.4 확인 끝` and click **해제** again. This puts the pilot back to B고객사 without a channel.
  6. Open the page as a member with the role `viewer` (or `?mock=viewer`): there are no **연결하기** or **수정** buttons.
- **Success:** after step 3 a green note *테스트 메시지를 보냈습니다…*; after step 4 the panel closes, *B고객사 연결을 저장했습니다.* appears at the bottom, B고객사 is *연결됨*, and **변경 기록** shows `route.test` and `route.create`; after step 5 B고객사 is *채널 없음* again and the record shows `route.delete` with the reason.
- **If it fails:** a red note *보내지 못했습니다(not_in_channel)…*: invite the bot to the channel. A field turns red: the value is a channel name or a display name instead of an ID. *요청이 거부되었습니다(HTTP 403)* on every action: the page was loaded before 5F.4.3; reload it.
- **Source:** Reconstructed; the same flow was checked locally in Chromium through nginx with a stand-in for n8n and with `?mock=admin` (2026-12-19).

### 5F.5.1 Apply migration 0008

Stage 5F.5 (with the member screen of Phase 5G, step 5G.4) moves the last everyday `psql` work to the settings page: the three global switches, the Jira link address, clearing the AI judgements, the holiday list, and members. One API, `POST /api/admin/v1/settings`, carries six actions. Who may do what:

| Action | What it changes | Roles |
| --- | --- | --- |
| `switches` | `alert_setting.enabled`, `ai_enabled`, `check_enabled` | `admin` |
| `jira_url` | `alert_setting.jira_site_url` | `admin` |
| `ai_reset` | deletes every row of `ai_issue_insight` (needs a reason) | `admin` |
| `holiday_add`, `holiday_delete` | `alert_holiday` | `admin`, `operator` |
| `member_save` | add a member, or change name, role or on/off; the last enabled `admin` cannot be demoted or turned off | `admin` |

Every action writes its change and one `admin_audit` row with the previous and new values in one SQL statement.

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** pull the repository and apply [`0008_settings_admin.sql`](../../db/migrations/0008_settings_admin.sql) once. It lets `opsflow_admin` add and delete holidays and delete (not read) AI judgements.
- **Paste:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_app -d opsflow -v ON_ERROR_STOP=1 < ~/msp-opsflow/db/migrations/0008_settings_admin.sql
  ```

- **Success:** `BEGIN`, `GRANT`, `GRANT`, `COMMIT`.
- **If it fails:** `role "opsflow_admin" does not exist`: step 5F.2.1 was not done on this database.
- **Source:** Reconstructed; applied locally on PostgreSQL 16 after 0001 to 0007 (2026-12-20). As `opsflow_admin`, inserting, renaming and deleting a holiday and deleting AI judgements worked, and reading `ai_issue_insight` was still refused.

### 5F.5.2 Add the settings branch to `opsflow-admin-api`

- **Where:** n8n → workflow `opsflow-admin-api`.
- **Do:** add a fourth branch with these nodes. It has the same shape as the route branch of 5F.4.1, without Slack.
  1. **Webhook**, named `Webhook - 설정 변경 요청 수신`: **HTTP Method** `POST`; **Path** `opsflow/admin/v1/settings`; **Authentication** *Header Auth*, credential `opsflow-admin-webhook-key`; **Respond** *Using 'Respond to Webhook' Node*.
  2. **Postgres**, named `Postgres - 설정 요청자 조회`: **Credential** `opsflow-admin-postgres`; **Operation** *Execute Query*; **Query**: the `SELECT` of [`settings-request.sql`](../../workflows/opsflow-admin-api/settings-request.sql); **Options** → **Query Parameters** (Expression):

     ```text
     {{ [ String($json.headers['x-opsflow-user'] ?? ''), String($json.body?.login ?? ''), String($json.body?.date ?? '') ] }}
     ```

  3. **Code**, named `Code - 설정 요청 확인`: *Run Once for All Items*, *JavaScript*; paste all of [`code-settings-validate.js`](../../workflows/opsflow-admin-api/code-settings-validate.js).
  4. **If**, named `If - 설정 변경 허용`. Condition: **Boolean** → `{{ $json.allowed }}` → *is true*. Under **Options**, turn on **Convert types where required**.
  5. On **false**, **Respond to Webhook**, named `Respond - 설정 거부`: **Respond With** *JSON*; **Response Body** (Expression) `{{ JSON.stringify($json.body) }}`; **Options** → **Response Code** (Expression) `{{ $json.status_code }}`.
  6. On **true**, **Postgres** → *Execute a SQL query*, named `Postgres - 설정 쓰기`: **Credential** `opsflow-admin-postgres`; **Query** (Expression) `{{ $json.sql }}`.
  7. **Code**, named `Code - 설정 응답 구성`: *Run Once for All Items*, *JavaScript*; paste all of [`code-settings-response.js`](../../workflows/opsflow-admin-api/code-settings-response.js).
  8. **Respond to Webhook**, named `Respond - 설정 결과`: *JSON*; **Response Body** (Expression) `{{ JSON.stringify($json.body) }}`; **Options** → **Response Code** (Expression) `{{ $json.status_code }}`.
- **Also:** in the overview branch (5F.3.1), replace the query of `Postgres - 현황 조회` with the current [`overview.sql`](../../workflows/opsflow-admin-api/overview.sql) and the code of `Code - 현황 응답 구성` with the current [`code-overview-response.js`](../../workflows/opsflow-admin-api/code-overview-response.js). They now also return the holidays (from a week ago on) and, for `admin` only, the members. Keep the value of `CF_CUSTOMER` you entered in 5F.3.1.
- **Success:** the canvas has a fourth row Webhook → Postgres → Code → If, with the false output ending in `Respond - 설정 거부` and the true output in Postgres → Code → `Respond - 설정 결과`.
- **If it fails:** `Code - 설정 요청 확인` says the node `Webhook - 설정 변경 요청 수신` does not exist: the Webhook name differs from the code. `permission denied for table alert_holiday` in `Postgres - 설정 쓰기`: step 5F.5.1 was skipped, or the credential is `opsflow-postgres`.
- **Source:** Reconstructed; the Code file and the generated SQL were run locally (Node, PostgreSQL 16 as `opsflow_admin`, 2026-12-20) for 24 cases: viewer and operator refused for admin actions, no change rejected, a switch turned off and on, a wrong and a right Jira address (a trailing `/` and capitals are cleaned), AI reset without a reason rejected and with a reason, an impossible date (`2027-02-30`) and a missing name rejected, a holiday added with quotes and `$$` in the name, renamed and deleted, deleting a date that is not listed rejected, a member created, an unchanged save rejected, a member changed and turned off, and the last admin refused when demoted or turned off. Not built in n8n.

### 5F.5.3 Publish and check from the VM

- **Where:** n8n editor → **Publish**, then VM shell in `<PILOT_DIR>`.
- **Do:** check the last version in the Publish timeline (`v1.2.0` from 5F.4.2) and publish with **Version name** `v1.3.0 - 설정 변경 추가` and **Describe changes** `Webhook - 설정 변경 요청 수신, Postgres - 설정 요청자 조회·설정 쓰기, Code - 설정 요청 확인·설정 응답 구성 추가, 현황 조회에 휴무일·회원 추가`. Then add and delete one test holiday.
- **Paste:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/admin/v1/settings
  key=$(sudo grep '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env | cut -d= -f2-)
  read -r -p 'login ID: ' u
  h=(-H "X-OpsFlow-Admin-Key: $key" -H "X-OpsFlow-User: $u" -H 'Content-Type: application/json')
  curl -sS -w ' HTTP %{http_code}\n' "${h[@]}" -d '{"action":"holiday_add","date":"2099-12-31","name":"5F.5 확인"}' "$url"
  curl -sS -w ' HTTP %{http_code}\n' "${h[@]}" -d '{"action":"holiday_delete","date":"2099-12-31"}' "$url"
  curl -sS -w ' HTTP %{http_code}\n' "${h[@]}" -d '{"action":"switches"}' "$url"
  unset key h u
  ```

- **Success:** `{"status":"ok","action":"holiday_add","result":"saved",…} HTTP 200`, then `"result":"deleted"` `HTTP 200`, then `{"status":"invalid","reason":"invalid_input","errors":{"switches":"바뀐 스위치가 없습니다."}} HTTP 400`.
- **If it fails:** `"reason":"admin_only"` or `"read_only"`: the login you typed is not an `admin`. `404` and `webhook "POST opsflow/admin/v1/settings" is not registered`: the workflow was saved but not published.
- **Source:** Reconstructed.

### 5F.5.4 Update the settings page and nginx

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** copy the page and the template (it adds `location = /api/admin/v1/settings` with the same guards as the route API) and restart `intake-web`.
- **Paste:**

  ```bash
  sudo cp -r ~/msp-opsflow/web/admin/. intake-web/admin/
  sudo cp -p intake-web/templates/intake-web.conf.template intake-web/templates/intake-web.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/nginx/templates/intake-web.conf.template intake-web/templates/
  sudo docker compose restart intake-web
  curl -s -o /dev/null -w 'no sign-in: %{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' -d '{}' http://127.0.0.1:8080/api/admin/v1/settings
  ```

- **Success:** `no sign-in: 401`.
- **If it fails:** `no sign-in: 404`: the template in `intake-web/templates/` is the old one.
- **Source:** Reconstructed; the location is a copy of the route location checked in 5F.4.3.

### 5F.5.5 Use the settings page

- **Where:** the browser, `http://localhost:<INTAKE_LOCAL_PORT>/admin/` (Ctrl+Shift+R), signed in with an `admin` member.
- **Do:**
  1. **알림 설정**: each switch has **끄기** or **켜기**. Click **끄기** on *업무 중 확인(14:00)*; a box asks for a reason; type `5F.5 확인` and click **끄기**. Then click **켜기** to turn it back on.
  2. **Jira 링크 주소** → **바꾸기**: the box shows the current address. Click **취소**.
  3. **휴무일**: pick a date, type a name and click **추가**; then **삭제** it again.
  4. **회원**: the table lists every member. **회원 추가** and **수정** open a box with login ID, name, role and *켜짐*. Open your own row, choose another role and click **저장**: while you are the only admin, it answers *마지막 관리자입니다…*. Click **취소**.
  5. Open the page with an `operator` member (or `?mock=operator`): the switches have no buttons, the holiday form is there, and **회원** is not shown.
- **Success:** each change shows a short note at the bottom and appears in **변경 기록** (`setting.switches`, `holiday.add`, `holiday.delete`); the switch pill follows the change.
- **If it fails:** *관리자 API에 설정 변경(/settings)이 아직 없습니다*: step 5F.5.3 was not published. *관리자만 바꿀 수 있는 설정입니다*: the signed-in member is not `admin`.
- **Source:** Reconstructed; the same flow was checked locally in Chromium with `?mock=admin`, `?mock=operator` and `?mock=viewer` (2026-12-20), with no page errors.

> **Note:** a member added here still needs a line in the sign-in file to sign in ([operations runbook, R6](../operations-runbook.md)). With one shared team account, members are rarely needed.

## Exit check

Stage 5F.2 is complete when, on the pilot: without sign-in the intake web and the admin page go to the sign-in page and the admin API answers `401`; one sign-in opens both pages; a signed-in login that is not in `opsflow_member` gets `403` from the admin API; your login gets `200` with the `admin` role; a user header sent by the client is ignored; n8n answers `403` without the admin key; and `intake-web` listens only on `127.0.0.1:8080`. Stage 5F.3 is complete when every enabled member, `viewer` included, sees the switches, every Jira Customer option with its connection state, the recent runs and the change record, and a Jira failure still shows the database values. Stage 5F.4 is complete when an `operator` connects a customer from the page, its test message mentions the right owners, the next morning briefing reaches that channel, a disconnect stops it, every change is in `admin_audit` with previous and new values, and `engineer` and `viewer` members see no edit buttons and get `403` from the route API. Stage 5F.5 is complete when an `admin` turns a switch off and the next scheduled run stops at its first If, a holiday added on the page is skipped by the morning briefing, members are added and changed on the page, the last admin cannot be demoted, every change is in `admin_audit`, and an `operator` can change holidays but not the switches. Record the results in the [rollout plan](../oci-rollout-plan.md#phase-5f-admin-page).

## Notes

- **Same look as the intake web (2026-12-19, owner request):** the admin page (shown as *설정*, owner request 2026-12-19: it is the place for what was done with `psql`, not a separate admin console) uses the intake web's colours, Pretendard font (loaded from the intake web's `/assets/fonts/`, so it is not copied), dark top band and white panels, so both read as one system. The values are copied into `web/admin/assets/app.css`; change both files together.
- **OpsFlow sign-in page instead of the browser box (2026-12-19, owner request):** the browser's Basic authentication box cannot be styled and has no sign-out. The entry now shows its own page in the intake web's look; nginx checks the password itself with njs (built into the official image), so n8n is not called for sign-in or for every file. Passwords are stored only as PBKDF2-SHA256 hashes; the cookie is HttpOnly and SameSite=Strict, lasts 12 hours, and is signed with the account's hash, so a password change or a removed account ends the sign-in at once. Ten attempts per minute per address.
- **One shared team account (2026-12-19, owner plan):** the owner plans one shared account, with the network limited to the company. This works: create one account in `users` and one `opsflow_member` row (role `admin` or `operator`). The change record (`admin_audit.actor`) then shows the shared login, not the person, so ask for a clear *사유* on changes; separate accounts can be added later without other changes. If the entry is opened beyond SSH forwarding to the company network, put HTTPS in front of it first: over plain HTTP the password and cookie cross the network unencrypted (the cookie gets `Secure` automatically when served over HTTPS).
- **Why one entry (2026-12-19, owner decision):** with two nginx servers on two ports the browser keeps a separate Basic sign-in for each, so people signed in twice. Both pages now sit behind one server and one sign-in; what each person may do comes only from their role in `opsflow_member`. Both stay on the VM's loopback address and are reached through SSH forwarding, so a second port added no protection.
- **Roles:** `admin` (everything, including members), `operator` (customer channels, owners, per-customer switches, intake), `engineer` (intake; admin page read only), `viewer` (admin page read only; no intake). The admin API returns `can_intake` and `can_write` for the screens; the intake APIs start checking them in step 5G.2.
- **Why a separate database role:** `opsflow_admin` can write only `opsflow_member`, `admin_audit` (insert only), `alert_route` and `alert_setting`, and read `alert_run`, `alert_message` and `alert_holiday`. It cannot read mail records or AI judgements. `opsflow_app` still owns every table, so a person with the VM shell can change anything; the change record covers changes made through the admin page.
- **Single sign-on later (5G.5):** only the entry changes. A proxy in front of `intake-web` sets `X-OpsFlow-User` to the SSO user ID, and `opsflow_member.login` is updated to that ID.

---

## 한국어

### 상태와 범위

- **파일럿 반영(2026-12-19), 5F.2.1~5F.2.9:** OpsFlow 로그인 페이지로 바꾼 뒤 로그인과 브라우저 확인을 기록했습니다. 5F.2.8의 curl 확인은 예전 Basic 버전에서만 했습니다. 5F.2 단계인 접근제어 뼈대. 같은 날 OpsFlow 로그인 하나로 고침(Phase 5G의 5G.1): 접수 웹과 관리자 페이지가 함께 쓰는 회원 테이블 `opsflow_member`를 만드는 마이그레이션 [`0007_member_access.sql`](../../db/migrations/0007_member_access.sql), 접수 웹(`/`)과 관리자 페이지(`/admin/`)를 로그인 하나 뒤에 여는 입구 하나가 된(2026-12-19부터 브라우저 Basic 인증 창 대신 `/login/`의 OpsFlow 로그인 페이지) [intake-web nginx 템플릿](../../deploy/nginx/templates/intake-web.conf.template), 별도 `admin-web` 서비스가 없는 [Compose override](../../deploy/compose/compose.override.yaml), [`workflows/opsflow-admin-api/`](../../workflows/opsflow-admin-api/)의 관리자 API `/me`, 로그인한 사용자와 역할을 보여 주는 [`web/admin/`](../../web/admin/) 화면. 로컬 확인 결과는 [구축 계획 Phase 5F](../oci-rollout-plan.md#phase-5f-관리자-페이지)에 있습니다.
- **작성, 로컬 확인(2026-12-19), 파일럿 반영 전:** 5F.3 단계인 읽기 전용 현황. API `GET /api/admin/v1/overview`([`overview.sql`](../../workflows/opsflow-admin-api/overview.sql), [`code-overview-gate.js`](../../workflows/opsflow-admin-api/code-overview-gate.js), [`code-overview-response.js`](../../workflows/opsflow-admin-api/code-overview-response.js))와 관리자 화면의 스위치, 고객사 연결 상태, 최근 실행, 변경 기록(5F.3.1~5F.3.4).
- **작성, 로컬 확인(2026-12-19), 파일럿 반영 전:** 5F.4 단계인 설정 화면에서 고객사 연결. API `POST /api/admin/v1/route`([`route-request.sql`](../../workflows/opsflow-admin-api/route-request.sql), [`code-route-validate.js`](../../workflows/opsflow-admin-api/code-route-validate.js), [`code-route-test-result.js`](../../workflows/opsflow-admin-api/code-route-test-result.js), [`code-route-response.js`](../../workflows/opsflow-admin-api/code-route-response.js))와 **연결하기**·**수정** 패널: 연결, 채널·켜기와 끄기·담당자 변경, 테스트 메시지, 연결 해제(5F.4.1~5F.4.4). 평소 사용법은 [운영 매뉴얼](../operations-runbook.md#한국어)에 있습니다.
- **작성, 로컬 확인(2026-12-20), 파일럿 반영 전:** 5F.5 단계와 5G.4 회원 화면. API `POST /api/admin/v1/settings`([`settings-request.sql`](../../workflows/opsflow-admin-api/settings-request.sql), [`code-settings-validate.js`](../../workflows/opsflow-admin-api/code-settings-validate.js), [`code-settings-response.js`](../../workflows/opsflow-admin-api/code-settings-response.js), 마이그레이션 [`0008_settings_admin.sql`](../../db/migrations/0008_settings_admin.sql))와 설정 화면의 전체 스위치, Jira 링크 주소, AI 판단 지우기, 휴무일, 회원(5F.5.1~5F.5.5).
- **미구축:** 5F.7(Slack 목록에서 담당자 고르기). SSO는 [Phase 5G](../oci-rollout-plan.md#phase-5g-로그인과-회원)의 5G.5. 5F.4를 파일럿에 반영하기 전까지 고객사 경로와 담당자는 계속 `psql`로 넣습니다([Phase 5B의 5B.5](phase-5b.md#한국어), [Phase 5E의 5E.3](phase-5e.md#한국어)).
- 요구사항: [5. 관리자 페이지](../requirements.md#5-관리자-페이지)의 AD-01~09와 [6. 로그인과 회원](../requirements.md#6-로그인과-회원)의 MB-01~06.
- **이 단계부터 접수 웹도 로그인을 묻습니다.** 접수 웹을 쓰는 사람은 로그인 파일(5F.2.6)의 계정으로 들어갑니다. 팀 공용 계정 하나로도 됩니다. 접수 API가 `opsflow_member`를 확인하는 것은 5G.2입니다.
- **단계 번호:** 구축 계획은 5F를 5F.1~5F.7 단계로 나눕니다. 이 가이드의 단계 번호는 그 단계를 앞에 붙여, 5F.2.3은 5F.2 단계의 3번째 작업입니다.
- **근거:** 아래 모든 단계는 *재구성*입니다. 이 저장소의 파일과 공식 문서로 쓰고 로컬에서 확인했지만 파일럿에서는 아직 실행하지 않았습니다. 파일럿에서 화면을 확인하고 통과하면 *기록됨*으로 바꿉니다.

### 시작 전에

- [5B](phase-5b.md#한국어)와 [5E](phase-5e.md#한국어)가 구축되어 `alert_route`, `alert_setting`, `alert_run`, `alert_message`, `alert_holiday`가 있습니다(마이그레이션 0001~0006).
- 접수 웹이 실행 중이고([Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)), VM의 `~/msp-opsflow`에 저장소가 있습니다.
- `<PILOT_DIR>`의 VM 셸과 SSH 포워딩으로 연 n8n 편집기([Phase 1의 1.8](phase-1.md#18-tabby에-접속-저장하기)).

> **자리표시자** `<PILOT_DIR>`: 파일럿 Compose 프로젝트 폴더([Phase 3의 3.1](phase-3.md#31-원본-compose-프로젝트-확인)).

### 워크플로 한눈에 보기

브라우저 → `intake-web` nginx(`127.0.0.1:8080`, `/`와 `/admin/`에 로그인 페이지 `/login/`과 세션 쿠키 하나, `/api/admin/`에 `X-OpsFlow-User`와 관리자 Webhook 키를 붙임) → n8n `opsflow-admin-api`:

`Webhook - 내 정보 요청 수신` → `Code - 회원 요청 확인` → `Postgres - 회원 역할 조회` → `Code - 내 정보 응답 구성` → `If - 접근 허용`

- true → `Respond - 내 정보` (200)
- false → `Respond - 접근 거부` (403)

### 단계

#### 5F.2.1 `.env`에 키 추가와 DB 계정 만들기

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 화면에 출력하지 않고 `.env`에 두 값을 추가합니다: 관리자 Webhook 키와 새 DB 계정 `opsflow_admin`의 비밀번호. 그다음 DB 슈퍼유저로 계정을 만듭니다. 비밀번호는 표준 입력으로 넘겨 프로세스 목록에 보이지 않게 합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <PILOT_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo grep -q '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env || printf 'OPSFLOW_ADMIN_WEBHOOK_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -q '^OPSFLOW_ADMIN_DB_PASSWORD=' .env || printf 'OPSFLOW_ADMIN_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_ADMIN_WEBHOOK_KEY=\|^OPSFLOW_ADMIN_DB_PASSWORD=' .env
  pw=$(sudo grep '^OPSFLOW_ADMIN_DB_PASSWORD=' .env | cut -d= -f2-)
  printf "CREATE ROLE opsflow_admin LOGIN PASSWORD '%s';\nGRANT CONNECT ON DATABASE opsflow TO opsflow_admin;\n" "$pw" \
    | sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1
  unset pw
  sudo docker compose exec -T postgres psql -U postgres -d postgres -c "SELECT rolname, rolcanlogin, rolsuper FROM pg_roles WHERE rolname = 'opsflow_admin';"
  ```

- **성공 시:** `grep -c` 줄이 `2`를 출력하고, `CREATE ROLE`과 `GRANT`가 나오며, 마지막 조회가 `opsflow_admin | t | f`입니다.
- **실패 시 확인:** `role "opsflow_admin" already exists`: 이미 만들었습니다. `CREATE ROLE` 줄을 빼거나, 같은 `printf … |` 방식으로 `ALTER ROLE opsflow_admin PASSWORD '…'`를 실행해 비밀번호를 다시 맞춥니다. `role "postgres" does not exist`: 슈퍼유저 이름이 다릅니다. `compose.yaml`의 `POSTGRES_USER`를 확인합니다(파일럿 준비 스크립트는 기본값 `postgres`).
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 계정 명령은 로컬 PostgreSQL 16에서 확인.

#### 5F.2.2 마이그레이션 0007 적용과 첫 관리자 등록

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 저장소를 받고 [`0007_member_access.sql`](../../db/migrations/0007_member_access.sql)을 `opsflow_app`으로 한 번 적용한 뒤, 자신을 첫 관리자 회원으로 넣고 `admin_audit`에 기록합니다. `psql`로 넣는 회원은 첫 관리자 하나뿐이고, 이후 회원은 관리자 페이지의 회원 관리 화면(5G.4)에서 넣습니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_app -d opsflow -v ON_ERROR_STOP=1 < ~/msp-opsflow/db/migrations/0007_member_access.sql
  sudo docker compose exec -T postgres psql -U opsflow_app -d opsflow -v ON_ERROR_STOP=1 <<'SQL'
  INSERT INTO opsflow_member (login, role, display_name) VALUES ('<ADMIN_LOGIN>', 'admin', '<ADMIN_DISPLAY_NAME>');
  INSERT INTO admin_audit (actor, action, target, after, reason)
    VALUES ('<ADMIN_LOGIN>', 'member.bootstrap', '<ADMIN_LOGIN>', '{"role": "admin"}', '첫 관리자 등록(psql)');
  SELECT login, role, enabled FROM opsflow_member;
  SQL
  ```

- **성공 시:** 마이그레이션이 `BEGIN`, `CREATE TABLE` 두 번, `CREATE INDEX`, 여러 `GRANT`, `COMMIT`을 출력하고, 마지막 조회가 `<ADMIN_LOGIN> | admin | t`입니다.
- **실패 시 확인:** `role "opsflow_admin" does not exist`: 5F.2.1을 하지 않았습니다. 마이그레이션 전체가 되돌려졌으니 5F.2.1을 하고 다시 실행합니다. `relation "opsflow_member" already exists`: 이미 적용했습니다. 다시 실행하지 않습니다. `violates check constraint "opsflow_member_login_check"`: 로그인 ID는 영문, 숫자, `.`, `_`, `@`, `-`만 2~64자입니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 마이그레이션 0001~0007과 이 입력은 로컬 PostgreSQL 16에서 확인.

> **자리표시자**
> - `<ADMIN_LOGIN>`: OpsFlow(접수 웹과 관리자 페이지)에서 쓸 로그인 ID. 예: 도메인을 뺀 회사 계정 이름. 5F.2.6에서 만드는 사용자 이름과 정확히 같아야 합니다.
> - `<ADMIN_DISPLAY_NAME>`: 화면 위에 보일 이름. 비공개 DB에만 둡니다.

#### 5F.2.3 n8n 자격 증명 두 개 만들기

- **화면:** n8n → **Overview** → **Create** → **Credential**.
- **할 일:** 아래 이름 그대로 두 개를 만듭니다.

  | 이름 | 유형 | 값 |
  | --- | --- | --- |
  | `opsflow-admin-webhook-key` | Header Auth | **Name** `X-OpsFlow-Admin-Key`, **Value** `<ADMIN_WEBHOOK_KEY>` |
  | `opsflow-admin-postgres` | Postgres | **Host** `postgres`, **Database** `opsflow`, **User** `opsflow_admin`, **Password** `<ADMIN_DB_PASSWORD>`, **Port** `5432`, **SSL** *Disable* |

- **성공 시:** 둘 다 저장되고 Postgres는 **Test**를 통과합니다.
- **실패 시 확인:** Postgres *password authentication failed*: `.env`에서 값을 다시 복사합니다(공백·줄바꿈 없이). *permission denied for database*: 5F.2.1의 `GRANT CONNECT`를 하지 않았습니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 [Phase 3의 3.8](phase-3.md#38-n8n-자격-증명-만들기) 기존 자격 증명을 바탕으로 씀.

> **자리표시자**(각각 내 화면에서만 확인)
> - `<ADMIN_WEBHOOK_KEY>`: `sudo grep '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env | cut -d= -f2-`. 접수 웹 키와 달라서 접수 API 호출로는 관리자 API에 닿지 못합니다.
> - `<ADMIN_DB_PASSWORD>`: `sudo grep '^OPSFLOW_ADMIN_DB_PASSWORD=' .env | cut -d= -f2-`.

#### 5F.2.4 워크플로 `opsflow-admin-api` 만들기

- **화면:** n8n → **Overview** → **Create workflow**.
- **할 일:** 이름 `opsflow-admin-api`, 태그 `opsflow`, `admin`, `api`. 아래 순서로 노드를 추가합니다.
  1. **Webhook**, 이름 `Webhook - 내 정보 요청 수신`: **HTTP Method** `GET`, **Path** `opsflow/admin/v1/me`, **Authentication** *Header Auth*, 자격 증명 `opsflow-admin-webhook-key`, **Respond** *Using 'Respond to Webhook' Node*.
  2. **Code**, 이름 `Code - 회원 요청 확인`: *Run Once for All Items*, *JavaScript*. [`code-member-check.js`](../../workflows/opsflow-admin-api/code-member-check.js) 전체를 붙여 넣습니다.
  3. **Postgres**, 이름 `Postgres - 회원 역할 조회`: **Credential** `opsflow-admin-postgres`, **Operation** *Execute Query*, **Query**는 [`member-role.sql`](../../workflows/opsflow-admin-api/member-role.sql)의 `SELECT` 줄들, **Options** → **Query Parameters**(Expression):

     ```text
     {{ [ $json.login ] }}
     ```

     **Settings** → **Always Output Data** 켬. 등록되지 않은 로그인도 다음 노드로 넘어가게 합니다.
  4. **Code**, 이름 `Code - 내 정보 응답 구성`: *Run Once for All Items*, *JavaScript*. [`code-me-response.js`](../../workflows/opsflow-admin-api/code-me-response.js) 전체를 붙여 넣습니다.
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
  key=$(sudo grep '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env | cut -d= -f2-)
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Admin-Key: $key" "$url"
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Admin-Key: $key" -H 'X-OpsFlow-User: not-registered' "$url"
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Admin-Key: $key" -H 'X-OpsFlow-User: <ADMIN_LOGIN>' "$url"
  unset key
  ```

- **성공 시:**
  - `no key: HTTP 403`.
  - `{"status":"forbidden","reason":"no_login"} HTTP 403`.
  - `{"status":"forbidden","reason":"not_registered","login":"not-registered"} HTTP 403`.
  - `{"status":"ok","login":"<ADMIN_LOGIN>","role":"admin","role_label":"관리자","display_name":"<ADMIN_DISPLAY_NAME>","can_intake":true,"can_write":true} HTTP 200`.
- **실패 시 확인:** `The requested webhook "GET opsflow/admin/v1/me" is not registered`와 `404`: Publish하지 않았거나 메서드가 `GET`이 아닙니다. 키를 넣었는데도 `Authorization data is wrong!`와 `403`: Webhook 노드가 다른 자격 증명(예: `opsflow-intake-webhook-key`)을 쓰거나 자격 증명 **Value**가 `.env`와 다릅니다. 고친 뒤 **Save**하고 다시 Publish합니다(수정이라 Z를 올림: `v1.0.1 - …`). `500`: **Executions**에서 실패한 노드를 봅니다. `If - 접근 허용`에서 *Wrong type: 'true ' is a string*이면 조건의 `{{ $json.allowed }}` 뒤에 공백이 있습니다. 지우고(또는 **Convert types where required** 켜기) 다시 Publish합니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에

> **자리표시자** `<ADMIN_LOGIN>`: [5F.2.2](#5f22-마이그레이션-0007-적용과-첫-관리자-등록) 참고.

#### 5F.2.6 로그인 계정과 세션 키 만들기

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 로그인 쿠키에 서명하는 세션 키 `OPSFLOW_SESSION_SECRET`을 `.env`에 넣고, `intake-web/auth/` 폴더를 만든 뒤 저장소 스크립트로 그 안의 `users` 파일에 첫 계정을 넣습니다. 스크립트는 로그인 ID와 비밀번호(두 번)를 화면에 보이지 않게 묻고 PBKDF2-SHA256 해시만 저장합니다. 팀 공용 계정 하나만 두어도 됩니다(*참고* 참고). 계정을 더 둘 때도 같은 방법으로 넣습니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo grep -q '^OPSFLOW_SESSION_SECRET=' .env || printf 'OPSFLOW_SESSION_SECRET=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_SESSION_SECRET=' .env
  sudo mkdir -p intake-web/auth intake-web/admin intake-web/login intake-web/njs
  sudo python3 ~/msp-opsflow/deploy/nginx/opsflow-passwd.py set intake-web/auth/users
  sudo python3 ~/msp-opsflow/deploy/nginx/opsflow-passwd.py list intake-web/auth/users
  ls -l intake-web/auth/users
  ```

- **성공 시:** `grep -c`가 `1`, 스크립트가 `added: <ADMIN_LOGIN>`, `list`에 그 로그인, `ls -l`이 `-rw-r--r--`로 시작(폴더가 아니라 파일).
- **실패 시 확인:** `비밀번호는 10자 이상이어야 합니다`: 더 긴 비밀번호를 씁니다. `… 가 폴더입니다`: 예전에 컨테이너가 먼저 떠서 `users` 폴더가 생겼습니다. `sudo rmdir intake-web/auth/users` 후 `set` 줄을 다시 실행합니다. `python3: command not found`: `sudo dnf install -y python3`로 설치합니다.
- **참고:** 로그인 ID는 5F.2.2의 `opsflow_member.login`과 정확히 같아야 합니다(대소문자 구분). 비밀번호는 같은 `set` 줄로 바꾸고, 계정은 `sudo python3 ~/msp-opsflow/deploy/nginx/opsflow-passwd.py delete intake-web/auth/users <LOGIN>`으로 지웁니다. 둘 다 재시작 없이 다음 요청부터 적용되고, 그 계정의 기존 로그인은 바로 풀립니다. `<PILOT_DIR>`은 소유자만 읽을 수 있어 `644`로 두어도 다른 VM 사용자에게 해시가 보이지 않습니다. 컨테이너의 nginx 사용자가 읽어야 해서 이 권한이 필요합니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 스크립트로 만든 해시를 같은 `nginx:stable-alpine` 이미지의 로그인 처리가 받아들이는 것을 로컬에서 확인(2026-12-19).

#### 5F.2.7 로그인 페이지·관리자 페이지·접수 웹을 입구 하나로 띄우기

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 로그인 페이지, 관리자 화면, 접수 웹의 `index.html`과 `app.css`(로그아웃 버튼을 불러옴), 로그인 처리 코드(`njs`), nginx 기본 설정 `nginx.conf`, 템플릿을 복사하고 Compose override를 저장소 버전으로 바꾼 뒤 `intake-web`을 다시 만듭니다. 이제부터 접수 웹도 로그인한 뒤에만 열립니다.
- **붙여 넣을 내용:**

  ```bash
  sudo cp -r ~/msp-opsflow/web/login/. intake-web/login/
  sudo cp -r ~/msp-opsflow/web/admin/. intake-web/admin/
  sudo cp ~/msp-opsflow/web/intake/index.html intake-web/html/index.html
  sudo cp ~/msp-opsflow/web/intake/assets/app.css intake-web/html/assets/app.css
  sudo cp ~/msp-opsflow/deploy/nginx/njs/opsflow-auth.js intake-web/njs/
  sudo cp ~/msp-opsflow/deploy/nginx/nginx.conf intake-web/nginx.conf
  sudo cp -p intake-web/templates/intake-web.conf.template intake-web/templates/intake-web.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/nginx/templates/intake-web.conf.template intake-web/templates/
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/compose/compose.override.yaml compose.override.yaml
  ls -ld intake-web/nginx.conf intake-web/auth/users
  sudo docker compose config --services
  sudo docker compose up -d --no-deps --force-recreate intake-web
  sudo docker compose ps intake-web
  sudo ss -ltnp | grep ':8080'
  ```

- **성공 시:** `ls -ld` 두 줄이 `-`로 시작(파일), `config --services`에 `postgres`, `n8n`, `intake-web`, `intake-web`이 *running*, 수신 주소는 `127.0.0.1:8080` 하나뿐.
- **실패 시 확인:**
  - `OPSFLOW_SESSION_SECRET is required`나 `OPSFLOW_ADMIN_WEBHOOK_KEY is required`: 5F.2.6이나 5F.2.1에서 값을 넣지 않았습니다. 모든 `docker compose` 명령이 override 전체를 읽으므로 이것부터 고칩니다.
  - `intake-web`이 계속 재시작하고 `sudo docker compose logs --tail 20 intake-web`에 `nginx.conf … Is a directory`나 `pread() … failed (21: Is a directory)`: 파일을 복사하기 전에 컨테이너가 떠서 Docker가 같은 이름의 빈 폴더를 만들었습니다. `sudo docker compose stop intake-web`, 그 경로를 `sudo rmdir`, 파일을 다시 복사하고 `up -d` 줄을 다시 실행합니다.
  - `dlopen() … ngx_http_js_module.so failed`: 공식 `nginx:stable-alpine` 이미지가 아닙니다. override의 이미지를 그대로 씁니다.
  - 되돌리기: `.bak-…` 파일 두 개를 템플릿과 override 자리에 복사하고 `up -d` 줄을 다시 실행합니다.
- **Basic 인증 버전에서 바꿀 때(파일럿, 2026-12-19):** 5F.2.6과 5F.2.7을 그대로 한 뒤 `sudo rm -rf intake-web/htpasswd`로 예전 파일을 지웁니다.
- **나중에 갱신할 때:** `git -C ~/msp-opsflow pull --ff-only`, 앞의 `cp` 여덟 줄 반복, `sudo docker compose restart intake-web`. 접수 웹 자체 갱신은 [Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)와 같습니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 [Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)를 바탕으로 쓰고, 같은 `nginx:stable-alpine` 이미지(nginx 1.30, njs 1.0)에서 이 설정으로 시작하는 것을 로컬에서 확인.

#### 5F.2.8 nginx로 로그인과 헤더 확인

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 브라우저처럼 curl로 로그인해서(쿠키 파일은 `/tmp`에 두고 끝에 지움) 모든 문을 확인합니다.
- **붙여 넣을 내용:** 로그인 ID와 비밀번호를 묻습니다.

  ```bash
  h=http://127.0.0.1:8080; j=$(mktemp)
  for x in / /admin/ /assets/app.js /api/admin/v1/me /login/; do printf 'no login %s ' "$x"; curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "$h$x"; done
  read -r -p 'login: ' u; read -r -s -p 'password: ' p; echo
  printf 'wrong password '; curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' -d "{\"login\":\"$u\",\"password\":\"not-the-password\"}" "$h/auth/login"
  printf 'sign in '; printf '{"login":"%s","password":"%s"}' "$u" "$p" | curl -s -o /dev/null -c "$j" -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' --data-binary @- "$h/auth/login"
  unset p
  for x in / /admin/ /admin/assets/app.js; do printf '%s ' "$x"; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h$x"; done
  curl -s -b "$j" -w ' HTTP %{http_code}\n' "$h/api/admin/v1/me"
  curl -s -b "$j" -w ' HTTP %{http_code}\n' -H 'X-OpsFlow-User: not-registered' "$h/api/admin/v1/me"
  curl -s -o /dev/null -b "$j" -w 'POST: %{http_code}\n' -X POST "$h/api/admin/v1/me"
  for x in /rest/login /webhook-test/x /admin/x; do printf '%s ' "$x"; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h$x"; done
  printf 'sign out '; curl -s -o /dev/null -b "$j" -c "$j" -w '%{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' "$h/auth/logout"
  printf 'after sign out '; curl -s -o /dev/null -b "$j" -w '%{http_code}\n' "$h/api/admin/v1/me"
  rm -f "$j"; unset u j
  ```

- **성공 시:** 로그인 없이 `/`는 `302 …/login/`, `/admin/`은 `302 …/login/?next=/admin/`, `/assets/app.js`와 `/api/admin/v1/me`는 `401`, `/login/`은 `200`. `wrong password 401`, `sign in 200`, 세 화면 `200`, 두 `/me` 호출 모두 내 `"status":"ok"` 응답과 `HTTP 200`(curl이 보낸 헤더는 nginx가 바꿈), `POST: 403`, 나머지 세 경로 `404`, `sign out 200`, `after sign out 401`. 이동 주소 줄에 비밀번호가 보이지 않습니다.
- **실패 시 확인:** `sign in 500`: `sudo docker compose logs --tail 20 intake-web`에 원인이 나옵니다(`OPSFLOW_SESSION_SECRET is missing…`이나 `cannot read /etc/nginx/opsflow/users`). 맞는 비밀번호인데 `sign in 401`: 로그인 ID가 `users`의 줄과 다릅니다(대소문자 구분). `429`: 1분에 10번 넘게 시도했습니다. 1분 기다립니다. `sign in 400`: 비밀번호에 `"`나 `\`가 있으면 이 curl 줄이 처리하지 못합니다. 브라우저(5F.2.9)로 확인합니다. 두 번째 `/me`가 `not-registered`: `intake-web/templates/`의 템플릿이 저장소 버전이 아닙니다. `502`: nginx가 Compose 네트워크에서 `n8n`에 닿지 못합니다. `/me`가 `403`과 `not_registered`: `users`의 로그인과 `opsflow_member.login`이 다릅니다.
- **근거:** 재구성. 같은 확인을 로컬에서 `nginx:stable-alpine` 이미지와 n8n 대용 서버로 통과(2026-12-19). 쿠키를 고친 경우(401), 다른 로그인으로 바꾼 경우(401), 비밀번호를 바꾸면 기존 로그인이 풀리는 것, 시도 횟수 제한(429)도 확인.

#### 5F.2.9 브라우저에서 로그인

- **화면:** 접수 웹에 쓰던 기존 포워딩([Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기))으로 연 Windows 브라우저. 새 포워딩은 필요 없습니다.
- **할 일:** `http://localhost:<INTAKE_LOCAL_PORT>/admin/`을 엽니다. OpsFlow 로그인 페이지가 열리면 5F.2.6의 로그인 ID와 비밀번호를 넣습니다. 그다음 제목 위 **접수 화면으로**(또는 왼쪽 OpsFlow 로고), 오른쪽 위 톱니바퀴 아이콘을 차례로 누르고, 마지막으로 계정 이름 → **로그아웃**을 누릅니다.
- **성공 시:** 로그인 페이지가 접수 웹과 같은 모양(어두운 상단 띠, *로그인* 제목과 입력 칸 두 개, 초록 **로그인** 버튼이 있는 흰 카드)입니다. 비밀번호가 틀리면 빨간 *로그인 ID 또는 비밀번호가 맞지 않습니다.*가 보입니다. 로그인하면 설정 화면이 열립니다. 두 화면 모두 오른쪽 위에 같은 묶음이 있습니다. 톱니바퀴 아이콘(설정, 설정 화면에서는 초록색)과 계정 버튼(이름 첫 글자 동그라미, `<ADMIN_DISPLAY_NAME>`, ▾)입니다. 계정 버튼을 누르면 표시 이름, 로그인 ID, 역할 표시(관리자), **로그아웃**이 나옵니다. **접수 화면으로**나 OpsFlow 로고는 다시 묻지 않고 접수 웹을 열고, 접수 웹의 단계 표시(1·2·3)는 제목 위에 있습니다. **로그아웃**하면 로그인 페이지로 돌아가 *로그아웃했습니다.*가 보입니다. `users`에는 있지만 `opsflow_member`에 없는 로그인은 설정 화면에서 *접근 권한 없음*을 봅니다.
- **실패 시 확인:** 브라우저 기본 회색 로그인 창이 뜨면 예전 템플릿이 쓰이고 있습니다. 5F.2.7을 다시 합니다. *로그인 시도가 너무 많습니다*: 1분 기다립니다. 설정 화면의 *확인하지 못함 (HTTP 404)*: 워크플로를 Publish하지 않았습니다. 로그인은 12시간 유지되고, 지나면 다음 동작에서 *로그인이 만료되었습니다*와 함께 로그인 페이지로 돌아갑니다.
- **근거:** 기록됨(파일럿, 2026-12-19). 그 전에 로컬에서 `nginx:stable-alpine` 이미지를 거쳐 Chromium으로 확인(2026-12-19).

> **자리표시자** `<INTAKE_LOCAL_PORT>`: 접수 웹에 이미 쓰는 Tabby 포워딩(→ `127.0.0.1:8080`)의 내 PC 쪽 포트. Tabby → *Private VM* 프로필 → **Ports**에서 확인합니다.

#### 5F.3.1 `opsflow-admin-api`에 현황 조회 가지 추가

5F.3 단계는 읽기 전용 API `GET /api/admin/v1/overview` 하나와 관리자 화면의 읽기 전용 영역 네 개(알림 스위치, 고객사 연결 상태, 최근 실행, 변경 기록)를 더합니다. 켜진 회원이면 `viewer`를 포함해 누구나 읽을 수 있고, 화면에서 설정을 바꾸는 기능은 아직 없습니다.

- **화면:** n8n → 워크플로 `opsflow-admin-api`(5F.2.4와 같은 워크플로. 노드 이름은 이 안에서만 겹치지 않으면 됩니다).
- **할 일:** 아래 노드로 두 번째 가지를 순서대로 추가합니다.
  1. **Webhook**, 이름 `Webhook - 현황 요청 수신`: **HTTP Method** `GET`, **Path** `opsflow/admin/v1/overview`, **Authentication** *Header Auth*, 자격 증명 `opsflow-admin-webhook-key`, **Respond** *Using 'Respond to Webhook' Node*.
  2. **Postgres**, 이름 `Postgres - 현황 조회`: **Credential** `opsflow-admin-postgres`, **Operation** *Execute Query*, **Query**는 [`overview.sql`](../../workflows/opsflow-admin-api/overview.sql)의 `SELECT`, **Options** → **Query Parameters**(Expression):

     ```text
     {{ [ String($json.headers['x-opsflow-user'] ?? '') ] }}
     ```

     이 쿼리는 항상 한 줄을 돌려주므로 **Always Output Data**는 필요 없습니다.
  3. **Code**, 이름 `Code - 현황 접근 확인`: *Run Once for All Items*, *JavaScript*. [`code-overview-gate.js`](../../workflows/opsflow-admin-api/code-overview-gate.js) 전체를 붙여 넣습니다.
  4. **If**, 이름 `If - 현황 접근 허용`. 조건: **Boolean** → `{{ $json.allowed }}` → *is true*.
  5. **false** 쪽에 **Respond to Webhook**, 이름 `Respond - 현황 접근 거부`: **Respond With** *JSON*, **Response Code** `403`, **Response Body**(Expression) `{{ JSON.stringify($json.body) }}`.
  6. **true** 쪽에 **HTTP Request**, 이름 `Jira - 고객사 선택지 조회`: [Phase 4의 4.6](phase-4.md#46-jira-생성-메타데이터-조회) `Jira - 생성 메타데이터 조회`와 같은 **Method**, **URL**, 자격 증명(그 노드를 복사해 이름만 바꿈). **Settings**: **Always Output Data** 켬, **On Error** *Continue (regular output)*. Jira가 실패해도 DB 값은 보이게 합니다.
  7. **Code**, 이름 `Code - 현황 응답 구성`: *Run Once for All Items*, *JavaScript*. [`code-overview-response.js`](../../workflows/opsflow-admin-api/code-overview-response.js) 전체를 붙여 넣고 `<CF_CUSTOMER>`를 고객사 필드 ID로 바꿉니다.
  8. **Respond to Webhook**, 이름 `Respond - 현황`: *JSON*, **Response Code** `200`, **Response Body**(Expression) `{{ JSON.stringify($json) }}`.
- **성공 시:** 테스트 호출(5F.3.2를 테스트 URL로)이 `Respond - 현황`에서 끝나고, `Code - 현황 응답 구성`의 `customers`에 Jira 고객사 선택지마다 한 줄이 보입니다.
- **실패 시 확인:** `jira_error`가 `고객사 필드를 찾지 못했습니다.`: `<CF_CUSTOMER>`가 필드 ID가 아닙니다. 초안 API의 `Code - 초안 응답 구성`에서 복사합니다. `Postgres - 현황 조회`에서 `permission denied for table …`: 마이그레이션 0007을 적용하지 않았거나 자격 증명이 `opsflow_admin`이 아닙니다.
- **근거:** 재구성. 쿼리는 로컬 PostgreSQL 16에서 `opsflow_admin`으로 실행했고, 두 Code 파일은 로컬 Node로 확인(조회 역할 허용, 미등록·꺼짐·로그인 없음 거부, Jira 실패 시 DB 값 유지, 상태 *연결됨*·*꺼짐*·*채널 없음*·*Jira에 없음*).

> **자리표시자** `<CF_CUSTOMER>`: Jira 고객사 필드 ID([Phase 3의 3.4](phase-3.md#34-생성-메타데이터-읽고-id-적기)). 초안 API `Code - 초안 응답 구성`의 값과 같습니다.

#### 5F.3.2 Publish하고 VM에서 확인

- **화면:** n8n 편집기 → **Publish**, 이어서 `<PILOT_DIR>`의 VM 셸.
- **할 일:** Publish timeline에서 직전 버전(5F.2.5의 `v1.0.0`)을 확인하고 **Version name** `v1.1.0 - 관리자 현황 조회 추가`, **Describe changes** `Webhook - 현황 요청 수신, Postgres - 현황 조회, Code - 현황 접근 확인·현황 응답 구성, Jira - 고객사 선택지 조회 추가`로 Publish합니다.
- **붙여 넣을 내용:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/admin/v1/overview
  curl -sS -o /dev/null -w 'no key: HTTP %{http_code}\n' "$url"
  key=$(sudo grep '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env | cut -d= -f2-)
  curl -sS -w ' HTTP %{http_code}\n' -H "X-OpsFlow-Admin-Key: $key" -H 'X-OpsFlow-User: not-registered' "$url"
  curl -sS -H "X-OpsFlow-Admin-Key: $key" -H 'X-OpsFlow-User: <ADMIN_LOGIN>' "$url" | python3 -c 'import json,sys; o=json.load(sys.stdin); print(o["status"], repr(o["jira_error"])); [print(c["name"], c["state"]) for c in o["customers"]]'
  unset key
  ```

- **성공 시:** `no key: HTTP 403`, `{"status":"forbidden","reason":"not_registered","login":"not-registered"} HTTP 403`, 그다음 `ok ''`와 고객사마다 한 줄. 예: `B고객사 no_channel`, `A고객사 connected`.
- **실패 시 확인:** `jira_error`가 비어 있지 않으면 Jira 자격 증명이나 URL을 봅니다(5F.3.1). 경로를 넣은 고객사가 `not_in_jira`이면 `alert_route`의 `customer_option_id`가 현재 선택지 ID가 아닙니다. 생성 메타데이터와 대조합니다.
- **근거:** 재구성.

#### 5F.3.3 관리자 화면과 nginx 갱신

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 새 관리자 화면과 템플릿(`location = /api/admin/v1/overview` 추가)을 복사하고 `intake-web`을 재시작합니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo cp -r ~/msp-opsflow/web/admin/. intake-web/admin/
  sudo cp -p intake-web/templates/intake-web.conf.template intake-web/templates/intake-web.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/nginx/templates/intake-web.conf.template intake-web/templates/
  sudo docker compose restart intake-web
  u=http://127.0.0.1:8080
  curl -s -o /dev/null -w 'no login: %{http_code}\n' "$u/api/admin/v1/overview"
  read -r -s -p 'password: ' p; echo
  curl -s -o /dev/null -w 'overview: %{http_code}\n' -u "<ADMIN_LOGIN>:$p" "$u/api/admin/v1/overview"
  curl -s -o /dev/null -w 'POST: %{http_code}\n' -u "<ADMIN_LOGIN>:$p" -X POST "$u/api/admin/v1/overview"
  unset p
  ```

- **성공 시:** `no login: 401`, `overview: 200`, `POST: 403`.
- **실패 시 확인:** `overview`가 `404`: `intake-web/templates/`의 템플릿이 이전 것입니다. 다시 복사하고 재시작합니다. `504`: Jira가 40초 넘게 걸렸습니다. 다시 해 보고 **Executions**에서 `Jira - 고객사 선택지 조회`를 봅니다.
- **근거:** 재구성. 같은 호출을 로컬 nginx 1.24와 n8n 대용 서버로 통과(2026-12-19).

#### 5F.3.4 화면 읽기

- **화면:** 브라우저 `http://localhost:<INTAKE_LOCAL_PORT>/admin/`(Ctrl+Shift+R로 새로 고침).
- **할 일:** 위에서부터 패널 네 개(고객사 연결, 알림 설정, 최근 실행, 변경 기록)를 확인합니다. `?mock=admin`은 API 호출 없이 가상 값으로 같은 영역을 보여 줍니다.
- **성공 시:**
  - **고객사 연결:** Jira 고객사 선택지 전부가 보이고, *채널 없음*(`alert_route`에 줄이 없어 그 고객사 이슈는 알림이 가지 않음)이 맨 위, 그다음 *Jira에 없음*(선택지가 없어진 경로), *꺼짐*, *연결됨* 순서입니다. Slack 채널, 정·부 담당 ID, 오늘 브리핑을 보냈는지가 함께 보입니다. 파일럿 가상 데이터로는 A고객사가 *연결됨*, B고객사가 *채널 없음*입니다.
  - **알림 설정:** 아침 브리핑·알림, AI 분석, 업무 중 확인(14:00)이 `alert_setting`과 같게 켜짐·꺼짐으로 보이고 Jira 링크 주소가 보입니다.
  - **최근 실행:** 최근 10회를 KST로, 아침 브리핑인지 업무 중 확인인지, 건수와 채널 없는 고객사·전송 실패 고객사를 보여 줍니다.
  - **변경 기록:** `admin_audit` 최근 30건. 5F.2.2의 첫 관리자 등록부터 보입니다.
  - `viewer`도 같은 화면을 보고 수정 버튼은 없습니다(아직 수정 기능이 없음).
- **실패 시 확인:** **다시 시도** 버튼이 있는 *현황을 불러오지 못했습니다* 상자와 작은 글씨 *HTTP 404 · …*: 5F.3.2의 워크플로 버전을 Publish하지 않았습니다. Publish한 뒤 **다시 시도**를 누릅니다. 노란 안내 *Jira 고객사 선택지를 읽지 못해…*: Jira 호출이 실패해 `alert_route`에 있는 고객사만 보입니다.
- **근거:** 재구성. 두 Code 파일이 만든 응답과 `?mock=admin`으로 로컬 nginx를 거쳐 확인.

#### 5F.4.1 `opsflow-admin-api`에 고객사 연결 수정 분기 추가

5F.4 단계에서는 `admin`과 `operator` 회원이 `psql` 대신 설정 화면에서 고객사를 Slack 채널에 연결하고, 채널·고객사별 켜기·끄기·정·부 담당을 바꾸고, 테스트 메시지를 보내고, 연결을 해제합니다. API 하나 `POST /api/admin/v1/route`가 세 작업 `save`, `test`, `disconnect`를 받습니다. 저장과 해제는 변경과 `admin_audit` 기록(이전·새 값)을 SQL 한 문장에서 함께 씁니다. 테스트 메시지는 `route.test`로 기록합니다. 담당자는 Slack 멤버 ID로 넣고, 테스트 메시지의 멘션으로 맞는 사람인지 확인합니다(2026-12-19 소유자 결정: Slack 권한 추가 없음).

- **화면:** n8n → 워크플로 `opsflow-admin-api`.
- **할 일:** 세 번째 분기로 아래 노드를 추가합니다.
  1. **Webhook**, 이름 `Webhook - 연결 수정 요청 수신`: **HTTP Method** `POST`, **Path** `opsflow/admin/v1/route`, **Authentication** *Header Auth*, 자격 증명 `opsflow-admin-webhook-key`, **Respond** *Using 'Respond to Webhook' Node*.
  2. **Postgres**, 이름 `Postgres - 수정 요청자 조회`: **Credential** `opsflow-admin-postgres`, **Operation** *Execute Query*, **Query**에 [`route-request.sql`](../../workflows/opsflow-admin-api/route-request.sql)의 `SELECT`, **Options** → **Query Parameters**(Expression):

     ```text
     {{ [ String($json.headers['x-opsflow-user'] ?? ''), String($json.body?.option_id ?? '') ] }}
     ```

  3. **Code**, 이름 `Code - 수정 요청 확인`: *Run Once for All Items*, *JavaScript*. [`code-route-validate.js`](../../workflows/opsflow-admin-api/code-route-validate.js) 전체를 붙여 넣습니다.
  4. **If**, 이름 `If - 수정 허용`. 조건: **Boolean** → `{{ $json.allowed }}` → *is true*.
  5. **false** 쪽에 **Respond to Webhook**, 이름 `Respond - 수정 거부`: **Respond With** *JSON*, **Response Body**(Expression) `{{ JSON.stringify($json.body) }}`, **Options** → **Response Code**(Expression) `{{ $json.status_code }}`.
  6. **true** 쪽에 **If**, 이름 `If - 테스트 메시지인지`. 조건: **String** → `{{ $json.action }}` → *is equal to* → `test`.
  7. 그 **true** 쪽에 **Slack** → *Send a message*, 이름 `Slack - 테스트 메시지`: 자격 증명 `opsflow-followup-slack-bot`, **Send Message To** `Channel`, **Channel** *By ID*에 Expression `{{ $json.test.channel_id }}`, **Message Type** `Simple Text Message`, **Message Text**(Expression) `{{ $json.test.text }}`, **Add option** → **Include Link to Workflow** 끄기. **Settings** → **On Error** *Continue (regular output)*. 봇이 없는 채널도 읽을 수 있는 오류로 돌아옵니다.
  8. **Code**, 이름 `Code - 테스트 결과 기록`: *Run Once for All Items*, *JavaScript*. [`code-route-test-result.js`](../../workflows/opsflow-admin-api/code-route-test-result.js) 전체를 붙여 넣습니다.
  9. **Postgres** → *Execute a SQL query*, 이름 `Postgres - 연결 쓰기`: **Credential** `opsflow-admin-postgres`, **Query**(Expression) `{{ $json.sql }}`. `If - 테스트 메시지인지`의 **false** 출력과 `Code - 테스트 결과 기록`을 **둘 다** 여기에 연결합니다.
  10. **Code**, 이름 `Code - 수정 응답 구성`: *Run Once for All Items*, *JavaScript*. [`code-route-response.js`](../../workflows/opsflow-admin-api/code-route-response.js) 전체를 붙여 넣습니다.
  11. **Respond to Webhook**, 이름 `Respond - 수정 결과`: *JSON*, **Response Body**(Expression) `{{ JSON.stringify($json.body) }}`, **Options** → **Response Code**(Expression) `{{ $json.status_code }}`.
- **성공 시:** 테스트 URL로 5F.4.2의 호출을 보내면 잘못된 채널은 `Respond - 수정 거부`에서, 테스트 메시지는 `Slack - 테스트 메시지`를 지나 `Respond - 수정 결과`에서 끝납니다.
- **실패 시 확인:** `Code - 수정 요청 확인`이 `Webhook - 연결 수정 요청 수신` 노드가 없다고 함: Webhook 이름이 코드 첫 줄과 다릅니다. `Postgres - 연결 쓰기`에서 `permission denied for table alert_route`: 자격 증명이 `opsflow-admin-postgres`가 아니라 `opsflow-postgres`입니다. 거부인데 `200`으로 답함: **Response Code**가 Expression이 아닙니다.
- **근거:** 재구성. 세 Code 파일과 만들어진 SQL을 로컬(Node, PostgreSQL 16의 `opsflow_admin`)에서 14가지 경우로 실행: 조회 역할·미등록 거부, 채널 이름·잘못된 멤버 ID는 칸별 오류, 정·부 담당이 같은 사람이면 거부, 새로 연결, 이름에 따옴표와 `$$`가 든 수정, 테스트 전송, 봇 없는 채널 테스트(`not_in_channel`), 사유 없는 해제 거부, 해제, 이미 해제된 고객사 해제, 사유 없는 채널 변경 거부와 사유 있는 변경 저장, 사유 없는 담당자 변경 저장. n8n 구성 전이며, 파일럿 n8n 버전에서 **Response Code**가 Expression을 받는지는 확인하지 않았습니다.

#### 5F.4.2 Publish하고 VM에서 확인

- **화면:** n8n 편집기 → **Publish**, 그다음 `<PILOT_DIR>`의 VM 셸.
- **할 일:** Publish 타임라인에서 직전 버전(5F.3.2의 `v1.1.0`)을 확인하고 **Version name** `v1.2.0 - 고객사 연결 수정 추가`, **Describe changes** `Webhook - 연결 수정 요청 수신, Postgres - 수정 요청자 조회·연결 쓰기, Code - 수정 요청 확인·테스트 결과 기록·수정 응답 구성, Slack - 테스트 메시지 추가`로 Publish합니다. 그다음 잘못된 요청 하나와 테스트 메시지 하나를 보냅니다. 아직 아무것도 저장하지 않습니다.
- **붙여 넣을 내용:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/admin/v1/route
  key=$(sudo grep '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env | cut -d= -f2-)
  h=(-H "X-OpsFlow-Admin-Key: $key" -H 'X-OpsFlow-User: <ADMIN_LOGIN>' -H 'Content-Type: application/json')
  curl -sS -w ' HTTP %{http_code}\n' "${h[@]}" -d '{"action":"save","option_id":"<B_OPTION_ID>","customer_name":"B고객사","channel_id":"general"}' "$url"
  curl -sS -w ' HTTP %{http_code}\n' "${h[@]}" -d '{"action":"test","option_id":"<B_OPTION_ID>","customer_name":"B고객사","channel_id":"<TEST_CHANNEL_ID>","owner":"<OWNER_SLACK_MEMBER_ID>"}' "$url"
  unset key h
  ```

- **성공 시:** 첫 호출은 `{"status":"invalid","reason":"invalid_input","errors":{"channel_id":"채널 ID는 C로 시작…"}} HTTP 400`, 두 번째는 `{"status":"ok","result":"tested",…,"slack":{"ok":true}} HTTP 200`이고 테스트 채널에 `[OpsFlow 설정 확인] 이 채널로 B고객사 알림이 옵니다.`와 담당자 이름 멘션이 보입니다.
- **실패 시 확인:** `"slack":{"ok":false,"error":"not_in_channel"}`: 테스트 채널에서 `/invite @OpsFlow`를 실행합니다. `"reason":"read_only"`: `<ADMIN_LOGIN>`의 역할이 `engineer`나 `viewer`입니다.
- **근거:** 재구성.

> **참고**
> - `<B_OPTION_ID>`: B고객사의 Jira 고객사 선택지 ID. 설정 화면에서 고객사를 열면 이름 아래(*Jira 고객사 선택지 ID …*)에, 또는 5F.3.2 출력에 보입니다.
> - `<TEST_CHANNEL_ID>`: 이 확인용으로 봇을 초대한(`/invite @OpsFlow`) Slack 채널. 고객사 채널이 아닌 것. Slack → 채널 이름 → **정보** → **채널 ID**(C로 시작).
> - `<OWNER_SLACK_MEMBER_ID>`: 내 Slack 멤버 ID. 내 프로필 → **⋮** → **멤버 ID 복사**([Phase 5E의 5E.3](phase-5e.md#5e3-고객사별-정부-담당-정하기)).

#### 5F.4.3 설정 화면과 nginx 갱신

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 화면과 템플릿(`location = /api/admin/v1/route` 추가)을 복사하고 `intake-web`을 다시 시작한 뒤 nginx의 막는 규칙을 확인합니다. 이 경로는 `Content-Type: application/json`과 `X-OpsFlow-Request: 1` 헤더가 있는 `POST`만 받습니다. 그래서 다른 웹사이트가 내 브라우저의 로그인을 빌려 설정을 바꾸지 못합니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo cp -r ~/msp-opsflow/web/admin/. intake-web/admin/
  sudo cp -p intake-web/templates/intake-web.conf.template intake-web/templates/intake-web.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/nginx/templates/intake-web.conf.template intake-web/templates/
  sudo docker compose restart intake-web
  u=http://127.0.0.1:8080/api/admin/v1/route
  read -r -s -p 'password: ' p; echo
  a=(-s -o /dev/null -u "<ADMIN_LOGIN>:$p")
  echo "GET: $(curl "${a[@]}" -w '%{http_code}' "$u")"
  echo "no header: $(curl "${a[@]}" -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' "$u")"
  echo "form: $(curl "${a[@]}" -w '%{http_code}' -X POST -H 'X-OpsFlow-Request: 1' -d 'a=b' "$u")"
  echo "json: $(curl "${a[@]}" -w '%{http_code}' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' -d '{}' "$u")"
  unset p a
  ```

- **성공 시:** `GET: 403`, `no header: 403`, `form: 415`, `json: 400`(요청이 관리자 API까지 가서 빈 작업이라 거부됨).
- **실패 시 확인:** `json: 404`: `intake-web/templates/`의 템플릿이 예전 것입니다. 관리자 로그인인데 `json: 403`: `SELECT login, role, enabled FROM opsflow_member;`로 `<ADMIN_LOGIN>`의 역할을 확인합니다.
- **근거:** 재구성. 같은 호출이 2026-12-19 로컬 nginx 1.24와 n8n 대용 서버에서 통과했고, 8 KB가 넘는 본문은 `413`, 두 헤더를 보내도 로그인이 없으면 `401`, 클라이언트가 보낸 `X-OpsFlow-User`는 로그인 사용자로 바뀌는 것도 확인했습니다.

#### 5F.4.4 설정 화면에서 고객사 연결

- **화면:** 브라우저 `http://localhost:<INTAKE_LOCAL_PORT>/admin/`(Ctrl+Shift+R).
- **할 일:**
  1. **고객사 연결**에서 B고객사가 *채널 없음*이고 초록 **연결하기** 버튼이 있습니다. 누르면 오른쪽에 새 고객사용 네 단계가 적힌 패널이 열립니다.
  2. **Slack 채널 ID** `<TEST_CHANNEL_ID>`, **정 담당 멤버 ID** `<OWNER_SLACK_MEMBER_ID>`, **변경 사유** `5F.4 확인`.
  3. **테스트 메시지**를 누르고 Slack 채널에서 맞는 사람이 멘션됐는지 봅니다.
  4. **저장**을 누릅니다.
  5. B고객사를 다시 열고(**수정**) **연결 해제** → 빨간 상자의 **해제**를 누릅니다. 사유를 물으면 `5F.4 확인 끝`을 적고 **해제**를 다시 누릅니다. 파일럿을 B고객사 채널 없음 상태로 되돌리는 것입니다.
  6. `viewer` 역할 회원으로(또는 `?mock=viewer`) 열면 **연결하기**, **수정** 버튼이 없습니다.
- **성공 시:** 3 뒤에 초록 안내 *테스트 메시지를 보냈습니다…*. 4 뒤에 패널이 닫히고 아래에 *B고객사 연결을 저장했습니다.*, B고객사가 *연결됨*, **변경 기록**에 `route.test`와 `route.create`. 5 뒤에 B고객사가 다시 *채널 없음*, 기록에 사유와 함께 `route.delete`.
- **실패 시 확인:** 빨간 안내 *보내지 못했습니다(not_in_channel)…*: 채널에 봇을 초대합니다. 입력 칸이 빨개짐: ID 대신 채널 이름이나 표시 이름을 넣었습니다. 모든 작업이 *요청이 거부되었습니다(HTTP 403)*: 5F.4.3 전에 연 화면입니다. 새로 고칩니다.
- **근거:** 재구성. 같은 흐름을 2026-12-19 로컬 Chromium에서 nginx와 n8n 대용 서버, 그리고 `?mock=admin`으로 확인.

#### 5F.5.1 마이그레이션 0008 적용

5F.5 단계(Phase 5G의 회원 화면 5G.4 포함)는 평소 `psql`로 하던 마지막 작업들을 설정 화면으로 옮깁니다. 전체 스위치 세 개, Jira 링크 주소, AI 판단 지우기, 휴무일 목록, 회원입니다. API 하나 `POST /api/admin/v1/settings`가 작업 여섯 가지를 받습니다. 역할별로 할 수 있는 일은 이렇습니다.

| 작업 | 바뀌는 것 | 역할 |
| --- | --- | --- |
| `switches` | `alert_setting.enabled`, `ai_enabled`, `check_enabled` | `admin` |
| `jira_url` | `alert_setting.jira_site_url` | `admin` |
| `ai_reset` | `ai_issue_insight` 전체 삭제(사유 필수) | `admin` |
| `holiday_add`, `holiday_delete` | `alert_holiday` | `admin`, `operator` |
| `member_save` | 회원 추가, 이름·역할·켜짐 변경. 켜진 마지막 `admin`은 역할을 내리거나 끌 수 없음 | `admin` |

모든 작업은 변경과 이전·새 값이 담긴 `admin_audit` 한 줄을 SQL 한 문장에서 함께 씁니다.

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 저장소를 받고 [`0008_settings_admin.sql`](../../db/migrations/0008_settings_admin.sql)을 한 번 적용합니다. `opsflow_admin`이 휴무일을 넣고 지우며, AI 판단을 지울 수 있게 합니다(읽기는 여전히 안 됨).
- **붙여 넣을 내용:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_app -d opsflow -v ON_ERROR_STOP=1 < ~/msp-opsflow/db/migrations/0008_settings_admin.sql
  ```

- **성공 시:** `BEGIN`, `GRANT`, `GRANT`, `COMMIT`.
- **실패 시 확인:** `role "opsflow_admin" does not exist`: 이 DB에서 5F.2.1을 하지 않았습니다.
- **근거:** 재구성. PostgreSQL 16에서 0001~0007 다음에 로컬 적용(2026-12-20). `opsflow_admin`으로 휴무일 추가·이름 변경·삭제와 AI 판단 삭제가 되고, `ai_issue_insight` 읽기는 여전히 거부됨.

#### 5F.5.2 `opsflow-admin-api`에 설정 변경 분기 추가

- **화면:** n8n → 워크플로 `opsflow-admin-api`.
- **할 일:** 네 번째 분기를 아래 노드로 만듭니다. 5F.4.1의 고객사 연결 분기와 같은 모양이고 Slack만 없습니다.
  1. **Webhook**, 이름 `Webhook - 설정 변경 요청 수신`: **HTTP Method** `POST`, **Path** `opsflow/admin/v1/settings`, **Authentication** *Header Auth*·자격 증명 `opsflow-admin-webhook-key`, **Respond** *Using 'Respond to Webhook' Node*.
  2. **Postgres**, 이름 `Postgres - 설정 요청자 조회`: **Credential** `opsflow-admin-postgres`, **Operation** *Execute Query*, **Query**는 [`settings-request.sql`](../../workflows/opsflow-admin-api/settings-request.sql)의 `SELECT`. **Options** → **Query Parameters**(Expression):

     ```text
     {{ [ String($json.headers['x-opsflow-user'] ?? ''), String($json.body?.login ?? ''), String($json.body?.date ?? '') ] }}
     ```

  3. **Code**, 이름 `Code - 설정 요청 확인`: *Run Once for All Items*, *JavaScript*. [`code-settings-validate.js`](../../workflows/opsflow-admin-api/code-settings-validate.js) 전체를 붙여 넣습니다.
  4. **If**, 이름 `If - 설정 변경 허용`. 조건: **Boolean** → `{{ $json.allowed }}` → *is true*. **Options**에서 **Convert types where required**를 켭니다.
  5. **false** 쪽에 **Respond to Webhook**, 이름 `Respond - 설정 거부`: **Respond With** *JSON*, **Response Body**(Expression) `{{ JSON.stringify($json.body) }}`, **Options** → **Response Code**(Expression) `{{ $json.status_code }}`.
  6. **true** 쪽에 **Postgres** → *Execute a SQL query*, 이름 `Postgres - 설정 쓰기`: **Credential** `opsflow-admin-postgres`, **Query**(Expression) `{{ $json.sql }}`.
  7. **Code**, 이름 `Code - 설정 응답 구성`: *Run Once for All Items*, *JavaScript*. [`code-settings-response.js`](../../workflows/opsflow-admin-api/code-settings-response.js) 전체를 붙여 넣습니다.
  8. **Respond to Webhook**, 이름 `Respond - 설정 결과`: *JSON*, **Response Body**(Expression) `{{ JSON.stringify($json.body) }}`, **Options** → **Response Code**(Expression) `{{ $json.status_code }}`.
- **함께 할 일:** 현황 분기(5F.3.1)의 `Postgres - 현황 조회` Query를 최신 [`overview.sql`](../../workflows/opsflow-admin-api/overview.sql)로, `Code - 현황 응답 구성`을 최신 [`code-overview-response.js`](../../workflows/opsflow-admin-api/code-overview-response.js)로 바꿉니다. 이제 휴무일(일주일 전부터)과, `admin`에게만 회원 목록을 함께 돌려줍니다. 5F.3.1에서 넣은 `CF_CUSTOMER` 값은 그대로 둡니다.
- **성공 시:** 캔버스에 Webhook → Postgres → Code → If 네 번째 줄이 생기고, false는 `Respond - 설정 거부`, true는 Postgres → Code → `Respond - 설정 결과`로 끝납니다.
- **실패 시 확인:** `Code - 설정 요청 확인`이 `Webhook - 설정 변경 요청 수신` 노드가 없다고 하면 Webhook 이름이 코드와 다릅니다. `Postgres - 설정 쓰기`에서 `permission denied for table alert_holiday`: 5F.5.1을 건너뛰었거나 자격 증명이 `opsflow-postgres`입니다.
- **근거:** 재구성. Code 파일과 만들어진 SQL을 로컬에서 실행(Node, PostgreSQL 16의 `opsflow_admin`, 2026-12-20)해 24가지 경우를 확인함: 조회·운영자의 관리자 작업 거부, 바뀐 것 없음 거부, 스위치 끄기와 켜기, 틀린·맞는 Jira 주소(끝의 `/`와 대문자는 정리), 사유 없는 AI 지우기 거부와 사유 있는 지우기, 없는 날짜(`2027-02-30`)와 이름 없음 거부, 이름에 따옴표와 `$$`가 든 휴무일 추가·이름 변경·삭제, 목록에 없는 날짜 삭제 거부, 회원 추가, 바뀐 것 없는 저장 거부, 회원 변경과 끄기, 마지막 관리자의 역할 내림·끄기 거부. n8n에는 아직 만들지 않음.

#### 5F.5.3 Publish하고 VM에서 확인

- **화면:** n8n 편집기 → **Publish**, 그다음 `<PILOT_DIR>`의 VM 셸.
- **할 일:** Publish Timeline에서 직전 버전(5F.4.2의 `v1.2.0`)을 확인하고 **Version name** `v1.3.0 - 설정 변경 추가`, **Describe changes** `Webhook - 설정 변경 요청 수신, Postgres - 설정 요청자 조회·설정 쓰기, Code - 설정 요청 확인·설정 응답 구성 추가, 현황 조회에 휴무일·회원 추가`로 Publish합니다. 그다음 시험용 휴무일 하나를 넣었다 지웁니다.
- **붙여 넣을 내용:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/admin/v1/settings
  key=$(sudo grep '^OPSFLOW_ADMIN_WEBHOOK_KEY=' .env | cut -d= -f2-)
  read -r -p 'login ID: ' u
  h=(-H "X-OpsFlow-Admin-Key: $key" -H "X-OpsFlow-User: $u" -H 'Content-Type: application/json')
  curl -sS -w ' HTTP %{http_code}\n' "${h[@]}" -d '{"action":"holiday_add","date":"2099-12-31","name":"5F.5 확인"}' "$url"
  curl -sS -w ' HTTP %{http_code}\n' "${h[@]}" -d '{"action":"holiday_delete","date":"2099-12-31"}' "$url"
  curl -sS -w ' HTTP %{http_code}\n' "${h[@]}" -d '{"action":"switches"}' "$url"
  unset key h u
  ```

- **성공 시:** `{"status":"ok","action":"holiday_add","result":"saved",…} HTTP 200`, 그다음 `"result":"deleted"` `HTTP 200`, 마지막 `{"status":"invalid","reason":"invalid_input","errors":{"switches":"바뀐 스위치가 없습니다."}} HTTP 400`.
- **실패 시 확인:** `"reason":"admin_only"`나 `"read_only"`: 입력한 로그인이 `admin`이 아닙니다. `404`와 `webhook "POST opsflow/admin/v1/settings" is not registered`: 저장만 하고 Publish하지 않았습니다.
- **근거:** 재구성.

#### 5F.5.4 설정 화면과 nginx 갱신

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 화면과 템플릿(고객사 연결 API와 같은 규칙의 `location = /api/admin/v1/settings` 추가)을 복사하고 `intake-web`을 재시작합니다.
- **붙여 넣을 내용:**

  ```bash
  sudo cp -r ~/msp-opsflow/web/admin/. intake-web/admin/
  sudo cp -p intake-web/templates/intake-web.conf.template intake-web/templates/intake-web.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/nginx/templates/intake-web.conf.template intake-web/templates/
  sudo docker compose restart intake-web
  curl -s -o /dev/null -w 'no sign-in: %{http_code}\n' -X POST -H 'X-OpsFlow-Request: 1' -H 'Content-Type: application/json' -d '{}' http://127.0.0.1:8080/api/admin/v1/settings
  ```

- **성공 시:** `no sign-in: 401`.
- **실패 시 확인:** `no sign-in: 404`: `intake-web/templates/`의 템플릿이 예전 것입니다.
- **근거:** 재구성. 5F.4.3에서 확인한 고객사 연결 location을 그대로 복사함.

#### 5F.5.5 설정 화면 쓰기

- **화면:** 브라우저 `http://localhost:<INTAKE_LOCAL_PORT>/admin/`(Ctrl+Shift+R), `admin` 회원으로 로그인.
- **할 일:**
  1. **알림 설정**: 스위치마다 **끄기** 또는 **켜기**가 있습니다. *업무 중 확인(14:00)*의 **끄기**를 누르면 사유를 묻습니다. `5F.5 확인`을 넣고 **끄기**. 그다음 **켜기**로 되돌립니다.
  2. **Jira 링크 주소** → **바꾸기**: 지금 주소가 보입니다. **취소**를 누릅니다.
  3. **휴무일**: 날짜를 고르고 이름을 넣어 **추가**, 그다음 **삭제**로 지웁니다.
  4. **회원**: 모든 회원이 보입니다. **회원 추가**와 **수정**은 로그인 ID, 이름, 역할, *켜짐*을 묻습니다. 내 줄을 열어 다른 역할을 고르고 **저장**하면, 관리자가 나 하나뿐일 때 *마지막 관리자입니다…*가 나옵니다. **취소**를 누릅니다.
  5. `operator` 회원(또는 `?mock=operator`)으로 열면 스위치에 버튼이 없고, 휴무일 입력 칸은 있고, **회원**은 보이지 않습니다.
- **성공 시:** 변경마다 아래쪽에 짧은 안내가 뜨고 **변경 기록**에 `setting.switches`, `holiday.add`, `holiday.delete`가 남습니다. 스위치 표시가 바뀐 값을 따라갑니다.
- **실패 시 확인:** *관리자 API에 설정 변경(/settings)이 아직 없습니다*: 5F.5.3을 Publish하지 않았습니다. *관리자만 바꿀 수 있는 설정입니다*: 로그인한 회원이 `admin`이 아닙니다.
- **근거:** 재구성. 같은 흐름을 Chromium에서 `?mock=admin`, `?mock=operator`, `?mock=viewer`로 로컬 확인함(2026-12-20, 페이지 오류 없음).

> **참고:** 여기서 추가한 회원도 로그인하려면 로그인 파일에 한 줄이 있어야 합니다([운영 매뉴얼 R6](../operations-runbook.md#한국어)). 공용 계정 하나로 쓰면 회원을 추가할 일은 드뭅니다.

### 완료 확인

파일럿에서 다음이 모두 맞으면 5F.2 단계를 마칩니다: 로그인 없이 접수 웹·관리자 페이지는 로그인 페이지로 가고 관리자 API는 `401`, 한 번 로그인으로 두 화면이 모두 열림, 로그인했지만 `opsflow_member`에 없는 계정은 관리자 API에서 `403`, 내 로그인은 `admin` 역할로 `200`, 클라이언트가 보낸 사용자 헤더는 무시됨, 관리자 키 없이 n8n은 `403`, `intake-web`은 `127.0.0.1:8080`에서만 수신. 5F.3 단계는 `viewer`를 포함한 켜진 회원 누구나 스위치, Jira 고객사 선택지 전부와 연결 상태, 최근 실행, 변경 기록을 보고, Jira가 실패해도 DB 값이 보이면 마칩니다. 5F.4 단계는 `operator`가 화면에서 고객사를 연결하고, 테스트 메시지가 맞는 담당자를 멘션하고, 다음 아침 브리핑이 그 채널로 오고, 연결 해제로 멈추고, 모든 변경이 이전·새 값과 함께 `admin_audit`에 남고, `engineer`와 `viewer`는 수정 버튼이 없고 수정 API에서 `403`을 받으면 마칩니다. 5F.5 단계는 `admin`이 스위치를 끄면 다음 예약 실행이 첫 If에서 멈추고, 화면에서 넣은 휴무일을 아침 브리핑이 건너뛰고, 화면에서 회원을 추가·변경하고, 마지막 관리자는 역할을 내릴 수 없고, 모든 변경이 `admin_audit`에 남고, `operator`는 휴무일은 바꾸지만 스위치는 못 바꾸면 마칩니다. 결과는 [구축 계획](../oci-rollout-plan.md#phase-5f-관리자-페이지)에 기록합니다.

### 참고

- **접수 웹과 같은 모양(2026-12-19, 소유자 요청):** 관리자 화면(화면 이름은 *설정*. 2026-12-19 소유자 요청: 따로 된 관리 콘솔이 아니라 `psql`로 하던 일을 하는 곳)은 접수 웹의 색, Pretendard 글꼴(접수 웹의 `/assets/fonts/`에서 읽어 따로 복사하지 않음), 어두운 상단 띠, 흰 패널을 그대로 써서 한 시스템으로 보입니다. 값은 `web/admin/assets/app.css`에 옮겨 두었으니 바꿀 때는 두 파일을 함께 고칩니다.
- **브라우저 창 대신 OpsFlow 로그인 페이지(2026-12-19, 소유자 요청):** 브라우저의 Basic 인증 창은 모양을 바꿀 수 없고 로그아웃도 없습니다. 이제 입구가 접수 웹 모양의 자체 페이지를 보여 주고, 비밀번호는 nginx가 njs(공식 이미지에 포함)로 직접 확인해서 로그인이나 파일마다 n8n을 부르지 않습니다. 비밀번호는 PBKDF2-SHA256 해시로만 저장합니다. 쿠키는 HttpOnly, SameSite=Strict, 12시간이며 그 계정의 해시로 서명해서, 비밀번호를 바꾸거나 계정을 지우면 로그인이 바로 풀립니다. 주소마다 1분에 10번까지 시도할 수 있습니다.
- **팀 공용 계정 하나(2026-12-19, 소유자 계획):** 소유자는 공용 계정 하나를 두고 네트워크로 사내 접근만 허용할 계획입니다. 이대로 됩니다. `users`에 계정 하나, `opsflow_member`에 행 하나(역할 `admin`이나 `operator`)를 만듭니다. 이때 변경 기록(`admin_audit.actor`)에는 사람이 아니라 공용 로그인이 남으므로 변경할 때 *사유*를 분명히 적게 합니다. 나중에 계정을 사람별로 더해도 다른 것은 바꿀 필요가 없습니다. SSH 포워딩이 아니라 사내망에 입구를 열 때는 먼저 HTTPS를 앞에 둡니다. 일반 HTTP로는 비밀번호와 쿠키가 암호화되지 않고 네트워크를 지나갑니다(HTTPS로 열면 쿠키에 `Secure`가 자동으로 붙음).
- **입구를 하나로 둔 이유(2026-12-19, 소유자 결정):** nginx 서버 두 개를 다른 포트에 두면 브라우저가 Basic 로그인을 포트마다 따로 기억해서 두 번 로그인해야 했습니다. 이제 두 화면이 서버 하나, 로그인 하나 뒤에 있고, 사람마다 할 수 있는 일은 `opsflow_member`의 역할로만 정합니다. 둘 다 VM 루프백 주소에만 열리고 SSH 포워딩으로 접속하므로 포트를 따로 두어 얻는 보호는 없었습니다.
- **역할:** `admin`(회원 관리 포함 전부), `operator`(고객사 채널·담당자·고객사별 켜기와 끄기, 접수), `engineer`(접수, 관리자 페이지는 읽기만), `viewer`(관리자 페이지 읽기만, 접수 안 됨). 관리자 API는 화면용으로 `can_intake`, `can_write`를 돌려주고, 접수 API는 5G.2부터 이를 확인합니다.
- **DB 계정을 따로 둔 이유:** `opsflow_admin`은 `opsflow_member`, `admin_audit`(추가만), `alert_route`, `alert_setting`만 쓰고 `alert_run`, `alert_message`, `alert_holiday`는 읽기만 합니다. 메일 기록과 AI 판단은 읽지 못합니다. 모든 테이블의 소유자는 여전히 `opsflow_app`이라 VM 셸 권한이 있는 사람은 무엇이든 바꿀 수 있고, 변경 기록은 관리자 페이지로 한 변경을 남깁니다.
- **나중의 SSO(5G.5):** 입구만 바뀝니다. `intake-web` 앞의 프록시가 `X-OpsFlow-User`에 SSO 사용자 ID를 넣고, `opsflow_member.login`을 그 ID로 바꿉니다.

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
- [PostgreSQL: data-modifying statements in WITH](https://www.postgresql.org/docs/current/queries-with.html#QUERIES-WITH-MODIFYING), [INSERT … ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT)
