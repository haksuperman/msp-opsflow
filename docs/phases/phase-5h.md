# Phase 5H guide: register a request from its JSM key

[English](#phase-5h-guide-register-a-request-from-its-jsm-key) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Status (2026-12-22):** in operation on the operations VM; duplicate refusal and attachments not yet confirmed there.
- **Built and checked locally (2026-12-20):** the backend reads a JSM request on the same Jira site; the intake page has a new route **OCI-HelpCenter (JSM)**, second after **메일**; the submit API refuses a JSM request that already has an internal issue and links the JSM request at the top of the new issue's description. Checked with a local PostgreSQL 16, a fake Jira and synthetic requests only.
- **Built and checked locally (2026-12-20, list):** at the owner's request the route shows the JSM project's requests of the last 30 days (newest first, up to 50) and the engineer ticks the one to register. Requests that already have an internal issue are greyed out with that issue's key. Typing a key stays as a fallback for older requests (**목록에 없으면 요청 번호로 불러오기**). Checked with the fake Jira and the intake web's mock mode. The status badge is coloured by Jira's status category: grey for to-do (for example *요청 접수*), blue for in progress, green for done (2026-12-21, checked in mock mode). A header row names the columns (요청 번호, 조직, 제목 · 보고자 · 요청일, 상태) and stays on top while scrolling. Rows use a smaller font so about nine fit before the list scrolls. Each row shows the request's JSM organisation in its own column (`—` when none); `backend` finds the organisation field by its type in Jira's field list, so no field ID is configured. The intake card now uses the full page width.
- **Changed (2026-12-21):** at the owner's request only the request body the customer first wrote is loaded. Comments (customer-visible or internal) are no longer read; the conversation stays in JSM and the issue links to it.
- **Built and checked locally (2026-12-21, attachments):** at the owner's request the request's attachments are listed under the request card and attached to the new issue after it is created, like a mail's files. `backend` downloads each file from Jira (`GET /api/backend/v1/jsm-attachment`, only files of that request, up to 15MB each) and the page uploads it with the existing attach API. **메신저** and **유선** get a field **첨부파일 (선택)** to add files by hand (up to 20, 15MB each), uploaded the same way; they are not sent to the AI draft. Checked with the fake Jira and the intake web's mock mode.
- **On the operations VM (2026-12-21, owner's screens):** the list of recent requests loads from the JSM project and a request was registered. The submit API there did not yet use 2J and 3J: `jsm_request` was empty, so the same request could be registered twice. Applying 5H.4 fixes this; requests registered before it are not recorded.
- **Changed (2026-12-21, initial attachments only):** at the owner's request only the files the customer attached when the request was created are copied. Jira's issue `attachment` list also holds files added later with comments (progress updates), so `backend` keeps only files whose `created` time is at most 60 seconds after the request's `created` time; files without a readable time are left out. The request card says how many later files were left out (*댓글 등 나중에 올린 첨부 N개는 옮기지 않음*), and the download route refuses them too. Checked with the fake Jira (files 2 seconds and 1 hour after creation, a file without a time) and unit tests; step 5H.7.
- **Not verified:** the duplicate refusal and the attachments (5H.6, 5H.7) on the operations VM, including whether a real JSM request's first files fall inside the 60-second window.
- **Real customer requests:** a JSM request carries real customer data, so it falls under requirement PR-04 (approval, processing region, retention, access). Tests use a request with made-up content.
- **Decided (owner, 2026-12-20):** an engineer picks the JSM request from the list (or enters its key); nothing is copied automatically from JSM (PX-04: JSM is an input source only). OpsFlow only reads JSM and never writes to it.

## Before you start

- Phase 5A (intake web and submit API) and Phase 5F stage 5F.3 (backend `backend`) are running.
- The JSM project is on the **same Atlassian site** as the internal Jira space. Another site needs a second token and is not covered here.
- The settings page has the Jira address (5F.5), so the issue gets a clickable link. Without it only the key is written.

## How it works

`intake web: JSM` → `GET /api/backend/v1/jsm-requests` → `backend` searches the JSM projects in `OPSFLOW_JSM_PROJECT_KEYS` (`created >= -30d`, newest first, 50) and marks keys already in `jsm_request` → the engineer ticks one request → `GET /api/backend/v1/jsm-request?key=` → `backend` reads the issue with the `opsflow-bot` token (summary, reporter and the description the customer first wrote; comments and internal notes are left out) and lists the attachments added when the request was created (files added later with comments are left out) → the text fills **상세 내용** → the usual draft and review → `opsflow-intake-submit-api` claims the JSM key in `jsm_request` together with the intake ID → Jira issue with `JSM 요청: <link>` on top → the page fetches each attachment through `GET /api/backend/v1/jsm-attachment` and uploads it to the issue with `/api/intake/v1/attach`.

## Steps

### 5H.1 Let the service account read the JSM project

- **Where:** Jira (as a Jira admin) → the JSM project → **Project settings** → **Permissions**.
- **Do:** check that **Browse projects** is granted to a group or role that the account of the backend token (`OPSFLOW_JIRA_API_TOKEN` in `.env`, normally `opsflow-bot`) belongs to. If not, ask the Jira admin to add it. `opsflow-bot` does not need a JSM agent license: a user of another Jira product can view requests as a collaborator.
- **Success:** the Jira admin confirms; step 5H.5 then loads a request.
- **If it fails:** step 5H.5 shows *OpsFlow 계정이 이 JSM 요청을 볼 수 없습니다* or *찾지 못했습니다*: the permission is missing, or the scoped token lacks `read:jira-work`.

> **Placeholder** `<JSM_PROJECT_KEY>`: the key of the JSM project, the letters before the number in a request key (for example `HELP` in `HELP-123`). Shown in the JSM project's **Project settings → Details**.

### 5H.2 Add the JSM option to the channel field

- **Where:** Jira → **Settings (gear) → Work items → Fields** → the field `소통 채널` → **Contexts and default value** → the context used by the internal space → **Edit options**.
- **Do:** add the option `OCI-HelpCenter (JSM)` and save.
- **Success:** the option list shows `메일`, `메신저`, `유선`, `OCI-HelpCenter (JSM)`.
- **If it fails:** without it, registering from JSM fails in `Code - Jira 등록 데이터 구성` with *Jira 선택지를 하나로 확인하지 못했습니다: 소통 채널 / OCI-HelpCenter (JSM)*.

### 5H.3 Update the database, the backend and the intake web

- **Where:** VM shell.
- **Do:** paste the block. It applies migration 0011, adds `OPSFLOW_JSM_PROJECT_KEYS` to `.env` (type the JSM project keys, for example `HELP`), rebuilds `backend` and copies the nginx and intake web files.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0011_jsm_intake.sql
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -p 'JSM project keys (comma separated): ' k
  sudo sed -i '/^OPSFLOW_JSM_PROJECT_KEYS=/d' .env
  printf 'OPSFLOW_JSM_PROJECT_KEYS=%s\n' "$k" | sudo tee -a .env >/dev/null; unset k
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo docker compose up -d --build backend
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 5; sudo docker compose ps backend frontend
  sudo docker compose exec -T backend printenv OPSFLOW_JSM_PROJECT_KEYS
  curl -s -o /dev/null -w 'jsm without sign-in %{http_code}\n' 'http://<OPSFLOW_WEB_BIND>:8080/api/backend/v1/jsm-request?key=<JSM_PROJECT_KEY>-1'
  curl -s -o /dev/null -w 'jsm list without sign-in %{http_code}\n' 'http://<OPSFLOW_WEB_BIND>:8080/api/backend/v1/jsm-requests'
  ```

- **Success:** the migration prints `BEGIN`, `CREATE TABLE`, `CREATE INDEX`, `GRANT`, `COMMIT` (on a database that already has 0011 it stops at `already exists`, which is fine); both containers are `Up`; `printenv` shows the keys you typed; the last two lines are `jsm without sign-in 401` and `jsm list without sign-in 401`.
- **If it fails:** `relation "alert_setting" does not exist`: run 0001 to 0010 first. `jsm without sign-in 404` or `jsm list without sign-in 404`: the template was not copied. `frontend` restarting: copy the override and the template again, they belong together.

> **Placeholder** `<OPS_DIR>`: the Compose folder (`~/opsflow-pilot` on the pilot). `<OPSFLOW_WEB_BIND>`: the address nginx listens on, `127.0.0.1` on the pilot or the VM private IP on the operations VM (Phase 7.9).

### 5H.4 Accept JSM in the submit API

- **Where:** n8n → `opsflow-intake-submit-api`.
- **Do:**
  1. `Code - 등록 요청 검증`: replace the code with [`code-submit-validate.js`](../../workflows/opsflow-intake-submit-api/code-submit-validate.js).
  2. `Code - Jira 등록 데이터 구성`: replace the code with [`code-jira-payload.js`](../../workflows/opsflow-intake-submit-api/code-jira-payload.js) and put back the values you set in 5A.5 (`<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`, `<CF_*>`).
  3. `Postgres - 접수 ID 선점`: **Query** = section **2J)** of [`jira-submission-guard.sql`](../../workflows/opsflow-intake-submit-api/jira-submission-guard.sql); **Query Parameters** (Expression):

     ```text
     {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $('Code - 등록 요청 검증').first().json.mail_message_key, $('Code - 등록 요청 검증').first().json.mail_sender, $('Code - 등록 요청 검증').first().json.mail_sent_at, $('Code - 등록 요청 검증').first().json.mail_subject_norm, $('Code - 등록 요청 검증').first().json.customer, $('Code - 등록 요청 검증').first().json.mail_references_json, $('Code - 등록 요청 검증').first().json.mail_quotes_json, $('Code - 등록 요청 검증').first().json.jsm_key ] }}
     ```

  4. `Postgres - Jira 키 저장`: **Query** = section **3J)** of the same file. Leave the parameters.
  5. `Respond - 중복 접수`: **Response Body** (Expression):

     ```text
     {{ JSON.stringify({ status: "duplicate", intake_id: $('Code - 등록 요청 검증').first().json.intake_id, mail_duplicate: $json.mail_duplicate === true, mail_linked: $json.mail_linked === true, jsm_duplicate: $json.jsm_duplicate === true, jira_key: $json.mail_jira_key ?? $json.jsm_jira_key ?? $json.guard_jira_key ?? null }) }}
     ```

  6. **Publish**: check the last version in the Publish timeline and raise the minor number, for example **Version name** `v1.4.0 - JSM 요청 접수 추가`, **Describe changes** `등록 요청 검증·Jira 등록 데이터 구성 코드 교체, 접수 ID 선점 2J·Jira 키 저장 3J, 중복 응답에 jsm_duplicate 추가`.
- **Success:** a pasted messenger request still returns `created`.
- **If it fails:** `relation "jsm_request" does not exist`: 5H.3 was skipped. `could not determine data type of parameter $9`: the parameters are not in Expression mode or the last item is missing.

### 5H.5 Register a test request from JSM

- **Where:** JSM portal, then the browser at `<OPSFLOW_URL>`.
- **Do:**
  1. In JSM create a test request with made-up content (no real customer data), and add one comment visible to the customer.
  2. In OpsFlow pick **OCI-HelpCenter (JSM)**. The list **OCI-HelpCenter (JSM) 최근 요청** appears. Tick the test request.
  3. Make the draft, check it, press **Jira에 등록**.
  4. Press **새 요청 접수**, pick **OCI-HelpCenter (JSM)** and look at the same request in the list.
- **Success:** step 2 lists the test request with its key, title, requester, time (KST) and JSM status; ticking it shows the request card and fills **상세 내용** with the request body only, without the comment. Step 3 creates an issue whose description starts with `OCI-HelpCenter (JSM) 요청:` and a link to the request. In step 4 the request is greyed out with `등록됨 <INTERNAL_ISSUE_KEY>` and cannot be ticked.
- **If it fails:** the list is empty although the request exists: it is older than 30 days (use **목록에 없으면 요청 번호로 불러오기**) or 5H.1 is missing. *목록을 불러오지 못했습니다(HTTP 502)*: `sudo docker compose logs --tail 20 backend` and 5H.1. *OpsFlow에서 불러오도록 정한 JSM 프로젝트가 아닙니다* (key typed by hand): the key's project is not in `OPSFLOW_JSM_PROJECT_KEYS`. *JSM 스페이스가 아직 연결되지 않았습니다*: the variable is empty. *볼 수 없습니다* or *찾지 못했습니다*: 5H.1. The issue shows only the key, not a link: the Jira address is empty on the settings page.

> **Placeholder** `<OPSFLOW_URL>`: the OpsFlow address (pilot: `http://localhost:8080` through the SSH forward; operations: the gateway address of Phase 7). `<INTERNAL_ISSUE_KEY>`: the key of the issue created in step 3.

