-- Postgres - 등록 메일 대조 (opsflow-intake-mail-check-api)
-- Query Parameters (Expression):
--   {{ [ $json.message_key, $json.references_json, $json.quotes_json ] }}
-- Settings → Always Output Data 켜기(대조 결과가 없을 때도 다음 노드가 실행되도록).
-- 결과 한 줄 = 찾은 근거 하나. match:
--   same_mail     같은 메일(같은 Message-ID 또는 같은 메일 키)이 이미 등록됨
--   reply_header  In-Reply-To·References가 등록된 메일을 가리킴
--   quoted_mail   본문 인용 블록의 제목·보낸 시각(분)·발신자가 등록된 메일과 같음
-- customer: 그 메일을 등록한 고객사(빈 값이면 0006 이전 기록: 모든 고객사와 겹치는 것으로 본다).
-- 이 단계에서는 고객사를 아직 모르므로 모든 고객사의 기록을 돌려주고, 같은 고객사인지는 등록 단계에서 다시 확인한다.
WITH refs AS (
  SELECT jsonb_array_elements_text($2::jsonb) AS k
), q AS (
  SELECT * FROM jsonb_to_recordset($3::jsonb) AS x(sender text, sent_minute timestamptz, subject_norm text)
), hits AS (
  SELECT 'same_mail' AS match, m.* FROM mail_message m WHERE m.message_key = $1
  UNION ALL
  SELECT 'reply_header', m.* FROM mail_message m JOIN refs ON m.message_key = refs.k
  UNION ALL
  SELECT 'quoted_mail', m.* FROM mail_message m JOIN q
      ON m.subject_norm = q.subject_norm
     AND date_trunc('minute', m.sent_at) = date_trunc('minute', q.sent_minute)
     AND (q.sender = '' OR m.sender = '' OR m.sender = q.sender)
)
SELECT DISTINCT match, jira_key, intake_id, role, customer, (jira_key IS NULL) AS pending
  FROM hits;
