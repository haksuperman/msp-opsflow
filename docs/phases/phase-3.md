# Phase 3 guide: prepare the private pilot

[English](#phase-3-guide-prepare-the-private-pilot) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **In use:** the original Compose project is separate from the restore drill; an internal Jira request test space with the intake fields is used by Phases 4 and 5A; the `opsflow-oci-msp-team` Jira group and its read-only scoped credential exist.
- **Decisions this phase follows (2026-12-14):** one work type, `작업`. There is no dedicated integration account: Jira calls use one person's scoped API tokens, so that person stays the reporter on every created issue. All Jira calls go through `https://api.atlassian.com/ex/jira/<CLOUD_ID>`. The group lookup uses its own credential with granular scopes.
- **Not verified:** a second engineer's access; approved egress for the model endpoint; what reaches execution history, logs, database and backups.
- **Not started:** the SR test space (Phase 6).
- **Pending approval:** processing region, retention, access and deletion for real data. Until then, synthetic data only.
- The Slack bot and its credential belong to Phase 5B.

## Before you start

- Phase 2 is complete.
- Jira Cloud admin access (organization admin for groups, Jira admin for fields).

## Steps

### 3.1 Identify the original Compose project

- **Where:** VM shell.
- **Paste:**

  ```bash
  sudo docker compose ls -a
  ```

- **Success:** `opsflow-pilot` is *running*; `opsflow-restore-drill`, if listed, is *exited*. Work only in the original project.
- **If it fails:** if the restore drill is running, stop it with the command in the [restore drill](../phase-2-restore-drill.md#3-verify-and-stop-the-drill). Do not reinitialize the original.
- **Source:** Recorded (project name recorded during the intake web setup).

> **Placeholder** `<PILOT_DIR>`: the folder in the `CONFIG FILES` column for `opsflow-pilot`, without the file name. The pilot uses `~/opsflow-pilot`. Later steps run there.

### 3.2 Create the request test space

- **Where:** Jira → **Spaces** → **Create space**.
- **Do:** create an internal space for test requests. Keep it separate from the live space and from any JSM project. Use only the `작업` work type for intake.
- **Success:** the space opens and you can create a `작업` item by hand.
- **If it fails:** you need permission to create spaces; ask a Jira admin.
- **Source:** Reconstructed (template not recorded); the single work type is a recorded decision.

> **Placeholder** `<JIRA_PROJECT_KEY>`: the space key, the letters before the number in an issue key (`<JIRA_PROJECT_KEY>-12`). Also in **Space settings → Details → Key**.

### 3.3 Create the intake fields

- **Where:** Jira → **⚙ Settings** → **Work items** → **Fields** → **Create new field**, then add each field to the test space's `작업` create screen.
- **Do:** create these fields. Names must match; the workflows read them by field ID afterwards.

  | Field | Type | Options | Filled by |
  | --- | --- | --- | --- |
  | `고객사` | Select list (single) | Synthetic customers, for example `A고객사`, `B고객사` | Reviewer |
  | `발생 경로` | Select list (single) | For example `고객 요청`, `OCI 공지·알람` | Reviewer |
  | `소통 채널` (previously `요청접수채널`) | Select list (single) | `메일`, `메신저`, `유선` | Workflow, from the first screen |
  | `시작일` | Date | | Reviewer (date only) |
  | `고객담당자` | Short text | | Reviewer, prefilled with the sender |
  | `OpsFlow 접수 ID` | Short text | | Workflow |

  The built-in **Assignee** field is used for the assignee; the reporter is the token owner.
- **Success:** a manual `작업` item shows all six fields on the create screen.
- **If it fails:** a field missing from the create screen is also missing from create metadata in 3.4, and the workflows stop with "Jira 필드를 찾지 못했습니다".
- **Source:** Partly recorded: names come from the requirements and the workflows; the types follow from the create payload (select fields are sent as `{ "id": ... }`, the others as text or a date). Option values beyond the examples are not recorded.

### 3.4 Read create metadata and note the IDs

- **Where:** a browser signed in to Jira. These GET calls use your browser session; no token is typed.
- **Do:** open the first address, find `작업` and its `id`, then open the second address.
- **Paste:**

  ```text
  https://<JIRA_SITE>/rest/api/3/issue/createmeta/<JIRA_PROJECT_KEY>/issuetypes
  https://<JIRA_SITE>/rest/api/3/issue/createmeta/<JIRA_PROJECT_KEY>/issuetypes/<ISSUE_TYPE_ID>
  ```

- **Success:** the second page lists each field with `fieldId`, `name`, `required`, and `allowedValues` for the three select fields. Write the six `fieldId` values in your private notes.
- **If it fails:** an empty list means the key or type ID is wrong, or your account cannot create items in the space.
- **Source:** Reconstructed.

> **Placeholders**
> - `<JIRA_SITE>`: the Jira host in the browser address bar, for example `<name>.atlassian.net`.
> - `<ISSUE_TYPE_ID>`: the `id` of the entry whose `name` is `작업` on the first page.
> - `<CF_CUSTOMER>`, `<CF_ORIGIN>`, `<CF_CHANNEL>`, `<CF_START_DATE>`, `<CF_CONTACT>`, `<CF_INTAKE_ID>`: the `fieldId` (`customfield_<number>`) of `고객사`, `발생 경로`, `소통 채널`, `시작일`, `고객담당자` and `OpsFlow 접수 ID` on the second page.

### 3.5 Find the Cloud ID

- **Where:** browser.
- **Paste:**

  ```text
  https://<JIRA_SITE>/_edge/tenant_info
  ```

- **Success:** `{"cloudId":"..."}`.
- **Source:** Reconstructed. A missing Cloud ID in a URL gave 400 "cloudId or product name are not provided" during the assignee work (recorded).

> **Placeholders**
> - `<CLOUD_ID>`: the `cloudId` value on this page.
> - `<JIRA_API_BASE>`: `https://api.atlassian.com/ex/jira/<CLOUD_ID>`. Every Jira node uses this base.

### 3.6 Create the team group

- **Where:** Atlassian Administration (`admin.atlassian.com`) → **Directory** → **Groups** → **Create group**.
- **Do:** name `opsflow-oci-msp-team`; description `OpsFlow 접수 웹 담당자 드롭다운에 보이는 팀원`; **Add group members** with the engineers who may be assigned. Make sure members can be assigned in the test space.
- **Success:** the group lists only team members.
- **If it fails:** without organization admin rights the menu is missing; ask an admin to do this step. A member who appears in the dropdown but cannot be assigned lacks *Assignable user* permission in the space.
- **Source:** Recorded.

### 3.7 Create the API tokens

- **Where:** Atlassian account (`id.atlassian.com`) → **Security** → **API tokens** → **Create API token with scopes**.
- **Do:** create two tokens, each with an expiry date, and paste each straight into its n8n credential in 3.8.
  1. **Intake token:** app Jira, scopes needed to read create metadata and create issues.
  2. **Group token:** app Jira, granular scopes `read:group:jira`, `read:user:jira`, `read:avatar:jira`.
- **Success:** both tokens are listed with their scopes and expiry.
- **If it fails:** the classic scope `read:jira-user` gave 401 "scope does not match" for the group lookup; use the granular scopes.
- **Source:** Recorded for the group token. The intake token's exact scopes were not recorded; each endpoint's required scopes are listed in the Jira REST reference (see References).

> **Placeholders**
> - `<ATLASSIAN_EMAIL>`: the email of the Atlassian account that owns the tokens. This account becomes the reporter.
> - `<JIRA_API_TOKEN>`, `<JIRA_GROUP_TOKEN>`: shown once when created. Never store them outside n8n credentials.

### 3.8 Create the n8n credentials

- **Where:** n8n → **Overview** → **Create** ▾ → **Create Credential**.
- **Do:** create the credentials the workflows use. Use the [naming rule](../../workflows/README.md#naming) for new ones; credentials created before the rule keep their names.

  | Credential | Type | Fields | Used by |
  | --- | --- | --- | --- |
  | `<JIRA_CREDENTIAL>` | Basic Auth | User `<ATLASSIAN_EMAIL>`, Password `<JIRA_API_TOKEN>` | `Jira - 생성 메타데이터 조회`, `Jira - 이슈 생성` |
  | `Atlassian-read:group` | Basic Auth | User `<ATLASSIAN_EMAIL>`, Password `<JIRA_GROUP_TOKEN>` | `Jira - 담당자 그룹 조회` (both APIs) |
  | `opsflow-intake-webhook-key` | Header Auth | Name `X-OpsFlow-Intake-Key`, Value `<WEBHOOK_KEY>` | both intake Webhooks ([Phase 4](phase-4.md)) |
  | `<OPSFLOW_DB_CREDENTIAL>` | Postgres | Host `postgres`, Database `opsflow`, User `opsflow_app`, Password `<OPSFLOW_DB_PASSWORD>`, Port `5432`, SSL disable | `Postgres - 접수 ID 선점`, `Postgres - Jira 키 저장` |
  | `<OCI_GENAI_CREDENTIAL>` | as used by `OCI GenAI - 초안 생성` | see the placeholder note | `OCI GenAI - 초안 생성` |

- **Success:** each credential saves; Jira and Postgres credentials pass **Test** where n8n offers it.
- **If it fails:** Postgres *connection refused* means the host is not `postgres` (the Compose service name) or the password differs from `.env`.
- **Source:** Partly recorded (`Atlassian-read:group`, the webhook credential, the Postgres role and database); the credential types for Jira and the database are reconstructed.

> **Placeholders**
> - `<JIRA_CREDENTIAL>`: the name of the Jira credential the existing Jira nodes use. n8n → **Overview** → **Credentials** tab lists names and types without showing secrets.
> - `<OPSFLOW_DB_CREDENTIAL>`: the name of the Postgres credential the existing Postgres nodes use, in the same list.
> - `<OPSFLOW_DB_PASSWORD>`: the `OPSFLOW_DB_PASSWORD` line in `<PILOT_DIR>/.env`. Show it only on your screen: `sudo grep '^OPSFLOW_DB_PASSWORD=' .env | cut -d= -f2-`.
> - `<WEBHOOK_KEY>`: the `OPSFLOW_INTAKE_WEBHOOK_KEY` line in `<PILOT_DIR>/.env`, created in [Phase 4, step 4.1](phase-4.md#41-create-the-webhook-key-and-credential).
> - `<OCI_GENAI_CREDENTIAL>`: open `OCI GenAI - 초안 생성` and read its **Authentication** and **Credential** fields. Its type was not recorded.

### 3.9 Check a second engineer's access (not verified)

- **Do:** with a second engineer's own account and the approved private path, open the intake web. Do not share the Owner account.
- **Success:** the second engineer submits a synthetic request without seeing the n8n editor.
- **Source:** Not done. Team access (for example an internal load balancer with SSO) is still to be designed.

### 3.10 Inspect what a run leaves behind (not verified)

- **Do:** run a successful, a forced-failure and a waiting synthetic execution with a recognizable marker, then look for the marker in n8n **Executions**, container logs, the OpsFlow database and a backup.
- **Success:** you can state where synthetic text is stored and for how long. Use this list when asking the data owner for approval.
- **Source:** Not done.

## Exit check

The original pilot is identified, the `작업` type and six fields are readable in create metadata, the group and credentials exist, and no production write or live alert is enabled.

---

## 한국어

### 상태와 범위

- **사용 중:** 원본 Compose 프로젝트와 복원 시험 환경이 분리되어 있습니다. 접수 필드를 갖춘 내부 Jira 요청 테스트 스페이스를 Phase 4·5A에서 씁니다. `opsflow-oci-msp-team` Jira 그룹과 이를 읽는 범위 지정 자격 증명이 있습니다.
- **이 단계가 따르는 결정(2026-12-14):** 업무 유형은 `작업` 하나입니다. 전용 연동 계정은 없습니다. Jira 호출은 한 사람의 범위 지정 API 토큰을 쓰므로, 만들어지는 이슈의 보고자는 모두 그 사람입니다. 모든 Jira 호출은 `https://api.atlassian.com/ex/jira/<CLOUD_ID>`를 거칩니다. 그룹 조회는 Granular 범위를 가진 별도 자격 증명을 씁니다.
- **미검증:** 두 번째 엔지니어 접근, 모델 엔드포인트로 나가는 경로 승인, 실행 기록·로그·DB·백업에 남는 데이터.
- **미착수:** SR 테스트 스페이스(Phase 6).
- **승인 대기:** 실제 데이터의 처리 리전, 보존, 접근, 삭제. 그 전까지는 가상 데이터만 씁니다.
- Slack 봇과 그 자격 증명은 Phase 5B에서 다룹니다.

### 시작 전에

- Phase 2를 마쳤습니다.
- Jira Cloud 관리자 권한(그룹은 조직 관리자, 필드는 Jira 관리자)이 있습니다.

### 단계

#### 3.1 원본 Compose 프로젝트 확인

- **화면:** VM 셸.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose ls -a
  ```

- **성공 시:** `opsflow-pilot`은 *running*, 목록에 있다면 `opsflow-restore-drill`은 *exited*입니다. 원본 프로젝트에서만 작업합니다.
- **실패 시 확인:** 복원본이 실행 중이면 [복원 절차](../phase-2-restore-drill.md#3-windows에서-로그인-확인-후-복원본-중지하기)의 명령으로 중지합니다. 원본을 재초기화하지 않습니다.
- **근거:** 기록됨(접수 웹 구성 때 프로젝트 이름 확인).

> **자리표시자** `<PILOT_DIR>`: `opsflow-pilot` 줄의 `CONFIG FILES` 열에서 파일 이름을 뺀 폴더. 파일럿은 `~/opsflow-pilot`입니다. 이후 단계는 이 폴더에서 실행합니다.

#### 3.2 요청 테스트 스페이스 만들기

- **화면:** Jira → **Spaces** → **Create space**.
- **할 일:** 테스트 요청용 내부 스페이스를 만듭니다. 운영 스페이스, JSM 프로젝트와 분리합니다. 접수에는 `작업` 업무 유형 하나만 씁니다.
- **성공 시:** 스페이스가 열리고 `작업` 항목을 직접 만들 수 있습니다.
- **실패 시 확인:** 스페이스 생성 권한이 필요합니다. Jira 관리자에게 요청합니다.
- **근거:** 재구성(템플릿은 기록하지 않음). 업무 유형 하나는 기록된 결정입니다.

> **자리표시자** `<JIRA_PROJECT_KEY>`: 스페이스 키. 이슈 키에서 숫자 앞 글자입니다(`<JIRA_PROJECT_KEY>-12`). **Space settings → Details → Key**에도 있습니다.

#### 3.3 접수 필드 만들기

- **화면:** Jira → **⚙ Settings** → **Work items** → **Fields** → **Create new field**, 이어서 테스트 스페이스 `작업`의 생성 화면에 각 필드를 추가합니다.
- **할 일:** 아래 필드를 만듭니다. 이름이 같아야 합니다. 워크플로는 이후 필드 ID로 읽습니다.

  | 필드 | 유형 | 선택지 | 채우는 쪽 |
  | --- | --- | --- | --- |
  | `고객사` | 선택 목록(단일) | 가상 고객사. 예: `A고객사`, `B고객사` | 검토자 |
  | `발생 경로` | 선택 목록(단일) | 예: `고객 요청`, `OCI 공지·알람` | 검토자 |
  | `소통 채널`(이전 이름 `요청접수채널`) | 선택 목록(단일) | `메일`, `메신저`, `유선` | 워크플로(첫 화면 선택) |
  | `시작일` | 날짜 | | 검토자(날짜만) |
  | `고객담당자` | 짧은 텍스트 | | 검토자. 발신자로 미리 채움 |
  | `OpsFlow 접수 ID` | 짧은 텍스트 | | 워크플로 |

  담당자는 기본 **담당자(Assignee)** 필드를 쓰고, 보고자는 토큰 주인입니다.
- **성공 시:** 직접 만든 `작업` 항목의 생성 화면에 여섯 필드가 모두 보입니다.
- **실패 시 확인:** 생성 화면에 없는 필드는 3.4의 생성 메타데이터에도 없고, 워크플로가 "Jira 필드를 찾지 못했습니다"로 멈춥니다.
- **근거:** 일부 기록됨. 이름은 요구사항과 워크플로에서, 유형은 생성 요청 본문(선택 필드는 `{ "id": ... }`, 나머지는 텍스트·날짜)에서 가져왔습니다. 예시 외 선택지 값은 기록하지 않았습니다.

#### 3.4 생성 메타데이터 읽고 ID 적기

- **화면:** Jira에 로그인한 브라우저. 아래 GET 호출은 브라우저 세션으로 인증되므로 토큰을 입력하지 않습니다.
- **할 일:** 첫 주소에서 `작업`과 그 `id`를 찾고, 두 번째 주소를 엽니다.
- **붙여 넣을 내용:**

  ```text
  https://<JIRA_SITE>/rest/api/3/issue/createmeta/<JIRA_PROJECT_KEY>/issuetypes
  https://<JIRA_SITE>/rest/api/3/issue/createmeta/<JIRA_PROJECT_KEY>/issuetypes/<ISSUE_TYPE_ID>
  ```

- **성공 시:** 두 번째 페이지에 필드마다 `fieldId`, `name`, `required`가 나오고, 선택 필드 세 개에는 `allowedValues`가 있습니다. 여섯 `fieldId`를 비공개 메모에 적습니다.
- **실패 시 확인:** 목록이 비면 키나 유형 ID가 틀렸거나, 내 계정이 그 스페이스에 항목을 만들 수 없는 것입니다.
- **근거:** 재구성.

> **자리표시자**
> - `<JIRA_SITE>`: 브라우저 주소창의 Jira 호스트. 예: `<이름>.atlassian.net`.
> - `<ISSUE_TYPE_ID>`: 첫 페이지에서 `name`이 `작업`인 항목의 `id`.
> - `<CF_CUSTOMER>`, `<CF_ORIGIN>`, `<CF_CHANNEL>`, `<CF_START_DATE>`, `<CF_CONTACT>`, `<CF_INTAKE_ID>`: 두 번째 페이지에서 `고객사`, `발생 경로`, `소통 채널`, `시작일`, `고객담당자`, `OpsFlow 접수 ID`의 `fieldId`(`customfield_<번호>`).

#### 3.5 Cloud ID 찾기

- **화면:** 브라우저.
- **붙여 넣을 내용:**

  ```text
  https://<JIRA_SITE>/_edge/tenant_info
  ```

- **성공 시:** `{"cloudId":"..."}`가 나옵니다.
- **근거:** 재구성. 담당자 작업 때 URL에 Cloud ID가 빠지면 400 "cloudId or product name are not provided"가 났습니다(기록됨).

> **자리표시자**
> - `<CLOUD_ID>`: 이 페이지의 `cloudId` 값.
> - `<JIRA_API_BASE>`: `https://api.atlassian.com/ex/jira/<CLOUD_ID>`. 모든 Jira 노드가 이 주소를 씁니다.

#### 3.6 팀 그룹 만들기

- **화면:** Atlassian Administration(`admin.atlassian.com`) → **Directory** → **Groups** → **Create group**.
- **할 일:** 이름 `opsflow-oci-msp-team`, 설명 `OpsFlow 접수 웹 담당자 드롭다운에 보이는 팀원`. **Add group members**로 배정할 엔지니어를 넣습니다. 멤버가 테스트 스페이스에서 배정 가능한지 확인합니다.
- **성공 시:** 그룹에 팀원만 보입니다.
- **실패 시 확인:** 조직 관리자 권한이 없으면 메뉴가 보이지 않습니다. 관리자에게 이 단계를 부탁합니다. 드롭다운에는 보이는데 배정이 안 되는 멤버는 스페이스의 *할당 가능한 사용자* 권한이 없는 것입니다.
- **근거:** 기록됨.

#### 3.7 API 토큰 만들기

- **화면:** Atlassian 계정(`id.atlassian.com`) → **Security** → **API tokens** → **Create API token with scopes**.
- **할 일:** 만료일을 정해 토큰 두 개를 만들고, 각각 3.8의 n8n 자격 증명에 바로 붙여 넣습니다.
  1. **접수용 토큰:** 앱 Jira, 생성 메타데이터 조회와 이슈 생성에 필요한 범위.
  2. **그룹 조회용 토큰:** 앱 Jira, Granular 범위 `read:group:jira`, `read:user:jira`, `read:avatar:jira`.
- **성공 시:** 두 토큰이 범위와 만료일과 함께 보입니다.
- **실패 시 확인:** 그룹 조회에 Classic 범위 `read:jira-user`를 쓰면 401 "scope does not match"가 났습니다. Granular 범위를 씁니다.
- **근거:** 그룹 조회용은 기록됨. 접수용 토큰의 정확한 범위는 기록하지 않았습니다. 엔드포인트별 필요 범위는 Jira REST 문서에 있습니다(참고 문서).

> **자리표시자**
> - `<ATLASSIAN_EMAIL>`: 토큰을 가진 Atlassian 계정의 이메일. 이 계정이 보고자가 됩니다.
> - `<JIRA_API_TOKEN>`, `<JIRA_GROUP_TOKEN>`: 만들 때 한 번만 보입니다. n8n 자격 증명 밖에 저장하지 않습니다.

#### 3.8 n8n 자격 증명 만들기

- **화면:** n8n → **Overview** → **Create** ▾ → **Create Credential**.
- **할 일:** 워크플로가 쓰는 자격 증명을 만듭니다. 새로 만드는 것은 [이름 규칙](../../workflows/README.md#이름-규칙)을 따르고, 규칙 전에 만든 것은 이름을 유지합니다.

  | 자격 증명 | 유형 | 입력 | 쓰는 노드 |
  | --- | --- | --- | --- |
  | `<JIRA_CREDENTIAL>` | Basic Auth | User `<ATLASSIAN_EMAIL>`, Password `<JIRA_API_TOKEN>` | `Jira - 생성 메타데이터 조회`, `Jira - 이슈 생성` |
  | `Atlassian-read:group` | Basic Auth | User `<ATLASSIAN_EMAIL>`, Password `<JIRA_GROUP_TOKEN>` | `Jira - 담당자 그룹 조회`(두 API) |
  | `opsflow-intake-webhook-key` | Header Auth | Name `X-OpsFlow-Intake-Key`, Value `<WEBHOOK_KEY>` | 두 접수 Webhook([Phase 4](phase-4.md#한국어)) |
  | `<OPSFLOW_DB_CREDENTIAL>` | Postgres | Host `postgres`, Database `opsflow`, User `opsflow_app`, Password `<OPSFLOW_DB_PASSWORD>`, Port `5432`, SSL disable | `Postgres - 접수 ID 선점`, `Postgres - Jira 키 저장` |
  | `<OCI_GENAI_CREDENTIAL>` | `OCI GenAI - 초안 생성`이 쓰는 유형 | 아래 자리표시자 설명 참고 | `OCI GenAI - 초안 생성` |

- **성공 시:** 모두 저장되고, n8n이 **Test**를 제공하는 Jira·Postgres 자격 증명은 테스트를 통과합니다.
- **실패 시 확인:** Postgres *connection refused*는 Host가 `postgres`(Compose 서비스 이름)가 아니거나 비밀번호가 `.env`와 다른 것입니다.
- **근거:** 일부 기록됨(`Atlassian-read:group`, Webhook 자격 증명, Postgres 계정과 DB). Jira·DB 자격 증명 유형은 재구성.

> **자리표시자**
> - `<JIRA_CREDENTIAL>`: 기존 Jira 노드가 쓰는 Jira 자격 증명 이름. n8n → **Overview** → **Credentials** 탭에서 비밀값 없이 이름과 유형을 볼 수 있습니다.
> - `<OPSFLOW_DB_CREDENTIAL>`: 기존 Postgres 노드가 쓰는 자격 증명 이름. 같은 목록에 있습니다.
> - `<OPSFLOW_DB_PASSWORD>`: `<PILOT_DIR>/.env`의 `OPSFLOW_DB_PASSWORD` 줄. 내 화면에서만 확인합니다: `sudo grep '^OPSFLOW_DB_PASSWORD=' .env | cut -d= -f2-`.
> - `<WEBHOOK_KEY>`: `<PILOT_DIR>/.env`의 `OPSFLOW_INTAKE_WEBHOOK_KEY` 줄. [Phase 4의 4.1](phase-4.md#41-webhook-키와-자격-증명-만들기)에서 만듭니다.
> - `<OCI_GENAI_CREDENTIAL>`: `OCI GenAI - 초안 생성` 노드를 열어 **Authentication**과 **Credential** 칸을 봅니다. 유형은 기록하지 않았습니다.

#### 3.9 두 번째 엔지니어 접근 확인 (미검증)

- **할 일:** 두 번째 엔지니어 본인 계정과 승인된 사설 경로로 접수 웹을 엽니다. Owner 계정은 공유하지 않습니다.
- **성공 시:** 두 번째 엔지니어가 n8n 편집기를 보지 않고 가상 요청을 등록합니다.
- **근거:** 미실시. 팀 접근 방식(예: 내부 로드밸런서 + SSO)은 아직 설계 전입니다.

#### 3.10 실행 후 남는 데이터 확인 (미검증)

- **할 일:** 알아볼 수 있는 표식을 넣은 가상 입력으로 성공, 강제 실패, 대기 실행을 한 번씩 만든 뒤, n8n **Executions**, 컨테이너 로그, OpsFlow DB, 백업에서 표식을 찾습니다.
- **성공 시:** 가상 텍스트가 어디에 얼마나 남는지 말할 수 있습니다. 데이터 소유자 승인을 받을 때 이 목록을 씁니다.
- **근거:** 미실시.

### 완료 확인

원본 파일럿이 식별되고, `작업` 유형과 여섯 필드가 생성 메타데이터에서 읽히며, 그룹과 자격 증명이 있고, 운영 쓰기나 실제 알림은 켜져 있지 않습니다.

---

**References / 참고 문서**

- [Jira REST API v3: Issues (create, create metadata)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/)
- [Jira REST API v3: Groups](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-groups/)
- [Jira Cloud platform: Scopes](https://developer.atlassian.com/cloud/jira/platform/scopes-for-oauth-2-3LO-and-forge-apps/)
- [Atlassian: Manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/)
- [Atlassian: Create groups](https://support.atlassian.com/user-management/docs/create-groups/)
- [n8n: Credentials](https://docs.n8n.io/credentials/)
