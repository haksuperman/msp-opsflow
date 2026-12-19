-- Postgres - 관리자 역할 조회 (opsflow-admin-api)
-- Credential: opsflow-admin-postgres (DB opsflow, user opsflow_admin)
-- Query Parameters (Expression): {{ [ $json.login ] }}
SELECT login, role, display_name, enabled
FROM admin_user
WHERE login = $1;
