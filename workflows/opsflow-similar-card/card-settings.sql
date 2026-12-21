-- Postgres - 카드 설정 읽기 (opsflow-similar-card). Query 칸에 고정 텍스트로 붙여 넣습니다.
-- 스위치, 이어서 읽을 위치(since), 이미 만든 카드의 지문(hashes: 이슈 키 -> source_hash)을 한 줄로 돌려줍니다.
SELECT s.similar_enabled,
       c.since,
       COALESCE((SELECT json_object_agg(issue_key, source_hash) FROM similar_issue_card), '{}'::json) AS hashes
FROM alert_setting s
CROSS JOIN similar_card_cursor c
WHERE s.id = 1 AND c.id = 1;
