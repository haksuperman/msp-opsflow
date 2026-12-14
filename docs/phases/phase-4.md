# Phase 4 guide: no-write intake preview (draft API)

[English](#phase-4-guide-no-write-intake-preview-draft-api) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Verified (synthetic):** a draft with a title, variable bullets, Customer and origin options and the start date; the header credential (403 without it, 200 with it). Records are in the [rollout plan, Phase 4 and 5A](../oci-rollout-plan.md#phase-4-build-a-no-write-intake-preview).
- **Not verified:** the 15–20 synthetic input suite, model error or timeout handling.
- The draft API makes no Jira write. Writing is [Phase 5A](phase-5a.md).
- The workflow is not exported to this repository. Steps 4.3 to 4.5 name what each part does, but its real node settings are listed under *Not yet recorded*.

## Before you start

- Phase 3 steps 3.2 to 3.7 are done: the test space, fields, team group, scoped token and Cloud ID exist.
- The webhook header value exists as `OPSFLOW_INTAKE_WEBHOOK_KEY` in the pilot's private `.env`. To create one, run `openssl rand -hex 32` on the VM and add the line by editing the file; do not echo it into shell history.
- API contract: [intake web README](../../web/intake/README.md) (request and response fields).

## Steps

### 4.1 Create the header credential

- **Where:** n8n → **Credentials** → **Add credential** → *Header Auth*.
- **Do:** credential name `opsflow-intake-webhook-key`; **Name** `X-OpsFlow-Intake-Key`; **Value** the same value as `OPSFLOW_INTAKE_WEBHOOK_KEY`.
- **Success:** the credential saves. Both intake workflows use it.
- **If it fails:** a different value from `.env` gives 403 in 4.6.
- **Source:** Recorded (header name in the [nginx template](../../deploy/nginx/templates/intake-web.conf.template); credential name in the [naming rules](../../workflows/README.md#naming)).

### 4.2 Create the workflow and webhook

- **Where:** n8n → **Overview** → **Create workflow**.
- **Do:** name the workflow `opsflow-intake-draft-api`. Add a **Webhook** node named `Webhook - 초안 요청 수신`:
  - **HTTP Method:** `POST`
  - **Path:** `opsflow/intake/v1/draft` (fixed text, not an Expression)
  - **Authentication:** *Header Auth*, credential `opsflow-intake-webhook-key`
  - **Respond:** *Using 'Respond to Webhook' Node*
- **Success:** the node's production URL ends with `/webhook/opsflow/intake/v1/draft`.
- **Source:** Recorded (path and workflow name); the Respond setting is reconstructed from the response codes the page expects.

### 4.3 Validate input and assign the intake ID

- **Do:** accept only `source_channel` (`email`, `messaging`, `phone`) and non-empty `source_text`. Create the `intake_id` and `submitted_at` returned to the page.
- **Success:** an invalid body gets a 400 response; a valid body continues.
- **Source:** Recorded as a contract only ([intake web README](../../web/intake/README.md)). Node settings not recorded.

### 4.4 Ask OCI Generative AI for the draft

- **Do:** one chat request that returns a title, Customer and contact only when explicit in the source, a start date only when the source states it, and one to four labeled bullets in concise Korean. Unknown values stay empty.
- **Success:** the node returns valid JSON with those keys for a synthetic input.
- **If it fails:** a model error or timeout must not produce a draft that looks complete. This path is not verified.
- **Source:** Recorded as a requirement ([IN-02](../requirements.md)). Endpoint, authentication, model and prompt not recorded.

### 4.5 Read Jira options and build the response

- **Do:**
  1. Read create metadata (see [Phase 3, step 3.4](phase-3.md#34-read-create-metadata)) and collect the `고객사` and `발생 경로` option names.
  2. `Jira - 담당자 그룹 조회`: `GET https://api.atlassian.com/ex/jira/<cloud ID>/rest/api/3/group/member` for `opsflow-oci-msp-team`, with the read-only scoped credential. Keep active members only.
  3. `Code - 초안 응답 구성` builds `status`, `intake_id`, `submitted_at`, `source_channel`, `draft`, and `options` (`customers`, `origins`, `assignees` or `null` if the group lookup failed); then **Respond to Webhook** returns it.
- **Success:** the response matches the draft response in the [intake web README](../../web/intake/README.md).
- **Source:** Recorded (node names, endpoint and scopes in [workflows](../../workflows/README.md#jira-credentials); response fields in the intake web README). Other node names and settings not recorded.

### 4.6 Publish and call it from the VM

- **Where:** n8n editor → **Publish**, then VM shell.
- **Do:** publish with a version name such as `v1.0.0 - 초안 API 최초 구성` ([publish rules](../../workflows/README.md#publish-versions)). Then call the production webhook twice, without and with the header. The key is read from `.env` into a variable and not printed.
- **Paste:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/intake/v1/draft
  body='{"source_channel":"email","source_text":"[가상 요청] 테스트 대시보드 접속이 지연됩니다.\n접속 지연을 확인해 주세요."}'
  curl -sS -o /dev/null -w '%{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -d "$body"
  key=$(sed -n 's/^OPSFLOW_INTAKE_WEBHOOK_KEY=//p' "$HOME/opsflow-pilot/.env")
  curl -sS -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" -d "$body" | python3 -m json.tool
  unset key
  ```

- **Success:** the first call prints `403`. The second prints JSON with `"status": "ok"`, an `intake_id`, a `draft` with a title and bullets, and `options.customers` from Jira.
- **If it fails:**
  - `404` with "webhook is not registered": the workflow is not published, or the path differs.
  - `403` with the header: the credential value and `.env` differ.
  - `500` or a timeout: open n8n → **Executions** and find the failed node.
- **Source:** Recorded (403 and 200 results in the [rollout plan](../oci-rollout-plan.md#phase-5a-create-test-issues-after-review)); the commands are reconstructed.

### 4.7 Run the synthetic input suite (not verified)

- **Do:** prepare 15–20 synthetic Korean inputs covering email, messaging and phone, an OCI notice, a missing customer, an ambiguous customer, missing evidence and a model failure. For each, record expected and actual title, Customer, contact, start date, bullets and the edits a reviewer made.
- **Success:** a table of agreement and edit counts, kept with the rollout plan's Phase 4 record.
- **Source:** Not done.

## Exit check

The production draft webhook answers 403 without the header and a complete draft with Jira options with it, and nothing is written to Jira.

## Not yet recorded

- Validation and intake ID node settings, the OCI GenAI call (endpoint, authentication, model and prompt), the create-metadata node, and the full node order. Export the workflow from n8n (**⋯** → **Download**), remove credentials, pinned data and IDs, and add it to `workflows/` per the [workflows README](../../workflows/README.md).

---

## 한국어

### 상태와 범위

- **검증(가상 데이터):** 제목, 가변 불릿, 고객사·발생 경로 선택지, 시작일을 담은 초안과 헤더 인증(헤더 없으면 403, 있으면 200). 기록은 [구축 계획 Phase 4·5A](../oci-rollout-plan.md#phase-4-붙여넣기--분석--수정-가능한-미리보기)에 있습니다.
- **미검증:** 가상 입력 15~20건 검증, 모델 오류·시간 초과 처리.
- 초안 API는 Jira에 쓰지 않습니다. 쓰기는 [Phase 5A](phase-5a.md#한국어)입니다.
- 워크플로는 이 저장소에 내보내지 않았습니다. 4.3~4.5는 각 부분이 하는 일을 적었고, 실제 노드 설정은 *아직 기록되지 않은 것*에 적었습니다.

### 시작 전에

- Phase 3의 3.2~3.7을 마쳐 테스트 스페이스, 필드, 팀 그룹, 범위 지정 토큰, Cloud ID가 있습니다.
- 파일럿의 비공개 `.env`에 Webhook 헤더 값 `OPSFLOW_INTAKE_WEBHOOK_KEY`가 있습니다. 새로 만들 때는 VM에서 `openssl rand -hex 32`로 만들고 편집기로 파일에 한 줄 추가합니다. echo로 셸 기록에 남기지 않습니다.
- API 계약: [접수 웹 README](../../web/intake/README.md#한국어)(요청·응답 필드).

### 단계

#### 4.1 헤더 인증 자격 증명 만들기

- **화면:** n8n → **Credentials** → **Add credential** → *Header Auth*.
- **할 일:** 자격 증명 이름 `opsflow-intake-webhook-key`, **Name** `X-OpsFlow-Intake-Key`, **Value**는 `OPSFLOW_INTAKE_WEBHOOK_KEY`와 같은 값.
- **성공 시:** 저장됩니다. 두 접수 워크플로가 함께 씁니다.
- **실패 시 확인:** `.env`와 값이 다르면 4.6에서 403이 납니다.
- **근거:** 기록됨(헤더 이름은 [nginx 템플릿](../../deploy/nginx/templates/intake-web.conf.template), 자격 증명 이름은 [이름 규칙](../../workflows/README.md#이름-규칙)).

#### 4.2 워크플로와 Webhook 만들기

- **화면:** n8n → **Overview** → **Create workflow**.
- **할 일:** 워크플로 이름을 `opsflow-intake-draft-api`로 하고, **Webhook** 노드를 `Webhook - 초안 요청 수신`이라는 이름으로 추가합니다.
  - **HTTP Method:** `POST`
  - **Path:** `opsflow/intake/v1/draft` (Expression이 아닌 고정 값)
  - **Authentication:** *Header Auth*, 자격 증명 `opsflow-intake-webhook-key`
  - **Respond:** *Using 'Respond to Webhook' Node*
- **성공 시:** 노드의 Production URL이 `/webhook/opsflow/intake/v1/draft`로 끝납니다.
- **근거:** 기록됨(경로와 워크플로 이름). Respond 설정은 페이지가 기대하는 응답 코드를 바탕으로 재구성.

#### 4.3 입력 검증과 접수 ID 발급

- **할 일:** `source_channel`(`email`, `messaging`, `phone`)과 비어 있지 않은 `source_text`만 받습니다. 페이지에 돌려줄 `intake_id`와 `submitted_at`을 만듭니다.
- **성공 시:** 잘못된 본문은 400 응답, 올바른 본문은 다음 노드로 갑니다.
- **근거:** 계약으로만 기록됨([접수 웹 README](../../web/intake/README.md#한국어)). 노드 설정은 기록하지 않았습니다.

#### 4.4 OCI Generative AI로 초안 만들기

- **할 일:** 채팅 요청 한 번으로 제목, 원문에 명시된 경우에만 고객사·고객담당자, 원문에 적힌 경우에만 시작일, 간결한 한국어 불릿 1~4개(항목 이름 포함)를 받습니다. 모르는 값은 비워 둡니다.
- **성공 시:** 가상 입력에 대해 그 키를 가진 올바른 JSON이 나옵니다.
- **실패 시 확인:** 모델 오류나 시간 초과가 완성된 것처럼 보이는 초안을 만들면 안 됩니다. 이 경로는 미검증입니다.
- **근거:** 요구사항으로 기록됨([IN-02](../requirements.md#1-고객-요청-접수)). 엔드포인트, 인증, 모델, 프롬프트는 기록하지 않았습니다.

#### 4.5 Jira 선택지 읽고 응답 만들기

- **할 일:**
  1. 생성 메타데이터를 읽어([Phase 3의 3.4](phase-3.md#34-생성-메타데이터-읽기)) `고객사`와 `발생 경로` 옵션 이름을 모읍니다.
  2. `Jira - 담당자 그룹 조회`: 읽기 전용 범위 지정 자격 증명으로 `GET https://api.atlassian.com/ex/jira/<cloud ID>/rest/api/3/group/member`를 `opsflow-oci-msp-team`에 대해 호출하고, 활성 멤버만 남깁니다.
  3. `Code - 초안 응답 구성`이 `status`, `intake_id`, `submitted_at`, `source_channel`, `draft`, `options`(`customers`, `origins`, `assignees`. 그룹 조회가 실패하면 `null`)를 만들고, **Respond to Webhook**이 돌려줍니다.
- **성공 시:** 응답이 [접수 웹 README](../../web/intake/README.md#한국어)의 초안 응답과 같습니다.
- **근거:** 기록됨(노드 이름, 엔드포인트, 범위는 [워크플로 문서](../../workflows/README.md#jira-자격-증명), 응답 필드는 접수 웹 README). 나머지 노드 이름과 설정은 기록하지 않았습니다.

#### 4.6 Publish하고 VM에서 호출

- **화면:** n8n 편집기 → **Publish**, 이어서 VM 셸.
- **할 일:** `v1.0.0 - 초안 API 최초 구성`처럼 버전 이름을 붙여 Publish합니다([Publish 규칙](../../workflows/README.md#publish-버전)). 그다음 Production Webhook을 헤더 없이 한 번, 헤더와 함께 한 번 호출합니다. 키는 `.env`에서 변수로 읽고 화면에 출력하지 않습니다.
- **붙여 넣을 내용:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/intake/v1/draft
  body='{"source_channel":"email","source_text":"[가상 요청] 테스트 대시보드 접속이 지연됩니다.\n접속 지연을 확인해 주세요."}'
  curl -sS -o /dev/null -w '%{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -d "$body"
  key=$(sed -n 's/^OPSFLOW_INTAKE_WEBHOOK_KEY=//p' "$HOME/opsflow-pilot/.env")
  curl -sS -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" -d "$body" | python3 -m json.tool
  unset key
  ```

- **성공 시:** 첫 호출은 `403`을 출력합니다. 두 번째는 `"status": "ok"`, `intake_id`, 제목과 불릿이 든 `draft`, Jira에서 읽은 `options.customers`가 있는 JSON을 출력합니다.
- **실패 시 확인:**
  - `404`와 "webhook is not registered": Publish하지 않았거나 경로가 다릅니다.
  - 헤더를 넣었는데 `403`: 자격 증명 값과 `.env` 값이 다릅니다.
  - `500` 또는 시간 초과: n8n → **Executions**에서 실패한 노드를 찾습니다.
- **근거:** 기록됨(403·200 결과는 [구축 계획](../oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)). 명령은 재구성.

#### 4.7 가상 입력 검증 (미검증)

- **할 일:** 메일·메신저·전화, OCI 공지, 고객사 없음, 모호한 고객사, 근거 누락, 모델 실패를 포함한 한국어 가상 입력 15~20건을 준비합니다. 건마다 제목, 고객사, 고객담당자, 시작일, 불릿의 기대값과 실제값, 검토자가 고친 내용을 적습니다.
- **성공 시:** 일치율과 수정 건수 표가 구축 계획의 Phase 4 기록에 남습니다.
- **근거:** 미실시.

### 완료 확인

Production 초안 Webhook이 헤더 없이는 403, 헤더와 함께는 Jira 선택지를 담은 완전한 초안을 돌려주고, Jira에는 아무것도 쓰지 않습니다.

### 아직 기록되지 않은 것

- 검증·접수 ID 노드 설정, OCI GenAI 호출(엔드포인트, 인증, 모델, 프롬프트), 생성 메타데이터 노드, 전체 노드 순서. n8n에서 워크플로를 내보내(**⋯** → **Download**) 자격 증명, 고정 데이터(pinned data), ID를 지운 뒤 [워크플로 문서](../../workflows/README.md#한국어)에 따라 `workflows/`에 추가합니다.
