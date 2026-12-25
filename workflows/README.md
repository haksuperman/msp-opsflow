# Workflows

[English](#workflows) · [한국어](#한국어)

Everything needed to build the 8 n8n workflows. No real values, keys or tokens belong here.

- **To build:** open [`setup.html`](setup.html) in a browser, enter your values and paste each workflow into n8n ([Phase 2B, step 2B.8b](../docs/phases/phase-2b.md#2b8b-enter-your-values-and-copy-the-workflows)).
- **`<workflow>/workflow.json`:** the same workflow with `<...>` placeholders. Do not paste it directly; `setup.html` fills the values in.
- **`<workflow>/*.js`, `*.sql`:** the source of each Code and Postgres node.
- **After changing a Code file, a query or a node:** run `node workflows/build.js` and commit the result. `node workflows/build.js --check` tells whether the files are up to date. Nodes and connections are in [`build.js`](build.js), the page is [`setup.template.html`](setup.template.html).

The node-by-node explanation is in the [phase guides](../docs/phases/README.md). See the [MVP design](../docs/mvp-design.md) for workflow requirements and acceptance checks.

## Workflows in use

| Workflow | Purpose | Trigger |
| --- | --- | --- |
| `opsflow-intake-draft-api` | AI draft of title, summary, customer and origin; team member list for the assignee field | Webhook `opsflow/intake/v1/draft` |
| `opsflow-intake-submit-api` | Creates the Jira issue in the operations space; blocks a duplicate for the same mail or JSM request | Webhook `opsflow/intake/v1/submit` |
| `opsflow-intake-attach-api` | Uploads attachments to issues OpsFlow created | Webhook `opsflow/intake/v1/attach` |
| `opsflow-intake-mail-check-api` | Tells whether an uploaded mail is already registered (read-only) | Webhook `opsflow/intake/v1/mail-check` |
| `opsflow-followup-alert` | Morning briefing with a fresh AI judgement each day, posted to each customer's Slack channel | Schedule, 09:00 KST business days |
| `opsflow-followup-checkpoint` | Daytime check, replying under the morning briefing for issues that have not moved | Schedule, 14:00 KST business days |
| `opsflow-similar-card` | Keeps a short AI card and vector for every issue, open or resolved; only changed issues are redone | Schedule, every 30 minutes |
| `opsflow-similar-suggest` | Finds similar issues for a new issue and leaves one suggestion comment on it, then one follow-up when a linked open issue is resolved | Schedule, every 5 minutes |

How the admin uses each one is in the [admin guide](../docs/operations-runbook.md#workflows-n8n).

## Naming

| Object | Rule | Example |
| --- | --- | --- |
| Workflow | `opsflow-<area>-<function>` (kebab-case) | `opsflow-intake-draft-api`, `opsflow-intake-submit-api` |
| Node | `<System> - <action>` | `Webhook - 초안 요청 수신`, `Jira - 담당자 그룹 조회`, `Code - 초안 응답 구성` |
| Webhook path | `opsflow/<area>/v<major>/<action>` | `opsflow/intake/v1/draft` |
| Web API path (nginx) | `/api/<area>/v<major>/<action>` | `/api/intake/v1/submit` |
| Credential | `opsflow-<area>-<purpose>` | `opsflow-frontendhook-key` |
| Environment variable | `OPSFLOW_<AREA>_<PURPOSE>` | `OPSFLOW_INTAKE_WEBHOOK_KEY` |
| Jira group | Free; must match the n8n group lookup URL | `<JIRA_TEAM_GROUP>` (assignee dropdown members) |
| New database objects | snake_case | `jira_submission_guard` |

Existing workflows and database objects created before these rules keep their names.

## Publish versions

Every n8n **Publish** gets a version name and a change description.

- **Version name:** `vX.Y.Z - <change summary>`, for example `v1.2.0 - 담당자 그룹 드롭다운 추가`.
  - `X`: breaking change to the workflow's API contract (request or response fields the web depends on). Also bump the webhook path's `v<major>`.
  - `Y`: new capability that stays compatible, such as a new node or a new response field.
  - `Z`: fix or wording change with no new capability, such as a prompt tweak or a bug fix.
- **Describe changes:** one line naming the nodes that changed and what changed, for example `Jira - 담당자 그룹 조회 추가, Code - 초안 응답 구성에 options.assignees 추가`.
- Versions count per workflow. The draft and submit APIs keep separate numbers.
- Never put tokens, keys, internal addresses or real customer data in the version name or description.

## Jira credentials

- Issue creation and create-metadata calls keep their existing credential.
- `Jira - 담당자 그룹 조회` (`GET /rest/api/3/group/member`) uses a separate read-only credential. Its API token is a scoped token with the granular scopes `read:group:jira`, `read:user:jira` and `read:avatar:jira`. The classic `read:jira-user` scope was rejected with "scope does not match" (401).
- Call scoped tokens through `https://api.atlassian.com/ex/jira/<cloud ID>/rest/api/3/...`, the same base URL as the other Jira nodes.
- Give only the scopes each node needs. Keep tokens in n8n credentials, never in node fields, exports or this repository.

---

## 한국어

n8n 워크플로 8개를 만드는 데 필요한 파일입니다. 실제 값, 키, 토큰은 넣지 않습니다.

- **만들 때:** 브라우저로 [`setup.html`](setup.html)을 열어 우리 회사 값을 넣고, 워크플로를 하나씩 n8n에 붙여 넣습니다([Phase 2B의 2B.8b](../docs/phases/phase-2b.md#2b8b-값을-넣고-워크플로-복사하기)).
- **`<워크플로>/workflow.json`:** 값 자리가 `<...>`인 같은 워크플로입니다. 바로 붙여 넣지 않습니다. `setup.html`이 값을 채웁니다.
- **`<워크플로>/*.js`, `*.sql`:** Code 노드와 Postgres 노드의 원본입니다.
- **Code, 쿼리, 노드를 바꾼 뒤:** `node workflows/build.js`를 실행하고 결과도 함께 커밋합니다. `node workflows/build.js --check`는 파일이 최신인지 알려 줍니다. 노드와 연결은 [`build.js`](build.js), 화면은 [`setup.template.html`](setup.template.html)에 있습니다.

노드별 설명은 [Phase 가이드](../docs/phases/README.md#한국어)에 있습니다. 설계와 검증 기준은 [MVP 설계](../docs/mvp-design.md#한국어)를 참고하세요.

### 사용 중인 워크플로

| 워크플로 | 용도 | 실행 조건 |
| --- | --- | --- |
| `opsflow-intake-draft-api` | AI가 제목, 요약, 고객사, 발생 경로 초안 작성. 담당자 칸의 팀원 목록 | Webhook `opsflow/intake/v1/draft` |
| `opsflow-intake-submit-api` | 운영 Jira 스페이스에 이슈 생성. 같은 메일·JSM 요청의 중복 등록 차단 | Webhook `opsflow/intake/v1/submit` |
| `opsflow-intake-attach-api` | OpsFlow가 만든 이슈에 첨부 파일 업로드 | Webhook `opsflow/intake/v1/attach` |
| `opsflow-intake-mail-check-api` | 올린 메일이 이미 등록됐는지 확인(읽기만) | Webhook `opsflow/intake/v1/mail-check` |
| `opsflow-followup-alert` | 아침 브리핑. 매일 AI가 새로 판단해 고객사별 Slack 채널에 게시 | 스케줄, 영업일 09:00(KST) |
| `opsflow-followup-checkpoint` | 업무 중 확인. 움직임 없는 이슈를 아침 브리핑 아래 답글로 알림 | 스케줄, 영업일 14:00(KST) |
| `opsflow-similar-card` | 열린 이슈와 해결된 이슈 모두에 짧은 AI 카드와 벡터를 둠. 바뀐 이슈만 다시 만듦 | 스케줄, 30분마다 |
| `opsflow-similar-suggest` | 신규 이슈의 비슷한 사례를 찾아 그 이슈에 제안 댓글 하나를 남김. 연결된 진행 중 이슈가 해결되면 후속 댓글 하나 | 스케줄, 5분마다 |

관리자가 각 워크플로를 어떻게 다루는지는 [관리자 가이드](../docs/operations-runbook.md#워크플로n8n)에 있습니다.

### 이름 규칙

| 대상 | 규칙 | 예 |
| --- | --- | --- |
| 워크플로 | `opsflow-<영역>-<기능>` (kebab-case) | `opsflow-intake-draft-api`, `opsflow-intake-submit-api` |
| 노드 | `<시스템> - <동작>` | `Webhook - 초안 요청 수신`, `Jira - 담당자 그룹 조회`, `Code - 초안 응답 구성` |
| Webhook 경로 | `opsflow/<영역>/v<주 버전>/<동작>` | `opsflow/intake/v1/draft` |
| 웹 API 경로(nginx) | `/api/<영역>/v<주 버전>/<동작>` | `/api/intake/v1/submit` |
| 자격 증명 | `opsflow-<영역>-<용도>` | `opsflow-frontendhook-key` |
| 환경 변수 | `OPSFLOW_<영역>_<용도>` | `OPSFLOW_INTAKE_WEBHOOK_KEY` |
| Jira 그룹 | 자유. n8n 그룹 조회 URL과 같아야 함 | `<JIRA_TEAM_GROUP>` (담당자 드롭다운 멤버) |
| 새 DB 객체 | snake_case | `jira_submission_guard` |

이 규칙 전에 만든 워크플로와 DB 객체는 이름을 바꾸지 않습니다.

### Jira 자격 증명

- 이슈 생성과 생성 메타데이터 조회는 기존 자격 증명을 그대로 씁니다.
- `Jira - 담당자 그룹 조회`(`GET /rest/api/3/group/member`)는 읽기 전용 자격 증명을 따로 씁니다. 이 API 토큰은 범위 지정 토큰이며 Granular 범위 `read:group:jira`, `read:user:jira`, `read:avatar:jira`를 줍니다. Classic 범위 `read:jira-user`로는 "scope does not match"(401)로 거부되었습니다.
- 범위 지정 토큰은 다른 Jira 노드와 같은 `https://api.atlassian.com/ex/jira/<cloud ID>/rest/api/3/...` 주소로 호출합니다.
- 노드마다 필요한 범위만 줍니다. 토큰은 n8n 자격 증명에만 두고 노드 입력값, 내보내기 파일, 이 저장소에는 넣지 않습니다.

### Publish 버전

n8n에서 **Publish**할 때마다 버전 이름과 변경 설명을 적습니다.

- **Version name:** `vX.Y.Z - <변경 요약>`. 예: `v1.2.0 - 담당자 그룹 드롭다운 추가`
  - `X`: 웹이 의존하는 요청·응답 필드가 호환되지 않게 바뀔 때. Webhook 경로의 `v<주 버전>`도 함께 올립니다.
  - `Y`: 호환되는 기능 추가. 예: 노드 추가, 응답 필드 추가
  - `Z`: 기능 추가 없는 수정. 예: 프롬프트 조정, 버그 수정, 문구 변경
- **Describe changes:** 바뀐 노드와 내용을 한 줄로 적습니다. 예: `Jira - 담당자 그룹 조회 추가, Code - 초안 응답 구성에 options.assignees 추가`
- 버전은 워크플로마다 따로 셉니다. 초안 API와 등록 API의 번호는 서로 다릅니다.
- 버전 이름과 설명에는 토큰, 키, 내부 주소, 실제 고객 데이터를 넣지 않습니다.
