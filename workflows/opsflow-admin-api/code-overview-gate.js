// Code - 현황 접근 확인 (opsflow-admin-api, Phase 5F.3)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Webhook - 현황 요청 수신 → Postgres - 현황 조회 → (이 노드) → If - 현황 접근 허용
// 로그인 ID는 nginx가 X-OpsFlow-User로 넘긴다. 등록되고 켜진 회원이면 역할과 상관없이 읽을 수 있다(조회 역할 포함).
// 거부할 때는 설정·채널 값을 응답에 넣지 않는다.
const headers = $("Webhook - 현황 요청 수신").first().json.headers ?? {};
const raw = typeof headers["x-opsflow-user"] === "string" ? headers["x-opsflow-user"].trim() : "";
const login = /^[A-Za-z0-9._@-]{2,64}$/.test(raw) ? raw : "";
const row = $input.first().json ?? {};
const m = row.member ?? null;
const roles = ["admin", "operator", "engineer", "viewer"];

let reason = "";
if (!login) reason = "no_login";
else if (!m || m.login !== login || !roles.includes(m.role)) reason = "not_registered";
else if (m.enabled !== true) reason = "disabled";

if (reason) {
  return [{ json: { allowed: false, body: { status: "forbidden", reason, ...(login ? { login } : {}) } } }];
}
return [{ json: { allowed: true, login, role: m.role, data: row } }];
