// Code - 카드 저장 SQL (opsflow-similar-card, Run Once for All Items)
// 입력: OCI GenAI - 카드 임베딩 결과(On Error: Continue), 또는 앞의 If 노드들의 false 쪽(건너뜀)
// 출력: { sql, saved, failed, next_since } 하나
// 이어서 읽을 위치(since):
//  - 이번에 못 만든 이슈가 있으면 그중 가장 이른 updated에 둠(다음 실행에서 다시 읽음, 만든 카드는 지문이 같아 건너뜀)
//  - 아니면 이번에 읽은 이슈 중 가장 늦은 updated
//  - 한 페이지(50건)가 모두 같은 분이면 같은 자리를 계속 읽지 않도록 1분 뒤로
const EMBED_DIM = 1024;
const ran = name => { try { return $(name).isExecuted; } catch (e) { return false; } };

const setting = $('Postgres - 카드 설정 읽기').first().json;
const cands = ran('Code - 카드 후보 정리') ? $('Code - 카드 후보 정리').all().map(i => i.json).filter(c => !c.skip) : [];
let failed = [];
if (ran('Code - 카드 요청 구성')) failed = failed.concat($('Code - 카드 요청 구성').first().json.failed || []);

let cards = [];
let embedModel = '';
if (ran('Code - 카드 결과 정리')) {
  const result = $('Code - 카드 결과 정리').first().json;
  failed = (result.failed || failed);
  if (!result.skip && ran('OCI GenAI - 카드 임베딩')) {
    const r = $input.first().json || {};
    const body = r.body ?? r;
    const vectors = Array.isArray(body.embeddings) ? body.embeddings : null;
    const ok = !r.error && vectors && vectors.length === result.cards.length
      && vectors.every(v => Array.isArray(v) && v.length === EMBED_DIM && v.every(Number.isFinite));
    if (ok) {
      cards = result.cards.map((c, i) => ({ ...c, embedding: vectors[i] }));
      embedModel = result.embed_model;
    } else {
      const msg = r.error ? (r.error.message || JSON.stringify(r.error)) : '임베딩 응답의 개수나 차원이 맞지 않음';
      failed = failed.concat(result.cards.map(c => ({ issue_key: c.issue_key, updated: c.updated, error: '임베딩 실패: ' + String(msg).slice(0, 150) })));
    }
  }
}

// 다음 위치
const prev = new Date(setting.since);
let next = prev;
if (failed.length) {
  const earliest = failed.map(f => new Date(f.updated)).filter(d => !isNaN(d)).sort((a, b) => a - b)[0];
  if (earliest && earliest > prev) next = earliest;
} else if (cands.length) {
  const latest = cands.map(c => new Date(c.updated)).sort((a, b) => b - a)[0];
  const minute = d => Math.floor(d.getTime() / 60000);
  if (cands[0].page_full && minute(latest) <= minute(prev)) next = new Date((minute(prev) + 1) * 60000);
  else if (latest > prev) next = latest;
}

const payload = cards.map(c => ({
  issue_key: c.issue_key, customer_option_id: c.customer_option_id, summary: c.summary, issue_state: c.issue_state,
  request_type: c.request_type, symptom: c.symptom, target: c.target, error_text: c.error_text,
  trigger_condition: c.trigger_condition, purpose: c.purpose, process: c.process, cause: c.cause, action: c.action, result: c.result,
  record_quality: c.record_quality, created: c.created, resolved: c.resolved, source_hash: c.source_hash,
  embedding: c.embedding, embed_model: embedModel, card_model: c.card_model,
}));
const json = JSON.stringify(payload);
const TAG = '$opsflow$';
if (json.includes(TAG)) throw new Error('카드에 예약된 구분자가 들어 있습니다.');

const sql = [
  `WITH p AS (SELECT ${TAG}${json}${TAG}::jsonb AS j),`,
  'ins AS (',
  '  INSERT INTO similar_issue_card (issue_key, customer_option_id, summary, issue_state, request_type, symptom, target,',
  '    error_text, trigger_condition, purpose, process, cause, action, result, record_quality, created_at, resolved_at, source_hash,',
  '    embedding, embed_model, card_model, updated_at)',
  "  SELECT x->>'issue_key', x->>'customer_option_id', x->>'summary', x->>'issue_state', x->>'request_type',",
  "    x->>'symptom', x->>'target', x->>'error_text', x->>'trigger_condition', COALESCE(x->>'purpose', ''), COALESCE(x->>'process', ''), x->>'cause', x->>'action', x->>'result',",
  "    x->>'record_quality', (x->>'created')::timestamptz, (x->>'resolved')::timestamptz, x->>'source_hash',",
  "    (x->>'embedding')::vector, x->>'embed_model', x->>'card_model', now()",
  '  FROM p, jsonb_array_elements(p.j) x',
  '  ON CONFLICT (issue_key) DO UPDATE SET',
  '    customer_option_id = EXCLUDED.customer_option_id, summary = EXCLUDED.summary, issue_state = EXCLUDED.issue_state,',
  '    request_type = EXCLUDED.request_type, symptom = EXCLUDED.symptom, target = EXCLUDED.target,',
  '    error_text = EXCLUDED.error_text, trigger_condition = EXCLUDED.trigger_condition, purpose = EXCLUDED.purpose,',
  '    process = EXCLUDED.process, cause = EXCLUDED.cause,',
  '    action = EXCLUDED.action, result = EXCLUDED.result, record_quality = EXCLUDED.record_quality,',
  '    created_at = EXCLUDED.created_at, resolved_at = EXCLUDED.resolved_at, source_hash = EXCLUDED.source_hash,',
  '    embedding = EXCLUDED.embedding, embed_model = EXCLUDED.embed_model, card_model = EXCLUDED.card_model, updated_at = now()',
  '  RETURNING 1',
  '),',
  `cur AS (UPDATE similar_card_cursor SET since = '${next.toISOString()}'::timestamptz, updated_at = now() WHERE id = 1 RETURNING since)`,
  'SELECT (SELECT count(*)::int FROM ins) AS saved, (SELECT since FROM cur) AS next_since;',
].join('\n');

return [{ json: { sql, saved: cards.length, failed, next_since: next.toISOString() } }];
