# Phase 5F guide: admin page

[English](#phase-5f-guide-admin-page) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Written, checked locally (2026-12-19), not on the pilot:** stage 5F.2, the access skeleton, revised the same day for one OpsFlow sign-in (Phase 5G, step 5G.1): migration [`0007_member_access.sql`](../../db/migrations/0007_member_access.sql) with the member table `opsflow_member` shared by the intake web and the admin page; the [intake-web nginx template](../../deploy/nginx/templates/intake-web.conf.template), now one entry that serves the intake web at `/` and the admin page at `/admin/` behind one Basic authentication; the [Compose override](../../deploy/compose/compose.override.yaml) with no separate `admin-web` service; the admin API `/me` in [`workflows/opsflow-admin-api/`](../../workflows/opsflow-admin-api/), and a page in [`web/admin/`](../../web/admin/) that shows the signed-in user and role. The local checks are recorded in the [rollout plan, Phase 5F](../oci-rollout-plan.md#phase-5f-admin-page).
- **Not built:** 5F.3 to 5F.7 (read-only screens, customer channel and owner forms, switches, Slack lists). The member screen and single sign-on moved to [Phase 5G](../oci-rollout-plan.md#phase-5g-sign-in-and-members) (5G.4, 5G.5). Until 5F.4, customer routes and owners are still set with `psql` ([Phase 5B, step 5B.5](phase-5b.md), [Phase 5E, step 5E.3](phase-5e.md#5e3-set-each-customers-owners)).
- Requirements: AD-01 to AD-09 in [5. Admin page](../requirements.md#5-admin-page) and MB-01 to MB-06 in [6. Sign-in and members](../requirements.md#6-sign-in-and-members).
- **After this stage the intake web also asks for a sign-in.** Everyone who uses it needs a line in the sign-in file (5F.2.6). The intake APIs do not check `opsflow_member` yet; that is step 5G.2.
- **Step numbers:** the rollout plan splits 5F into stages 5F.1 to 5F.7. Steps in this guide carry the stage first, so 5F.2.3 is step 3 of stage 5F.2.
- **Source:** every step below is *Reconstructed*: written from the files in this repository and the vendor documentation, and checked locally, but not yet run on the pilot. Confirm each screen on the pilot and change the label to *Recorded* when it passes.

## Before you start

- Phases [5B](phase-5b.md) and [5E](phase-5e.md) are built, so `alert_route`, `alert_setting`, `alert_run`, `alert_message` and `alert_holiday` exist (migrations 0001 to 0006).
- The intake web runs ([Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-intake-web)); the repository is cloned at `~/msp-opsflow` on the VM.
- A VM shell in `<PILOT_DIR>` and the n8n editor through the SSH forward ([Phase 1, step 1.8](phase-1.md#18-save-the-connection-in-tabby)).

> **Placeholder** `<PILOT_DIR>`: the folder of the pilot Compose project ([Phase 3, step 3.1](phase-3.md#31-identify-the-original-compose-project)).

## Workflow at a glance

Browser → `intake-web` nginx (`127.0.0.1:8080`, one Basic authentication for `/` and `/admin/`, sets `X-OpsFlow-User` and the admin webhook key on `/api/admin/`) → n8n `opsflow-admin-api`:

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
- **Source:** Reconstructed; the role commands were checked on a local PostgreSQL 16.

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
- **Source:** Reconstructed; migrations 0001 to 0007 and these inserts were checked on a local PostgreSQL 16.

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
- **Source:** Reconstructed from the existing credentials in [Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials).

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
- **Source:** Reconstructed; the two Code files were checked locally with Node against seven cases (admin, engineer without a display name, viewer, unregistered, disabled, no header, malformed header).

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
- **If it fails:** `404` with `The requested webhook "GET opsflow/admin/v1/me" is not registered`: the workflow is not published, or the method is not `GET`. `500`: open **Executions** and check the failing node.
- **Source:** Reconstructed.

> **Placeholder** `<ADMIN_LOGIN>`: see [step 5F.2.2](#5f22-apply-migration-0007-and-register-the-first-admin).

### 5F.2.6 Create the sign-in file

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** create `intake-web/htpasswd` with one line per person who uses OpsFlow, intake web or admin page. The password is typed without echo and stored as a SHA-512 crypt hash. Create the file **before** the container restarts in 5F.2.7: if it is missing, Docker creates a directory with that name instead.
- **Paste:**

  ```bash
  sudo mkdir -p intake-web/admin
  read -r -p 'login: ' u; read -r -s -p 'password: ' p; echo
  printf '%s:%s\n' "$u" "$(printf '%s' "$p" | openssl passwd -6 -stdin)" | sudo tee -a intake-web/htpasswd >/dev/null
  unset p u
  sudo chmod 644 intake-web/htpasswd
  sudo cut -d: -f1 intake-web/htpasswd
  ```

- **Success:** the last line lists the login names, including `<ADMIN_LOGIN>`.
- **If it fails:** `openssl: … unknown option '-6'`: the OpenSSL is older than 1.1.1; use `-5` (SHA-256 crypt) instead.
- **Notes:** repeat the `read` and `printf` lines for each person, including engineers who only use the intake web; add each of them to `opsflow_member` too (with `psql` until the member screen of step 5G.4 exists, for example role `engineer`). A login in this file that is not in `opsflow_member` can sign in to nginx but gets *접근 권한 없음* (403) on the admin page. To remove someone, delete their line here and turn them off in `opsflow_member`. `<PILOT_DIR>` is readable only by its owner, so the `644` mode does not expose the file to other VM users; the container's nginx user needs to read it.
- **Source:** Reconstructed; a SHA-512 hash made with `openssl passwd -6` was accepted by nginx locally.

### 5F.2.7 Serve the admin page from the intake web entry

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** copy the admin page and the new template, replace the Compose override with the repository version (one `intake-web` service that now also mounts the admin page and the sign-in file), and recreate `intake-web`. From now on the intake web asks for a sign-in too.
- **Paste:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo cp -r ~/msp-opsflow/web/admin/. intake-web/admin/
  sudo cp -p intake-web/templates/intake-web.conf.template intake-web/templates/intake-web.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/nginx/templates/intake-web.conf.template intake-web/templates/
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose config --services
  sudo docker compose up -d --no-deps intake-web
  sudo docker compose ps intake-web
  sudo ss -ltnp | grep ':8080'
  ```

- **Success:** `config --services` lists `postgres`, `n8n` and `intake-web` (no `admin-web`); `intake-web` is *running*; the only listener is `127.0.0.1:8080`.
- **If it fails:**
  - `OPSFLOW_ADMIN_WEBHOOK_KEY is required`: step 5F.2.1 did not add the key. Every `docker compose` command reads the whole override, so fix this first.
  - `intake-web` restarts in a loop with `open() "/etc/nginx/opsflow/htpasswd" failed (21: Is a directory)`: the file did not exist at start. `sudo docker compose rm -sf intake-web`, `sudo rmdir intake-web/htpasswd`, then do step 5F.2.6 and start again.
  - To go back: copy the two `.bak-…` files over the template and override and run the `up -d` line again.
- **Updates later:** `git -C ~/msp-opsflow pull --ff-only`, repeat the admin page and template `cp` lines, `sudo docker compose restart intake-web`. Updating the intake web itself stays as in [Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-intake-web).
- **Source:** Reconstructed from [Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-intake-web).

### 5F.2.8 Check sign-in and headers through nginx

- **Where:** VM shell in `<PILOT_DIR>`.
- **Paste:**

  ```bash
  u=http://127.0.0.1:8080
  for x in / /admin/ /api/admin/v1/me; do printf 'no login %s ' "$x"; curl -s -o /dev/null -w '%{http_code}\n' "$u$x"; done
  read -r -s -p 'password: ' p; echo
  for x in / /admin/ /admin/assets/app.js; do printf '%s ' "$x"; curl -s -o /dev/null -w '%{http_code}\n' -u "<ADMIN_LOGIN>:$p" "$u$x"; done
  curl -s -o /dev/null -w '/admin -> %{http_code} %{redirect_url}\n' -u "<ADMIN_LOGIN>:$p" "$u/admin"
  curl -s -w ' HTTP %{http_code}\n' -u "<ADMIN_LOGIN>:$p" "$u/api/admin/v1/me"
  curl -s -w ' HTTP %{http_code}\n' -u "<ADMIN_LOGIN>:$p" -H 'X-OpsFlow-User: not-registered' "$u/api/admin/v1/me"
  curl -s -o /dev/null -w 'POST: %{http_code}\n' -u "<ADMIN_LOGIN>:$p" -X POST "$u/api/admin/v1/me"
  for x in /rest/login /webhook-test/x /admin/x; do printf '%s ' "$x"; curl -s -o /dev/null -w '%{http_code}\n' -u "<ADMIN_LOGIN>:$p" "$u$x"; done
  unset p
  ```

- **Success:** the three `no login` lines are `401`; `/`, `/admin/` and `/admin/assets/app.js` are `200`; `/admin -> 301 /admin/`; both `/me` calls return your own `"status":"ok"` body with `HTTP 200` (the header sent by curl is replaced by nginx); `POST: 403`; the three other paths `404`.
- **If it fails:** the second `/me` call shows `not-registered`: the template in `intake-web/templates/` is not the repository version; copy it again and restart. `/admin/` is `404`: the admin page was not copied to `intake-web/admin/`. `502`: nginx cannot reach `n8n` on the Compose network. `/me` returns `403` with `not_registered` for your login: the user name in `htpasswd` and `opsflow_member.login` differ (case counts).
- **Source:** Reconstructed; the same checks passed locally against the template with a stand-in for n8n (2026-12-19).

### 5F.2.9 Open the pages in the browser

- **Where:** the Windows browser, through the existing intake web forward ([Phase 5A, step 5A.9](phase-5a.md#5a9-serve-the-intake-web)). No new forward is needed.
- **Do:** open `http://localhost:<INTAKE_LOCAL_PORT>/admin/?mock=engineer` to see the screen with a synthetic answer and no API call, then `http://localhost:<INTAKE_LOCAL_PORT>/admin/` without `?mock=`. The browser asks once for the login and password of step 5F.2.6. Click **접수 웹** at the top right: the intake web opens without asking again.
- **Success:** the top right shows `<ADMIN_DISPLAY_NAME> (<ADMIN_LOGIN>) · 관리자`, the card says *… 님은 관리자 역할입니다.*, and a second card lists the screens still to come. A login in `htpasswd` but not in `opsflow_member` sees *접근 권한 없음*.
- **If it fails:** *확인하지 못함 (HTTP 404)*: the workflow is not published. The browser keeps asking for the password: wrong password or the login is not in `htpasswd`. Basic authentication has no sign-out; close the browser to sign in as someone else.
- **Source:** Reconstructed; the screens were checked locally through nginx with `?mock=engineer` and `?mock=viewer`, and the **접수 웹** link opened the intake web without a second sign-in.

> **Placeholder** `<INTAKE_LOCAL_PORT>`: the local port of the Tabby forward to `127.0.0.1:8080` that you already use for the intake web. Check it in Tabby → *Private VM* profile → **Ports**.

## Exit check

Stage 5F.2 is complete when, on the pilot: the intake web, the admin page and the admin API answer `401` without sign-in; one sign-in opens both pages; a signed-in login that is not in `opsflow_member` gets `403` from the admin API; your login gets `200` with the `admin` role; a user header sent by the client is ignored; n8n answers `403` without the admin key; and `intake-web` listens only on `127.0.0.1:8080`. Record the results in the [rollout plan](../oci-rollout-plan.md#phase-5f-admin-page).

## Notes

- **Why one entry (2026-12-19, owner decision):** with two nginx servers on two ports the browser keeps a separate Basic sign-in for each, so people signed in twice. Both pages now sit behind one server and one sign-in; what each person may do comes only from their role in `opsflow_member`. Both stay on the VM's loopback address and are reached through SSH forwarding, so a second port added no protection.
- **Roles:** `admin` (everything, including members), `operator` (customer channels, owners, per-customer switches, intake), `engineer` (intake; admin page read only), `viewer` (admin page read only; no intake). The admin API returns `can_intake` and `can_write` for the screens; the intake APIs start checking them in step 5G.2.
- **Why a separate database role:** `opsflow_admin` can write only `opsflow_member`, `admin_audit` (insert only), `alert_route` and `alert_setting`, and read `alert_run`, `alert_message` and `alert_holiday`. It cannot read mail records or AI judgements. `opsflow_app` still owns every table, so a person with the VM shell can change anything; the change record covers changes made through the admin page.
- **Single sign-on later (5G.5):** only the entry changes. A proxy in front of `intake-web` sets `X-OpsFlow-User` to the SSO user ID, and `opsflow_member.login` is updated to that ID.

---

## 한국어

### 상태와 범위

- **작성, 로컬 확인(2026-12-19), 파일럿 반영 전:** 5F.2 단계인 접근제어 뼈대. 같은 날 OpsFlow 로그인 하나로 고침(Phase 5G의 5G.1): 접수 웹과 관리자 페이지가 함께 쓰는 회원 테이블 `opsflow_member`를 만드는 마이그레이션 [`0007_member_access.sql`](../../db/migrations/0007_member_access.sql), 접수 웹(`/`)과 관리자 페이지(`/admin/`)를 Basic 인증 하나 뒤에 여는 입구 하나가 된 [intake-web nginx 템플릿](../../deploy/nginx/templates/intake-web.conf.template), 별도 `admin-web` 서비스가 없는 [Compose override](../../deploy/compose/compose.override.yaml), [`workflows/opsflow-admin-api/`](../../workflows/opsflow-admin-api/)의 관리자 API `/me`, 로그인한 사용자와 역할을 보여 주는 [`web/admin/`](../../web/admin/) 화면. 로컬 확인 결과는 [구축 계획 Phase 5F](../oci-rollout-plan.md#phase-5f-관리자-페이지)에 있습니다.
- **미구축:** 5F.3~5F.7(읽기 전용 화면, 고객사 채널·담당자 입력, 스위치, Slack 목록). 회원 관리 화면과 SSO는 [Phase 5G](../oci-rollout-plan.md#phase-5g-로그인과-회원)(5G.4, 5G.5)로 옮김. 5F.4 전까지 고객사 경로와 담당자는 계속 `psql`로 넣습니다([Phase 5B의 5B.5](phase-5b.md#한국어), [Phase 5E의 5E.3](phase-5e.md#한국어)).
- 요구사항: [5. 관리자 페이지](../requirements.md#5-관리자-페이지)의 AD-01~09와 [6. 로그인과 회원](../requirements.md#6-로그인과-회원)의 MB-01~06.
- **이 단계부터 접수 웹도 로그인을 묻습니다.** 접수 웹을 쓰는 사람은 모두 로그인 파일(5F.2.6)에 한 줄씩 있어야 합니다. 접수 API가 `opsflow_member`를 확인하는 것은 5G.2입니다.
- **단계 번호:** 구축 계획은 5F를 5F.1~5F.7 단계로 나눕니다. 이 가이드의 단계 번호는 그 단계를 앞에 붙여, 5F.2.3은 5F.2 단계의 3번째 작업입니다.
- **근거:** 아래 모든 단계는 *재구성*입니다. 이 저장소의 파일과 공식 문서로 쓰고 로컬에서 확인했지만 파일럿에서는 아직 실행하지 않았습니다. 파일럿에서 화면을 확인하고 통과하면 *기록됨*으로 바꿉니다.

### 시작 전에

- [5B](phase-5b.md#한국어)와 [5E](phase-5e.md#한국어)가 구축되어 `alert_route`, `alert_setting`, `alert_run`, `alert_message`, `alert_holiday`가 있습니다(마이그레이션 0001~0006).
- 접수 웹이 실행 중이고([Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)), VM의 `~/msp-opsflow`에 저장소가 있습니다.
- `<PILOT_DIR>`의 VM 셸과 SSH 포워딩으로 연 n8n 편집기([Phase 1의 1.8](phase-1.md#18-tabby에-접속-저장하기)).

> **자리표시자** `<PILOT_DIR>`: 파일럿 Compose 프로젝트 폴더([Phase 3의 3.1](phase-3.md#31-원본-compose-프로젝트-확인)).

### 워크플로 한눈에 보기

브라우저 → `intake-web` nginx(`127.0.0.1:8080`, `/`와 `/admin/`에 Basic 인증 하나, `/api/admin/`에 `X-OpsFlow-User`와 관리자 Webhook 키를 붙임) → n8n `opsflow-admin-api`:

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
- **근거:** 재구성. 계정 명령은 로컬 PostgreSQL 16에서 확인.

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
- **근거:** 재구성. 마이그레이션 0001~0007과 이 입력은 로컬 PostgreSQL 16에서 확인.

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
- **근거:** 재구성. [Phase 3의 3.8](phase-3.md#38-n8n-자격-증명-만들기) 기존 자격 증명을 바탕으로 씀.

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
- **근거:** 재구성. 두 Code 파일은 로컬 Node로 일곱 경우(관리자, 표시 이름 없는 엔지니어, 조회, 미등록, 꺼진 회원, 헤더 없음, 형식이 틀린 헤더)를 확인.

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
- **실패 시 확인:** `The requested webhook "GET opsflow/admin/v1/me" is not registered`와 `404`: Publish하지 않았거나 메서드가 `GET`이 아닙니다. `500`: **Executions**에서 실패한 노드를 봅니다.
- **근거:** 재구성.

> **자리표시자** `<ADMIN_LOGIN>`: [5F.2.2](#5f22-마이그레이션-0007-적용과-첫-관리자-등록) 참고.

#### 5F.2.6 로그인 파일 만들기

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** OpsFlow(접수 웹이나 관리자 페이지)를 쓰는 사람마다 한 줄씩 `intake-web/htpasswd`를 만듭니다. 비밀번호는 화면에 보이지 않게 입력하고 SHA-512 crypt 해시로 저장합니다. 5F.2.7에서 컨테이너를 다시 띄우기 **전에** 만듭니다. 파일이 없으면 Docker가 같은 이름의 폴더를 만들어 버립니다.
- **붙여 넣을 내용:**

  ```bash
  sudo mkdir -p intake-web/admin
  read -r -p 'login: ' u; read -r -s -p 'password: ' p; echo
  printf '%s:%s\n' "$u" "$(printf '%s' "$p" | openssl passwd -6 -stdin)" | sudo tee -a intake-web/htpasswd >/dev/null
  unset p u
  sudo chmod 644 intake-web/htpasswd
  sudo cut -d: -f1 intake-web/htpasswd
  ```

- **성공 시:** 마지막 줄에 `<ADMIN_LOGIN>`을 포함한 로그인 이름들이 보입니다.
- **실패 시 확인:** `openssl: … unknown option '-6'`: OpenSSL이 1.1.1보다 오래되었습니다. `-5`(SHA-256 crypt)를 씁니다.
- **참고:** 접수 웹만 쓰는 엔지니어를 포함해 사람마다 `read`와 `printf` 줄을 반복하고, `opsflow_member`에도 넣습니다(5G.4 회원 관리 화면 전까지는 `psql`로, 예: 역할 `engineer`). 이 파일에는 있지만 `opsflow_member`에 없는 로그인은 nginx 로그인은 되지만 관리자 페이지에서 *접근 권한 없음*(403)을 봅니다. 사람을 뺄 때는 여기서 그 줄을 지우고 `opsflow_member`에서도 끕니다. `<PILOT_DIR>`은 소유자만 읽을 수 있어서 `644`로 두어도 다른 VM 사용자에게 보이지 않습니다. 컨테이너의 nginx 사용자가 읽어야 해서 이 권한이 필요합니다.
- **근거:** 재구성. `openssl passwd -6`로 만든 SHA-512 해시를 로컬 nginx가 받아들이는 것을 확인.

#### 5F.2.7 접수 웹 입구에서 관리자 페이지 띄우기

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **할 일:** 관리자 화면 파일과 새 템플릿을 복사하고, Compose override를 저장소 버전(관리자 화면과 로그인 파일도 함께 붙이는 `intake-web` 서비스 하나)으로 바꾼 뒤 `intake-web`을 다시 만듭니다. 이제부터 접수 웹도 로그인을 묻습니다.
- **붙여 넣을 내용:**

  ```bash
  git -C ~/msp-opsflow pull --ff-only
  sudo cp -r ~/msp-opsflow/web/admin/. intake-web/admin/
  sudo cp -p intake-web/templates/intake-web.conf.template intake-web/templates/intake-web.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/nginx/templates/intake-web.conf.template intake-web/templates/
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/msp-opsflow/deploy/compose/compose.override.yaml compose.override.yaml
  sudo docker compose config --services
  sudo docker compose up -d --no-deps intake-web
  sudo docker compose ps intake-web
  sudo ss -ltnp | grep ':8080'
  ```

- **성공 시:** `config --services`에 `postgres`, `n8n`, `intake-web`이 나오고(`admin-web` 없음), `intake-web`이 *running*이며, 수신 주소는 `127.0.0.1:8080` 하나뿐입니다.
- **실패 시 확인:**
  - `OPSFLOW_ADMIN_WEBHOOK_KEY is required`: 5F.2.1에서 키를 넣지 않았습니다. 모든 `docker compose` 명령이 override 전체를 읽으므로 이것부터 고칩니다.
  - `intake-web`이 `open() "/etc/nginx/opsflow/htpasswd" failed (21: Is a directory)`로 계속 재시작: 시작할 때 파일이 없었습니다. `sudo docker compose rm -sf intake-web`, `sudo rmdir intake-web/htpasswd`, 5F.2.6을 한 뒤 다시 띄웁니다.
  - 되돌리기: `.bak-…` 파일 두 개를 템플릿과 override 자리에 복사하고 `up -d` 줄을 다시 실행합니다.
- **나중에 갱신할 때:** `git -C ~/msp-opsflow pull --ff-only`, 관리자 화면과 템플릿 `cp` 줄 반복, `sudo docker compose restart intake-web`. 접수 웹 자체 갱신은 [Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)와 같습니다.
- **근거:** 재구성. [Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기)를 바탕으로 씀.

#### 5F.2.8 nginx로 로그인과 헤더 확인

- **화면:** `<PILOT_DIR>`의 VM 셸.
- **붙여 넣을 내용:**

  ```bash
  u=http://127.0.0.1:8080
  for x in / /admin/ /api/admin/v1/me; do printf 'no login %s ' "$x"; curl -s -o /dev/null -w '%{http_code}\n' "$u$x"; done
  read -r -s -p 'password: ' p; echo
  for x in / /admin/ /admin/assets/app.js; do printf '%s ' "$x"; curl -s -o /dev/null -w '%{http_code}\n' -u "<ADMIN_LOGIN>:$p" "$u$x"; done
  curl -s -o /dev/null -w '/admin -> %{http_code} %{redirect_url}\n' -u "<ADMIN_LOGIN>:$p" "$u/admin"
  curl -s -w ' HTTP %{http_code}\n' -u "<ADMIN_LOGIN>:$p" "$u/api/admin/v1/me"
  curl -s -w ' HTTP %{http_code}\n' -u "<ADMIN_LOGIN>:$p" -H 'X-OpsFlow-User: not-registered' "$u/api/admin/v1/me"
  curl -s -o /dev/null -w 'POST: %{http_code}\n' -u "<ADMIN_LOGIN>:$p" -X POST "$u/api/admin/v1/me"
  for x in /rest/login /webhook-test/x /admin/x; do printf '%s ' "$x"; curl -s -o /dev/null -w '%{http_code}\n' -u "<ADMIN_LOGIN>:$p" "$u$x"; done
  unset p
  ```

- **성공 시:** `no login` 세 줄은 `401`, `/`, `/admin/`, `/admin/assets/app.js`는 `200`, `/admin -> 301 /admin/`, 두 `/me` 호출 모두 내 `"status":"ok"` 응답과 `HTTP 200`(curl이 보낸 헤더는 nginx가 바꿈), `POST: 403`, 나머지 세 경로는 `404`.
- **실패 시 확인:** 두 번째 `/me`가 `not-registered`를 보이면 `intake-web/templates/`의 템플릿이 저장소 버전이 아닙니다. 다시 복사하고 재시작합니다. `/admin/`이 `404`: 관리자 화면을 `intake-web/admin/`에 복사하지 않았습니다. `502`: nginx가 Compose 네트워크에서 `n8n`에 닿지 못합니다. 내 로그인이 `403`과 `not_registered`: `htpasswd`의 사용자 이름과 `opsflow_member.login`이 다릅니다(대소문자 구분).
- **근거:** 재구성. 같은 확인을 로컬에서 템플릿과 n8n 대용 서버로 통과(2026-12-19).

#### 5F.2.9 브라우저에서 열기

- **화면:** 접수 웹에 쓰던 기존 포워딩([Phase 5A의 5A.9](phase-5a.md#5a9-접수-웹-띄우기))으로 연 Windows 브라우저. 새 포워딩은 필요 없습니다.
- **할 일:** `http://localhost:<INTAKE_LOCAL_PORT>/admin/?mock=engineer`로 API 호출 없이 가상 응답 화면을 보고, 그다음 `?mock=` 없이 `http://localhost:<INTAKE_LOCAL_PORT>/admin/`을 엽니다. 브라우저가 5F.2.6의 로그인과 비밀번호를 한 번 묻습니다. 오른쪽 위 **접수 웹**을 누르면 다시 묻지 않고 접수 웹이 열립니다.
- **성공 시:** 오른쪽 위에 `<ADMIN_DISPLAY_NAME> (<ADMIN_LOGIN>) · 관리자`, 카드에 *… 님은 관리자 역할입니다.*, 두 번째 카드에 준비 중인 화면 목록이 보입니다. `htpasswd`에는 있지만 `opsflow_member`에 없는 로그인은 *접근 권한 없음*을 봅니다.
- **실패 시 확인:** *확인하지 못함 (HTTP 404)*: 워크플로를 Publish하지 않았습니다. 비밀번호를 계속 물으면 비밀번호가 틀렸거나 `htpasswd`에 그 로그인이 없습니다. Basic 인증에는 로그아웃이 없어서 다른 사람으로 들어가려면 브라우저를 닫습니다.
- **근거:** 재구성. 로컬 nginx를 거쳐 `?mock=engineer`, `?mock=viewer` 화면을 확인했고, **접수 웹** 링크가 다시 로그인하지 않고 접수 웹을 여는 것을 확인.

> **자리표시자** `<INTAKE_LOCAL_PORT>`: 접수 웹에 이미 쓰는 Tabby 포워딩(→ `127.0.0.1:8080`)의 내 PC 쪽 포트. Tabby → *Private VM* 프로필 → **Ports**에서 확인합니다.

### 완료 확인

파일럿에서 다음이 모두 맞으면 5F.2 단계를 마칩니다: 로그인 없이 접수 웹·관리자 페이지·관리자 API가 `401`, 한 번 로그인으로 두 화면이 모두 열림, 로그인했지만 `opsflow_member`에 없는 계정은 관리자 API에서 `403`, 내 로그인은 `admin` 역할로 `200`, 클라이언트가 보낸 사용자 헤더는 무시됨, 관리자 키 없이 n8n은 `403`, `intake-web`은 `127.0.0.1:8080`에서만 수신. 결과는 [구축 계획](../oci-rollout-plan.md#phase-5f-관리자-페이지)에 기록합니다.

### 참고

- **입구를 하나로 둔 이유(2026-12-19, 소유자 결정):** nginx 서버 두 개를 다른 포트에 두면 브라우저가 Basic 로그인을 포트마다 따로 기억해서 두 번 로그인해야 했습니다. 이제 두 화면이 서버 하나, 로그인 하나 뒤에 있고, 사람마다 할 수 있는 일은 `opsflow_member`의 역할로만 정합니다. 둘 다 VM 루프백 주소에만 열리고 SSH 포워딩으로 접속하므로 포트를 따로 두어 얻는 보호는 없었습니다.
- **역할:** `admin`(회원 관리 포함 전부), `operator`(고객사 채널·담당자·고객사별 켜기와 끄기, 접수), `engineer`(접수, 관리자 페이지는 읽기만), `viewer`(관리자 페이지 읽기만, 접수 안 됨). 관리자 API는 화면용으로 `can_intake`, `can_write`를 돌려주고, 접수 API는 5G.2부터 이를 확인합니다.
- **DB 계정을 따로 둔 이유:** `opsflow_admin`은 `opsflow_member`, `admin_audit`(추가만), `alert_route`, `alert_setting`만 쓰고 `alert_run`, `alert_message`, `alert_holiday`는 읽기만 합니다. 메일 기록과 AI 판단은 읽지 못합니다. 모든 테이블의 소유자는 여전히 `opsflow_app`이라 VM 셸 권한이 있는 사람은 무엇이든 바꿀 수 있고, 변경 기록은 관리자 페이지로 한 변경을 남깁니다.
- **나중의 SSO(5G.5):** 입구만 바뀝니다. `intake-web` 앞의 프록시가 `X-OpsFlow-User`에 SSO 사용자 ID를 넣고, `opsflow_member.login`을 그 ID로 바꿉니다.

---

**References / 참고 문서**

- [nginx: ngx_http_auth_basic_module](https://nginx.org/en/docs/http/ngx_http_auth_basic_module.html)
- [nginx: ngx_http_proxy_module (`proxy_set_header`)](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header)
- [nginx Docker image: using environment variables in templates](https://hub.docker.com/_/nginx)
- [OpenSSL: `openssl passwd`](https://docs.openssl.org/master/man1/openssl-passwd/)
- [PostgreSQL: GRANT](https://www.postgresql.org/docs/current/sql-grant.html), [CREATE ROLE](https://www.postgresql.org/docs/current/sql-createrole.html)
- [n8n: Webhook node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/), [Respond to Webhook node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.respondtowebhook/), [Postgres node: query parameters](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.postgres/)
