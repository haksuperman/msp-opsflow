// Code - 후보 검색 SQL (opsflow-similar-suggest, Run Once for All Items)
// 입력: OCI GenAI - 질의 임베딩 결과 하나(On Error: Continue)
// 출력: { sql, queries, failed } 하나, 임베딩이 실패하면 { skip: true, failed } 하나
// 신규 이슈마다 의미가 가까운 카드 30개를 고릅니다. 자기 자신과, 해결됐지만 해결 기록이 부족한(thin) 카드는 뺍니다.
// 진행 중 카드는 넣습니다(같은 증상이 다른 고객사에서 지금 진행 중인지 알리기 위해).
// 두 갈래로 찾습니다: 의미가 가까운 카드 30개에 더해, 오류 코드가 같은 카드를 최대 5개 더합니다.
// 의미 검색은 문장 전체가 비슷해야 가깝게 나와서, 같은 오류 코드를 가진 짧은 이슈를 놓칠 수 있기 때문입니다.
// 신규 이슈의 임시 카드도 바로 저장하고 후보에 넣습니다. 카드 워크플로(30분)를 기다리지 않고,
//  - 같은 실행에서 함께 처리하는 신규 이슈끼리 서로 찾고,
//  - 다음 실행의 신규 이슈가 이 이슈를 바로 찾습니다.
// 임시 카드는 원인·조치가 비어 있고(record_quality thin, source_hash ''), 카드 워크플로가 다음 실행에서 정식 카드로 바꿉니다.
const TOP_K = 30;
const ERR_K = 5;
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
const meta = JSON.stringify(prev.queries.map(q => ({
  issue_key: q.issue_key, customer_option_id: q.customer_option_id == null ? null : String(q.customer_option_id),
  summary: String(q.summary || '').slice(0, 300), request_type: q.request_type, target: q.target, symptom: q.symptom,
  error_text: q.error_text, trigger_condition: q.trigger_condition, purpose: q.purpose || '', process: q.process || '',
})));
const TAG = '$opsflow$';
if (meta.includes(TAG)) throw new Error('신규 이슈 내용에 예약된 구분자가 들어 있습니다.');
const COLS = 'issue_key, customer_option_id, summary, issue_state, request_type, symptom, target, error_text, trigger_condition, purpose, process, cause, action, result, record_quality, resolved_at';
const X = COLS.split(', ').map(c => 'x.' + c).join(', ');

const sql = [
  `WITH p AS (SELECT ${TAG}${meta}${TAG}::jsonb AS j),`,
  `v(issue_key, emb) AS (VALUES ${rows.join(', ')}),`,
  'q AS (',
  '  SELECT m.*, v.emb FROM p CROSS JOIN LATERAL jsonb_to_recordset(p.j) AS m(issue_key text, customer_option_id text, summary text,',
  '    request_type text, target text, symptom text, error_text text, trigger_condition text, purpose text, process text)',
  '  JOIN v ON v.issue_key = m.issue_key),',
  // 임시 카드: 카드가 아직 없는 신규 이슈만 저장(이미 있는 카드는 건드리지 않음)
  'seed AS (',
  '  INSERT INTO similar_issue_card (issue_key, customer_option_id, summary, issue_state, request_type, symptom, target, error_text,',
  '    trigger_condition, purpose, process, record_quality, created_at, source_hash, embedding, embed_model, card_model)',
  `  SELECT issue_key, customer_option_id, summary, 'open', request_type, symptom, target, error_text, trigger_condition, purpose, process, 'thin', now(), '', emb, '${model}', 'provisional'`,
  '  FROM q ON CONFLICT (issue_key) DO NOTHING',
  '  RETURNING 1)',
  'SELECT q.issue_key AS new_key, c.issue_key AS cand_key, c.customer_option_id, c.summary, c.issue_state, c.request_type,',
  '       c.symptom, c.target, c.error_text, c.trigger_condition, c.purpose, c.process, c.cause, c.action, c.result, c.record_quality,',
  '       c.resolved_at, c.distance',
  'FROM q CROSS JOIN LATERAL (',
  '  SELECT * FROM (',
  `    (SELECT ${X}, (x.embedding <=> q.emb) AS distance`,
  '     FROM similar_issue_card x',
  `     WHERE x.issue_key <> q.issue_key AND x.embed_model = '${model}'`,
  "       AND NOT (x.issue_state = 'resolved' AND x.record_quality = 'thin')",
  '     ORDER BY x.embedding <=> q.emb',
  `     LIMIT ${TOP_K})`,
  '    UNION',
  // 오류 코드가 같은 카드(대소문자·공백 무시). 의미 검색 30개에 이미 있으면 UNION이 겹친 줄을 지웁니다.
  `    (SELECT ${X}, (x.embedding <=> q.emb) AS distance`,
  '     FROM similar_issue_card x',
  `     WHERE x.issue_key <> q.issue_key AND x.embed_model = '${model}' AND length(btrim(q.error_text)) >= 4`,
  "       AND lower(regexp_replace(x.error_text, '\\s+', '', 'g')) = lower(regexp_replace(q.error_text, '\\s+', '', 'g'))",
  "       AND NOT (x.issue_state = 'resolved' AND x.record_quality = 'thin')",
  '     ORDER BY x.embedding <=> q.emb',
  `     LIMIT ${ERR_K})`,
  '    UNION ALL',
  // 같은 실행의 다른 신규 이슈 중 아직 카드가 없던 것(위 저장은 이 조회에서 아직 보이지 않음)
  "    (SELECT o.issue_key, o.customer_option_id, o.summary, 'open', o.request_type, o.symptom, o.target, o.error_text,",
  "            o.trigger_condition, o.purpose, o.process, '', '', '', 'thin', NULL::timestamptz, (o.emb <=> q.emb)",
  '     FROM q o',
  '     WHERE o.issue_key <> q.issue_key AND NOT EXISTS (SELECT 1 FROM similar_issue_card y WHERE y.issue_key = o.issue_key))',
  '  ) u',
  '  ORDER BY u.distance',
  `  LIMIT ${TOP_K + ERR_K}`,
  ') c',
  'ORDER BY q.issue_key, c.distance;',
].join('\n');

return [{ json: { sql, queries: prev.queries, failed: prev.failed || [] } }];
