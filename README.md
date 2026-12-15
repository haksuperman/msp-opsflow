# OpsFlow

**Jira-centered support operations for managed service providers (MSPs).**  
**흩어진 고객 요청과 후속 조치를 팀이 Jira에서 이어가는 MSP 운영 도구.**

[English](#english) · [한국어](#한국어) · [Documentation / 문서](#documentation--문서)

## English

When requests and replies live in individual inboxes, chats, and call notes, it is easy to miss who owes the next update. OpsFlow is designed to bring that work into internal Jira Cloud so another engineer can pick it up.

**Pilot scope: one customer.** An engineer pastes selected email or messenger text, or types call notes. OpsFlow drafts a Jira issue for human review. Customer requests and Oracle support requests (SRs) live in separate Jira spaces and can be linked when relevant. A new Oracle reply does not count as an update to the customer.

**Status:** Synthetic requests have passed through OCI Generative AI, editable review, and creation in test Jira (Phase 5A). The form uses Jira's current customer options, proposes case-specific summary bullets, and keeps the pasted text separate. PostgreSQL blocks a repeated intake ID and records the Jira key on success. Recovery after an uncertain create and Oracle SR sync are not yet verified. Current priority is request-side follow-up alerts to Slack (Phase 5B), before the SR archive: the Slack bot can post to a routed channel, but end-to-end alerts are not yet verified. The pilot does not monitor inboxes or send customer or vendor replies.

**Start here:** Open the [OCI rollout plan](docs/oci-rollout-plan.md), review Phases 0–2 for a fresh setup, or resume at [Phase 5A](docs/oci-rollout-plan.md#phase-5a-create-test-issues-after-review) to verify recovery without creating a duplicate.

## 한국어

고객 문의와 답변이 개인 메일함·메신저·통화 메모에 흩어져 있으면, 담당자가 자리를 비웠을 때 누가 무엇을 답해야 하는지 놓치기 쉽습니다. OpsFlow는 고객 요청부터 실제 응대와 다음 조치까지 내부 Jira Cloud에서 팀이 이어받을 수 있게 설계한 프로젝트입니다.

**파일럿 범위: 고객사 한 곳.** 엔지니어가 메일·메신저 내용을 붙여넣거나 통화 메모를 입력하면 Jira 이슈 초안을 만들고, 사람이 검토합니다. 고객 요청과 Oracle SR은 별도 Jira 스페이스에서 관리하고 관련 건만 연결합니다. Oracle에 새 답변이 올라와도 고객에게 진행 상황을 안내한 것으로 보지는 않습니다.

**현재 상태:** 가상 요청을 OCI GenAI로 분석하고 사람이 검토한 뒤 테스트 Jira에 등록하는 흐름을 확인했습니다(Phase 5A). 고객사 선택지는 Jira에서 읽고, 요청에 맞는 요약 불릿과 붙여넣은 원문을 구분합니다. PostgreSQL에서 동일 접수 ID의 중복 등록을 막고 성공 시 Jira 이슈 키를 저장합니다. 생성 결과 유실 후 복구와 Oracle SR 동기화는 아직 검증하지 않았습니다. 현재 우선순위는 SR 아카이브보다 먼저 진행하는 요청 쪽 Slack 지연 알림(Phase 5B)입니다. Slack 봇이 등록된 채널에 보내는 것은 확인했고, 알림 전체 흐름은 아직 검증하지 않았습니다. 메일함을 감시하거나 고객·벤더에게 자동으로 답장하지 않습니다.

**시작하기:** 새로 구축한다면 [OCI 구축 계획 한국어판](docs/oci-rollout-plan.md#한국어)에서 Phase 0~2부터 확인합니다. 기존 파일럿에서 이어가려면 [Phase 5A](docs/oci-rollout-plan.md#phase-5a-승인한-건만-테스트-jira에-등록)에서 가상 데이터로 생성 결과 유실 시 중복 없이 복구하는지 확인합니다.

## Documentation / 문서

| Document / 문서 | What it covers / 내용 |
| --- | --- |
| [Requirements / 요구사항](docs/requirements.md) | Goals, scope, principles, and change log / 목표·범위·원칙과 변경 이력 |
| [OCI rollout plan / 상세 구축 계획](docs/oci-rollout-plan.md) | Phase order, prerequisites, and exit criteria / 구축 순서·선행 조건·완료 기준 |
| [Phase guides / Phase별 가이드](docs/phases/README.md) | Step-by-step build for each phase / Phase별 단계 구성 가이드 |
| [MVP design / MVP 설계](docs/mvp-design.md) | Intake, SR sync, follow-up rules, and acceptance checks / 접수·SR·후속 관리 설계와 검증 사례 |
| [Phase 5B follow-up alerts / 후속 알림 가이드](docs/phase-5b-followup-alert.md) | Step-by-step alert build / 후속 알림 구성 단계 |
| [Phase 0 preflight / 사전 점검](docs/phase-0-preflight.md) | Initial environment and connectivity checks / 초기 환경·연결 점검 |
| [Deployment / 배포](deploy/) · [Restore drill / 복원 검증](docs/phase-2-restore-drill.md) | Pilot deployment files and the Phase 2 restore record / 파일럿 배포 파일과 복원 검증 기록 |
| [Security / 공개 저장소 보안 기준](SECURITY.md) | What is safe to publish / 공개 산출물과 고객 데이터의 경계 |
