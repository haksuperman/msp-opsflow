// Code - 설정 요청 확인 (opsflow-admin-api, Phase 5F.5·5G.4)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Webhook - 설정 변경 요청 수신 → Postgres - 설정 요청자 조회 → (이 노드) → If - 설정 변경 허용
// 하는 일: 회원·역할 확인, 입력 검사, 그리고 Postgres - 설정 쓰기가 실행할 SQL 한 문장(변경과 admin_audit 기록을 함께).
//   switches, jira_url, ai_reset, member_save: 관리자만
//   holiday_add, holiday_delete: 관리자·운영자
// 입력 값은 SQL 문자열에 직접 넣지 않고 달러 인용 JSON 하나로 넘긴다.
const hook = $("Webhook - 설정 변경 요청 수신").first().json;
const headers = hook.headers ?? {};
const body = hook.body && typeof hook.body === "object" ? hook.body : {};
const row = $input.first().json ?? {};

const raw = typeof headers["x-opsflow-user"] === "string" ? headers["x-opsflow-user"].trim() : "";
const login = /^[A-Za-z0-9._@-]{2,64}$/.test(raw) ? raw : "";
const m = row.member ?? null;
const ROLES = ["admin", "operator", "engineer", "viewer"];
const deny = (code, reason, extra = {}) => [{ json: { allowed: false, status_code: code, body: { status: code === 403 ? "forbidden" : "invalid", reason, ...extra } } }];

if (!login) return deny(403, "no_login");
if (!m || m.login !== login || !ROLES.includes(m.role)) return deny(403, "not_registered", { login });
if (m.enabled !== true) return deny(403, "disabled", { login });

const str = v => (typeof v === "string" ? v.trim() : "");
const clean = (v, n) => str(v).replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, n);
const action = str(body.action);
const ADMIN_ONLY = ["switches", "jira_url", "ai_reset", "member_save"];
const ALL = [...ADMIN_ONLY, "holiday_add", "holiday_delete"];
if (!ALL.includes(action)) return deny(400, "bad_action");
if (!["admin", "operator"].includes(m.role)) return deny(403, "read_only", { login });
if (ADMIN_ONLY.includes(action) && m.role !== "admin") return deny(403, "admin_only", { login });

const reason = clean(body.reason, 200);
const s = row.settings ?? {};
const errors = {};
let p;
let sql;
const TAG = "$opsflow$";

if (action === "switches") {
  const next = {};
  for (const k of ["enabled", "ai_enabled", "check_enabled"]) {
    next[k] = typeof body[k] === "boolean" ? body[k] : s[k] === true;
  }
  const changed = Object.keys(next).filter(k => next[k] !== (s[k] === true));
  if (!changed.length) return deny(400, "invalid_input", { errors: { switches: "바뀐 스위치가 없습니다." } });
  p = { actor: login, ...next, reason, target: changed.join(",") };
} else if (action === "jira_url") {
  const url = str(body.jira_site_url).replace(/\/+$/, "").toLowerCase();
  if (url && !/^https:\/\/[a-z0-9-]+\.atlassian\.net$/.test(url)) errors.jira_site_url = "https://<사이트>.atlassian.net 형식이어야 합니다.";
  p = { actor: login, url, reason, target: "jira_site_url" };
} else if (action === "ai_reset") {
  if (!reason) errors.reason = "AI 판단을 지우는 이유를 적어 주세요.";
  p = { actor: login, reason, target: "ai_issue_insight" };
} else if (action === "holiday_add" || action === "holiday_delete") {
  const date = str(body.date);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) errors.date = "날짜는 YYYY-MM-DD 형식입니다.";
  const name = clean(body.name, 60);
  if (action === "holiday_add" && !name) errors.name = "휴무일 이름을 적어 주세요(예: 신정).";
  if (action === "holiday_delete" && !errors.date && !row.holiday) errors.date = "등록되지 않은 날짜입니다.";
  p = { actor: login, date, name, reason, target: date };
} else {
  // member_save: 추가 또는 수정. 마지막 관리자는 역할을 내리거나 끌 수 없다(5G.4).
  const who = str(body.login);
  if (!/^[A-Za-z0-9._@-]{2,64}$/.test(who)) errors.login = "로그인 ID는 영문자·숫자·. _ @ - 로 2~64자입니다.";
  const role = str(body.role);
  if (!ROLES.includes(role)) errors.role = "역할을 고르세요.";
  const display = clean(body.display_name, 60);
  const enabled = body.enabled !== false;
  const t = row.target ?? null;
  if (!errors.login && !errors.role && t && t.role === "admin" && t.enabled === true && (role !== "admin" || !enabled) && Number(row.admin_count) <= 1) {
    errors.role = "마지막 관리자입니다. 다른 관리자를 먼저 두세요.";
  }
  if (t && t.role === role && t.enabled === enabled && (t.display_name || "") === display) errors.role = "바뀐 내용이 없습니다.";
  p = { actor: login, login: who, role, display_name: display, enabled, reason, target: who };
}
if (Object.keys(errors).length) return deny(400, "invalid_input", { errors });