### 5H.6 Copy attachments and add files by hand (2026-12-21)

- **Where:** VM shell, then the browser at `<OPSFLOW_URL>`.
- **Do:**
  1. Paste the block. It rebuilds `backend` and copies the nginx template and the intake web files. No n8n change is needed: the files go through the existing attach API.
  2. In JSM add a small made-up file (for example a text file) to the test request.
  3. In OpsFlow pick **OCI-HelpCenter (JSM)**, tick the test request, make the draft and press **Jira에 등록**.
  4. Press **새 요청 접수**, pick **메신저**, paste made-up text, add one small file under **첨부파일 (선택)**, make the draft and register.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 5; sudo docker compose ps backend frontend
  curl -s -o /dev/null -w 'attachment without sign-in %{http_code}\n' 'http://<OPSFLOW_WEB_BIND>:8080/api/backend/v1/jsm-attachment?key=<JSM_PROJECT_KEY>-1&id=1'
  ```

- **Success:** both containers are `Up` and the last line is `attachment without sign-in 401`. In step 3 the card shows the file with the tag `JSM 첨부`, and after registering the result screen says the file was attached; the issue in Jira has it. In step 4 the result screen says the file was attached.
- **If it fails:** `attachment without sign-in 404`: the template was not copied or `frontend` was not recreated. Shift+Reload the page if the new field is missing. A file marked *실패 · JSM에서 내려받지 못함*: `sudo docker compose logs --tail 20 backend` (a 403 from Jira means the service account cannot see the attachment, 5H.1). A file marked *15MB 초과*: attach it in Jira by hand.

### 5H.7 Copy only the files of the first request (2026-12-21)

- **Where:** JSM (customer portal or agent view), the VM shell, then the browser at `<OPSFLOW_URL>`.
- **Do:**
  1. In JSM create a test request with made-up text and one small made-up file (for example `first.txt`).
  2. A few minutes later add a comment to that request with another made-up file (for example `later.txt`).
  3. On the VM paste the block. It rebuilds `backend` and copies the intake web files. n8n and nginx do not change.
  4. In OpsFlow pick **OCI-HelpCenter (JSM)**, press **목록 새로 고침** (Shift+Reload first if the page was open) and tick the test request.
  5. Make the draft and press **Jira에 등록**.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sleep 5; sudo docker compose ps backend
  ```

