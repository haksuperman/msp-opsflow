// 서버 통합 테스트. 실제 PostgreSQL에 새 DB를 만들어 마이그레이션 0001~0010을 적용하고,
// 가짜 Slack·Jira 서버를 띄운 뒤 서버를 실행해 HTTP로 부른다.
// OPSFLOW_TEST_PG_SUPER(예: postgres://postgres@localhost:5432/postgres)가 없으면 건너뛴다.
// 그 PostgreSQL에는 opsflow_n8n, opsflow_backend 역할이 있어야 한다(Phase 1C, 1C.6, Phase 5A).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { Client, Pool } = require("pg");
const W = require("../src/watch");

const SUPER = process.env.OPSFLOW_TEST_PG_SUPER;
const DB = "opsflow_backend_test";
const KEY = "k".repeat(40);
const MIG = path.join(__dirname, "../../../db/migrations");

function listen(handler) {
  return new Promise(r => { const s = http.createServer(handler); s.listen(0, "127.0.0.1", () => r(s)); });
}

test("백엔드 통합", { skip: !SUPER && "OPSFLOW_TEST_PG_SUPER 없음" }, async t => {
  const su = new Client({ connectionString: SUPER });
  await su.connect();
  await su.query(`DROP DATABASE IF EXISTS ${DB}`);
  await su.query(`CREATE DATABASE ${DB} OWNER opsflow_n8n`);
  await su.end();
  const u = new URL(SUPER);
  u.pathname = `/${DB}`;
  const db = new Client({ connectionString: u.toString() });
  await db.connect();
  await db.query("SET ROLE opsflow_n8n");
  for (const f of fs.readdirSync(MIG).filter(f => f.endsWith(".sql")).sort()) await db.query(fs.readFileSync(path.join(MIG, f), "utf8"));
  await db.query(`GRANT CONNECT ON DATABASE ${DB} TO opsflow_backend`);
  await db.query(`INSERT INTO opsflow_member (login, role, display_name) VALUES
    ('admin-sample', 'admin', '가상 관리자'), ('op-sample', 'operator', ''), ('viewer-sample', 'viewer', ''), ('off-sample', 'operator', '')`);
  await db.query(`UPDATE opsflow_member SET enabled = false WHERE login = 'off-sample'`);
  await db.query(`INSERT INTO alert_route (customer_option_id, customer_name, channel_id) VALUES ('10001', 'A고객사', 'C10000001')`);

  const slackCalls = [];
  let slackScope = true;
  const slackGets = [];
  const slack = await listen((req, res) => {
    if (req.method === "GET") {
      // users.info / conversations.info(이름 읽기). 0 여섯 개로 끝나면 없는 ID로 흉내 낸다.
      const u = new URL(req.url, "http://x");
      slackGets.push(u.pathname);
      res.setHeader("Content-Type", "application/json");
      const id = u.searchParams.get("user") || u.searchParams.get("channel") || "";
      if (!slackScope) return res.end(JSON.stringify({ ok: false, error: "missing_scope", needed: u.pathname.includes("users") ? "users:read" : "channels:read" }));
      if (/0{6}$/.test(id)) return res.end(JSON.stringify({ ok: false, error: u.pathname.includes("users") ? "user_not_found" : "channel_not_found" }));
      if (u.pathname === "/users.info") return res.end(JSON.stringify({ ok: true, user: { name: "sample", profile: { display_name: "", real_name: "가상 담당" } } }));
      return res.end(JSON.stringify({ ok: true, channel: { name: "a고객사-알림", is_archived: false } }));
    }
    let b = ""; req.on("data", c => (b += c)); req.on("end", () => {
      const j = JSON.parse(b); slackCalls.push({ auth: req.headers.authorization, ...j });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(/0{6}$/.test(j.channel) ? { ok: false, error: "not_in_channel" } : { ok: true }));
    });
  });
  let jiraFail = false;
  const jiraIssueGets = [];
  const jiraSearches = [];
  const jiraAttachGets = [];
  const jira = await listen((req, res) => {
    if (jiraFail || req.headers.authorization !== `Basic ${Buffer.from("bot@example.com:jira-token").toString("base64")}`) { res.statusCode = 401; return res.end("{}"); }
    res.setHeader("Content-Type", "application/json");
    const iu = new URL(req.url, "http://x");
    if (iu.pathname === "/rest/api/3/field") {
      return res.end(JSON.stringify([
        { id: "summary", schema: { type: "string", system: "summary" } },
        { id: "customfield_20001", schema: { type: "array", custom: "com.atlassian.servicedesk:sd-customer-organizations" } },
      ]));
    }
    if (iu.pathname === "/rest/api/3/search/jql" && req.method === "POST") {
      let b = ""; req.on("data", c => (b += c)); req.on("end", () => {
        jiraSearches.push(JSON.parse(b));
        res.end(JSON.stringify({ issues: [
          { key: "HELP-31", fields: { summary: "가상 새 요청", created: "2026-12-20T02:00:00.000+0000", status: { name: "대기 중", statusCategory: { key: "new" } }, reporter: { displayName: "가상 고객 B" }, customfield_20001: [{ id: "1", name: "가상 B고객사" }, { id: "2", name: "가상 C고객사" }] } },
          { key: "HELP-30", fields: { summary: "가상 등록한 요청", created: "2026-12-19T02:00:00.000+0000", status: { name: "진행 중", statusCategory: { key: "indeterminate" } }, reporter: { displayName: "가상 고객" } } },
          { key: "bad key", fields: {} },
        ] }));
      });
      return;
    }
    if (iu.pathname.startsWith("/rest/api/3/attachment/content/")) {
      // 가상 첨부 내용. redirect=false로 불러야 바로 내용을 준다.
      jiraAttachGets.push(iu.pathname.split("/").pop() + "?" + iu.searchParams.toString());
      res.setHeader("Content-Type", "text/plain");
      return res.end("가상 오류 로그");
    }
    if (iu.pathname.startsWith("/rest/api/3/issue/") && !iu.pathname.includes("createmeta")) {
      // 가상 JSM 요청. HELP-404는 없는 요청, HELP-7은 다른 번호로 옮겨진 요청으로 흉내 낸다.
      const key = decodeURIComponent(iu.pathname.split("/").pop());
      jiraIssueGets.push(key);
      if (key === "HELP-404") { res.statusCode = 404; return res.end("{}"); }
      return res.end(JSON.stringify({ key: key === "HELP-7" ? "HELP-8" : key, fields: {
        summary: "가상 VPN 접속 오류", created: "2026-12-20T00:30:00.000+0000", status: { name: "대기 중" },
        reporter: { displayName: "가상 고객" },
        attachment: [
          { id: "501", filename: "가상-오류로그.txt", size: 20, mimeType: "text/plain", created: "2026-12-20T00:30:02.000+0000" },
          { id: "502", filename: "가상-큰파일.zip", size: 20 * 1024 * 1024, mimeType: "application/zip", created: "2026-12-20T00:30:03.000+0000" },
          { id: "503", filename: "가상-댓글첨부.png", size: 30, mimeType: "image/png", created: "2026-12-20T01:00:00.000+0000" },
          { id: "504", filename: "가상-시각없음.txt", size: 10, mimeType: "text/plain" },
          { id: "bad", filename: "무시", created: "2026-12-20T00:30:02.000+0000" },
        ],
        description: { type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text: "어제부터 VPN이 끊깁니다." }] }] },
        comment: { comments: [
          { created: "2026-12-20T01:00:00.000+0000", author: { displayName: "가상 상담원" }, jsdPublic: true, body: { type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text: "재부팅해 보셨나요?" }] }] } },
          { created: "2026-12-20T01:05:00.000+0000", author: { displayName: "가상 상담원" }, jsdPublic: false, body: { type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text: "내부 메모" }] }] } },
        ] },
      } }));
    }
    res.end(JSON.stringify({ fields: [{ fieldId: "customfield_1", allowedValues: [{ id: 10001, value: "A고객사" }, { id: 10002, value: "B고객사" }] }] }));
  });

  const port = 18090 + Math.floor(Math.random() * 500);
  const child = spawn(process.execPath, [path.join(__dirname, "../src/server.js")], {
    env: {
      PATH: process.env.PATH, PORT: String(port), OPSFLOW_BACKEND_KEY: KEY,
      PGHOST: u.hostname, PGPORT: u.port || "5432", PGDATABASE: DB, PGUSER: "opsflow_backend", PGPASSWORD: process.env.OPSFLOW_TEST_PG_ADMIN_PASSWORD || "",
      OPSFLOW_SLACK_BOT_TOKEN: "xoxb-test", OPSFLOW_SLACK_API_BASE: `http://127.0.0.1:${slack.address().port}`,
      OPSFLOW_JIRA_API_BASE: `http://127.0.0.1:${jira.address().port}`, OPSFLOW_JIRA_EMAIL: "bot@example.com", OPSFLOW_JIRA_API_TOKEN: "jira-token",
      OPSFLOW_JIRA_PROJECT_KEY: "OPS", OPSFLOW_JIRA_ISSUE_TYPE_ID: "10000", OPSFLOW_JIRA_CUSTOMER_FIELD: "customfield_1",
      OPSFLOW_JSM_PROJECT_KEYS: "HELP",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", d => (log += d)); child.stderr.on("data", d => (log += d));
  t.after(async () => { child.kill(); slack.close(); jira.close(); await db.end(); });
  for (let i = 0; i < 50 && !log.includes("listening"); i++) await new Promise(r => setTimeout(r, 100));

  const call = async (method, p, user, body, extra = {}) => {
    const headers = { "X-OpsFlow-Backend-Key": KEY, ...extra };
    if (user) headers["X-OpsFlow-User"] = user;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };

  await t.test("키와 회원 확인", async () => {
    assert.equal((await call("GET", "/v1/me", "admin-sample", undefined, { "X-OpsFlow-Backend-Key": "wrong" })).status, 403);
    assert.equal((await call("GET", "/healthz")).body.status, "ok");
    assert.equal((await call("GET", "/v1/me", "")).body.reason, "no_login");
    assert.equal((await call("GET", "/v1/me", "nobody")).body.reason, "not_registered");
    assert.equal((await call("GET", "/v1/me", "off-sample")).body.reason, "disabled");
    const me = await call("GET", "/v1/me", "viewer-sample");
    assert.equal(me.status, 200);
    assert.equal(me.body.role_label, "조회");
  });

  await t.test("현황", async () => {
    const o = await call("GET", "/v1/overview", "viewer-sample");
    assert.equal(o.status, 200);
    assert.deepEqual(o.body.customers.map(c => [c.name, c.state]), [["B고객사", "no_channel"], ["A고객사", "connected"]]);
    assert.equal(o.body.members, null);
    assert.equal((await call("GET", "/v1/overview", "admin-sample")).body.members.length, 4);
  });

  await t.test("Slack 이름", async () => {
    const r = await call("GET", "/v1/slack-names?ids=C10000001,U10000001,U10000000,bad,C10000001", "viewer-sample");
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.names, { C10000001: { name: "#a고객사-알림", note: "" }, U10000001: { name: "가상 담당", note: "" } });
    assert.deepEqual(r.body.errors, { U10000000: "user_not_found" });
    assert.deepEqual(r.body.missing_scope, []);
    const n = slackGets.length;
    await call("GET", "/v1/slack-names?ids=C10000001,U10000001", "viewer-sample");
    assert.equal(slackGets.length, n, "두 번째는 기억해 둔 값");
    slackScope = false;
    const m = await call("GET", "/v1/slack-names?ids=U20000001,C20000001", "viewer-sample");
    assert.deepEqual(m.body.names, {});
    assert.deepEqual(m.body.missing_scope.sort(), ["channels:read", "users:read"]);
    slackScope = true;
    assert.equal((await call("GET", "/v1/slack-names?ids=U10000001", "nobody")).status, 403);
  });

  await t.test("JSM 요청 불러오기", async () => {
    await db.query(`UPDATE alert_setting SET jira_site_url = 'https://example.atlassian.net' WHERE id = 1`);
    assert.equal((await call("GET", "/v1/jsm-request?key=HELP-1", "viewer-sample")).body.reason, "no_intake");
    assert.equal((await call("GET", "/v1/jsm-request?key=OPS-1", "op-sample")).body.reason, "not_allowed_project");
    assert.equal((await call("GET", "/v1/jsm-request?key=nope", "op-sample")).body.reason, "bad_key");
    const r = await call("GET", "/v1/jsm-request?key=help-12", "op-sample");
    assert.equal(r.status, 200);
    assert.equal(r.body.status, "ok");
    assert.equal(r.body.jsm_status, "대기 중");
    assert.equal(r.body.key, "HELP-12");
    assert.equal(r.body.url, "https://example.atlassian.net/browse/HELP-12");
    assert.match(r.body.text, /^\[JSM 요청\] HELP-12\n제목: 가상 VPN 접속 오류/);
    assert.match(r.body.text, /요청 시각\(KST\): 2026-12-20 09:30/);
    assert.match(r.body.text, /어제부터 VPN이 끊깁니다/);
    assert.doesNotMatch(r.body.text, /재부팅해 보셨나요|내부 메모|댓글/);
    assert.equal(r.body.comments, undefined);
    assert.deepEqual(r.body.attachments, [
      { id: "501", name: "가상-오류로그.txt", size: 20, mime: "text/plain" },
      { id: "502", name: "가상-큰파일.zip", size: 20 * 1024 * 1024, mime: "application/zip" },
    ], "고객이 처음 요청할 때 올린 첨부만 옮긴다");
    assert.equal(r.body.attachments_later, 2, "댓글로 나중에 올린 첨부와 시각을 모르는 첨부는 옮기지 않고 수만 알린다");
    assert.equal((await call("GET", "/v1/jsm-request?key=HELP-404", "op-sample")).body.reason, "not_found");
    assert.equal((await call("GET", "/v1/jsm-request?key=HELP-7", "op-sample")).body.moved_to, "HELP-8");
    await db.query(`INSERT INTO jsm_request (jsm_key, intake_id, jira_key) VALUES ('HELP-30', 'opsflow-1', 'OPS-9')`);
    const n = jiraIssueGets.length;
    const d = await call("GET", "/v1/jsm-request?key=HELP-30", "op-sample");
    assert.equal(d.status, 409);
    assert.equal(d.body.jira_key, "OPS-9");
    assert.equal(jiraIssueGets.length, n, "이미 등록한 요청은 Jira를 부르지 않는다");
  });

  await t.test("JSM 첨부파일 내려받기", async () => {
    const raw = async (p, user) => {
      const r = await fetch(`http://127.0.0.1:${port}${p}`, { headers: { "X-OpsFlow-Backend-Key": KEY, "X-OpsFlow-User": user } });
      return { status: r.status, type: r.headers.get("content-type"), text: await r.text() };
    };
    assert.equal((await raw("/v1/jsm-attachment?key=HELP-12&id=501", "viewer-sample")).status, 403);
    assert.equal((await raw("/v1/jsm-attachment?key=OPS-1&id=501", "op-sample")).status, 400);
    assert.equal((await raw("/v1/jsm-attachment?key=HELP-12&id=abc", "op-sample")).status, 400);
    assert.equal((await raw("/v1/jsm-attachment?key=HELP-12&id=999", "op-sample")).status, 404, "그 요청의 첨부가 아니면 내려받지 않는다");
    assert.equal((await raw("/v1/jsm-attachment?key=HELP-12&id=503", "op-sample")).status, 404, "댓글로 나중에 올린 첨부는 내려받지 않는다");
    assert.equal((await raw("/v1/jsm-attachment?key=HELP-12&id=502", "op-sample")).status, 413);
    const ok = await raw("/v1/jsm-attachment?key=HELP-12&id=501", "op-sample");
    assert.equal(ok.status, 200);
    assert.equal(ok.type, "application/octet-stream");
    assert.equal(ok.text, "가상 오류 로그");
    assert.deepEqual(jiraAttachGets, ["501?redirect=false"]);
  });

  await t.test("JSM 최근 요청 목록", async () => {
    assert.equal((await call("GET", "/v1/jsm-requests", "viewer-sample")).body.reason, "no_intake");
    const r = await call("GET", "/v1/jsm-requests", "op-sample");
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.projects, ["HELP"]);
    assert.equal(jiraSearches.at(-1).jql, 'project in ("HELP") AND created >= -30d ORDER BY created DESC');
    assert.equal(jiraSearches.at(-1).maxResults, 50);
    assert.ok(jiraSearches.at(-1).fields.includes("customfield_20001"));
    assert.deepEqual(r.body.items, [
      { key: "HELP-31", summary: "가상 새 요청", organization: "가상 B고객사, 가상 C고객사", reporter: "가상 고객 B", created: "2026-12-20 11:00", status: "대기 중", status_category: "new", registered: false, jira_key: null },
      { key: "HELP-30", summary: "가상 등록한 요청", organization: "", reporter: "가상 고객", created: "2026-12-19 11:00", status: "진행 중", status_category: "indeterminate", registered: true, jira_key: "OPS-9" },
    ]);
    jiraFail = true;
    const f = await call("GET", "/v1/jsm-requests", "op-sample");
    jiraFail = false;
    assert.equal(f.status, 502);
    assert.equal(f.body.reason, "jira_denied");
  });

  await t.test("고객사 연결", async () => {
    assert.equal((await call("POST", "/v1/route", "viewer-sample", { action: "save" })).body.reason, "read_only");
    const bad = await call("POST", "/v1/route", "op-sample", { action: "save", option_id: "10002", customer_name: "B고객사", channel_id: "general" });
    assert.equal(bad.status, 400);
    assert.ok(bad.body.errors.channel_id);
    const tst = await call("POST", "/v1/route", "op-sample", { action: "test", option_id: "10002", customer_name: "B고객사", channel_id: "C20000011", owner: "U20000001" });
    assert.deepEqual(tst.body.slack, { ok: true });
    assert.equal(slackCalls.at(-1).auth, "Bearer xoxb-test");
    assert.match(slackCalls.at(-1).text, /<@U20000001>/);
    const nb = await call("POST", "/v1/route", "op-sample", { action: "test", option_id: "10002", customer_name: "B고객사", channel_id: "C21000000" });
    assert.equal(nb.body.slack.error, "not_in_channel");
    const save = await call("POST", "/v1/route", "op-sample", { action: "save", option_id: "10002", customer_name: "B'고객사$$", channel_id: "C20000011", owner: "U20000001" });
    assert.equal(save.body.result, "saved");
    assert.equal(save.body.route.customer_name, "B'고객사$$");
    const noReason = await call("POST", "/v1/route", "op-sample", { action: "save", option_id: "10002", customer_name: "B고객사", channel_id: "C20000009" });
    assert.ok(noReason.body.errors.reason);
    const del = await call("POST", "/v1/route", "op-sample", { action: "disconnect", option_id: "10002", reason: "테스트" });
    assert.equal(del.body.result, "deleted");
    assert.equal((await call("POST", "/v1/route", "op-sample", { action: "disconnect", option_id: "10002", reason: "x" })).status, 400);
    const a = await db.query("SELECT action FROM admin_audit ORDER BY id");
    assert.deepEqual(a.rows.map(r => r.action), ["route.test", "route.test", "route.create", "route.delete"]);
  });

  await t.test("설정 변경", async () => {
    assert.equal((await call("POST", "/v1/settings", "op-sample", { action: "switches", enabled: true })).body.reason, "admin_only");
    assert.equal((await call("POST", "/v1/settings", "admin-sample", { action: "switches", check_enabled: true })).body.result, "saved");
    assert.ok((await call("POST", "/v1/settings", "admin-sample", { action: "switches", enabled: false, reason: "x" })).body.errors.switches, "전체 스위치는 끌 수 없음");
    assert.equal((await call("POST", "/v1/settings", "admin-sample", { action: "jira_url", jira_site_url: "https://Example.atlassian.net/" })).body.data.jira_site_url, "https://example.atlassian.net");
    assert.equal((await call("POST", "/v1/settings", "admin-sample", { action: "ai_reset", reason: "x" })).body.reason, "bad_action", "AI 판단 지우기는 없앰");
    assert.equal((await call("POST", "/v1/settings", "op-sample", { action: "holiday_add", date: "2027-01-01", name: "신정" })).body.result, "saved");
    assert.equal((await call("POST", "/v1/settings", "op-sample", { action: "holiday_delete", date: "2027-01-01" })).body.result, "deleted");
    assert.ok((await call("POST", "/v1/settings", "op-sample", { action: "holiday_delete", date: "2027-01-01" })).body.errors.date);
    assert.match((await call("POST", "/v1/settings", "admin-sample", { action: "member_save", login: "admin-sample", role: "viewer", display_name: "가상 관리자" })).body.errors.role, /마지막 관리자/);
    assert.equal((await call("POST", "/v1/settings", "admin-sample", { action: "member_save", login: "new-sample", role: "engineer", display_name: "새 회원" })).body.result, "saved");
    const s = await db.query("SELECT check_enabled, jira_site_url FROM alert_setting");
    assert.deepEqual(s.rows[0], { check_enabled: true, jira_site_url: "https://example.atlassian.net" });
  });

  await t.test("요청 형식", async () => {
    const r = await fetch(`http://127.0.0.1:${port}/v1/settings`, { method: "POST", headers: { "X-OpsFlow-Backend-Key": KEY, "X-OpsFlow-User": "admin-sample", "Content-Type": "text/plain" }, body: "x" });
    assert.equal(r.status, 415);
    const big = await call("POST", "/v1/settings", "admin-sample", { action: "holiday_add", name: "x".repeat(9000) });
    assert.equal(big.status, 413);
    assert.equal((await call("GET", "/v1/nothing", "admin-sample")).status, 404);
  });

  await t.test("Jira 실패해도 DB 값", async () => {
    jiraFail = true;
    await new Promise(r => setTimeout(r, 10));
    // 캐시(60초)가 있으므로 새 서버 없이 확인하려면 캐시 밖 동작은 단위 테스트에서 본다.
    const o = await call("GET", "/v1/overview", "admin-sample");
    assert.equal(o.status, 200);
  });

  await t.test("조용한 실패 감시(opsflow_backend 권한)", async () => {
    const pool = new Pool({ host: u.hostname, port: Number(u.port || 5432), database: DB, user: "opsflow_backend", password: process.env.OPSFLOW_TEST_PG_ADMIN_PASSWORD || "" });
    try {
      await db.query("UPDATE alert_setting SET enabled = true, check_enabled = true");
      await db.query("DELETE FROM alert_run");
      const now = new Date("2027-01-04T09:40:00+09:00"); // 월요일, 실행 기록 없음
      const posts = [];
      let fail = "channel_not_found";
      const post = async (ch, text) => { posts.push({ ch, text }); return fail; };
      const cfg = W.config({ OPSFLOW_OPS_CHANNEL_ID: "C33333333" });
      assert.deepEqual(await W.runOnce(pool, now, post, cfg), [{ kind: "briefing", reason: "missing", error: "channel_not_found" }]);
      assert.equal((await db.query("SELECT count(*)::int AS n FROM ops_watch_alert")).rows[0].n, 0, "보내지 못하면 차지를 푼다");
      fail = "";
      assert.equal((await W.runOnce(pool, now, post, cfg)).length, 1);
      assert.equal((await W.runOnce(pool, now, post, cfg)).length, 0, "하루 한 번만");
      assert.equal(posts.length, 2);
      assert.equal(posts[1].ch, "C33333333");
      await db.query(`INSERT INTO alert_run (started_at, candidates, sent, failed, detail) VALUES
        ('2027-01-04T14:00:05+09:00', 3, 2, 1, '{"kind":"checkpoint","replies":[],"failed":[{"customer":"A고객사","error":"not_in_channel"}]}')`);
      const later = await W.runOnce(pool, new Date("2027-01-04T14:35:00+09:00"), post, cfg);
      assert.deepEqual(later.map(x => [x.kind, x.reason]), [["check", "failed"]]);
      assert.match(posts.at(-1).text, /A고객사 \(not_in_channel\)/);
      await db.query("INSERT INTO alert_holiday (holiday, name) VALUES ('2027-01-05', '가상 휴무일')");
      assert.equal((await W.runOnce(pool, new Date("2027-01-05T15:00:00+09:00"), post, cfg)).length, 0);
    } finally { await pool.end(); }
  });

  assert.match(log, /watch off/);
  assert.doesNotMatch(log, /xoxb-test|jira-token|가상 관리자/, "로그에 토큰이나 값이 남지 않는다");
});
