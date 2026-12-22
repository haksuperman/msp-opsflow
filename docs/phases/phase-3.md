# Phase 3 guide: Jira space, service account and credentials

[English](#phase-3-guide-jira-space-service-account-and-credentials) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **What it prepares:** an internal Jira request space with the intake fields, the `<JIRA_TEAM_GROUP>` group, the Atlassian service account `opsflow-bot` that makes every Jira call (verified 2026-12-19), the OCI Generative AI key, and the n8n credentials.
- **Decisions this phase follows:** one work type, `작업` (2026-12-14). Jira calls use the service account `opsflow-bot`, not a person's account (2026-12-19, replacing the 2026-12-14 decision to use one person's tokens). A service account belongs to the organization, has no password login, does not use a Jira license and is managed by organization admins, so it survives a transfer or departure. It is the reporter of every created issue and the uploader of every attachment. All Jira calls go through `https://api.atlassian.com/ex/jira/<CLOUD_ID>`, the only address its scoped tokens accept. The group lookup uses its own token with granular scopes.
- **Token expiry:** both service account tokens expire on 2027-06-30 and must be replaced before then ([3.11](#311-rotate-the-service-account-tokens)).
- **Not verified:** a second engineer's access; approved egress for the model endpoint; what reaches execution history, logs, database and backups.
- **Pending approval:** processing region, retention, access and deletion for real data. Until then, synthetic data only.
- The Slack bot and its credential belong to Phase 5B.

## Before you start

- Phase 2 is complete.
- Jira Cloud admin access (organization admin for groups and the service account, Jira admin for fields and permissions).

## Steps

### 3.1 Check the Compose project

- **Where:** VM shell.
- **Paste:**

  ```bash
  sudo docker compose ls -a
  ```

- **Success:** the project of `<OPS_DIR>` (named after the folder) is *running*; `opsflow-restore-drill`, if listed, is *exited*. Work only in `<OPS_DIR>`.
- **If it fails:** if the restore drill is running, stop it with the command in the [restore drill](../phase-2-restore-drill.md#3-verify-and-stop-the-drill).
- **Source:** Reconstructed.

> **Placeholder** `<OPS_DIR>`: the Compose folder made in [Phase 2, step 2.1](phase-2.md#21-generate-the-compose-files). If you are not sure, it is the folder in the `CONFIG FILES` column, without the file name.

### 3.2 Create the request space

- **Where:** Jira → **Spaces** → **Create space**.
- **Do:** create an internal space for the requests OpsFlow registers. Keep it separate from any JSM project. Until real data is approved, put only synthetic requests in it. Use only the `작업` work type for intake.
- **Success:** the space opens and you can create a `작업` item by hand.
- **If it fails:** you need permission to create spaces; ask a Jira admin.
- **Source:** Reconstructed (template not recorded); the single work type is a recorded decision.

> **Placeholder** `<JIRA_PROJECT_KEY>`: the space key, the letters before the number in an issue key (`<JIRA_PROJECT_KEY>-12`). Also in **Space settings → Details → Key**.

### 3.3 Create the intake fields

- **Where:** Jira → **⚙ Settings** → **Work items** → **Fields** → **Create new field**, then add each field to the `작업` create screen of the request space.
- **Do:** create these fields. Names must match; the workflows read them by field ID afterwards.

  | Field | Type | Options | Filled by |
  | --- | --- | --- | --- |
  | `고객사` | Select list (single) | Synthetic customers, for example `A고객사`, `B고객사` | Reviewer |
  | `발생 경로` | Select list (single) | For example `고객 요청`, `OCI 공지·알람` | Reviewer |
  | `소통 채널` | Select list (single) | `메일`, `OCI-HelpCenter (JSM)`, `메신저`, `유선` | Workflow, from the first screen |
  | `시작일` | Date | | Reviewer (date only) |
  | `고객담당자` | Short text | | Reviewer, prefilled with the sender |
  | `참여자` | User picker (multiple users) | | Reviewer, optional (the backup engineer, [step 5A.5b](phase-5a.md#5a5b-add-the-participant)) |

  There is no field for the intake ID: it is only an internal tag against double registration and is not shown to people. The two mail fields of [Phase 5C, step 5C.4](phase-5c.md#5c4-create-the-mail-fields-optional) are optional. The built-in **Assignee** field is used for the assignee; the reporter is the service account `opsflow-bot` (3.7).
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
> - `<CF_CUSTOMER>`, `<CF_ORIGIN>`, `<CF_CHANNEL>`, `<CF_START_DATE>`, `<CF_CONTACT>`, `<CF_PARTICIPANTS>`: the `fieldId` (`customfield_<number>`) of `고객사`, `발생 경로`, `소통 채널`, `시작일`, `고객담당자` and `참여자` on the second page.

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
- **Do:** name `<JIRA_TEAM_GROUP>`; description `OpsFlow 접수 웹 담당자 드롭다운에 보이는 팀원`; **Add group members** with the engineers who may be assigned. Make sure members can be assigned in the request space.
- **Success:** the group lists only team members.
- **If it fails:** without organization admin rights the menu is missing; ask an admin to do this step. A member who appears in the dropdown but cannot be assigned lacks *Assignable user* permission in the space.
- **Source:** Recorded.

> **Note** `<JIRA_TEAM_GROUP>`: the Jira group whose members fill the intake page's assignee dropdown. Any name works, but the same name must be in the URL of the n8n node `Jira - 담당자 그룹 조회` ([Phase 4, step 4.7](phase-4.md#47-read-the-team-group)). If you rename the group, change that URL and publish the workflow, or the dropdown shows only *미배정*. See it in Atlassian Administration → **Directory** → **Groups**.

### 3.7 Create the service account and its API tokens

- **Where:** Atlassian Administration (`admin.atlassian.com`) → **Directory** → **Service accounts**, then Jira.
- **Do:**
  1. **Create service account**: name `opsflow-bot` (this name appears as reporter and attachment uploader); description `OpsFlow n8n 연동용. 담당: <OWNER_TEAM>`. App access: **Jira** with the role **User** only, never App Admin.
  2. Jira → the request space → **Space settings** → **Access** → **Add people**: add `opsflow-bot` with the space's member role, not the admin role. In **Space settings** → **Permissions**, check that this role has *Browse projects*, *Create issues* and *Create attachments*.
  3. Jira → **⚙ Settings** → **System** → **Global permissions**: check that a group `opsflow-bot` belongs to has *Browse users and groups*; the group lookup needs it. In Atlassian Administration, `opsflow-bot` → **Groups** shows its groups.
  4. `opsflow-bot` → **Create credentials**: create two API tokens with the same expiry, and paste each straight into its n8n credential in 3.8.

     | Token name | App | Scopes | Used for |
     | --- | --- | --- | --- |
     | `opsflow-jira-bot-work` | Jira | classic `read:jira-work`, `write:jira-work` | create metadata, create issue, attachments, search, comments |
     | `opsflow-jira-bot-group-read` | Jira | granular `read:group:jira`, `read:user:jira`, `read:avatar:jira` | team group lookup |

- **Success:** the service account page lists Jira app access and both tokens with their scopes and expiry; the space **Access** list shows `opsflow-bot` with the member role.
- **If it fails:** no **Service accounts** menu: you are not an organization admin, or the site is on Government Cloud. `opsflow-bot` is not found in **Add people**: its Jira app access is missing. A wrong scope cannot be edited: delete the token and create it again. The classic scope `read:jira-user` gave 401 "scope does not match" for the group lookup, so use the granular scopes.
- **Source:** Recorded (2026-12-19): service account, Jira **User** role, space member role, *Browse users and groups* through the Jira default users group, both tokens and their scopes, expiry 2027-06-30.

> **Placeholders**
> - `<OWNER_TEAM>`: the team or role that manages the account, for example the MSP operations team. Write a team or role, not a person.
> - `<SERVICE_ACCOUNT_EMAIL>`: the address Atlassian generates for the account, in the form `opsflow-bot-<random>@serviceaccount.atlassian.com`. It is on the service account page and cannot be changed. It is an identifier, not a mailbox.
> - `<JIRA_WORK_TOKEN>`, `<JIRA_GROUP_TOKEN>`: shown once when created. Never store them outside n8n credentials.

### 3.8 Create the n8n credentials

- **Where:** n8n → **Overview** → **Create** ▾ → **Create Credential**.
- **Do:** make the GenAI key as in the callout below, then create the credentials the workflows use, with these names ([naming rule](../../workflows/README.md#naming)). `opsflow-frontendhook-key` needs a value from Phase 4; create it in step 4.1.

  | Credential | Type | Fields | Used by |
  | --- | --- | --- | --- |
  | `opsflow-jira-bot-work` | Basic Auth | User `<SERVICE_ACCOUNT_EMAIL>`, Password `<JIRA_WORK_TOKEN>` | `Jira - 생성 메타데이터 조회`, `Jira - 이슈 생성`, `Jira - 첨부 추가` (5C), `Jira - 후보 검색` (5B, 5E), `Jira - 최근 댓글 조회` (5D, 5E) |
  | `opsflow-jira-bot-group-read` | Basic Auth | User `<SERVICE_ACCOUNT_EMAIL>`, Password `<JIRA_GROUP_TOKEN>` | `Jira - 담당자 그룹 조회` (both APIs) |
  | `opsflow-frontendhook-key` | Header Auth | Name `X-OpsFlow-Intake-Key`, Value `<WEBHOOK_KEY>` | both intake Webhooks ([Phase 4](phase-4.md)) |
  | `opsflow-postgres` | Postgres | Host `postgres`, Database `opsflow`, User `opsflow_n8n`, Password `<OPSFLOW_N8N_DB_PASSWORD>`, Port `5432`, SSL disable | every `Postgres - …` node |
  | `opsflow-genai-api-key` | Bearer Auth | Token `<OCI_GENAI_API_KEY>` | `OCI GenAI - 초안 생성`, `OCI GenAI - 이슈 분석` (5D) |

- **Success:** each credential saves; Postgres passes **Test**. Basic Auth has no **Test** button: the Jira credentials are proven by the first run of a Jira node.
- **If it fails:** a Jira node returns plain `401 Unauthorized` (without "scope does not match"): **User** holds only the account name; enter the whole `<SERVICE_ACCOUNT_EMAIL>` without spaces or line breaks. Postgres *connection refused* means the host is not `postgres` (the Compose service name) or the password differs from `.env`.
- **Source:** Recorded (2026-12-19): names, types and the nodes using each credential, read from the **Credentials** list. The GenAI key steps are reconstructed from the OCI documentation.

> **Placeholders**
> - `<OPSFLOW_N8N_DB_PASSWORD>`: the `OPSFLOW_N8N_DB_PASSWORD` line in `<OPS_DIR>/.env`. Show it only on your screen: `sudo grep '^OPSFLOW_N8N_DB_PASSWORD=' .env | cut -d= -f2-`.
> - `<WEBHOOK_KEY>`: the `OPSFLOW_INTAKE_WEBHOOK_KEY` line in `<OPS_DIR>/.env`, created in [Phase 4, step 4.1](phase-4.md#41-create-the-webhook-key-and-credential).
> - `<OCI_GENAI_API_KEY>`: the key for the OCI Generative AI endpoint of [Phase 4, step 4.4](phase-4.md#44-ask-oci-generative-ai-for-the-draft). Make it with [Phase 5I, step 5I.0](phase-5i.md#5i0-create-the-genai-api-key-and-policy): the key in the OCI console and the policy that lets it call the models. One key serves the draft, the briefing and the similar-issue search.

### 3.8b Enter your values and copy the workflows

- **Where:** your PC browser. Open [`workflows/setup.html`](../../workflows/setup.html) on GitHub → **Download raw file** (the arrow icon), then double-click the downloaded file. The page is in Korean.
- **Do:** enter the values once. The page says where to find each one, and nothing you enter leaves the browser. Do not enter passwords or tokens; those stay in the n8n credentials of step 3.8. A closed page forgets the values, so keep it open or keep your private note.

  | On the page | Where to find it |
  | --- | --- |
  | Jira Cloud ID | Step 3.5 |
  | Jira 스페이스 키, 업무 유형 「작업」 ID | Steps 3.2 and 3.4 |
  | 필드 목록 붙여 넣기 | All text of the second page of step 3.4. It fills the field IDs |
  | 담당자 그룹 이름 | Step 3.6 |
  | OCI GenAI 리전, OCI 컴파트먼트 OCID | [Phase 5I, step 5I.0](phase-5i.md#5i0-create-the-genai-api-key-and-policy) |

  When a later Phase says to paste a workflow, do this:

  1. On the page, press **복사** next to the workflow.
  2. n8n → **Overview** → **Create workflow**. Click the empty canvas and press **Ctrl+V** (**⌘V** on a Mac).
  3. If *Pasting this from an AI tool?* appears, press **Skip**.
  4. Press **이름 복사** on the page and replace the workflow name at the top left. Reload the browser once it is saved.
- **Success:** the page shows *모두 넣었습니다. 복사할 수 있습니다.* In n8n every node is connected and none has a red warning.
- **If it fails:** a node with a red warning: its credential is missing or has another name than in step 3.8 (`opsflow-frontendhook-key` is made in 4.1, `opsflow-followup-slack-bot` in 5B.3). Open the node and pick the credential. Nothing appears on paste: click the empty canvas first, then paste again. *목록에 없는 필드*: the field is not on the create screen of `작업` (step 3.3).
- **Source:** Run on 2026-12-22: pasted into an empty n8n 3.4.4 and run to the end against mock Jira, GenAI and Slack servers. Not connected to the real services.

### 3.9 Check a second engineer's access (not verified)

- **Do:** with a second engineer's own account and the approved private path, open the intake web. Do not share the Owner account.
- **Success:** the second engineer submits a synthetic request without seeing the n8n editor.
- **Source:** Not done. Team access (for example an internal load balancer with SSO) is still to be designed.

### 3.10 Inspect what a run leaves behind (not verified)

- **Do:** run a successful, a forced-failure and a waiting synthetic execution with a recognizable marker, then look for the marker in n8n **Executions**, container logs, the OpsFlow database and a backup.
- **Success:** you can state where synthetic text is stored and for how long. Use this list when asking the data owner for approval.
- **Source:** Not done.

### 3.11 Rotate the service account tokens

- **When:** before the tokens expire. The current tokens expire on **2027-06-30**; start two weeks earlier, and repeat for every new expiry date. Put the date in the team calendar, owned by a role rather than a person. A token is replaced the same way when it may have leaked.
- **Where:** Atlassian Administration → **Directory** → **Service accounts** → `opsflow-bot`; then n8n → **Overview** → **Credentials**.
- **Do:**
  1. **Create credentials** for a new `opsflow-jira-bot-work` token with the same scopes as in 3.7 and a new expiry date.
  2. In n8n open the credential `opsflow-jira-bot-work`, replace only **Password** with the new token and **Save**. The nodes keep pointing at the same credential, so no workflow needs to be published again.
  3. Request a synthetic draft and register it in the intake web, then check **Executions**: no Jira node returns 401.
  4. Back on `opsflow-bot` → **Credentials** (type *API tokens*), delete the old token.
  5. Repeat 1 to 4 for `opsflow-jira-bot-group-read` with its granular scopes. Then update the expiry date in this guide (status and this step).
- **Success:** the token list shows only the new tokens with the new expiry; the assignee dropdown, issue creation and attachments still work.
- **If it fails:** 401 after the swap: the new token's scopes differ from 3.7, or **Password** has a stray space. Put the old token back if it has not been deleted yet, or create the token again.
- **Source:** Planned (2026-12-19); not yet run. Expiry date recorded.

## Exit check

The `작업` type and the fields of step 3.3 are readable in create metadata, the group, the service account and the credentials exist, the token expiry is in the team calendar, and no production write or live alert is enabled.

---

## 한국어

### 상태와 범위

- **준비하는 것:** 접수 필드를 갖춘 내부 Jira 요청 스페이스, `<JIRA_TEAM_GROUP>` 그룹, 모든 Jira 호출에 쓰는 Atlassian 서비스 계정 `opsflow-bot`(2026-12-19 검증), OCI Generative AI 키, n8n 자격 증명.
- **이 단계가 따르는 결정:** 업무 유형은 `작업` 하나입니다(2026-12-14). Jira 호출은 사람 계정이 아니라 서비스 계정 `opsflow-bot`으로 합니다(2026-12-19. 한 사람의 토큰을 쓰던 2026-12-14 결정을 대체). 서비스 계정은 조직에 속하고, 비밀번호 로그인이 없으며, Jira 라이선스를 쓰지 않고, 조직 관리자가 관리합니다. 그래서 담당자가 인사이동하거나 퇴사해도 연동이 유지됩니다. 만들어지는 이슈의 보고자와 첨부를 올린 사람은 모두 `opsflow-bot`입니다. 모든 Jira 호출은 `https://api.atlassian.com/ex/jira/<CLOUD_ID>`를 거칩니다. 서비스 계정의 범위 지정 토큰은 이 주소만 받습니다. 그룹 조회는 Granular 범위를 가진 별도 토큰을 씁니다.
- **토큰 만료:** 서비스 계정 토큰 두 개는 2027-06-30에 만료되므로 그 전에 교체해야 합니다([3.11](#311-서비스-계정-토큰-교체)).
- **미검증:** 두 번째 엔지니어 접근, 모델 엔드포인트로 나가는 경로 승인, 실행 기록·로그·DB·백업에 남는 데이터.
- **승인 대기:** 실제 데이터의 처리 리전, 보존, 접근, 삭제. 그 전까지는 가상 데이터만 씁니다.
- Slack 봇과 그 자격 증명은 Phase 5B에서 다룹니다.

### 시작 전에

- Phase 2를 마쳤습니다.
- Jira Cloud 관리자 권한(그룹과 서비스 계정은 조직 관리자, 필드와 권한은 Jira 관리자)이 있습니다.

### 단계

#### 3.1 Compose 프로젝트 확인

- **화면:** VM 셸.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose ls -a
  ```

- **성공 시:** `<OPS_DIR>` 프로젝트(폴더 이름과 같음)는 *running*, 목록에 있다면 `opsflow-restore-drill`은 *exited*입니다. `<OPS_DIR>`에서만 작업합니다.
- **실패 시 확인:** 복원본이 실행 중이면 [복원 절차](../phase-2-restore-drill.md#3-windows에서-로그인-확인-후-복원본-중지하기)의 명령으로 중지합니다.
- **근거:** 재구성.

> **참고** `<OPS_DIR>`: [Phase 2의 2.1](phase-2.md#21-compose-파일-만들기)에서 만든 Compose 폴더. 잘 모르겠으면 `CONFIG FILES` 열에서 파일 이름을 뺀 경로입니다.

#### 3.2 요청 스페이스 만들기

- **화면:** Jira → **Spaces** → **Create space**.
- **할 일:** OpsFlow가 등록할 요청을 쌓을 내부 스페이스를 만듭니다. JSM 프로젝트와 분리합니다. 실제 데이터 승인 전에는 가상 요청만 넣습니다. 접수에는 `작업` 업무 유형 하나만 씁니다.
- **성공 시:** 스페이스가 열리고 `작업` 항목을 직접 만들 수 있습니다.
- **실패 시 확인:** 스페이스 생성 권한이 필요합니다. Jira 관리자에게 요청합니다.
- **근거:** 재구성(템플릿은 기록하지 않음). 업무 유형 하나는 기록된 결정입니다.

> **자리표시자** `<JIRA_PROJECT_KEY>`: 스페이스 키. 이슈 키에서 숫자 앞 글자입니다(`<JIRA_PROJECT_KEY>-12`). **Space settings → Details → Key**에도 있습니다.

#### 3.3 접수 필드 만들기

- **화면:** Jira → **⚙ Settings** → **Work items** → **Fields** → **Create new field**, 이어서 요청 스페이스 `작업`의 생성 화면에 각 필드를 추가합니다.
- **할 일:** 아래 필드를 만듭니다. 이름이 같아야 합니다. 워크플로는 이후 필드 ID로 읽습니다.

  | 필드 | 유형 | 선택지 | 채우는 쪽 |
  | --- | --- | --- | --- |
  | `고객사` | 선택 목록(단일) | 가상 고객사. 예: `A고객사`, `B고객사` | 검토자 |
  | `발생 경로` | 선택 목록(단일) | 예: `고객 요청`, `OCI 공지·알람` | 검토자 |
  | `소통 채널` | 선택 목록(단일) | `메일`, `OCI-HelpCenter (JSM)`, `메신저`, `유선` | 워크플로(첫 화면 선택) |
  | `시작일` | 날짜 | | 검토자(날짜만) |
  | `고객담당자` | 짧은 텍스트 | | 검토자. 발신자로 미리 채움 |
  | `참여자` | 사용자 선택(여러 명) | | 검토자, 선택 사항(부담당자, [5A.5b](phase-5a.md#5a5b-참여자-추가)) |

  접수 ID용 필드는 만들지 않습니다. 접수 ID는 중복 등록을 막는 내부 꼬리표일 뿐 사람에게 보이지 않습니다. [Phase 5C의 5C.4](phase-5c.md#5c4-메일-필드-만들기-선택) 메일 필드 두 개는 선택 사항입니다. 담당자는 기본 **담당자(Assignee)** 필드를 쓰고, 보고자는 서비스 계정 `opsflow-bot`입니다(3.7).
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
> - `<CF_CUSTOMER>`, `<CF_ORIGIN>`, `<CF_CHANNEL>`, `<CF_START_DATE>`, `<CF_CONTACT>`, `<CF_PARTICIPANTS>`: 두 번째 페이지에서 `고객사`, `발생 경로`, `소통 채널`, `시작일`, `고객담당자`, `참여자`의 `fieldId`(`customfield_<번호>`).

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
- **할 일:** 이름 `<JIRA_TEAM_GROUP>`, 설명 `OpsFlow 접수 웹 담당자 드롭다운에 보이는 팀원`. **Add group members**로 배정할 엔지니어를 넣습니다. 멤버가 요청 스페이스에서 배정 가능한지 확인합니다.
- **성공 시:** 그룹에 팀원만 보입니다.
- **실패 시 확인:** 조직 관리자 권한이 없으면 메뉴가 보이지 않습니다. 관리자에게 이 단계를 부탁합니다. 드롭다운에는 보이는데 배정이 안 되는 멤버는 스페이스의 *할당 가능한 사용자* 권한이 없는 것입니다.
- **근거:** 기록됨.

> **참고** `<JIRA_TEAM_GROUP>`: 접수 웹 담당자 드롭다운을 채우는 Jira 그룹 이름. 이름은 자유지만 n8n 노드 `Jira - 담당자 그룹 조회`의 URL([Phase 4의 4.7](phase-4.md#47-팀-그룹-조회))에 같은 이름이 들어가야 합니다. 그룹 이름을 바꾸면 그 URL도 바꾸고 워크플로를 Publish합니다. 안 바꾸면 드롭다운에 *미배정*만 나옵니다. Atlassian Administration → **Directory** → **Groups**에서 봅니다.

#### 3.7 서비스 계정과 API 토큰 만들기

- **화면:** Atlassian Administration(`admin.atlassian.com`) → **Directory** → **Service accounts**, 이어서 Jira.
- **할 일:**
  1. **Create service account**: 이름 `opsflow-bot`(이 이름이 보고자와 첨부 올린 사람으로 보입니다). 설명 `OpsFlow n8n 연동용. 담당: <OWNER_TEAM>`. 앱 접근은 **Jira**에 역할 **User**만 줍니다. App Admin은 주지 않습니다.
  2. Jira → 요청 스페이스 → **Space settings** → **Access** → **Add people**: `opsflow-bot`을 스페이스의 구성원 역할로 추가합니다. 관리자 역할은 주지 않습니다. **Space settings** → **Permissions**에서 이 역할에 *Browse projects*, *Create issues*, *Create attachments*가 있는지 확인합니다.
  3. Jira → **⚙ Settings** → **System** → **Global permissions**: `opsflow-bot`이 속한 그룹에 *사용자와 그룹 찾아보기*(Browse users and groups)가 있는지 확인합니다. 그룹 조회에 필요합니다. 소속 그룹은 Atlassian Administration의 `opsflow-bot` → **Groups**에서 봅니다.
  4. `opsflow-bot` → **자격 증명 만들기**(Create credentials): 만료일이 같은 API 토큰 두 개를 만들고, 각각 3.8의 n8n 자격 증명에 바로 붙여 넣습니다.

     | 토큰 이름 | 앱 | 범위 | 용도 |
     | --- | --- | --- | --- |
     | `opsflow-jira-bot-work` | Jira | Classic `read:jira-work`, `write:jira-work` | 생성 메타데이터, 이슈 생성, 첨부, 검색, 댓글 |
     | `opsflow-jira-bot-group-read` | Jira | Granular `read:group:jira`, `read:user:jira`, `read:avatar:jira` | 팀 그룹 조회 |

- **성공 시:** 서비스 계정 화면에 Jira 앱 접근과 두 토큰(범위, 만료일)이 보이고, 스페이스 **Access** 목록에 `opsflow-bot`이 구성원 역할로 보입니다.
- **실패 시 확인:** **Service accounts** 메뉴가 없으면 조직 관리자가 아니거나 Government Cloud 사이트입니다. **Add people**에서 `opsflow-bot`이 검색되지 않으면 Jira 앱 접근이 빠진 것입니다. 범위는 수정할 수 없으니 잘못 골랐으면 토큰을 지우고 다시 만듭니다. 그룹 조회에 Classic 범위 `read:jira-user`를 쓰면 401 "scope does not match"가 났습니다. Granular 범위를 씁니다.
- **근거:** 기록됨(2026-12-19): 서비스 계정, Jira **User** 역할, 스페이스 구성원 역할, Jira 기본 사용자 그룹을 통한 *사용자와 그룹 찾아보기*, 두 토큰과 범위, 만료일 2027-06-30.

> **자리표시자**
> - `<OWNER_TEAM>`: 계정을 관리하는 팀이나 역할. 예: MSP 운영팀. 사람 이름이 아니라 팀이나 역할을 적습니다.
> - `<SERVICE_ACCOUNT_EMAIL>`: Atlassian이 만들어 주는 계정 주소. 형식은 `opsflow-bot-<임의 문자>@serviceaccount.atlassian.com`입니다. 서비스 계정 화면에 있고 바꿀 수 없습니다. 메일함이 아니라 식별자입니다.
> - `<JIRA_WORK_TOKEN>`, `<JIRA_GROUP_TOKEN>`: 만들 때 한 번만 보입니다. n8n 자격 증명 밖에 저장하지 않습니다.

#### 3.8 n8n 자격 증명 만들기

- **화면:** n8n → **Overview** → **Create** ▾ → **Create Credential**.
- **할 일:** 아래 콜아웃대로 GenAI 키를 만든 뒤, 워크플로가 쓰는 자격 증명을 이 이름으로 만듭니다([이름 규칙](../../workflows/README.md#이름-규칙)). `opsflow-frontendhook-key`는 Phase 4의 값이 필요하므로 4.1에서 만듭니다.

  | 자격 증명 | 유형 | 입력 | 쓰는 노드 |
  | --- | --- | --- | --- |
  | `opsflow-jira-bot-work` | Basic Auth | User `<SERVICE_ACCOUNT_EMAIL>`, Password `<JIRA_WORK_TOKEN>` | `Jira - 생성 메타데이터 조회`, `Jira - 이슈 생성`, `Jira - 첨부 추가`(5C), `Jira - 후보 검색`(5B·5E), `Jira - 최근 댓글 조회`(5D·5E) |
  | `opsflow-jira-bot-group-read` | Basic Auth | User `<SERVICE_ACCOUNT_EMAIL>`, Password `<JIRA_GROUP_TOKEN>` | `Jira - 담당자 그룹 조회`(두 API) |
  | `opsflow-frontendhook-key` | Header Auth | Name `X-OpsFlow-Intake-Key`, Value `<WEBHOOK_KEY>` | 두 접수 Webhook([Phase 4](phase-4.md#한국어)) |
  | `opsflow-postgres` | Postgres | Host `postgres`, Database `opsflow`, User `opsflow_n8n`, Password `<OPSFLOW_N8N_DB_PASSWORD>`, Port `5432`, SSL disable | 모든 `Postgres - …` 노드 |
  | `opsflow-genai-api-key` | Bearer Auth | Token `<OCI_GENAI_API_KEY>` | `OCI GenAI - 초안 생성`, `OCI GenAI - 이슈 분석`(5D) |

- **성공 시:** 모두 저장되고 Postgres는 **Test**를 통과합니다. Basic Auth에는 **Test** 버튼이 없어서, Jira 자격 증명은 Jira 노드의 첫 실행으로 확인합니다.
- **실패 시 확인:** Jira 노드가 "scope does not match" 없이 `401 Unauthorized`만 내면 **User**에 계정 이름만 넣은 것입니다. `<SERVICE_ACCOUNT_EMAIL>` 전체를 공백이나 줄바꿈 없이 넣습니다. Postgres *connection refused*는 Host가 `postgres`(Compose 서비스 이름)가 아니거나 비밀번호가 `.env`와 다른 것입니다.
- **근거:** 기록됨(2026-12-19): **Credentials** 목록에서 확인한 이름, 유형, 쓰는 노드. GenAI 키 만들기는 OCI 문서를 바탕으로 재구성.

> **자리표시자**
> - `<OPSFLOW_N8N_DB_PASSWORD>`: `<OPS_DIR>/.env`의 `OPSFLOW_N8N_DB_PASSWORD` 줄. 내 화면에서만 확인합니다: `sudo grep '^OPSFLOW_N8N_DB_PASSWORD=' .env | cut -d= -f2-`.
> - `<WEBHOOK_KEY>`: `<OPS_DIR>/.env`의 `OPSFLOW_INTAKE_WEBHOOK_KEY` 줄. [Phase 4의 4.1](phase-4.md#41-webhook-키와-자격-증명-만들기)에서 만듭니다.
> - `<OCI_GENAI_API_KEY>`: [Phase 4의 4.4](phase-4.md#44-oci-generative-ai로-초안-만들기) OCI Generative AI 엔드포인트용 키. [Phase 5I의 5I.0](phase-5i.md#5i0-genai-api-키와-정책-만들기)대로 OCI 콘솔에서 키를 만들고, 그 키가 모델을 부를 수 있게 정책을 넣습니다. 키 하나를 초안, 브리핑, 유사 이슈 검색에 같이 씁니다.

#### 3.8b 값을 넣고 워크플로 복사하기

- **화면:** 내 PC 브라우저. GitHub에서 [`workflows/setup.html`](../../workflows/setup.html)을 열고 **Download raw file**(화살표 아이콘)로 내려받은 뒤 두 번 눌러 엽니다.
- **할 일:** 값을 한 번 넣습니다. 값마다 찾는 곳이 화면에 있고, 넣은 값은 브라우저 밖으로 나가지 않습니다. 비밀번호와 토큰은 넣지 않습니다. 3.8의 n8n 자격 증명에만 둡니다. 창을 닫으면 값이 사라지니 열어 두거나 비공개 메모를 남깁니다.

  | 화면의 칸 | 찾는 곳 |
  | --- | --- |
  | Jira Cloud ID | 3.5 |
  | Jira 스페이스 키, 업무 유형 「작업」 ID | 3.2, 3.4 |
  | 필드 목록 붙여 넣기 | 3.4의 두 번째 페이지 글자 전체. 필드 ID가 자동으로 채워집니다 |
  | 담당자 그룹 이름 | 3.6 |
  | OCI GenAI 리전, OCI 컴파트먼트 OCID | [Phase 5I의 5I.0](phase-5i.md#5i0-genai-api-키와-정책-만들기) |

  뒤 Phase에서 워크플로를 붙여 넣으라고 하면 이렇게 합니다.

  1. 화면에서 그 워크플로의 **복사**를 누릅니다.
  2. n8n → **Overview** → **Create workflow**. 빈 캔버스를 한 번 누르고 **Ctrl+V**(Mac은 **⌘V**)를 누릅니다.
  3. *Pasting this from an AI tool?* 창이 뜨면 **Skip**을 누릅니다.
  4. 화면의 **이름 복사**를 눌러 왼쪽 위 워크플로 이름을 바꿉니다. 저장되면 브라우저를 새로 고칩니다.
- **성공 시:** 화면에 *모두 넣었습니다. 복사할 수 있습니다.*가 보입니다. n8n에서는 노드가 모두 이어져 있고 빨간 경고가 없습니다.
- **실패 시 확인:** 빨간 경고가 있는 노드: 자격 증명이 없거나 이름이 3.8과 다릅니다(`opsflow-frontendhook-key`는 4.1, `opsflow-followup-slack-bot`은 5B.3에서 만듭니다). 노드를 열어 자격 증명을 고릅니다. 붙여 넣어도 아무것도 안 나옴: 빈 캔버스를 먼저 누르고 다시 붙여 넣습니다. *목록에 없는 필드*: 그 필드가 `작업`의 생성 화면에 없습니다(3.3).
- **근거:** 실행함(2026-12-22): 빈 n8n 3.4.4에 붙여 넣고 가짜 Jira·GenAI·Slack 서버로 끝까지 실행. 실제 서비스와는 연결하지 않음.

#### 3.9 두 번째 엔지니어 접근 확인 (미검증)

- **할 일:** 두 번째 엔지니어 본인 계정과 승인된 사설 경로로 접수 웹을 엽니다. Owner 계정은 공유하지 않습니다.
- **성공 시:** 두 번째 엔지니어가 n8n 편집기를 보지 않고 가상 요청을 등록합니다.
- **근거:** 미실시. 팀 접근 방식(예: 내부 로드밸런서 + SSO)은 아직 설계 전입니다.

#### 3.10 실행 후 남는 데이터 확인 (미검증)

- **할 일:** 알아볼 수 있는 표식을 넣은 가상 입력으로 성공, 강제 실패, 대기 실행을 한 번씩 만든 뒤, n8n **Executions**, 컨테이너 로그, OpsFlow DB, 백업에서 표식을 찾습니다.
- **성공 시:** 가상 텍스트가 어디에 얼마나 남는지 말할 수 있습니다. 데이터 소유자 승인을 받을 때 이 목록을 씁니다.
- **근거:** 미실시.

#### 3.11 서비스 계정 토큰 교체

- **언제:** 토큰이 만료되기 전. 지금 토큰은 **2027-06-30**에 만료되므로 2주 전에 시작하고, 새 만료일마다 반복합니다. 날짜는 사람이 아니라 역할이 맡는 팀 캘린더에 넣습니다. 토큰이 새었을 수 있을 때도 같은 방법으로 바꿉니다.
- **화면:** Atlassian Administration → **Directory** → **Service accounts** → `opsflow-bot`, 이어서 n8n → **Overview** → **Credentials**.
- **할 일:**
  1. **자격 증명 만들기**로 3.7과 같은 범위, 새 만료일의 `opsflow-jira-bot-work` 토큰을 만듭니다.
  2. n8n에서 자격 증명 `opsflow-jira-bot-work`를 열어 **Password**만 새 토큰으로 바꾸고 **Save**합니다. 노드는 같은 자격 증명을 계속 가리키므로 워크플로를 다시 Publish하지 않아도 됩니다.
  3. 접수 웹에서 가상 데이터로 초안을 요청하고 등록한 뒤, **Executions**에서 Jira 노드에 401이 없는지 봅니다.
  4. `opsflow-bot` → **Credentials**(유형 *API tokens*)로 돌아가 예전 토큰을 지웁니다.
  5. `opsflow-jira-bot-group-read`도 Granular 범위로 1~4를 반복합니다. 끝나면 이 문서의 만료일(상태와 이 단계)을 고칩니다.
- **성공 시:** 토큰 목록에 새 만료일의 새 토큰만 있고, 담당자 드롭다운·이슈 생성·첨부가 계속 됩니다.
- **실패 시 확인:** 바꾼 뒤 401이면 새 토큰 범위가 3.7과 다르거나 **Password**에 공백이 들어간 것입니다. 예전 토큰을 아직 지우지 않았다면 되돌리고, 아니면 토큰을 다시 만듭니다.
- **근거:** 계획(2026-12-19). 아직 실행하지 않았습니다. 만료일은 기록됨.

### 완료 확인

`작업` 유형과 3.3의 필드가 생성 메타데이터에서 읽히며, 그룹·서비스 계정·자격 증명이 있고, 토큰 만료일이 팀 캘린더에 있으며, 운영 쓰기나 실제 알림은 켜져 있지 않습니다.

---

**References / 참고 문서**

- [Jira REST API v3: Issues (create, create metadata)](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/)
- [Jira REST API v3: Groups](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-groups/)
- [Jira Cloud platform: Scopes](https://developer.atlassian.com/cloud/jira/platform/scopes-for-oauth-2-3LO-and-forge-apps/)
- [Atlassian: Understand service accounts](https://support.atlassian.com/user-management/docs/understand-service-accounts/)
- [Atlassian: Manage API tokens for service accounts](https://support.atlassian.com/user-management/docs/manage-api-tokens-for-service-accounts/)
- [Atlassian: 401 Unauthorized when a service account calls the Jira API](https://support.atlassian.com/atlassian-cloud/kb/401-unauthorized-error-when-service-account-accesses-jira-or-confluence-api/)
- [Atlassian: Create groups](https://support.atlassian.com/user-management/docs/create-groups/)
- [n8n: Credentials](https://docs.n8n.io/credentials/)
