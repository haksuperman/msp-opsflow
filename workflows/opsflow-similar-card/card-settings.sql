-- Postgres - 카드 설정 읽기 (opsflow-similar-card). Query 칸에 고정 텍스트로 붙여 넣습니다.
-- 스위치, 서비스 계정 ID, 이어서 읽을 위치(since), 이미 만든 카드의 지문(hashes: 이슈 키 -> source_hash)을 한 줄로 돌려줍니다.
SELECT s.similar_enabled,
       s.jira_bot_account_id,
       c.since,
       now() AS db_now,
       COALESCE((SELECT json_object_agg(issue_key, source_hash) FROM similar_issue_card), '{}'::json) AS hashes
FROM alert_setting s
CROSS JOIN similar_card_cursor c
WHERE s.id = 1 AND c.id = 1;
