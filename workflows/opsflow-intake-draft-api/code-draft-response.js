// Code - 초안 응답 구성 (opsflow-intake-draft-api)
// Mode: Run Once for All Items, Language: JavaScript
// <CF_CUSTOMER>, <CF_ORIGIN>: Jira 필드 ID. 확인 위치는 docs/phases/phase-2b.md 2B.2~2B.4단계(필드 ID·프로젝트 키·업무 유형 ID)를 참고한다.
const FIELD = {
  customer: "<CF_CUSTOMER>",   // 고객사
  origin: "<CF_ORIGIN>"        // 발생 경로
};

const raw = $("Jira - 생성 메타데이터 조회").first().json;
const meta = raw.body ?? raw;
const list = meta.fields ?? meta.values ?? [];
const fields = Array.isArray(list) ? list :
  Object.entries(list).map(([key, field]) => ({ key, ...field }));
const draft = $("Code - 초안 파싱").first().json;
const intake = $("Set - 입력 정규화").first().json;
const norm = v => String(v ?? "").normalize("NFKC").replace(/\s+/g, "").toLowerCase();

function options(id) {
  const field = fields.find(f => (f.fieldId ?? f.key) === id);
  const names = [...new Set((field?.allowedValues ?? [])
    .filter(o => !o.disabled && typeof o.value === "string" && o.value.trim())
    .map(o => o.value))];
  if (!names.length) throw new Error("Jira 선택지 목록을 찾지 못했습니다: " + id);
  return names;
}

// 담당자: Jira 그룹(<JIRA_TEAM_GROUP>) 멤버. 조회가 실패하면 null로 두고 웹이 「미배정」을 안내한다.
function assignees() {
  let items;
  try { items = $("Jira - 담당자 그룹 조회").all(); } catch { return null; }
  if (items.some(i => i.json?.error)) return null;
  const users = items.flatMap(i => Array.isArray(i.json?.values) ? i.json.values : [i.json])
    .filter(u => u && typeof u.accountId === "string" && u.accountId
      && u.active !== false && (u.accountType ?? "atlassian") === "atlassian");
  const seen = new Set();
  return users
    .filter(u => !seen.has(u.accountId) && seen.add(u.accountId))
    .map(u => ({ account_id: u.accountId, name: String(u.displayName ?? "").trim() || u.accountId }))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

const customers = options(FIELD.customer);
const origins = options(FIELD.origin);
const matched = customers.filter(v => norm(v) === norm(draft.customer_company));

return [{
  json: {
    status: "ok",
    intake_id: draft.submission_id,
    submitted_at: intake.submittedAt,
    source_channel: intake["접수 경로"],
    draft: {
      title: draft.title,
      customer: matched.length === 1 ? matched[0] : "",
      customer_suggested: draft.customer_company,
      contact: draft.customer_contact,
      start_date: draft.start_date ?? "",
      bullets: draft.bullet_points.map(p => ({ label: p.label, text: p.text }))
    },
    options: { customers, origins, assignees: assignees() },
    defaults: {
      start_date: draft.start_date ?? ""
    }
  }
}];
