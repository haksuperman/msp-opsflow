// OpsFlow 백엔드의 판단 규칙(Phase 5F·5G). DB·Slack·Jira를 부르지 않는 순수 함수만 둔다.
// 2026-12-20 n8n 워크플로 opsflow-admin-api의 Code 노드에서 옮겼다. 규칙은 그대로이고,
// 입력 값은 SQL 문자열에 넣지 않고 $1 매개변수(JSON 하나)로 넘긴다.
"use strict";

const LOGIN_RE = /^[A-Za-z0-9._@-]{2,64}$/;
const CHANNEL_RE = /^[CG][A-Z0-9]{8,}$/;
const MEMBER_RE = /^[UW][A-Z0-9]{8,}$/;
const JIRA_RE = /^https:\/\/[a-z0-9-]+\.atlassian\.net$/;

const ROLES = {
  admin: { label: "관리자", can_intake: true, can_write: true },
  operator: { label: "운영자", can_intake: true, can_write: true },
  engineer: { label: "엔지니어", can_intake: true, can_write: false },
  viewer: { label: "조회", can_intake: false, can_write: false },
};

const str = v => (typeof v === "string" ? v.trim() : "");
const clean = (v, n) => str(v).replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, n);

// nginx가 넘긴 로그인 ID. 형식이 틀리면 빈 문자열.
function loginFrom(header) {
  const raw = typeof header === "string" ? header.trim() : "";
  return LOGIN_RE.test(raw) ? raw : "";
}

const fail = (status, reason, extra = {}) => ({
  ok: false,
  status,
  body: { status: status === 403 ? "forbidden" : "invalid", reason, ...extra },
});

// 등록되고 켜진 회원인지(AD-04, MB-03). member는 opsflow_member 한 행 또는 null.
function gate(login, member) {
  if (!login) return fail(403, "no_login");
  if (!member || member.login !== login || !Object.hasOwn(ROLES, member.role)) return fail(403, "not_registered", { login });
  if (member.enabled !== true) return fail(403, "disabled", { login });
  return { ok: true, login, role: member.role };
}

function meBody(member) {
  const r = ROLES[member.role];
  return {
    status: "ok",
    login: member.login,
    role: member.role,
    role_label: r.label,
    display_name: member.display_name || member.login,
    can_intake: r.can_intake,
    can_write: r.can_write,
  };
}

// Jira createmeta 응답에서 고객사 선택지를 꺼낸다. 못 찾으면 예외.
function customerOptions(meta, fieldId) {
  const list = (meta && (meta.fields ?? meta.values)) ?? [];
  const fields = Array.isArray(list) ? list : Object.entries(list).map(([key, f]) => ({ key, ...f }));
  const field = fields.find(f => (f.fieldId ?? f.key) === fieldId);
  if (!field) throw new Error("고객사 필드를 찾지 못했습니다.");
  return (field.allowedValues ?? [])
    .filter(o => o && o.id != null && typeof o.value === "string" && o.value.trim())
    .map(o => ({ option_id: String(o.id), name: o.value.trim(), disabled: o.disabled === true }));
}

// 현황 응답(AD-02). data는 overview 쿼리 한 행, jiraOptions는 선택지 목록 또는 null(실패).
function overviewBody(role, data, jiraOptions, jiraError) {
  const routes = Array.isArray(data.routes) ? data.routes : [];
  const briefed = new Set((Array.isArray(data.briefed_today) ? data.briefed_today : []).map(String));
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

  const s = data.settings ?? {};
  return {
    status: "ok",
    role,
    jira_error: jiraError || "",
    settings: {
      enabled: s.enabled === true,
      ai_enabled: s.ai_enabled === true,
      check_enabled: s.check_enabled === true,
      jira_site_url: s.jira_site_url || "",
      updated_at: s.updated_at || null,
    },
    customers,
    audit: Array.isArray(data.audit) ? data.audit : [],
    holidays: Array.isArray(data.holidays) ? data.holidays : [],
    // 회원 목록은 관리자에게만 보낸다(5G.4).
    members: role === "admin" && Array.isArray(data.members) ? data.members : null,
  };
}

