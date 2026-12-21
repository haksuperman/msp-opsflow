// Code - 카드 후보 정리 (opsflow-similar-card, Run Once for All Items)
// 입력: Jira - 바뀐 이슈 검색 결과(한 페이지, 최대 50건, updated 오래된 순)
// 출력: 이슈마다 item 하나, 없으면 { skip: true } 하나
// 제목 앞의 [고객사] 머리말은 떼어 냅니다. 다른 고객사 사례로 보여 줄 때 고객사 이름이 드러나지 않게 하기 위해서입니다.
const page = $input.first().json || {};
const issues = Array.isArray(page.issues) ? page.issues : [];
const names = page.names || {};
const customerFieldId = Object.keys(names).find(id => names[id] === '고객사');
if (issues.length && !customerFieldId) {
  throw new Error('Jira 검색 결과에서 "고객사" 필드를 찾지 못했습니다. Jira - 바뀐 이슈 검색 Body의 expand: "names"를 확인하세요.');
}

const toDate = s => new Date(String(s).replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
const stripCustomer = s => String(s || '').replace(/^\s*\[[^\]]{1,60}\]\s*/, '').trim();

if (!issues.length) {
  return [{ json: { skip: true, reason: 'no_changed_issues', page_full: false } }];
}

const pageFull = issues.length >= 50;
return issues.map(issue => {
  const f = issue.fields || {};
  const c = customerFieldId ? f[customerFieldId] : null;
  const cat = f.status && f.status.statusCategory ? f.status.statusCategory.key : '';
  return {
    json: {
      issue_key: String(issue.key),
      summary: stripCustomer(f.summary),
      summary_full: String(f.summary || ''),
      status: f.status && f.status.name ? f.status.name : '',
      issue_state: cat === 'done' ? 'resolved' : 'open',
      customer_option_id: c && c.id != null ? String(c.id) : null,
      created: toDate(f.created).toISOString(),
      updated: toDate(f.updated).toISOString(),
      resolved: f.resolutiondate ? toDate(f.resolutiondate).toISOString() : null,
      description: f.description ?? null, // Atlassian Document Format 그대로 넘김
      page_full: pageFull,
    },
  };
});
