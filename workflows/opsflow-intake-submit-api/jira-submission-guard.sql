-- OpsFlow 접수 ID 선점 테이블과 등록 API의 SQL (opsflow DB, 소유자 opsflow_n8n)
-- 재구성(Reconstructed): 파일럿의 실제 테이블은 이 저장소에 기록되지 않았다.
-- 파일럿에는 이미 테이블이 있으므로 다시 만들지 말고, 아래 명령으로 실제 구조와 비교한다.
--   sudo docker compose exec -T postgres psql -U opsflow_n8n -d opsflow -c '\d jira_submission_guard'
-- 파일럿의 실제 테이블에는 updated_at 열이 없다(2026-12-18 확인). 그래서 3)·3C)는 updated_at을 바꾸지 않는다.
-- 새로 구축할 때만 1)을 실행한다. 2)와 3)은 n8n Postgres 노드의 Query에 넣는다.
-- Phase 5C(메일 파일 접수) 이후에는 2)·3) 대신 2C)·3C)를 쓴다. 메일 기록 테이블은 db/migrations/0005_mail_intake.sql과 0006_mail_customer.sql.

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
--     {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $('Code - 등록 요청 검증').first().json.mail_message_key, $('Code - 등록 요청 검증').first().json.mail_sender, $('Code - 등록 요청 검증').first().json.mail_sent_at, $('Code - 등록 요청 검증').first().json.mail_subject_norm, $('Code - 등록 요청 검증').first().json.customer, $('Code - 등록 요청 검증').first().json.mail_references_json, $('Code - 등록 요청 검증').first().json.mail_quotes_json ] }}
--     메일이 없으면($2 = '') 기존 2)와 같다. 메일이 있으면 같은 고객사(또는 고객사 없이 기록된 옛 행)의 기록과 다시 대조한다.
--       mail_duplicate  같은 메일이 이미 기록됨(동시에 들어온 같은 메일 포함). mail_jira_key는 없으면 null(결과 미확정).
--       mail_linked     회신 헤더나 본문 인용이 등록된 메일을 가리킴: 그 이슈의 회신·전달이라 새 이슈를 만들지 않는다.
--     둘 다 아니면 메일 행을 먼저 넣고, 넣은 경우에만 접수 ID를 선점한다(should_create = true).
--     메일 행이 같은 메일·고객사의 기본 키에 걸리면 접수 ID도 선점하지 않아, 결과 미확정 행이 남지 않는다.
WITH refs AS (
  SELECT jsonb_array_elements_text($7::jsonb) AS k
), q AS (
  SELECT * FROM jsonb_to_recordset($8::jsonb) AS x(sender text, sent_minute timestamptz, subject_norm text)
), hits AS (
  SELECT 'same_mail' AS match, m.jira_key FROM mail_message m
   WHERE $2 <> '' AND m.message_key = $2 AND m.customer IN ($6, '')
  UNION ALL
  SELECT 'linked', m.jira_key FROM mail_message m JOIN refs ON m.message_key = refs.k
   WHERE $2 <> '' AND m.customer IN ($6, '')
  UNION ALL
  SELECT 'linked', m.jira_key FROM mail_message m JOIN q
      ON m.subject_norm = q.subject_norm
     AND date_trunc('minute', m.sent_at) = date_trunc('minute', q.sent_minute)
     AND (q.sender = '' OR m.sender = '' OR m.sender = q.sender)
   WHERE $2 <> '' AND m.customer IN ($6, '')
), mail AS (
  INSERT INTO mail_message (message_key, intake_id, role, sender, sent_at, subject_norm, customer)
  SELECT $2, $1, 'first', $3, NULLIF($4, '')::timestamptz, $5, $6
   WHERE $2 <> '' AND NOT EXISTS (SELECT 1 FROM hits)
  ON CONFLICT (message_key, customer) DO NOTHING
  RETURNING 1
), claimed AS (
  INSERT INTO jira_submission_guard (submission_id)
  SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM hits) AND ($2 = '' OR EXISTS (SELECT 1 FROM mail))
  ON CONFLICT (submission_id) DO NOTHING
  RETURNING 1
)
SELECT EXISTS (SELECT 1 FROM claimed) AS should_create,
       EXISTS (SELECT 1 FROM hits WHERE match = 'same_mail')
         OR ($2 <> '' AND NOT EXISTS (SELECT 1 FROM hits) AND NOT EXISTS (SELECT 1 FROM mail)) AS mail_duplicate,
       EXISTS (SELECT 1 FROM hits WHERE match = 'linked')
         AND NOT EXISTS (SELECT 1 FROM hits WHERE match = 'same_mail') AS mail_linked,
       (SELECT jira_key FROM hits ORDER BY (match = 'same_mail') DESC, (jira_key IS NULL) LIMIT 1) AS mail_jira_key,
       (SELECT g.jira_key FROM jira_submission_guard g WHERE g.submission_id = $1) AS guard_jira_key;

-- 3) Postgres - Jira 키 저장 (Query Parameters: {{ [ $('Code - 등록 요청 검증').first().json.intake_id, $json.key ] }})
--    성공하면 status = 'succeeded' 한 행을 돌려준다. Settings → Always Output Data 켜기.
UPDATE jira_submission_guard
   SET status = 'succeeded', jira_key = $2
 WHERE submission_id = $1 AND status = 'pending'
RETURNING status;