// 고객사 연결 수정(5F.4). row: { member, route }. 반환: fail | { ok, action, target, sql?, params?, test? }
function routeRequest(login, body, row) {
  const g = gate(login, row.member);
  if (!g.ok) return g;
  if (!["admin", "operator"].includes(g.role)) return fail(403, "read_only", { login });
  body = body && typeof body === "object" ? body : {};
  const action = str(body.action);
  if (!["save", "disconnect", "test"].includes(action)) return fail(400, "bad_action");

  const errors = {};
  const optionId = str(body.option_id);
  if (!/^\d{1,18}$/.test(optionId)) errors.option_id = "고객사 선택지 ID가 올바르지 않습니다.";
  const name = str(body.customer_name).replace(/[\u0000-\u001f\u007f]/g, "");
  const channel = str(body.channel_id);
  const owner = str(body.owner);
  const backup = str(body.backup);
  const enabled = body.enabled !== false;
  const reason = clean(body.reason, 200);
  const route = row.route ?? null;

  if (action !== "disconnect") {
    if (!name || name.length > 100) errors.customer_name = "고객사 이름은 1~100자입니다.";
    if (!CHANNEL_RE.test(channel)) errors.channel_id = "채널 ID는 C로 시작하는 대문자·숫자입니다(채널 이름이 아님).";
    if (owner && !MEMBER_RE.test(owner)) errors.owner = "멤버 ID는 U 또는 W로 시작하는 대문자·숫자입니다.";
    if (backup && !MEMBER_RE.test(backup)) errors.backup = "멤버 ID는 U 또는 W로 시작하는 대문자·숫자입니다.";
    if (owner && backup && owner === backup) errors.backup = "정 담당과 다른 사람이어야 합니다.";
    if (!owner && backup) errors.owner = "부 담당만 두지 말고 정 담당부터 넣으세요.";
    // AD-05: 이미 연결된 고객사의 채널을 바꿀 때는 사유가 필요하다.
    if (action === "save" && route && route.channel_id !== channel && !reason) errors.reason = "채널을 바꾸는 이유를 적어 주세요.";
  } else {
    if (!route) errors.option_id = "연결되지 않은 고객사입니다.";
    if (!reason) errors.reason = "연결을 해제하는 이유를 적어 주세요.";
  }
  if (Object.keys(errors).length) return fail(400, "invalid_input", { errors });

  const target = `${action === "disconnect" ? route.customer_name : name} (${optionId})`;
  if (action === "test") {
    const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const who = id => (id ? `<@${id}>` : "없음");
    const text = [
      `[OpsFlow 설정 확인] 이 채널로 *${esc(name)}* 알림이 옵니다.`,
      `정 담당: ${who(owner)} · 부 담당: ${who(backup)}`,
      `설정 화면에서 ${esc(login)} 님이 보낸 테스트 메시지입니다. 이름이 맞는지 확인하세요.`,
    ].join("\n");
    return { ok: true, action, target, test: { channel_id: channel, owner, backup, text } };
  }

  const params = [JSON.stringify({ actor: login, option_id: optionId, customer_name: name, channel_id: channel, enabled, owner, backup, reason, target })];
  let sql;
  if (action === "save") {
    sql = `WITH p AS (SELECT $1::jsonb AS j),
prev AS (SELECT to_jsonb(r) - 'updated_at' AS j FROM alert_route r, p WHERE r.customer_option_id = p.j->>'option_id'),
up AS (
  INSERT INTO alert_route (customer_option_id, customer_name, channel_id, enabled, owner_slack_user, backup_slack_user)
  SELECT j->>'option_id', j->>'customer_name', j->>'channel_id', (j->>'enabled')::boolean, NULLIF(j->>'owner', ''), NULLIF(j->>'backup', '') FROM p
  ON CONFLICT (customer_option_id) DO UPDATE SET
    customer_name = EXCLUDED.customer_name, channel_id = EXCLUDED.channel_id, enabled = EXCLUDED.enabled,
    owner_slack_user = EXCLUDED.owner_slack_user, backup_slack_user = EXCLUDED.backup_slack_user, updated_at = now()
  RETURNING to_jsonb(alert_route) - 'updated_at' AS j),
au AS (
  INSERT INTO admin_audit (actor, action, target, before, after, reason)
  SELECT p.j->>'actor', CASE WHEN EXISTS (SELECT 1 FROM prev) THEN 'route.update' ELSE 'route.create' END,
         p.j->>'target', (SELECT j FROM prev), (SELECT j FROM up), p.j->>'reason'
  FROM p RETURNING id)
SELECT 'saved' AS result, (SELECT j FROM up) AS route, (SELECT id FROM au) AS audit_id`;
  } else {
    sql = `WITH p AS (SELECT $1::jsonb AS j),
del AS (DELETE FROM alert_route r USING p WHERE r.customer_option_id = p.j->>'option_id' RETURNING to_jsonb(r) - 'updated_at' AS j),
au AS (
  INSERT INTO admin_audit (actor, action, target, before, after, reason)
  SELECT p.j->>'actor', 'route.delete', p.j->>'target', (SELECT j FROM del), NULL, p.j->>'reason'
  FROM p WHERE EXISTS (SELECT 1 FROM del) RETURNING id)
SELECT CASE WHEN EXISTS (SELECT 1 FROM del) THEN 'deleted' ELSE 'not_found' END AS result,
       NULL::jsonb AS route, (SELECT id FROM au) AS audit_id`;
  }
  return { ok: true, action, target, sql, params };
}

