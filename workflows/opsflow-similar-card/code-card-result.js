// Code - 카드 결과 정리 (opsflow-similar-card, Run Once for All Items)
// 입력: OCI GenAI - 카드 요약 결과(On Error: Continue). 순서는 Code - 카드 요청 구성과 같습니다.
// 출력: 저장할 카드가 있으면 { cards, failed, embed_body } 하나, 없으면 { skip: true, failed } 하나
// embed_body에는 compartmentId가 없습니다. OCI GenAI - 카드 임베딩 노드의 Body Expression에서 붙입니다.
const EMBED_MODEL = 'cohere.embed-v4.0';
const EMBED_DIM = 1024;
const TYPES = ['incident', 'question', 'task', 'unclear'];
const TYPE_LABEL = { incident: '장애', question: '문의', task: '작업 요청', unclear: '분류 불명' };

const reqs = $('Code - 카드 요청 구성').all().map(i => i.json);
const res = $input.all().map(i => i.json);
const failed = [...((reqs[0] && reqs[0].failed) || [])];

const clean = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/[.。]$/, '').slice(0, n) : '');

const cards = [];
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
      customer_option_id: q.customer_option_id,
      summary: clean(q.summary, 200),
      issue_state: q.issue_state,
      request_type: TYPES.includes(d.request_type) ? d.request_type : 'unclear',
      target: clean(d.target, 80),
      purpose: clean(d.purpose, 80),
      symptom,
      error_text: clean(d.error_text, 120),
      trigger_condition: clean(d.trigger_condition, 120),
      process: clean(d.process, 200),
      cause: clean(d.cause, 160),
      action: clean(d.action, 200),
      result: clean(d.result, 120),
      record_quality: d.record_quality === 'enough' ? 'enough' : 'thin',
      created: q.created,
      updated: q.updated,
      resolved: q.resolved,
      source_hash: q.source_hash,
      card_model: String(q.genai_body && q.genai_body.model || ''),
    };
    // 신규 이슈 질의와 같은 모양으로 만든 검색용 문장. 작업 목적과 진행 흐름까지 넣어 같은 서비스의 다른 작업과 구분합니다.
    // 원인·조치·결과는 넣지 않습니다(신규 이슈에는 대개 아직 없으므로). 비교 단계에서 AI가 봅니다.
    card.embed_text = [
      `[${TYPE_LABEL[card.request_type]}] ${card.summary}`,
      `대상: ${card.target}`,
      card.purpose ? `목적: ${card.purpose}` : '',
      `증상: ${card.symptom}`,
      card.error_text ? `오류: ${card.error_text}` : '',
      card.trigger_condition ? `계기: ${card.trigger_condition}` : '',
      card.process ? `흐름: ${card.process}` : '',
    ].filter(Boolean).join('\n');
    cards.push(card);
  } catch (e) {
    failed.push({ issue_key: q.issue_key, updated: q.updated, error: String(e.message || e).slice(0, 200) });
  }
});

if (!cards.length) {
  return [{ json: { skip: true, reason: 'no_cards', failed } }];
}

return [{
  json: {
    cards,
    failed,
    embed_model: EMBED_MODEL,
    embed_body: {
      inputs: cards.map(c => c.embed_text),
      servingMode: { servingType: 'ON_DEMAND', modelId: EMBED_MODEL },
      inputType: 'SEARCH_DOCUMENT',
      truncate: 'END',
      outputDimensions: EMBED_DIM,
    },
  },
}];
