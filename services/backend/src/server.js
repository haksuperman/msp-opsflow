// OpsFlow 백엔드 서버(Phase 5F). Docker 내부망에서만 받고, frontend nginx가 로그인을 확인한 요청만 넘긴다.
//   GET  /v1/me        로그인한 회원과 역할
//   GET  /v1/overview  설정 화면 현황(고객사 연결, 스위치, 휴무일, 회원, 변경 기록)
//   POST /v1/route     고객사 연결 저장·테스트 메시지·해제(5F.4)
//   POST /v1/settings  스위치·Jira 주소·휴무일·회원(5F.5, 5G.4)
//   GET  /v1/slack-names?ids=U…,C…  Slack 멤버·채널 ID의 이름(2026-12-20). 권한이 없으면 ID만
//   GET  /v1/jsm-requests           최근 30일 JSM 요청 목록(최대 50건, 등록 여부 표시). 접수 권한 필요
//   GET  /v1/jsm-request?key=HELP-1  JSM 요청을 읽어 접수 원문으로(Phase 5H). 접수 권한 필요
//   GET  /v1/jsm-attachment?key=HELP-1&id=123  그 JSM 요청을 처음 접수할 때 올린 첨부파일 내용(15MB까지). 접수 권한 필요
//   GET  /healthz      DB 연결 확인(로그인 필요 없음, 값은 돌려주지 않음)
// 함께 조용한 실패 감시(watch.js)를 5분마다 돌린다. OPSFLOW_OPS_CHANNEL_ID가 없으면 끈다.
// nginx는 X-OpsFlow-Backend-Key(공유 키)와 X-OpsFlow-User(로그인 ID)를 붙인다. 키가 틀리면 403.
"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const { Pool } = require("pg");
const L = require("./logic");
const Q = require("./queries");
const W = require("./watch");

const env = process.env;
const PORT = Number(env.PORT || 8090);
const KEY = env.OPSFLOW_BACKEND_KEY || "";
const SLACK_TOKEN = env.OPSFLOW_SLACK_BOT_TOKEN || "";
const SLACK_API = (env.OPSFLOW_SLACK_API_BASE || "https://slack.com/api").replace(/\/+$/, "");
const JIRA = {
  base: (env.OPSFLOW_JIRA_API_BASE || "").replace(/\/+$/, ""),
  email: env.OPSFLOW_JIRA_EMAIL || "",
  token: env.OPSFLOW_JIRA_API_TOKEN || "",
  project: env.OPSFLOW_JIRA_PROJECT_KEY || "",
  issueType: env.OPSFLOW_JIRA_ISSUE_TYPE_ID || "",
  field: env.OPSFLOW_JIRA_CUSTOMER_FIELD || "",
};
// JSM 요청을 불러올 수 있는 JSM 프로젝트 키(쉼표로 구분). 비어 있으면 JSM 불러오기를 끈다.
const JSM_PROJECTS = L.jsmProjects(env.OPSFLOW_JSM_PROJECT_KEYS);
const MAX_BODY = 8 * 1024;

if (KEY.length < 32) {
  console.error("OPSFLOW_BACKEND_KEY가 없거나 너무 짧습니다(32자 이상).");
  process.exit(1);
}

// PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD는 pg가 환경 변수에서 읽는다.
const pool = new Pool({ max: 4, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000, statement_timeout: 15000 });
pool.on("error", e => console.error(`db pool error: ${e.message}`));