-- 3C) Postgres - Jira 키 저장, Phase 5C 이후 (Query Parameters는 3)과 같다)
--     접수 ID 행과, 같은 접수 ID로 기록한 메일 행에 Jira 키를 함께 넣는다. 메일이 없으면 3)과 같다.
WITH g AS (
  UPDATE jira_submission_guard
     SET status = 'succeeded', jira_key = $2
   WHERE submission_id = $1 AND status = 'pending'
  RETURNING status
), m AS (
  UPDATE mail_message SET jira_key = $2, updated_at = now()
   WHERE intake_id = $1 AND jira_key IS NULL AND EXISTS (SELECT 1 FROM g)
  RETURNING 1
)
SELECT status FROM g;

-- 2J) Postgres - 접수 ID 선점, Phase 5H 이후 (메일·붙여넣기·JSM 요청 모두). 2C)에 JSM 요청 번호($9)를 더했다.
--     JSM 기록 테이블은 db/migrations/0011_jsm_intake.sql.
--     Query Parameters (Expression): 2C)의 목록 끝에 $('Code - 등록 요청 검증').first().json.jsm_key 를 더한다.
--     JSM이 아니면($9 = '') 2C)와 같다. JSM이면 같은 요청 번호가 이미 있는지 보고, 없을 때만 JSM 행과 접수 ID를 함께 선점한다.
--       jsm_duplicate  같은 JSM 요청이 이미 기록됨(동시에 들어온 같은 요청 포함). jsm_jira_key는 없으면 null(결과 미확정).
--       guard_jira_key 같은 접수 ID(같은 화면의 「결과 다시 확인」)로 이미 만든 이슈의 키. 없으면 null(2026-12-20 추가).
WITH refs AS (
  SELECT jsonb_array_elements_text($7::jsonb) AS k
), q AS (
  SELECT * FROM jsonb_to_recordset($8::jsonb) AS x(sender text, sent_minute timestamptz, subject_norm text)
), hits AS (
  SELECT 'same_mail' AS match, m.jira_key FROM mail_message m
   WHERE $2 <> '' AND m.message_key = $2 AND m.customer IN ($6, '')
  UNION ALL
  SELECT 'linked', m.jira_key FROM mail_message m JOIN refs ON m.message_key = refs.k
   WHERE $2 <> '' AND m.customer IN ($6, '')
  UNION ALL
  SELECT 'linked', m.jira_key FROM mail_message m JOIN q
      ON m.subject_norm = q.subject_norm
     AND date_trunc('minute', m.sent_at) = date_trunc('minute', q.sent_minute)
     AND (q.sender = '' OR m.sender = '' OR m.sender = q.sender)
   WHERE $2 <> '' AND m.customer IN ($6, '')
), jsm_hit AS (
  SELECT j.jira_key FROM jsm_request j WHERE $9 <> '' AND j.jsm_key = $9
), mail AS (
  INSERT INTO mail_message (message_key, intake_id, role, sender, sent_at, subject_norm, customer)
  SELECT $2, $1, 'first', $3, NULLIF($4, '')::timestamptz, $5, $6
   WHERE $2 <> '' AND NOT EXISTS (SELECT 1 FROM hits)
  ON CONFLICT (message_key, customer) DO NOTHING
  RETURNING 1
), jsm AS (
  INSERT INTO jsm_request (jsm_key, intake_id)
  SELECT $9, $1 WHERE $9 <> '' AND NOT EXISTS (SELECT 1 FROM jsm_hit)
  ON CONFLICT (jsm_key) DO NOTHING
  RETURNING 1
), claimed AS (
  INSERT INTO jira_submission_guard (submission_id)
  SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM hits) AND ($2 = '' OR EXISTS (SELECT 1 FROM mail))
                                                  AND ($9 = '' OR EXISTS (SELECT 1 FROM jsm))
  ON CONFLICT (submission_id) DO NOTHING
  RETURNING 1
)
SELECT EXISTS (SELECT 1 FROM claimed) AS should_create,
       EXISTS (SELECT 1 FROM hits WHERE match = 'same_mail')
         OR ($2 <> '' AND NOT EXISTS (SELECT 1 FROM hits) AND NOT EXISTS (SELECT 1 FROM mail)) AS mail_duplicate,
       EXISTS (SELECT 1 FROM hits WHERE match = 'linked')
         AND NOT EXISTS (SELECT 1 FROM hits WHERE match = 'same_mail') AS mail_linked,
       (SELECT jira_key FROM hits ORDER BY (match = 'same_mail') DESC, (jira_key IS NULL) LIMIT 1) AS mail_jira_key,
       ($9 <> '' AND NOT EXISTS (SELECT 1 FROM jsm)) AS jsm_duplicate,
       (SELECT jira_key FROM jsm_hit LIMIT 1) AS jsm_jira_key,
       (SELECT g.jira_key FROM jira_submission_guard g WHERE g.submission_id = $1) AS guard_jira_key;

-- 3J) Postgres - Jira 키 저장, Phase 5H 이후 (Query Parameters는 3)과 같다)
--     3C)에 더해 같은 접수 ID로 기록한 JSM 행에도 Jira 키를 넣는다.
WITH g AS (
  UPDATE jira_submission_guard
     SET status = 'succeeded', jira_key = $2
   WHERE submission_id = $1 AND status = 'pending'
  RETURNING status
), m AS (
  UPDATE mail_message SET jira_key = $2, updated_at = now()
   WHERE intake_id = $1 AND jira_key IS NULL AND EXISTS (SELECT 1 FROM g)
  RETURNING 1
), j AS (
  UPDATE jsm_request SET jira_key = $2, updated_at = now()
   WHERE intake_id = $1 AND jira_key IS NULL AND EXISTS (SELECT 1 FROM g)
  RETURNING 1
)
SELECT status FROM g;
