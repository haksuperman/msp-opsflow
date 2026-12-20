// Code - 현황 응답 구성 (opsflow-admin-api, Phase 5F.3)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: If - 현황 접근 허용(true) → Jira - 고객사 선택지 조회(Always Output Data 켬, On Error: Continue) → (이 노드)
// Jira 고객사 선택지와 alert_route를 합쳐 고객사마다 연결 상태를 정한다(AD-02). Jira 조회가 실패해도 DB 값은 보여 준다.
// <CF_CUSTOMER>: Jira 고객사 필드 ID. docs/phases/phase-3.md 3.4단계에서 확인한다(초안 API의 Code - 초안 응답 구성과 같은 값).
const CF_CUSTOMER = "<CF_CUSTOMER>";

const gate = $("Code - 현황 접근 확인").first().json;
const data = gate.data ?? {};
const routes = Array.isArray(data.routes) ? data.routes : [];
const briefed = new Set((Array.isArray(data.briefed_today) ? data.briefed_today : []).map(String));

// Jira 선택지. 실패하면 null로 두고 화면에 경고를 보인다.
let jiraOptions = null;
let jiraError = "";
try {
  const raw = $input.first().json ?? {};
  if (raw.error) throw new Error(raw.error.message || String(raw.error));
  const meta = raw.body ?? raw;
  const list = meta.fields ?? meta.values ?? [];
  const fields = Array.isArray(list) ? list : Object.entries(list).map(([key, f]) => ({ key, ...f }));
  const field = fields.find(f => (f.fieldId ?? f.key) === CF_CUSTOMER);
  if (!field) throw new Error("고객사 필드를 찾지 못했습니다.");
  jiraOptions = (field.allowedValues ?? [])
    .filter(o => o && o.id != null && typeof o.value === "string" && o.value.trim())
    .map(o => ({ option_id: String(o.id), name: o.value.trim(), disabled: o.disabled === true }));
} catch (e) {
  jiraError = String(e.message || e).slice(0, 200);
}

const byId = new Map(routes.map(r => [String(r.option_id), r]));
function row(optionId, jiraName, inJira, jiraDisabled) {
  const r = byId.get(optionId) ?? null;
  let state;
  if (!inJira && jiraOptions) state = "not_in_jira";
  else if (!r) state = "no_channel";
  else if (r.enabled !== true) state = "off";
  else state = "connected";
  return {
    option_id: optionId,
    name: jiraName || (r ? r.name : optionId),
    state,
    jira_disabled: jiraDisabled === true,
    channel_id: r ? r.channel_id : "",
    owner: r ? r.owner || "" : "",
    backup: r ? r.backup || "" : "",
    briefed_today: briefed.has(optionId),
    updated_at: r ? r.updated_at : null,
  };
}

let customers;
if (jiraOptions) {
  const ids = new Set(jiraOptions.map(o => o.option_id));
  customers = [
    ...jiraOptions.map(o => row(o.option_id, o.name, true, o.disabled)),
    ...routes.filter(r => !ids.has(String(r.option_id))).map(r => row(String(r.option_id), r.name, false, false)),
  ];
} else {
  customers = routes.map(r => row(String(r.option_id), r.name, true, false));
}
const order = { no_channel: 0, not_in_jira: 1, off: 2, connected: 3 };
customers.sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name, "ko"));

// 최근 실행: 아침 브리핑(5B·5D)과 업무 중 확인(5E)이 같은 alert_run에 남는다. detail의 키로 구분한다.
// detail.failed: [{ customer, error }], detail.unmapped: 이슈마다 { issue_key, rules, customer(없으면 null) }
const names = v => [...new Set((Array.isArray(v) ? v : [])
  .map(x => typeof x === "string" ? x : x && typeof x === "object" ? (x.customer ?? "고객사 미지정") : "")
  .filter(Boolean).map(String))];
const runs = (Array.isArray(data.runs) ? data.runs : []).map(r => {
  const d = r.detail && typeof r.detail === "object" ? r.detail : {};
  return {
    run_id: r.run_id,
    started_at: r.started_at,
    kind: "replies" in d || "skip_reason" in d ? "check" : "briefing",
    candidates: r.candidates,
    sent: r.sent,
    unmapped: r.unmapped,
    failed: r.failed,
    failed_customers: names(d.failed),
    unmapped_customers: names(d.unmapped),
    skip_reason: typeof d.skip_reason === "string" ? d.skip_reason : "",
  };
});

const s = data.settings ?? {};
return [{
  json: {
    status: "ok",
    role: gate.role,
    jira_error: jiraError,
    settings: {
      enabled: s.enabled === true,
      ai_enabled: s.ai_enabled === true,
      check_enabled: s.check_enabled === true,
      jira_site_url: s.jira_site_url || "",
      updated_at: s.updated_at || null,
    },
    customers,
    runs,
    audit: Array.isArray(data.audit) ? data.audit : [],
    holidays: Array.isArray(data.holidays) ? data.holidays : [],
    // 회원 목록은 관리자에게만 보낸다(5G.4).
    members: gate.role === "admin" && Array.isArray(data.members) ? data.members : null,
  },
}];
