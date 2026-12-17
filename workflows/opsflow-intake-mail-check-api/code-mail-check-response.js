// Code - 메일 판정 응답 구성 (opsflow-intake-mail-check-api)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Postgres - 등록 메일 대조 (Always Output Data 켜짐: 결과가 없으면 빈 항목 하나)
// 응답 verdict:
//   duplicate  같은 메일이 이미 등록됨. 같은 고객사로는 새로 등록하지 않는다(ML-07).
//   pending    같은 메일의 이전 등록 시도가 결과 미확정. Jira에서 먼저 확인한다(IN-08).
//   linked     등록된 이슈의 회신·전달. 같은 고객사로는 새 이슈로 만들지 않는다(ML-02).
//   unknown    등록된 메일을 찾지 못함. 첫 메일인지는 접수 웹의 헤더·인용·제목 신호와 함께 사람이 판단한다.
const rows = $input.all().map(it => it.json).filter(r => r && r.match);
const pick = m => rows.filter(r => r.match === m);
const same = pick("same_mail");
const issues = new Map();
for (const r of rows.filter(r => r.match !== "same_mail")) {
  const key = r.jira_key || "";
  const cur = issues.get(key) ?? { jira_key: key || null, pending: Boolean(r.pending), matches: [], customers: [] };
  if (!cur.matches.includes(r.match)) cur.matches.push(r.match);
  if (!cur.customers.includes(r.customer ?? "")) cur.customers.push(r.customer ?? "");
  issues.set(key, cur);
}
let verdict = "unknown";
if (same.length) verdict = same.some(r => r.jira_key) ? "duplicate" : "pending";
else if (issues.size) verdict = "linked";

// customers: 그 메일을 등록한 고객사. 빈 값("")은 고객사 없이 기록된 옛 행으로, 모든 고객사와 겹친다.
return [{ json: {
  status: "ok",
  verdict,
  same_mail: same.length ? {
    jira_key: same.find(r => r.jira_key)?.jira_key ?? null,
    intake_id: same[0].intake_id,
    pending: same.some(r => !r.jira_key),
    customers: [...new Set(same.map(r => r.customer ?? ""))]
  } : null,
  issues: [...issues.values()].slice(0, 5)
} }];
