// OpsFlow 후속 알림 기록 SQL 구성 (n8n Code 노드, Run Once for All Items)
// 입력: Slack - 알림 전송 결과(On Error: Continue) 또는 IF의 false 쪽(skip 항목)
const targets = $('Code - 알림 대상 계산').all().map(i => i.json);
const run = targets[0].run;
const results = $input.all().map(i => i.json);

const sentRecords = [];
const failed = [];
if (!targets[0].skip) {
  targets.forEach((t, i) => {
    const r = results[i] || {};
    if (r.error || r.ok === false) {
      const msg = r.error && r.error.message ? r.error.message : (r.error || 'unknown');
      failed.push({ customer: t.customer_name, error: String(msg).slice(0, 300) });
    } else {
      sentRecords.push(...t.records);
    }
  });
}

const payload = {
  records: sentRecords,
  candidates: run.candidates,
  unmapped: run.unmapped_count,
  failed: failed.length,
  detail: { today: run.today, unmapped: run.unmapped, failed },
};
const json = JSON.stringify(payload);
const TAG = '$opsflow$';
if (json.includes(TAG)) throw new Error('기록 데이터에 예약된 구분자가 들어 있습니다.');

const sql = [
  `WITH p AS (SELECT ${TAG}${json}${TAG}::jsonb AS j),`,
  'ins AS (',
  '  INSERT INTO alert_sent (issue_key, rule, basis)',
  "  SELECT r->>'issue_key', r->>'rule', r->>'basis' FROM p, jsonb_array_elements(p.j->'records') r",
  '  ON CONFLICT DO NOTHING RETURNING 1',
  ')',
  'INSERT INTO alert_run (candidates, sent, unmapped, failed, detail)',
  "SELECT (j->>'candidates')::int, (SELECT count(*) FROM ins), (j->>'unmapped')::int, (j->>'failed')::int, j->'detail' FROM p",
  'RETURNING run_id, candidates, sent, unmapped, failed;',
].join('\n');

return [{ json: { sql, failed } }];
