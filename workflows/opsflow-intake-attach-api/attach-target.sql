-- Postgres - 첨부 대상 확인 (opsflow-intake-attach-api)
-- Query Parameters (Expression):
--   {{ [ $json.intake_id, $json.jira_key ] }}
-- 접수 웹이 등록한 이슈에만 첨부를 허용한다: 이 접수 ID로 만들어 키까지 저장한 이슈인지 확인한다.
-- 결과 allowed = true일 때만 Jira에 올린다. 아니면 403.
SELECT EXISTS (
  SELECT 1 FROM jira_submission_guard
   WHERE submission_id = $1 AND jira_key = $2 AND status = 'succeeded'
) AS allowed;
