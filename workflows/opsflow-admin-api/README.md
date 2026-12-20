# opsflow-admin-api (n8n, retired)

[English](#english) · [한국어](#한국어)

## English

These three files are the n8n workflow `opsflow-admin-api` of [Phase 5F, steps 5F.2.3 to 5F.2.5](../../docs/phases/phase-5f.md): `GET /me` only.

Since 2026-12-20 (owner decision) the settings API runs in its own container, [`services/admin-api/`](../../services/admin-api/), which serves `/me`, `/overview`, `/route` and `/settings`. The n8n workflow is unpublished in step 5F.3.4. The files are kept so that the 5F.2 steps still read as they were run on the pilot; do not build new branches here.

## 한국어

이 세 파일은 [Phase 5F의 5F.2.3~5F.2.5](../../docs/phases/phase-5f.md#한국어)에서 만든 n8n 워크플로 `opsflow-admin-api`(`GET /me`만)입니다.

2026-12-20(소유자 결정)부터 설정 API는 전용 컨테이너 [`services/admin-api/`](../../services/admin-api/)에서 돌아가며 `/me`, `/overview`, `/route`, `/settings`를 맡습니다. n8n 워크플로는 5F.3.4에서 Unpublish합니다. 5F.2 단계를 파일럿에서 실행한 그대로 읽을 수 있게 파일은 남겨 둡니다. 여기에 새 가지를 만들지 마세요.
