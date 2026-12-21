// 규칙 단위 테스트(DB 없이). npm test
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../src/logic");

const admin = { login: "admin-sample", role: "admin", enabled: true, display_name: "가상 관리자" };
const op = { login: "op-sample", role: "operator", enabled: true };
const viewer = { login: "viewer-sample", role: "viewer", enabled: true };

test("로그인 ID 형식", () => {
  assert.equal(L.loginFrom(" team@example.com "), "team@example.com");
  assert.equal(L.loginFrom("a b"), "");
  assert.equal(L.loginFrom(undefined), "");
});

test("회원 확인", () => {
  assert.equal(L.gate("", null).body.reason, "no_login");
  assert.equal(L.gate("x-sample", null).body.reason, "not_registered");
  assert.equal(L.gate("op-sample", { ...op, enabled: false }).body.reason, "disabled");
  assert.deepEqual(L.gate("op-sample", op), { ok: true, login: "op-sample", role: "operator" });
  assert.equal(L.meBody(viewer).can_intake, false);
  assert.equal(L.meBody(viewer).display_name, "viewer-sample");
});

test("현황: 상태 정렬과 Jira 실패", () => {
  const data = {
    routes: [
      { option_id: "1", name: "A", channel_id: "C11111111", enabled: true },
      { option_id: "3", name: "C", channel_id: "C33333333", enabled: false },
      { option_id: "9", name: "옛", channel_id: "C99999999", enabled: true },
    ],
    briefed_today: ["1"], members: [admin], holidays: [{ date: "2027-01-01", name: "신정" }],
  };
  const opts = [{ option_id: "1", name: "A" }, { option_id: "2", name: "B" }, { option_id: "3", name: "C" }];
  const b = L.overviewBody("operator", data, opts, "");
  assert.deepEqual(b.customers.map(c => [c.option_id, c.state]), [["2", "no_channel"], ["9", "not_in_jira"], ["3", "off"], ["1", "connected"]]);
  assert.equal(b.customers.find(c => c.option_id === "1").briefed_today, true);
  assert.equal(b.members, null);
  assert.equal(L.overviewBody("admin", data, opts, "").members.length, 1);
  const f = L.overviewBody("viewer", data, null, "Jira HTTP 401");
  assert.equal(f.jira_error, "Jira HTTP 401");
  assert.equal(f.customers.length, 3);
});

test("Jira 고객사 선택지", () => {
  const meta = { fields: [{ fieldId: "customfield_1", allowedValues: [{ id: 10, value: " A " }, { id: 11, value: "" }, { id: 12, value: "B", disabled: true }] }] };
  assert.deepEqual(L.customerOptions(meta, "customfield_1"), [{ option_id: "10", name: "A", disabled: false }, { option_id: "12", name: "B", disabled: true }]);
  assert.throws(() => L.customerOptions(meta, "customfield_2"));
});

test("고객사 연결 규칙", () => {
  const row = m => ({ member: m, route: null });
  assert.equal(L.routeRequest("viewer-sample", { action: "save" }, row(viewer)).body.reason, "read_only");
  assert.equal(L.routeRequest("op-sample", { action: "drop" }, row(op)).body.reason, "bad_action");
  const bad = L.routeRequest("op-sample", { action: "save", option_id: "1", customer_name: "A", channel_id: "general", owner: "U1", backup: "" }, row(op));
  assert.ok(bad.body.errors.channel_id && bad.body.errors.owner);
  const same = L.routeRequest("op-sample", { action: "save", option_id: "1", customer_name: "A", channel_id: "C12345678", owner: "U12345678", backup: "U12345678" }, row(op));
  assert.ok(same.body.errors.backup);
  const change = L.routeRequest("op-sample", { action: "save", option_id: "1", customer_name: "A", channel_id: "C12345679" }, { member: op, route: { channel_id: "C12345678" } });
  assert.ok(change.body.errors.reason);
  const ok = L.routeRequest("op-sample", { action: "save", option_id: "1", customer_name: "A'$$", channel_id: "C12345678" }, row(op));
  assert.equal(ok.ok, true);
  assert.ok(!ok.sql.includes("A'$$"), "값은 SQL에 들어가지 않는다");
  assert.equal(JSON.parse(ok.params[0]).customer_name, "A'$$");
  const t = L.routeRequest("op-sample", { action: "test", option_id: "1", customer_name: "<A&B>", channel_id: "C12345678", owner: "U12345678" }, row(op));
  assert.match(t.test.text, /&lt;A&amp;B&gt;/);
  assert.match(t.test.text, /<@U12345678>/);
  assert.equal(L.routeRequest("op-sample", { action: "disconnect", option_id: "1", reason: "x" }, row(op)).body.errors.option_id, "연결되지 않은 고객사입니다.");
});

