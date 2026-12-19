// Code - 내 정보 응답 구성 (opsflow-admin-api)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Postgres - 관리자 역할 조회 (Always Output Data 켬. 행이 없으면 빈 항목 하나)
// 다음 노드: If - 접근 허용 → true: Respond - 내 정보(200), false: Respond - 접근 거부(403)
// 등록되지 않았거나 꺼진 계정은 nginx 로그인에 성공해도 거부한다(AD-04).
const login = $("Code - 관리자 요청 확인").first().json.login;
const row = $input.first().json ?? {};
const roles = { admin: "관리자", operator: "운영자", viewer: "조회" };

if (!login) {
  return [{ json: { allowed: false, body: { status: "forbidden", reason: "no_login" } } }];
}
if (row.login !== login || !Object.hasOwn(roles, row.role)) {
  return [{ json: { allowed: false, body: { status: "forbidden", reason: "not_registered", login } } }];
}
if (row.enabled !== true) {
  return [{ json: { allowed: false, body: { status: "forbidden", reason: "disabled", login } } }];
}
return [{
  json: {
    allowed: true,
    body: {
      status: "ok",
      login,
      role: row.role,
      role_label: roles[row.role],
      display_name: row.display_name || login,
    },
  },
}];