- **Success:** `backend` is `Up`. In step 4 the card lists only `first.txt` under *Jira에 올릴 파일 1개 (고객이 처음 요청할 때 올린 첨부)* and the card note ends with *댓글 등 나중에 올린 첨부 1개는 옮기지 않음(JSM에서 확인)*. After step 5 the new Jira issue has only `first.txt`.
- **If it fails:** both files listed: `backend` was not rebuilt (`sudo docker compose ps backend` shows when it was created). `first.txt` also missing and the note counts 2: the file was attached more than 60 seconds after the request was created (for example added by editing the request); open the request's **History** in JSM to compare the times, and attach it in Jira by hand.

## Exit check

- A test JSM request becomes one internal issue with a link back; the list then shows it as registered and loading it by key is refused; internal notes never reach the draft.
- Results are recorded in the rollout plan before any real request is loaded.

## Notes

- The text from JSM goes to the AI draft like any pasted text. Remove passwords, keys and personal data before **초안 만들기**.
- If an issue create fails after the claim, the JSM row stays without a Jira key the list shows it as `등록 시도됨`, and loading that key says the result is unconfirmed. Search Jira for the JSM key (it is on the first line of the description); if there is no issue, free the key:
  `sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "DELETE FROM jsm_request WHERE jsm_key = '<JSM_REQUEST_KEY>' AND jira_key IS NULL;"` (`<JSM_REQUEST_KEY>`: the request key, for example `HELP-123`).

