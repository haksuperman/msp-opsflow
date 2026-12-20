-- Postgres - 현황 조회 (opsflow-admin-api, Phase 5F.3, 휴무일·회원은 5F.5·5G.4)
-- Credential: opsflow-admin-postgres (DB opsflow, user opsflow_admin). 읽기만 한다.
-- Query Parameters (Expression): {{ [ String($json.headers['x-opsflow-user'] ?? '') ] }}
-- 회원 행이 없어도 한 줄을 돌려준다(member가 null). 접근 여부는 다음 Code 노드가 정한다.
SELECT
  (SELECT json_build_object('login', login, 'role', role, 'display_name', display_name, 'enabled', enabled)
     FROM opsflow_member WHERE login = $1) AS member,
  (SELECT json_build_object('enabled', enabled, 'ai_enabled', ai_enabled, 'check_enabled', check_enabled,
          'jira_site_url', jira_site_url, 'updated_at', updated_at)
     FROM alert_setting WHERE id = 1) AS settings,
  COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name,
          'channel_id', channel_id, 'enabled', enabled, 'owner', owner_slack_user,
          'backup', backup_slack_user, 'updated_at', updated_at) ORDER BY customer_name)
     FROM alert_route), '[]'::json) AS routes,
  COALESCE((SELECT json_agg(r ORDER BY r.started_at DESC) FROM (
       SELECT run_id, started_at, candidates, sent, unmapped, failed, detail
       FROM alert_run ORDER BY started_at DESC LIMIT 10) r), '[]'::json) AS runs,
  COALESCE((SELECT json_agg(customer_option_id)
     FROM alert_message WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date), '[]'::json) AS briefed_today,
  COALESCE((SELECT json_agg(json_build_object('date', holiday::text, 'name', name) ORDER BY holiday)
     FROM alert_holiday WHERE holiday >= (now() AT TIME ZONE 'Asia/Seoul')::date - 7), '[]'::json) AS holidays,
  COALESCE((SELECT json_agg(json_build_object('login', login, 'role', role, 'display_name', display_name,
          'enabled', enabled, 'updated_at', updated_at) ORDER BY enabled DESC, login)
     FROM opsflow_member), '[]'::json) AS members,
  COALESCE((SELECT json_agg(a ORDER BY a.at DESC) FROM (
       SELECT at, actor, action, target, reason
       FROM admin_audit ORDER BY at DESC LIMIT 30) a), '[]'::json) AS audit;
