// Code - AI 결과 정리 (opsflow-followup-alert, Run Once for All Items)
// 입력: OCI GenAI - 이슈 분석 결과(On Error: Continue). 순서는 Code - AI 요청 구성과 같습니다.
// 출력: item 하나 { sql, fresh, failed }
//  - fresh: 이번 실행에서 읽은 판단(브리핑에 바로 씀)
//  - 저장(sql)은 댓글까지 읽은 판단만. 댓글을 못 읽었거나 실패한 이슈는 다음 실행에 다시 분석합니다.
const TURNS = ['us', 'customer', 'oracle', 'done_candidate', 'unclear'];
const reqs = $('Code - AI 요청 구성').all().map(i => i.json);
const res = $input.all().map(i => i.json);

const clean = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/[.。]$/, '').slice(0, 120) : '');
const fresh = [];
const failed = [];

reqs.forEach((q, i) => {
  const r = res[i] || {};
  try {
    if (r.error) {
      const msg = r.error.message || r.error.description || r.error;
      throw new Error('GenAI 호출 실패: ' + String(typeof msg === 'string' ? msg : JSON.stringify(msg)));
    }
    const body = r.body ?? r;
    const content = String(body.choices?.[0]?.message?.content ?? '').trim()
      .replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    let d;
    try {
      d = JSON.parse(content);
    } catch (e) {
      throw new Error('AI 응답을 JSON으로 읽지 못했습니다.');
    }
    const statusLine = clean(d.status_line);
    if (!statusLine) throw new Error('AI 응답에 status_line이 없습니다.');
    fresh.push({
      issue_key: q.issue_key,
      issue_updated: q.issue_updated,
      turn: TURNS.includes(d.turn) ? d.turn : 'unclear',
      status_line: statusLine,
      next_action: clean(d.next_action),
      evidence: clean(d.evidence),
      input_truncated: Boolean(q.input_truncated),
      comments_ok: Boolean(q.comments_ok),
      model: String(q.genai_body && q.genai_body.model || ''),
    });
  } catch (e) {
    failed.push({ issue_key: q.issue_key, error: String(e.message || e).slice(0, 200) });
  }
});

const rows = fresh.filter(f => f.comments_ok);
const json = JSON.stringify(rows);
const TAG = '$opsflow$';
if (json.includes(TAG)) throw new Error('AI 결과에 예약된 구분자가 들어 있습니다.');

const sql = [
  `WITH p AS (SELECT ${TAG}${json}${TAG}::jsonb AS j),`,
  'ins AS (',
  '  INSERT INTO ai_issue_insight (issue_key, issue_updated, turn, status_line, next_action, evidence, input_truncated, model, analyzed_at)',
  "  SELECT x->>'issue_key', x->>'issue_updated', x->>'turn', x->>'status_line', x->>'next_action', x->>'evidence',",
  "         (x->>'input_truncated')::boolean, x->>'model', now()",
  '  FROM p, jsonb_array_elements(p.j) x',
  '  ON CONFLICT (issue_key) DO UPDATE SET',
  '    issue_updated = EXCLUDED.issue_updated, turn = EXCLUDED.turn, status_line = EXCLUDED.status_line,',
  '    next_action = EXCLUDED.next_action, evidence = EXCLUDED.evidence,',
  '    input_truncated = EXCLUDED.input_truncated, model = EXCLUDED.model, analyzed_at = now()',
  '  RETURNING 1',
  ')',
  'SELECT count(*)::int AS saved FROM ins;',
].join('\n');

return [{ json: { sql, fresh, failed } }];