## 한국어

### 상태와 범위

- **상태 (2026-12-22):** 운영 VM에서 운영 중. 중복 거절과 첨부는 운영 VM 확인 전입니다.
- **로컬 구축·확인(2026-12-20):** 백엔드가 같은 Jira 사이트의 JSM 요청을 읽습니다. 접수 웹에 새 경로 **OCI-HelpCenter (JSM)**이 메일 다음 두 번째에 생겼습니다. 등록 API는 내부 이슈가 이미 있는 JSM 요청을 거절하고, 새 이슈 설명 맨 위에 JSM 요청 링크를 남깁니다. 로컬 PostgreSQL 16, 가짜 Jira, 가상 요청으로만 확인했습니다.
- **로컬 구축·확인(2026-12-20, 목록):** 소유자 요청으로 이 경로를 고르면 JSM 프로젝트의 최근 30일 요청(최신순, 최대 50건)이 목록으로 나오고, 엔지니어가 등록할 요청 하나를 체크합니다. 이미 내부 이슈가 있는 요청은 흐리게 보이고 그 이슈 키가 붙습니다. 더 오래된 요청을 위해 번호 입력(**목록에 없으면 요청 번호로 불러오기**)은 예비로 남겼습니다. 가짜 Jira와 접수 웹 모의 모드로 확인했습니다. 상태 배지는 Jira 상태 범주에 따라 색이 다릅니다. 할 일(예: *요청 접수*)은 회색, 진행 중은 파란색, 완료(예: *해결됨*)는 초록색입니다(2026-12-21, 모의 모드로 확인). 목록 위에 열 이름(요청 번호, 조직, 제목 · 보고자 · 요청일, 상태)이 있고 스크롤해도 남습니다. 한 단계 작은 글꼴로 스크롤 없이 약 9건이 보입니다. 각 줄에는 요청의 JSM 조직이 별도 열로 보입니다(없으면 `—`). `backend`가 Jira 필드 목록에서 조직 필드를 형식으로 찾으므로 필드 ID를 따로 설정하지 않습니다. 접수 카드는 화면 너비를 모두 씁니다.
- **변경(2026-12-21):** 소유자 요청으로 고객이 처음 쓴 요청 본문만 불러옵니다. 댓글(고객에게 보이는 댓글, 내부 메모 모두)은 읽지 않습니다. 대화는 JSM에 남아 있고 이슈에 그 링크가 붙습니다.
- **로컬 구축·확인(2026-12-21, 첨부파일):** 소유자 요청으로 요청의 첨부파일이 요청 카드 아래 목록으로 보이고, 메일 파일처럼 새 이슈를 만든 뒤 그 이슈에 첨부됩니다. `backend`가 Jira에서 파일을 내려받고(`GET /api/backend/v1/jsm-attachment`, 그 요청의 파일만, 파일당 15MB까지) 화면이 기존 첨부 API로 올립니다. **메신저**와 **유선**에는 파일을 직접 올리는 **첨부파일 (선택)** 칸이 생겼습니다(최대 20개, 파일당 15MB). 같은 방법으로 올라가며 AI 초안에는 넣지 않습니다. 가짜 Jira와 접수 웹 모의 모드로 확인했습니다.
- **운영 VM(2026-12-21, 소유자 화면):** JSM 프로젝트의 최근 요청 목록이 나오고 요청 하나를 등록했습니다. 그때 등록 API는 아직 2J·3J를 쓰지 않아 `jsm_request`가 비어 있었고, 같은 요청을 두 번 등록할 수 있었습니다. 5H.4를 적용하면 막히며, 그 전에 등록한 요청은 기록되지 않습니다.
- **변경(2026-12-21, 처음 첨부만):** 소유자 요청으로 고객이 요청을 처음 만들 때 올린 파일만 옮깁니다. Jira 이슈의 `attachment` 목록에는 나중에 댓글로 올린 파일(진행 상황)도 함께 오므로, `backend`는 첨부 시각(`created`)이 요청 생성 시각에서 60초 안인 파일만 남깁니다. 시각을 읽지 못한 파일은 뺍니다. 요청 카드에 뺀 파일 수(*댓글 등 나중에 올린 첨부 N개는 옮기지 않음*)가 보이고, 내려받기 경로도 그 파일은 거절합니다. 가짜 Jira(생성 2초 뒤, 1시간 뒤, 시각 없는 파일)와 단위 테스트로 확인했습니다. 5H.7 단계.
- **미검증:** 운영 VM에서 중복 거절과 첨부파일(5H.6, 5H.7). 실제 JSM 요청의 처음 첨부가 60초 안에 들어오는지 포함.
- **실제 고객 요청:** JSM 요청에는 실제 고객 정보가 있으므로 요구사항 PR-04(승인, 처리 리전, 보존, 열람 권한) 대상입니다. 시험은 내용을 지어낸 요청으로 합니다.
- **결정(소유자, 2026-12-20):** 엔지니어가 목록에서 JSM 요청을 골라(또는 번호를 넣어) 가져옵니다. JSM에서 자동으로 복제하지 않습니다(PX-04: JSM은 입력 전용). OpsFlow는 JSM을 읽기만 하고 쓰지 않습니다.

