# Phase guides

[English](#phase-guides) · [한국어](#한국어)

Each phase has its own step-by-step guide: which screen to open, which button or field to use, the full text to paste, what success looks like and what to check when it fails. The guides describe *how* to build a phase. The [OCI rollout plan](../oci-rollout-plan.md) lists the phases and what each adds, and the [requirements](../requirements.md) hold goals and scope. Guides and plans describe features and how to build them, not when they were applied or verified.

## Build order for a new setup

The phases are numbered in build order: do them from 1A to 8. Steps marked optional can be skipped.

| Phase | Guide | Result |
| --- | --- | --- |
| **1 Base** | | |
| 1A | [Repository and preflight](phase-1a.md) | Repository, checks and rules in place |
| 1B | [Private OCI Compute and access](phase-1b.md) | A private VM you reach through a bastion, with Docker |
| 1C | [n8n, PostgreSQL and restore drill](phase-1c.md) | n8n and PostgreSQL run; the restore drill passed; every table exists |
| **2 External connections** | | |
| 2A | [GenAI API key and Slack app](phase-2a.md) | The AI key and its policy; the Slack app and its n8n credential |
| 2B | [Jira space, service account and credentials](phase-2b.md) | Jira space, service account and every n8n credential |
| **3 Web entry and sign-in** | | |
| 3 | [Web entry and sign-in](phase-3.md) | One sign-in for the intake web, settings page and guides; `backend` runs |
| **4 Intake** | | |
| 4A | [No-write intake preview (draft API)](phase-4a.md) | AI draft from a pasted inquiry |
| 4B | [Create issues after review (submit API and intake web)](phase-4b.md) | First issue registered from the browser |
| 4C | [Register the first mail from a mail file](phase-4c.md) | A `.eml` or `.msg` file becomes a draft |
| 4D | [Register a request from its JSM key](phase-4d.md) (optional) | A JSM request becomes a draft |
| **5 Alerts** | | |
| 5A | [Request-side follow-up alerts](phase-5a.md) | Weekday 09:00 Slack message per customer |
| 5B | [AI morning briefing](phase-5b.md) | The 09:00 message summarised by AI |
| 5C | [Daytime checks](phase-5c.md) | 14:00 check of new and stalled requests |
| **6 Settings page** | | |
| 6 | [Settings page](phase-6.md) | Customers, owners, holidays and members managed in the browser |
| **7 Similar issues** | | |
| 7 | [Similar issues and past fixes](phase-7.md) | A Jira comment with similar past cases on each new issue |
| **8 Company network** | | |
| 8 | [Open OpsFlow through API Gateway](phase-8.md) | OpsFlow opens on the company network over HTTPS |

- **n8n workflows are pasted.** Enter your company's values once on the page of [Phase 2B, step 2B.8b](phase-2b.md#2b8b-enter-your-values-and-copy-the-workflows), then copy each of the 8 workflows into n8n. The node-by-node steps stay in the guides for changing a node.
- Oracle SR sync is outside OpsFlow and has no phase here.

## Guide format

Every guide uses the same sections, in this order.

1. **Scope:** what the phase builds and what it leaves out, in one short list.
2. **Before you start:** prerequisites and what to have open.
3. **Steps:** numbered `<phase>.<n>`. Each step has these labels:
   - **Where:** the screen, menu path or shell (for example, *VM shell*, *n8n editor → node*, *OCI Console → Compute → Instances*).
   - **Do:** buttons and fields, with the exact value to choose or type.
   - **Paste:** the full text to paste, in a code block. In n8n, say whether a field is fixed text or an *Expression* (`{{ }}`); JSON bodies are checked with plain ASCII quotes.
   - **Success:** the exact output, status code or screen to expect.
   - **If it fails:** where to look first.
   - **Placeholder callout:** directly under the step where a placeholder first appears, a `>` quote block says what each placeholder is and where to find the real value (screen, menu or command). Later steps link back to that step instead of repeating it. There is no separate placeholder table at the end.
4. **Exit check:** how to tell the phase is complete.
5. **Notes** (optional): anything that does not fit a step.
6. **References:** after a `---` rule at the very end, a **References / 참고 문서** list of the official documentation and other links the guide relies on. Both languages share this one list.

Code, SQL and request bodies that are longer than a few lines go into files under [`workflows/`](../../workflows/) or [`deploy/`](../../deploy/), and the step links to the file.

## Rules for every guide

- Synthetic data only. Real values are written as upper-case placeholders such as `<JIRA_PROJECT_KEY>` or `<CLOUD_ID>`, each explained in a callout (see the format above). Never replace a placeholder in this repository with a real ID, address, token, key or customer name.
- The guides are for a new setup or a rebuild. On a system that is in use, do not re-run a step such as the preparation script or the migrations just to follow a guide.
- Write the build steps only. How an earlier environment was replaced or moved does not belong in a guide.
- n8n Publish versions follow [`vX.Y.Z - <change summary>`](../../workflows/README.md#publish-versions). Names follow the [naming rules](../../workflows/README.md#naming).
- Do not record when a step was applied or verified, test results, or progress. Write what the feature does and how to build it; an error met while building goes into that step's **If it fails**.

## Keep guides current in every pull request

A pull request that adds or changes an implementation or a setting (an n8n workflow, a Code node, SQL, Compose, nginx, OCI or Jira configuration) adds or updates the matching guide in this folder **in the same pull request**, in this format and in both languages. Choose the phase that fits; add a new step, or split a phase into a new guide (for example `phase-5a.md`) when the work does not fit an existing one. The [pull request template](../../.github/pull_request_template.md) has a checkbox for this.

---

## 한국어

Phase마다 단계별 구성 가이드를 하나씩 둡니다. 어느 화면을 열고, 어떤 버튼이나 필드를 쓰고, 무엇을 붙여 넣고, 성공하면 무엇이 보이고, 실패하면 어디를 확인하는지 적습니다. 가이드는 *어떻게 만드는지*를 기록합니다. [OCI 구축 계획](../oci-rollout-plan.md#한국어)은 Phase 목록과 각 Phase가 더하는 기능을, [요구사항](../requirements.md#한국어)은 목표와 범위를 담습니다. 가이드와 계획에는 기능과 구축 방법만 적고, 언제 적용하거나 검증했는지는 적지 않습니다.

### 신규 구축 순서

Phase 번호가 곧 구축 순서입니다. 1A부터 8까지 차례로 합니다. 선택이라고 적힌 단계는 건너뛰어도 됩니다.

| Phase | 가이드 | 결과 |
| --- | --- | --- |
| **1 기반** | | |
| 1A | [저장소와 사전 점검](phase-1a.md#한국어) | 저장소, 검사, 규칙 준비 |
| 1B | [OCI 사설 VM과 접속 경로](phase-1b.md#한국어) | Bastion으로 접속하고 Docker가 있는 사설 VM |
| 1C | [n8n·PostgreSQL 구성과 복원 시험](phase-1c.md#한국어) | n8n과 PostgreSQL 실행, 복원 시험 통과, 모든 테이블 생성 |
| **2 외부 연결** | | |
| 2A | [GenAI API 키와 Slack 앱](phase-2a.md#한국어) | AI 키와 정책, Slack 앱과 n8n 자격 증명 |
| 2B | [Jira 스페이스, 서비스 계정, 자격 증명](phase-2b.md#한국어) | Jira 스페이스, 서비스 계정, 모든 n8n 자격 증명 |
| **3 웹 입구와 로그인** | | |
| 3 | [웹 입구와 로그인](phase-3.md#한국어) | 접수 웹, 설정 화면, 가이드를 로그인 하나로 열고 `backend` 실행 |
| **4 요청 접수** | | |
| 4A | [쓰기 없는 접수 미리보기(초안 API)](phase-4a.md#한국어) | 붙여 넣은 문의로 AI 초안 |
| 4B | [검토 후 이슈 등록(등록 API와 접수 웹)](phase-4b.md#한국어) | 브라우저에서 첫 이슈 등록 |
| 4C | [메일 파일에서 첫 메일만 등록](phase-4c.md#한국어) | `.eml`·`.msg` 파일로 초안 |
| 4D | [JSM 요청 번호로 접수](phase-4d.md#한국어)(선택) | JSM 요청으로 초안 |
| **5 알림** | | |
| 5A | [요청 쪽 후속 알림](phase-5a.md#한국어) | 평일 09:00 고객사별 Slack 메시지 |
| 5B | [AI 아침 브리핑](phase-5b.md#한국어) | 09:00 메시지를 AI가 요약 |
| 5C | [업무 중 확인 알림](phase-5c.md#한국어) | 14:00 신규·정체 요청 확인 |
| **6 설정 화면** | | |
| 6 | [설정 화면](phase-6.md#한국어) | 고객사, 담당자, 휴무일, 회원을 브라우저에서 관리 |
| **7 유사 이슈** | | |
| 7 | [유사 이슈와 조치 제안](phase-7.md#한국어) | 새 이슈마다 비슷한 과거 사례를 Jira 댓글로 |
| **8 회사망 공개** | | |
| 8 | [API Gateway로 OpsFlow 열기](phase-8.md#한국어) | 회사 네트워크에서 HTTPS로 OpsFlow 열기 |

- **n8n 워크플로는 붙여 넣습니다.** [Phase 2B의 2B.8b](phase-2b.md#2b8b-값을-넣고-워크플로-복사하기) 화면에 우리 회사 값을 한 번 넣고, 워크플로 8개를 하나씩 복사해 n8n에 붙여 넣습니다. 노드별 단계는 노드를 고칠 때 보도록 가이드에 남겨 두었습니다.
- Oracle SR 동기화는 OpsFlow 범위 밖이라 Phase가 없습니다.

### 가이드 형식

모든 가이드는 아래 순서로 씁니다.

1. **범위:** 이 Phase가 만드는 것과 빼는 것을 짧은 목록으로.
2. **시작 전에:** 선행 조건과 미리 열어 둘 화면.
3. **단계:** `<Phase>.<번호>`로 번호를 붙이고, 단계마다 아래 항목을 씁니다.
   - **화면:** 화면, 메뉴 경로, 셸(예: *VM 셸*, *n8n 편집기 → 노드*, *OCI 콘솔 → Compute → Instances*).
   - **할 일:** 누를 버튼과 필드, 고르거나 입력할 정확한 값.
   - **붙여 넣을 내용:** 붙여 넣을 전체 본문을 코드 블록으로. n8n에서는 고정 값인지 *Expression*(`{{ }}`)인지 밝히고, JSON 본문은 일반 따옴표로 문법을 확인합니다.
   - **성공 시:** 보일 출력, 상태 코드, 화면.
   - **실패 시 확인:** 먼저 볼 곳.
   - **자리표시자 콜아웃:** 자리표시자가 처음 나오는 단계 바로 아래에 `>` 인용 블록으로 무엇인지, 실제 값을 어디서(화면·메뉴·명령) 확인하는지 적습니다. 뒤 단계에서는 반복하지 않고 그 단계로 링크합니다. 맨 아래에 따로 자리표시자 표를 두지 않습니다.
4. **완료 확인:** Phase를 마쳤는지 판단하는 방법.
5. **참고**(선택): 단계에 넣기 어려운 내용.
6. **참고 문서:** 문서 맨 끝에 `---` 구분선을 두고, 그 아래 **References / 참고 문서** 목록에 가이드가 기댄 공식 문서와 참고 링크를 모읍니다. 한·영이 이 목록 하나를 같이 씁니다.

몇 줄을 넘는 코드, SQL, 요청 본문은 [`workflows/`](../../workflows/)나 [`deploy/`](../../deploy/) 아래 파일로 두고 단계에서 그 파일로 링크합니다.

### 모든 가이드에 적용하는 규칙

- 가상 데이터만 씁니다. 실제 값은 `<JIRA_PROJECT_KEY>`, `<CLOUD_ID>`처럼 대문자 자리표시자로 쓰고 콜아웃으로 설명합니다(위 형식 참고). 이 저장소에서 자리표시자를 실제 ID, 주소, 토큰, 키, 고객사 이름으로 바꾸지 않습니다.
- 가이드는 신규 구축이나 재구축용입니다. 쓰고 있는 시스템에서 준비 스크립트나 마이그레이션 같은 단계를 다시 실행하지 않습니다.
- 구축 방법만 적습니다. 이전 환경을 어떻게 바꾸거나 옮겼는지는 적지 않습니다.
- n8n Publish 버전은 [`vX.Y.Z - <변경 요약>`](../../workflows/README.md#publish-버전) 형식을, 이름은 [이름 규칙](../../workflows/README.md#이름-규칙)을 따릅니다.
- 언제 적용하거나 검증했는지, 시험 결과, 진행 상황은 적지 않습니다. 기능과 구축 방법을 적고, 구축 중 겪은 오류는 그 단계의 **실패 시 확인**에 넣습니다.

### 모든 PR에서 가이드 함께 갱신

구현이나 설정(n8n 워크플로, Code 노드, SQL, Compose, nginx, OCI·Jira 설정)을 추가하거나 바꾸는 PR은 이 폴더의 해당 가이드를 **같은 PR에서** 이 형식과 한·영으로 추가·갱신합니다. 어느 Phase에 넣을지는 작업에 맞게 정하고, 기존 가이드에 맞지 않으면 단계를 추가하거나 새 가이드(예: `phase-5a.md`)로 나눕니다. [PR 템플릿](../../.github/pull_request_template.md)에 이 확인 항목이 있습니다.

---

**References / 참고 문서**

- [GitHub Docs: Creating a pull request template](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/creating-a-pull-request-template-for-your-repository)
- [GitHub Docs: Basic writing and formatting syntax (quotes, links)](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax)
