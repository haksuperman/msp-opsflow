# Phase 4 guide: no-write intake preview (draft API)

[English](#phase-4-guide-no-write-intake-preview-draft-api) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Verified (synthetic):** the draft API returns a title, one to four bullets, Customer and origin options from Jira, the team assignee list, the contact (the sender, not the greeting's addressee) and a start date only when the source states it; 403 without the webhook header, 200 with it.
- **Not verified:** the 15–20 synthetic input suite; model error or timeout handling.
- The draft API makes no Jira write. Writing is [Phase 5A](phase-5a.md).
- Node names, settings and code below come from the working workflow, with real values replaced by placeholders. `Code - 초안 파싱` and two Jira URLs are reconstructed; each step says so.

## Before you start

- Phase 3 is complete: the request space, fields, group, tokens and n8n credentials exist, and you have the IDs from steps 3.4 and 3.5.
- Contract with the web page: [intake web README](../../web/intake/README.md).

## Workflow at a glance

`Webhook - 초안 요청 수신` → `Set - 입력 정규화` → `OCI GenAI - 초안 생성` → `Code - 초안 파싱` → `Jira - 생성 메타데이터 조회` → `Jira - 담당자 그룹 조회` → `Code - 초안 응답 구성` → `Respond - 초안 응답`

## Steps

### 4.1 Create the webhook key and credential

- **Where:** VM shell in `<OPS_DIR>`, then n8n → **Create Credential** → *Header Auth*.
- **Do:** add the key to `.env` without printing it, then create the credential `opsflow-frontendhook-key` with **Name** `X-OpsFlow-Intake-Key` and **Value** `<WEBHOOK_KEY>`.
- **Paste:**

  ```bash
  sudo grep -q '^OPSFLOW_INTAKE_WEBHOOK_KEY=' .env || printf 'OPSFLOW_INTAKE_WEBHOOK_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -q '^OPSFLOW_JIRA_BROWSE_BASE=' .env || echo 'OPSFLOW_JIRA_BROWSE_BASE=' | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_INTAKE_WEBHOOK_KEY=\|^OPSFLOW_JIRA_BROWSE_BASE=' .env
  ```

- **Success:** the last command prints `2`; the credential saves.
- **Source:** Recorded.

> **Placeholder** `<WEBHOOK_KEY>`: show it only on your own screen with `sudo grep '^OPSFLOW_INTAKE_WEBHOOK_KEY=' .env | cut -d= -f2-` and copy it into the credential. Do not paste it into chat or files.

### 4.1b Paste the workflow (quick way)

- **Where:** the paste page of [step 3.8b](phase-3.md#38b-enter-your-values-and-copy-the-workflows), then n8n.
- **Do:** paste `opsflow-intake-draft-api`, then go to **4.9**. Steps 4.2 to 4.8 explain each node; use them to build by hand or to change a node.
- **Success:** 8 nodes, no red warning.
- **If it fails:** see the red-warning notes in [step 3.8b](phase-3.md#38b-enter-your-values-and-copy-the-workflows).
- **Source:** Run on 2026-12-22: pasted into an empty n8n 3.4.4 and run to the end against mock Jira, GenAI and Slack servers. Not connected to the real services.

### 4.2 Create the workflow and webhook

- **Where:** n8n → **Overview** → **Create workflow**.
- **Do:** name `opsflow-intake-draft-api`, tags `opsflow`, `intake`, `api`. Add **Webhook**, named `Webhook - 초안 요청 수신`: **HTTP Method** `POST`; **Path** `opsflow/intake/v1/draft` (fixed text); **Authentication** *Header Auth*, credential `opsflow-frontendhook-key`; **Respond** *Using 'Respond to Webhook' Node*.
- **Success:** the production URL ends with `/webhook/opsflow/intake/v1/draft`.
- **Source:** Recorded.

### 4.3 Normalize the input

- **Do:** add **Edit Fields (Set)**, named `Set - 입력 정규화`, mode *Manual Mapping*. Add three String fields; switch each value to **Expression** and paste:

  | Field | Expression |
  | --- | --- |
  | `접수 경로` | `{{ ({ email: '메일', messaging: '메신저', phone: '유선' })[$json.body.source_channel] ?? '' }}` |
  | `상세 내용` | `{{ $json.body.source_text ?? '' }}` |
  | `submittedAt` | `{{ $now.setZone('Asia/Seoul').toISO() }}` |

- **Success:** with a test event the node outputs the three keys.
- **If it fails:** the labels must match the `소통 채널` options in Jira (`메일`, `메신저`, `유선`).
- **Source:** Recorded.

### 4.4 Ask OCI Generative AI for the draft

- **Do:** add **HTTP Request**, named `OCI GenAI - 초안 생성`: **Method** `POST`; **URL** `<OCI_GENAI_CHAT_URL>`; **Authentication** `opsflow-genai-api-key`; **Send Body** on, *JSON*, *Using JSON*, switched to **Expression**. Paste the whole content of [`genai-body.expression.txt`](../../workflows/opsflow-intake-draft-api/genai-body.expression.txt). It asks `openai.gpt-oss-120b` for `title`, `customer_company`, `customer_contact` (the writer or sender, never the addressee in the greeting, CC or MSP staff), `start_date` (only when the source states the first-contact day) and one to four `bullet_points`.
- **Success:** the preview under the field is not red, and a test run returns a chat completion whose message content is a JSON object with those keys.
- **If it fails:** a red preview is an Expression syntax error. A 401 or 404 points to the URL or credential.
- **Source:** Recorded (body). The URL is from the OCI documentation (checked 2026-12-22), not from the original node.

> **Placeholders**
> - `<OCI_GENAI_CHAT_URL>`: `https://inference.generativeai.<OCI_REGION>.oci.oraclecloud.com/openai/v1/chat/completions`, the OpenAI-compatible chat endpoint.
> - `<OCI_REGION>`: the region identifier where you made the GenAI key, for example `us-chicago-1`. The model must be offered there ([Phase 0, step 0.5](phase-0.md#05-check-the-genai-model)).
>
> **Note** `opsflow-genai-api-key` is the *Bearer Auth* credential for the model endpoint ([Phase 3, step 3.8](phase-3.md#38-create-the-n8n-credentials)).

### 4.5 Parse the model response

- **Do:** add **Code**, named `Code - 초안 파싱`, *Run Once for All Items*, JavaScript. Paste [`code-draft-parse.js`](../../workflows/opsflow-intake-draft-api/code-draft-parse.js).
- **Success:** output keys `submission_id` (`opsflow-<execution ID>`), `title`, `customer_company`, `customer_contact`, `start_date`, `bullet_points`.
- **If it fails:** "AI 응답을 JSON으로 읽지 못했습니다" means the model answered with text that is not JSON; check the GenAI node's output.
- **Source:** Reconstructed. The output keys are recorded (the next nodes read them); the original code was not kept.

### 4.6 Read Jira create metadata

- **Do:** add **HTTP Request**, named `Jira - 생성 메타데이터 조회`: **Method** `GET`; **URL** `<JIRA_API_BASE>/rest/api/3/issue/createmeta/<JIRA_PROJECT_KEY>/issuetypes/<ISSUE_TYPE_ID>`; **Authentication** *Generic Credential Type* → *Basic Auth* → `opsflow-jira-bot-work`.
- **Success:** the output has a `fields` list with `고객사` and `발생 경로` and their `allowedValues`.
- **If it fails:** 400 "cloudId or product name are not provided" means the Cloud ID is missing from the URL. 401 means the token or its scopes.
- **Source:** Base URL recorded; the path is reconstructed from the Jira API.

> **Placeholders** `<JIRA_API_BASE>`, `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`: see [Phase 3, steps 3.2 to 3.5](phase-3.md#34-read-create-metadata-and-note-the-ids). The credential `opsflow-jira-bot-work` is in [step 3.8](phase-3.md#38-create-the-n8n-credentials).

### 4.7 Read the team group

- **Do:** add **HTTP Request**, named `Jira - 담당자 그룹 조회`: **Method** `GET`; **URL** `<JIRA_API_BASE>/rest/api/3/group/member?groupname=<JIRA_TEAM_GROUP>&includeInactiveUsers=false&maxResults=50`; credential `opsflow-jira-bot-group-read` (*Basic Auth*). **Settings** tab: **Always Output Data** on, **On Error** *Continue*.
- **Success:** **Execute step** shows a `values` list with each member's `accountId` and `displayName`.
- **If it fails:** 401 "scope does not match": the token needs the granular scopes in [Phase 3, step 3.7](phase-3.md#37-create-the-service-account-and-its-api-tokens). 404: the group name is wrong. A failure here does not stop the draft; the page then offers only 「미배정」.
- **Source:** Recorded.

### 4.8 Build and return the response

- **Do:** add **Code**, named `Code - 초안 응답 구성`, *Run Once for All Items*, JavaScript. Paste [`code-draft-response.js`](../../workflows/opsflow-intake-draft-api/code-draft-response.js) and replace `<CF_CUSTOMER>` and `<CF_ORIGIN>`. Then add **Respond to Webhook**, named `Respond - 초안 응답`: **Respond With** *First Incoming Item*, **Response Code** `200`.
- **Success:** the response matches the draft response in the [intake web README](../../web/intake/README.md).
- **If it fails:** "Jira 선택지 목록을 찾지 못했습니다" means a field ID is wrong or the field is not on the create screen.
- **Source:** Recorded (code, with field IDs replaced by placeholders).

> **Placeholders** `<CF_CUSTOMER>`, `<CF_ORIGIN>`: the `fieldId` of `고객사` and `발생 경로` from [Phase 3, step 3.4](phase-3.md#34-read-create-metadata-and-note-the-ids).

### 4.9 Publish and call it from the VM

- **Where:** n8n editor → **Publish**, then VM shell in `<OPS_DIR>`.
- **Do:** check the last version in the Publish timeline and publish, for example `v1.0.0 - 초안 API 최초 구성` ([publish rules](../../workflows/README.md#publish-versions)). Then call the production webhook without and with the header.
- **Paste:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/intake/v1/draft
  body='{"source_channel":"email","source_text":"안녕하십니까, 박가상님.\n가나테크 인프라팀 김예시입니다.\n12월 15일 백업 작업 일정 확인 부탁드립니다.\n김예시 드림"}'
  curl -sS -o /dev/null -w 'HTTP %{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -d "$body"
  key=$(sudo grep '^OPSFLOW_INTAKE_WEBHOOK_KEY=' .env | cut -d= -f2-)
  curl -sS -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" -d "$body" | python3 -m json.tool --no-ensure-ascii
  unset key
  ```

- **Success:** `HTTP 403` first. The second call prints `"status": "ok"`, an `intake_id` like `opsflow-102`, `draft.contact` `김예시` (not `박가상`), `options.customers`, `options.origins` and `options.assignees`.
- **If it fails:** 404 "webhook is not registered": not published or a different path. 403 with the header: the credential value differs from `.env`. 500: open **Executions** and find the red node.
- **Source:** Recorded (results); synthetic text from the assignee work.

### 4.10 Run the synthetic input suite (not verified)

- **Do:** prepare 15–20 synthetic Korean inputs covering email, messaging and phone, an OCI notice, a missing or ambiguous customer, missing evidence and a model failure. For each, record expected and actual title, Customer, contact, start date and bullets, and what the reviewer changed.
- **Success:** a table of agreement and edit counts in the rollout plan's Phase 4 record.
- **Source:** Not done.

## Exit check

The production draft webhook answers 403 without the header and a complete draft with Jira options and the team list with it, and nothing is written to Jira.

---

## 한국어

### 상태와 범위

- **검증(가상 데이터):** 초안 API가 제목, 불릿 1~4개, Jira의 고객사·발생 경로 선택지, 팀 담당자 목록, 고객담당자(인사말의 받는 사람이 아니라 발신자), 원문에 적힌 경우에만 시작일을 돌려줍니다. 헤더 없으면 403, 있으면 200.
- **미검증:** 가상 입력 15~20건 검증, 모델 오류·시간 초과 처리.
- 초안 API는 Jira에 쓰지 않습니다. 쓰기는 [Phase 5A](phase-5a.md#한국어)입니다.
- 아래 노드 이름, 설정, 코드는 실제로 동작하는 워크플로에서 가져왔고 실제 값만 자리표시자로 바꿨습니다. `Code - 초안 파싱`과 Jira URL 두 개는 재구성이며 각 단계에 표시했습니다.

### 시작 전에

- Phase 3을 마쳐 요청 스페이스, 필드, 그룹, 토큰, n8n 자격 증명이 있고 3.4·3.5에서 ID를 적어 두었습니다.
- 웹 페이지와의 계약: [접수 웹 README](../../web/intake/README.md#한국어).

### 워크플로 한눈에 보기

`Webhook - 초안 요청 수신` → `Set - 입력 정규화` → `OCI GenAI - 초안 생성` → `Code - 초안 파싱` → `Jira - 생성 메타데이터 조회` → `Jira - 담당자 그룹 조회` → `Code - 초안 응답 구성` → `Respond - 초안 응답`

### 단계

#### 4.1 Webhook 키와 자격 증명 만들기

- **화면:** `<OPS_DIR>`의 VM 셸, 이어서 n8n → **Create Credential** → *Header Auth*.
- **할 일:** 화면에 출력하지 않고 `.env`에 키를 추가한 뒤, 자격 증명 `opsflow-frontendhook-key`를 **Name** `X-OpsFlow-Intake-Key`, **Value** `<WEBHOOK_KEY>`로 만듭니다.
- **붙여 넣을 내용:**

  ```bash
  sudo grep -q '^OPSFLOW_INTAKE_WEBHOOK_KEY=' .env || printf 'OPSFLOW_INTAKE_WEBHOOK_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env >/dev/null
  sudo grep -q '^OPSFLOW_JIRA_BROWSE_BASE=' .env || echo 'OPSFLOW_JIRA_BROWSE_BASE=' | sudo tee -a .env >/dev/null
  sudo grep -c '^OPSFLOW_INTAKE_WEBHOOK_KEY=\|^OPSFLOW_JIRA_BROWSE_BASE=' .env
  ```

- **성공 시:** 마지막 명령이 `2`를 출력하고 자격 증명이 저장됩니다.
- **근거:** 기록됨.

> **자리표시자** `<WEBHOOK_KEY>`: `sudo grep '^OPSFLOW_INTAKE_WEBHOOK_KEY=' .env | cut -d= -f2-`로 내 화면에서만 확인해 자격 증명에 복사합니다. 채팅이나 파일에 붙이지 않습니다.

#### 4.1b 워크플로 붙여 넣기 (빠른 방법)

- **화면:** Phase 3 [3.8b](phase-3.md#38b-값을-넣고-워크플로-복사하기)의 붙여 넣기 화면, 이어서 n8n.
- **할 일:** `opsflow-intake-draft-api`를 붙여 넣고 **4.9**로 갑니다. 4.2~4.8은 노드별 설명입니다. 직접 만들거나 노드를 고칠 때 봅니다.
- **성공 시:** 노드 8개, 빨간 경고 없음.
- **실패 시 확인:** [3.8b](phase-3.md#38b-값을-넣고-워크플로-복사하기)의 빨간 경고 설명을 봅니다.
- **근거:** 실행함(2026-12-22): 빈 n8n 3.4.4에 붙여 넣고 가짜 Jira·GenAI·Slack 서버로 끝까지 실행. 실제 서비스와는 연결하지 않음.

#### 4.2 워크플로와 Webhook 만들기

- **화면:** n8n → **Overview** → **Create workflow**.
- **할 일:** 이름 `opsflow-intake-draft-api`, 태그 `opsflow`, `intake`, `api`. **Webhook**을 `Webhook - 초안 요청 수신`이라는 이름으로 추가합니다: **HTTP Method** `POST`, **Path** `opsflow/intake/v1/draft`(고정 값), **Authentication** *Header Auth*(`opsflow-frontendhook-key`), **Respond** *Using 'Respond to Webhook' Node*.
- **성공 시:** Production URL이 `/webhook/opsflow/intake/v1/draft`로 끝납니다.
- **근거:** 기록됨.

#### 4.3 입력 정리

- **할 일:** **Edit Fields (Set)**를 `Set - 입력 정규화`라는 이름으로 추가하고 *Manual Mapping*으로 둡니다. String 필드 세 개를 만들고 값을 **Expression**으로 바꿔 붙여 넣습니다.

  | 필드 | Expression |
  | --- | --- |
  | `접수 경로` | `{{ ({ email: '메일', messaging: '메신저', phone: '유선' })[$json.body.source_channel] ?? '' }}` |
  | `상세 내용` | `{{ $json.body.source_text ?? '' }}` |
  | `submittedAt` | `{{ $now.setZone('Asia/Seoul').toISO() }}` |

- **성공 시:** 테스트 이벤트로 실행하면 세 키가 나옵니다.
- **실패 시 확인:** 이 글자는 Jira `소통 채널` 선택지(`메일`, `메신저`, `유선`)와 같아야 합니다.
- **근거:** 기록됨.

#### 4.4 OCI Generative AI로 초안 만들기

- **할 일:** **HTTP Request**를 `OCI GenAI - 초안 생성`이라는 이름으로 추가합니다: **Method** `POST`, **URL** `<OCI_GENAI_CHAT_URL>`, **Authentication** `opsflow-genai-api-key`, **Send Body** 켬, *JSON*, *Using JSON*, **Expression** 모드. [`genai-body.expression.txt`](../../workflows/opsflow-intake-draft-api/genai-body.expression.txt) 전체를 붙여 넣습니다. `openai.gpt-oss-120b`에 `title`, `customer_company`, `customer_contact`(원문을 쓴 사람·발신자. 인사말의 받는 사람, 참조, MSP 직원은 제외), `start_date`(원문에 첫 연락일이 적힌 경우만), `bullet_points` 1~4개를 요청합니다.
- **성공 시:** 칸 아래 미리보기가 빨간색이 아니고, 실행하면 메시지 내용이 위 키를 가진 JSON 객체인 채팅 응답이 나옵니다.
- **실패 시 확인:** 미리보기가 빨간색이면 Expression 문법 오류입니다. 401·404는 URL이나 자격 증명 문제입니다.
- **근거:** 기록됨(본문). URL은 OCI 문서에서 확인한 것이고(2026-12-22), 원래 노드의 값을 옮긴 것이 아닙니다.

> **자리표시자**
> - `<OCI_GENAI_CHAT_URL>`: `https://inference.generativeai.<OCI_REGION>.oci.oraclecloud.com/openai/v1/chat/completions`. OpenAI 호환 채팅 엔드포인트입니다.
> - `<OCI_REGION>`: GenAI 키를 만든 리전의 식별자. 예: `us-chicago-1`. 그 리전에서 모델을 제공해야 합니다([Phase 0의 0.5](phase-0.md#05-genai-모델-확인)).
>
> **참고** `opsflow-genai-api-key`는 모델 엔드포인트용 *Bearer Auth* 자격 증명입니다([Phase 3의 3.8](phase-3.md#38-n8n-자격-증명-만들기)).

#### 4.5 모델 응답 파싱

- **할 일:** **Code**를 `Code - 초안 파싱`이라는 이름으로 추가하고 *Run Once for All Items*, JavaScript로 둡니다. [`code-draft-parse.js`](../../workflows/opsflow-intake-draft-api/code-draft-parse.js)를 붙여 넣습니다.
- **성공 시:** 출력 키 `submission_id`(`opsflow-<실행 ID>`), `title`, `customer_company`, `customer_contact`, `start_date`, `bullet_points`.
- **실패 시 확인:** "AI 응답을 JSON으로 읽지 못했습니다"는 모델이 JSON이 아닌 글을 돌려준 것입니다. GenAI 노드 출력을 봅니다.
- **근거:** 재구성. 출력 키는 기록됨(다음 노드가 읽는 이름). 원래 코드는 남기지 않았습니다.

#### 4.6 Jira 생성 메타데이터 조회

- **할 일:** **HTTP Request**를 `Jira - 생성 메타데이터 조회`라는 이름으로 추가합니다: **Method** `GET`, **URL** `<JIRA_API_BASE>/rest/api/3/issue/createmeta/<JIRA_PROJECT_KEY>/issuetypes/<ISSUE_TYPE_ID>`, **Authentication** *Generic Credential Type* → *Basic Auth* → `opsflow-jira-bot-work`.
- **성공 시:** 출력의 `fields` 목록에 `고객사`, `발생 경로`와 `allowedValues`가 있습니다.
- **실패 시 확인:** 400 "cloudId or product name are not provided"는 URL에 Cloud ID가 빠진 것입니다. 401은 토큰이나 범위 문제입니다.
- **근거:** 기본 주소는 기록됨. 경로는 Jira API를 바탕으로 재구성.

> **자리표시자** `<JIRA_API_BASE>`, `<JIRA_PROJECT_KEY>`, `<ISSUE_TYPE_ID>`: [Phase 3의 3.2~3.5](phase-3.md#34-생성-메타데이터-읽고-id-적기)를 참고하세요. 자격 증명 `opsflow-jira-bot-work`는 [3.8](phase-3.md#38-n8n-자격-증명-만들기)에 있습니다.

#### 4.7 팀 그룹 조회

- **할 일:** **HTTP Request**를 `Jira - 담당자 그룹 조회`라는 이름으로 추가합니다: **Method** `GET`, **URL** `<JIRA_API_BASE>/rest/api/3/group/member?groupname=<JIRA_TEAM_GROUP>&includeInactiveUsers=false&maxResults=50`, 자격 증명 `opsflow-jira-bot-group-read`(*Basic Auth*). **Settings** 탭에서 **Always Output Data** 켬, **On Error** *Continue*.
- **성공 시:** **Execute step**을 누르면 `values` 목록에 멤버마다 `accountId`, `displayName`이 보입니다.
- **실패 시 확인:** 401 "scope does not match": [Phase 3의 3.7](phase-3.md#37-서비스-계정과-api-토큰-만들기)의 Granular 범위가 필요합니다. 404: 그룹 이름이 틀렸습니다. 여기서 실패해도 초안은 만들어지고, 화면에는 「미배정」만 보입니다.
- **근거:** 기록됨.

#### 4.8 응답 만들고 돌려주기

- **할 일:** **Code**를 `Code - 초안 응답 구성`이라는 이름으로 추가하고 *Run Once for All Items*, JavaScript로 둡니다. [`code-draft-response.js`](../../workflows/opsflow-intake-draft-api/code-draft-response.js)를 붙여 넣고 `<CF_CUSTOMER>`, `<CF_ORIGIN>`을 바꿉니다. 이어서 **Respond to Webhook**을 `Respond - 초안 응답`이라는 이름으로 추가합니다: **Respond With** *First Incoming Item*, **Response Code** `200`.
- **성공 시:** 응답이 [접수 웹 README](../../web/intake/README.md#한국어)의 초안 응답과 같습니다.
- **실패 시 확인:** "Jira 선택지 목록을 찾지 못했습니다"는 필드 ID가 틀렸거나 생성 화면에 필드가 없는 것입니다.
- **근거:** 기록됨(코드, 필드 ID만 자리표시자로 바꿈).

> **자리표시자** `<CF_CUSTOMER>`, `<CF_ORIGIN>`: [Phase 3의 3.4](phase-3.md#34-생성-메타데이터-읽고-id-적기)에서 적은 `고객사`, `발생 경로`의 `fieldId`.

#### 4.9 Publish하고 VM에서 호출

- **화면:** n8n 편집기 → **Publish**, 이어서 `<OPS_DIR>`의 VM 셸.
- **할 일:** Publish 타임라인에서 직전 버전을 확인하고 `v1.0.0 - 초안 API 최초 구성`처럼 Publish합니다([Publish 규칙](../../workflows/README.md#publish-버전)). 그다음 Production Webhook을 헤더 없이, 헤더와 함께 호출합니다.
- **붙여 넣을 내용:**

  ```bash
  url=http://127.0.0.1:5678/webhook/opsflow/intake/v1/draft
  body='{"source_channel":"email","source_text":"안녕하십니까, 박가상님.\n가나테크 인프라팀 김예시입니다.\n12월 15일 백업 작업 일정 확인 부탁드립니다.\n김예시 드림"}'
  curl -sS -o /dev/null -w 'HTTP %{http_code}\n' -X POST "$url" -H 'Content-Type: application/json' -d "$body"
  key=$(sudo grep '^OPSFLOW_INTAKE_WEBHOOK_KEY=' .env | cut -d= -f2-)
  curl -sS -X POST "$url" -H 'Content-Type: application/json' -H "X-OpsFlow-Intake-Key: $key" -d "$body" | python3 -m json.tool --no-ensure-ascii
  unset key
  ```

- **성공 시:** 먼저 `HTTP 403`. 두 번째 호출은 `"status": "ok"`, `opsflow-102` 같은 `intake_id`, `draft.contact` `김예시`(`박가상` 아님), `options.customers`, `options.origins`, `options.assignees`를 출력합니다.
- **실패 시 확인:** 404 "webhook is not registered": Publish하지 않았거나 경로가 다릅니다. 헤더를 넣었는데 403: 자격 증명 값이 `.env`와 다릅니다. 500: **Executions**에서 빨간 노드를 찾습니다.
- **근거:** 기록됨(결과). 가상 원문은 담당자 작업 때 쓴 것입니다.

#### 4.10 가상 입력 검증 (미검증)

- **할 일:** 메일·메신저·전화, OCI 공지, 고객사 없음·모호함, 근거 누락, 모델 실패를 포함한 한국어 가상 입력 15~20건을 준비합니다. 건마다 제목, 고객사, 고객담당자, 시작일, 불릿의 기대값과 실제값, 검토자가 고친 내용을 적습니다.
- **성공 시:** 일치율과 수정 건수 표가 구축 계획의 Phase 4 기록에 남습니다.
- **근거:** 미실시.

### 완료 확인

Production 초안 Webhook이 헤더 없이는 403, 헤더와 함께는 Jira 선택지와 팀 목록을 담은 완전한 초안을 돌려주고, Jira에는 아무것도 쓰지 않습니다.

---

**References / 참고 문서**

- [n8n: Webhook node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/)
- [n8n: Respond to Webhook](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.respondtowebhook/)
- [n8n: HTTP Request node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/)
- [n8n: Code node](https://docs.n8n.io/code/code-node/)
- [OCI Generative AI documentation](https://docs.oracle.com/en-us/iaas/Content/generative-ai/home.htm)
- [Jira REST API v3: Issues (create metadata)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/)
- [Jira REST API v3: Groups (group members)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-groups/)