### 시작 전에

- Phase 5A(접수 웹, 등록 API)와 Phase 5F의 5F.3(백엔드 `backend`)가 동작하고 있어야 합니다.
- JSM 프로젝트가 내부 Jira 스페이스와 **같은 Atlassian 사이트**에 있어야 합니다. 다른 사이트면 토큰이 하나 더 필요하고 이 가이드 범위 밖입니다.
- 설정 화면에 Jira 주소(5F.5)가 있어야 이슈에 누를 수 있는 링크가 생깁니다. 없으면 요청 번호만 적힙니다.

### 동작 흐름

`접수 웹: JSM` → `GET /api/backend/v1/jsm-requests` → `backend`가 `OPSFLOW_JSM_PROJECT_KEYS`의 JSM 프로젝트에서 최근 요청을 검색(`created >= -30d`, 최신순, 50건)하고 `jsm_request`에 이미 있는 번호를 표시 → 엔지니어가 요청 하나를 체크 → `GET /api/backend/v1/jsm-request?key=` → `backend`가 `opsflow-bot` 토큰으로 요청을 읽음(제목, 요청자, 고객이 처음 쓴 본문. 댓글과 내부 메모는 뺌)과 요청을 만들 때 올린 첨부파일 목록을 읽음(댓글로 나중에 올린 파일은 뺌) → **상세 내용** 칸에 채움 → 평소처럼 초안·검토 → `opsflow-intake-submit-api`가 접수 ID와 함께 `jsm_request`에 요청 번호를 선점 → 설명 맨 위에 `JSM 요청: <링크>`가 있는 Jira 이슈 → 화면이 `GET /api/backend/v1/jsm-attachment`로 첨부파일을 받아 `/api/intake/v1/attach`로 그 이슈에 올림.

### 단계

#### 5H.1 서비스 계정이 JSM 프로젝트를 볼 수 있게 하기

- **화면:** Jira(관리자 계정) → JSM 프로젝트 → **프로젝트 설정** → **권한**.
- **할 일:** **프로젝트 찾아보기(Browse projects)** 권한이 백엔드 토큰(`.env`의 `OPSFLOW_JIRA_API_TOKEN`, 보통 `opsflow-bot`)의 계정이 속한 그룹이나 역할에 있는지 확인합니다. 없으면 Jira 관리자에게 추가를 요청합니다. `opsflow-bot`에 JSM 에이전트 라이선스는 필요 없습니다. 다른 Jira 제품 사용자는 협업자로 요청을 볼 수 있습니다.
- **성공 시:** Jira 관리자가 권한을 확인해 줍니다. 5H.5에서 요청을 불러올 수 있습니다.
- **실패 시 확인:** 5H.5에서 *OpsFlow 계정이 이 JSM 요청을 볼 수 없습니다*나 *찾지 못했습니다*가 나오면 이 권한이 없거나, 범위 지정 토큰에 `read:jira-work`가 없는 것입니다.

> **참고** `<JSM_PROJECT_KEY>`: JSM 프로젝트 키. 요청 번호에서 숫자 앞 글자입니다(예: `HELP-123`의 `HELP`). JSM 프로젝트 **프로젝트 설정 → 세부 정보**에서 확인합니다.

#### 5H.2 소통 채널 필드에 JSM 선택지 추가

