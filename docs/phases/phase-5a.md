# Phase 5A guide: create test issues after review (submit API and intake web)

[English](#phase-5a-guide-create-test-issues-after-review-submit-api-and-intake-web) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Verified (synthetic):** submit returns 400 with field errors for an invalid request, 200 with one new test issue, and 409 for the same intake ID without a second issue; nginx serves only the page and the two API paths, on `127.0.0.1:8080`; one browser submission through SSH forwarding created one test issue. Records are in the [rollout plan, Phase 5A](../oci-rollout-plan.md#phase-5a-create-test-issues-after-review).
- **Partly verified:** a Customer value not in Jira returns HTTP 500 (should become 400).
- **Not verified:** model error or timeout, a second engineer's access.
- **On hold:** recovery after an uncertain create (Jira may have created an issue but the key was not recorded).
- The submit workflow, the guard table's DDL and the `intake-web` Compose service are not in this repository; see *Not yet recorded*.

## Before you start

- [Phase 4](phase-4.md) is complete and the draft API answers from the VM.
- The page files in [`web/intake/`](../../web/intake/) and the [nginx template](../../deploy/nginx/templates/intake-web.conf.template).

## Steps

### 5A.1 Check the intake guard table

- **Where:** VM shell, in the pilot Compose folder.
- **Do:** confirm the table that reserves each intake ID before the Jira POST.
- **Paste:**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_app -d opsflow -c '\d jira_submission_guard'
  ```

- **Success:** the table's columns and a unique key on the intake ID are listed. Copy the structure (not the rows) into a migration under `db/migrations/` in a separate change.
- **If it fails:** `Did not find any relation`: the table is missing; the submit API cannot prevent duplicates until it exists.
- **Source:** Recorded (table name in the [naming rules](../../workflows/README.md#naming)); the structure was not recorded.

### 5A.2 Build the submit workflow

- **Where:** n8n → **Create workflow**.
- **Do:** name it `opsflow-intake-submit-api`. Webhook: **HTTP Method** `POST`, **Path** `opsflow/intake/v1/submit`, **Authentication** *Header Auth* with `opsflow-intake-webhook-key`, **Respond** *Using 'Respond to Webhook' Node*. Keep this order:
  1. Validate every field again (`400 invalid` with field errors).
  2. Map Customer and origin names to option IDs from current create metadata.
  3. Read `opsflow-oci-msp-team` again; reject an assignee who is not an active member (`400 invalid`, field `assignee_account_id`).
  4. Claim the intake ID in `jira_submission_guard` (`409 duplicate` if it exists).
  5. Create the Jira issue: reviewed bullets as ADF bullets, then the pasted text in a separate block with line breaks kept; the intake ID goes to the correlation field, not the description. Keep raw POST retries off.
  6. Store the Jira key and mark the record succeeded (`200 created`, or `200 created_unrecorded` with `jira_key` if the key could not be stored).
- **Success:** the order above; anything else the page shows as unknown and does not resend.
- **Source:** Recorded as order and responses ([rollout plan](../oci-rollout-plan.md#phase-5a-create-test-issues-after-review), [intake web README](../../web/intake/README.md)); node settings not recorded.

### 5A.3 Publish and check 400, 200 and 409 from the VM

- **Where:** n8n **Publish** (for example `v1.0.0 - 등록 API 최초 구성`), then VM shell.
- **Do:** first get a fresh draft from the draft API (Phase 4, step 4.6) and copy its `intake_id`, one name from `options.customers`, one from `options.origins` and one `account_id` from `options.assignees`. Put those four values into the body below, replacing the `<...>` placeholders. The valid body creates **one test issue** in the test space.
- **Paste:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/intake/v1/submit
  key=$(sed -n 's/^OPSFLOW_INTAKE_WEBHOOK_KEY=//p' "$HOME/opsflow-pilot/.env")
  # 1) Invalid: empty title and no bullets -> 400
  curl -sS -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" \
    -d '{"intake_id":"<intake_id from the draft>","source_channel":"email","source_text":"[가상 요청] 테스트","title":"","bullets":[]}'; echo
  # 2) Valid body, sent twice -> 200 then 409
  cat > /tmp/opsflow-submit.json <<'JSON'
  {"intake_id":"<intake_id from the draft>","source_channel":"email","source_text":"[가상 요청] 테스트 대시보드 접속이 지연됩니다.\n접속 지연을 확인해 주세요.","title":"[가상] 테스트 대시보드 접속 지연","customer":"<a name from options.customers>","contact":"가상 담당자","origin":"<a name from options.origins>","start_date":"2030-01-15","assignee_account_id":"<an account_id from options.assignees>","assignee_name":"가상 담당 엔지니어","bullets":[{"label":"현상","text":"테스트 대시보드 접속이 지연됨"},{"label":"요청","text":"접속 지연 원인 확인 요청"}]}
  JSON
  for i in 1 2; do curl -sS -w ' HTTP %{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" --data-binary @/tmp/opsflow-submit.json; done
  rm /tmp/opsflow-submit.json; unset key
  ```

- **Success:** call 1 returns 400 with field errors; the valid body returns `created` with a `jira_key` and `HTTP 200`, then `duplicate` with `HTTP 409`. Jira has exactly one new test issue.
- **If it fails:**
  - `HTTP 500` on the valid body: a Customer or origin name that is not in Jira gives 500 today; copy the names exactly from the draft response.
  - `400` on `assignee_account_id`: the account is no longer an active group member.
  - Two issues for one intake ID: stop and check 5A.1; the claim is not taking effect.
- **Source:** Recorded (results); the commands are reconstructed.

### 5A.4 Serve the intake web

- **Where:** VM shell.
- **Do:** run the `intake-web` nginx service in the pilot Compose project with the page files, the [nginx template](../../deploy/nginx/templates/intake-web.conf.template) under `/etc/nginx/templates/`, host port `127.0.0.1:8080`, and `OPSFLOW_INTAKE_WEBHOOK_KEY` (and optionally `OPSFLOW_JIRA_BROWSE_BASE`) from the private `.env`. Then check the paths.
- **Paste:**

  ```bash
  for p in / /assets/app.js /rest/login /webhook-test/x; do printf '%s ' "$p"; curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:8080$p"; done
  sudo ss -ltnp | grep ':8080'
  ```

- **Success:** `/` and `/assets/app.js` return `200`; `/rest/login` and `/webhook-test/x` return `404`; the listener is `127.0.0.1:8080` only.
- **If it fails:** a listener on `0.0.0.0:8080` exposes the page beyond the VM; fix the port mapping before continuing. A 502 on the API paths means nginx cannot reach the `n8n` service on the Compose network.
- **Source:** Recorded (results and template); the Compose service definition was not recorded.

### 5A.5 Submit from the browser

- **Where:** Tabby *Private VM* profile, then the Windows browser.
- **Do:** add a *Local* forward from a free local port to `127.0.0.1:8080` and reconnect. Open `http://localhost:<local port>/?mock=1` first to check the screens with synthetic responses and no API call. Then open it without `?mock=1`, paste a synthetic request, review the draft, choose an assignee, and register.
- **Success:** the result screen shows the new Jira key; the issue in the test space has the reviewed title, bullets, the source block and the assignee.
- **If it fails:** an *unknown result* message means the API returned something other than 200, 400 or 409. Do not resend from the page; check n8n **Executions** and Jira for the intake ID first.
- **Source:** Recorded (one browser submission); the local port used was not recorded.

### 5A.6 Recover after an uncertain create (on hold)

- **Do (when resumed):** keep the original intake ID; search Jira by the correlation field; attach the key only on an exact match. One empty search result does not prove that Jira did not create an issue.
- **Source:** Design only; see the [rollout plan](../oci-rollout-plan.md#phase-5a-create-test-issues-after-review).

## Exit check

One approved synthetic submission produces one Jira issue; preview only, a repeated intake ID and an unresolved create produce no further issue.

## Not yet recorded

- The `intake-web` service definition in the pilot's `compose.yaml`. Check with `sudo docker compose config --no-interpolate intake-web` on the VM, remove secrets, and add it to [`deploy/`](../../deploy/) in a separate change.
- The `jira_submission_guard` structure (step 5A.1) and the exported submit workflow (see [Phase 4](phase-4.md#not-yet-recorded)).
- The Jira create request body (ADF layout).

---

## 한국어

### 상태와 범위

- **검증(가상 데이터):** 등록 API가 잘못된 요청에 400과 필드별 오류, 정상 요청에 200과 새 테스트 이슈 1건, 같은 접수 ID에 409를 돌려주고 이슈를 더 만들지 않음. nginx는 페이지와 API 두 경로만 `127.0.0.1:8080`에서 제공. SSH 포워딩을 거친 브라우저 등록 1건이 테스트 이슈 1건을 만듦. 기록은 [구축 계획 Phase 5A](../oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)에 있습니다.
- **일부 검증:** Jira에 없는 고객사 값은 HTTP 500(400으로 바꿔야 함).
- **미검증:** 모델 오류·시간 초과, 두 번째 엔지니어 접근.
- **보류:** 생성 결과가 미확정일 때 복구(Jira는 이슈를 만들었을 수 있는데 키를 저장하지 못한 경우).
- 등록 워크플로, 선점 테이블 DDL, `intake-web` Compose 서비스는 이 저장소에 없습니다. *아직 기록되지 않은 것*을 참고하세요.

### 시작 전에

- [Phase 4](phase-4.md#한국어)를 마쳐 VM에서 초안 API가 응답합니다.
- [`web/intake/`](../../web/intake/)의 페이지 파일과 [nginx 템플릿](../../deploy/nginx/templates/intake-web.conf.template).

### 단계

#### 5A.1 접수 선점 테이블 확인

- **화면:** VM 셸, 파일럿 Compose 폴더.
- **할 일:** Jira POST 전에 접수 ID를 선점하는 테이블을 확인합니다.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose exec -T postgres psql -U opsflow_app -d opsflow -c '\d jira_submission_guard'
  ```

- **성공 시:** 테이블의 열과 접수 ID의 고유 키가 보입니다. 행이 아닌 구조만 별도 변경에서 `db/migrations/`의 마이그레이션으로 옮깁니다.
- **실패 시 확인:** `Did not find any relation`: 테이블이 없습니다. 테이블이 생기기 전에는 등록 API가 중복을 막지 못합니다.
- **근거:** 기록됨([이름 규칙](../../workflows/README.md#이름-규칙)의 테이블 이름). 구조는 기록하지 않았습니다.

#### 5A.2 등록 워크플로 만들기

- **화면:** n8n → **Create workflow**.
- **할 일:** 이름은 `opsflow-intake-submit-api`. Webhook은 **HTTP Method** `POST`, **Path** `opsflow/intake/v1/submit`, **Authentication** *Header Auth*(`opsflow-intake-webhook-key`), **Respond** *Using 'Respond to Webhook' Node*. 아래 순서를 지킵니다.
  1. 모든 필드를 다시 검증합니다(`400 invalid`와 필드별 오류).
  2. 고객사·발생 경로 이름을 현재 생성 메타데이터의 옵션 ID로 바꿉니다.
  3. `opsflow-oci-msp-team`을 다시 읽고, 활성 멤버가 아닌 담당자는 거부합니다(`400 invalid`, 필드 `assignee_account_id`).
  4. `jira_submission_guard`에 접수 ID를 선점합니다(이미 있으면 `409 duplicate`).
  5. Jira 이슈를 만듭니다. 검토한 불릿을 ADF 불릿으로, 그 아래 붙여넣은 원문을 줄바꿈을 살린 별도 블록으로 넣고, 접수 ID는 설명이 아니라 대조 필드에 넣습니다. raw POST 자동 재시도는 끕니다.
  6. Jira 키를 저장하고 성공으로 표시합니다(`200 created`, 키를 저장하지 못하면 `jira_key`와 함께 `200 created_unrecorded`).
- **성공 시:** 위 순서대로 동작합니다. 그 밖의 결과는 페이지가 확인 필요로 표시하고 다시 보내지 않습니다.
- **근거:** 순서와 응답으로 기록됨([구축 계획](../oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록), [접수 웹 README](../../web/intake/README.md#한국어)). 노드 설정은 기록하지 않았습니다.

#### 5A.3 Publish하고 VM에서 400·200·409 확인

- **화면:** n8n **Publish**(예: `v1.0.0 - 등록 API 최초 구성`), 이어서 VM 셸.
- **할 일:** 먼저 초안 API(Phase 4의 4.6)로 새 초안을 받아 `intake_id`, `options.customers`의 이름 하나, `options.origins`의 이름 하나, `options.assignees`의 `account_id` 하나를 복사합니다. 이 네 값을 아래 본문의 `<...>` 자리에 넣습니다. 정상 본문은 테스트 스페이스에 **테스트 이슈 1건**을 만듭니다.
- **붙여 넣을 내용:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/intake/v1/submit
  key=$(sed -n 's/^OPSFLOW_INTAKE_WEBHOOK_KEY=//p' "$HOME/opsflow-pilot/.env")
  # 1) 잘못된 요청: 빈 제목, 불릿 없음 -> 400
  curl -sS -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" \
    -d '{"intake_id":"<초안의 intake_id>","source_channel":"email","source_text":"[가상 요청] 테스트","title":"","bullets":[]}'; echo
  # 2) 정상 본문을 두 번 전송 -> 200, 409
  cat > /tmp/opsflow-submit.json <<'JSON'
  {"intake_id":"<초안의 intake_id>","source_channel":"email","source_text":"[가상 요청] 테스트 대시보드 접속이 지연됩니다.\n접속 지연을 확인해 주세요.","title":"[가상] 테스트 대시보드 접속 지연","customer":"<options.customers의 이름>","contact":"가상 담당자","origin":"<options.origins의 이름>","start_date":"2030-01-15","assignee_account_id":"<options.assignees의 account_id>","assignee_name":"가상 담당 엔지니어","bullets":[{"label":"현상","text":"테스트 대시보드 접속이 지연됨"},{"label":"요청","text":"접속 지연 원인 확인 요청"}]}
  JSON
  for i in 1 2; do curl -sS -w ' HTTP %{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" --data-binary @/tmp/opsflow-submit.json; done
  rm /tmp/opsflow-submit.json; unset key
  ```

- **성공 시:** 1번은 400과 필드별 오류, 정상 본문은 `created`와 `jira_key`, `HTTP 200`, 이어서 `duplicate`와 `HTTP 409`가 나옵니다. Jira에는 새 테스트 이슈가 정확히 1건입니다.
- **실패 시 확인:**
  - 정상 본문에 `HTTP 500`: Jira에 없는 고객사·발생 경로 이름은 현재 500을 냅니다. 초안 응답의 이름을 그대로 복사합니다.
  - `assignee_account_id`로 `400`: 그 계정이 더 이상 그룹의 활성 멤버가 아닙니다.
  - 접수 ID 하나에 이슈 2건: 멈추고 5A.1을 확인합니다. 선점이 작동하지 않는 것입니다.
- **근거:** 기록됨(결과). 명령은 재구성.

#### 5A.4 접수 웹 띄우기

- **화면:** VM 셸.
- **할 일:** 파일럿 Compose 프로젝트에서 `intake-web` nginx 서비스를 실행합니다. 페이지 파일, `/etc/nginx/templates/` 아래 [nginx 템플릿](../../deploy/nginx/templates/intake-web.conf.template), 호스트 포트 `127.0.0.1:8080`, 비공개 `.env`의 `OPSFLOW_INTAKE_WEBHOOK_KEY`(선택: `OPSFLOW_JIRA_BROWSE_BASE`)를 씁니다. 그다음 경로를 확인합니다.
- **붙여 넣을 내용:**

  ```bash
  for p in / /assets/app.js /rest/login /webhook-test/x; do printf '%s ' "$p"; curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:8080$p"; done
  sudo ss -ltnp | grep ':8080'
  ```

- **성공 시:** `/`, `/assets/app.js`는 `200`, `/rest/login`, `/webhook-test/x`는 `404`이고, 수신 주소는 `127.0.0.1:8080`뿐입니다.
- **실패 시 확인:** `0.0.0.0:8080`에서 수신하면 VM 밖으로 페이지가 열립니다. 계속하기 전에 포트 매핑을 고칩니다. API 경로에서 502가 나면 nginx가 Compose 네트워크의 `n8n` 서비스에 닿지 못하는 것입니다.
- **근거:** 기록됨(결과와 템플릿). Compose 서비스 정의는 기록하지 않았습니다.

#### 5A.5 브라우저에서 등록

- **화면:** Tabby *Private VM* 프로필, 이어서 Windows 브라우저.
- **할 일:** 비어 있는 로컬 포트에서 `127.0.0.1:8080`으로 가는 *Local* 포워딩을 추가하고 다시 연결합니다. 먼저 `http://localhost:<로컬 포트>/?mock=1`을 열어 API 호출 없이 가상 응답으로 화면을 확인합니다. 그다음 `?mock=1` 없이 열어 가상 요청을 붙여 넣고, 초안을 검토하고, 담당자를 고른 뒤 등록합니다.
- **성공 시:** 결과 화면에 새 Jira 키가 보이고, 테스트 스페이스의 이슈에 검토한 제목, 불릿, 원문 블록, 담당자가 들어 있습니다.
- **실패 시 확인:** *결과 확인 필요* 메시지는 API가 200·400·409 외의 결과를 돌려준 것입니다. 페이지에서 다시 보내지 말고, n8n **Executions**와 Jira에서 그 접수 ID부터 확인합니다.
- **근거:** 기록됨(브라우저 등록 1건). 사용한 로컬 포트는 기록하지 않았습니다.

#### 5A.6 생성 결과 미확정 시 복구 (보류)

- **할 일(재개할 때):** 원래 접수 ID를 유지하고, 대조 필드로 Jira를 검색해 정확히 일치할 때만 키를 연결합니다. 검색 결과가 한 번 비었다고 Jira가 만들지 않았다고 판단하지 않습니다.
- **근거:** 설계만 있음. [구축 계획](../oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)을 참고하세요.

### 완료 확인

승인된 가상 제출 1건이 Jira 이슈 1건을 만들고, 미리보기만 한 건, 같은 접수 ID, 결과가 미확정인 건은 이슈를 더 만들지 않습니다.

### 아직 기록되지 않은 것

- 파일럿 `compose.yaml`의 `intake-web` 서비스 정의. VM에서 `sudo docker compose config --no-interpolate intake-web`으로 확인하고 비밀값을 지운 뒤 별도 변경에서 [`deploy/`](../../deploy/)에 추가합니다.
- `jira_submission_guard` 구조(5A.1)와 내보낸 등록 워크플로([Phase 4](phase-4.md#아직-기록되지-않은-것) 참고).
- Jira 생성 요청 본문(ADF 구성).
