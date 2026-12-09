# OpsFlow

**Jira-centered support operations for managed service providers (MSPs).**  
**흩어진 고객 요청과 후속 조치를 팀이 Jira에서 이어가는 MSP 운영 도구.**

[English](#english) · [한국어](#한국어) · [Documentation / 문서](#documentation--문서)

## English

When requests and replies live in individual inboxes, chats, and call notes, it is easy to miss who owes the next update. OpsFlow is designed to bring that work into internal Jira Cloud so another engineer can pick it up.

**Pilot scope: one customer.** An engineer pastes selected email or messenger text, or types call notes. OpsFlow drafts a Jira issue for human review. Customer requests and Oracle support requests (SRs) live in separate Jira spaces and can be linked when relevant. A new Oracle reply does not count as an update to the customer.

**Status:** The OCI-hosted n8n and PostgreSQL pilot and a same-host restore drill were verified (Phase 2). Synthetic intake through OCI Generative AI to an editable review form was verified (Phase 4 basic path). A standalone Jira REST create also passed with synthetic data (early Phase 5A). Review-to-Jira integration, duplicate prevention, Oracle SR sync, and internal Slack alerts are not yet verified. The pilot does not automatically collect mail or messages, replace the existing JSM help desk, or send replies to customers or vendors.

**Start here:** Open the [OCI rollout plan](docs/oci-rollout-plan.md), start at Phase 3 for a fresh setup, or resume at [Phase 5A](docs/oci-rollout-plan.md#phase-5a-create-test-issues-after-review) to connect the review form to Jira in test mode.

## 한국어

고객 문의와 답변이 개인 메일함·메신저·통화 메모에 흩어져 있으면, 담당자가 자리를 비웠을 때 누가 무엇을 답해야 하는지 놓치기 쉽습니다. OpsFlow는 고객 요청부터 실제 응대와 다음 조치까지 내부 Jira Cloud에서 팀이 이어받을 수 있게 설계한 프로젝트입니다.

**파일럿 범위: 고객사 한 곳.** 엔지니어가 메일·메신저 내용을 붙여넣거나 통화 메모를 입력하면 Jira 이슈 초안을 만들고, 사람이 검토합니다. 고객 요청과 Oracle SR은 별도 Jira 스페이스에서 관리하고 관련 건만 연결합니다. Oracle에 새 답변이 올라와도 고객에게 진행 상황을 안내한 것으로 보지는 않습니다.

**현재 상태:** OCI에 올린 n8n·PostgreSQL과 같은 호스트에서의 복원 테스트까지 확인했습니다(Phase 2). 가상 요청 접수부터 OCI GenAI 초안과 수정 가능한 검토 폼까지 기본 흐름을 확인했습니다(Phase 4). 고정 테스트 값으로 Jira REST 단독 등록도 성공했습니다(Phase 5A 초반). 검토 폼에서 Jira까지 연결, 중복 방지, SR 동기화, 내부 Slack 알림은 아직 검증하지 않았습니다. 파일럿은 메일·메신저를 자동 수집하거나 기존 고객용 JSM을 대체하지 않고, 고객이나 벤더에게 자동으로 답장하지 않습니다.

**시작하기:** 새로 구축한다면 [OCI 구축 계획 한국어판](docs/oci-rollout-plan.md#한국어)의 Phase 3부터 확인합니다. 기존 파일럿에서 이어가려면 [Phase 5A](docs/oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)에서 가상 데이터로 검토 폼과 Jira를 연결합니다.

## Documentation / 문서

| Document / 문서 | What it covers / 내용 |
| --- | --- |
| [OCI rollout plan / 상세 구축 계획](docs/oci-rollout-plan.md) | Phase order, prerequisites, and exit criteria / 구축 순서·선행 조건·완료 기준 |
| [MVP design / MVP 설계](docs/mvp-design.md) | Intake, SR sync, follow-up rules, and acceptance checks / 접수·SR·후속 관리 설계와 검증 사례 |
| [Phase 0 preflight / 사전 점검](docs/phase-0-preflight.md) | Initial environment and connectivity checks / 초기 환경·연결 점검 |
| [Deployment / 배포](deploy/) · [Restore drill / 복원 검증](docs/phase-2-restore-drill.md) | Pilot deployment files and the Phase 2 restore record / 파일럿 배포 파일과 복원 검증 기록 |
| [Security / 공개 저장소 보안 기준](SECURITY.md) | What is safe to publish / 공개 산출물과 고객 데이터의 경계 |