- **화면:** Jira → **설정(톱니바퀴) → 업무 항목 → 필드** → `소통 채널` 필드 → **컨텍스트 및 기본값** → 내부 스페이스가 쓰는 컨텍스트 → **옵션 편집**.
- **할 일:** 선택지 `OCI-HelpCenter (JSM)`을 추가하고 저장합니다.
- **성공 시:** 선택지가 `메일`, `메신저`, `유선`, `OCI-HelpCenter (JSM)`입니다.
- **실패 시 확인:** 이 선택지가 없으면 JSM 접수를 등록할 때 `Code - Jira 등록 데이터 구성`이 *Jira 선택지를 하나로 확인하지 못했습니다: 소통 채널 / OCI-HelpCenter (JSM)*으로 멈춥니다.

#### 5H.3 DB, 백엔드, 접수 웹 갱신

- **화면:** VM 셸.
- **할 일:** 아래를 붙여 넣습니다. 마이그레이션 0011을 적용하고, `.env`에 `OPSFLOW_JSM_PROJECT_KEYS`를 넣고(JSM 프로젝트 키를 입력, 예: `HELP`), `backend`를 다시 빌드하고, nginx와 접수 웹 파일을 복사합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1 < ~/opsflow-repo/db/migrations/0011_jsm_intake.sql
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -p 'JSM project keys (comma separated): ' k
  sudo sed -i '/^OPSFLOW_JSM_PROJECT_KEYS=/d' .env
  printf 'OPSFLOW_JSM_PROJECT_KEYS=%s\n' "$k" | sudo tee -a .env >/dev/null; unset k
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo cp -p compose.override.yaml compose.override.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo docker compose up -d --build backend
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 5; sudo docker compose ps backend frontend
  sudo docker compose exec -T backend printenv OPSFLOW_JSM_PROJECT_KEYS
  curl -s -o /dev/null -w 'jsm without sign-in %{http_code}\n' 'http://<OPSFLOW_WEB_BIND>:8080/api/backend/v1/jsm-request?key=<JSM_PROJECT_KEY>-1'
  curl -s -o /dev/null -w 'jsm list without sign-in %{http_code}\n' 'http://<OPSFLOW_WEB_BIND>:8080/api/backend/v1/jsm-requests'
  ```

- **성공 시:** 마이그레이션이 `BEGIN`, `CREATE TABLE`, `CREATE INDEX`, `GRANT`, `COMMIT`을 출력합니다(이미 0011을 적용한 DB면 `already exists`에서 멈추는데 괜찮습니다). 두 컨테이너가 `Up`이고, `printenv`에 입력한 키가 보이고, 마지막 두 줄이 `jsm without sign-in 401`, `jsm list without sign-in 401`입니다.
- **실패 시 확인:** `relation "alert_setting" does not exist`: 0001~0010을 먼저 적용합니다. `jsm without sign-in 404`나 `jsm list without sign-in 404`: 템플릿이 복사되지 않았습니다. `frontend`가 `Restarting`: override와 템플릿은 한 쌍이므로 둘 다 다시 복사합니다.

> **참고** `<OPS_DIR>`: Compose 폴더(파일럿은 `~/opsflow-pilot`). `<OPSFLOW_WEB_BIND>`: nginx가 받는 주소. 파일럿은 `127.0.0.1`, 운영 VM은 VM 사설 IP(Phase 7의 7.9).

#### 5H.4 등록 API가 JSM을 받게 하기

- **화면:** n8n → `opsflow-intake-submit-api`.
- **할 일:**
  1. `Code - 등록 요청 검증`: 코드를 [`code-submit-validate.js`](../../workflows/opsflow-intake-submit-api/code-submit-validate.js)로 바꿉니다.
  2. `Code - Jira 등록 데이터 구성`: 코드를 [`code-jira-payload.js`](../../workflows/opsflow-intake-submit-api/code-jira-payload.js)로 바꾸고 5A.5에서 넣은 값(`<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`, `<CF_*>`)을 다시 넣습니다.
  3. `Postgres - 접수 ID 선점`: **Query**를 [`jira-submission-guard.sql`](../../workflows/opsflow-intake-submit-api/jira-submission-guard.sql)의 **2J)**로 바꾸고, **Query Parameters**(Expression):

     ```text
     {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $('Code - 등록 요청 검증').first().json.mail_message_key, $('Code - 등록 요청 검증').first().json.mail_sender, $('Code - 등록 요청 검증').first().json.mail_sent_at, $('Code - 등록 요청 검증').first().json.mail_subject_norm, $('Code - 등록 요청 검증').first().json.customer, $('Code - 등록 요청 검증').first().json.mail_references_json, $('Code - 등록 요청 검증').first().json.mail_quotes_json, $('Code - 등록 요청 검증').first().json.jsm_key ] }}
     ```

  4. `Postgres - Jira 키 저장`: **Query**를 같은 파일의 **3J)**로 바꿉니다. 매개변수는 그대로 둡니다.
  5. `Respond - 중복 접수`: **Response Body**(Expression):

     ```text
     {{ JSON.stringify({ status: "duplicate", intake_id: $('Code - 등록 요청 검증').first().json.intake_id, mail_duplicate: $json.mail_duplicate === true, mail_linked: $json.mail_linked === true, jsm_duplicate: $json.jsm_duplicate === true, jira_key: $json.mail_jira_key ?? $json.jsm_jira_key ?? $json.guard_jira_key ?? null }) }}
     ```

  6. **Publish**: Publish 타임라인에서 직전 버전을 확인하고 가운데 숫자를 올립니다. 예: **Version name** `v1.4.0 - JSM 요청 접수 추가`, **Describe changes** `등록 요청 검증·Jira 등록 데이터 구성 코드 교체, 접수 ID 선점 2J·Jira 키 저장 3J, 중복 응답에 jsm_duplicate 추가`.
- **성공 시:** 메신저로 붙여 넣은 요청은 전처럼 `created`가 나옵니다.
- **실패 시 확인:** `relation "jsm_request" does not exist`: 5H.3을 건너뜀. `could not determine data type of parameter $9`: Query Parameters가 Expression 모드가 아니거나 마지막 값이 빠졌습니다.

#### 5H.5 JSM 테스트 요청으로 등록해 보기

- **화면:** JSM 포털, 그다음 브라우저 `<OPSFLOW_URL>`.
- **할 일:**
  1. JSM에 내용을 지어낸 테스트 요청을 만듭니다(실제 고객 정보 없이). 고객에게 보이는 댓글 1개를 남깁니다.
  2. OpsFlow에서 **OCI-HelpCenter (JSM)**을 고릅니다. **OCI-HelpCenter (JSM) 최근 요청** 목록이 나오면 테스트 요청을 체크합니다.
  3. 초안을 만들고 확인한 뒤 **Jira에 등록**을 누릅니다.
  4. **새 요청 접수**를 누르고 **OCI-HelpCenter (JSM)**을 골라 목록에서 같은 요청을 봅니다.
- **성공 시:** 2에서 목록에 테스트 요청이 번호, 제목, 요청자, 시각(KST), JSM 상태와 함께 나오고, 체크하면 요청 카드가 나오고 **상세 내용**에 댓글 없이 요청 본문만 채워집니다. 3에서 설명이 `OCI-HelpCenter (JSM) 요청:`과 요청 링크로 시작하는 이슈가 생깁니다. 4에서 그 요청이 흐리게 `등록됨 <INTERNAL_ISSUE_KEY>`로 보이고 체크할 수 없습니다.
- **실패 시 확인:** 요청이 있는데 목록이 비어 있음: 30일보다 오래됐거나(**목록에 없으면 요청 번호로 불러오기** 사용) 5H.1 권한이 없습니다. *목록을 불러오지 못했습니다(HTTP 502)*: `sudo docker compose logs --tail 20 backend`와 5H.1을 확인합니다. *OpsFlow에서 불러오도록 정한 JSM 프로젝트가 아닙니다*(번호 직접 입력 시): 그 프로젝트가 `OPSFLOW_JSM_PROJECT_KEYS`에 없습니다. *JSM 스페이스가 아직 연결되지 않았습니다*: 값이 비어 있습니다. *볼 수 없습니다*나 *찾지 못했습니다*: 5H.1. 이슈에 링크 없이 번호만 있음: 설정 화면의 Jira 주소가 비어 있습니다.

> **참고** `<OPSFLOW_URL>`: OpsFlow 주소(파일럿은 SSH 포워딩한 `http://localhost:8080`, 운영은 Phase 7의 Gateway 주소). `<INTERNAL_ISSUE_KEY>`: 3에서 만든 내부 이슈 키.

