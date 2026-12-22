# Phase 5A guide: create test issues after review (submit API and intake web)

[English](#phase-5a-guide-create-test-issues-after-review-submit-api-and-frontend) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Verified (synthetic):** submit returns 400 with field errors for an invalid request, 200 with one new test issue, and 409 for the same intake ID without a second issue; 403 without the webhook header; nginx serves only the page and the two API paths, on `127.0.0.1:8080`; one browser submission through SSH forwarding created one test issue. Records are in the [rollout plan, Phase 5A](../oci-rollout-plan.md#phase-5a-create-test-issues-after-review).
- **Changed (2026-12-21), in use on the operations VM:** at the owner's request the Jira title starts with `[<customer>]` (5A.5). Uses the new `Code - Jira 등록 데이터 구성` and the new intake web files.
- **Added (2026-12-21), checked locally in mock mode; registering with it on the operations VM is not yet confirmed:** at the owner's request **참여자 (부)** next to **담당자 (정)** (5A.5b).
- **Partly verified:** a Customer value not in Jira returns HTTP 500 (should become 400).
- **Not verified:** submitting with 「미배정」 (the check was skipped); model error or timeout; a second engineer's access.
- **On hold:** recovery after an uncertain create (Jira may have created an issue but the key was not stored).
- Node names, settings and code below are the ones built on the pilot, with real values replaced by placeholders. The guard table DDL, the `Jira - 이슈 생성` request and the If conditions are reconstructed; each step says so.

## Before you start

- [Phase 4](phase-4.md) is complete: the draft API answers from the VM, and the credentials from [Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials) exist.
- The page files in [`web/intake/`](../../web/intake/), the [nginx template](../../deploy/nginx/templates/frontend.conf.template) and the [Compose override](../../deploy/compose/compose.override.yaml).

## Workflow at a glance

`Webhook - 등록 요청 수신` → `Jira - 담당자 그룹 조회` → `Code - 등록 요청 검증` → `If - 요청 검증 통과`

- false → `Respond - 검증 실패` (400)
- true → `Jira - 생성 메타데이터 조회` → `Code - Jira 등록 데이터 구성` → `Postgres - 접수 ID 선점` → `If - 신규 접수 여부`
  - false → `Respond - 중복 접수` (409)
  - true → `Jira - 이슈 생성` → `Postgres - Jira 키 저장` → `Respond - 등록 완료` (200)

## Steps

### 5A.1 Create the intake guard table

- **Where:** VM shell in `<PILOT_DIR>`.
- **Do:** on the pilot the table already exists, so only compare its structure. On a new build, run part 1) of [`jira-submission-guard.sql`](../../workflows/opsflow-intake-submit-api/jira-submission-guard.sql) once.
- **Paste (compare):**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c '\d jira_submission_guard'
  ```

- **Paste (new build only):**

  ```bash
  sed -n '/^-- 1)/,/^);/p' ~/opsflow-repo/workflows/opsflow-intake-submit-api/jira-submission-guard.sql \
    | sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1
  ```

- **Success:** `\d` lists `submission_id` as the primary key, plus `status`, `jira_key`, `created_at` and `updated_at`.
- **If it fails:** `Did not find any relation`: the table is missing; the submit API cannot stop duplicates until it exists. If the pilot's columns differ from the file, keep the pilot table and fix the file in a separate change.
- **Source:** Reconstructed (DDL). The table name and its role are recorded.

> **Placeholder** `<PILOT_DIR>`: the folder of the original Compose project, found in [Phase 3, step 3.1](phase-3.md#31-identify-the-original-compose-project) (`sudo docker compose ls -a`, column *CONFIG FILES*).

### 5A.2 Create the workflow and webhook

- **Where:** n8n → **Overview** → **Create workflow**.
- **Do:** name `opsflow-intake-submit-api`, tags `opsflow`, `intake`, `api`. Add **Webhook**, named `Webhook - 등록 요청 수신`: **HTTP Method** `POST`; **Path** `opsflow/intake/v1/submit`; **Authentication** *Header Auth*, credential `opsflow-frontendhook-key`; **Respond** *Using 'Respond to Webhook' Node*.
- **Success:** the production URL ends with `/webhook/opsflow/intake/v1/submit`.
- **Source:** Recorded.

### 5A.3 Read the team group again

- **Do:** copy `Jira - 담당자 그룹 조회` from the draft workflow ([Phase 4, step 4.7](phase-4.md#47-read-the-team-group)) and paste it after the webhook. Keep **Always Output Data** on and **On Error** *Continue*.
- **Success:** **Execute step** shows the `values` list of active members.
- **If it fails:** if this node fails, the next node rejects any chosen assignee with "고른 담당자를 Jira에서 배정할 수 없습니다"; only 「미배정」 passes.
- **Source:** Recorded.

### 5A.4 Validate the request

- **Do:**
  1. Add **Code**, named `Code - 등록 요청 검증`, *Run Once for All Items*, JavaScript. Paste [`code-submit-validate.js`](../../workflows/opsflow-intake-submit-api/code-submit-validate.js). It checks every field again and checks that a chosen assignee is an active member of `<JIRA_TEAM_GROUP>`; an empty assignee means 「미배정」.
  2. Add **If**, named `If - 요청 검증 통과`. Condition: **Boolean** → value `{{ $json.ok }}` (Expression) → *is true*.
  3. On the **false** output add **Respond to Webhook**, named `Respond - 검증 실패`: **Respond With** *JSON*; **Response Body** switched to **Expression**:

     ```text
     {{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}
     ```

     **Options** → **Response Code** `400`.
- **Success:** a test event with an empty title goes to the false output and returns `{"status":"invalid","errors":{"title":...}}`.
- **If it fails:** HTTP 500 with a fixed (non-Expression) **Response Body**: switch the field to **Expression**. This happened on the pilot.
- **Source:** Recorded (code and response); the If condition is reconstructed from the code's `ok` output.

### 5A.5 Build the Jira payload

- **Do:**
  1. On the **true** output of `If - 요청 검증 통과`, copy `Jira - 생성 메타데이터 조회` from the draft workflow ([Phase 4, step 4.6](phase-4.md#46-read-jira-create-metadata)).
  2. Add **Code**, named `Code - Jira 등록 데이터 구성`, *Run Once for All Items*, JavaScript. Paste [`code-jira-payload.js`](../../workflows/opsflow-intake-submit-api/code-jira-payload.js) and replace `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>` and the six `<CF_*>` values. The description is the reviewed bullets followed by a `본문` item that holds the pasted text in a code block; the intake ID goes into the `OpsFlow 접수 ID` field. The issue title is `[<customer>] <reviewed title>`; if the reviewer already started the title with the same `[<customer>]`, it is not added twice, and the whole title is cut at 255 characters. Under the **제목** field the review screen always says the prefix is added on registration and the title field should hold the title only; once a customer is chosen it also shows *Jira 제목: …*. The reporter is the account that owns the API token.
- **Success:** the node outputs one item `{ "fields": { "project": ..., "summary": ..., "description": ..., ... } }`.
- **If it fails:** "Jira 선택지를 하나로 확인하지 못했습니다": the Customer or origin name is not an option in Jira. Today this stops the run with HTTP 500 (partly verified; should become 400).
- **Source:** Recorded (code, with IDs replaced by placeholders).

> **Placeholders** `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`, `<CF_START_DATE>`, `<CF_CONTACT>`, `<CF_CUSTOMER>`, `<CF_CHANNEL>`, `<CF_ORIGIN>`: the space key and the `작업` type ID from [Phase 3, step 3.2](phase-3.md#32-create-the-request-test-space) and [step 3.4](phase-3.md#34-read-create-metadata-and-note-the-ids), and the `fieldId` of each field from step 3.4.

### 5A.5b Add the participant (2026-12-21)

At the owner's request the review screen has **담당자 (정)** and next to it **참여자 (부)**, picked from the same team group. 참여자 is optional (default **없음**) and must differ from the assignee.

- **Where:** Jira, then n8n → `opsflow-intake-submit-api`.
- **Do:**
  1. In Jira open the space's **Space settings → Work types → 작업** and check that the **참여자** field is on the create screen. Note its field ID: in n8n open the last run of `Jira - 생성 메타데이터 조회` and find the field named `참여자`; its `fieldId` looks like `customfield_12345`.
  2. `Code - 등록 요청 검증`: replace the code with [`code-submit-validate.js`](../../workflows/opsflow-intake-submit-api/code-submit-validate.js).
  3. `Code - Jira 등록 데이터 구성`: replace the code with [`code-jira-payload.js`](../../workflows/opsflow-intake-submit-api/code-jira-payload.js), put back your values and set `participants: "<CF_PARTICIPANTS>"` to the field ID. The code sends a list for a multi-user field and one user for a single-user field.
  4. Copy the intake web files to the VM (`index.html`, `assets/`) and reload the page.
  5. **Publish** with a minor version, for example `v1.5.0 - 참여자(부) 선택 추가`, **Describe changes** `등록 요청 검증·Jira 등록 데이터 구성 코드 교체, 참여자 필드 추가`.
- **Success:** register a test request with a 참여자; the issue's **참여자** field shows that person. Picking the assignee again as 참여자 shows *참여자는 담당자와 다른 사람을 고르세요*.
- **If it fails:** *Jira 필드를 찾지 못했습니다: customfield_…*: the field is not on the create screen of `작업`. *고른 참여자를 Jira에 넣을 수 없습니다*: the person left the team group; reload and pick again. The field stays empty: `<CF_PARTICIPANTS>` was left as is.

> **Placeholder** `<CF_PARTICIPANTS>`: the `fieldId` of the Jira field **참여자** (step 1).

### 5A.6 Claim the intake ID

- **Do:**
  1. Add **Postgres**, named `Postgres - 접수 ID 선점`: **Credential** `opsflow-postgres`; **Operation** *Execute Query*; **Query**: part 2) of [`jira-submission-guard.sql`](../../workflows/opsflow-intake-submit-api/jira-submission-guard.sql); **Options** → **Query Parameters** (Expression):

     ```text
     {{ [ $('Code - 등록 요청 검증').first().json.intake_id ] }}
     ```

  2. Add **If**, named `If - 신규 접수 여부`. Condition: **Boolean** → `{{ $json.should_create }}` → *is true*.
  3. On the **false** output add **Respond to Webhook**, named `Respond - 중복 접수`: **Respond With** *JSON*, **Response Code** `409`, **Response Body** (Expression):

     ```text
     {{ JSON.stringify({ status: "duplicate", intake_id: $('Code - 등록 요청 검증').first().json.intake_id }) }}
     ```

- **Success:** the first run of an intake ID outputs `should_create: true`; a second run with the same ID outputs `false` and returns 409.
- **Source:** Recorded (node names, parameters, response); the query text is reconstructed.

> **Note** `opsflow-postgres` is the n8n Postgres credential for database `opsflow`, user `opsflow_n8n` ([Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials)).

### 5A.7 Create the issue and store the key

- **Do:**
  1. On the **true** output add **HTTP Request**, named `Jira - 이슈 생성`: **Method** `POST`; **URL** `<JIRA_API_BASE>/rest/api/3/issue`; **Authentication** *Generic Credential Type* → *Basic Auth* → `opsflow-jira-bot-work`; **Send Body** on, *JSON*, *Using JSON*, switched to **Expression**:

     ```text
     {{ JSON.stringify($('Code - Jira 등록 데이터 구성').first().json) }}
     ```

     **Settings**: **Retry On Fail** off. A retried POST can create a second issue.
  2. Add **Postgres**, named `Postgres - Jira 키 저장`: same credential, *Execute Query*, part 3) of the SQL file, **Query Parameters**:

     ```text
     {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $json.key ] }}
     ```

     **Settings**: **Always Output Data** on.
  3. Add **Respond to Webhook**, named `Respond - 등록 완료`: *JSON*, **Response Code** `200`, **Response Body** (Expression):

     ```text
     {{ JSON.stringify({ status: $json.status === 'succeeded' ? 'created' : 'created_unrecorded', intake_id: $('Code - 등록 요청 검증').first().json.intake_id, jira_key: $('Jira - 이슈 생성').first().json.key }) }}
     ```

- **Success:** Jira answers `201` with `key` (for example `<JIRA_PROJECT_KEY>-12`); the guard row becomes `succeeded` with that key; the webhook returns `created`.
- **If it fails:** 400 from Jira lists the field that is wrong (usually a `<CF_*>` ID or the type ID). `created_unrecorded` means the issue exists but the key was not stored; do not resend, see 5A.11.
- **Source:** Recorded (key save, response); the `Jira - 이슈 생성` settings are reconstructed from the Jira API.

> **Placeholder** `<JIRA_API_BASE>`: `https://api.atlassian.com/ex/jira/<CLOUD_ID>` ([Phase 3, step 3.5](phase-3.md#35-find-the-cloud-id)). The credential `opsflow-jira-bot-work` is in [step 3.8](phase-3.md#38-create-the-n8n-credentials).