function keyOk(given) {
  const a = Buffer.from(String(given || ""));
  const b = Buffer.from(KEY);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(data),
  });
  res.end(data);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return reject(Object.assign(new Error("json"), { status: 415 }));
    let size = 0;
    let over = false;
    const chunks = [];
    req.on("data", c => {
      size += c.length;
      if (size > MAX_BODY) { over = true; chunks.length = 0; return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (over) return reject(Object.assign(new Error("too large"), { status: 413 }));
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch { reject(Object.assign(new Error("bad json"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

async function one(sql, params) {
  const r = await pool.query(sql, params);
  return r.rows[0] ?? {};
}

// Jira 고객사 선택지. 60초 동안 기억해 화면을 열 때마다 Jira를 부르지 않는다.
let jiraCache = { at: 0, options: null };
async function jiraOptions() {
  if (!JIRA.base || !JIRA.email || !JIRA.token || !JIRA.project || !JIRA.issueType || !JIRA.field) {
    return { options: null, error: "Jira 설정이 없습니다(OPSFLOW_JIRA_*)." };
  }
  if (jiraCache.options && Date.now() - jiraCache.at < 60000) return { options: jiraCache.options, error: "" };
  try {
    const url = `${JIRA.base}/rest/api/3/issue/createmeta/${encodeURIComponent(JIRA.project)}/issuetypes/${encodeURIComponent(JIRA.issueType)}?maxResults=200`;
    const auth = Buffer.from(`${JIRA.email}:${JIRA.token}`).toString("base64");
    const r = await fetch(url, { headers: { Authorization: `Basic ${auth}`, Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`Jira HTTP ${r.status}`);
    const options = L.customerOptions(await r.json(), JIRA.field);
    jiraCache = { at: Date.now(), options };
    return { options, error: "" };
  } catch (e) {
    return { options: null, error: String(e.message || e).slice(0, 200) };
  }
}

// JSM 요청 하나를 같은 Jira 사이트에서 읽는다(서비스 계정이 그 JSM 프로젝트를 볼 수 있어야 함).
async function jsmIssue(key) {
  if (!JIRA.base || !JIRA.email || !JIRA.token) return { error: "jira_not_configured" };
  const url = `${JIRA.base}/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary,description,reporter,created,status,project,attachment`;
  const auth = Buffer.from(`${JIRA.email}:${JIRA.token}`).toString("base64");
  try {
    const r = await fetch(url, { headers: { Authorization: `Basic ${auth}`, Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    if (r.status === 404) return { error: "not_found" };
    if (r.status === 401 || r.status === 403) return { error: "jira_denied" };
    if (!r.ok) return { error: `jira_http_${r.status}` };
    const issue = await r.json();
    if (String(issue?.key || "").toUpperCase() !== key) return { error: "moved", moved_to: String(issue?.key || "").slice(0, 30) };
    return { issue };
  } catch (e) {
    return { error: e.name === "TimeoutError" ? "jira_timeout" : "jira_unreachable" };
  }
}

// 첨부파일 내용. redirect=false면 Jira가 내용을 바로 준다(미디어 서버로 넘기지 않아 인증 헤더가 그대로 쓰임).
async function jsmAttachmentContent(id) {
  const auth = Buffer.from(`${JIRA.email}:${JIRA.token}`).toString("base64");
  try {
    const r = await fetch(`${JIRA.base}/rest/api/3/attachment/content/${encodeURIComponent(id)}?redirect=false`,
      { headers: { Authorization: `Basic ${auth}`, Accept: "*/*" }, signal: AbortSignal.timeout(60000) });
    if (r.status === 401 || r.status === 403) return { error: "jira_denied" };
    if (!r.ok) return { error: `jira_http_${r.status}` };
    const data = Buffer.from(await r.arrayBuffer());
    if (data.length > L.JSM_ATTACH_MAX) return { error: "over_limit" };
    return { data };
  } catch (e) {
    return { error: e.name === "TimeoutError" ? "jira_timeout" : "jira_unreachable" };
  }
}

// JSM 조직(Organizations) 필드 ID는 사이트마다 다르므로 필드 목록에서 찾아 기억한다.
// 찾지 못하면 null을 기억하고 조직 없이 목록을 보여 준다. 조회가 실패하면 다음 요청에서 다시 찾는다.
let jsmOrgField;
async function jsmOrgFieldId(auth) {
  if (jsmOrgField !== undefined) return jsmOrgField;
  try {
    const r = await fetch(`${JIRA.base}/rest/api/3/field`, {
      headers: { Authorization: `Basic ${auth}`, Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return null;
    jsmOrgField = L.jsmOrgField(await r.json());
    return jsmOrgField;
  } catch {
    return null;
  }
}

// 정해 둔 JSM 프로젝트의 최근 요청을 최신순으로 읽는다.
async function jsmSearch() {
  if (!JIRA.base || !JIRA.email || !JIRA.token) return { error: "jira_not_configured" };
  const auth = Buffer.from(`${JIRA.email}:${JIRA.token}`).toString("base64");
  const orgField = await jsmOrgFieldId(auth);
  const jql = `project in (${JSM_PROJECTS.map(p => `"${p}"`).join(",")}) AND created >= -30d ORDER BY created DESC`;
  try {
    const r = await fetch(`${JIRA.base}/rest/api/3/search/jql`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ jql, fields: ["summary", "reporter", "created", "status", ...(orgField ? [orgField] : [])], maxResults: L.JSM_LIST_MAX }),
      signal: AbortSignal.timeout(20000),
    });
    if (r.status === 401 || r.status === 403) return { error: "jira_denied" };
    if (r.status === 400) return { error: "jira_bad_query" };
    if (!r.ok) return { error: `jira_http_${r.status}` };
    const b = await r.json();
    return { issues: Array.isArray(b?.issues) ? b.issues : [], orgField };
  } catch (e) {
    return { error: e.name === "TimeoutError" ? "jira_timeout" : "jira_unreachable" };
  }
}

async function slackPost(channel, text) {
  if (!SLACK_TOKEN) return "not_configured";
  try {
    const r = await fetch(`${SLACK_API}/chat.postMessage`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SLACK_TOKEN}`, "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ channel, text, unfurl_links: false, unfurl_media: false }),
      signal: AbortSignal.timeout(10000),
    });
    const b = await r.json().catch(() => ({}));
    if (b.ok === true) return "";
    return String(b.error || `http_${r.status}`).slice(0, 100);
  } catch (e) {
    return String(e.name === "TimeoutError" ? "timeout" : "unreachable");
  }
}

// Slack ID → 이름. 성공은 10분, 실패는 1분 기억해 화면을 열 때마다 Slack을 부르지 않는다.
const nameCache = new Map();
async function slackLookup(id) {
  const hit = nameCache.get(id);
  if (hit && Date.now() < hit.until) return hit.value;
  let value;
  if (!SLACK_TOKEN) value = { error: "not_configured" };
  else {
    const kind = L.slackKind(id);
    const method = kind === "user" ? "users.info" : "conversations.info";
    const q = kind === "user" ? `user=${encodeURIComponent(id)}` : `channel=${encodeURIComponent(id)}`;
    try {
      const r = await fetch(`${SLACK_API}/${method}?${q}`, {
        headers: { Authorization: `Bearer ${SLACK_TOKEN}` },
        signal: AbortSignal.timeout(8000),
      });
      value = L.slackName(kind, await r.json().catch(() => ({ ok: false, error: `http_${r.status}` })));
    } catch (e) {
      value = { error: e.name === "TimeoutError" ? "timeout" : "unreachable" };
    }
  }
  nameCache.set(id, { value, until: Date.now() + (value.name ? 600000 : 60000) });
  if (nameCache.size > 2000) nameCache.delete(nameCache.keys().next().value);
  return value;
}

async function slackNames(ids) {
  const names = {};
  const errors = {};
  const missing = new Set();
  // 한 번에 5개씩. Slack 요청 한도(분당 수십 건)를 넘지 않게 한다.
  for (let i = 0; i < ids.length; i += 5) {
    const part = ids.slice(i, i + 5);
    const got = await Promise.all(part.map(slackLookup));
    part.forEach((id, k) => {
      const v = got[k];
      if (v.name) names[id] = { name: v.name, note: v.note || "" };
      else {
        errors[id] = v.error;
        if (v.error === "missing_scope") missing.add(v.needed || (L.slackKind(id) === "user" ? "users:read" : "channels:read"));
      }
    });
    if (missing.size && part.every(id => errors[id] === "missing_scope")) {
      // 권한이 없으면 남은 ID도 같은 결과다. 더 부르지 않는다.
      for (const rest of ids.slice(i + 5)) if (!names[rest] && !errors[rest]) errors[rest] = "skipped";
    }
  }
  return { names, errors, missing_scope: [...missing] };
}

async function handle(req, res) {
  const url = new URL(req.url, "http://backend");
  const path = url.pathname;
  if (path === "/healthz" && req.method === "GET") {
    try { await pool.query("SELECT 1"); return send(res, 200, { status: "ok" }); }
    catch { return send(res, 503, { status: "db_unavailable" }); }
  }
  if (!keyOk(req.headers["x-opsflow-backend-key"])) return send(res, 403, { status: "forbidden", reason: "bad_key" });
  const login = L.loginFrom(req.headers["x-opsflow-user"]);

  if (path === "/v1/me" && req.method === "GET") {
    const row = await one(Q.MEMBER, [login]);
    const g = L.gate(login, row.member);
    return g.ok ? send(res, 200, L.meBody(row.member)) : send(res, g.status, g.body);
  }

  if (path === "/v1/overview" && req.method === "GET") {
    const row = await one(Q.OVERVIEW, [login]);
    const g = L.gate(login, row.member);
    if (!g.ok) return send(res, g.status, g.body);
    const j = await jiraOptions();
    return send(res, 200, L.overviewBody(g.role, row, j.options, j.error));
  }

  if (path === "/v1/slack-names" && req.method === "GET") {
    const row = await one(Q.MEMBER, [login]);
    const g = L.gate(login, row.member);
    if (!g.ok) return send(res, g.status, g.body);
    const ids = L.slackIds(url.searchParams.get("ids"));
    return send(res, 200, { status: "ok", ...(await slackNames(ids)) });
  }

  if (path === "/v1/jsm-requests" && req.method === "GET") {
    const row = await one(Q.MEMBER, [login]);
    const g = L.gate(login, row.member);
    if (!g.ok) return send(res, g.status, g.body);
    if (!L.ROLES[g.role].can_intake) return send(res, 403, { status: "forbidden", reason: "no_intake" });
    if (!JSM_PROJECTS.length) return send(res, 503, { status: "not_configured", reason: "jsm_off" });
    const got = await jsmSearch();
    if (got.error) return send(res, 502, { status: "jira_error", reason: got.error });
    const keys = got.issues.map(i => String(i?.key || "").toUpperCase());
    const seen = keys.length ? (await one(Q.JSM_SEEN, [keys])).seen : [];
    return send(res, 200, { status: "ok", projects: JSM_PROJECTS, items: L.jsmList(got.issues, seen, got.orgField) });
  }

  if (path === "/v1/jsm-request" && req.method === "GET") {
    const k = L.jsmKey(url.searchParams.get("key"), JSM_PROJECTS);
    const row = await one(Q.JSM_REQUEST, [login, k.key || ""]);
    const g = L.gate(login, row.member);
    if (!g.ok) return send(res, g.status, g.body);
    if (!L.ROLES[g.role].can_intake) return send(res, 403, { status: "forbidden", reason: "no_intake" });
    if (!JSM_PROJECTS.length) return send(res, 503, { status: "not_configured", reason: "jsm_off" });
    if (k.error) return send(res, 400, { status: "invalid", reason: k.error, projects: JSM_PROJECTS });
    if (row.seen) return send(res, 409, { status: "duplicate", key: k.key, jira_key: row.seen.jira_key ?? null, intake_id: row.seen.intake_id });
    const got = await jsmIssue(k.key);
    if (got.error) {
      const status = got.error === "not_found" || got.error === "moved" ? 404 : 502;
      return send(res, status, { status: "jira_error", reason: got.error, ...(got.moved_to ? { moved_to: got.moved_to } : {}) });
    }
    return send(res, 200, { status: "ok", ...L.jsmSource(k.key, got.issue, row.site) });
  }

  if (path === "/v1/jsm-attachment" && req.method === "GET") {
    const row = await one(Q.MEMBER, [login]);
    const g = L.gate(login, row.member);
    if (!g.ok) return send(res, g.status, g.body);
    if (!L.ROLES[g.role].can_intake) return send(res, 403, { status: "forbidden", reason: "no_intake" });
    if (!JSM_PROJECTS.length) return send(res, 503, { status: "not_configured", reason: "jsm_off" });
    const k = L.jsmKey(url.searchParams.get("key"), JSM_PROJECTS);
    if (k.error) return send(res, 400, { status: "invalid", reason: k.error });
    const id = String(url.searchParams.get("id") || "");
    if (!/^\d{1,15}$/.test(id)) return send(res, 400, { status: "invalid", reason: "bad_id" });
    // 그 요청에 처음부터 달린 첨부인지 확인한 뒤에만 내려받는다(다른 이슈나 댓글로 나중에 올린 첨부는 꺼내지 않음).
    const got = await jsmIssue(k.key);
    if (got.error) return send(res, got.error === "not_found" || got.error === "moved" ? 404 : 502, { status: "jira_error", reason: got.error });
    const att = L.jsmAttachments(got.issue?.fields?.attachment, got.issue?.fields?.created).find(a => a.id === id);
    if (!att) return send(res, 404, { status: "not_found", reason: "no_attachment" });
    if (att.size > L.JSM_ATTACH_MAX) return send(res, 413, { status: "too_large", reason: "over_limit" });
    const file = await jsmAttachmentContent(id);
    if (file.error) return send(res, 502, { status: "jira_error", reason: file.error });
    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": file.data.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    return res.end(file.data);
  }

  if (path === "/v1/route" && req.method === "POST") {
    const body = await readJson(req);
    const row = await one(Q.ROUTE_REQUEST, [login, String(body?.option_id ?? "")]);
    const r = L.routeRequest(login, body, row);
    if (!r.ok) return send(res, r.status, r.body);
    if (r.action === "test") {
      const error = await slackPost(r.test.channel_id, r.test.text);
      const a = L.routeTestAudit(login, r.target, r.test, error);
      const au = await one(a.sql, a.params);
      return send(res, 200, { status: "ok", result: "tested", audit_id: au.id ?? null, slack: L.slackResult(error) });
    }
    const w = await one(r.sql, r.params);
    if (w.result === "not_found") return send(res, 404, { status: "invalid", reason: "not_found" });
    const out = { status: "ok", result: String(w.result || ""), audit_id: w.audit_id ?? null };
    if (w.route) out.route = w.route;
    return send(res, 200, out);
  }

  if (path === "/v1/settings" && req.method === "POST") {
    const body = await readJson(req);
    const row = await one(Q.SETTINGS_REQUEST, [login, String(body?.login ?? ""), String(body?.date ?? "")]);
    const r = L.settingsRequest(login, body, row);
    if (!r.ok) return send(res, r.status, r.body);
    const w = await one(r.sql, r.params);
    return send(res, 200, { status: "ok", action: r.action, result: String(w.result || ""), data: w.data ?? null, audit_id: w.audit_id ?? null });
  }

  return send(res, 404, { status: "not_found" });
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  try {
    await handle(req, res);
  } catch (e) {
    if (e && e.status) send(res, e.status, { status: "invalid", reason: e.status === 413 ? "too_large" : e.status === 415 ? "json_only" : "bad_json" });
    else {
      console.error(`error ${req.method} ${req.url}: ${e && e.message}`);
      if (!res.headersSent) send(res, 500, { status: "error" });
    }
  } finally {
    // 값은 남기지 않는다. 경로, 결과 코드, 걸린 시간만.
    if (!req.url.startsWith("/healthz")) console.log(`${req.method} ${req.url.split("?")[0]} ${res.statusCode} ${Date.now() - started}ms`);
  }
});
server.requestTimeout = 30000;
server.listen(PORT, () => console.log(`opsflow-backend listening on ${PORT}`));

const WATCH = W.config(env);
let watchTimer = null;
if (WATCH.enabled) {
  const tick = () => W.runOnce(pool, new Date(), slackPost, WATCH).catch(e => console.error(`watch error: ${e.message}`));
  setTimeout(tick, 30000).unref();
  watchTimer = setInterval(tick, WATCH.intervalMs);
  watchTimer.unref();
  console.log(`watch on: briefing ${WATCH.deadlines.briefing}, check ${WATCH.deadlines.check} KST`);
} else {
  console.log("watch off: OPSFLOW_OPS_CHANNEL_ID not set");
}

function stop() {
  if (watchTimer) clearInterval(watchTimer);
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
