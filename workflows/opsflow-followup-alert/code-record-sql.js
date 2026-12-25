// OpsFlow 후속 알림 기록 SQL 구성 (n8n Code 노드, Run Once for All Items)
// 입력: Slack - 알림 전송 결과(On Error: Continue) 또는 IF의 false 쪽(skip 항목)
const targets = $('Code - 알림 대상 계산').all().map(i => i.json);
const run = targets[0].run;
const results = $input.all().map(i => i.json);

const sentRecords = [];
// 업무 중 확인(Phase 5C)이 스레드 답글을 달 수 있게 고객사별 브리핑 메시지 ts를 남김
const messages = [];
const failed = [];
if (!targets[0].skip) {
  targets.forEach((t, i) => {
    const r = results[i] || {};
    if (r.error || r.ok === false) {
      const msg = r.error && r.error.message ? r.error.message : (r.error || 'unknown');
      failed.push({ customer: t.customer_name, error: String(msg).slice(0, 300) });
    } else {
      sentRecords.push(...t.records);
      const ts = r.ts || (r.message && r.message.ts);
      if (t.option_id && ts && /^\d+\.\d+$/.test(String(ts))) {
        messages.push({ option_id: String(t.option_id), channel_id: String(r.channel || t.channel_id), ts: String(ts) });
      }
    }
  });
}

const payload = {
  records: sentRecords,
  messages,
  candidates: run.candidates,
  unmapped: run.unmapped_count,
  failed: failed.length,
  detail: { today: run.today, unmapped: run.unmapped, failed, ai: run.ai || { enabled: false } },
};
const json = JSON.stringify(payload);
const TAG = '$opsflow$';
if (json.includes(TAG)) throw new Error('기록 데이터에 예약된 구분자가 들어 있습니다.');

const sql = [
  `WITH p AS (SELECT ${TAG}${json}${TAG}::jsonb AS j),`,
  'r AS (',
  '  INSERT INTO alert_run (candidates, sent, unmapped, failed, detail)',
  "  SELECT (j->>'candidates')::int, jsonb_array_length(j->'records'), (j->>'unmapped')::int, (j->>'failed')::int, j->'detail' FROM p",
  '  RETURNING run_id, candidates, sent, unmapped, failed',
  '),',
  's AS (',
  '  INSERT INTO alert_sent (run_id, issue_key, rule, basis)',
  "  SELECT r.run_id, x->>'issue_key', x->>'rule', x->>'basis' FROM r, p, jsonb_array_elements(p.j->'records') x",
  '  RETURNING 1',
  '),',
  'm AS (',
  '  INSERT INTO alert_message (day, customer_option_id, channel_id, ts, run_id)',
  "  SELECT (p.j->'detail'->>'today')::date, x->>'option_id', x->>'channel_id', x->>'ts', r.run_id FROM r, p, jsonb_array_elements(p.j->'messages') x",
  '  ON CONFLICT (day, customer_option_id) DO UPDATE SET channel_id = EXCLUDED.channel_id, ts = EXCLUDED.ts, run_id = EXCLUDED.run_id, created_at = now()',
  '  RETURNING 1',
  ')',
  'SELECT r.*, (SELECT count(*) FROM s) AS history_rows, (SELECT count(*) FROM m) AS message_rows FROM r;',
].join('\n');

return [{ json: { sql, failed } }];
