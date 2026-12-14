-- OpsFlow 접수 ID 선점 테이블과 등록 API의 SQL (opsflow DB, 소유자 opsflow_app)
-- 재구성(Reconstructed): 파일럿의 실제 테이블은 이 저장소에 기록되지 않았다.
-- 파일럿에는 이미 테이블이 있으므로 다시 만들지 말고, 아래 명령으로 실제 구조와 비교한다.
--   sudo docker compose exec -T postgres psql -U opsflow_app -d opsflow -c '\d jira_submission_guard'
-- 새로 구축할 때만 1)을 실행한다. 2)와 3)은 n8n Postgres 노드의 Query에 넣는다.

-- 1) 테이블 (새로 구축할 때만)
CREATE TABLE IF NOT EXISTS jira_submission_guard (
  submission_id text PRIMARY KEY CHECK (submission_id ~ '^opsflow-[0-9]+$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded')),
  jira_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2) Postgres - 접수 ID 선점 (Query Parameters: {{ [ $('Code - 등록 요청 검증').first().json.intake_id ] }})
--    새 ID면 should_create = true, 이미 있으면 false
WITH claimed AS (
  INSERT INTO jira_submission_guard (submission_id) VALUES ($1)
  ON CONFLICT (submission_id) DO NOTHING
  RETURNING 1
)
SELECT EXISTS (SELECT 1 FROM claimed) AS should_create;

-- 3) Postgres - Jira 키 저장 (Query Parameters: {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $json.key ] }})
--    성공하면 status = 'succeeded' 한 행을 돌려준다. Settings → Always Output Data 켜기.
UPDATE jira_submission_guard
   SET status = 'succeeded', jira_key = $2, updated_at = now()
 WHERE submission_id = $1 AND status = 'pending'
RETURNING status;
