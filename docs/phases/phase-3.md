# Phase 3 guide: prepare the private pilot

[English](#phase-3-guide-prepare-the-private-pilot) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **In use:** the original Compose project is separate from the restore drill; an internal Jira request test space with Customer, origin and correlation fields is used by Phases 4 and 5A; the `opsflow-oci-msp-team` Jira group and a read-only scoped token for it exist (see [Jira credentials](../../workflows/README.md#jira-credentials)).
- **Not verified:** a second engineer's access without sharing the Owner account; approved egress for the model endpoint; what reaches execution history, logs, database and backups.
- **Not started:** the SR test space (Phase 6).
- **Pending approval:** processing region, retention, access and deletion for real data. Until then, synthetic data only.
- The internal Slack alert destination is set up with the Phase 5B work and is not covered here.

## Before you start

- Phase 2 is complete.
- Jira Cloud admin access (site admin for groups, space admin for fields).

## Steps

### 3.1 Identify the original Compose project

- **Where:** VM shell.
- **Paste:**

  ```bash
  sudo docker compose ls -a
  ```

- **Success:** `opsflow-pilot` is *running*; `opsflow-restore-drill`, if listed, is *exited*. Work only in the original project.
- **If it fails:** if the restore drill is running, stop it with the command in the [restore drill](../phase-2-restore-drill.md#3-verify-and-stop-the-drill). Do not reinitialize the original.
- **Source:** Reconstructed.

### 3.2 Create the request test space

- **Where:** Jira → **Spaces** → **Create space**.
- **Do:** create an internal space for test requests (synthetic key example: `OPSLAB`, as in [`.env.example`](../../.env.example)). Keep it separate from the live space and from any JSM project.
- **Success:** the space opens and you can create a work item by hand.
- **If it fails:** you need permission to create spaces; ask a Jira admin.
- **Source:** Reconstructed. The template and space type used were not recorded.

### 3.3 Add the intake fields

- **Where:** Jira → the test space → **Space settings** → work types → the type used for requests → fields.
- **Do:** make these fields available on the create screen. Names are the ones the workflows look up.

  | Field | Purpose | Filled by |
  | --- | --- | --- |
  | `고객사` | Customer; its options are the customer list | Reviewer, from Jira's options |
  | `발생 경로` | Origin: who started the contact | Reviewer |
  | `소통 채널` (previously `요청접수채널`) | Channel chosen on the first screen | Workflow |
  | `시작일` | Date the customer contacted us or we contacted them | Reviewer (date only) |
  | `고객담당자` | Customer contact | Reviewer (text, required) |
  | Participant (secondary assignee) | Optional | Reviewer |
  | Intake ID correlation field | Same intake ID as PostgreSQL | Workflow |

- **Success:** a manual test item shows all fields on the create screen.
- **If it fails:** a field missing from the create screen is also missing from create metadata in 3.4.
- **Source:** Partly recorded. Names come from the [requirements](../requirements.md) (IN-04, IN-05, IN-07); field types and the correlation field's name were not recorded.

### 3.4 Read create metadata

- **Where:** a browser signed in to the Jira site. These GET calls use your browser session, so no token is typed anywhere.
- **Do:** open the first address, find the request type's `id`, then open the second.
- **Paste:**

  ```text
  https://<your site>.atlassian.net/rest/api/3/issue/createmeta/<space key>/issuetypes
  https://<your site>.atlassian.net/rest/api/3/issue/createmeta/<space key>/issuetypes/<issue type id>
  ```

- **Success:** the second page lists each field with `fieldId`, `name`, `required` and, for `고객사` and `발생 경로`, `allowedValues`. Note the `fieldId` values (`customfield_<number>`) in your private notes; the workflows resolve option IDs from this metadata at run time instead of hard-coding them.
- **If it fails:** an empty list means the space key or type ID is wrong, or your account cannot create items in the space.
- **Source:** Reconstructed from the [Jira create metadata API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/).

### 3.5 Create the team group

- **Where:** Atlassian Administration (`admin.atlassian.com`) → **Directory** → **Groups** → **Create group**.
- **Do:** name it `opsflow-oci-msp-team` ([naming rule](../../workflows/README.md#naming)) and add the engineers who may be assigned. Make sure the group can be assigned work in the test space.
- **Success:** the group shows the members; in the test space, members appear in the assignee list.
- **If it fails:** a member who is in the group but not assignable lacks the space's assign permission.
- **Source:** Partly recorded (group name in [workflows](../../workflows/README.md)); the permission setting was not recorded.

### 3.6 Create the scoped read-only token

- **Where:** Atlassian account (`id.atlassian.com`) → **Security** → **API tokens** → **Create API token with scopes**.
- **Do:** choose Jira and the granular scopes `read:group:jira`, `read:user:jira`, `read:avatar:jira`. Set an expiry. Copy the token straight into the n8n credential; do not save it anywhere else.
- **Success:** the token is listed with those scopes and an expiry date.
- **If it fails:** the classic scope `read:jira-user` was rejected with 401 "scope does not match"; use the granular scopes above.
- **Source:** Recorded ([Jira credentials](../../workflows/README.md#jira-credentials)).

### 3.7 Find the Cloud ID for scoped calls

- **Where:** browser.
- **Paste:**

  ```text
  https://<your site>.atlassian.net/_edge/tenant_info
  ```

- **Success:** `{"cloudId":"<UUID>"}`. Scoped tokens call `https://api.atlassian.com/ex/jira/<cloud ID>/rest/api/3/...`. Keep the value in n8n only.
- **Source:** Reconstructed.

### 3.8 Check a second engineer's access (not verified)

- **Do:** with a second engineer's own account and the approved private path, open the intake web. Do not share the Owner account.
- **Success:** the second engineer submits a synthetic request without seeing the n8n editor.
- **Source:** Not done. Team access (for example an internal load balancer with SSO) is still to be designed; see the [rollout plan, Phase 5A](../oci-rollout-plan.md#phase-5a-create-test-issues-after-review).

### 3.9 Inspect what a run leaves behind (not verified)

- **Do:** run a successful, a forced-failure and a waiting synthetic execution with a recognizable marker, then look for the marker in n8n **Executions**, container logs, the OpsFlow database and a backup.
- **Success:** you can state where synthetic text is stored and for how long. Use this list when asking the data owner for approval.
- **Source:** Not done.

## Exit check

The original pilot is identified, the request test space and fields are readable in create metadata, private access is confirmed, and no production write or live alert is enabled.

## Not yet recorded

- Space template and type, field types, the correlation field's name, and the assign permission setting. Check in the test space's settings.
- Which n8n credential type holds the scoped token. Check in n8n → **Credentials** → `Jira - 담당자 그룹 조회`'s credential.

---

## 한국어

### 상태와 범위

- **사용 중:** 원본 Compose 프로젝트와 복원 시험 환경이 분리되어 있습니다. 고객사·발생 경로·대조 필드를 갖춘 내부 Jira 요청 테스트 스페이스를 Phase 4·5A에서 씁니다. `opsflow-oci-msp-team` Jira 그룹과 이를 읽는 범위 지정 토큰이 있습니다([Jira 자격 증명](../../workflows/README.md#jira-자격-증명) 참고).
- **미검증:** 두 번째 엔지니어가 Owner 계정 공유 없이 접근하는지, 모델 엔드포인트로 나가는 경로 승인, 실행 기록·로그·DB·백업에 무엇이 남는지.
- **미착수:** SR 테스트 스페이스(Phase 6).
- **승인 대기:** 실제 데이터의 처리 리전, 보존, 접근, 삭제. 그 전까지는 가상 데이터만 씁니다.
- 내부 Slack 알림 목적지는 Phase 5B 작업에서 구성하므로 여기서 다루지 않습니다.

### 시작 전에

- Phase 2를 마쳤습니다.
- Jira Cloud 관리자 권한(그룹은 사이트 관리자, 필드는 스페이스 관리자)이 있습니다.

### 단계

#### 3.1 원본 Compose 프로젝트 확인

- **화면:** VM 셸.
- **붙여 넣을 내용:**

  ```bash
  sudo docker compose ls -a
  ```

- **성공 시:** `opsflow-pilot`은 *running*, 목록에 있다면 `opsflow-restore-drill`은 *exited*입니다. 원본 프로젝트에서만 작업합니다.
- **실패 시 확인:** 복원본이 실행 중이면 [복원 절차](../phase-2-restore-drill.md#3-windows에서-로그인-확인-후-복원본-중지하기)의 명령으로 중지합니다. 원본을 재초기화하지 않습니다.
- **근거:** 재구성.

#### 3.2 요청 테스트 스페이스 만들기

- **화면:** Jira → **Spaces** → **Create space**.
- **할 일:** 테스트 요청용 내부 스페이스를 만듭니다(가상 키 예: [`.env.example`](../../.env.example)의 `OPSLAB`). 운영 스페이스, JSM 프로젝트와 분리합니다.
- **성공 시:** 스페이스가 열리고 직접 작업 항목을 만들 수 있습니다.
- **실패 시 확인:** 스페이스 생성 권한이 필요합니다. Jira 관리자에게 요청합니다.
- **근거:** 재구성. 사용한 템플릿과 스페이스 유형은 기록하지 않았습니다.

#### 3.3 접수 필드 추가

- **화면:** Jira → 테스트 스페이스 → **Space settings** → 작업 유형 → 요청에 쓰는 유형 → 필드.
- **할 일:** 아래 필드를 생성 화면에 둡니다. 이름은 워크플로가 찾는 이름입니다.

  | 필드 | 용도 | 채우는 쪽 |
  | --- | --- | --- |
  | `고객사` | 고객사. 옵션이 곧 고객사 목록 | 검토자가 Jira 선택지에서 |
  | `발생 경로` | 누가 먼저 연락했는지 | 검토자 |
  | `소통 채널`(이전 이름 `요청접수채널`) | 첫 화면에서 고른 경로 | 워크플로 |
  | `시작일` | 고객이 연락했거나 우리가 먼저 연락한 날 | 검토자(날짜만) |
  | `고객담당자` | 고객 측 담당자 | 검토자(텍스트, 필수) |
  | 참여자(부 담당자) | 선택 | 검토자 |
  | 접수 ID 대조 필드 | PostgreSQL과 같은 접수 ID | 워크플로 |

- **성공 시:** 직접 만든 테스트 항목의 생성 화면에 모든 필드가 보입니다.
- **실패 시 확인:** 생성 화면에 없는 필드는 3.4의 생성 메타데이터에도 나오지 않습니다.
- **근거:** 일부 기록됨. 이름은 [요구사항](../requirements.md#한국어)(IN-04, IN-05, IN-07)에서 가져왔고, 필드 유형과 대조 필드의 이름은 기록하지 않았습니다.

#### 3.4 생성 메타데이터 읽기

- **화면:** Jira 사이트에 로그인한 브라우저. 아래 GET 호출은 브라우저 세션으로 인증되므로 토큰을 어디에도 입력하지 않습니다.
- **할 일:** 첫 주소를 열어 요청 유형의 `id`를 찾고, 두 번째 주소를 엽니다.
- **붙여 넣을 내용:**

  ```text
  https://<사이트>.atlassian.net/rest/api/3/issue/createmeta/<스페이스 키>/issuetypes
  https://<사이트>.atlassian.net/rest/api/3/issue/createmeta/<스페이스 키>/issuetypes/<이슈 유형 id>
  ```

- **성공 시:** 두 번째 페이지에 필드마다 `fieldId`, `name`, `required`가 나오고, `고객사`와 `발생 경로`에는 `allowedValues`가 있습니다. `fieldId`(`customfield_<번호>`)는 비공개 메모에 적습니다. 워크플로는 옵션 ID를 하드코딩하지 않고 실행할 때 이 메타데이터에서 찾습니다.
- **실패 시 확인:** 목록이 비면 스페이스 키나 유형 ID가 틀렸거나, 내 계정이 그 스페이스에 항목을 만들 수 없는 것입니다.
- **근거:** [Jira 생성 메타데이터 API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/)를 바탕으로 재구성.

#### 3.5 팀 그룹 만들기

- **화면:** Atlassian Administration(`admin.atlassian.com`) → **Directory** → **Groups** → **Create group**.
- **할 일:** 이름을 `opsflow-oci-msp-team`([이름 규칙](../../workflows/README.md#이름-규칙))으로 하고, 담당자로 배정할 엔지니어를 넣습니다. 이 그룹이 테스트 스페이스에서 배정 가능한지 확인합니다.
- **성공 시:** 그룹에 멤버가 보이고, 테스트 스페이스의 담당자 목록에 멤버가 나옵니다.
- **실패 시 확인:** 그룹에 있는데 배정할 수 없는 멤버는 스페이스의 배정 권한이 없는 것입니다.
- **근거:** 일부 기록됨([워크플로 문서](../../workflows/README.md#한국어)의 그룹 이름). 권한 설정은 기록하지 않았습니다.

#### 3.6 읽기 전용 범위 지정 토큰 만들기

- **화면:** Atlassian 계정(`id.atlassian.com`) → **Security** → **API tokens** → **Create API token with scopes**.
- **할 일:** Jira와 Granular 범위 `read:group:jira`, `read:user:jira`, `read:avatar:jira`를 고르고 만료일을 정합니다. 토큰은 바로 n8n 자격 증명에 붙여 넣고 다른 곳에 저장하지 않습니다.
- **성공 시:** 토큰 목록에 그 범위와 만료일이 보입니다.
- **실패 시 확인:** Classic 범위 `read:jira-user`는 401 "scope does not match"로 거부되었습니다. 위 Granular 범위를 씁니다.
- **근거:** 기록됨([Jira 자격 증명](../../workflows/README.md#jira-자격-증명)).

#### 3.7 범위 지정 호출용 Cloud ID 찾기

- **화면:** 브라우저.
- **붙여 넣을 내용:**

  ```text
  https://<사이트>.atlassian.net/_edge/tenant_info
  ```

- **성공 시:** `{"cloudId":"<UUID>"}`가 나옵니다. 범위 지정 토큰은 `https://api.atlassian.com/ex/jira/<cloud ID>/rest/api/3/...`로 호출합니다. 값은 n8n에만 둡니다.
- **근거:** 재구성.

#### 3.8 두 번째 엔지니어 접근 확인 (미검증)

- **할 일:** 두 번째 엔지니어 본인 계정과 승인된 사설 경로로 접수 웹을 엽니다. Owner 계정은 공유하지 않습니다.
- **성공 시:** 두 번째 엔지니어가 n8n 편집기를 보지 않고 가상 요청을 등록합니다.
- **근거:** 미실시. 팀 접근 방식(예: 내부 로드밸런서 + SSO)은 아직 설계 전입니다. [구축 계획 Phase 5A](../oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)를 참고하세요.

#### 3.9 실행 후 남는 데이터 확인 (미검증)

- **할 일:** 알아볼 수 있는 표식을 넣은 가상 입력으로 성공, 강제 실패, 대기 실행을 한 번씩 만든 뒤, n8n **Executions**, 컨테이너 로그, OpsFlow DB, 백업에서 표식을 찾습니다.
- **성공 시:** 가상 텍스트가 어디에 얼마나 남는지 말할 수 있습니다. 데이터 소유자 승인을 받을 때 이 목록을 씁니다.
- **근거:** 미실시.

### 완료 확인

원본 파일럿이 식별되고, 요청 테스트 스페이스와 필드가 생성 메타데이터에서 읽히며, 사설 접근이 확인되고, 운영 쓰기나 실제 알림은 켜져 있지 않습니다.

### 아직 기록되지 않은 것

- 스페이스 템플릿과 유형, 필드 유형, 대조 필드 이름, 배정 권한 설정. 테스트 스페이스 설정에서 확인합니다.
- 범위 지정 토큰을 담은 n8n 자격 증명 유형. n8n → **Credentials** → `Jira - 담당자 그룹 조회`가 쓰는 자격 증명에서 확인합니다.
