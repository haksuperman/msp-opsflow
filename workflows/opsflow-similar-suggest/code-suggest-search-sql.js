// Code - 후보 검색 SQL (opsflow-similar-suggest, Run Once for All Items)
// 입력: OCI GenAI - 질의 임베딩 결과 하나(On Error: Continue)
// 출력: { sql, queries, failed } 하나, 임베딩이 실패하면 { skip: true, failed } 하나
// 신규 이슈마다 의미가 가까운 카드 30개를 고릅니다. 자기 자신과, 해결됐지만 해결 기록이 부족한(thin) 카드는 뺍니다.
// 진행 중 카드는 넣습니다(같은 증상이 다른 고객사에서 지금 진행 중인지 알리기 위해).
const TOP_K = 30;
const EMBED_DIM = 1024;
const prev = $('Code - 신규 이슈 정리').first().json;
const r = $input.first().json || {};
const body = r.body ?? r;
const vectors = Array.isArray(body.embeddings) ? body.embeddings : null;
const ok = !r.error && vectors && vectors.length === prev.queries.length
  && vectors.every(v => Array.isArray(v) && v.length === EMBED_DIM && v.every(Number.isFinite));

if (!ok) {
  const msg = r.error ? (r.error.message || JSON.stringify(r.error)) : '임베딩 응답의 개수나 차원이 맞지 않음';
  const failed = (prev.failed || []).concat(prev.queries.map(q => ({ issue_key: q.issue_key, attempts: q.attempts, error: '임베딩 실패: ' + String(msg).slice(0, 150) })));
  return [{ json: { skip: true, reason: 'embed_failed', failed } }];
}

const KEY = /^[A-Z][A-Z0-9_]{0,9}-[1-9][0-9]{0,8}$/;
const rows = prev.queries.map((q, i) => {
  if (!KEY.test(q.issue_key)) throw new Error(`이슈 키 형식이 맞지 않습니다: ${q.issue_key}`);
  return `('${q.issue_key}', '[${vectors[i].join(',')}]'::vector)`;
});
const model = String(prev.embed_model).replace(/[^a-z0-9.\-]/gi, '');

const sql = [
  `WITH q(issue_key, emb) AS (VALUES ${rows.join(', ')})`,
  'SELECT q.issue_key AS new_key, c.issue_key AS cand_key, c.customer_option_id, c.summary, c.issue_state, c.request_type,',
  '       c.symptom, c.target, c.error_text, c.trigger_condition, c.cause, c.action, c.result, c.record_quality,',
  '       c.resolved_at, c.distance',
  'FROM q CROSS JOIN LATERAL (',
  '  SELECT x.*, (x.embedding <=> q.emb) AS distance',
  '  FROM similar_issue_card x',
  `  WHERE x.issue_key <> q.issue_key AND x.embed_model = '${model}'`,
  "    AND NOT (x.issue_state = 'resolved' AND x.record_quality = 'thin')",
  '  ORDER BY x.embedding <=> q.emb',
  `  LIMIT ${TOP_K}`,
  ') c',
  'ORDER BY q.issue_key, c.distance;',
].join('\n');

return [{ json: { sql, queries: prev.queries, failed: prev.failed || [] } }];
