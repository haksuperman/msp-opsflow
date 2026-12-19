// Code - 수정 응답 구성 (opsflow-admin-api, Phase 5F.4)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Postgres - 연결 쓰기 (한 행: result, route, audit_id, slack_error)
// 다음 노드: Respond - 수정 결과 (Response Code는 status_code)
const r = $input.first().json ?? {};
const HINTS = {
  not_in_channel: "봇이 채널에 없습니다. 그 채널에서 /invite @OpsFlow 를 실행한 뒤 다시 보내세요.",
  channel_not_found: "채널을 찾지 못했습니다. 채널 ID(C로 시작)를 다시 복사하세요. 비공개 채널이면 봇을 먼저 초대해야 합니다.",
  is_archived: "보관된 채널입니다. 다른 채널을 쓰세요.",
  invalid_auth: "Slack 봇 토큰이 올바르지 않습니다. n8n 자격 증명 opsflow-followup-slack-bot을 확인하세요.",
  missing_scope: "Slack 앱에 chat:write 권한이 없습니다.",
  ratelimited: "Slack이 잠시 요청을 막았습니다. 1분 뒤 다시 보내세요.",
};
if (r.result === "not_found") {
  return [{ json: { status_code: 404, body: { status: "invalid", reason: "not_found" } } }];
}
const body = { status: "ok", result: String(r.result || ""), audit_id: r.audit_id ?? null };
if (r.route) body.route = r.route;
if (r.result === "tested") {
  body.slack = r.slack_error
    ? { ok: false, error: r.slack_error, hint: HINTS[r.slack_error] || "Slack이 메시지를 받지 않았습니다. n8n Executions에서 Slack - 테스트 메시지를 확인하세요." }
    : { ok: true };
}
return [{ json: { status_code: 200, body } }];
