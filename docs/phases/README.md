# Phase guides

[English](#phase-guides) · [한국어](#한국어)

Each phase has its own step-by-step guide: which screen to open, which button or field to use, the full text to paste, what success looks like and what to check when it fails. The guides describe *how* to build a phase. The [OCI rollout plan](../oci-rollout-plan.md) stays the record of phase order, exit criteria and verification results, and the [requirements](../requirements.md) stay the record of goals and scope. When a guide and the rollout plan disagree, the rollout plan's verification record wins until the guide is corrected.

## Phases

| Phase | Guide | Status | Verification record |
| --- | --- | --- | --- |
| 0 | [Repository and preflight](phase-0.md) | Done: design and preflight documents only | [Rollout plan, Phase 0](../oci-rollout-plan.md#phase-0-repository-and-preflight) |
| 1 | [Private OCI Compute and access](phase-1.md) | Done: pilot operator access only | [Rollout plan, Phase 1](../oci-rollout-plan.md#phase-1-private-oci-compute-and-access) |
| 2 | [n8n, PostgreSQL and restore drill](phase-2.md) | Done: restore verified on the same VM | [Rollout plan, Phase 2](../oci-rollout-plan.md#phase-2-n8n-postgresql-and-restore-drill), [restore drill](../phase-2-restore-drill.md) |
| 3 | [Prepare the private pilot](phase-3.md) | Partly verified | [Rollout plan, Phase 3](../oci-rollout-plan.md#phase-3-prepare-the-private-pilot) |
| 4 | [No-write intake preview (draft API)](phase-4.md) | Partly verified | [Rollout plan, Phase 4](../oci-rollout-plan.md#phase-4-build-a-no-write-intake-preview) |
| 5A | [Create test issues after review (submit API and intake web)](phase-5a.md) | Partly verified; recovery after an uncertain create on hold | [Rollout plan, Phase 5A](../oci-rollout-plan.md#phase-5a-create-test-issues-after-review) |
| 5B | `phase-5b.md`, written with the Phase 5B work in the same format | Building; current priority | [Rollout plan, Phase 5B](../oci-rollout-plan.md#phase-5b-test-independent-follow-up-clocks) |
| 6 | Not written | Not started | [Rollout plan, Phase 6](../oci-rollout-plan.md#phase-6-sync-one-approved-oracle-tenancy) |
| 7–8 | Not written | Not started | [Rollout plan, Phases 7–8](../oci-rollout-plan.md#phase-7-approve-a-limited-live-pilot) |

**Status words:** *Done* means the phase's own scope is complete. *Partly verified* means some checks passed with synthetic data and others remain. *Not verified* means designed or built but not checked. *On hold* means deliberately paused. *Current priority* is the phase being worked on now. None of these means approval to use real customer data.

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
   - **Source:** *Recorded* (from a verified run or a file in this repository) or *Reconstructed* (written afterwards from the design; confirm on the real screen before relying on it).
4. **Exit check:** how to tell the phase is complete.
5. **Not yet recorded:** steps whose real settings are not in this repository, and where to find them next time.

## Rules for every guide

- Synthetic data only. Placeholders are written as `<what it is>` and each one says where to find the real value. Never replace a placeholder in this repository with a real ID, address, token, key or customer name.
- Do not run a step that changes an existing pilot (for example, re-running the preparation script or reinitializing the database) just to follow a guide. Guides marked *Done* are for a fresh setup or a rebuild.
- n8n Publish versions follow [`vX.Y.Z - <change summary>`](../../workflows/README.md#publish-versions). Names follow the [naming rules](../../workflows/README.md#naming).
- Record verification results in the rollout plan, not in the guide. A guide may link to them.

---

## 한국어

Phase마다 단계별 구성 가이드를 하나씩 둡니다. 어느 화면을 열고, 어떤 버튼이나 필드를 쓰고, 무엇을 붙여 넣고, 성공하면 무엇이 보이고, 실패하면 어디를 확인하는지 적습니다. 가이드는 *어떻게 만드는지*를 기록합니다. Phase 순서, 완료 기준, 검증 결과는 계속 [OCI 구축 계획](../oci-rollout-plan.md#한국어)에, 목표와 범위는 [요구사항](../requirements.md#한국어)에 기록합니다. 가이드와 구축 계획이 다르면 가이드를 고치기 전까지 구축 계획의 검증 기록을 기준으로 합니다.

### Phase 목록

| Phase | 가이드 | 상태 | 검증 기록 |
| --- | --- | --- | --- |
| 0 | [저장소와 사전 점검](phase-0.md#한국어) | 완료: 설계·사전 점검 문서만 | [구축 계획 Phase 0](../oci-rollout-plan.md#phase-0-저장소와-사전-점검) |
| 1 | [OCI 사설 VM과 접속 경로](phase-1.md#한국어) | 완료: 파일럿 운영자 접속만 | [구축 계획 Phase 1](../oci-rollout-plan.md#phase-1-oci-사설-vm과-접속-경로) |
| 2 | [n8n·PostgreSQL 구성과 복원 시험](phase-2.md#한국어) | 완료: 같은 VM에서 복원 검증 | [구축 계획 Phase 2](../oci-rollout-plan.md#phase-2-n8npostgresql-구성과-복원-시험), [복원 절차](../phase-2-restore-drill.md#한국어) |
| 3 | [파일럿 사전 준비](phase-3.md#한국어) | 일부 검증 | [구축 계획 Phase 3](../oci-rollout-plan.md#phase-3-oci-관리-테넌시-사전-준비) |
| 4 | [쓰기 없는 접수 미리보기(초안 API)](phase-4.md#한국어) | 일부 검증 | [구축 계획 Phase 4](../oci-rollout-plan.md#phase-4-붙여넣기--분석--수정-가능한-미리보기) |
| 5A | [검토 후 테스트 이슈 등록(등록 API와 접수 웹)](phase-5a.md#한국어) | 일부 검증. 생성 결과 미확정 시 복구는 보류 | [구축 계획 Phase 5A](../oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록) |
| 5B | `phase-5b.md`. Phase 5B 작업에서 같은 형식으로 작성 | 구축 중, 현재 우선순위 | [구축 계획 Phase 5B](../oci-rollout-plan.md#phase-5b-두-후속-관리-기준을-가상-데이터로-검증) |
| 6 | 미작성 | 미착수 | [구축 계획 Phase 6](../oci-rollout-plan.md#phase-6-승인된-테넌시-하나의-oracle-sr-동기화) |
| 7–8 | 미작성 | 미착수 | [구축 계획 Phase 7–8](../oci-rollout-plan.md#phase-78-한-고객사-검증-후-확장) |

**상태 용어:** *완료*는 그 Phase의 범위를 마쳤다는 뜻입니다. *일부 검증*은 가상 데이터로 일부 확인했고 남은 확인이 있다는 뜻입니다. *미검증*은 설계·구축했지만 확인하지 않은 것입니다. *보류*는 의도적으로 멈춘 것이고, *현재 우선순위*는 지금 진행하는 Phase입니다. 어느 것도 실제 고객 데이터 사용 승인을 뜻하지 않습니다.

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
   - **근거:** *기록됨*(검증한 실행이나 이 저장소의 파일) 또는 *재구성*(설계를 바탕으로 나중에 쓴 것. 실제 화면에서 확인한 뒤 사용).
4. **완료 확인:** Phase를 마쳤는지 판단하는 방법.
5. **아직 기록되지 않은 것:** 실제 설정이 이 저장소에 없는 단계와, 다음에 어디서 확인할지.

### 모든 가이드에 적용하는 규칙

- 가상 데이터만 씁니다. 자리 표시는 `<무엇인지>`로 쓰고, 실제 값을 어디서 찾는지 함께 적습니다. 이 저장소에서 자리 표시를 실제 ID, 주소, 토큰, 키, 고객사 이름으로 바꾸지 않습니다.
- 가이드를 따라 하려고 기존 파일럿을 바꾸는 단계(예: 준비 스크립트 재실행, DB 재초기화)를 실행하지 않습니다. *완료* Phase의 가이드는 새로 구축하거나 재구축할 때 씁니다.
- n8n Publish 버전은 [`vX.Y.Z - <변경 요약>`](../../workflows/README.md#publish-버전) 형식을, 이름은 [이름 규칙](../../workflows/README.md#이름-규칙)을 따릅니다.
- 검증 결과는 가이드가 아니라 구축 계획에 기록하고, 가이드에서는 링크만 겁니다.
