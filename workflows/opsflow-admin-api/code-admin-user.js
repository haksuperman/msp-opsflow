// Code - 관리자 요청 확인 (opsflow-admin-api)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Webhook - 내 정보 요청 수신 → (이 노드) → Postgres - 관리자 역할 조회
// 로그인 ID는 nginx가 X-OpsFlow-Admin-User 헤더로 넘긴다. 브라우저가 보낸 같은 이름의 헤더는 nginx가 덮어쓴다.
// 형식이 맞지 않으면 login을 빈 문자열로 두고, 다음 Postgres 노드는 아무 행도 찾지 못한다(403).
const headers = $("Webhook - 내 정보 요청 수신").first().json.headers ?? {};
const raw = typeof headers["x-opsflow-admin-user"] === "string" ? headers["x-opsflow-admin-user"].trim() : "";
const login = /^[A-Za-z0-9._@-]{2,64}$/.test(raw) ? raw : "";
return [{ json: { login } }];
