// Code - 테스트 결과 기록 (opsflow-admin-api, Phase 5F.4)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Slack - 테스트 메시지 (Settings → On Error: Continue (regular output))
// 다음 노드: Postgres - 연결 쓰기 (이 노드가 만든 SQL로 admin_audit에 route.test를 남긴다)
// 테스트 메시지는 설정을 바꾸지 않지만, 누가 어느 채널로 보냈는지 기록한다.
const req = $("Code - 수정 요청 확인").first().json;
const r = $input.first().json ?? {};
let error = "";
if (r.error || r.ok === false) {
  const e = r.error && typeof r.error === "object" ? (r.error.message || r.error.description || "") : (r.error || "");
  const known = String(e).match(/not_in_channel|channel_not_found|is_archived|invalid_auth|missing_scope|ratelimited/);
  error = known ? known[0] : String(e || "unknown").slice(0, 200);
}
const p = {
  actor: req.login,
  target: req.target,
  after: { channel_id: req.test.channel_id, owner: req.test.owner, backup: req.test.backup, ok: !error, error },
};
const json = JSON.stringify(p);
const TAG = "$opsflow$";
if (json.includes(TAG)) throw new Error("기록 데이터에 예약된 구분자가 들어 있습니다.");
const sql = `WITH p AS (SELECT ${TAG}${json}${TAG}::jsonb AS j),
au AS (
  INSERT INTO admin_audit (actor, action, target, before, after, reason)
  SELECT j->>'actor', 'route.test', j->>'target', NULL, j->'after', '' FROM p RETURNING id)
SELECT 'tested' AS result, NULL::jsonb AS route, (SELECT id FROM au) AS audit_id, NULLIF(p.j->'after'->>'error', '') AS slack_error FROM p;`;
return [{ json: { sql } }];
