-- Postgres - 알림 설정 읽기 (opsflow-followup-checkpoint). 매개변수 없음.
SELECT s.check_enabled, s.ai_enabled, s.jira_site_url, s.jira_bot_account_id,
  COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name, 'channel_id', channel_id, 'owner', owner_slack_user, 'backup', backup_slack_user)) FROM alert_route WHERE enabled), '[]'::json) AS routes,
  COALESCE((SELECT json_agg(to_char(holiday, 'YYYY-MM-DD')) FROM alert_holiday), '[]'::json) AS holidays,
  COALESCE((SELECT json_object_agg(customer_option_id, json_build_object('channel_id', channel_id, 'ts', ts)) FROM alert_message WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date), '{}'::json) AS briefings,
  COALESCE((SELECT json_agg(DISTINCT issue_key || '|' || rule || '|' || basis) FROM alert_sent WHERE rule IN ('unassigned_2h', 'no_first_record', 'record_gap', 'promise_overdue', 'done_candidate') AND sent_at > now() - interval '180 days'), '[]'::json) AS sent
FROM alert_setting s WHERE s.id = 1;
