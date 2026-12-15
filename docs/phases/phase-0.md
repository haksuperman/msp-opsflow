# Phase 0 guide: repository and preflight

[English](#phase-0-guide-repository-and-preflight) · [한국어](#한국어) · [All phases](README.md)

## Status and scope

- **Done:** repository scaffold, single-customer pilot scope, public repository rules and the preflight checklist.
- **Not in scope:** creating cloud resources, testing a connector, or approval to process real customer data.
- The gate for each check is in the [Phase 0 preflight checklist](../phase-0-preflight.md). This guide is the order to run them in.

## Before you start

- A clone of this repository on your workstation.
- OCI Console access to the managing tenancy, Jira Cloud admin access, and owner access to the GitHub repository.
- An approved private place to write down the real values (regions, shapes, model, spaces). Do not write them in this repository.

## Steps

### 0.1 Check the repository structure

- **Where:** workstation terminal, repository root.
- **Do:** run the check script.
- **Paste:**

  ```bash
  bash scripts/check-phase0.sh
  ```

- **Success:** the last line is `Phase 0 structure, gitignore, synthetic JSON and staged diff checks passed.`
- **If it fails:**
  - `Missing or empty: <path>`: the listed file is missing or empty.
  - `Missing ignore rule: <path>`: `.gitignore` no longer ignores that kind of private file.
  - `.env.example must be trackable`: `.gitignore` is ignoring the example file.
  - A `json.tool` error: `fixtures/intake-manual.synthetic.json` is not valid JSON.
  - Lines from `git diff --cached --check`: staged whitespace errors.
- **Source:** Recorded (script in this repository).

### 0.2 Confirm GitHub secret protection

- **Where:** GitHub → repository → **Settings** → **Security** section of the sidebar (code security settings).
- **Do:** check that secret scanning and push protection are enabled.
- **Success:** both show as enabled.
- **If it fails:** only the repository owner can change this setting. Do not push until it is enabled.
- **Source:** Reconstructed. GitHub renames this menu from time to time; follow the push protection documentation under References.

### 0.3 Confirm region subscriptions

- **Where:** OCI Console → region menu at the top → **Manage regions**.
- **Do:** find the Compute region and the GenAI inference region you plan to use.
- **Success:** both are listed as subscribed.
- **If it fails:** an unsubscribed region needs a tenancy administrator's approval. Do not subscribe on your own.
- **Source:** Recorded ([preflight verification sequence](../phase-0-preflight.md#verification-sequence)).

### 0.4 Check Compute limits

- **Where:** OCI Console, Compute region → **Governance & Administration** → **Limits, Quotas and Usage**.
- **Do:** filter by the Compute service and the shape you plan to use; read the limit, usage and availability.
- **Success:** at least 2 OCPUs and 16 GiB are available for the shape. This is a starting point for evaluation, not a committed size.
- **If it fails:** request a limit increase through the approved process. A shape that is listed does not prove capacity at launch time.
- **Source:** Recorded (preflight checklist).

### 0.5 Check the GenAI model

- **Where:** OCI Console, inference region → **Analytics & AI** → **Generative AI**.
- **Do:** confirm that the chosen on-demand chat model is listed and supports the API you plan to call. Do not type real case text into the playground.
- **Success:** the model appears with chat support in that region.
- **If it fails:** compare with the [model and endpoint regions](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm) list, and read [data handling](https://docs.oracle.com/en-us/iaas/Content/generative-ai/data-handling.htm) before any approval.
- **Source:** Recorded (preflight checklist).

### 0.6 Name the Jira test target

- **Where:** Jira Cloud.
- **Do:** decide which internal Jira space receives test writes and where test notifications go. Creating the space is [Phase 3](phase-3.md).
- **Success:** a test space and a test notification destination are named in your private notes. JSM is not a write target.
- **Source:** Recorded (preflight checklist).

### 0.7 Review before committing

- **Where:** workstation terminal.
- **Do:** read the staged diff before each commit.
- **Paste:**

  ```bash
  git diff --cached
  ```

- **Success:** no console output, identifiers, screenshots, internal addresses or credentials appear.
- **If it fails:** unstage the file (`git restore --staged <file>`) and remove the private content.
- **Source:** Recorded (preflight checklist and [public repository rules](../../SECURITY.md)).

## Exit check

Every row of the [preflight checklist](../phase-0-preflight.md) has an answer in your private notes, and step 0.1 passes.

## Notes

- The intake draft uses the on-demand chat model `openai.gpt-oss-120b` (recorded in the [draft API request body](../../workflows/opsflow-intake-draft-api/genai-body.expression.txt)). Confirm in step 0.5 that it is offered in your inference region.
- The VM shape is chosen here and used in [Phase 1, step 1.5](phase-1.md#15-create-the-vm).

---

## 한국어

### 상태와 범위

- **완료:** 저장소 초기 구조, 한 고객사 파일럿 범위, 공개 저장소 기준, 사전 점검 목록.
- **범위 밖:** 클라우드 리소스 생성, 연동 시험, 실제 고객 데이터 처리 승인.
- 항목별 통과 기준은 [Phase 0 사전 점검](../phase-0-preflight.md#한국어)에 있습니다. 이 가이드는 점검 순서를 정리합니다.

### 시작 전에

- 작업 PC에 이 저장소를 클론해 둡니다.
- 관리 테넌시의 OCI 콘솔 권한, Jira Cloud 관리자 권한, GitHub 저장소 소유자 권한이 필요합니다.
- 실제 값(리전, Shape, 모델, 스페이스)은 승인된 비공개 공간에 적습니다. 이 저장소에는 적지 않습니다.

### 단계

#### 0.1 저장소 구조 점검

- **화면:** 작업 PC 터미널, 저장소 최상위 폴더.
- **할 일:** 점검 스크립트를 실행합니다.
- **붙여 넣을 내용:**

  ```bash
  bash scripts/check-phase0.sh
  ```

- **성공 시:** 마지막 줄에 `Phase 0 structure, gitignore, synthetic JSON and staged diff checks passed.`가 나옵니다.
- **실패 시 확인:**
  - `Missing or empty: <경로>`: 해당 파일이 없거나 비어 있습니다.
  - `Missing ignore rule: <경로>`: `.gitignore`가 그 종류의 비공개 파일을 더 이상 무시하지 않습니다.
  - `.env.example must be trackable`: `.gitignore`가 예시 파일을 무시하고 있습니다.
  - `json.tool` 오류: `fixtures/intake-manual.synthetic.json`의 JSON 문법이 틀렸습니다.
  - `git diff --cached --check`가 출력한 줄: 스테이징된 변경에 공백 오류가 있습니다.
- **근거:** 기록됨(이 저장소의 스크립트).

#### 0.2 GitHub 비밀 보호 확인

- **화면:** GitHub → 저장소 → **Settings** → 왼쪽 메뉴의 **Security** 구역(코드 보안 설정).
- **할 일:** 비밀 검사(secret scanning)와 푸시 보호(push protection)가 켜져 있는지 봅니다.
- **성공 시:** 둘 다 사용(Enabled)으로 표시됩니다.
- **실패 시 확인:** 저장소 소유자만 바꿀 수 있습니다. 켜기 전에는 푸시하지 않습니다.
- **근거:** 재구성. GitHub가 메뉴 이름을 가끔 바꾸므로 아래 참고 문서의 푸시 보호 문서를 따릅니다.

#### 0.3 리전 구독 확인

- **화면:** OCI 콘솔 → 상단 리전 메뉴 → **Manage regions**.
- **할 일:** 쓸 Compute 리전과 GenAI 추론 리전을 찾습니다.
- **성공 시:** 두 리전 모두 구독됨(Subscribed)으로 보입니다.
- **실패 시 확인:** 구독되지 않은 리전은 테넌시 관리자 승인이 필요합니다. 임의로 구독하지 않습니다.
- **근거:** 기록됨([사전 점검 확인 순서](../phase-0-preflight.md#확인-순서)).

#### 0.4 Compute 한도 확인

- **화면:** OCI 콘솔, Compute 리전 → **Governance & Administration** → **Limits, Quotas and Usage**.
- **할 일:** Compute 서비스와 쓸 Shape로 거른 뒤 한도, 사용량, 가용량을 봅니다.
- **성공 시:** 해당 Shape에 2 OCPU·16 GiB 이상이 남아 있습니다. 검토 시작점이며 확정 크기가 아닙니다.
- **실패 시 확인:** 승인된 절차로 한도 증설을 요청합니다. Shape가 목록에 보인다고 실제 생성 시점의 용량이 보장되지는 않습니다.
- **근거:** 기록됨(사전 점검 목록).

#### 0.5 GenAI 모델 확인

- **화면:** OCI 콘솔, 추론 리전 → **Analytics & AI** → **Generative AI**.
- **할 일:** 고른 온디맨드 채팅 모델이 목록에 있고, 호출할 API를 지원하는지 봅니다. 플레이그라운드에 실제 요청 내용을 넣지 않습니다.
- **성공 시:** 그 리전에서 모델이 채팅 지원으로 표시됩니다.
- **실패 시 확인:** [모델·엔드포인트 리전](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm) 목록과 비교하고, 승인 전에 [데이터 처리](https://docs.oracle.com/en-us/iaas/Content/generative-ai/data-handling.htm)를 읽습니다.
- **근거:** 기록됨(사전 점검 목록).

#### 0.6 Jira 테스트 대상 정하기

- **화면:** Jira Cloud.
- **할 일:** 테스트 쓰기를 받을 내부 Jira 스페이스와 테스트 알림 목적지를 정합니다. 스페이스 생성은 [Phase 3](phase-3.md#한국어)에서 합니다.
- **성공 시:** 비공개 메모에 테스트 스페이스와 알림 목적지가 적혀 있습니다. JSM은 쓰기 대상이 아닙니다.
- **근거:** 기록됨(사전 점검 목록).

#### 0.7 커밋 전 검토

- **화면:** 작업 PC 터미널.
- **할 일:** 커밋할 때마다 스테이징된 변경을 읽습니다.
- **붙여 넣을 내용:**

  ```bash
  git diff --cached
  ```

- **성공 시:** 콘솔 출력, 식별자, 스크린샷, 내부 주소, 인증 정보가 없습니다.
- **실패 시 확인:** `git restore --staged <파일>`로 스테이징을 풀고 비공개 내용을 지웁니다.
- **근거:** 기록됨(사전 점검 목록과 [공개 저장소 보안 기준](../../SECURITY.md)).

### 완료 확인

[사전 점검 표](../phase-0-preflight.md#한국어)의 모든 행에 비공개 메모로 답이 있고, 0.1이 통과합니다.

### 참고

- 접수 초안은 온디맨드 채팅 모델 `openai.gpt-oss-120b`를 씁니다([초안 API 요청 본문](../../workflows/opsflow-intake-draft-api/genai-body.expression.txt)에 기록됨). 0.5에서 추론 리전에 이 모델이 있는지 확인합니다.
- VM Shape는 여기서 정하고 [Phase 1의 1.5](phase-1.md#15-vm-만들기)에서 씁니다.

---

**References / 참고 문서**

- [GitHub: Enable push protection](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/prevent-future-leaks/enable-push-protection)
- [OCI: Viewing service limits](https://docs.oracle.com/en-us/iaas/Content/General/service-limits/view-tenancy.htm)
- [OCI Generative AI: Model and endpoint regions](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm)
- [OCI Generative AI: Data handling](https://docs.oracle.com/en-us/iaas/Content/generative-ai/data-handling.htm)
