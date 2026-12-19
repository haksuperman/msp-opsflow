// Code - 내 정보 응답 구성 (opsflow-admin-api)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Postgres - 회원 역할 조회 (Always Output Data 켬. 행이 없으면 빈 항목 하나)
// 다음 노드: If - 접근 허용 → true: Respond - 내 정보(200), false: Respond - 접근 거부(403)
// 등록되지 않았거나 꺼진 회원은 nginx 로그인에 성공해도 거부한다(AD-04, MB-03).
// can_intake: 접수 웹 사용 가능 여부, can_write: 관리자 페이지에서 설정을 바꿀 수 있는지(5F.4부터 사용).
const login = $("Code - 회원 요청 확인").first().json.login;
const row = $input.first().json ?? {};
const roles = {
  admin: { label: "관리자", can_intake: true, can_write: true },
  operator: { label: "운영자", can_intake: true, can_write: true },
  engineer: { label: "엔지니어", can_intake: true, can_write: false },
  viewer: { label: "조회", can_intake: false, can_write: false },
};

if (!login) {
  return [{ json: { allowed: false, body: { status: "forbidden", reason: "no_login" } } }];
}
if (row.login !== login || !Object.hasOwn(roles, row.role)) {
  return [{ json: { allowed: false, body: { status: "forbidden", reason: "not_registered", login } } }];
}
if (row.enabled !== true) {
  return [{ json: { allowed: false, body: { status: "forbidden", reason: "disabled", login } } }];
}
const r = roles[row.role];
return [{
  json: {
    allowed: true,
    body: {
      status: "ok",
      login,
      role: row.role,
      role_label: r.label,
      display_name: row.display_name || login,
      can_intake: r.can_intake,
      can_write: r.can_write,
    },
  },
}];
