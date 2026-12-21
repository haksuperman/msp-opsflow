# OpsFlow

**Jira-centered support operations for managed service providers (MSPs).**  
**흩어진 고객 요청과 후속 조치를 팀이 Jira에서 이어가는 MSP 운영 도구.**

[English](#english) · [한국어](#한국어) · [Documentation / 문서](#documentation--문서)

![OpsFlow intake flow: upload a customer mail, review the AI draft, register it in Jira / 접수 흐름: 고객 메일 올리기, AI 초안 검토, Jira 등록](docs/images/intake-flow.gif)

<sub>Intake page in preview mode (`?mock=1`) with a synthetic mail; the AI draft and Jira key are canned responses, so the real screens may differ slightly. / 접수 웹 미리보기 모드(`?mock=1`)와 가상 메일로 찍은 화면입니다. AI 초안과 Jira 키는 미리 정한 가상 응답이라 실제 화면과 조금 다를 수 있습니다. Re-record / 다시 만들기: `node scripts/demo/record-intake-gif.js`</sub>

## English

When requests and replies live in individual inboxes, chats, and call notes, it is easy to miss who owes the next update. OpsFlow is designed to bring that work into internal Jira Cloud so another engineer can pick it up.

**Pilot scope: one customer.** An engineer pastes selected email or messenger text, or types call notes. OpsFlow drafts a Jira issue for human review. Customer requests and Oracle support requests (SRs) live in separate Jira spaces and can be linked when relevant. A new Oracle reply does not count as an update to the customer.

**Status:** Synthetic requests have passed through OCI Generative AI, editable review, and creation in test Jira (Phase 5A). The form uses Jira's current customer options, proposes case-specific summary bullets, and keeps the pasted text separate. PostgreSQL blocks a repeated intake ID and records the Jira key on success. Recovery after an uncertain create and Oracle SR sync are not yet verified. Request-side follow-up runs as a weekday 09:00 Slack briefing (Phase 5B). Current priority is AI on top of it, with synthetic data on the pilot: the morning briefing groups every open request by whose turn it is with a one-line status and next action (Phase 5D), and a 14:00 daytime check replies in that briefing's thread about issues left without an assignee or a record (Phase 5E). Both are published; their first scheduled runs are still to be checked. People names are sent to the model as role labels. Real customer data is not approved. The pilot does not monitor inboxes or send customer or vendor replies.

**Start here:** Open the [OCI rollout plan](docs/oci-rollout-plan.md), review Phases 0–2 for a fresh setup, or resume at [Phase 5A](docs/oci-rollout-plan.md#phase-5a-create-test-issues-after-review) to verify recovery without creating a duplicate.

## 한국어

고객 문의와 답변이 개인 메일함·메신저·통화 메모에 흩어져 있으면, 담당자가 자리를 비웠을 때 누가 무엇을 답해야 하는지 놓치기 쉽습니다. OpsFlow는 고객 요청부터 실제 응대와 다음 조치까지 내부 Jira Cloud에서 팀이 이어받을 수 있게 설계한 프로젝트입니다.

**파일럿 범위: 고객사 한 곳.** 엔지니어가 메일·메신저 내용을 붙여넣거나 통화 메모를 입력하면 Jira 이슈 초안을 만들고, 사람이 검토합니다. 고객 요청과 Oracle SR은 별도 Jira 스페이스에서 관리하고 관련 건만 연결합니다. Oracle에 새 답변이 올라와도 고객에게 진행 상황을 안내한 것으로 보지는 않습니다.

**현재 상태:** 가상 요청을 OCI GenAI로 분석하고 사람이 검토한 뒤 테스트 Jira에 등록하는 흐름을 확인했습니다(Phase 5A). 고객사 선택지는 Jira에서 읽고, 요청에 맞는 요약 불릿과 붙여넣은 원문을 구분합니다. PostgreSQL에서 동일 접수 ID의 중복 등록을 막고 성공 시 Jira 이슈 키를 저장합니다. 생성 결과 유실 후 복구와 Oracle SR 동기화는 아직 검증하지 않았습니다. 요청 쪽 후속 알림은 평일 09:00 Slack 브리핑으로 돌고 있습니다(Phase 5B). 현재 우선순위는 그 위에 AI를 더하는 일이며 파일럿에서 가상 데이터로 진행합니다. 아침 브리핑은 열린 요청 전체를 누구 차례인지로 묶어 지금 상황과 다음 조치를 한 줄씩 붙이고(Phase 5D), 14:00 업무 중 확인은 담당자나 기록 없이 남은 이슈를 그 브리핑 스레드에 답글로 짚습니다(Phase 5E). 둘 다 Publish했고 첫 정기 실행 확인이 남았습니다. 사람 이름은 역할 표시로 바꿔 모델에 보냅니다. 실제 고객 데이터 사용은 승인 전입니다. 메일함을 감시하거나 고객·벤더에게 자동으로 답장하지 않습니다.

**시작하기:** 새로 구축한다면 [OCI 구축 계획 한국어판](docs/oci-rollout-plan.md#한국어)에서 Phase 0~2부터 확인합니다. 기존 파일럿에서 이어가려면 [Phase 5A](docs/oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)에서 가상 데이터로 생성 결과 유실 시 중복 없이 복구하는지 확인합니다.

## Documentation / 문서

| Document / 문서 | What it covers / 내용 |
| --- | --- |
| [Requirements / 요구사항](docs/requirements.md) | Goals, scope, principles, and change log / 목표·범위·원칙과 변경 이력 |
| [OCI rollout plan / 상세 구축 계획](docs/oci-rollout-plan.md) | Phase order, prerequisites, and exit criteria / 구축 순서·선행 조건·완료 기준 |
| [Phase guides / Phase별 가이드](docs/phases/README.md) | Step-by-step build for each phase / Phase별 단계 구성 가이드 |
| [Admin manual / 관리자 매뉴얼](docs/operations-runbook.md) | Customers, owners, people, credentials, routine checks, run history / 고객사·담당자·사람·인증 정보·정기 확인·실행 기록 |
| [User manual / 사용자 매뉴얼](docs/user-manual.md) | Intake web, morning briefing, 14:00 check / 접수 웹·아침 브리핑·14:00 확인 |
| [MVP design / MVP 설계](docs/mvp-design.md) | Intake, SR sync, follow-up rules, and acceptance checks / 접수·SR·후속 관리 설계와 검증 사례 |
| [Phase 5B follow-up alerts / 후속 알림 가이드](docs/phases/phase-5b.md) | Step-by-step alert build / 후속 알림 구성 단계 |
| [Phase 5D AI briefing / AI 아침 브리핑](docs/phases/phase-5d.md) · [Phase 5E daytime checks / 업무 중 확인](docs/phases/phase-5e.md) | AI briefing and 14:00 checks / AI 브리핑과 14:00 확인 구성 단계 |
| [Phase 0 preflight / 사전 점검](docs/phase-0-preflight.md) | Initial environment and connectivity checks / 초기 환경·연결 점검 |
| [Deployment / 배포](deploy/) · [Restore drill / 복원 검증](docs/phase-2-restore-drill.md) | Pilot deployment files and the Phase 2 restore record / 파일럿 배포 파일과 복원 검증 기록 |
| [Security / 공개 저장소 보안 기준](SECURITY.md) | What is safe to publish / 공개 산출물과 고객 데이터의 경계 |
