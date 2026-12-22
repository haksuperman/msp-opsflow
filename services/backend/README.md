# backend

[English](#english) · [한국어](#한국어)

## English

The backend of the OpsFlow settings page (Phase 5F, stages 5F.3 to 5F.5). nginx `frontend` signs people in and forwards `/api/backend/v1/{me,overview,route,settings}` here with `X-OpsFlow-Backend-Key` and `X-OpsFlow-User`; the container opens no port on the VM.

- Status (2026-12-22): in operation on the operations VM. Build and run: [Phase 5F guide, steps 5F.3.1 to 5F.3.3](../../docs/phases/phase-5f.md).
- Environment: `OPSFLOW_BACKEND_KEY`, `PG*` (role `opsflow_backend`), `OPSFLOW_SLACK_BOT_TOKEN`, `OPSFLOW_JIRA_*`; see [`compose.override.yaml`](../../deploy/compose/compose.override.yaml).
- Tests: `npm ci && npm test`. The integration test runs when `OPSFLOW_TEST_PG_SUPER` points at a PostgreSQL 16 superuser URL, for example `postgres://postgres@localhost:5432/postgres`; it creates and drops its own database and uses stand-in Slack and Jira servers with synthetic data.

## 한국어

OpsFlow 설정 화면의 백엔드입니다(Phase 5F의 5F.3~5F.5 단계). nginx `frontend`가 로그인을 맡고 `/api/backend/v1/{me,overview,route,settings}`를 `X-OpsFlow-Backend-Key`, `X-OpsFlow-User`와 함께 여기로 넘깁니다. 컨테이너는 VM에 포트를 열지 않습니다.

- 상태(2026-12-22): 운영 VM에서 운영 중. 빌드와 실행: [Phase 5F 가이드 5F.3.1~5F.3.3](../../docs/phases/phase-5f.md#한국어).
- 환경 변수: `OPSFLOW_BACKEND_KEY`, `PG*`(계정 `opsflow_backend`), `OPSFLOW_SLACK_BOT_TOKEN`, `OPSFLOW_JIRA_*`. [`compose.override.yaml`](../../deploy/compose/compose.override.yaml) 참고.
- 테스트: `npm ci && npm test`. 통합 테스트는 `OPSFLOW_TEST_PG_SUPER`에 PostgreSQL 16 슈퍼유저 URL(예: `postgres://postgres@localhost:5432/postgres`)을 주면 돌아갑니다. 자기 DB를 만들고 지우며, 가상 데이터와 가짜 Slack·Jira 서버를 씁니다.