// 테스트 메시지 기록. 설정은 바꾸지 않지만 누가 어느 채널로 보냈는지 남긴다.
function routeTestAudit(login, target, test, slackError) {
  const after = { channel_id: test.channel_id, owner: test.owner, backup: test.backup, ok: !slackError, error: slackError || "" };
  return {
    sql: `INSERT INTO admin_audit (actor, action, target, before, after, reason) VALUES ($1, 'route.test', $2, NULL, $3::jsonb, '') RETURNING id`,
    params: [login, target, JSON.stringify(after)],
  };
}

// ---------- Slack ID → 이름(2026-12-20 소유자 요청) ----------
// 화면에 "박학수(U…)", "#a고객사(C…)"처럼 보이려고 Slack에서 이름을 읽는다.
// users:read(멤버), channels:read(공개 채널), groups:read(비공개 채널) 권한이 필요하다. 없으면 ID만 보인다.
const MAX_NAME_IDS = 40;

// ?ids=U…,C… 를 검사해 중복 없이 돌려준다. 형식이 틀린 값은 버린다.
function slackIds(raw) {
  const out = [];
  for (const v of String(raw || "").split(",")) {
    const id = v.trim();
    if ((CHANNEL_RE.test(id) || MEMBER_RE.test(id)) && !out.includes(id)) out.push(id);
    if (out.length >= MAX_NAME_IDS) break;
  }
  return out;
}

const slackKind = id => (CHANNEL_RE.test(id) ? "channel" : "user");

// users.info / conversations.info 응답을 화면용 이름으로 바꾼다.
// 결과: { name, note } 또는 { error }. error가 missing_scope면 needed에 필요한 권한이 온다.
function slackName(kind, body) {
  if (!body || body.ok !== true) {
    const error = String((body && body.error) || "unreachable").slice(0, 60);
    const out = { error };
    if (error === "missing_scope") out.needed = String(body.needed || "").slice(0, 60);
    return out;
  }
  if (kind === "user") {
    const u = body.user || {};
    const p = u.profile || {};
    const name = clean(p.display_name || p.real_name || u.real_name || u.name || "", 80);
    if (!name) return { error: "no_name" };
    return { name, note: u.deleted ? "비활성 사용자" : "" };
  }
  const c = body.channel || {};
  const name = clean(c.name || "", 80);
  if (!name) return { error: "no_name" };
  return { name: `#${name}`, note: c.is_archived ? "보관된 채널" : "" };
}

