-- Postgres - 제안 설정 읽기 (opsflow-similar-suggest). Query 칸에 고정 텍스트로 붙여 넣습니다.
-- 스위치, 서비스 계정 ID, AI에 보내기 전에 가릴 고객사·회원 이름(mask_customers, mask_members), Jira 링크 주소, 최근에 처리한 신규 이슈(handled, 처리 뒤 지난 분 age_min 포함), 후속 댓글을 남길 연결(followups)을 한 줄로 돌려줍니다.
-- followups: 제안 때 진행 중이던 유사 이슈가 지금 해결됐고, 신규 이슈는 아직 열려 있는 연결
SELECT s.similar_enabled,
       s.similar_comment_enabled,
       s.jira_bot_account_id,
       s.jira_site_url,
       COALESCE((SELECT json_agg(customer_name) FROM alert_route), '[]'::json) AS mask_customers,
       COALESCE((SELECT json_agg(display_name) FROM opsflow_member WHERE display_name <> ''), '[]'::json) AS mask_members,
       COALESCE((SELECT json_object_agg(issue_key, json_build_object('status', status, 'attempts', attempts, 'age_min', floor(extract(epoch FROM now() - updated_at) / 60)))
                 FROM similar_issue_run WHERE updated_at > now() - interval '3 days'), '{}'::json) AS handled,
       COALESCE((SELECT json_agg(json_build_object(
                   'new_issue_key', l.new_issue_key, 'open_issue_key', l.open_issue_key,
                   'summary', oc.summary, 'cause', oc.cause, 'action', oc.action, 'result', oc.result,
                   'record_quality', oc.record_quality, 'resolved_at', oc.resolved_at)
                 ORDER BY l.new_issue_key, l.open_issue_key)
                 FROM similar_issue_link l
                 JOIN similar_issue_card oc ON oc.issue_key = l.open_issue_key AND oc.issue_state = 'resolved'
                 JOIN similar_issue_card nc ON nc.issue_key = l.new_issue_key AND nc.issue_state = 'open'
                 WHERE l.followup_sent_at IS NULL), '[]'::json) AS followups
FROM alert_setting s
WHERE s.id = 1;
