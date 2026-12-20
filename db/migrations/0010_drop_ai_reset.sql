-- OpsFlow 2026-12-20: AI judgements are made fresh every morning, so the settings page no longer clears them
-- AI 판단을 매일 아침 새로 하므로 설정 화면의 "AI 판단 다시 하기"를 없앴습니다. 0008에서 준 삭제 권한을 거둡니다.
-- opsflow_n8n(테이블 소유자)으로 0009 다음에 한 번 실행합니다.
BEGIN;

REVOKE DELETE ON ai_issue_insight FROM opsflow_backend;

COMMIT;
