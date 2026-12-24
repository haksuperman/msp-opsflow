# Phase guides

[English](#phase-guides) · [한국어](#한국어)

Each phase has its own step-by-step guide: which screen to open, which button or field to use, the full text to paste, what success looks like and what to check when it fails. The guides describe *how* to build a phase. The [OCI rollout plan](../oci-rollout-plan.md) stays the record of phase order, exit criteria and verification results, and the [requirements](../requirements.md) stay the record of goals and scope. When a guide and the rollout plan disagree, the rollout plan's verification record wins until the guide is corrected.

## Build order for a new setup

Follow the guides in this order, not strictly by number: the web entry of 5F is needed before the first browser test of 5A.

| Order | Do | Result |
| --- | --- | --- |
| 1 | [Phase 0](phase-0.md), [Phase 1](phase-1.md) | A private VM you reach through a bastion, with Docker |
| 2 | [Phase 2](phase-2.md), all steps | n8n and PostgreSQL run; the restore drill passed; every table exists |
| 3 | [Phase 5I, step 5I.0](phase-5i.md#5i0-create-the-genai-api-key-and-policy), then [Phase 3](phase-3.md) | GenAI key, Jira space, service account and n8n credentials |
| 4 | [Phase 4](phase-4.md) | Draft API |
| 5 | [Phase 5A](phase-5a.md), steps 5A.1 to 5A.8 | Submit API |
| 6 | [Phase 5F](phase-5f.md), steps 5F.2.1 to 5F.3.5 | Sign-in, intake web, settings page |
| 7 | [Phase 5A, step 5A.10](phase-5a.md#5a10-submit-from-the-browser) | First issue registered from the browser |
| 8 | [Phase 5B](phase-5b.md), [5C](phase-5c.md), [5D](phase-5d.md), [5E](phase-5e.md) | Slack app and briefing, mail files, AI briefing, 14:00 check |
| 9 | [Phase 5F](phase-5f.md), steps 5F.4.1 to 5F.5.2 | Customers, holidays and members on the settings page |
| 10 | [Phase 5H](phase-5h.md) (optional), [Phase 5I](phase-5i.md) from 5I.0b | JSM requests, similar issues |
| 11 | [Phase 7](phase-7.md) | OpsFlow opens on the company network |

- **n8n workflows are pasted.** Enter your company's values once on the page of [Phase 3, step 3.8b](phase-3.md#38b-enter-your-values-and-copy-the-workflows), then copy each of the 8 workflows into n8n. The node-by-node steps stay in the guides for changing a node.
- **What has been run from scratch (2026-12-22):** the shell steps of Phases 2, 5F, 5H and 7.2 and the database checks, in empty containers built from this repository. The 8 workflows were pasted into an empty n8n 3.4.4, published and run against mock Jira, GenAI and Slack servers. The OCI, Jira and Slack screens have not been repeated from scratch as one run.

## Phases

Status as of 2026-12-22.

| Phase | Guide | Status | Verification record |
| --- | --- | --- | --- |
| 0 | [Repository and preflight](phase-0.md) | Done: design and preflight documents only | [Rollout plan, Phase 0](../oci-rollout-plan.md#phase-0-repository-and-preflight) |
| 1 | [Private OCI Compute and access](phase-1.md) | Done: VM and bastion access | [Rollout plan, Phase 1](../oci-rollout-plan.md#phase-1-private-oci-compute-and-access) |
| 2 | [n8n, PostgreSQL and restore drill](phase-2.md) | Done: restore verified on the same VM | [Rollout plan, Phase 2](../oci-rollout-plan.md#phase-2-n8n-postgresql-and-restore-drill), [restore drill](../phase-2-restore-drill.md) |
| 3 | [Jira space, service account and credentials](phase-3.md) | Partly verified; Jira service account `opsflow-bot` in use (2026-12-19); a second engineer's access not verified | [Rollout plan, Phase 3](../oci-rollout-plan.md#phase-3-prepare-the-private-pilot) |
| 4 | [No-write intake preview (draft API)](phase-4.md) | In operation; the wider input suite and model errors not verified | [Rollout plan, Phase 4](../oci-rollout-plan.md#phase-4-build-a-no-write-intake-preview) |
| 5A | [Register an issue after review (submit API and intake web)](phase-5a.md) | In operation; title prefix `[<customer>]` in use (2026-12-21); source text below a divider applied (2026-12-24), result in Jira not yet checked; participant (부) not yet confirmed; linking an issue by hand after an uncertain create on hold | [Rollout plan, Phase 5A](../oci-rollout-plan.md#phase-5a-create-test-issues-after-review) |
| 5B | [Request-side follow-up alerts](phase-5b.md) | In operation on a weekday 09:00 schedule; weekends and registered holidays skipped; more than 100 results not verified | [Rollout plan, Phase 5B](../oci-rollout-plan.md#phase-5b-test-independent-follow-up-clocks) |
| 5C | [Register the first mail from a mail file](phase-5c.md) | In operation: mail files, duplicate and reply check, attachments (5C.8 to 5C.14); registering a second issue from one mail is applied, its result not yet recorded; leaving out pictures of earlier mails applied (2026-12-24), not yet checked with a real mail; the Jira mail field, linking replies and GenAI help (5C.4 to 5C.7 and later) not done | [Rollout plan, Phase 5C](../oci-rollout-plan.md#phase-5c-register-the-first-mail-from-a-mail-file) |
| 5D | [AI morning briefing](phase-5d.md) | In operation: every open issue judged each morning (5D.13), people names as role labels (5D.12), whose-turn rules (5D.14, published 2026-12-22); the first 09:00 briefing with the new rules is still to be checked | [Rollout plan, Phase 5D](../oci-rollout-plan.md#phase-5d-ai-morning-briefing) |
| 5E | [Daytime checks](phase-5e.md) | In operation; the scheduled 14:00 run with the date-based reminders (5E.11) is still to be checked | [Rollout plan, Phase 5E](../oci-rollout-plan.md#phase-5e-daytime-checks) |
| 5F | [Web entry, sign-in and settings page](phase-5f.md) | In operation: sign-in, settings page (customers, owners, holidays, members) and guides; 5F.8 optional and off; 5F.7 not built. Day-to-day tasks: [admin manual](../operations-runbook.md), [user manual](../user-manual.md) | [Rollout plan, Phase 5F](../oci-rollout-plan.md#phase-5f-admin-page) |
| 5G | Step 5G.1 in the [Phase 5F guide](phase-5f.md) (stages 5F.2 and 5F.3); own guide when 5G.2 is built | In operation in part: one sign-in and one member list (5G.1) and the member screen (5G.4), with one shared team account; 5G.2, 5G.3 and 5G.5 (single sign-on) not built | [Rollout plan, Phase 5G](../oci-rollout-plan.md#phase-5g-sign-in-and-members) |
| 5H | [Register a request from its JSM key](phase-5h.md) | In operation: the request list loads and a request was registered; duplicate refusal (5H.4) and attachments (5H.6) not yet confirmed | [Rollout plan, Phase 5H](../oci-rollout-plan.md#phase-5h-jsm-intake) |
| 5I | [Suggest similar issues and past fixes](phase-5i.md) | Partly verified: both workflows published, bot comments left out of the briefing and the check; turning on the Jira comments not yet confirmed; match quality (5I.8) not measured | [Rollout plan, Phase 5I](../oci-rollout-plan.md#phase-5i-similar-issues-and-past-fixes) |
| 6 | Out of OpsFlow scope (2026-12-20): SRFlow, a separate application, syncs Oracle SRs | — | [Rollout plan, Phase 6](../oci-rollout-plan.md#phase-6-sync-one-approved-oracle-tenancy) |
| 7 | [Open OpsFlow through API Gateway](phase-7.md) | In operation; some checks not reported back | [Rollout plan, Phase 7](../oci-rollout-plan.md#phase-7-approve-a-limited-live-pilot) |
| 8 | Not written | In part: several customers connected and JSM intake built; the rest not started | [Rollout plan, Phase 8](../oci-rollout-plan.md#phase-8-expand-after-the-pilot) |

**Status words:** *In operation* means the team uses it. *Done* means the phase's own scope is complete. *Partly verified* means some checks passed with synthetic data and others remain. *Not verified* means designed or built but not checked. *On hold* means deliberately paused. *Current priority* is the phase being worked on now. None of these means approval to use real customer data.

## Guide format

Every guide uses the same sections, in this order.

1. **Status and scope:** what is done, partly verified, not verified or on hold, in one short list.
2. **Before you start:** prerequisites and what to have open.
3. **Steps:** numbered `<phase>.<n>`. Each step has these labels:
   - **Where:** the screen, menu path or shell (for example, *VM shell*, *n8n editor → node*, *OCI Console → Compute → Instances*).
   - **Do:** buttons and fields, with the exact value to choose or type.
   - **Paste:** the full text to paste, in a code block. In n8n, say whether a field is fixed text or an *Expression* (`{{ }}`); JSON bodies are checked with plain ASCII quotes.
   - **Success:** the exact output, status code or screen to expect.
   - **If it fails:** where to look first.
   - **Source:** *Recorded* (from a verified run or a file in this repository) or *Reconstructed* (written afterwards from the design or the vendor documentation; confirm on the real screen before relying on it).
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
- Record verification results in the rollout plan, not in the guide. A guide may link to them.

## Keep guides current in every pull request

A pull request that adds or changes an implementation or a setting (an n8n workflow, a Code node, SQL, Compose, nginx, OCI or Jira configuration) adds or updates the matching guide in this folder **in the same pull request**, in this format and in both languages. Choose the phase that fits; add a new step, or split a phase into a new guide (for example `phase-5b.md`) when the work does not fit an existing one. The [pull request template](../../.github/pull_request_template.md) has a checkbox for this.

---

## 한국어

Phase마다 단계별 구성 가이드를 하나씩 둡니다. 어느 화면을 열고, 어떤 버튼이나 필드를 쓰고, 무엇을 붙여 넣고, 성공하면 무엇이 보이고, 실패하면 어디를 확인하는지 적습니다. 가이드는 *어떻게 만드는지*를 기록합니다. Phase 순서, 완료 기준, 검증 결과는 계속 [OCI 구축 계획](../oci-rollout-plan.md#한국어)에, 목표와 범위는 [요구사항](../requirements.md#한국어)에 기록합니다. 가이드와 구축 계획이 다르면 가이드를 고치기 전까지 구축 계획의 검증 기록을 기준으로 합니다.

### 신규 구축 순서

번호순이 아니라 아래 순서로 따라 합니다. 5A의 첫 브라우저 시험 전에 5F의 웹 입구가 필요하기 때문입니다.

| 순서 | 할 일 | 결과 |
| --- | --- | --- |
| 1 | [Phase 0](phase-0.md#한국어), [Phase 1](phase-1.md#한국어) | Bastion으로 접속하고 Docker가 있는 사설 VM |
| 2 | [Phase 2](phase-2.md#한국어) 전체 | n8n과 PostgreSQL 실행, 복원 시험 통과, 모든 테이블 생성 |
| 3 | [Phase 5I의 5I.0](phase-5i.md#5i0-genai-api-키와-정책-만들기), 이어서 [Phase 3](phase-3.md#한국어) | GenAI 키, Jira 스페이스, 서비스 계정, n8n 자격 증명 |
| 4 | [Phase 4](phase-4.md#한국어) | 초안 API |
| 5 | [Phase 5A](phase-5a.md#한국어)의 5A.1~5A.8 | 등록 API |
| 6 | [Phase 5F](phase-5f.md#한국어)의 5F.2.1~5F.3.5 | 로그인, 접수 웹, 설정 화면 |
| 7 | [Phase 5A의 5A.10](phase-5a.md#한국어) | 브라우저에서 첫 이슈 등록 |
| 8 | [Phase 5B](phase-5b.md#한국어), [5C](phase-5c.md#한국어), [5D](phase-5d.md#한국어), [5E](phase-5e.md#한국어) | Slack 앱과 브리핑, 메일 파일, AI 브리핑, 14:00 확인 |
| 9 | [Phase 5F](phase-5f.md#한국어)의 5F.4.1~5F.5.2 | 설정 화면에서 고객사, 휴무일, 회원 관리 |
| 10 | [Phase 5H](phase-5h.md#한국어)(선택), [Phase 5I](phase-5i.md#한국어)의 5I.0b부터 | JSM 요청, 유사 이슈 |
| 11 | [Phase 7](phase-7.md#한국어) | 회사 네트워크에서 OpsFlow 열기 |

- **n8n 워크플로는 붙여 넣습니다.** [Phase 3의 3.8b](phase-3.md#38b-값을-넣고-워크플로-복사하기) 화면에 우리 회사 값을 한 번 넣고, 워크플로 8개를 하나씩 복사해 n8n에 붙여 넣습니다. 노드별 단계는 노드를 고칠 때 보도록 가이드에 남겨 두었습니다.
- **처음부터 실행해 본 범위(2026-12-22):** Phase 2, 5F, 5H, 7.2의 셸 단계와 DB 확인을 이 저장소로 띄운 빈 컨테이너에서 실행했습니다. 워크플로 8개는 빈 n8n 3.4.4에 붙여 넣어 Publish하고 가짜 Jira·GenAI·Slack 서버로 실행했습니다. OCI, Jira, Slack 화면 단계는 한 번에 이어서 처음부터 다시 해 보지 않았습니다.

### Phase 목록

2026-12-22 기준입니다.

| Phase | 가이드 | 상태 | 검증 기록 |
| --- | --- | --- | --- |
| 0 | [저장소와 사전 점검](phase-0.md#한국어) | 완료: 설계·사전 점검 문서만 | [구축 계획 Phase 0](../oci-rollout-plan.md#phase-0-저장소와-사전-점검) |
| 1 | [OCI 사설 VM과 접속 경로](phase-1.md#한국어) | 완료: VM과 Bastion 접속 | [구축 계획 Phase 1](../oci-rollout-plan.md#phase-1-oci-사설-vm과-접속-경로) |
| 2 | [n8n·PostgreSQL 구성과 복원 시험](phase-2.md#한국어) | 완료: 같은 VM에서 복원 검증 | [구축 계획 Phase 2](../oci-rollout-plan.md#phase-2-n8npostgresql-구성과-복원-시험), [복원 절차](../phase-2-restore-drill.md#한국어) |
| 3 | [Jira 스페이스, 서비스 계정, 자격 증명](phase-3.md#한국어) | 일부 검증. Jira 서비스 계정 `opsflow-bot` 사용 중(2026-12-19). 두 번째 엔지니어 접근 미검증 | [구축 계획 Phase 3](../oci-rollout-plan.md#phase-3-oci-관리-테넌시-사전-준비) |
| 4 | [쓰기 없는 접수 미리보기(초안 API)](phase-4.md#한국어) | 운영 중. 다양한 입력 묶음과 모델 오류는 미검증 | [구축 계획 Phase 4](../oci-rollout-plan.md#phase-4-붙여넣기--분석--수정-가능한-미리보기) |
| 5A | [검토 후 이슈 등록(등록 API와 접수 웹)](phase-5a.md#한국어) | 운영 중. 제목 머리말 `[<고객사>]` 사용 중(2026-12-21). 원문을 구분선 아래에 표시하는 변경은 적용함(2026-12-24), Jira 결과는 확인 전. 참여자(부)는 확인 전. 생성 결과 미확정 때 직접 연결하는 복구는 보류 | [구축 계획 Phase 5A](../oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록) |
| 5B | [요청 쪽 후속 알림](phase-5b.md#한국어) | 평일 09:00 예약 운영 중. 주말과 등록한 휴일 제외. 100건 초과 미검증 | [구축 계획 Phase 5B](../oci-rollout-plan.md#phase-5b-두-후속-관리-기준을-가상-데이터로-검증) |
| 5C | [메일 파일에서 첫 메일만 등록](phase-5c.md#한국어) | 운영 중: 메일 파일, 중복·회신 확인, 첨부(5C.8~5C.14). 한 메일에서 별개 이슈 등록은 반영했고 결과 기록 전. 이전 메일의 사진 빼기는 적용함(2026-12-24), 실제 메일 확인 전. Jira 메일 필드(5C.4~5C.7), 회신 연결, GenAI 보조는 미착수 | [구축 계획 Phase 5C](../oci-rollout-plan.md#phase-5c-메일-파일에서-첫-메일만-등록) |
| 5D | [AI 아침 브리핑](phase-5d.md#한국어) | 운영 중: 매일 아침 열린 이슈 모두 판단(5D.13), 사람 이름 역할 표시(5D.12), 차례 판단 규칙(5D.14, 2026-12-22 Publish). 새 규칙으로 나가는 첫 09:00 브리핑은 확인 전 | [구축 계획 Phase 5D](../oci-rollout-plan.md#phase-5d-ai-아침-브리핑) |
| 5E | [업무 중 확인 알림](phase-5e.md#한국어) | 운영 중. 예정일 기준 알림(5E.11)으로 도는 14:00 예약 실행은 확인 전 | [구축 계획 Phase 5E](../oci-rollout-plan.md#phase-5e-업무-중-확인-알림) |
| 5F | [웹 입구, 로그인, 설정 화면](phase-5f.md#한국어) | 운영 중: 로그인, 설정 화면(고객사, 담당자, 휴무일, 회원), 가이드. 5F.8은 선택·꺼 둠. 5F.7 미구축. 평소 작업: [관리자 매뉴얼](../operations-runbook.md#한국어), [사용자 매뉴얼](../user-manual.md#한국어) | [구축 계획 Phase 5F](../oci-rollout-plan.md#phase-5f-관리자-페이지) |
| 5G | 5G.1은 [Phase 5F 가이드](phase-5f.md#한국어)(5F.2~5F.3 단계)에 반영. 5G.2를 만들 때 별도 가이드 | 일부 운영 중: 로그인 하나와 회원 목록(5G.1), 회원 화면(5G.4), 팀 공용 계정 하나. 5G.2, 5G.3, 5G.5(SSO)는 미구축 | [구축 계획 Phase 5G](../oci-rollout-plan.md#phase-5g-로그인과-회원) |
| 5H | [JSM 요청 번호로 접수](phase-5h.md#한국어) | 운영 중: 요청 목록과 등록 확인. 중복 거절(5H.4)과 첨부(5H.6)는 확인 전 | [구축 계획 Phase 5H](../oci-rollout-plan.md#phase-5h-jsm-접수) |
| 5I | [유사 이슈와 조치 제안](phase-5i.md#한국어) | 일부 검증: 두 워크플로 Publish, 브리핑과 업무 중 확인에서 봇 댓글 제외. Jira 댓글 켜기는 확인 전. 찾은 사례의 품질(5I.8)은 재지 않음 | [구축 계획 Phase 5I](../oci-rollout-plan.md#phase-5i-유사-이슈와-조치-제안) |
| 6 | OpsFlow 범위 밖(2026-12-20): Oracle SR 동기화는 별도 앱 SRFlow | — | [구축 계획 Phase 6](../oci-rollout-plan.md#phase-6-승인된-테넌시-하나의-oracle-sr-동기화) |
| 7 | [API Gateway로 OpsFlow 열기](phase-7.md#한국어) | 운영 중. 일부 확인 결과는 받지 못함 | [구축 계획 Phase 7–8](../oci-rollout-plan.md#phase-78-한-고객사-검증-후-확장) |
| 8 | 미작성 | 일부 진행: 여러 고객사 연결, JSM 접수 구축. 나머지는 미착수 | [구축 계획 Phase 7–8](../oci-rollout-plan.md#phase-78-한-고객사-검증-후-확장) |

**상태 용어:** *운영 중*은 팀이 쓰고 있다는 뜻입니다. *완료*는 그 Phase의 범위를 마쳤다는 뜻입니다. *일부 검증*은 가상 데이터로 일부 확인했고 남은 확인이 있다는 뜻입니다. *미검증*은 설계·구축했지만 확인하지 않은 것입니다. *보류*는 의도적으로 멈춘 것이고, *현재 우선순위*는 지금 진행하는 Phase입니다. 어느 것도 실제 고객 데이터 사용 승인을 뜻하지 않습니다.

### 가이드 형식

모든 가이드는 아래 순서로 씁니다.

1. **상태와 범위:** 완료·일부 검증·미검증·보류를 짧은 목록으로.
2. **시작 전에:** 선행 조건과 미리 열어 둘 화면.
3. **단계:** `<Phase>.<번호>`로 번호를 붙이고, 단계마다 아래 항목을 씁니다.
   - **화면:** 화면, 메뉴 경로, 셸(예: *VM 셸*, *n8n 편집기 → 노드*, *OCI 콘솔 → Compute → Instances*).
   - **할 일:** 누를 버튼과 필드, 고르거나 입력할 정확한 값.
   - **붙여 넣을 내용:** 붙여 넣을 전체 본문을 코드 블록으로. n8n에서는 고정 값인지 *Expression*(`{{ }}`)인지 밝히고, JSON 본문은 일반 따옴표로 문법을 확인합니다.
   - **성공 시:** 보일 출력, 상태 코드, 화면.
   - **실패 시 확인:** 먼저 볼 곳.
   - **근거:** *기록됨*(검증한 실행이나 이 저장소의 파일) 또는 *재구성*(설계나 공식 문서를 바탕으로 나중에 쓴 것. 실제 화면에서 확인한 뒤 사용).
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
- 검증 결과는 가이드가 아니라 구축 계획에 기록하고, 가이드에서는 링크만 겁니다.

### 모든 PR에서 가이드 함께 갱신

구현이나 설정(n8n 워크플로, Code 노드, SQL, Compose, nginx, OCI·Jira 설정)을 추가하거나 바꾸는 PR은 이 폴더의 해당 가이드를 **같은 PR에서** 이 형식과 한·영으로 추가·갱신합니다. 어느 Phase에 넣을지는 작업에 맞게 정하고, 기존 가이드에 맞지 않으면 단계를 추가하거나 새 가이드(예: `phase-5b.md`)로 나눕니다. [PR 템플릿](../../.github/pull_request_template.md)에 이 확인 항목이 있습니다.

---

**References / 참고 문서**

- [GitHub Docs: Creating a pull request template](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/creating-a-pull-request-template-for-your-repository)
- [GitHub Docs: Basic writing and formatting syntax (quotes, links)](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax)
