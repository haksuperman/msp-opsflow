// Code - AI 분석 대상 고르기 (opsflow-followup-alert, Run Once for All Items)
// 입력: Postgres - AI 분석 캐시 읽기 (Always Output Data, Execute Once). 2026-12-20부터 값은 쓰지 않고 순서만 이어 줌
// 출력: 다시 분석할 이슈마다 item 하나, 없거나 AI가 꺼져 있으면 { skip_ai: true } 하나
// 경로가 있는 고객사의 열린 이슈를 모두 고릅니다(2026-12-20 소유자 결정: 판단은 매일 아침 새로 하고 어제 판단을 다시 쓰지 않음).
const MAX_ANALYZE = 60; // 실행 한 번에 GenAI를 부르는 최대 이슈 수. 넘는 이슈는 최근 수정 순으로 잘리고 그날은 'AI 판단 없음'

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
const toDate = s => new Date(String(s).replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));

const targets = issues
  .filter(issue => {
    const f = issue.fields || {};
    const c = f[customerFieldId];
    return Boolean(c && c.id != null && routed.has(String(c.id))); // 경로 없는 고객사는 분석하지 않음
  })
  .sort((a, b) => toDate(b.fields.updated) - toDate(a.fields.updated))
  .slice(0, MAX_ANALYZE);

if (!targets.length) {
  return [{ json: { skip_ai: true, reason: 'no_issues' } }];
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