test("설정 변경 규칙", () => {
  const s = { enabled: true, ai_enabled: true, check_enabled: true };
  assert.equal(L.settingsRequest("op-sample", { action: "switches", enabled: false }, { member: op, settings: s }).body.reason, "admin_only");
  assert.equal(L.settingsRequest("viewer-sample", { action: "holiday_add" }, { member: viewer }).body.reason, "read_only");
  assert.ok(L.settingsRequest("admin-sample", { action: "switches" }, { member: admin, settings: s }).body.errors.switches);
  assert.ok(L.settingsRequest("admin-sample", { action: "switches", check_enabled: false }, { member: admin, settings: s }).body.errors.switches, "전체 스위치는 끌 수 없음");
  const sw = L.settingsRequest("admin-sample", { action: "switches", check_enabled: true }, { member: admin, settings: { ...s, check_enabled: false } });
  assert.equal(JSON.parse(sw.params[0]).target, "check_enabled");
  assert.ok(L.settingsRequest("admin-sample", { action: "jira_url", jira_site_url: "http://x" }, { member: admin }).body.errors.jira_site_url);
  assert.equal(JSON.parse(L.settingsRequest("admin-sample", { action: "jira_url", jira_site_url: "https://Example.atlassian.net/" }, { member: admin }).params[0]).url, "https://example.atlassian.net");
  assert.equal(L.settingsRequest("admin-sample", { action: "ai_reset" }, { member: admin }).body.reason, "bad_action");
  assert.ok(L.settingsRequest("op-sample", { action: "holiday_add", date: "2027-02-30", name: "x" }, { member: op }).body.errors.date);
  assert.ok(L.settingsRequest("op-sample", { action: "holiday_delete", date: "2027-03-01" }, { member: op, holiday: null }).body.errors.date);
  assert.equal(L.settingsRequest("op-sample", { action: "holiday_add", date: "2027-01-01", name: "신정" }, { member: op }).ok, true);
  const last = { member: admin, target: admin, admin_count: 1 };
  assert.match(L.settingsRequest("admin-sample", { action: "member_save", login: "admin-sample", role: "operator" }, last).body.errors.role, /마지막 관리자/);
  assert.match(L.settingsRequest("admin-sample", { action: "member_save", login: "admin-sample", role: "admin", enabled: false }, last).body.errors.role, /마지막 관리자/);
  assert.equal(L.settingsRequest("admin-sample", { action: "member_save", login: "admin-sample", role: "operator" }, { ...last, admin_count: 2 }).ok, true);
  assert.ok(L.settingsRequest("admin-sample", { action: "member_save", login: "a b", role: "viewer" }, { member: admin }).body.errors.login);
});

test("Slack 이름", () => {
  assert.deepEqual(L.slackIds("U12345678, C12345678 ,x,U12345678,G12345678"), ["U12345678", "C12345678", "G12345678"]);
  assert.equal(L.slackIds(Array(60).fill(0).map((_, i) => `U${String(i).padStart(9, "1")}`).join(",")).length, L.MAX_NAME_IDS);
  assert.equal(L.slackKind("G12345678"), "channel");
  assert.deepEqual(L.slackName("user", { ok: true, user: { name: "a", profile: { display_name: "박가상" } } }), { name: "박가상", note: "" });
  assert.deepEqual(L.slackName("user", { ok: true, user: { name: "a", deleted: true, profile: {} } }), { name: "a", note: "비활성 사용자" });
  assert.deepEqual(L.slackName("channel", { ok: true, channel: { name: "x", is_archived: true } }), { name: "#x", note: "보관된 채널" });
  assert.deepEqual(L.slackName("channel", { ok: false, error: "missing_scope", needed: "channels:read" }), { error: "missing_scope", needed: "channels:read" });
  assert.deepEqual(L.slackName("user", null), { error: "unreachable" });
});

test("JSM: ADF를 글로, 요청 번호 확인", () => {
  const doc = { type: "doc", content: [
    { type: "paragraph", content: [{ type: "text", text: "첫 줄" }, { type: "hardBreak" }, { type: "text", text: "둘째 줄" }] },
    { type: "bulletList", content: [
      { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "가" }] }] },
      { type: "listItem", content: [{ type: "paragraph", content: [{ type: "mention", attrs: { text: "@가상" } }] }] },
    ] },
    { type: "mediaSingle", content: [{ type: "media", attrs: {} }] },
  ] };
  assert.equal(L.adfText(doc), "첫 줄\n둘째 줄\n- 가\n- @가상\n[첨부]");
  assert.deepEqual(L.jsmProjects(" help, it2 ,bad-x,"), ["HELP", "IT2"]);
  assert.deepEqual(L.jsmKey(" it2-5 ", ["IT2"]), { key: "IT2-5" });
  assert.equal(L.jsmKey("IT2-0", ["IT2"]).error, "bad_key");
  const s = L.jsmSource("IT2-5", { fields: { summary: "x", description: "y".repeat(25000) } }, "https://bad.example.com");
  assert.equal(s.url, "");
  assert.equal(s.truncated, true);
  assert.ok(s.text.length < 20100);
});

test("JSM 첨부: 처음 요청할 때 올린 파일만 옮긴다", () => {
  const created = "2026-12-20T00:30:00.000+0000";
  const list = [
    { id: "1", filename: "처음.txt", size: 5, created: "2026-12-20T00:30:00.500+0000" },
    { id: "2", filename: "경계.txt", size: 5, created: "2026-12-20T00:31:00.000+0000" },
    { id: "3", filename: "댓글.png", size: 5, created: "2026-12-20T00:31:00.001+0000" },
    { id: "4", filename: "시각없음.txt", size: 5 },
  ];
  assert.deepEqual(L.jsmAttachments(list, created).map(a => a.id), ["1", "2"]);
  const s = L.jsmSource("IT2-5", { fields: { summary: "x", created, attachment: list } }, "");
  assert.deepEqual(s.attachments.map(a => a.id), ["1", "2"]);
  assert.equal(s.attachments_later, 2);
  assert.deepEqual(L.jsmAttachments(list, ""), [], "요청 시각을 모르면 아무것도 옮기지 않는다");
});
