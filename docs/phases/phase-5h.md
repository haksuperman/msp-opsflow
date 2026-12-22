# Phase 5H guide: register a request from its JSM key

[English](#phase-5h-guide-register-a-request-from-its-jsm-key) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Status (2026-12-22):** built and in use; the duplicate refusal and the attachments (5H.5, 5H.6) are not yet confirmed with a real JSM project.
- **What it adds:** the intake page route **OCI-HelpCenter (JSM)**. It lists the JSM project's requests of the last 30 days (newest first, up to 50); the engineer ticks one and it becomes the source text of the draft. An older request can be loaded by its key (**목록에 없으면 요청 번호로 불러오기**).
- **What is loaded:** only the request body the customer first wrote. Comments and internal notes stay in JSM, and the new issue links to the request.
- **Attachments:** only files the customer attached when creating the request are copied: a file counts when its `created` time is at most 60 seconds after the request's. The request card says how many later files were left out. Limit 15MB per file. **메신저** and **유선** have a field **첨부파일 (선택)** for up to 20 files; they are not sent to the AI draft.
- **Duplicates:** a request that already has an internal issue is greyed out with that issue's key, and the submit API refuses it.
- **Organisation column:** `backend` finds the JSM organisation field by its type, so no field ID is configured.
- **Read only:** OpsFlow never writes to JSM and copies nothing automatically (PX-04).
- **Real customer requests:** a JSM request carries real customer data, so it falls under requirement PR-04 (approval, processing region, retention, access). Tests use a request with made-up content.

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

### 5H.3 Set the JSM project keys

- **Where:** VM shell in `<OPS_DIR>`.
- **Do:** add `OPSFLOW_JSM_PROJECT_KEYS` to `.env` (type the keys of 5H.1, for example `HELP`) and recreate `backend`. The table `jsm_request`, the pages and the nginx paths are already there from Phases 2 and 5F.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  read -r -p 'JSM project keys (comma separated): ' k
  sudo sed -i '/^OPSFLOW_JSM_PROJECT_KEYS=/d' .env
  printf 'OPSFLOW_JSM_PROJECT_KEYS=%s\n' "$k" | sudo tee -a .env >/dev/null; unset k
  sudo docker compose up -d backend
  sleep 5; sudo docker compose exec -T backend printenv OPSFLOW_JSM_PROJECT_KEYS
  for x in jsm-requests 'jsm-request?key=HELP-1' 'jsm-attachment?key=HELP-1&id=1'; do curl -s -o /dev/null -w "$x without sign-in %{http_code}\n" "http://127.0.0.1:8080/api/backend/v1/$x"; done
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -Atc 'SELECT count(*) FROM jsm_request;'
  ```

- **Success:** `printenv` shows the keys you typed; three lines end with `401`; the last line is `0`.
- **If it fails:** `404`: the nginx template is not the repository version; run [Phase 5F, step 5F.3.3](phase-5f.md#5f33-serve-every-page-from-one-entry) again. `relation "jsm_request" does not exist`: do [Phase 2, step 2.7](phase-2.md#27-create-every-table).
- **Source:** Recorded (2026-12-22, containers built from these files).

> **Placeholder** `<OPS_DIR>`: the folder of the Compose project ([Phase 2, step 2.1](phase-2.md)).

### 5H.4 Accept JSM in the submit API

> **Pasted workflow** If you pasted the submit API in [5A.1b](phase-5a.md#5a1b-paste-the-workflow-quick-way), this step is already done. Go to the next step.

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
- **If it fails:** `relation "jsm_request" does not exist`: do [Phase 2, step 2.7](phase-2.md#27-create-every-table). `could not determine data type of parameter $9`: the parameters are not in Expression mode or the last item is missing.

### 5H.5 Register a test request from JSM

- **Where:** JSM portal, then the browser at `<OPSFLOW_URL>`.
- **Do:**
  1. In JSM create a test request with made-up content (no real customer data), and add one comment visible to the customer.
  2. In OpsFlow pick **OCI-HelpCenter (JSM)**. The list **OCI-HelpCenter (JSM) 최근 요청** appears. Tick the test request.
  3. Make the draft, check it, press **Jira에 등록**.
  4. Press **새 요청 접수**, pick **OCI-HelpCenter (JSM)** and look at the same request in the list.
- **Success:** step 2 lists the test request with its key, title, requester, time (KST) and JSM status; ticking it shows the request card and fills **상세 내용** with the request body only, without the comment. Step 3 creates an issue whose description starts with `OCI-HelpCenter (JSM) 요청:` and a link to the request. In step 4 the request is greyed out with `등록됨 <INTERNAL_ISSUE_KEY>` and cannot be ticked.
- **If it fails:** the list is empty although the request exists: it is older than 30 days (use **목록에 없으면 요청 번호로 불러오기**) or 5H.1 is missing. *목록을 불러오지 못했습니다(HTTP 502)*: `sudo docker compose logs --tail 20 backend` and 5H.1. *OpsFlow에서 불러오도록 정한 JSM 프로젝트가 아닙니다* (key typed by hand): the key's project is not in `OPSFLOW_JSM_PROJECT_KEYS`. *JSM 스페이스가 아직 연결되지 않았습니다*: the variable is empty. *볼 수 없습니다* or *찾지 못했습니다*: 5H.1. The issue shows only the key, not a link: the Jira address is empty on the settings page.

> **Placeholder** `<OPSFLOW_URL>`: the OpsFlow address: `http://localhost:<INTAKE_LOCAL_PORT>` through the SSH forward ([Phase 5F, step 5F.3.5](phase-5f.md#5f35-read-the-settings-page)), or the public address after [Phase 7](phase-7.md). `<INTERNAL_ISSUE_KEY>`: the key of the issue created in step 3.

### 5H.6 Check attachments

- **Where:** JSM, then the browser at `<OPSFLOW_URL>`.
- **Do:**
  1. In JSM create a test request with made-up text and one small made-up file (for example `first.txt`). A few minutes later add a comment with another file (for example `later.txt`).
  2. In OpsFlow pick **OCI-HelpCenter (JSM)**, press **목록 새로 고침**, tick the request, make the draft and press **Jira에 등록**.
  3. Press **새 요청 접수**, pick **메신저**, paste made-up text, add one small file under **첨부파일 (선택)**, make the draft and register.
- **Success:** in sub-step 2 the card lists only `first.txt` under *Jira에 올릴 파일 1개 (고객이 처음 요청할 때 올린 첨부)* and its note ends with *댓글 등 나중에 올린 첨부 1개는 옮기지 않음(JSM에서 확인)*; the new issue has only `first.txt`. In sub-step 3 the result screen says the file was attached.
- **If it fails:** `first.txt` is missing and the note counts 2: the file was attached more than 60 seconds after the request was created; compare the times in the request's **History** and attach it in Jira by hand. *실패 · JSM에서 내려받지 못함*: `sudo docker compose logs --tail 20 backend` (a 403 from Jira means the service account cannot see the attachment, 5H.1). *15MB 초과*: attach it in Jira by hand.
- **Source:** Reconstructed; checked with a stand-in Jira and unit tests.

## Exit check

- A test JSM request becomes one internal issue with a link back; the list then shows it as registered and loading it by key is refused; internal notes never reach the draft.

## Notes

- The text from JSM goes to the AI draft like any pasted text. Remove passwords, keys and personal data before **초안 만들기**.
- If an issue create fails after the claim, the JSM row stays without a Jira key, the list shows it as `등록 시도됨`, and loading that key says the result is unconfirmed. Search Jira for the JSM key (it is on the first line of the description); if there is no issue, free the key:
  `sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c "DELETE FROM jsm_request WHERE jsm_key = '<JSM_REQUEST_KEY>' AND jira_key IS NULL;"` (`<JSM_REQUEST_KEY>`: the request key, for example `HELP-123`).

## 한국어

### 상태와 범위

- **상태 (2026-12-22):** 구축해서 사용 중. 중복 거절과 첨부(5H.5, 5H.6)는 실제 JSM 프로젝트로 확인하기 전입니다.
- **추가하는 것:** 접수 웹의 **OCI-HelpCenter (JSM)** 경로. JSM 프로젝트의 최근 30일 요청(최신순, 최대 50건)이 목록으로 나오고, 엔지니어가 하나를 체크하면 초안의 원문이 됩니다. 더 오래된 요청은 번호로 불러옵니다(**목록에 없으면 요청 번호로 불러오기**).
- **불러오는 것:** 고객이 처음 쓴 요청 본문만입니다. 댓글과 내부 메모는 JSM에 남고, 새 이슈에 요청 링크가 붙습니다.
- **첨부파일:** 고객이 요청을 만들 때 올린 파일만 옮깁니다. 첨부 시각(`created`)이 요청 생성 시각에서 60초 안인 파일입니다. 나중에 올린 파일 수는 요청 카드에 보입니다. 파일당 15MB까지입니다. **메신저**와 **유선**에는 **첨부파일 (선택)** 칸(최대 20개)이 있고, 이 파일은 AI 초안에 넣지 않습니다.
- **중복:** 내부 이슈가 이미 있는 요청은 그 이슈 키와 함께 흐리게 보이고, 등록 API도 거절합니다.
- **조직 열:** `backend`가 JSM 조직 필드를 형식으로 찾으므로 필드 ID를 설정하지 않습니다.
- **읽기만 함:** OpsFlow는 JSM에 쓰지 않고, 자동으로 복제하지 않습니다(PX-04).
- **실제 고객 요청:** JSM 요청에는 실제 고객 정보가 있으므로 요구사항 PR-04(승인, 처리 리전, 보존, 열람 권한) 대상입니다. 시험은 내용을 지어낸 요청으로 합니다.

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

#### 5H.3 JSM 프로젝트 키 넣기

- **화면:** `<OPS_DIR>`의 VM 셸.
- **할 일:** `.env`에 `OPSFLOW_JSM_PROJECT_KEYS`를 넣고(5H.1의 키를 입력, 예: `HELP`) `backend`를 다시 만듭니다. `jsm_request` 테이블, 화면, nginx 경로는 Phase 2와 5F에서 이미 만들었습니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  read -r -p 'JSM project keys (comma separated): ' k
  sudo sed -i '/^OPSFLOW_JSM_PROJECT_KEYS=/d' .env
  printf 'OPSFLOW_JSM_PROJECT_KEYS=%s\n' "$k" | sudo tee -a .env >/dev/null; unset k
  sudo docker compose up -d backend
  sleep 5; sudo docker compose exec -T backend printenv OPSFLOW_JSM_PROJECT_KEYS
  for x in jsm-requests 'jsm-request?key=HELP-1' 'jsm-attachment?key=HELP-1&id=1'; do curl -s -o /dev/null -w "$x without sign-in %{http_code}\n" "http://127.0.0.1:8080/api/backend/v1/$x"; done
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -Atc 'SELECT count(*) FROM jsm_request;'
  ```

- **성공 시:** `printenv`에 입력한 키가 보이고, 세 줄이 `401`로 끝나고, 마지막 줄이 `0`입니다.
- **실패 시 확인:** `404`: nginx 템플릿이 저장소 버전이 아닙니다. [Phase 5F의 5F.3.3](phase-5f.md#5f33-화면을-입구-하나로-띄우기)을 다시 합니다. `relation "jsm_request" does not exist`: [Phase 2의 2.7](phase-2.md#27-테이블-모두-만들기)을 합니다.
- **근거:** 기록됨(2026-12-22, 이 파일들로 띄운 컨테이너).

> **참고** `<OPS_DIR>`: Compose 프로젝트 폴더([Phase 2의 2.1](phase-2.md#한국어)).

#### 5H.4 등록 API가 JSM을 받게 하기

> **붙여 넣었다면** [5A.1b](phase-5a.md#5a1b-워크플로-붙여-넣기-빠른-방법)에서 등록 API를 붙여 넣었다면 이 단계는 이미 되어 있습니다. 다음 단계로 갑니다.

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
- **실패 시 확인:** `relation "jsm_request" does not exist`: [Phase 2의 2.7](phase-2.md#27-테이블-모두-만들기)을 합니다. `could not determine data type of parameter $9`: Query Parameters가 Expression 모드가 아니거나 마지막 값이 빠졌습니다.

#### 5H.5 JSM 테스트 요청으로 등록해 보기

- **화면:** JSM 포털, 그다음 브라우저 `<OPSFLOW_URL>`.
- **할 일:**
  1. JSM에 내용을 지어낸 테스트 요청을 만듭니다(실제 고객 정보 없이). 고객에게 보이는 댓글 1개를 남깁니다.
  2. OpsFlow에서 **OCI-HelpCenter (JSM)**을 고릅니다. **OCI-HelpCenter (JSM) 최근 요청** 목록이 나오면 테스트 요청을 체크합니다.
  3. 초안을 만들고 확인한 뒤 **Jira에 등록**을 누릅니다.
  4. **새 요청 접수**를 누르고 **OCI-HelpCenter (JSM)**을 골라 목록에서 같은 요청을 봅니다.
- **성공 시:** 2에서 목록에 테스트 요청이 번호, 제목, 요청자, 시각(KST), JSM 상태와 함께 나오고, 체크하면 요청 카드가 나오고 **상세 내용**에 댓글 없이 요청 본문만 채워집니다. 3에서 설명이 `OCI-HelpCenter (JSM) 요청:`과 요청 링크로 시작하는 이슈가 생깁니다. 4에서 그 요청이 흐리게 `등록됨 <INTERNAL_ISSUE_KEY>`로 보이고 체크할 수 없습니다.
- **실패 시 확인:** 요청이 있는데 목록이 비어 있음: 30일보다 오래됐거나(**목록에 없으면 요청 번호로 불러오기** 사용) 5H.1 권한이 없습니다. *목록을 불러오지 못했습니다(HTTP 502)*: `sudo docker compose logs --tail 20 backend`와 5H.1을 확인합니다. *OpsFlow에서 불러오도록 정한 JSM 프로젝트가 아닙니다*(번호 직접 입력 시): 그 프로젝트가 `OPSFLOW_JSM_PROJECT_KEYS`에 없습니다. *JSM 스페이스가 아직 연결되지 않았습니다*: 값이 비어 있습니다. *볼 수 없습니다*나 *찾지 못했습니다*: 5H.1. 이슈에 링크 없이 번호만 있음: 설정 화면의 Jira 주소가 비어 있습니다.

> **참고** `<OPSFLOW_URL>`: OpsFlow 주소. SSH 포워딩한 `http://localhost:<INTAKE_LOCAL_PORT>`([Phase 5F의 5F.3.5](phase-5f.md#5f35-설정-화면-읽기))나, [Phase 7](phase-7.md#한국어) 뒤에는 공개 주소입니다. `<INTERNAL_ISSUE_KEY>`: 3에서 만든 내부 이슈 키.

#### 5H.6 첨부파일 확인

- **화면:** JSM, 이어서 브라우저 `<OPSFLOW_URL>`.
- **할 일:**
  1. JSM에서 지어낸 내용과 작은 파일 하나(예: `first.txt`)로 테스트 요청을 만듭니다. 몇 분 뒤 다른 파일(예: `later.txt`)을 붙여 댓글을 답니다.
  2. OpsFlow에서 **OCI-HelpCenter (JSM)**을 고르고 **목록 새로 고침**을 누른 뒤 요청을 체크하고, 초안을 만들고 **Jira에 등록**을 누릅니다.
  3. **새 요청 접수**를 누르고 **메신저**를 골라 지어낸 내용을 붙여 넣고, **첨부파일 (선택)**에 작은 파일 하나를 올린 뒤 초안을 만들고 등록합니다.
- **성공 시:** 2에서 카드의 *Jira에 올릴 파일 1개 (고객이 처음 요청할 때 올린 첨부)* 아래에 `first.txt`만 보이고, 카드 설명 끝에 *댓글 등 나중에 올린 첨부 1개는 옮기지 않음(JSM에서 확인)*이 붙고, 새 이슈에 `first.txt`만 있습니다. 3에서는 결과 화면에 첨부했다고 나옵니다.
- **실패 시 확인:** `first.txt`가 빠지고 2개로 세어짐: 요청 생성 60초 뒤에 붙은 파일입니다. JSM 요청의 **기록(History)**에서 시각을 비교하고 Jira에서 직접 첨부합니다. *실패 · JSM에서 내려받지 못함*: `sudo docker compose logs --tail 20 backend`(Jira가 403이면 서비스 계정이 첨부를 못 봄, 5H.1). *15MB 초과*: Jira에서 직접 첨부합니다.
- **근거:** 재구성. 가짜 Jira와 단위 테스트로 확인했습니다.

### 완료 확인

- 테스트 JSM 요청이 링크가 있는 내부 이슈 하나가 되고, 그 뒤 목록에서 등록됨으로 보이며 번호로 다시 불러와도 거절되고, 내부 메모는 초안에 들어가지 않습니다.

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
