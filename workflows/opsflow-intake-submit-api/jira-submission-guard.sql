-- OpsFlow 접수 ID 선점 테이블과 등록 API의 SQL (opsflow DB, 소유자 opsflow_app)
-- 재구성(Reconstructed): 파일럿의 실제 테이블은 이 저장소에 기록되지 않았다.
-- 파일럿에는 이미 테이블이 있으므로 다시 만들지 말고, 아래 명령으로 실제 구조와 비교한다.
--   sudo docker compose exec -T postgres psql -U opsflow_app -d opsflow -c '\d jira_submission_guard'
-- 새로 구축할 때만 1)을 실행한다. 2)와 3)은 n8n Postgres 노드의 Query에 넣는다.
-- Phase 5C(메일 파일 접수) 이후에는 2)·3) 대신 2C)·3C)를 쓴다. 메일 기록 테이블은 db/migrations/0005_mail_intake.sql.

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

-- 2C) Postgres - 접수 ID 선점, Phase 5C 이후 (메일 파일 접수와 붙여넣기 접수 모두)
--     Query Parameters (Expression):
--     {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $('Code - 등록 요청 검증').first().json.mail_message_key, $('Code - 등록 요청 검증').first().json.mail_sender, $('Code - 등록 요청 검증').first().json.mail_sent_at, $('Code - 등록 요청 검증').first().json.mail_subject_norm ] }}
--     메일이 없으면($2 = '') 기존 2)와 같다. 메일이 있으면 같은 메일이 이미 기록돼 있을 때 접수 ID도 선점하지 않고
--     should_create = false, mail_duplicate = true와 기존 Jira 키(없으면 null: 결과 미확정)를 돌려준다.
WITH dup AS (
  SELECT jira_key FROM mail_message WHERE $2 <> '' AND message_key = $2
), claimed AS (
  INSERT INTO jira_submission_guard (submission_id)
  SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM dup)
  ON CONFLICT (submission_id) DO NOTHING
  RETURNING 1
), mail AS (
  INSERT INTO mail_message (message_key, intake_id, role, sender, sent_at, subject_norm)
  SELECT $2, $1, 'first', $3, NULLIF($4, '')::timestamptz, $5
   WHERE $2 <> '' AND EXISTS (SELECT 1 FROM claimed)
  ON CONFLICT (message_key) DO NOTHING
  RETURNING 1
)
SELECT EXISTS (SELECT 1 FROM claimed) AND ($2 = '' OR EXISTS (SELECT 1 FROM mail)) AS should_create,
       EXISTS (SELECT 1 FROM dup) AS mail_duplicate,
       (SELECT jira_key FROM dup LIMIT 1) AS mail_jira_key;

-- 3) Postgres - Jira 키 저장 (Query Parameters: {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $json.key ] }})
--    성공하면 status = 'succeeded' 한 행을 돌려준다. Settings → Always Output Data 켜기.
UPDATE jira_submission_guard
   SET status = 'succeeded', jira_key = $2, updated_at = now()
 WHERE submission_id = $1 AND status = 'pending'
RETURNING status;

-- 3C) Postgres - Jira 키 저장, Phase 5C 이후 (Query Parameters는 3)과 같다)
--     접수 ID 행과, 같은 접수 ID로 기록한 메일 행에 Jira 키를 함께 넣는다. 메일이 없으면 3)과 같다.
WITH g AS (
  UPDATE jira_submission_guard
     SET status = 'succeeded', jira_key = $2, updated_at = now()
   WHERE submission_id = $1 AND status = 'pending'
  RETURNING status
), m AS (
  UPDATE mail_message SET jira_key = $2, updated_at = now()
   WHERE intake_id = $1 AND jira_key IS NULL AND EXISTS (SELECT 1 FROM g)
  RETURNING 1
)
SELECT status FROM g;
