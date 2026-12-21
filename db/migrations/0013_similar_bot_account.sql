-- OpsFlow Phase 5I: the Jira account ID of the service account opsflow-bot (opsflow database, owner opsflow_n8n)
-- 서비스 계정 opsflow-bot의 Jira 계정 ID. 유사 이슈 워크플로가 이 계정의 댓글(AI 제안 포함)을 AI 입력에서 뺄 때 씁니다.
-- Jira 토큰에 사용자 정보 권한이 없어 /rest/api/3/myself를 부를 수 없으므로(2026-12-21) 한 번 직접 넣습니다.
-- 값은 저장소에 두지 않습니다. 넣는 방법은 Phase 5I 가이드 5I.3을 보세요.
BEGIN;

ALTER TABLE alert_setting
  ADD COLUMN jira_bot_account_id text CHECK (jira_bot_account_id ~ '^[A-Za-z0-9:_-]{10,128}$');

COMMIT;
