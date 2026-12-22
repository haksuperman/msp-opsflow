# OpsFlow admin manual (operations runbook)

[English](#opsflow-operations-runbook) · [한국어](#한국어) · [All phases](phases/README.md)

For whoever runs OpsFlow: customers, owners, people, credentials, routine checks and first response. Team members who only use OpsFlow read the [user manual](user-manual.md). The [phase guides](phases/README.md) explain how each part was built; this page is what to do after that, step by step.

## Before you use this page

- **Status (2026-12-22):** OpsFlow runs on the operations VM behind the OCI API Gateway ([Phase 7](phases/phase-7.md)); a PoC with the team started on 2026-12-21. Written from the phase guides. The settings page (customers, owners, holidays, members) is in use there since 2026-12-20, and several customers are connected. The `psql` way under each task is kept for when the settings page is down.
- **Customer data.** Real customer data is used only within the approval of requirement PR-04 (region, retention, access, deletion); that approval is not recorded yet (*Known gaps*). Tests use synthetic data. Never paste tokens, keys, real channel or member IDs into GitHub, Jira comments or chat.
- **Who can do what** (roles in `opsflow_member`):

  | Role | Intake web | Settings page |
  | --- | --- | --- |
  | `admin` | Yes | Read and change everything (members from 5G.4) |
  | `operator` | Yes | Read; connect customers, owners, per-customer switch, test message |
  | `engineer` | Yes | Read only |
  | `viewer` | No | Read only |

- Every change on the settings page is in **변경 기록** with who, when, previous and new values. A change made with `psql` is not recorded there; add a reason to the team log yourself.

### Open OpsFlow

- **Where:** the browser on the company network.
- **Do:** open `https://<OPSFLOW_HOST>/` (intake web) or `https://<OPSFLOW_HOST>/admin/` (settings) and sign in. On the pilot VM, before [Phase 7](phases/phase-7.md), open a bastion session with the port forwards ([Phase 1, step 1.7](phases/phase-1.md#17-open-a-session-and-connect)) and use `http://localhost:<INTAKE_LOCAL_PORT>/` instead.
- **Success:** the page shows your account name at the top right.
- **If it fails:** no answer at all: you are outside the company ranges allowed on the API Gateway, or the gateway is down (OCI Console → API Gateway → the deployment's logs). On the pilot, *Connection refused*: the SSH session or the forward is not open. The OpsFlow sign-in page says *로그인 ID 또는 비밀번호가 맞지 않습니다*: wrong password, or your login is not in the sign-in file (*Add a person*). *로그인 시도가 너무 많습니다*: wait a minute. *접근 권한 없음*: you are not in `opsflow_member` or are turned off (*Add a person*).

> **Placeholders**
> - `<OPSFLOW_HOST>`: the host name of the API Gateway ([Phase 7, step 7.10](phases/phase-7.md#710-create-the-api-gateway)).
> - `<INTAKE_LOCAL_PORT>`: pilot only; the local port of the `-L …:127.0.0.1:8080` forward, usually `8080`.

For the `psql` way in the tasks below, open the database shell on the VM through the bastion (the database is never reachable through the gateway):

```bash
cd <PILOT_DIR>
sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow
```

> **Placeholder** `<PILOT_DIR>`: the folder of the Compose project: on the pilot [Phase 3, step 3.1](phases/phase-3.md#31-identify-the-original-compose-project), on the operations VM `<OPS_DIR>` of [Phase 7, step 7.4](phases/phase-7.md#74-create-the-compose-project-and-the-databases).

## Workflows (n8n)

OpsFlow runs eight n8n workflows. Publish all eight. The old workflow `opsflow-admin-api` was replaced by the `backend` container and deleted on 2026-12-20; delete it too if an older VM still has it. The settings page is not an n8n workflow: it is served by the `backend` container ([Phase 5F, step 5F.3](phases/phase-5f.md)).

| Workflow | What it does | Runs when |
| --- | --- | --- |
| `opsflow-intake-draft-api` | Reads the pasted text and drafts the title, summary, customer and origin with AI; returns the team members for the assignee list | **AI 초안** on the intake web (`/api/intake/v1/draft`) |
| `opsflow-intake-submit-api` | Creates the Jira issue in the operations space (title `[<customer>] …`, assignee and participant); stops a second issue for the same mail (unless the reviewer marks it a separate request) or the same JSM request | **등록** on the intake web (`/api/intake/v1/submit`) |
| `opsflow-intake-attach-api` | Uploads files to the issue it just created: mail files, JSM request attachments and files added for 메신저 or 유선; refuses issues OpsFlow did not create | After **등록**, when files are attached (`/api/intake/v1/attach`) |
| `opsflow-intake-mail-check-api` | Says whether an uploaded mail file is already registered; reads only | When a mail file is dropped on the intake web (`/api/intake/v1/mail-check`) |
| `opsflow-followup-alert` | Morning briefing: AI judges every open issue again each day and posts to each customer's Slack channel, mentioning the main and backup owner (no assignee, no update for 3 business days, and so on) | 09:00 KST on business days |
| `opsflow-followup-checkpoint` | Daytime check: replies under the morning briefing for its issues that still have not moved, and reminds of a set date three business days before and on the last business day before it | 14:00 KST on business days |
| `opsflow-similar-card` | Keeps a short AI card for every issue, used to find similar ones; writes nothing to Jira | Every 30 minutes |
| `opsflow-similar-suggest` | Looks for similar issues and past fixes for each new issue; leaves one Jira comment when `similar_comment_enabled` is on ([Phase 5I](phases/phase-5i.md)) | Every 10 minutes |

- **Where:** n8n → **Overview**. An archived workflow shows only after **filter → Show archived workflows**; open it to **Unarchive** or **Delete**. An archived workflow never runs.
- **Publish:** version name `vX.Y.Z - <change summary>` ([workflow rules](../workflows/README.md#publish-versions)). The first publish on a new VM is `v1.0.0`.
- **If one stops:** the intake web shows an error for the four intake APIs; for the two follow-up workflows see *No morning briefing* below.

## Apply a change from GitHub

Every merged change reaches the VM the same way. The block copies everything the browser loads (intake page, settings page, sign-in page, both guides) and rebuilds `backend`, so it is safe to run even when only one part changed.

- **Where:** VM shell in `<OPS_DIR>`, then n8n.
- **Do:**
  1. Open the merged PR and its phase guide step. Note whether it needs a database migration, a `.env` value or changed n8n nodes.
  2. Paste the block below.
  3. If the guide names a migration or a `.env` value, do that step as written there.
  4. If n8n nodes changed, change them as the guide says and **Publish** (version name `vX.Y.Z - <change summary>`: raise Y for a feature, Z for a fix).
  5. Reload the browser with Ctrl+Shift+R.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  ts=$(date +%Y%m%d-%H%M)
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$ts
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo cp ~/opsflow-repo/docs/user-manual.md frontend/html/help/user-manual.md
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 5; sudo docker compose ps
  curl -s -o /dev/null -w 'me without sign-in %{http_code}\n' "http://$(sudo grep -oP '^OPSFLOW_WEB_BIND=\K.*' .env || echo 127.0.0.1):8080/api/backend/v1/me"
  unset ts
  ```

- **Success:** every container is `Up` (`backend` turns `healthy` after a few seconds) and the last line is `me without sign-in 401`. The page and **도움말** show the change after Ctrl+Shift+R.
- **If it fails:** `frontend` keeps restarting: `sudo docker compose logs --tail 20 frontend`; a template line it cannot read usually means `compose.override.yaml` also changed in the PR (copy it as in [Phase 5F](phases/phase-5f.md)) or put back `frontend.conf.template.bak-<time>`. `backend` unhealthy: `sudo docker compose logs --tail 30 backend`. The guides under **도움말** still show old text: the two `docs` copies were skipped.

## The Jira space

OpsFlow writes these fields when it creates an issue (type `작업`). They must stay on the type's create screen; renaming a field is fine, but a new field ID means changing `Code - Jira 등록 데이터 구성` ([Phase 5A, step 5A.5](phases/phase-5a.md#5a5-build-the-jira-payload)).

| Field | What OpsFlow puts in |
| --- | --- |
| 요약 | `[<customer>] <reviewed title>` |
| 설명 | Reviewed summary lines, then the source text; a JSM request adds its link on top |
| 고객사, 발생 경로, 소통 채널 | The chosen option. Option names must match the intake page: 소통 채널 has 메일, OCI-HelpCenter(JSM), 메신저, 유선 |
| 고객 담당자, 시작일 | Reviewed values |
| 담당자 | 담당자 (정), or empty for 미배정 |
| 참여자 | 참여자 (부), optional ([Phase 5A, step 5A.5b](phases/phase-5a.md#5a5b-add-the-participant-2026-12-21)) |
| 메일 제목 | The mail's subject, mail intake only |
| Attachments | Mail files, JSM request attachments, files added for 메신저 or 유선 |

Optional Jira automations (set in Jira, not by OpsFlow; whether they are on is not recorded here):

- **참여자 gets notifications:** Jira notifies only the assignee, reporter and watchers. Rule: trigger *필드 값 변경됨* `참여자` → *관찰자 관리*, add users from `참여자`.
- **Issues on the calendar:** the calendar uses only the system *시작 날짜* and *기한*. Rule: trigger *이슈 생성됨* → edit *시작 날짜* (or *기한*) to `{{issue.created.convertToTimeZone("Asia/Seoul").jiraDate}}`.

## Customers

### Add a new customer

A customer exists in OpsFlow once it is an option of the Jira field `고객사`. The intake web offers it at once; alerts reach Slack only after it has a channel.

- **Where:** Jira, Slack, then the settings page.
- **Do:**
  1. **Jira:** **⚙ Settings** → **Work items** → **Fields** → `고객사` → **⋯** → **Contexts and default value** → **Edit options** → add the customer name exactly as the team writes it → **Add**. (Needs Jira admin rights.)
  2. **Slack:** create the customer's internal alert channel (no customer members; private is fine). In the channel run `/invite @OpsFlow`.
  3. Copy the channel ID: the channel name → **About** → **Channel ID** (starts with `C`). Copy the main and backup owners' member IDs (*Set or change the main and backup owner*).
  4. **Settings page:** **고객사 연결** → the new customer shows *채널 없음* → **연결하기**. Fill in **Slack 채널 ID**, **정 담당 멤버 ID**, **부 담당 멤버 ID**, **변경 사유** `신규 고객사 연결`.
  5. **테스트 메시지** → check in Slack that the right people are mentioned → **저장**.
- **`psql` way (when the settings page is down):** get the option ID from the overview or from `editmeta` ([Phase 5B, step 5B.5](phases/phase-5b.md)), then:

  ```sql
  \prompt 'Customer option ID: ' oid
  \prompt 'Customer name: ' cname
  \prompt 'Channel ID: ' cid
  \prompt 'Main owner member ID: ' own
  \prompt 'Backup owner member ID: ' bak
  INSERT INTO alert_route (customer_option_id, customer_name, channel_id, owner_slack_user, backup_slack_user)
    VALUES (:'oid', :'cname', :'cid', NULLIF(:'own', ''), NULLIF(:'bak', ''));
  ```

- **Success:** the customer is *연결됨*; **변경 기록** shows `route.create`; the next business-day 09:00 briefing posts in the new channel (or says nothing if the customer has no open issue); the intake web lists the customer in its dropdown.
- **If it fails:** the customer does not appear on the settings page: the Jira option is in another field context or is disabled; reload after a minute. *not_in_channel* on the test: step 2 was skipped. `violates check constraint` in `psql`: a channel name instead of an ID.

### Retire a customer

- **Where:** settings page, then Jira.
- **Do:**
  1. To pause for a while (for example a contract on hold), open the customer → **수정** → clear **이 고객사 알림 받기** → **저장**. The channel and owners stay.
  2. To end it, open the customer → **연결 해제** → type the reason (for example `계약 종료 2027-01-31`) → **해제**.
  3. In Jira, **Edit options** of `고객사` → **Disable** the option. Do not delete it: old issues keep their value.
  4. In Slack, archive the channel when the team no longer needs it.
- **`psql` way:** `UPDATE alert_route SET enabled = false, updated_at = now() WHERE customer_option_id = '<CUSTOMER_OPTION_ID>';` to pause, or `DELETE FROM alert_route WHERE customer_option_id = '<CUSTOMER_OPTION_ID>';` to end.
- **Success:** the customer shows *꺼짐* (paused) or disappears from the list after the Jira option is disabled; **변경 기록** shows `route.update` or `route.delete` with the reason.
- **If it fails:** the customer shows *Jira에 없음*: the option was disabled before the route was removed; open it and **연결 해제**.

> **Placeholder** `<CUSTOMER_OPTION_ID>`: the customer's Jira option ID, shown in the settings page panel (*Jira 고객사 선택지 ID …*).

### Set or change the main and backup owner

The owners are tagged in the 14:00 check reply. OpsFlow stores Slack member IDs; it does not link Jira users to Slack users. Since 2026-12-20 the settings page shows the Slack name next to each ID, for example `박가상(U…)` and `#a고객사-알림(C…)`, once the bot has the read scopes (*Add the Slack scopes for names*). Without them only the IDs show, and the test message is the way to check names.

- **Where:** Slack, then the settings page.
- **Do:**
  1. In Slack, click the person → **View full profile** → **⋮** → **Copy member ID** (starts with `U`, sometimes `W`).
  2. Settings page → the customer → **수정** → paste into **정 담당 멤버 ID** or **부 담당 멤버 ID**; **변경 사유** for example `담당자 교체: 휴직`.
  3. Under each field the Slack name appears after you stop typing. Check that it is the right person.
  4. **테스트 메시지** → check the mentions in Slack → **저장**.
- **`psql` way:** [Phase 5E, step 5E.3](phases/phase-5e.md#5e3-set-each-customers-owners).
- **Success:** the table shows the new names with their IDs; **변경 기록** shows `route.update` with the previous and new owner.
- **Changing the channel** of a connected customer needs a **변경 사유** (requirement AD-05); owners and the switch do not.
- **If it fails:** *정 담당과 다른 사람이어야 합니다*: main and backup are the same ID. A display name or e-mail was pasted: the field turns red; copy the member ID instead. The mention in Slack shows *@unknown* or a stranger: the ID is from another workspace or another person.
- **Note:** a Jira assignee is chosen separately in the intake web, from the Jira group `<JIRA_TEAM_GROUP>` (*Add a person*).

### Pause alerts for one customer

The morning briefing, the AI analysis and the 14:00 check apply to every customer by default and stay on (owner decision 2026-12-20). The settings page has no button to turn them off. Turn alerts off **only for one customer, and only in a special case** such as a paused contract or the customer's request.

- **Where:** settings page → **고객사 연결** → the customer's **수정**.
- **Do:** clear **이 고객사 알림 받기**, type a reason such as `계약 일시 중지` (optional, but it goes into **변경 기록**), **저장**. To resume, tick it again and save. `admin` and `operator`.
- **Success:** the customer shows *꺼짐*; the channel and owners stay; the next 09:00 briefing and 14:00 check skip it. **변경 기록** has `route.update` with the reason.
- **If a global switch shows 꺼짐** (only if someone turned it off with `psql` earlier): an `admin` presses **켜기** next to it.

### Add a holiday

Weekends are skipped. Public holidays are skipped only when they are registered. Christmas (2026-12-25) and New Year's Day (2027-01-01) are registered (2026-12-22); add other days here.

- **Settings page (after 5F.5):** **휴무일** → type the date (for example `2027-02-08` or `2.8`) or pick it with the calendar button (days already registered have a red dot), type the name, **추가**. **삭제** removes one. `admin` and `operator`.
- **`psql` way (before 5F.5):**

  ```sql
  INSERT INTO alert_holiday (holiday, name) VALUES ('<YYYY-MM-DD>', '<HOLIDAY_NAME>');
  SELECT holiday, name FROM alert_holiday WHERE holiday >= current_date ORDER BY holiday;
  ```

- **Success:** `INSERT 0 1`; the list shows the day. No briefing or check runs that day.
- **If it fails:** `duplicate key`: the day is already there.

> **Placeholders** `<YYYY-MM-DD>`: the date, for example `2027-02-17`. `<HOLIDAY_NAME>`: a label such as `설날`.

### Allow another JSM project on the intake page

Only JSM projects listed in `OPSFLOW_JSM_PROJECT_KEYS` can be loaded with **OCI-HelpCenter (JSM)** on the intake page ([Phase 5H](phases/phase-5h.md)).

- **Where:** Jira admin, then the VM shell in `<PILOT_DIR>`.
- **Do:** ask the Jira admin to give the account of the `OPSFLOW_JIRA_API_TOKEN` token **Browse projects** in the new JSM project (5H.1). Then run `sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)`, `sudo grep '^OPSFLOW_JSM_PROJECT_KEYS=' .env`, `read -r -p 'all JSM project keys (comma separated): ' k; sudo sed -i '/^OPSFLOW_JSM_PROJECT_KEYS=/d' .env; printf 'OPSFLOW_JSM_PROJECT_KEYS=%s\n' "$k" | sudo tee -a .env >/dev/null; unset k`, and `sudo docker compose up -d backend`. Type the old keys and the new one together.
- **Success:** requests of the new project appear in the list on the intake page.
- **If it fails:** *OpsFlow에서 불러오도록 정한 JSM 프로젝트가 아닙니다*: the key is missing from the list. *볼 수 없습니다* or *찾지 못했습니다*: the permission is missing.

## Containers

OpsFlow runs four containers in the Compose project `<OPS_DIR>`:

- `frontend` (nginx): sign-in, the intake page, the settings page and the guides; it passes API calls on.
- `backend` (Node.js): member roles, settings, Slack names, the JSM request list and JSM attachments. Anything the page waits for briefly. Database account `opsflow_backend`.
- `n8n` (automation, beside `backend`): AI drafts, Jira registration, mail checks, the morning briefing and follow-up alerts. Database account `opsflow_n8n`, which also owns the `opsflow` database and runs the migrations.
- `postgres`: the `opsflow` database and n8n's own database (account `n8n_app`).

Names changed on 2026-12-20 so each says what it is for:

| Before | Now |
| --- | --- |
| container `intake-web` | `frontend` |
| container `admin-api` | `backend` |
| `.env` `OPSFLOW_ADMIN_WEBHOOK_KEY` (key nginx adds to every backend call) | `OPSFLOW_BACKEND_KEY` |
| header `X-OpsFlow-Admin-Key` | `X-OpsFlow-Backend-Key` |
| `.env` `OPSFLOW_ADMIN_DB_PASSWORD`, account `opsflow_admin` | `OPSFLOW_BACKEND_DB_PASSWORD`, `opsflow_backend` |
| `.env` `OPSFLOW_DB_PASSWORD`, account `opsflow_app` | `OPSFLOW_N8N_DB_PASSWORD`, `opsflow_n8n` |
| browser paths `/api/admin/v1/…` | `/api/backend/v1/…` |

The settings page `/admin/`, the folder `web/admin` and the member role `admin` keep their names: they are for administrators.

An Atlassian API token cannot be renamed. A token made earlier as `opsflow-admin-api-read` keeps working; name the next one `opsflow-backend-read` when you rotate it.

### Rename everything on a VM set up before 2026-12-21

- **Where:** VM shell, then n8n.
- **Do:**
  1. Paste the block. It stops `intake-web`, `admin-api` and `n8n`, renames the `.env` variables (values stay), renames the folders, copies the new files, then renames the two database accounts and sets their passwords again from `.env` (after the new Compose file is in place, because the old one still asks for the old variable names), and starts everything. Only the variable names change, so no secret is shown.
  2. In n8n open **Overview → Credentials →** the Postgres credential of the `opsflow` database and change **User** to `opsflow_n8n`. Save; the test must say *Connection tested successfully*.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  ts=$(date +%Y%m%d-%H%M)
  sudo cp -p .env .env.bak-$ts; sudo cp -p compose.yaml compose.yaml.bak-$ts; sudo cp -p compose.override.yaml compose.override.yaml.bak-$ts
  sudo docker compose stop intake-web admin-api n8n
  sudo docker compose rm -f intake-web admin-api
  sudo sed -i 's/^OPSFLOW_ADMIN_WEBHOOK_KEY=/OPSFLOW_BACKEND_KEY=/; s/^OPSFLOW_ADMIN_DB_PASSWORD=/OPSFLOW_BACKEND_DB_PASSWORD=/; s/^OPSFLOW_DB_PASSWORD=/OPSFLOW_N8N_DB_PASSWORD=/' .env
  sudo sed -i 's/OPSFLOW_DB_PASSWORD/OPSFLOW_N8N_DB_PASSWORD/g' compose.yaml
  sudo grep -c '^OPSFLOW_\(BACKEND_KEY\|BACKEND_DB_PASSWORD\|N8N_DB_PASSWORD\)=' .env
  sudo mv intake-web frontend
  sudo mv admin-api backend
  sudo rm -f frontend/templates/intake-web.conf.template*
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c 'ALTER ROLE opsflow_admin RENAME TO opsflow_backend' -c 'ALTER ROLE opsflow_app RENAME TO opsflow_n8n'
  { printf "ALTER ROLE opsflow_backend PASSWORD '%s';\n" "$(sudo grep -oP '^OPSFLOW_BACKEND_DB_PASSWORD=\K.*' .env)"
    printf "ALTER ROLE opsflow_n8n PASSWORD '%s';\n" "$(sudo grep -oP '^OPSFLOW_N8N_DB_PASSWORD=\K.*' .env)"; } \
    | sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q
  sudo docker compose up -d --build backend
  sudo docker compose up -d n8n frontend
  sleep 10; sudo docker compose ps
  curl -s -o /dev/null -w 'me without sign-in %{http_code}\n' "http://$(sudo grep -oP '^OPSFLOW_WEB_BIND=\K.*' .env || echo 127.0.0.1):8080/api/backend/v1/me"
  sudo docker image rm opsflow-admin-api:local; unset ts
  ```

- **Success:** the `grep -c` line prints `3`; both `ALTER ROLE` lines run without error; `ps` lists `frontend`, `backend`, `n8n` and `postgres` as `Up` and no `intake-web` or `admin-api`; the curl line prints `me without sign-in 401`; after step 2 signing in, the settings page, the intake page and a draft work as before.
- **If it fails:** `grep -c` prints less than `3`: a variable was missing or already renamed; compare `.env` with `.env.bak-*` (names only, `sudo grep -o '^[A-Z_]*=' .env`). `role "opsflow_admin" does not exist`: already renamed; go on from `sudo docker compose up`. `error while interpolating … OPSFLOW_ADMIN_WEBHOOK_KEY` before the account lines: the old `compose.override.yaml` was still in place, so the account lines did not run; once the new file is copied, run the account lines again and `sudo docker compose restart backend`. `backend` restarting with `password authentication failed`: the password line did not run; run the two `printf … | psql` lines again. Drafts fail with `password authentication failed for user "opsflow_app"`: step 2 is missing. `mv: cannot stat 'intake-web'`: the folder is already renamed; skip that line. `frontend` is `Restarting` with `duplicate location`: an old template is still in `frontend/templates/`; keep only `frontend.conf.template`. To go back: `sudo cp -p .env.bak-<TS> .env`, the same for `compose.yaml` and `compose.override.yaml`, and rename the accounts back with `ALTER ROLE … RENAME`.

> **Placeholder** `<OPS_DIR>`: the Compose folder, for example `~/opsflow-ops` on the operations VM (Phase 7.4). `<TS>`: the date and time in the backup file names.

## People

### Add a person

- **Where:** VM shell in `<PILOT_DIR>`, `psql`, Atlassian Administration.
- **Do:**
  1. Sign-in account: `sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py set frontend/auth/users` ([5F.2.6](phases/phase-5f.md#5f26-create-the-sign-in-account-and-session-key)). The person types the password themselves on your screen, or you set a temporary one and tell them in person. With one shared team account, skip steps 1 and 2 and just tell the person the shared login.
  2. Member: settings page → **회원** → **회원 추가** (`admin` only, after 5F.5), with the same login ID as in step 1. Before 5F.5, in `psql`: `INSERT INTO opsflow_member (login, role, display_name) VALUES ('<LOGIN>', '<ROLE>', '<DISPLAY_NAME>');`. Use `engineer` for engineers who register requests, `operator` for those who also connect customers.
  3. If they will be assigned Jira issues: add them to the Jira group `<JIRA_TEAM_GROUP>` ([Phase 3, step 3.6](phases/phase-3.md#36-create-the-team-group)) so they appear in the intake web's assignee dropdown.
  4. Give them *Open OpsFlow* and the bastion access they need (OCI policy, their SSH key).
- **Success:** they sign in and see their role at the top right; they appear in the assignee dropdown.
- **If it fails:** *접근 권한 없음*: the login in the sign-in file and in `opsflow_member` differ (case counts).

> **Placeholders** `<LOGIN>`: letters, digits, `.`, `_`, `@`, `-`, the same as in the sign-in file. `<ROLE>`: `admin`, `operator`, `engineer` or `viewer`. `<DISPLAY_NAME>`: the name shown at the top right.

### Remove a person or reset a password

- **Remove:** `sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py delete frontend/auth/users <LOGIN>`, then `UPDATE opsflow_member SET enabled = false, updated_at = now() WHERE login = '<LOGIN>';` (rows are never deleted, so the change record keeps their name). Remove them from `<JIRA_TEAM_GROUP>` and from the customer owners (*Set or change the main and backup owner*).
- **Reset a password:** run `sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py set frontend/auth/users` with the same login. Everyone signed in with that account is signed out at once, which is also how to end a shared account's sessions when someone leaves the team.
- nginx reads the sign-in file on each request; no restart is needed.

## Credentials

Keep the expiry dates in the team calendar, owned by a role, not a person.

| Credential | Where it is used | Expires | How to replace |
| --- | --- | --- | --- |
| Jira tokens `opsflow-jira-bot-work`, `opsflow-jira-bot-group-read` | every Jira call | **2027-06-30** | *Rotate the Jira tokens* |
| Slack bot token: n8n credential `opsflow-followup-slack-bot` and `OPSFLOW_SLACK_BOT_TOKEN` in `.env` (same token, two copies) | briefing and check (n8n); settings page test message (`backend`) | No expiry (token rotation off) | *Replace the Slack bot token*, when leaked or the app is reinstalled |
| Jira read token `opsflow-backend-read` (`OPSFLOW_JIRA_API_TOKEN` in `.env`) | settings page Customer options (`backend`) | **2027-06-30** | *Rotate the Jira tokens* |
| OCI Generative AI key `opsflow-genai-api-key` | draft, AI briefing | **Not recorded** | *Replace the OCI Generative AI key* |
| Keys `OPSFLOW_INTAKE_WEBHOOK_KEY` (nginx → n8n), `OPSFLOW_BACKEND_KEY` (nginx → `backend`) | intake and backends | No expiry | *Replace a webhook key*, when leaked |
| Database password `OPSFLOW_BACKEND_DB_PASSWORD` | `backend` (role `opsflow_backend`) | No expiry | *Change the admin database password*, when leaked |
| Sign-in passwords | `frontend/auth/users` | No expiry; change a shared one when someone leaves | *Remove a person or reset a password* |
| Session key `OPSFLOW_SESSION_SECRET` | sign-in cookie | No expiry | *Replace a webhook key* (same steps, no n8n credential); everyone signs in again |

### Rotate the Jira tokens

Follow [Phase 3, step 3.11](phases/phase-3.md#311-rotate-the-service-account-tokens): create the new token with the same scopes, replace **Password** in the n8n credential, check a draft and a registration, then delete the old token. Start two weeks before 2027-06-30 and update the date in the table above.

For the settings page token `opsflow-backend-read` (classic `read:jira-work` only): create the new token the same way, then on the VM in `<PILOT_DIR>` run `sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)`, `read -r -s -p 'Jira read token: ' v; echo; sudo sed -i "/^OPSFLOW_JIRA_API_TOKEN=/d" .env; printf 'OPSFLOW_JIRA_API_TOKEN=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v`, and `sudo docker compose up -d backend`. **Success:** the settings page shows the Customer options with no yellow Jira note. Then delete the old token.

### Replace the Slack bot token

- **When:** the token may have leaked, or Slack shows `invalid_auth` / `token_revoked` in **Executions**.
- **Where:** `https://api.slack.com/apps` → the OpsFlow app, then n8n.
- **Do:**
  1. If it leaked, revoke the old token first: **OAuth & Permissions** → the bot token is revoked by calling `auth.revoke` with it, or by removing the app from the workspace (**Manage apps**). Alerts stop until step 3.
  2. **OAuth & Permissions** → **Install to Workspace** (or **Reinstall**) → **Allow**. Copy the new **Bot User OAuth Token** (`xoxb-…`) into the password manager only.
  3. n8n → **Credentials** → `opsflow-followup-slack-bot` → replace **Access Token** → **Save** ("Connection tested successfully").
  4. The settings page has its own copy: in `<PILOT_DIR>` run `sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)`, `read -r -s -p 'Slack bot token: ' v; echo; sudo sed -i "/^OPSFLOW_SLACK_BOT_TOKEN=/d" .env; printf 'OPSFLOW_SLACK_BOT_TOKEN=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v`, then `sudo docker compose up -d backend`.
  5. If the app was removed, invite it again to every customer channel (`/invite @OpsFlow`); the settings page **테스트 메시지** of each customer tells you which ones are missing.
- **Success:** a test message from the settings page arrives.
- **Source:** Reconstructed from the Slack token documentation; not run.

### Add the Slack scopes for names

Added 2026-12-20. The settings page shows `이름(ID)` for Slack members and channels by asking Slack. The bot needs three read scopes on top of `chat:write`. Without them the page shows only IDs and a yellow note naming the missing scope.

- **Where:** `https://api.slack.com/apps` → the OpsFlow app → **OAuth & Permissions**.
- **Do:**
  1. **Scopes** → **Bot Token Scopes** → **Add an OAuth Scope**: `users:read`, `channels:read`, and `groups:read` (needed only when a customer channel is private).
  2. The yellow bar *reinstall your app* → **Reinstall to Workspace** → **Allow**. A workspace admin may have to approve it.
  3. Compare the first characters of **Bot User OAuth Token** with `OPSFLOW_SLACK_BOT_TOKEN` in `.env`. It normally stays the same.
- **Success:** **Bot Token Scopes** lists `chat:write` and the new scopes; the settings page shows names next to IDs (refresh after a minute: a failed lookup is remembered for one minute, a name for ten).
- **If it fails:** the token changed: follow *Replace the Slack bot token* steps 3 and 4. A private channel still shows only its ID: add `groups:read` and make sure the bot is in the channel. The yellow note stays: the app was not reinstalled.
- **Source:** Reconstructed from the Slack `users.info` and `conversations.info` documentation; checked locally with a fake Slack server.

### Replace the OCI Generative AI key

- **Gap:** where the key was issued and when it expires are not recorded ([Phase 3](phases/phase-3.md#38-create-the-n8n-credentials)). Record both the next time the key is issued.
- **Do:** issue the new key in the OCI console where the old one came from; n8n → **Credentials** → `opsflow-genai-api-key` (*Bearer Auth*) → replace **Token** → **Save**; request a synthetic draft in the intake web.
- **Success:** the draft appears; no 401 in `OCI GenAI - 초안 생성`.

### Replace a webhook key

- **Where:** VM shell in `<PILOT_DIR>` (and n8n for the intake key).
- **Do (admin key, used only by nginx and `backend` since 5F.3; for the intake key use `INTAKE`, then also replace **Value** in the n8n credential `opsflow-frontendhook-key`):**

  ```bash
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo sed -i "s/^OPSFLOW_BACKEND_KEY=.*/OPSFLOW_BACKEND_KEY=$(openssl rand -hex 32)/" .env
  sudo grep -c '^OPSFLOW_BACKEND_KEY=' .env
  ```

  Then recreate both containers so they read the new value: `sudo docker compose up -d frontend backend` (`restart` keeps the old value).
- **Success:** the settings page loads.
- **If it fails:** the settings page says *확인하지 못함 (HTTP 403)*: one of the two containers was restarted instead of recreated.

### Change the admin database password

Use the `printf … | psql` pattern of [5F.2.1](phases/phase-5f.md#5f21-add-the-keys-to-env-and-create-the-database-role) with `ALTER ROLE opsflow_backend PASSWORD '%s';`, after writing the new value to `.env`; then run `sudo docker compose up -d backend` and reload the settings page.

## Routine checks

### Check every business day

- **Where:** Slack, then the settings page.
- **Check:** the morning briefing arrived in the customer channels at 09:00 and the 14:00 check replied under it. **고객사 연결** has no *채널 없음* or *Jira에 없음* that nobody expects (if one should have a channel, *Add a new customer*). If a briefing did not arrive, *No morning briefing*.

### Check every month

- Take a backup and check it ([restore drill](phase-2-restore-drill.md) section 1); keep it only in an approved place. An encrypted copy off the VM is not set up yet.
- Check the credential table above against the calendar.
- Read **변경 기록** for changes nobody remembers.

## When something goes wrong

### No morning briefing

Check in this order:

1. Weekend or a day in **휴무일** (*Add a holiday*)? Then nothing is expected.
2. The customer is *연결됨* (not *꺼짐* or *채널 없음*) and its test message works (*Add a new customer* step 5).
3. Look at today's runs (*Look at run history*). No 09:00 run: n8n → `opsflow-followup-alert` is not published or n8n was down (`sudo docker compose ps`). `failed` above `0`: `detail` names the customer and the Slack error.
4. A run with no failure and nothing posted: the customer had no open issue that matched the rules.

### When a test message fails

| Error | Meaning | Fix |
| --- | --- | --- |
| `not_in_channel` | The bot is not in the channel | `/invite @OpsFlow` in the channel |
| `channel_not_found` | Wrong ID, or a private channel without the bot | Copy the ID again; invite the bot |
| `is_archived` | The channel is archived | Use another channel |
| `invalid_auth` | The Slack token is wrong or revoked | *Replace the Slack bot token* |

### Look at run history

The settings page no longer shows runs (owner decision 2026-12-20). Every 09:00 briefing and 14:00 check is still recorded in the database table `alert_run` and in n8n.

- **n8n:** browser `http://localhost:5678` → **Overview** → `opsflow-followup-alert` (09:00) or `opsflow-followup-checkpoint` (14:00) → **Executions**. A red run shows the node that failed and its error.
- **Database (`psql`, *Open OpsFlow*):**

  ```sql
  SELECT started_at AT TIME ZONE 'Asia/Seoul' AS kst, candidates, sent, unmapped, failed,
         CASE WHEN detail ? 'replies' OR detail ? 'skip_reason' THEN '14:00 check' ELSE 'briefing' END AS kind
    FROM alert_run ORDER BY started_at DESC LIMIT 10;
  SELECT detail->'failed' AS failed, detail->'unmapped' AS unmapped
    FROM alert_run WHERE failed > 0 OR unmapped > 0 ORDER BY started_at DESC LIMIT 5;
  ```

- **Success:** today has a run near 09:00 (and near 14:00 after the check); `failed` is `0`.
- **If it fails:** no row today: see *No morning briefing* step 3. `unmapped` above `0`: a customer with open issues has no channel (*Add a new customer*).

## Known gaps (review 2026-12-22)

- Nobody is told automatically when the 09:00 briefing or the 14:00 check fails; *Check every business day* and *Look at run history* cover it. The operations-channel alert ([5F.8](phases/phase-5f.md)) exists but is optional and off (owner decision 2026-12-20).
- The proof-of-concept OCI Generative AI key was replaced by `opsflow-genai-key` on 2026-12-21 (its two keys expire on 2027-06-30 and 2027-12-31). Deactivating the old key is not yet confirmed ([Phase 5I, step 5I.0](phases/phase-5i.md#5i0-replace-the-genai-api-key)).
- Not yet confirmed on the operations VM: the 14:00 run with the 2026-12-22 rules, similar-issue comments turned on (5I.9), JSM duplicate refusal and attachments (5H.4, 5H.6, 5H.7), the participant field (5A.5b).
- Sign-in passwords are managed by hand on the VM until single sign-on (5G.5).
- No encrypted off-VM backup and no retention or deletion rule for mail records, AI judgements and run history (needs PR-04 approval).
- A second engineer's access is not verified ([Phase 3, step 3.9](phases/phase-3.md#39-check-a-second-engineers-access-not-verified)).
- PoC (from 2026-12-21): real customer mails and requests are covered by requirement PR-04. Record the approval (who, which customers, region, retention, access) before or with the PoC; this guide is not that approval.
- A JSM request registered before the submit API used 2J and 3J ([Phase 5H, step 5H.4](phases/phase-5h.md#5h4-accept-jsm-in-the-submit-api)) has no record, so the list does not grey it out. Check Jira before registering an older request again.

---

## 한국어

**OpsFlow 관리자 매뉴얼.** OpsFlow를 쓰기만 하는 팀원은 [사용자 매뉴얼](user-manual.md#한국어)을 봅니다.

OpsFlow를 운영하면서 사람이 직접 하는 일: 고객사, 담당자, 사람, 인증 정보, 정기 확인, 첫 대응. [Phase 가이드](phases/README.md#한국어)는 각 부분을 어떻게 만들었는지, 이 문서는 그 뒤에 무엇을 하는지를 단계별로 적습니다.

### 이 문서를 쓰기 전에

- **상태(2026-12-22):** OpsFlow는 OCI API Gateway 뒤 운영 VM에서 돕니다([Phase 7](phases/phase-7.md#한국어)). 2026-12-21부터 팀과 PoC 운영을 시작했습니다. Phase 가이드를 바탕으로 작성. 설정 화면(고객사, 담당자, 휴무일, 회원)은 2026-12-20부터 운영 VM에서 쓰고 있고, 여러 고객사를 연결했습니다. 작업마다 적힌 `psql` 방법은 설정 화면이 멈췄을 때를 위해 남겨 둡니다.
- **고객 데이터.** 실제 고객 데이터는 요구사항 PR-04의 승인(리전, 보존, 접근, 삭제) 범위 안에서만 씁니다. 이 승인은 아직 기록되어 있지 않습니다(「알려진 빈틈」). 시험은 가상 데이터로 합니다. 토큰, 키, 실제 채널·멤버 ID를 GitHub, Jira 댓글, 채팅에 붙여 넣지 않습니다.
- **역할별로 할 수 있는 일**(`opsflow_member`의 역할):

  | 역할 | 접수 웹 | 설정 화면 |
  | --- | --- | --- |
  | `admin` | 사용 | 모두 보고 바꿈(회원은 5G.4부터) |
  | `operator` | 사용 | 보기, 고객사 연결·담당자·고객사별 켜기와 끄기·테스트 메시지 |
  | `engineer` | 사용 | 보기만 |
  | `viewer` | 사용 안 함 | 보기만 |

- 설정 화면에서 바꾼 것은 모두 **변경 기록**에 누가, 언제, 이전·새 값으로 남습니다. `psql`로 바꾼 것은 남지 않으니 팀 기록에 사유를 따로 적습니다.

#### OpsFlow 열기

- **화면:** 회사 네트워크의 브라우저.
- **할 일:** `https://<OPSFLOW_HOST>/`(접수 웹)나 `https://<OPSFLOW_HOST>/admin/`(설정)을 열고 로그인합니다. [Phase 7](phases/phase-7.md#한국어) 전의 파일럿 VM은 Bastion 세션을 포트 포워딩과 함께 열고([Phase 1의 1.7](phases/phase-1.md#17-세션-열고-접속하기)) `http://localhost:<INTAKE_LOCAL_PORT>/`를 씁니다.
- **성공 시:** 오른쪽 위에 계정 이름이 보입니다.
- **실패 시 확인:** 아무 답이 없음: API Gateway가 허용한 회사 대역 밖이거나 Gateway가 멈췄습니다(OCI 콘솔 → API Gateway → 배포 기록). 파일럿에서 *Connection refused*: SSH 세션이나 포워딩이 열려 있지 않습니다. OpsFlow 로그인 페이지에 *로그인 ID 또는 비밀번호가 맞지 않습니다*: 비밀번호가 틀렸거나 로그인 파일에 내 로그인이 없습니다(「사람 추가」). *로그인 시도가 너무 많습니다*: 1분 기다립니다. *접근 권한 없음*: `opsflow_member`에 없거나 꺼져 있습니다(「사람 추가」).

> **참고**
> - `<OPSFLOW_HOST>`: API Gateway의 호스트 이름([Phase 7의 7.10](phases/phase-7.md#710-api-gateway-만들기)).
> - `<INTAKE_LOCAL_PORT>`: 파일럿만. `-L …:127.0.0.1:8080` 포워딩의 로컬 포트, 보통 `8080`.

아래 작업의 `psql` 방법은 Bastion으로 VM에 들어가 DB 셸을 열고 합니다(DB는 Gateway로 열리지 않습니다).

```bash
cd <PILOT_DIR>
sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow
```

> **참고** `<PILOT_DIR>`: Compose 프로젝트 폴더. 파일럿은 [Phase 3의 3.1](phases/phase-3.md#31-원본-compose-프로젝트-확인), 운영 VM은 [Phase 7의 7.4](phases/phase-7.md#74-compose-프로젝트와-db-만들기)의 `<OPS_DIR>`.

### 워크플로(n8n)

OpsFlow는 n8n 워크플로 8개로 돕니다. 8개 모두 Publish합니다. 옛 워크플로 `opsflow-admin-api`는 `backend` 컨테이너로 바뀌어 2026-12-20에 삭제했습니다. 예전 VM에 남아 있으면 지웁니다. 설정 화면은 n8n 워크플로가 아니라 `backend` 컨테이너가 맡습니다([Phase 5F의 5F.3](phases/phase-5f.md#한국어)).

| 워크플로 | 하는 일 | 언제 돎 |
| --- | --- | --- |
| `opsflow-intake-draft-api` | 붙여 넣은 내용을 읽고 AI가 제목, 요약, 고객사, 발생 경로 초안을 만듭니다. 담당자 목록(팀원)도 돌려줍니다 | 접수 웹의 **AI 초안**(`/api/intake/v1/draft`) |
| `opsflow-intake-submit-api` | 운영 Jira 스페이스에 이슈를 만듭니다(제목 `[<고객사>] …`, 담당자와 참여자). 같은 메일(검토자가 별개 요청으로 확인한 경우 제외)이나 같은 JSM 요청이 두 번 등록되지 않게 막습니다 | 접수 웹의 **등록**(`/api/intake/v1/submit`) |
| `opsflow-intake-attach-api` | 방금 만든 이슈에 파일을 올립니다: 메일 파일, JSM 요청 첨부, 메신저·유선에 직접 올린 파일. OpsFlow가 만들지 않은 이슈에는 올리지 않습니다 | **등록** 뒤 첨부가 있을 때(`/api/intake/v1/attach`) |
| `opsflow-intake-mail-check-api` | 올린 메일 파일이 이미 등록된 메일인지 알려 줍니다. 읽기만 합니다 | 접수 웹에 메일 파일을 올릴 때(`/api/intake/v1/mail-check`) |
| `opsflow-followup-alert` | 아침 브리핑. 열린 이슈를 AI가 매일 새로 판단해 고객사별 Slack 채널에 올리고 정·부 담당자를 멘션합니다(담당자 없음, 3영업일 업데이트 없음 등) | 영업일 09:00(KST) |
| `opsflow-followup-checkpoint` | 업무 중 확인. 아침 브리핑의 이슈 중 아직 움직임이 없는 것을 그 브리핑 아래 답글로 알립니다. 예정일이 있으면 3영업일 전과 직전 영업일에 미리 알립니다 | 영업일 14:00(KST) |
| `opsflow-similar-card` | 이슈마다 짧은 AI 카드를 만들어 유사 이슈를 찾을 때 씁니다. Jira에는 쓰지 않습니다 | 30분마다 |
| `opsflow-similar-suggest` | 신규 이슈마다 유사 이슈와 지난 조치를 찾습니다. `similar_comment_enabled`가 켜져 있으면 Jira 댓글 하나를 남깁니다([Phase 5I](phases/phase-5i.md#한국어)) | 10분마다 |

- **화면:** n8n → **Overview**. 아카이브한 워크플로는 **필터 → Show archived workflows**를 켜야 보입니다. 열어서 **Unarchive**(되돌리기)나 **Delete**(삭제)를 합니다. 아카이브된 워크플로는 돌지 않습니다.
- **Publish:** 버전 이름은 `vX.Y.Z - 변경 요약`([워크플로 규칙](../workflows/README.md#publish-버전)). 새 VM의 첫 Publish는 `v1.0.0`입니다.
- **멈췄을 때:** 접수 API 4개가 멈추면 접수 웹에 오류가 보입니다. 후속 알림 2개는 아래 「아침 브리핑이 오지 않음」을 봅니다.

### GitHub 변경 반영

머지된 변경은 모두 같은 방법으로 VM에 반영합니다. 아래 블록은 브라우저가 읽는 파일(접수 화면, 설정 화면, 로그인 화면, 가이드 두 개)을 모두 복사하고 `backend`를 다시 빌드하므로, 일부만 바뀌었어도 그대로 실행해도 됩니다.

- **화면:** VM 셸 `<OPS_DIR>`, 그다음 n8n.
- **할 일:**
  1. 머지된 PR과 그 Phase 가이드 단계를 열고, DB 마이그레이션, `.env` 값, n8n 노드 변경이 필요한지 봅니다.
  2. 아래 블록을 붙여 넣습니다.
  3. 가이드에 마이그레이션이나 `.env` 값이 있으면 그 단계를 가이드대로 합니다.
  4. n8n 노드가 바뀌었으면 가이드대로 고치고 **Publish**합니다(버전 이름 `vX.Y.Z - 변경 요약`: 기능 추가는 Y, 수정은 Z를 올림).
  5. 브라우저를 Ctrl+Shift+R로 새로고침합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  ts=$(date +%Y%m%d-%H%M)
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$ts
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo cp ~/opsflow-repo/docs/user-manual.md frontend/html/help/user-manual.md
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 5; sudo docker compose ps
  curl -s -o /dev/null -w 'me without sign-in %{http_code}\n' "http://$(sudo grep -oP '^OPSFLOW_WEB_BIND=\K.*' .env || echo 127.0.0.1):8080/api/backend/v1/me"
  unset ts
  ```

- **성공 시:** 컨테이너가 모두 `Up`이고(`backend`는 몇 초 뒤 `healthy`), 마지막 줄이 `me without sign-in 401`입니다. Ctrl+Shift+R 뒤 화면과 **도움말**에 변경이 보입니다.
- **실패 시 확인:** `frontend`가 계속 재시작: `sudo docker compose logs --tail 20 frontend`. 읽지 못하는 템플릿 줄이 있으면 PR에서 `compose.override.yaml`도 바뀐 것입니다([Phase 5F](phases/phase-5f.md#한국어)대로 복사) 또는 `frontend.conf.template.bak-<시각>`을 되돌립니다. `backend`가 unhealthy: `sudo docker compose logs --tail 30 backend`. **도움말**의 가이드가 예전 내용: `docs` 복사 두 줄을 건너뛰었습니다.

### Jira 스페이스

OpsFlow는 이슈(유형 `작업`)를 만들 때 아래 필드를 채웁니다. 이 필드들은 그 유형의 생성 화면에 있어야 합니다. 필드 이름은 바꿔도 되지만, 필드 ID가 바뀌면 `Code - Jira 등록 데이터 구성`([Phase 5A의 5A.5](phases/phase-5a.md#5a5-jira-등록-데이터-만들기))을 고쳐야 합니다.

| 필드 | OpsFlow가 넣는 값 |
| --- | --- |
| 요약 | `[<고객사>] <검토한 제목>` |
| 설명 | 검토한 요약 항목, 그 아래 원문. JSM 요청이면 맨 위에 요청 링크 |
| 고객사, 발생 경로, 소통 채널 | 고른 선택지. 선택지 이름이 접수 화면과 같아야 합니다. 소통 채널: 메일, OCI-HelpCenter(JSM), 메신저, 유선 |
| 고객 담당자, 시작일 | 검토한 값 |
| 담당자 | 담당자 (정). 미배정이면 비움 |
| 참여자 | 참여자 (부), 선택([Phase 5A의 5A.5b](phases/phase-5a.md#5a5b-참여자-추가-2026-12-21)) |
| 메일 제목 | 메일 접수일 때 메일 제목 |
| 첨부 | 메일 파일, JSM 요청 첨부, 메신저·유선에 직접 올린 파일 |

선택 사항인 Jira 자동화(OpsFlow가 아니라 Jira에서 설정합니다. 켜져 있는지는 여기 기록하지 않습니다):

- **참여자도 알림 받기:** Jira는 담당자, 보고자, 관찰자에게만 알립니다. 규칙: 트리거 *필드 값 변경됨* `참여자` → *관찰자 관리*, `참여자`의 사용자 추가.
- **캘린더에 이슈 표시:** 캘린더는 시스템 필드 *시작 날짜*와 *기한*만 씁니다. 규칙: 트리거 *이슈 생성됨* → *시작 날짜*(또는 *기한*)를 `{{issue.created.convertToTimeZone("Asia/Seoul").jiraDate}}`로 편집.

### 고객사

#### 신규 고객사 등록

고객사는 Jira `고객사` 필드의 선택지가 되는 순간 OpsFlow에 생깁니다. 접수 웹에는 바로 나오고, 알림은 채널을 연결한 뒤부터 Slack으로 갑니다.

- **화면:** Jira, Slack, 그다음 설정 화면.
- **할 일:**
  1. **Jira:** **⚙ 설정** → **Work items** → **Fields** → `고객사` → **⋯** → **Contexts and default value** → **Edit options** → 팀이 쓰는 그대로 고객사 이름 입력 → **Add**. (Jira 관리자 권한 필요)
  2. **Slack:** 고객사 내부 알림 채널을 만듭니다(고객은 초대하지 않음. 비공개도 됨). 채널에서 `/invite @OpsFlow`.
  3. 채널 ID 복사: 채널 이름 → **정보** → **채널 ID**(C로 시작). 정·부 담당 멤버 ID도 복사합니다(「정·부 담당 지정과 변경」).
  4. **설정 화면:** **고객사 연결** → 새 고객사가 *채널 없음* → **연결하기**. **Slack 채널 ID**, **정 담당 멤버 ID**, **부 담당 멤버 ID**, **변경 사유** `신규 고객사 연결`.
  5. **테스트 메시지** → Slack에서 맞는 사람이 멘션됐는지 확인 → **저장**.
- **`psql` 방법(설정 화면이 멈췄을 때):** 선택지 ID는 현황 화면이나 `editmeta`에서 확인합니다([Phase 5B의 5B.5](phases/phase-5b.md#한국어)).

  ```sql
  \prompt 'Customer option ID: ' oid
  \prompt 'Customer name: ' cname
  \prompt 'Channel ID: ' cid
  \prompt 'Main owner member ID: ' own
  \prompt 'Backup owner member ID: ' bak
  INSERT INTO alert_route (customer_option_id, customer_name, channel_id, owner_slack_user, backup_slack_user)
    VALUES (:'oid', :'cname', :'cid', NULLIF(:'own', ''), NULLIF(:'bak', ''));
  ```

- **성공 시:** 고객사가 *연결됨*, **변경 기록**에 `route.create`. 다음 영업일 09:00 브리핑이 새 채널에 올라옵니다(열린 이슈가 없으면 아무것도 오지 않음). 접수 웹 고객사 목록에도 나옵니다.
- **실패 시 확인:** 설정 화면에 고객사가 안 보임: Jira 선택지가 다른 필드 컨텍스트에 있거나 비활성입니다. 1분 뒤 새로 고칩니다. 테스트에서 *not_in_channel*: 2를 건너뛰었습니다. `psql`에서 `violates check constraint`: ID 대신 채널 이름을 넣었습니다.

#### 고객사 종료

- **화면:** 설정 화면, 그다음 Jira.
- **할 일:**
  1. 잠시 멈추려면(예: 계약 보류) 고객사 → **수정** → **이 고객사 알림 받기** 해제 → **저장**. 채널과 담당자는 남습니다.
  2. 끝내려면 고객사 → **연결 해제** → 사유 입력(예: `계약 종료 2027-01-31`) → **해제**.
  3. Jira `고객사`의 **Edit options**에서 선택지를 **Disable**합니다. 지우지 않습니다. 지난 이슈가 값을 유지해야 합니다.
  4. 팀이 더 쓰지 않으면 Slack 채널을 보관합니다.
- **`psql` 방법:** 멈춤 `UPDATE alert_route SET enabled = false, updated_at = now() WHERE customer_option_id = '<CUSTOMER_OPTION_ID>';`, 종료 `DELETE FROM alert_route WHERE customer_option_id = '<CUSTOMER_OPTION_ID>';`.
- **성공 시:** 고객사가 *꺼짐*(멈춤)이거나, Jira 선택지를 끈 뒤 목록에서 사라집니다. **변경 기록**에 사유와 함께 `route.update`나 `route.delete`.
- **실패 시 확인:** 고객사가 *Jira에 없음*: 연결을 지우기 전에 선택지를 껐습니다. 열어서 **연결 해제**합니다.

> **참고** `<CUSTOMER_OPTION_ID>`: 고객사의 Jira 선택지 ID. 설정 화면 패널의 *Jira 고객사 선택지 ID …*에 보입니다.

#### 정·부 담당 지정과 변경

담당자는 14:00 업무 중 확인 답글에서 멘션됩니다. OpsFlow는 Slack 멤버 ID를 저장하고, Jira 사용자와 Slack 사용자를 자동으로 잇지는 않습니다. 2026-12-20부터 설정 화면은 ID 옆에 Slack 이름을 함께 보여 줍니다. 예: `박가상(U…)`, `#a고객사-알림(C…)`. 봇에 읽기 권한이 있어야 하고(「Slack 이름 보기 권한 추가」), 권한이 없으면 ID만 보이므로 테스트 메시지로 이름을 확인합니다.

- **화면:** Slack, 그다음 설정 화면.
- **할 일:**
  1. Slack에서 사람 이름 클릭 → **전체 프로필 보기** → **⋮** → **멤버 ID 복사**(U로 시작, 가끔 W).
  2. 설정 화면 → 고객사 → **수정** → **정 담당 멤버 ID**나 **부 담당 멤버 ID**에 붙여 넣기. **변경 사유** 예: `담당자 교체: 휴직`.
  3. 입력을 멈추면 칸 아래에 Slack 이름이 나옵니다. 맞는 사람인지 확인합니다.
  4. **테스트 메시지** → Slack에서 멘션 확인 → **저장**.
- **`psql` 방법:** [Phase 5E의 5E.3](phases/phase-5e.md#5e3-고객사별-정부-담당-정하기).
- **성공 시:** 표에 새 이름과 ID, **변경 기록**에 이전·새 담당자와 함께 `route.update`.
- 이미 연결된 고객사의 **채널을 바꿀 때는 변경 사유**가 필요합니다(요구사항 AD-05). 담당자와 켜기·끄기는 없어도 됩니다.
- **실패 시 확인:** *정 담당과 다른 사람이어야 합니다*: 정·부 담당이 같은 ID입니다. 표시 이름이나 이메일을 넣음: 칸이 빨개집니다. 멤버 ID를 복사합니다. Slack 멘션이 *@unknown*이나 다른 사람: 다른 워크스페이스나 다른 사람의 ID입니다.
- **참고:** Jira 담당자는 접수 웹에서 따로 고르며, Jira 그룹 `<JIRA_TEAM_GROUP>`에서 나옵니다(「사람 추가」).

#### 고객사 하나만 알림 끄기

아침 브리핑, AI 분석, 14:00 업무 중 확인은 모든 고객사에 기본으로 적용되고 끄지 않습니다(2026-12-20 소유자 결정). 설정 화면에는 이 셋을 끄는 버튼이 없습니다. 알림은 **고객사 하나만, 특수한 경우에만** 끕니다. 예: 계약 일시 중지, 고객 요청.

- **화면:** 설정 화면 → **고객사 연결** → 그 고객사의 **수정**.
- **할 일:** **이 고객사 알림 받기** 체크를 풀고, 사유(예: `계약 일시 중지`, 선택이지만 **변경 기록**에 남음)를 적고 **저장**. 다시 받을 때는 체크하고 저장. `admin`과 `operator`.
- **성공 시:** 그 고객사가 *꺼짐*. 채널과 담당은 그대로 남고, 다음 09:00 브리핑과 14:00 확인에서 빠집니다. **변경 기록**에 사유와 함께 `route.update`.
- **전체 스위치가 꺼짐으로 보이면**(예전에 `psql`로 끈 경우뿐): `admin`이 옆의 **켜기**를 누릅니다.

#### 휴무일 추가

주말은 건너뜁니다. 공휴일은 등록한 날만 건너뜁니다. 성탄절(2026-12-25)과 신정(2027-01-01)을 등록했습니다(2026-12-22). 다른 날은 여기에 넣습니다.

- **설정 화면(5F.5 후):** **휴무일** → 날짜를 입력하거나(예: `2027-02-08`, `2.8`) 달력 버튼으로 고르고(이미 넣은 날은 빨간 점), 이름 입력, **추가**. **삭제**로 지웁니다. `admin`과 `operator`.
- **`psql` 방법(5F.5 전):**

  ```sql
  INSERT INTO alert_holiday (holiday, name) VALUES ('<YYYY-MM-DD>', '<HOLIDAY_NAME>');
  SELECT holiday, name FROM alert_holiday WHERE holiday >= current_date ORDER BY holiday;
  ```

- **성공 시:** `INSERT 0 1`, 목록에 그날이 보입니다. 그날은 브리핑과 확인이 돌지 않습니다.
- **실패 시 확인:** `duplicate key`: 이미 있는 날입니다.

> **참고** `<YYYY-MM-DD>`: 날짜(예: `2027-02-17`). `<HOLIDAY_NAME>`: `설날` 같은 이름.

#### 접수 웹에서 JSM 프로젝트 하나 더 허용

접수 웹의 **OCI-HelpCenter (JSM)**으로 불러올 수 있는 것은 `OPSFLOW_JSM_PROJECT_KEYS`에 적은 JSM 프로젝트뿐입니다([Phase 5H](phases/phase-5h.md#한국어)).

- **화면:** Jira 관리자, 그다음 `<PILOT_DIR>`의 VM 셸.
- **할 일:** Jira 관리자에게 `OPSFLOW_JIRA_API_TOKEN` 토큰의 계정에 새 JSM 프로젝트의 **프로젝트 찾아보기** 권한을 요청합니다(5H.1). 그다음 `sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)`, `sudo grep '^OPSFLOW_JSM_PROJECT_KEYS=' .env`, `read -r -p 'all JSM project keys (comma separated): ' k; sudo sed -i '/^OPSFLOW_JSM_PROJECT_KEYS=/d' .env; printf 'OPSFLOW_JSM_PROJECT_KEYS=%s\n' "$k" | sudo tee -a .env >/dev/null; unset k`, `sudo docker compose up -d backend`를 실행합니다. 기존 키와 새 키를 함께 입력합니다.
- **성공 시:** 접수 화면 목록에 새 프로젝트의 요청이 보입니다.
- **실패 시 확인:** *OpsFlow에서 불러오도록 정한 JSM 프로젝트가 아닙니다*: 목록에 키가 없습니다. *볼 수 없습니다*나 *찾지 못했습니다*: 권한이 없습니다.

### 컨테이너

OpsFlow는 Compose 프로젝트 `<OPS_DIR>`에서 컨테이너 네 개로 돕니다.

- `frontend`(nginx): 로그인, 접수 화면, 설정 화면, 가이드를 보여 주고 API 요청을 넘깁니다.
- `backend`(Node.js): 회원 권한, 설정 저장, Slack 이름, JSM 요청 목록과 JSM 첨부 내려받기. 화면이 잠깐 기다리는 일을 합니다. DB 계정 `opsflow_backend`.
- `n8n`(자동화, `backend`와 나란히): AI 초안, Jira 등록, 메일 확인, 아침 브리핑과 후속 알림. DB 계정 `opsflow_n8n`이고, 이 계정이 `opsflow` DB의 주인이라 마이그레이션도 이 계정으로 적용합니다.
- `postgres`: `opsflow` DB와 n8n 자체 DB(계정 `n8n_app`).

2026-12-20에 각 이름이 하는 일을 드러내도록 바꿨습니다.

| 전 | 지금 |
| --- | --- |
| 컨테이너 `intake-web` | `frontend` |
| 컨테이너 `admin-api` | `backend` |
| `.env` `OPSFLOW_ADMIN_WEBHOOK_KEY`(nginx가 backend 요청마다 붙이는 키) | `OPSFLOW_BACKEND_KEY` |
| 헤더 `X-OpsFlow-Admin-Key` | `X-OpsFlow-Backend-Key` |
| `.env` `OPSFLOW_ADMIN_DB_PASSWORD`, 계정 `opsflow_admin` | `OPSFLOW_BACKEND_DB_PASSWORD`, `opsflow_backend` |
| `.env` `OPSFLOW_DB_PASSWORD`, 계정 `opsflow_app` | `OPSFLOW_N8N_DB_PASSWORD`, `opsflow_n8n` |
| 브라우저 경로 `/api/admin/v1/…` | `/api/backend/v1/…` |

설정 화면 `/admin/`, 폴더 `web/admin`, 회원 역할 `admin`은 관리자용이라 이름을 그대로 둡니다.

Atlassian API 토큰은 이름을 바꿀 수 없습니다. 예전에 `opsflow-admin-api-read`로 만든 토큰은 그대로 쓰고, 다음 교체 때 `opsflow-backend-read`로 만듭니다.

#### 2026-12-21 전에 구축한 VM에서 이름 모두 바꾸기

- **화면:** VM 셸, 그다음 n8n.
- **할 일:**
  1. 아래를 붙여 넣습니다. `intake-web`, `admin-api`, `n8n`을 멈추고, `.env` 변수 이름을 바꾸고(값은 그대로), 폴더 이름을 바꾸고 새 파일을 복사한 뒤, DB 계정 두 개의 이름을 바꾸고 `.env`의 비밀번호를 다시 넣고(옛 Compose 파일은 옛 변수 이름을 찾으므로 새 파일을 복사한 뒤에 합니다), 모두 다시 띄웁니다. 변수 이름만 바꾸므로 비밀값은 화면에 나오지 않습니다.
  2. n8n에서 **Overview → Credentials →** `opsflow` DB용 Postgres 자격 증명을 열고 **User**를 `opsflow_n8n`으로 바꿉니다. 저장하면 *Connection tested successfully*가 나와야 합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  ts=$(date +%Y%m%d-%H%M)
  sudo cp -p .env .env.bak-$ts; sudo cp -p compose.yaml compose.yaml.bak-$ts; sudo cp -p compose.override.yaml compose.override.yaml.bak-$ts
  sudo docker compose stop intake-web admin-api n8n
  sudo docker compose rm -f intake-web admin-api
  sudo sed -i 's/^OPSFLOW_ADMIN_WEBHOOK_KEY=/OPSFLOW_BACKEND_KEY=/; s/^OPSFLOW_ADMIN_DB_PASSWORD=/OPSFLOW_BACKEND_DB_PASSWORD=/; s/^OPSFLOW_DB_PASSWORD=/OPSFLOW_N8N_DB_PASSWORD=/' .env
  sudo sed -i 's/OPSFLOW_DB_PASSWORD/OPSFLOW_N8N_DB_PASSWORD/g' compose.yaml
  sudo grep -c '^OPSFLOW_\(BACKEND_KEY\|BACKEND_DB_PASSWORD\|N8N_DB_PASSWORD\)=' .env
  sudo mv intake-web frontend
  sudo mv admin-api backend
  sudo rm -f frontend/templates/intake-web.conf.template*
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c 'ALTER ROLE opsflow_admin RENAME TO opsflow_backend' -c 'ALTER ROLE opsflow_app RENAME TO opsflow_n8n'
  { printf "ALTER ROLE opsflow_backend PASSWORD '%s';\n" "$(sudo grep -oP '^OPSFLOW_BACKEND_DB_PASSWORD=\K.*' .env)"
    printf "ALTER ROLE opsflow_n8n PASSWORD '%s';\n" "$(sudo grep -oP '^OPSFLOW_N8N_DB_PASSWORD=\K.*' .env)"; } \
    | sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q
  sudo docker compose up -d --build backend
  sudo docker compose up -d n8n frontend
  sleep 10; sudo docker compose ps
  curl -s -o /dev/null -w 'me without sign-in %{http_code}\n' "http://$(sudo grep -oP '^OPSFLOW_WEB_BIND=\K.*' .env || echo 127.0.0.1):8080/api/backend/v1/me"
  sudo docker image rm opsflow-admin-api:local; unset ts
  ```

- **성공 시:** `grep -c` 줄이 `3`을 출력합니다. `ALTER ROLE` 두 줄이 오류 없이 끝납니다. `ps`에 `frontend`, `backend`, `n8n`, `postgres`가 `Up`이고 `intake-web`, `admin-api`는 없습니다. curl 줄이 `me without sign-in 401`을 출력합니다. 2를 마친 뒤 로그인, 설정 화면, 접수 화면, 초안 만들기가 전과 같이 됩니다.
- **실패 시 확인:** `grep -c`가 `3`보다 작음: 변수가 없거나 이미 바뀌었습니다. 이름만 비교합니다(`sudo grep -o '^[A-Z_]*=' .env`와 `.env.bak-*`). `role "opsflow_admin" does not exist`: 이미 바꿨습니다. `sudo docker compose up`부터 이어서 합니다. 계정 줄 앞에서 `error while interpolating … OPSFLOW_ADMIN_WEBHOOK_KEY`: 옛 `compose.override.yaml`이 남아 있어 계정 줄이 실행되지 않았습니다. 새 파일을 복사한 뒤 계정 줄을 다시 실행하고 `sudo docker compose restart backend`를 합니다. `backend`가 `password authentication failed`로 재시작: 비밀번호 줄이 실행되지 않았습니다. `printf … | psql` 두 줄을 다시 실행합니다. 초안이 `password authentication failed for user "opsflow_app"`으로 실패: 2를 안 했습니다. `mv: cannot stat 'intake-web'`: 이미 바꿨습니다. 그 줄은 건너뜁니다. `frontend`가 `Restarting`이고 `duplicate location`: `frontend/templates/`에 옛 템플릿이 남았습니다. `frontend.conf.template`만 남깁니다. 되돌리기: `sudo cp -p .env.bak-<TS> .env`, `compose.yaml`과 `compose.override.yaml`도 같은 방법으로 되돌리고, 계정 이름은 `ALTER ROLE … RENAME`으로 되돌립니다.

> **참고** `<OPS_DIR>`: Compose 폴더. 운영 VM은 예를 들어 `~/opsflow-ops`(Phase 7의 7.4). `<TS>`: 백업 파일 이름의 날짜와 시각.

### 사람

#### 사람 추가

- **화면:** `<PILOT_DIR>`의 VM 셸, `psql`, Atlassian Administration.
- **할 일:**
  1. 로그인 계정: `sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py set frontend/auth/users`([5F.2.6](phases/phase-5f.md#5f26-로그인-계정과-세션-키-만들기)). 비밀번호는 본인이 내 화면에서 직접 치거나, 임시 비밀번호를 정해 직접 전합니다. 팀 공용 계정 하나를 쓰면 1과 2는 건너뛰고 공용 로그인만 알려 줍니다.
  2. 회원: 설정 화면 → **회원** → **회원 추가**(`admin`만, 5F.5 후). 1의 로그인 ID와 똑같이 넣습니다. 5F.5 전에는 `psql`에서 `INSERT INTO opsflow_member (login, role, display_name) VALUES ('<LOGIN>', '<ROLE>', '<DISPLAY_NAME>');`. 요청을 등록하는 엔지니어는 `engineer`, 고객사 연결까지 하는 사람은 `operator`.
  3. Jira 이슈를 배정받을 사람이면 Jira 그룹 `<JIRA_TEAM_GROUP>`에 넣습니다([Phase 3의 3.6](phases/phase-3.md#36-팀-그룹-만들기)). 그래야 접수 웹 담당자 목록에 나옵니다.
  4. 「OpsFlow 열기」와 필요한 Bastion 접근(OCI 정책, 본인 SSH 키)을 줍니다.
- **성공 시:** 로그인하면 오른쪽 위에 역할이 보이고, 담당자 목록에 나옵니다.
- **실패 시 확인:** *접근 권한 없음*: 로그인 파일과 `opsflow_member`의 로그인이 다릅니다(대소문자 구분).

> **참고** `<LOGIN>`: 영문자, 숫자, `.`, `_`, `@`, `-`. 로그인 파일과 같아야 합니다. `<ROLE>`: `admin`, `operator`, `engineer`, `viewer` 중 하나. `<DISPLAY_NAME>`: 오른쪽 위에 보일 이름.

#### 사람 제거, 비밀번호 재설정

- **제거:** `sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py delete frontend/auth/users <LOGIN>`, `UPDATE opsflow_member SET enabled = false, updated_at = now() WHERE login = '<LOGIN>';`(행은 지우지 않아 변경 기록에 이름이 남음). `<JIRA_TEAM_GROUP>`과 고객사 담당자(「정·부 담당 지정과 변경」)에서도 뺍니다.
- **비밀번호 재설정:** 같은 로그인으로 `sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py set frontend/auth/users`를 실행합니다. 그 계정으로 로그인한 모든 사람이 바로 로그아웃됩니다. 공용 계정을 쓰다 팀원이 나갈 때도 이렇게 바꿉니다.
- nginx는 요청마다 로그인 파일을 읽으므로 다시 시작할 필요가 없습니다.

### 인증 정보

만료일은 사람이 아니라 역할이 맡는 팀 달력에 둡니다.

| 인증 정보 | 쓰는 곳 | 만료 | 교체 방법 |
| --- | --- | --- | --- |
| Jira 토큰 `opsflow-jira-bot-work`, `opsflow-jira-bot-group-read` | 모든 Jira 호출 | **2027-06-30** | 「Jira 토큰 교체」 |
| Slack 봇 토큰: n8n 자격 증명 `opsflow-followup-slack-bot`과 `.env`의 `OPSFLOW_SLACK_BOT_TOKEN`(같은 토큰, 사본 두 개) | 브리핑과 확인(n8n), 설정 화면 테스트 메시지(`backend`) | 없음(토큰 순환 꺼짐) | 「Slack 봇 토큰 교체」. 유출되거나 앱을 다시 설치했을 때 |
| Jira 읽기 토큰 `opsflow-backend-read`(`.env`의 `OPSFLOW_JIRA_API_TOKEN`) | 설정 화면 고객사 선택지(`backend`) | **2027-06-30** | 「Jira 토큰 교체」 |
| OCI Generative AI 키 `opsflow-genai-api-key` | 초안, AI 브리핑 | **기록 없음** | 「OCI Generative AI 키 교체」 |
| 키 `OPSFLOW_INTAKE_WEBHOOK_KEY`(nginx → n8n), `OPSFLOW_BACKEND_KEY`(nginx → `backend`) | 접수·백엔드 | 없음 | 「Webhook 키 교체」. 유출 시 |
| DB 비밀번호 `OPSFLOW_BACKEND_DB_PASSWORD` | `backend`(계정 `opsflow_backend`) | 없음 | 「관리자 DB 비밀번호 변경」. 유출 시 |
| 로그인 비밀번호 | `frontend/auth/users` | 없음. 공용 계정은 팀원이 나갈 때 바꿈 | 「사람 제거, 비밀번호 재설정」 |
| 세션 키 `OPSFLOW_SESSION_SECRET` | 로그인 쿠키 | 없음 | 「Webhook 키 교체」(같은 순서, n8n 자격 증명 없음). 모두 다시 로그인 |

#### Jira 토큰 교체

[Phase 3의 3.11](phases/phase-3.md#311-서비스-계정-토큰-교체)을 따릅니다. 같은 범위로 새 토큰을 만들고, n8n 자격 증명의 **Password**를 바꾸고, 초안과 등록을 확인한 뒤 옛 토큰을 지웁니다. 2027-06-30 두 주 전에 시작하고 위 표의 날짜를 고칩니다.

설정 화면용 토큰 `opsflow-backend-read`(classic `read:jira-work`만): 같은 방법으로 새 토큰을 만들고, VM의 `<PILOT_DIR>`에서 `sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)`, `read -r -s -p 'Jira read token: ' v; echo; sudo sed -i "/^OPSFLOW_JIRA_API_TOKEN=/d" .env; printf 'OPSFLOW_JIRA_API_TOKEN=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v`, `sudo docker compose up -d backend`를 실행합니다. **성공 시:** 설정 화면에 고객사 선택지가 보이고 노란 Jira 안내가 없습니다. 그다음 옛 토큰을 지웁니다.

#### Slack 봇 토큰 교체

- **언제:** 토큰이 유출됐을 수 있거나, **Executions**에 Slack `invalid_auth`·`token_revoked`가 보일 때.
- **화면:** `https://api.slack.com/apps` → OpsFlow 앱, 그다음 n8n.
- **할 일:**
  1. 유출됐다면 먼저 옛 토큰을 폐기합니다. 그 토큰으로 `auth.revoke`를 부르거나, 워크스페이스에서 앱을 제거합니다(**앱 관리**). 3까지 알림이 멈춥니다.
  2. **OAuth & Permissions** → **Install to Workspace**(또는 **Reinstall**) → **허용**. 새 **Bot User OAuth Token**(`xoxb-…`)은 비밀번호 관리자에만 넣습니다.
  3. n8n → **Credentials** → `opsflow-followup-slack-bot` → **Access Token** 교체 → **Save**("Connection tested successfully").
  4. 설정 화면은 사본을 따로 씁니다. `<PILOT_DIR>`에서 `sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)`, `read -r -s -p 'Slack bot token: ' v; echo; sudo sed -i "/^OPSFLOW_SLACK_BOT_TOKEN=/d" .env; printf 'OPSFLOW_SLACK_BOT_TOKEN=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v`, 그다음 `sudo docker compose up -d backend`.
  5. 앱을 제거했었다면 모든 고객사 채널에 다시 초대합니다(`/invite @OpsFlow`). 고객사마다 설정 화면 **테스트 메시지**로 빠진 채널을 찾습니다.
- **성공 시:** 설정 화면 테스트 메시지가 도착합니다.
- **근거:** Slack 토큰 문서로 재구성. 실행하지 않았습니다.

#### Slack 이름 보기 권한 추가

2026-12-20 추가. 설정 화면은 Slack에 물어서 멤버와 채널을 `이름(ID)`로 보여 줍니다. 봇에는 `chat:write` 외에 읽기 권한 세 개가 필요합니다. 없으면 ID만 보이고, 빠진 권한을 알려 주는 노란 안내가 나옵니다.

- **화면:** `https://api.slack.com/apps` → OpsFlow 앱 → **OAuth & Permissions**.
- **할 일:**
  1. **Scopes** → **Bot Token Scopes** → **Add an OAuth Scope**: `users:read`, `channels:read`, `groups:read`(고객사 채널이 비공개일 때만 필요).
  2. 노란 띠 *reinstall your app* → **Reinstall to Workspace** → **허용**. 워크스페이스 관리자 승인이 필요할 수 있습니다.
  3. **Bot User OAuth Token** 앞 몇 글자를 `.env`의 `OPSFLOW_SLACK_BOT_TOKEN`과 비교합니다. 보통 그대로입니다.
- **성공 시:** **Bot Token Scopes**에 `chat:write`와 새 권한이 보입니다. 설정 화면에서 ID 옆에 이름이 보입니다. 실패한 조회는 1분, 이름은 10분 동안 기억하므로 1분 뒤 새로 고칩니다.
- **실패 시 확인:** 토큰이 바뀜: 「Slack 봇 토큰 교체」의 3, 4를 합니다. 비공개 채널만 ID로 보임: `groups:read`를 넣고 봇이 채널에 있는지 확인합니다. 노란 안내가 계속 보임: 앱을 다시 설치하지 않았습니다.
- **근거:** Slack `users.info`, `conversations.info` 문서로 재구성. 가짜 Slack 서버로 로컬 확인.

#### OCI Generative AI 키 교체

- **빈틈:** 키를 어디서 발급했는지와 만료일이 기록되어 있지 않습니다([Phase 3](phases/phase-3.md#38-n8n-자격-증명-만들기)). 다음 발급 때 둘 다 적습니다.
- **할 일:** 옛 키를 발급한 OCI 콘솔에서 새 키를 발급 → n8n → **Credentials** → `opsflow-genai-api-key`(*Bearer Auth*) → **Token** 교체 → **Save** → 접수 웹에서 가상 초안을 요청합니다.
- **성공 시:** 초안이 나오고 `OCI GenAI - 초안 생성`에 401이 없습니다.

#### Webhook 키 교체

- **화면:** `<PILOT_DIR>`의 VM 셸(접수 키는 n8n도).
- **할 일(관리자 키. 5F.3부터 nginx와 `backend`만 씀. 접수 키는 `INTAKE`로 바꾸고 n8n 자격 증명 `opsflow-frontendhook-key`의 **Value**도 바꿈):**

  ```bash
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo sed -i "s/^OPSFLOW_BACKEND_KEY=.*/OPSFLOW_BACKEND_KEY=$(openssl rand -hex 32)/" .env
  sudo grep -c '^OPSFLOW_BACKEND_KEY=' .env
  ```

  그다음 두 컨테이너가 새 값을 읽도록 다시 만듭니다: `sudo docker compose up -d frontend backend`(`restart`는 옛 값을 유지).
- **성공 시:** 설정 화면이 열립니다.
- **실패 시 확인:** 설정 화면이 *확인하지 못함 (HTTP 403)*: 두 컨테이너 중 하나를 다시 만들지 않고 restart만 했습니다.

#### 관리자 DB 비밀번호 변경

새 값을 `.env`에 쓴 뒤 [5F.2.1](phases/phase-5f.md#5f21-env에-키-추가와-db-계정-만들기)의 `printf … | psql` 방식으로 `ALTER ROLE opsflow_backend PASSWORD '%s';`를 실행합니다. 그다음 `sudo docker compose up -d backend`를 실행하고 설정 화면을 새로 고칩니다.

### 정기 확인

#### 영업일마다 확인할 것

- **화면:** Slack, 그다음 설정 화면.
- **확인:** 09:00에 고객사 채널마다 아침 브리핑이 왔고, 14:00에 그 아래 업무 중 확인 답글이 달렸습니다. **고객사 연결**에 예상하지 못한 *채널 없음*·*Jira에 없음*이 없습니다(채널이 있어야 할 고객사면 「신규 고객사 등록」). 브리핑이 안 왔으면 「아침 브리핑이 오지 않음」.

#### 매달 확인할 것

- 백업을 만들고 확인합니다([복원 시험](phase-2-restore-drill.md#한국어) 1절). 승인된 곳에만 둡니다. VM 밖의 암호화 사본은 아직 없습니다.
- 위 인증 정보 표를 달력과 맞춰 봅니다.
- **변경 기록**에서 아무도 기억하지 못하는 변경이 없는지 봅니다.

### 문제가 생겼을 때

#### 아침 브리핑이 오지 않음

이 순서로 확인합니다.

1. 주말이거나 **휴무일**(「휴무일 추가」)? 그러면 오지 않는 게 맞습니다.
2. 고객사가 *연결됨*(꺼짐·채널 없음이 아님)이고 테스트 메시지가 되나(「신규 고객사 등록」의 5)?
3. 오늘 실행 기록을 봅니다(「실행 기록 보기」). 09:00 실행이 없으면 n8n `opsflow-followup-alert`가 Publish되지 않았거나 n8n이 멈췄습니다(`sudo docker compose ps`). `failed`가 `0`보다 크면 `detail`에 고객사와 Slack 오류가 나옵니다.
4. 실패 없이 아무것도 안 올라왔다면 규칙에 맞는 열린 이슈가 없었습니다.

#### 테스트 메시지가 실패할 때

| 오류 | 뜻 | 조치 |
| --- | --- | --- |
| `not_in_channel` | 봇이 채널에 없음 | 채널에서 `/invite @OpsFlow` |
| `channel_not_found` | ID가 틀렸거나 봇 없는 비공개 채널 | ID를 다시 복사, 봇 초대 |
| `is_archived` | 보관된 채널 | 다른 채널 사용 |
| `invalid_auth` | Slack 토큰이 틀렸거나 폐기됨 | 「Slack 봇 토큰 교체」 |

#### 실행 기록 보기

설정 화면에는 더 이상 실행 기록을 보이지 않습니다(2026-12-20 소유자 결정). 09:00 브리핑과 14:00 확인은 계속 DB 표 `alert_run`과 n8n에 남습니다.

- **n8n:** 브라우저 `http://localhost:5678` → **Overview** → `opsflow-followup-alert`(09:00) 또는 `opsflow-followup-checkpoint`(14:00) → **Executions**. 빨간 실행을 열면 실패한 노드와 오류가 보입니다.
- **DB(`psql`, 「OpsFlow 열기」):**

  ```sql
  SELECT started_at AT TIME ZONE 'Asia/Seoul' AS kst, candidates, sent, unmapped, failed,
         CASE WHEN detail ? 'replies' OR detail ? 'skip_reason' THEN '14:00 check' ELSE 'briefing' END AS kind
    FROM alert_run ORDER BY started_at DESC LIMIT 10;
  SELECT detail->'failed' AS failed, detail->'unmapped' AS unmapped
    FROM alert_run WHERE failed > 0 OR unmapped > 0 ORDER BY started_at DESC LIMIT 5;
  ```

- **성공 시:** 오늘 09:00 무렵 실행이 있고(14:00 뒤에는 14:00 무렵도), `failed`가 `0`.
- **실패 시 확인:** 오늘 줄이 없으면 「아침 브리핑이 오지 않음」의 3. `unmapped`가 `0`보다 크면 열린 이슈가 있는 고객사에 채널이 없습니다(「신규 고객사 등록」).

### 알려진 빈틈(2026-12-22 검토)

- 09:00 브리핑이나 14:00 확인이 실패해도 자동으로 알려 주지 않습니다. 「영업일마다 확인할 것」과 「실행 기록 보기」로 확인합니다. 운영 채널 알림([5F.8](phases/phase-5f.md#한국어))은 있지만 선택이고 꺼 둡니다(2026-12-20 소유자 결정).
- PoC용 OCI Generative AI 키는 2026-12-21에 `opsflow-genai-key`로 바꿨습니다(키 두 개의 만료일은 2027-06-30, 2027-12-31). 옛 키 비활성화는 아직 확인하지 않았습니다([Phase 5I의 5I.0](phases/phase-5i.md#5i0-genai-api-키-바꾸기)).
- 운영 VM에서 아직 확인하지 않은 것: 2026-12-22 규칙으로 도는 14:00 실행, 유사 이슈 댓글 켜기(5I.9), JSM 중복 거절과 첨부(5H.4, 5H.6, 5H.7), 참여자 필드(5A.5b).
- SSO(5G.5) 전까지 로그인 비밀번호를 VM에서 손으로 관리합니다.
- VM 밖 암호화 백업, 메일 기록·AI 판단·실행 기록의 보존·삭제 규칙 없음(PR-04 승인 필요).
- 두 번째 엔지니어 접근 미검증([Phase 3의 3.9](phases/phase-3.md#39-두-번째-엔지니어-접근-확인-미검증)).
- PoC(2026-12-21부터): 실제 고객 메일과 요청은 요구사항 PR-04 대상입니다. PoC 전이나 함께 승인(누가, 어느 고객사, 처리 리전, 보존, 열람 권한)을 기록합니다. 이 가이드는 그 승인이 아닙니다.
- 등록 API가 2J·3J([Phase 5H의 5H.4](phases/phase-5h.md#5h4-등록-api가-jsm을-받게-하기))를 쓰기 전에 등록한 JSM 요청은 기록이 없어 목록에서 흐리게 표시되지 않습니다. 예전 요청을 다시 등록하기 전에 Jira를 확인합니다.

---

- [Jira Cloud: edit a custom field's options](https://support.atlassian.com/jira-cloud-administration/docs/edit-a-custom-fields-options/)
- [Slack: find a member ID](https://slack.com/help/articles/360003827751-Create-a-link-to-a-members-profile), [find a channel ID](https://slack.com/help/articles/221769328-Locate-your-Slack-URL-or-ID)
- [Slack API: auth.revoke](https://api.slack.com/methods/auth.revoke), [token types](https://api.slack.com/authentication/token-types), [token rotation](https://api.slack.com/authentication/rotation)
- [Atlassian: manage service account API tokens](https://support.atlassian.com/user-management/docs/manage-api-tokens-for-service-accounts/)
- [Docker Compose: `up` recreates containers when the environment changes](https://docs.docker.com/reference/cli/docker/compose/up/)
- [nginx: ngx_http_auth_basic_module](https://nginx.org/en/docs/http/ngx_http_auth_basic_module.html)
- [PostgreSQL: pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html)