#### 5H.6 첨부파일 옮기기와 직접 올리기 (2026-12-21)

- **화면:** VM 셸, 그다음 브라우저 `<OPSFLOW_URL>`.
- **할 일:**
  1. 아래 블록을 붙여 넣습니다. `backend`를 다시 빌드하고 nginx 템플릿과 접수 웹 파일을 복사합니다. 파일은 기존 첨부 API로 올라가므로 n8n은 바꾸지 않습니다.
  2. JSM 테스트 요청에 지어낸 작은 파일(예: 텍스트 파일)을 첨부합니다.
  3. OpsFlow에서 **OCI-HelpCenter (JSM)**을 고르고 테스트 요청을 체크한 뒤 초안을 만들고 **Jira에 등록**을 누릅니다.
  4. **새 요청 접수**를 누르고 **메신저**를 골라 지어낸 내용을 붙여 넣고, **첨부파일 (선택)**에 작은 파일 하나를 올린 뒤 초안을 만들고 등록합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$(date +%Y%m%d-%H%M)
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 5; sudo docker compose ps backend frontend
  curl -s -o /dev/null -w 'attachment without sign-in %{http_code}\n' 'http://<OPSFLOW_WEB_BIND>:8080/api/backend/v1/jsm-attachment?key=<JSM_PROJECT_KEY>-1&id=1'
  ```

- **성공 시:** 두 컨테이너가 `Up`이고 마지막 줄이 `attachment without sign-in 401`입니다. 3에서 카드 아래에 `JSM 첨부` 표시와 함께 파일이 보이고, 등록 뒤 결과 화면에 첨부했다고 나오며 Jira 이슈에 그 파일이 있습니다. 4에서도 결과 화면에 첨부했다고 나옵니다.
- **실패 시 확인:** `attachment without sign-in 404`: 템플릿을 복사하지 않았거나 `frontend`를 다시 만들지 않았습니다. 새 칸이 안 보이면 Ctrl+Shift+R로 새로고침합니다. 파일에 *실패 · JSM에서 내려받지 못함*: `sudo docker compose logs --tail 20 backend`(Jira가 403이면 서비스 계정이 첨부를 못 봄, 5H.1). 파일에 *15MB 초과*: Jira에서 직접 첨부합니다.

#### 5H.7 처음 요청의 첨부만 옮기기 (2026-12-21)

- **화면:** JSM(고객 포털 또는 상담원 화면), VM 셸, 그다음 브라우저 `<OPSFLOW_URL>`.
- **할 일:**
  1. JSM에서 지어낸 내용과 지어낸 작은 파일 하나(예: `first.txt`)로 테스트 요청을 만듭니다.
  2. 몇 분 뒤 그 요청에 다른 지어낸 파일(예: `later.txt`)을 붙여 댓글을 답니다.
  3. VM에서 아래 블록을 붙여 넣습니다. `backend`를 다시 빌드하고 접수 웹 파일을 복사합니다. n8n과 nginx는 바꾸지 않습니다.
  4. OpsFlow에서 **OCI-HelpCenter (JSM)**을 고르고 **목록 새로 고침**을 누른 뒤(페이지가 열려 있었다면 먼저 Ctrl+Shift+R) 테스트 요청을 체크합니다.
  5. 초안을 만들고 **Jira에 등록**을 누릅니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sleep 5; sudo docker compose ps backend
  ```

