// Code - 신규 이슈 정리 (opsflow-similar-suggest, Run Once for All Items)
// 입력: OCI GenAI - 신규 이슈 분석 결과(On Error: Continue). 순서는 Code - 제안 대상 고르기와 같습니다.
// 출력: { queries, failed, embed_body } 하나, 정리된 이슈가 없으면 { skip: true, failed } 하나
// embed_body에는 compartmentId가 없습니다. OCI GenAI - 질의 임베딩 노드의 Body Expression에서 붙입니다.
const EMBED_MODEL = 'cohere.embed-v4.0'; // opsflow-similar-card의 Code - 카드 결과 정리와 같아야 함
const EMBED_DIM = 1024;
const TYPES = ['incident', 'question', 'task', 'unclear'];
const TYPE_LABEL = { incident: '장애', question: '문의', task: '작업 요청', unclear: '분류 불명' };

const reqs = $('Code - 제안 대상 고르기').all().map(i => i.json);
const res = $input.all().map(i => i.json);
const clean = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/[.。]$/, '').slice(0, n) : '');

const queries = [];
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
    try { d = JSON.parse(content); } catch (e) { throw new Error('AI 응답을 JSON으로 읽지 못했습니다.'); }
    const symptom = clean(d.symptom, 120);
    if (!symptom) throw new Error('AI 응답에 symptom이 없습니다.');
    const card = {
      issue_key: q.issue_key,
      summary: q.summary,
      description: q.description,
      customer_option_id: q.customer_option_id,
      attempts: q.attempts,
      request_type: TYPES.includes(d.request_type) ? d.request_type : 'unclear',
      target: clean(d.target, 80),
      purpose: clean(d.purpose, 80),
      symptom,
      error_text: clean(d.error_text, 120),
      trigger_condition: clean(d.trigger_condition, 120),
      process: clean(d.process, 200),
      comments: q.comments || [],
    };
    card.embed_text = [
      `[${TYPE_LABEL[card.request_type]}] ${card.summary}`,
      `대상: ${card.target}`,
      card.purpose ? `목적: ${card.purpose}` : '',
      `증상: ${card.symptom}`,
      card.error_text ? `오류: ${card.error_text}` : '',
      card.trigger_condition ? `계기: ${card.trigger_condition}` : '',
      card.process ? `흐름: ${card.process}` : '',
    ].filter(Boolean).join('\n');
    queries.push(card);
  } catch (e) {
    failed.push({ issue_key: q.issue_key, attempts: q.attempts, error: String(e.message || e).slice(0, 200) });
  }
});

if (!queries.length) {
  return [{ json: { skip: true, reason: 'no_queries', failed } }];
}

return [{
  json: {
    queries,
    failed,
    embed_model: EMBED_MODEL,
    embed_body: {
      inputs: queries.map(q => q.embed_text),
      servingMode: { servingType: 'ON_DEMAND', modelId: EMBED_MODEL },
      inputType: 'SEARCH_QUERY',
      truncate: 'END',
      outputDimensions: EMBED_DIM,
    },
  },
}];
