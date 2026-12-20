// 읽기 쿼리. 모두 한 행을 돌려준다(없는 값은 null). 관리자 API 계정 opsflow_admin으로 실행한다.
"use strict";

// $1 로그인 ID
const MEMBER = `SELECT (SELECT json_build_object('login', login, 'role', role, 'display_name', display_name, 'enabled', enabled)
  FROM opsflow_member WHERE login = $1) AS member`;

// $1 로그인 ID. 회원, 스위치, 고객사 경로, 오늘 브리핑한 고객사, 휴무일, 회원 목록, 변경 기록 30건.
const OVERVIEW = `SELECT
  (SELECT json_build_object('login', login, 'role', role, 'display_name', display_name, 'enabled', enabled)
     FROM opsflow_member WHERE login = $1) AS member,
  (SELECT json_build_object('enabled', enabled, 'ai_enabled', ai_enabled, 'check_enabled', check_enabled,
          'jira_site_url', jira_site_url, 'updated_at', updated_at)
     FROM alert_setting WHERE id = 1) AS settings,
  COALESCE((SELECT json_agg(json_build_object('option_id', customer_option_id, 'name', customer_name,
          'channel_id', channel_id, 'enabled', enabled, 'owner', owner_slack_user,
          'backup', backup_slack_user, 'updated_at', updated_at) ORDER BY customer_name)
     FROM alert_route), '[]'::json) AS routes,
  COALESCE((SELECT json_agg(customer_option_id)
     FROM alert_message WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date), '[]'::json) AS briefed_today,
  COALESCE((SELECT json_agg(json_build_object('date', holiday::text, 'name', name) ORDER BY holiday)
     FROM alert_holiday WHERE holiday >= (now() AT TIME ZONE 'Asia/Seoul')::date - 7), '[]'::json) AS holidays,
  COALESCE((SELECT json_agg(json_build_object('login', login, 'role', role, 'display_name', display_name,
          'enabled', enabled, 'updated_at', updated_at) ORDER BY enabled DESC, login)
     FROM opsflow_member), '[]'::json) AS members,
  COALESCE((SELECT json_agg(a ORDER BY a.at DESC) FROM (
       SELECT at, actor, action, target, reason
       FROM admin_audit ORDER BY at DESC LIMIT 30) a), '[]'::json) AS audit`;

// $1 로그인 ID, $2 고객사 선택지 ID
const ROUTE_REQUEST = `SELECT
  (SELECT json_build_object('login', login, 'role', role, 'enabled', enabled)
     FROM opsflow_member WHERE login = $1) AS member,
  (SELECT to_jsonb(r) - 'updated_at' FROM alert_route r WHERE customer_option_id = $2) AS route`;

// $1 로그인 ID, $2 대상 회원 로그인, $3 휴무일 날짜(YYYY-MM-DD)
const SETTINGS_REQUEST = `SELECT
  (SELECT json_build_object('login', login, 'role', role, 'enabled', enabled)
     FROM opsflow_member WHERE login = $1) AS member,
  (SELECT to_jsonb(s) - 'id' - 'updated_at' FROM alert_setting s WHERE id = 1) AS settings,
  (SELECT to_jsonb(m) - 'created_at' - 'updated_at' FROM opsflow_member m WHERE login = $2) AS target,
  (SELECT count(*) FROM opsflow_member WHERE role = 'admin' AND enabled) AS admin_count,
  (SELECT json_build_object('date', holiday::text, 'name', name) FROM alert_holiday WHERE holiday::text = $3) AS holiday`;

// $1 로그인 ID, $2 JSM 요청 번호. 회원, Jira 사이트 주소, 이미 등록한 JSM 요청인지.
const JSM_REQUEST = `SELECT
  (SELECT json_build_object('login', login, 'role', role, 'display_name', display_name, 'enabled', enabled)
     FROM opsflow_member WHERE login = $1) AS member,
  (SELECT jira_site_url FROM alert_setting WHERE id = 1) AS site,
  (SELECT json_build_object('jira_key', jira_key, 'intake_id', intake_id) FROM jsm_request WHERE jsm_key = $2) AS seen`;

// 목록에 나온 JSM 요청 중 이미 등록한 것
const JSM_SEEN = `SELECT COALESCE(json_agg(json_build_object('jsm_key', jsm_key, 'jira_key', jira_key)), '[]'::json) AS seen
  FROM jsm_request WHERE jsm_key = ANY($1::text[])`;

module.exports = { MEMBER, OVERVIEW, ROUTE_REQUEST, SETTINGS_REQUEST, JSM_REQUEST, JSM_SEEN };