const SLACK_HINTS = {
  not_in_channel: "봇이 채널에 없습니다. 그 채널에서 /invite @OpsFlow 를 실행한 뒤 다시 보내세요.",
  channel_not_found: "채널을 찾지 못했습니다. 채널 ID(C로 시작)를 다시 복사하세요. 비공개 채널이면 봇을 먼저 초대해야 합니다.",
  is_archived: "보관된 채널입니다. 다른 채널을 쓰세요.",
  invalid_auth: "Slack 봇 토큰이 올바르지 않습니다. 서버 .env의 OPSFLOW_SLACK_BOT_TOKEN을 확인하세요.",
  missing_scope: "Slack 앱에 chat:write 권한이 없습니다.",
  ratelimited: "Slack이 잠시 요청을 막았습니다. 1분 뒤 다시 보내세요.",
  not_configured: "서버에 Slack 봇 토큰이 없습니다. .env에 OPSFLOW_SLACK_BOT_TOKEN을 넣고 backend를 다시 띄우세요.",
};

function slackResult(error) {
  return error
    ? { ok: false, error, hint: SLACK_HINTS[error] || "Slack이 메시지를 받지 않았습니다. backend 로그를 확인하세요." }
    : { ok: true };
}

// 설정 변경(5F.5·5G.4). row: { member, settings, target, admin_count, holiday }
// ai_reset은 2026-12-20에 뺐다: AI 판단은 매일 아침 새로 하므로 지울 필요가 없다.
const ADMIN_ONLY = ["switches", "jira_url", "member_save"];
const SETTINGS_ACTIONS = [...ADMIN_ONLY, "holiday_add", "holiday_delete"];