- **성공 시:** `backend`가 `Up`입니다. 4에서 카드 아래 *Jira에 올릴 파일 1개 (고객이 처음 요청할 때 올린 첨부)*에 `first.txt`만 보이고, 카드 설명 끝에 *댓글 등 나중에 올린 첨부 1개는 옮기지 않음(JSM에서 확인)*이 붙습니다. 5 뒤 새 Jira 이슈에는 `first.txt`만 있습니다.
- **실패 시 확인:** 두 파일이 다 보이면 `backend`를 다시 빌드하지 않은 것입니다(`sudo docker compose ps backend`의 생성 시각 확인). `first.txt`도 빠지고 2개로 세어지면 그 파일이 요청 생성 60초 뒤에 붙은 것입니다(예: 요청을 수정하며 추가). JSM 요청의 **기록(History)**에서 시각을 비교하고, Jira에서 직접 첨부합니다.

### 완료 확인

- 테스트 JSM 요청이 링크가 있는 내부 이슈 하나가 되고, 그 뒤 목록에서 등록됨으로 보이며 번호로 다시 불러와도 거절되고, 내부 메모는 초안에 들어가지 않습니다.
- 실제 요청을 불러오기 전에 결과를 구축 계획에 기록합니다.

### 참고 사항

- JSM에서 가져온 내용도 붙여넣은 원문처럼 AI 초안에 들어갑니다. **초안 만들기** 전에 비밀번호, 키, 개인정보를 지웁니다.
- 선점 뒤 이슈 생성이 실패하면 JSM 행이 Jira 키 없이 남고, 목록에는 `등록 시도됨`으로 보이고 그 번호를 불러오면 *결과가 확인되지 않았습니다*가 나옵니다. 먼저 Jira에서 JSM 요청 번호(설명 첫 줄에 있음)로 찾고, 이슈가 없으면 번호를 풀어 줍니다:
  `sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "DELETE FROM jsm_request WHERE jsm_key = '<JSM_REQUEST_KEY>' AND jira_key IS NULL;"` (`<JSM_REQUEST_KEY>`: 요청 번호, 예: `HELP-123`).

---

- [Atlassian: Collaborate with other Jira teams on Jira Service Management issues](https://confluence.atlassian.com/display/SECURITY/Collaborate+with+other+Jira+teams+on+Jira+Service+Management+issues)
- [Jira Cloud REST v3: Search for issues using JQL (POST /rest/api/3/search/jql)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/#api-rest-api-3-search-jql-post)
- [Jira Cloud REST v3: Get issue](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-issueidorkey-get), [attachment metadata (`created`)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-attachments/), [comment properties such as `jsdPublic`](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-comments/)
- [Atlassian Document Format](https://developer.atlassian.com/cloud/jira/platform/apis/document/structure/), [inlineCard node](https://developer.atlassian.com/cloud/jira/platform/apis/document/nodes/inlineCard/)
- [Jira Cloud: Edit custom field options](https://support.atlassian.com/jira-cloud-administration/docs/edit-a-custom-fields-options/)
- [PostgreSQL: data-modifying statements in WITH](https://www.postgresql.org/docs/current/queries-with.html#QUERIES-WITH-MODIFYING), [INSERT … ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT)
- [n8n: Postgres node query parameters](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.postgres/)
