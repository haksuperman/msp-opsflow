// Code - 1차 결과 정리 (opsflow-similar-suggest, Run Once for All Items)
// 입력: OCI GenAI - 1차 비교 결과(On Error: Continue). 순서는 Code - 1차 비교 요청과 같습니다.
// 출력: 원본을 다시 읽을 (신규 이슈, 후보) 쌍마다 { issue_key, cand_key, ... }, 하나도 없으면 { skip: true, failed, no_match } 하나
// AI가 목록에 없는 id를 내거나 등급이 맞지 않으면 버립니다.
const MAX_MATCH = 5;
const GRADES = ['same', 'related'];
const FIELDS = ['target', 'purpose', 'symptom', 'error', 'trigger', 'type'];
const reqs = $('Code - 1차 비교 요청').all().map(i => i.json);
const res = $input.all().map(i => i.json);
let failed = (reqs[0] && reqs[0].failed) || [];
let noMatch = (reqs[0] && reqs[0].no_match) || [];

const out = [];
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
    try { d = JSON.parse(content); } catch (e) { throw new Error('AI 응답을 JSON으로 읽지 못했습니다.'); }
    if (!Array.isArray(d.matches)) throw new Error('AI 응답에 matches가 없습니다.');
    const seen = new Set();
    const picks = [];
    for (const m of d.matches) {
      const c = q.cands.find(x => x.id === String(m && m.id));
      if (!c || seen.has(c.id) || !GRADES.includes(m.grade)) continue;
      seen.add(c.id);
      picks.push({ ...c, grade1: m.grade, matched1: (Array.isArray(m.matched) ? m.matched : []).filter(v => FIELDS.includes(v)) });
      if (picks.length >= MAX_MATCH) break;
    }
    if (!picks.length) { noMatch.push({ issue_key: q.issue_key, attempts: q.query.attempts }); return; }
    picks.forEach(p => out.push({ issue_key: q.issue_key, cand_key: p.issue_key, cand: p, query: q.query }));
  } catch (e) {
    failed.push({ issue_key: q.issue_key, attempts: q.query.attempts, error: String(e.message || e).slice(0, 200) });
  }
});

if (!out.length) {
  return [{ json: { skip: true, reason: 'no_match', failed, no_match: noMatch } }];
}
out[0].failed = failed;
out[0].no_match = noMatch;
return out.map(json => ({ json }));