const json = JSON.stringify(p);
if (json.includes(TAG)) return deny(400, "invalid_input", { errors: { form: "쓸 수 없는 문자열($opsflow$)이 들어 있습니다." } });
const P = `p AS (SELECT ${TAG}${json}${TAG}::jsonb AS j)`;
const audit = (act, before, after) => `au AS (
  INSERT INTO admin_audit (actor, action, target, before, after, reason)
  SELECT p.j->>'actor', '${act}', p.j->>'target', ${before}, ${after}, p.j->>'reason' FROM p RETURNING id)`;
const SETTING = "(SELECT to_jsonb(s) - 'id' - 'updated_at' FROM alert_setting s WHERE id = 1)";

if (action === "switches") {
  sql = `WITH ${P},
prev AS (SELECT ${SETTING} AS j),
up AS (UPDATE alert_setting s SET enabled = (p.j->>'enabled')::boolean, ai_enabled = (p.j->>'ai_enabled')::boolean,
         check_enabled = (p.j->>'check_enabled')::boolean, updated_at = now()
       FROM p WHERE s.id = 1 RETURNING to_jsonb(s) - 'id' - 'updated_at' AS j),
${audit("setting.switches", "(SELECT j FROM prev)", "(SELECT j FROM up)")}
SELECT 'saved' AS result, (SELECT j FROM up) AS data, (SELECT id FROM au) AS audit_id;`;
} else if (action === "jira_url") {
  sql = `WITH ${P},
prev AS (SELECT ${SETTING} AS j),
up AS (UPDATE alert_setting s SET jira_site_url = NULLIF(p.j->>'url', ''), updated_at = now()
       FROM p WHERE s.id = 1 RETURNING to_jsonb(s) - 'id' - 'updated_at' AS j),
${audit("setting.jira_url", "(SELECT j->'jira_site_url' FROM prev)", "(SELECT j->'jira_site_url' FROM up)")}
SELECT 'saved' AS result, (SELECT j FROM up) AS data, (SELECT id FROM au) AS audit_id;`;
} else if (action === "ai_reset") {
  sql = `WITH ${P},
del AS (DELETE FROM ai_issue_insight RETURNING 1),
n AS (SELECT count(*) AS c FROM del),
${audit("ai.reset", "NULL", "(SELECT jsonb_build_object('deleted', c) FROM n)")}
SELECT 'reset' AS result, (SELECT jsonb_build_object('deleted', c) FROM n) AS data, (SELECT id FROM au) AS audit_id;`;
} else if (action === "holiday_add") {
  sql = `WITH ${P},
prev AS (SELECT jsonb_build_object('date', holiday::text, 'name', name) AS j FROM alert_holiday, p WHERE holiday = (p.j->>'date')::date),
up AS (INSERT INTO alert_holiday (holiday, name) SELECT (j->>'date')::date, j->>'name' FROM p
       ON CONFLICT (holiday) DO UPDATE SET name = EXCLUDED.name
       RETURNING jsonb_build_object('date', holiday::text, 'name', name) AS j),
${audit("holiday.add", "(SELECT j FROM prev)", "(SELECT j FROM up)")}
SELECT 'saved' AS result, (SELECT j FROM up) AS data, (SELECT id FROM au) AS audit_id;`;
} else if (action === "holiday_delete") {
  sql = `WITH ${P},
del AS (DELETE FROM alert_holiday h USING p WHERE h.holiday = (p.j->>'date')::date
        RETURNING jsonb_build_object('date', h.holiday::text, 'name', h.name) AS j),
${audit("holiday.delete", "(SELECT j FROM del)", "NULL")}
SELECT 'deleted' AS result, (SELECT j FROM del) AS data, (SELECT id FROM au) AS audit_id;`;
} else {
  sql = `WITH ${P},
prev AS (SELECT to_jsonb(m) - 'created_at' - 'updated_at' AS j FROM opsflow_member m, p WHERE m.login = p.j->>'login'),
up AS (INSERT INTO opsflow_member (login, role, display_name, enabled)
       SELECT j->>'login', j->>'role', j->>'display_name', (j->>'enabled')::boolean FROM p
       ON CONFLICT (login) DO UPDATE SET role = EXCLUDED.role, display_name = EXCLUDED.display_name,
         enabled = EXCLUDED.enabled, updated_at = now()
       RETURNING to_jsonb(opsflow_member) - 'created_at' - 'updated_at' AS j),
au AS (
  INSERT INTO admin_audit (actor, action, target, before, after, reason)
  SELECT p.j->>'actor', CASE WHEN EXISTS (SELECT 1 FROM prev) THEN 'member.update' ELSE 'member.create' END,
         p.j->>'target', (SELECT j FROM prev), (SELECT j FROM up), p.j->>'reason' FROM p RETURNING id)
SELECT 'saved' AS result, (SELECT j FROM up) AS data, (SELECT id FROM au) AS audit_id;`;
}
return [{ json: { allowed: true, action, login, sql } }];
