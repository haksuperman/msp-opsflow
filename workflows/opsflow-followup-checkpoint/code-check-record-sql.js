// OpsFlow 업무 중 확인 기록 SQL 구성 (n8n Code 노드 "Code - 확인 기록 SQL 구성", Run Once for All Items)
// 입력: Slack - 확인 답글 전송 결과(On Error: Continue) 또는 If - 보낼 메시지 있음의 false 쪽(skip 항목)
// Slack Web API는 실패해도 HTTP 200에 { ok: false, error }를 돌려주므로 ok까지 확인합니다.
// 보낸 줄만 alert_sent에 남기므로, 실패하거나 10줄을 넘어 못 보낸 줄은 다음 확인 때 다시 보냅니다.
const targets = $('Code - 확인 대상 계산').all().map(i => i.json);
const run = targets[0].run;
const results = $input.all().map(i => i.json);

const sentRecords = [];
const failed = [];
const replies = [];
if (!targets[0].skip) {
  targets.forEach((t, i) => {
    const r = results[i] || {};
    const body = r.body && typeof r.body === 'object' ? r.body : r;
    if (r.error || body.ok !== true) {
      const msg = body.error || (r.error && r.error.message) || r.error || 'unknown';
      failed.push({ customer: t.customer_name, error: String(typeof msg === 'string' ? msg : JSON.stringify(msg)).slice(0, 300) });
    } else {
      sentRecords.push(...t.records);
      replies.push({ customer: t.customer_name, thread: Boolean(t.slack_body.thread_ts), lines: t.records.length });
    }
  });
}

const payload = {
  records: sentRecords,
  candidates: run.candidates,
  failed: failed.length,
  detail: { ...run, failed, replies, skip_reason: targets[0].skip ? targets[0].reason || null : null },
};
const json = JSON.stringify(payload);
const TAG = '$opsflow$';
if (json.includes(TAG)) throw new Error('기록 데이터에 예약된 구분자가 들어 있습니다.');

const sql = [
  `WITH p AS (SELECT ${TAG}${json}${TAG}::jsonb AS j),`,
  'r AS (',
  '  INSERT INTO alert_run (candidates, sent, unmapped, failed, detail)',
  "  SELECT (j->>'candidates')::int, jsonb_array_length(j->'records'), 0, (j->>'failed')::int, j->'detail' FROM p",
  '  RETURNING run_id, candidates, sent, unmapped, failed',
  '),',
  's AS (',
  '  INSERT INTO alert_sent (run_id, issue_key, rule, basis)',
  "  SELECT r.run_id, x->>'issue_key', x->>'rule', x->>'basis' FROM r, p, jsonb_array_elements(p.j->'records') x",
  '  RETURNING 1',
  ')',
  'SELECT r.*, (SELECT count(*) FROM s) AS history_rows FROM r;',
].join('\n');

return [{ json: { sql, failed } }];
