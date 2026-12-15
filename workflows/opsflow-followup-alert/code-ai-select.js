// Code - AI 분석 대상 고르기 (opsflow-followup-alert, Run Once for All Items)
// 입력: Postgres - AI 분석 캐시 읽기 (Always Output Data, Execute Once)
// 출력: 다시 분석할 이슈마다 item 하나, 없거나 AI가 꺼져 있으면 { skip_ai: true } 하나
// 경로가 있는 고객사의 열린 이슈 중 Jira updated가 저장된 값과 다른 이슈만 고릅니다.
const MAX_ANALYZE = 30; // 실행 한 번에 GenAI를 부르는 최대 이슈 수. 나머지는 다음 실행에 분석

const setting = $('Postgres - 알림 설정 읽기').first().json;
if (setting.ai_enabled !== true) {
  return [{ json: { skip_ai: true, reason: 'ai_disabled' } }];
}

const pages = $('Jira - 후보 검색').all().map(i => i.json);
const issues = pages.flatMap(p => p.issues || []);
const names = Object.assign({}, ...pages.map(p => p.names || {}));
const customerFieldId = Object.keys(names).find(id => names[id] === '고객사');
if (!customerFieldId) {
  throw new Error('Jira 검색 결과에서 "고객사" 필드를 찾지 못했습니다. Jira - 후보 검색 노드 Body의 "expand": "names"를 확인하세요.');
}

const routed = new Set((setting.routes || []).map(r => String(r.option_id)));
const cached = new Map(
  $input.all().map(i => i.json).filter(r => r.issue_key).map(r => [String(r.issue_key), String(r.issue_updated)])
);
const toDate = s => new Date(String(s).replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));

const targets = issues
  .filter(issue => {
    const f = issue.fields || {};
    const c = f[customerFieldId];
    if (!c || c.id == null || !routed.has(String(c.id))) return false; // 경로 없는 고객사는 분석하지 않음
    return cached.get(issue.key) !== String(f.updated);
  })
  .sort((a, b) => toDate(b.fields.updated) - toDate(a.fields.updated))
  .slice(0, MAX_ANALYZE);

if (!targets.length) {
  return [{ json: { skip_ai: true, reason: 'no_changes' } }];
}

return targets.map(issue => {
  const f = issue.fields;
  return {
    json: {
      issue_key: issue.key,
      issue_updated: String(f.updated),
      summary: String(f.summary ?? ''),
      status: f.status && f.status.name ? f.status.name : '',
      assigned: Boolean(f.assignee),
      created: String(f.created),
      description: f.description ?? null, // Atlassian Document Format 그대로 넘김
    },
  };
});
