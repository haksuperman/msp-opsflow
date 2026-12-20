// Code - 설정 응답 구성 (opsflow-admin-api, Phase 5F.5·5G.4)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Postgres - 설정 쓰기 (한 행: result, data, audit_id)
// 다음 노드: Respond - 설정 결과 (Response Code는 status_code)
const r = $input.first().json ?? {};
const action = $("Code - 설정 요청 확인").first().json.action;
return [{ json: { status_code: 200, body: { status: "ok", action, result: String(r.result || ""), data: r.data ?? null, audit_id: r.audit_id ?? null } } }];
