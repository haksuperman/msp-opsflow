-- Postgres - 알림 설정 읽기 (opsflow-followup-alert). 매개변수 없음.
SELECT s.enabled, s.ai_enabled, s.jira_site_url, s.jira_bot_account_id,
  COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
  COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays,
  COALESCE((SELECT json_object_agg(l.new_issue_key, json_build_object('at', l.at, 'prev', c.updated_at))
            FROM (SELECT new_issue_key, max(followup_sent_at) AS at FROM similar_issue_link WHERE followup_sent_at IS NOT NULL GROUP BY new_issue_key) l
            JOIN similar_issue_card c ON c.issue_key = l.new_issue_key), '{}'::json) AS bot_touch,
  COALESCE((SELECT json_object_agg(issue_key, updated_at) FROM similar_issue_run
            WHERE status = 'failed' AND attempts >= 4 AND updated_at > now() - interval '7 days'), '{}'::json) AS similar_failed
FROM alert_setting s WHERE s.id = 1;