### 5A.8 Publish and check 403, 400, 200 and 409 from the VM

- **Where:** n8n editor → **Publish**, then VM shell in `<PILOT_DIR>`.
- **Do:** check the last version in the Publish timeline and publish, for example **Version name** `v1.0.0 - 등록 API 최초 구성` and **Describe changes** `Webhook·검증·선점·이슈 생성·키 저장 노드 구성` ([publish rules](../../workflows/README.md#publish-versions)). Get a fresh draft (Phase 4, step 4.9) and copy its `intake_id`, a name from `options.customers`, a name from `options.origins`, and an `account_id` from `options.assignees` (or `""` for 「미배정」). The valid body creates **one test issue**.
- **Paste:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/intake/v1/submit
  curl -sS -o /dev/null -w 'no header: HTTP %{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -d '{}'
  key=$(sudo grep '^OPSFLOW_INTAKE_WEBHOOK_KEY=' .env | cut -d= -f2-)
  # A) invalid: empty title, no bullets -> 400
  curl -sS -w ' HTTP %{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" \
    -d '{"intake_id":"<INTAKE_ID>","source_channel":"email","source_text":"[가상 요청] 테스트","title":"","bullets":[]}'
  # B, C) valid body twice -> 200, then 409
  cat > /tmp/opsflow-submit.json <<'JSON'
  {"intake_id":"<INTAKE_ID>","source_channel":"email","source_text":"[가상 요청] 테스트 대시보드 접속이 지연됩니다.\n접속 지연을 확인해 주세요.\n김가상 드림","title":"[가상] 테스트 대시보드 접속 지연","customer":"<CUSTOMER_NAME>","contact":"김가상","origin":"<ORIGIN_NAME>","start_date":"2030-01-15","assignee_account_id":"<ASSIGNEE_ACCOUNT_ID>","bullets":[{"label":"현상","text":"테스트 대시보드 접속이 지연됨"},{"label":"요청","text":"접속 지연 원인 확인 요청"}]}
  JSON
  for i in 1 2; do curl -sS -w ' HTTP %{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" --data-binary @/tmp/opsflow-submit.json; done
  rm /tmp/opsflow-submit.json; unset key
  ```

- **Success:** `no header: HTTP 403`; A returns `invalid` with field errors and `HTTP 400`; B returns `created` with a `jira_key` and `HTTP 200`; C returns `duplicate` and `HTTP 409`. Jira has exactly one new test issue, with the reviewed bullets, a `본문` item and the assignee.
- **If it fails:**
  - `HTTP 500` on B: a Customer or origin name not in Jira (see 5A.5); copy the names exactly from the draft response.
  - `400` on `assignee_account_id`: the account is not an active group member.
  - Two issues for one intake ID: stop and check 5A.1 and 5A.6.
- **Source:** Recorded (results); the commands are reconstructed.

> **Placeholders** `<INTAKE_ID>`, `<CUSTOMER_NAME>`, `<ORIGIN_NAME>`, `<ASSIGNEE_ACCOUNT_ID>`: from the draft response of Phase 4, step 4.9: `intake_id`, one entry of `options.customers`, one of `options.origins`, and the `account_id` of one entry in `options.assignees`. Each test needs a new draft, because an intake ID can be used once.

### 5A.9 Serve the intake web

- **Where:** VM shell.
- **Do:** get the repository, copy the page and template into `<PILOT_DIR>/frontend/`, add the [Compose override](../../deploy/compose/compose.override.yaml) next to `compose.yaml`, and start only `frontend`. Set `OPSFLOW_JIRA_BROWSE_BASE` in `.env` so the result screen links to the issue.
- **Paste:**

  ```bash
  cd ~ && { [ -d opsflow-repo ] && git -C opsflow-repo pull --ff-only || git clone https://github.com/haksuperman/opsflow-repo.git; }
  cd <PILOT_DIR>
  sudo mkdir -p frontend/html frontend/templates
  sudo cp -r ~/opsflow-repo/web/intake/. frontend/html/ && sudo rm -f frontend/html/README.md
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp -p compose.yaml compose.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo ss -ltn | grep ':8080 ' || echo '8080 free'
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo sed -i 's#^OPSFLOW_JIRA_BROWSE_BASE=.*#OPSFLOW_JIRA_BROWSE_BASE=https://<JIRA_SITE>/browse/#' .env
  sudo docker compose config --services
  sudo docker compose up -d --no-deps frontend
  for p in / /assets/app.js /rest/login /webhook-test/x; do printf '%s ' "$p"; curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:8080$p"; done
  sudo ss -ltnp | grep ':8080'
  curl -s http://127.0.0.1:8080/assets/config.js
  ```

- **Success:** `8080 free`; `config --services` lists `n8n`, `postgres` and `frontend`; `/` and `/assets/app.js` return `200`, `/rest/login` and `/webhook-test/x` return `404`; the only listener is `127.0.0.1:8080`; `config.js` shows the browse base.
- **If it fails:**
  - `OPSFLOW_INTAKE_WEBHOOK_KEY is required`: step 4.1 was skipped.
  - A listener on `0.0.0.0:8080`: the page is exposed beyond the VM; fix `ports` before continuing.
  - 404 on the API paths with an empty request: the workflows are not published. 502: nginx cannot reach `n8n` on the Compose network.
- **Updates later:** `git -C ~/opsflow-repo pull --ff-only`, repeat the two `cp` lines, `sudo docker compose restart frontend`, then reload the browser with Ctrl+Shift+R. The pilot also has `deploy-frontend.sh` for this; its content was not recorded.
- **Changed later (2026-12-19, Phase 5F and 5G):** the repository template and override now put the intake web and the admin page behind one sign-in, and need `OPSFLOW_BACKEND_KEY` and `OPSFLOW_SESSION_SECRET` in `.env` and the sign-in file `frontend/auth/users`. Before copying them (on a new build or an update), do [Phase 5F guide](phase-5f.md) steps 5F.2.1, 5F.2.2 and 5F.2.6; step 5F.2.7 then replaces this step's copy and restart. Without sign-in `/` then goes to the sign-in page `/login/`; check with the signed-in curl of step 5F.2.8.
- **Source:** Recorded (commands, override and results).

> **Placeholder** `<JIRA_SITE>`: the Jira host from [Phase 3, step 3.4](phase-3.md#34-read-create-metadata-and-note-the-ids), for example `<name>.atlassian.net`.

### 5A.10 Submit from the browser

- **Where:** Tabby *Private VM* profile, then the Windows browser.
- **Do:** add a *Local* forward `<LOCAL_PORT>` → `127.0.0.1:8080` (see [Phase 1, step 1.8](phase-1.md#18-save-the-connection-in-tabby)) and reconnect. Open `http://localhost:<LOCAL_PORT>/?mock=1` to check the screens with synthetic responses and no API call. Then open it without `?mock=1`, paste a synthetic request, review the draft, choose an assignee (or 「미배정」), and register.
- **Success:** the result screen shows the new Jira key and a link to it; the issue has the reviewed title, bullets, the `본문` block and the assignee, and the reporter is the service account `opsflow-bot` (verified 2026-12-19).
- **If it fails:** an *unknown result* message means the API returned something other than 200, 400 or 409. Do not resend; check n8n **Executions** and Jira for the intake ID first.
- **Source:** Recorded (one browser submission).

> **Placeholder** `<LOCAL_PORT>`: any free port on your PC, for example `8080` if nothing else uses it. Check in PowerShell with `netstat -ano | findstr :<LOCAL_PORT>` (no output means free).

### 5A.11 Recover after an uncertain create (on hold)

- **Do (when resumed):** keep the original intake ID; search Jira by the title and creation time (the `OpsFlow 접수 ID` field was dropped on 2026-12-20); attach the key only on an exact match. One empty search result does not prove that Jira did not create an issue.
- **Source:** Design only; see the [rollout plan](../oci-rollout-plan.md#phase-5a-create-test-issues-after-review).

## Exit check

One approved synthetic submission produces one Jira issue; preview only, a repeated intake ID and an unresolved create produce no further issue.

---

## 한국어

### 상태와 범위

- **검증(가상 데이터):** 등록 API가 잘못된 요청에 400과 필드별 오류, 정상 요청에 200과 새 테스트 이슈 1건, 같은 접수 ID에 409를 돌려주고 이슈를 더 만들지 않음. Webhook 헤더가 없으면 403. nginx는 페이지와 API 두 경로만 `127.0.0.1:8080`에서 제공. SSH 포워딩을 거친 브라우저 등록 1건이 테스트 이슈 1건을 만듦. 기록은 [구축 계획 Phase 5A](../oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)에 있습니다.
- **변경(2026-12-21), 운영 VM에서 사용 중:** 소유자 요청으로 Jira 제목 앞에 `[<고객사>]`를 붙임(5A.5). 새 `Code - Jira 등록 데이터 구성`과 새 접수 웹 파일이 필요.
- **추가(2026-12-21), 모의 모드로 로컬 확인, 운영 VM에서 등록까지는 확인 전:** 소유자 요청으로 **담당자 (정)** 옆에 **참여자 (부)** 선택(5A.5b).
- **일부 검증:** Jira에 없는 고객사 값은 HTTP 500(400으로 바꿔야 함).
- **미검증:** 「미배정」으로 등록(확인 생략), 모델 오류·시간 초과, 두 번째 엔지니어 접근.
- **보류:** 생성 결과가 미확정일 때 복구(Jira는 이슈를 만들었을 수 있는데 키를 저장하지 못한 경우).
- 아래 노드 이름, 설정, 코드는 파일럿에서 만든 그대로이고 실제 값만 자리표시자로 바꿨습니다. 선점 테이블 DDL, `Jira - 이슈 생성` 요청, If 조건은 재구성이며 단계마다 표시합니다.

### 시작 전에

- [Phase 4](phase-4.md#한국어)를 마쳐 VM에서 초안 API가 응답하고, [Phase 3의 3.8](phase-3.md#38-n8n-자격-증명-만들기) 자격 증명이 있습니다.
- [`web/intake/`](../../web/intake/)의 페이지 파일, [nginx 템플릿](../../deploy/nginx/templates/frontend.conf.template), [Compose override](../../deploy/compose/compose.override.yaml).

### 워크플로 한눈에 보기

`Webhook - 등록 요청 수신` → `Jira - 담당자 그룹 조회` → `Code - 등록 요청 검증` → `If - 요청 검증 통과`

- false → `Respond - 검증 실패` (400)
- true → `Jira - 생성 메타데이터 조회` → `Code - Jira 등록 데이터 구성` → `Postgres - 접수 ID 선점` → `If - 신규 접수 여부`
  - false → `Respond - 중복 접수` (409)
  - true → `Jira - 이슈 생성` → `Postgres - Jira 키 저장` → `Respond - 등록 완료` (200)

### 단계

#### 5A.1 접수 선점 테이블 만들기

- **화면:** VM 셸, `<PILOT_DIR>`.
- **할 일:** 파일럿에는 테이블이 이미 있으므로 구조만 비교합니다. 새로 구축할 때만 [`jira-submission-guard.sql`](../../workflows/opsflow-intake-submit-api/jira-submission-guard.sql)의 1)을 한 번 실행합니다.
- **붙여 넣을 내용(비교):**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c '\d jira_submission_guard'
  ```

- **붙여 넣을 내용(새로 구축할 때만):**

  ```bash
  sed -n '/^-- 1)/,/^);/p' ~/opsflow-repo/workflows/opsflow-intake-submit-api/jira-submission-guard.sql \
    | sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -v ON_ERROR_STOP=1
  ```

- **성공 시:** `\d`에 기본 키 `submission_id`와 `status`, `jira_key`, `created_at`, `updated_at`이 보입니다.
- **실패 시 확인:** `Did not find any relation`: 테이블이 없습니다. 테이블이 생기기 전에는 등록 API가 중복을 막지 못합니다. 파일럿의 열이 파일과 다르면 파일럿 테이블을 그대로 두고 별도 변경에서 파일을 고칩니다.
- **근거:** 재구성(DDL). 테이블 이름과 역할은 기록됨.

> **자리표시자** `<PILOT_DIR>`: 원본 Compose 프로젝트 폴더. [Phase 3의 3.1](phase-3.md#31-원본-compose-프로젝트-확인)에서 `sudo docker compose ls -a`의 *CONFIG FILES* 열로 확인합니다.

#### 5A.2 워크플로와 Webhook 만들기

- **화면:** n8n → **Overview** → **Create workflow**.
- **할 일:** 이름 `opsflow-intake-submit-api`, 태그 `opsflow`, `intake`, `api`. **Webhook**을 추가하고 이름을 `Webhook - 등록 요청 수신`으로 합니다. **HTTP Method** `POST`, **Path** `opsflow/intake/v1/submit`, **Authentication** *Header Auth*(자격 증명 `opsflow-frontendhook-key`), **Respond** *Using 'Respond to Webhook' Node*.
- **성공 시:** Production URL이 `/webhook/opsflow/intake/v1/submit`으로 끝납니다.
- **근거:** 기록됨.

#### 5A.3 팀 그룹 다시 읽기

- **할 일:** 초안 워크플로의 `Jira - 담당자 그룹 조회`([Phase 4의 4.7](phase-4.md#47-팀-그룹-조회))를 복사해 Webhook 뒤에 붙입니다. **Always Output Data** 켜기, **On Error** *Continue*는 그대로 둡니다.
- **성공 시:** **Execute step**에서 활성 멤버의 `values` 목록이 보입니다.
- **실패 시 확인:** 이 노드가 실패하면 다음 노드가 고른 담당자를 "고른 담당자를 Jira에서 배정할 수 없습니다"로 거부하고, 「미배정」만 통과합니다.
- **근거:** 기록됨.

#### 5A.4 요청 검증

- **할 일:**
  1. **Code**를 추가하고 이름을 `Code - 등록 요청 검증`으로 합니다. *Run Once for All Items*, JavaScript. [`code-submit-validate.js`](../../workflows/opsflow-intake-submit-api/code-submit-validate.js)를 붙여 넣습니다. 모든 필드를 다시 검사하고, 고른 담당자가 `<JIRA_TEAM_GROUP>`의 활성 멤버인지 확인합니다. 빈 담당자는 「미배정」입니다.
  2. **If**를 추가하고 이름을 `If - 요청 검증 통과`로 합니다. 조건: **Boolean** → 값 `{{ $json.ok }}`(Expression) → *is true*.
  3. **false** 출력에 **Respond to Webhook**을 추가하고 이름을 `Respond - 검증 실패`로 합니다. **Respond With** *JSON*, **Response Body**는 **Expression**으로 바꿔 붙여 넣습니다.

     ```text
     {{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}
     ```

     **Options** → **Response Code** `400`.
- **성공 시:** 제목이 빈 테스트 이벤트가 false 출력으로 가서 `{"status":"invalid","errors":{"title":...}}`를 돌려줍니다.
- **실패 시 확인:** **Response Body**가 Fixed(Expression 아님)이면 HTTP 500이 납니다. **Expression**으로 바꿉니다. 파일럿에서 실제로 겪은 문제입니다.
- **근거:** 기록됨(코드와 응답). If 조건은 코드의 `ok` 출력을 바탕으로 재구성.

#### 5A.5 Jira 등록 데이터 만들기

- **할 일:**
  1. `If - 요청 검증 통과`의 **true** 출력에 초안 워크플로의 `Jira - 생성 메타데이터 조회`([Phase 4의 4.6](phase-4.md#46-jira-생성-메타데이터-조회))를 복사해 붙입니다.
  2. **Code**를 추가하고 이름을 `Code - Jira 등록 데이터 구성`으로 합니다. *Run Once for All Items*, JavaScript. [`code-jira-payload.js`](../../workflows/opsflow-intake-submit-api/code-jira-payload.js)를 붙여 넣고 `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`, `<CF_*>` 여섯 개를 바꿉니다. 설명은 검토한 불릿 뒤에 붙여넣은 원문을 코드 블록으로 담은 `본문` 항목이 오고, 접수 ID는 `OpsFlow 접수 ID` 필드에 들어갑니다. 이슈 제목은 `[<고객사>] <검토한 제목>`입니다. 검토자가 이미 같은 `[<고객사>]`로 시작하게 적었으면 두 번 붙이지 않고, 전체 제목은 255자에서 자릅니다. 검토 화면의 **제목** 칸 아래에 등록할 때 머리말이 붙으니 제목 칸에는 제목만 적으라는 안내가 늘 보이고, 고객사를 고르면 *Jira 제목: …*도 보여 줍니다. 보고자는 API 토큰 주인 계정입니다.
- **성공 시:** `{ "fields": { "project": ..., "summary": ..., "description": ..., ... } }` 항목 1개가 나옵니다.
- **실패 시 확인:** "Jira 선택지를 하나로 확인하지 못했습니다": 고객사나 발생 경로 이름이 Jira 선택지에 없습니다. 지금은 실행이 멈추고 HTTP 500이 납니다(일부 검증, 400으로 바꿔야 함).
- **근거:** 기록됨(코드, ID만 자리표시자로 바꿈).

> **자리표시자** `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`, `<CF_START_DATE>`, `<CF_CONTACT>`, `<CF_CUSTOMER>`, `<CF_CHANNEL>`, `<CF_ORIGIN>`: 스페이스 키와 `작업` 유형 ID는 [Phase 3의 3.2](phase-3.md#32-요청-테스트-스페이스-만들기)와 [3.4](phase-3.md#34-생성-메타데이터-읽고-id-적기), 필드별 `fieldId`는 3.4에서 확인합니다.

#### 5A.5b 참여자 추가 (2026-12-21)

소유자 요청으로 검토 화면에 **담당자 (정)**과 그 옆 **참여자 (부)**가 있습니다. 둘 다 같은 팀 그룹에서 고릅니다. 참여자는 선택 사항(기본값 **없음**)이고 담당자와 달라야 합니다.

- **화면:** Jira, 그다음 n8n → `opsflow-intake-submit-api`.
- **할 일:**
  1. Jira에서 스페이스의 **스페이스 설정 → 업무 유형 → 작업**을 열어 **참여자** 필드가 생성 화면에 있는지 확인합니다. 필드 ID는 n8n에서 `Jira - 생성 메타데이터 조회`의 마지막 실행 결과를 열고 이름이 `참여자`인 필드의 `fieldId`(예: `customfield_12345`)를 봅니다.
  2. `Code - 등록 요청 검증`: [`code-submit-validate.js`](../../workflows/opsflow-intake-submit-api/code-submit-validate.js)로 코드를 바꿉니다.
  3. `Code - Jira 등록 데이터 구성`: [`code-jira-payload.js`](../../workflows/opsflow-intake-submit-api/code-jira-payload.js)로 바꾸고 기존 값을 다시 넣은 뒤 `participants: "<CF_PARTICIPANTS>"`를 그 필드 ID로 바꿉니다. 여러 명 필드면 목록으로, 한 명 필드면 한 사람으로 보냅니다.
  4. 접수 웹 파일(`index.html`, `assets/`)을 VM에 복사하고 화면을 새로고침합니다.
  5. **Publish**: 예: `v1.5.0 - 참여자(부) 선택 추가`, **Describe changes** `등록 요청 검증·Jira 등록 데이터 구성 코드 교체, 참여자 필드 추가`.
- **성공 시:** 참여자를 고르고 테스트 요청을 등록하면 이슈의 **참여자** 필드에 그 사람이 들어갑니다. 담당자와 같은 사람을 고르면 *참여자는 담당자와 다른 사람을 고르세요*가 나옵니다.
- **실패 시 확인:** *Jira 필드를 찾지 못했습니다: customfield_…*: `작업` 생성 화면에 필드가 없습니다. *고른 참여자를 Jira에 넣을 수 없습니다*: 그 사람이 팀 그룹에서 빠졌습니다. 새로고침 후 다시 고릅니다. 필드가 비어 있음: `<CF_PARTICIPANTS>`를 바꾸지 않았습니다.

> **참고** `<CF_PARTICIPANTS>`: Jira **참여자** 필드의 `fieldId`(1단계에서 확인).

#### 5A.6 접수 ID 선점

- **할 일:**
  1. **Postgres**를 추가하고 이름을 `Postgres - 접수 ID 선점`으로 합니다. **Credential** `opsflow-postgres`, **Operation** *Execute Query*, **Query**에는 [`jira-submission-guard.sql`](../../workflows/opsflow-intake-submit-api/jira-submission-guard.sql)의 2)를 넣고, **Options** → **Query Parameters**(Expression):

     ```text
     {{ [ $('Code - 등록 요청 검증').first().json.intake_id ] }}
     ```

  2. **If**를 추가하고 이름을 `If - 신규 접수 여부`로 합니다. 조건: **Boolean** → `{{ $json.should_create }}` → *is true*.
  3. **false** 출력에 **Respond to Webhook**을 추가하고 이름을 `Respond - 중복 접수`로 합니다. *JSON*, **Response Code** `409`, **Response Body**(Expression):

     ```text
     {{ JSON.stringify({ status: "duplicate", intake_id: $('Code - 등록 요청 검증').first().json.intake_id }) }}
     ```

- **성공 시:** 접수 ID의 첫 실행은 `should_create: true`, 같은 ID로 다시 실행하면 `false`와 409가 나옵니다.
- **근거:** 기록됨(노드 이름, 파라미터, 응답). 쿼리 본문은 재구성.

> **참고** `opsflow-postgres`는 DB `opsflow`, 사용자 `opsflow_n8n`용 n8n Postgres 자격 증명입니다([Phase 3의 3.8](phase-3.md#38-n8n-자격-증명-만들기)).

#### 5A.7 이슈 만들고 키 저장

- **할 일:**
  1. **true** 출력에 **HTTP Request**를 추가하고 이름을 `Jira - 이슈 생성`으로 합니다. **Method** `POST`, **URL** `<JIRA_API_BASE>/rest/api/3/issue`, **Authentication** *Generic Credential Type* → *Basic Auth* → `opsflow-jira-bot-work`, **Send Body** 켜기, *JSON*, *Using JSON*, **Expression**으로 바꿔:

     ```text
     {{ JSON.stringify($('Code - Jira 등록 데이터 구성').first().json) }}
     ```

     **Settings**: **Retry On Fail** 끄기. POST를 재시도하면 이슈가 두 번 생길 수 있습니다.
  2. **Postgres**를 추가하고 이름을 `Postgres - Jira 키 저장`으로 합니다. 같은 자격 증명, *Execute Query*, SQL 파일의 3), **Query Parameters**:

     ```text
     {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $json.key ] }}
     ```

     **Settings**: **Always Output Data** 켜기.
  3. **Respond to Webhook**을 추가하고 이름을 `Respond - 등록 완료`로 합니다. *JSON*, **Response Code** `200`, **Response Body**(Expression):

     ```text
     {{ JSON.stringify({ status: $json.status === 'succeeded' ? 'created' : 'created_unrecorded', intake_id: $('Code - 등록 요청 검증').first().json.intake_id, jira_key: $('Jira - 이슈 생성').first().json.key }) }}
     ```

- **성공 시:** Jira가 `201`과 `key`(예: `<JIRA_PROJECT_KEY>-12`)를 돌려주고, 선점 행이 그 키와 함께 `succeeded`가 되며, Webhook은 `created`를 돌려줍니다.
- **실패 시 확인:** Jira의 400에는 틀린 필드가 나옵니다(대개 `<CF_*>` ID나 유형 ID). `created_unrecorded`는 이슈는 생겼지만 키를 저장하지 못한 것입니다. 다시 보내지 말고 5A.11을 봅니다.
- **근거:** 기록됨(키 저장, 응답). `Jira - 이슈 생성` 설정은 Jira API를 바탕으로 재구성.

> **자리표시자** `<JIRA_API_BASE>`: `https://api.atlassian.com/ex/jira/<CLOUD_ID>`([Phase 3의 3.5](phase-3.md#35-cloud-id-찾기)). 자격 증명 `opsflow-jira-bot-work`는 [3.8](phase-3.md#38-n8n-자격-증명-만들기)에 있습니다.

#### 5A.8 Publish하고 VM에서 403·400·200·409 확인

- **화면:** n8n 편집기 → **Publish**, 이어서 VM 셸 `<PILOT_DIR>`.
- **할 일:** Publish 타임라인에서 직전 버전을 확인하고 Publish합니다. 예: **Version name** `v1.0.0 - 등록 API 최초 구성`, **Describe changes** `Webhook·검증·선점·이슈 생성·키 저장 노드 구성`([Publish 규칙](../../workflows/README.md#publish-버전)). 새 초안(Phase 4의 4.9)을 받아 `intake_id`, `options.customers`의 이름 하나, `options.origins`의 이름 하나, `options.assignees`의 `account_id` 하나(「미배정」이면 `""`)를 복사합니다. 정상 본문은 **테스트 이슈 1건**을 만듭니다.
- **붙여 넣을 내용:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/intake/v1/submit
  curl -sS -o /dev/null -w 'no header: HTTP %{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -d '{}'
  key=$(sudo grep '^OPSFLOW_INTAKE_WEBHOOK_KEY=' .env | cut -d= -f2-)
  # A) 잘못된 요청: 빈 제목, 불릿 없음 -> 400
  curl -sS -w ' HTTP %{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" \
    -d '{"intake_id":"<INTAKE_ID>","source_channel":"email","source_text":"[가상 요청] 테스트","title":"","bullets":[]}'
  # B, C) 정상 본문 두 번 -> 200, 409
  cat > /tmp/opsflow-submit.json <<'JSON'
  {"intake_id":"<INTAKE_ID>","source_channel":"email","source_text":"[가상 요청] 테스트 대시보드 접속이 지연됩니다.\n접속 지연을 확인해 주세요.\n김가상 드림","title":"[가상] 테스트 대시보드 접속 지연","customer":"<CUSTOMER_NAME>","contact":"김가상","origin":"<ORIGIN_NAME>","start_date":"2030-01-15","assignee_account_id":"<ASSIGNEE_ACCOUNT_ID>","bullets":[{"label":"현상","text":"테스트 대시보드 접속이 지연됨"},{"label":"요청","text":"접속 지연 원인 확인 요청"}]}
  JSON
  for i in 1 2; do curl -sS -w ' HTTP %{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" --data-binary @/tmp/opsflow-submit.json; done
  rm /tmp/opsflow-submit.json; unset key
  ```

- **성공 시:** `no header: HTTP 403`. A는 `invalid`와 필드별 오류, `HTTP 400`. B는 `created`와 `jira_key`, `HTTP 200`. C는 `duplicate`와 `HTTP 409`. Jira에는 검토한 불릿, `본문` 항목, 담당자가 들어간 새 테스트 이슈가 정확히 1건 있습니다.
- **실패 시 확인:**
  - B에서 `HTTP 500`: Jira에 없는 고객사·발생 경로 이름입니다(5A.5). 초안 응답의 이름을 그대로 복사합니다.
  - `assignee_account_id`로 `400`: 그 계정이 그룹의 활성 멤버가 아닙니다.
  - 접수 ID 하나에 이슈 2건: 멈추고 5A.1과 5A.6을 확인합니다.
- **근거:** 기록됨(결과). 명령은 재구성.

> **자리표시자** `<INTAKE_ID>`, `<CUSTOMER_NAME>`, `<ORIGIN_NAME>`, `<ASSIGNEE_ACCOUNT_ID>`: Phase 4의 4.9 초안 응답에서 `intake_id`, `options.customers` 중 하나, `options.origins` 중 하나, `options.assignees` 중 한 항목의 `account_id`를 씁니다. 접수 ID는 한 번만 쓸 수 있으므로 테스트마다 새 초안을 받습니다.

#### 5A.9 접수 웹 띄우기

- **화면:** VM 셸.
- **할 일:** 저장소를 받고, 페이지와 템플릿을 `<PILOT_DIR>/frontend/`에 복사하고, [Compose override](../../deploy/compose/compose.override.yaml)를 `compose.yaml` 옆에 둔 뒤 `frontend`만 시작합니다. 결과 화면이 이슈로 연결되도록 `.env`의 `OPSFLOW_JIRA_BROWSE_BASE`를 채웁니다.
- **붙여 넣을 내용:**

  ```bash
  cd ~ && { [ -d opsflow-repo ] && git -C opsflow-repo pull --ff-only || git clone https://github.com/haksuperman/opsflow-repo.git; }
  cd <PILOT_DIR>
  sudo mkdir -p frontend/html frontend/templates
  sudo cp -r ~/opsflow-repo/web/intake/. frontend/html/ && sudo rm -f frontend/html/README.md
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp -p compose.yaml compose.yaml.bak-$(date +%Y%m%d-%H%M)
  sudo ss -ltn | grep ':8080 ' || echo '8080 free'
  sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml
  sudo sed -i 's#^OPSFLOW_JIRA_BROWSE_BASE=.*#OPSFLOW_JIRA_BROWSE_BASE=https://<JIRA_SITE>/browse/#' .env
  sudo docker compose config --services
  sudo docker compose up -d --no-deps frontend
  for p in / /assets/app.js /rest/login /webhook-test/x; do printf '%s ' "$p"; curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:8080$p"; done
  sudo ss -ltnp | grep ':8080'
  curl -s http://127.0.0.1:8080/assets/config.js
  ```

- **성공 시:** `8080 free`. `config --services`에 `n8n`, `postgres`, `frontend`. `/`, `/assets/app.js`는 `200`, `/rest/login`, `/webhook-test/x`는 `404`. 수신 주소는 `127.0.0.1:8080`뿐. `config.js`에 browse 주소가 보입니다.
- **실패 시 확인:**
  - `OPSFLOW_INTAKE_WEBHOOK_KEY is required`: 4.1을 건너뛰었습니다.
  - `0.0.0.0:8080`에서 수신: VM 밖으로 페이지가 열립니다. 계속하기 전에 `ports`를 고칩니다.
  - 빈 요청에 API 경로 404: 워크플로를 Publish하지 않았습니다. 502: nginx가 Compose 네트워크의 `n8n`에 닿지 못합니다.
- **나중에 갱신:** `git -C ~/opsflow-repo pull --ff-only`, 위의 `cp` 두 줄 반복, `sudo docker compose restart frontend`, 브라우저에서 Ctrl+Shift+R. 파일럿에는 이를 묶은 `deploy-frontend.sh`도 있지만 내용은 기록하지 않았습니다.
- **이후 바뀐 점(2026-12-19, Phase 5F·5G):** 저장소의 템플릿과 override는 이제 접수 웹과 관리자 페이지를 로그인 하나 뒤에 두고, `.env`의 `OPSFLOW_BACKEND_KEY`, `OPSFLOW_SESSION_SECRET`과 로그인 파일 `frontend/auth/users`가 필요합니다. 새로 구축하거나 갱신할 때 복사하기 전에 [Phase 5F 가이드](phase-5f.md#한국어)의 5F.2.1, 5F.2.2, 5F.2.6을 먼저 하고, 이 단계의 복사와 재시작은 5F.2.7로 대신합니다. 이후 로그인 없이 `/`를 열면 로그인 페이지 `/login/`으로 가므로, 5F.2.8의 로그인한 curl로 확인합니다.
- **근거:** 기록됨(명령, override, 결과).

> **자리표시자** `<JIRA_SITE>`: [Phase 3의 3.4](phase-3.md#34-생성-메타데이터-읽고-id-적기)에서 확인한 Jira 호스트. 예: `<name>.atlassian.net`.

#### 5A.10 브라우저에서 등록

- **화면:** Tabby *Private VM* 프로필, 이어서 Windows 브라우저.
- **할 일:** *Local* 포워딩 `<LOCAL_PORT>` → `127.0.0.1:8080`을 추가하고([Phase 1의 1.8](phase-1.md#18-tabby에-접속-저장하기)) 다시 연결합니다. `http://localhost:<LOCAL_PORT>/?mock=1`을 열어 API 호출 없이 가상 응답으로 화면을 확인합니다. 그다음 `?mock=1` 없이 열어 가상 요청을 붙여 넣고, 초안을 검토하고, 담당자(또는 「미배정」)를 고른 뒤 등록합니다.
- **성공 시:** 결과 화면에 새 Jira 키와 링크가 보이고, 이슈에 검토한 제목, 불릿, `본문` 블록, 담당자가 들어 있으며, 보고자는 서비스 계정 `opsflow-bot`입니다(2026-12-19 검증).
- **실패 시 확인:** *결과 확인 필요* 메시지는 API가 200·400·409 외의 결과를 돌려준 것입니다. 다시 보내지 말고 n8n **Executions**와 Jira에서 그 접수 ID부터 확인합니다.
- **근거:** 기록됨(브라우저 등록 1건).

> **자리표시자** `<LOCAL_PORT>`: PC에서 비어 있는 포트. 다른 프로그램이 쓰지 않으면 `8080`도 됩니다. PowerShell에서 `netstat -ano | findstr :<LOCAL_PORT>`로 확인합니다(출력이 없으면 비어 있음).

#### 5A.11 생성 결과 미확정 시 복구 (보류)

- **할 일(재개할 때):** 원래 접수 ID를 유지하고, Jira를 제목과 만든 시각으로 검색해(`OpsFlow 접수 ID` 필드는 2026-12-20에 없앰) 정확히 일치할 때만 키를 연결합니다. 검색 결과가 한 번 비었다고 Jira가 만들지 않았다고 판단하지 않습니다.
- **근거:** 설계만 있음. [구축 계획](../oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)을 참고하세요.

### 완료 확인

승인된 가상 제출 1건이 Jira 이슈 1건을 만들고, 미리보기만 한 건, 같은 접수 ID, 결과가 미확정인 건은 이슈를 더 만들지 않습니다.

---

**References / 참고 문서**

- [n8n: Webhook node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/)
- [n8n: Respond to Webhook](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.respondtowebhook/)
- [n8n: If node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.if/)
- [n8n: Postgres node](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.postgres/)
- [n8n: HTTP Request node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/)
- [Jira REST API v3: Create issue](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-post)
- [Atlassian Document Format](https://developer.atlassian.com/cloud/jira/platform/apis/document/structure/)
- [PostgreSQL: INSERT … ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html)
- [nginx Docker image: using environment variables in templates](https://hub.docker.com/_/nginx)
- [Docker Compose: merge (override files)](https://docs.docker.com/compose/how-tos/multiple-compose-files/merge/)
