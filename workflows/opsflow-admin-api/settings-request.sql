-- Postgres - 설정 요청자 조회 (opsflow-admin-api, Phase 5F.5)
-- Credential: opsflow-admin-postgres (opsflow_admin), Operation: Execute Query
-- Query Parameters (Expression):
--   {{ [ String($json.headers['x-opsflow-user'] ?? ''), String($json.body?.login ?? ''), String($json.body?.date ?? '') ] }}
-- 늘 한 행을 돌려준다. 요청자·대상 회원·휴무일이 없으면 그 칸이 null이다.
SELECT
  (SELECT json_build_object('login', login, 'role', role, 'enabled', enabled)
     FROM opsflow_member WHERE login = $1) AS member,
  (SELECT to_jsonb(s) - 'id' - 'updated_at' FROM alert_setting s WHERE id = 1) AS settings,
  (SELECT to_jsonb(m) - 'created_at' - 'updated_at' FROM opsflow_member m WHERE login = $2) AS target,
  (SELECT count(*) FROM opsflow_member WHERE role = 'admin' AND enabled) AS admin_count,
  (SELECT json_build_object('date', holiday::text, 'name', name) FROM alert_holiday WHERE holiday::text = $3) AS holiday;
