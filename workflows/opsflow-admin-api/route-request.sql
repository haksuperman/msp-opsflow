-- Postgres - 수정 요청자 조회 (opsflow-admin-api, Phase 5F.4)
-- Credential: opsflow-admin-postgres (opsflow_admin), Operation: Execute Query
-- Query Parameters (Expression):
--   {{ [ String($json.headers['x-opsflow-user'] ?? ''), String($json.body?.option_id ?? '') ] }}
-- 늘 한 행을 돌려준다. 회원이나 경로가 없으면 그 칸이 null이다.
SELECT
  (SELECT json_build_object('login', login, 'role', role, 'enabled', enabled)
     FROM opsflow_member WHERE login = $1) AS member,
  (SELECT to_jsonb(r) - 'updated_at' FROM alert_route r WHERE customer_option_id = $2) AS route;