function settingsRequest(login, body, row) {
  const g = gate(login, row.member);
  if (!g.ok) return g;
  body = body && typeof body === "object" ? body : {};
  const action = str(body.action);
  if (!SETTINGS_ACTIONS.includes(action)) return fail(400, "bad_action");
  if (!["admin", "operator"].includes(g.role)) return fail(403, "read_only", { login });
  if (ADMIN_ONLY.includes(action) && g.role !== "admin") return fail(403, "admin_only", { login });

  const reason = clean(body.reason, 200);
  const s = row.settings ?? {};
  const errors = {};
  let p;

  if (action === "switches") {
    const next = {};
    for (const k of ["enabled", "ai_enabled", "check_enabled"]) next[k] = typeof body[k] === "boolean" ? body[k] : s[k] === true;
    const changed = Object.keys(next).filter(k => next[k] !== (s[k] === true));
    // 2026-12-20 소유자 결정: 전체 스위치는 기본 적용이라 화면에서 끄지 않는다. 꺼져 있으면 켜기만 한다.
    // 특수한 경우는 고객사별로 끈다(alert_route.enabled).
    if (changed.some(k => next[k] === false)) return fail(400, "invalid_input", { errors: { switches: "전체 스위치는 기본 적용이라 끌 수 없습니다. 특수한 경우에는 고객사별로 알림을 끄세요." } });
    if (!changed.length) return fail(400, "invalid_input", { errors: { switches: "바뀐 스위치가 없습니다." } });
    p = { actor: login, ...next, reason, target: changed.join(",") };
  } else if (action === "jira_url") {
    const url = str(body.jira_site_url).replace(/\/+$/, "").toLowerCase();
    if (url && !JIRA_RE.test(url)) errors.jira_site_url = "https://<사이트>.atlassian.net 형식이어야 합니다.";
    p = { actor: login, url, reason, target: "jira_site_url" };
  } else if (action === "holiday_add" || action === "holiday_delete") {
    const date = str(body.date);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
    if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) errors.date = "날짜는 YYYY-MM-DD 형식입니다.";
    const name = clean(body.name, 60);
    if (action === "holiday_add" && !name) errors.name = "휴무일 이름을 적어 주세요(예: 신정).";
    if (action === "holiday_delete" && !errors.date && !row.holiday) errors.date = "등록되지 않은 날짜입니다.";
    p = { actor: login, date, name, reason, target: date };
  } else {
    // member_save: 추가 또는 수정. 켜진 마지막 관리자는 역할을 내리거나 끌 수 없다(5G.4).
    const who = str(body.login);
    if (!LOGIN_RE.test(who)) errors.login = "로그인 ID는 영문자·숫자·. _ @ - 로 2~64자입니다.";
    const role = str(body.role);
    if (!Object.hasOwn(ROLES, role)) errors.role = "역할을 고르세요.";
    const display = clean(body.display_name, 60);
    const enabled = body.enabled !== false;
    const t = row.target ?? null;
    if (!errors.login && !errors.role && t && t.role === "admin" && t.enabled === true && (role !== "admin" || !enabled) && Number(row.admin_count) <= 1) {
      errors.role = "마지막 관리자입니다. 다른 관리자를 먼저 두세요.";
    }
    if (!errors.login && !errors.role && t && t.role === role && t.enabled === enabled && (t.display_name || "") === display) errors.role = "바뀐 내용이 없습니다.";
    p = { actor: login, login: who, role, display_name: display, enabled, reason, target: who };
  }
  if (Object.keys(errors).length) return fail(400, "invalid_input", { errors });

  const P = "p AS (SELECT $1::jsonb AS j)";
  const audit = (act, before, after) => `au AS (
  INSERT INTO admin_audit (actor, action, target, before, after, reason)
  SELECT p.j->>'actor', '${act}', p.j->>'target', ${before}, ${after}, p.j->>'reason' FROM p RETURNING id)`;
  const SETTING = "(SELECT to_jsonb(s) - 'id' - 'updated_at' FROM alert_setting s WHERE id = 1)";
  let sql;
  if (action === "switches") {
    sql = `WITH ${P},
prev AS (SELECT ${SETTING} AS j),
up AS (UPDATE alert_setting s SET enabled = (p.j->>'enabled')::boolean, ai_enabled = (p.j->>'ai_enabled')::boolean,
         check_enabled = (p.j->>'check_enabled')::boolean, updated_at = now()
       FROM p WHERE s.id = 1 RETURNING to_jsonb(s) - 'id' - 'updated_at' AS j),
${audit("setting.switches", "(SELECT j FROM prev)", "(SELECT j FROM up)")}
SELECT 'saved' AS result, (SELECT j FROM up) AS data, (SELECT id FROM au) AS audit_id`;
  } else if (action === "jira_url") {
    sql = `WITH ${P},
prev AS (SELECT ${SETTING} AS j),
up AS (UPDATE alert_setting s SET jira_site_url = NULLIF(p.j->>'url', ''), updated_at = now()
       FROM p WHERE s.id = 1 RETURNING to_jsonb(s) - 'id' - 'updated_at' AS j),
${audit("setting.jira_url", "(SELECT j->'jira_site_url' FROM prev)", "(SELECT j->'jira_site_url' FROM up)")}
SELECT 'saved' AS result, (SELECT j FROM up) AS data, (SELECT id FROM au) AS audit_id`;
  } else if (action === "holiday_add") {
    sql = `WITH ${P},
prev AS (SELECT jsonb_build_object('date', holiday::text, 'name', name) AS j FROM alert_holiday, p WHERE holiday = (p.j->>'date')::date),
up AS (INSERT INTO alert_holiday (holiday, name) SELECT (j->>'date')::date, j->>'name' FROM p
       ON CONFLICT (holiday) DO UPDATE SET name = EXCLUDED.name
       RETURNING jsonb_build_object('date', holiday::text, 'name', name) AS j),
${audit("holiday.add", "(SELECT j FROM prev)", "(SELECT j FROM up)")}
SELECT 'saved' AS result, (SELECT j FROM up) AS data, (SELECT id FROM au) AS audit_id`;
  } else if (action === "holiday_delete") {
    sql = `WITH ${P},
del AS (DELETE FROM alert_holiday h USING p WHERE h.holiday = (p.j->>'date')::date
        RETURNING jsonb_build_object('date', h.holiday::text, 'name', h.name) AS j),
${audit("holiday.delete", "(SELECT j FROM del)", "NULL")}
SELECT 'deleted' AS result, (SELECT j FROM del) AS data, (SELECT id FROM au) AS audit_id`;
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
SELECT 'saved' AS result, (SELECT j FROM up) AS data, (SELECT id FROM au) AS audit_id`;
  }
  return { ok: true, action, sql, params: [JSON.stringify(p)] };
}

// ---- JSM 요청 불러오기(Phase 5H) ----
// 요청 번호(예: HELP-123)를 대문자로 맞추고, 허용한 JSM 프로젝트인지 본다.
const JSM_KEY_RE = /^[A-Z][A-Z0-9_]{0,9}-[1-9][0-9]{0,8}$/;
const JSM_MAX_TEXT = 20000;
// JSM 요청의 첨부파일. 접수 웹이 등록 뒤 새 이슈에 올린다(메일 첨부와 같은 한도 15MB, 최대 30개).
const JSM_ATTACH_MAX = 15 * 1024 * 1024;
const JSM_ATTACH_COUNT = 30;
// 고객이 처음 요청할 때 올린 첨부만 옮긴다. Jira 이슈의 attachment에는 나중에 댓글로 올린 파일도 함께 오므로,
// 첨부 시각(created)이 요청 생성 시각에서 이 간격 안에 있는 것만 처음 첨부로 본다(포털·메일로 만든 요청은 첨부가 생성과 함께 붙음).
// 시각을 읽지 못한 첨부는 처음 첨부인지 알 수 없으므로 옮기지 않는다.
const JSM_ATTACH_INITIAL_MS = 60 * 1000;
function jsmInitial(a, issueCreated) {
  const start = Date.parse(issueCreated || "");
  const at = Date.parse(a?.created || "");
  if (Number.isNaN(start) || Number.isNaN(at)) return false;
  return at - start <= JSM_ATTACH_INITIAL_MS;
}
function jsmAttachmentSplit(list, issueCreated) {
  const valid = (Array.isArray(list) ? list : [])
    .filter(a => /^\d{1,15}$/.test(String(a?.id ?? "")) && clean(a?.filename, 255));
  const initial = valid.filter(a => jsmInitial(a, issueCreated));
  return {
    files: initial
      .slice(0, JSM_ATTACH_COUNT)
      .map(a => ({ id: String(a.id), name: clean(a.filename, 255), size: Number(a.size) || 0, mime: clean(a.mimeType, 100) })),
    later: valid.length - initial.length,
  };
}
function jsmAttachments(list, issueCreated) {
  return jsmAttachmentSplit(list, issueCreated).files;
}

function jsmProjects(raw) {
  return String(raw || "").split(",").map(v => v.trim().toUpperCase()).filter(v => /^[A-Z][A-Z0-9_]{0,9}$/.test(v));
}

function jsmKey(raw, projects) {
  const key = str(raw).toUpperCase();
  if (!JSM_KEY_RE.test(key)) return { error: "bad_key" };
  if (!projects.includes(key.split("-")[0])) return { error: "not_allowed_project" };
  return { key };
}

// Atlassian 문서 형식(ADF)을 사람이 읽는 글로 바꾼다. 첨부는 [첨부] 표시만 남긴다.
function adfText(node) {
  const out = [];
  const walk = (n, prefix) => {
    if (!n || typeof n !== "object") return;
    switch (n.type) {
      case "text": out.push(String(n.text || "")); return;
      case "hardBreak": out.push("\n"); return;
      case "mention": out.push(String(n.attrs?.text || "@사용자")); return;
      case "emoji": out.push(String(n.attrs?.text || n.attrs?.shortName || "")); return;
      case "inlineCard": case "blockCard": case "embedCard": out.push(String(n.attrs?.url || "")); return;
      case "date": {
        const ts = Number(n.attrs?.timestamp);
        out.push(Number.isFinite(ts) ? new Date(ts).toISOString().slice(0, 10) : "");
        return;
      }
      case "status": out.push(`[${String(n.attrs?.text || "")}]`); return;
      case "media": case "mediaInline": out.push("[첨부]"); return;
      case "rule": out.push("\n---\n"); return;
      default: break;
    }
    const kids = Array.isArray(n.content) ? n.content : [];
    if (n.type === "bulletList" || n.type === "orderedList") {
      kids.forEach((k, i) => walk(k, n.type === "orderedList" ? `${i + 1}. ` : "- "));
      return;
    }
    if (n.type === "listItem") out.push(prefix || "- ");
    if (n.type === "tableRow") out.push("| ");
    kids.forEach(k => walk(k, ""));
    if (n.type === "tableCell" || n.type === "tableHeader") out.push(" | ");
    if (["paragraph", "heading", "codeBlock", "blockquote", "tableRow", "mediaSingle", "mediaGroup"].includes(n.type)) out.push("\n");
  };
  walk(node, "");
  return out.join("").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function kst(iso) {
  const t = Date.parse(iso || "");
  if (Number.isNaN(t)) return "";
  return new Date(t + 9 * 3600000).toISOString().slice(0, 16).replace("T", " ");
}

// Jira 이슈 응답 → 접수 웹에 넣을 원문. 고객에게 보이는 댓글(jsdPublic이 false가 아닌 것)만 넣는다.
function jsmSource(key, issue, siteUrl) {
  const f = issue?.fields ?? {};
  const summary = clean(f.summary, 255);
  const reporter = clean(f.reporter?.displayName, 100);
  const created = kst(f.created);
  const status = clean(f.status?.name, 60);
  const desc = typeof f.description === "string" ? f.description.trim() : adfText(f.description);
  const lines = [
    `[JSM 요청] ${key}`,
    `제목: ${summary}`,
    reporter ? `요청자: ${reporter}` : "",
    created ? `요청 시각(KST): ${created}` : "",
    status ? `JSM 상태: ${status}` : "",
    "",
    "요청 내용:",
    desc || "(내용 없음)",
  ].filter((v, i) => v !== "" || i === 5);
  let text = lines.join("\n");
  const truncated = text.length > JSM_MAX_TEXT;
  if (truncated) text = text.slice(0, JSM_MAX_TEXT) + "\n…(길어서 뒷부분을 잘랐습니다. 필요한 부분은 JSM에서 확인하세요.)";
  const site = JIRA_RE.test(String(siteUrl || "")) ? siteUrl : "";
  const att = jsmAttachmentSplit(f.attachment, f.created);
  return {
    key,
    summary,
    reporter,
    jsm_status: status,
    url: site ? `${site}/browse/${key}` : "",
    text,
    truncated,
    attachments: att.files,
    // 댓글 등으로 나중에 올라온 첨부 수(옮기지 않음). 화면에 「JSM에서 확인」 안내로 쓴다.
    attachments_later: att.later,
  };
}

// Jira 검색 결과 → 접수 화면 목록. 이미 OpsFlow로 등록한 요청은 Jira 이슈 키를 붙인다.
const JSM_LIST_MAX = 50;
// JSM 조직 필드: 필드 목록에서 서비스 관리 조직 형식의 사용자 정의 필드를 찾는다.
const JSM_ORG_SCHEMA = "com.atlassian.servicedesk:sd-customer-organizations";
function jsmOrgField(fields) {
  const f = (Array.isArray(fields) ? fields : []).find(x => x?.schema?.custom === JSM_ORG_SCHEMA);
  const id = str(f?.id);
  return /^customfield_\d{1,10}$/.test(id) ? id : null;
}

function jsmList(issues, seen, orgField) {
  const done = new Map((Array.isArray(seen) ? seen : []).map(r => [String(r?.jsm_key || ""), r?.jira_key ?? null]));
  return (Array.isArray(issues) ? issues : []).slice(0, JSM_LIST_MAX).map(i => {
    const f = i?.fields ?? {};
    const key = str(i?.key).toUpperCase();
    if (!JSM_KEY_RE.test(key)) return null;
    return {
      key,
      summary: clean(f.summary, 255),
      organization: clean((Array.isArray(orgField && f[orgField]) ? f[orgField] : []).map(o => str(o?.name).trim()).filter(Boolean).join(", "), 120),
      reporter: clean(f.reporter?.displayName, 100),
      created: kst(f.created),
      status: clean(f.status?.name, 60),
      status_category: clean(f.status?.statusCategory?.key, 20),
      registered: done.has(key),
      jira_key: done.get(key) ?? null,
    };
  }).filter(Boolean);
}

module.exports = {
  ROLES, loginFrom, gate, meBody, customerOptions, overviewBody,
  routeRequest, routeTestAudit, slackResult, settingsRequest,
  slackIds, slackKind, slackName, MAX_NAME_IDS,
  jsmProjects, jsmKey, adfText, jsmSource, jsmList, jsmOrgField, JSM_LIST_MAX,
  jsmAttachments, JSM_ATTACH_MAX, JSM_ATTACH_INITIAL_MS,
};
