// 조용한 실패 감시 규칙(가상 데이터).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const W = require("../src/watch");

const D = { briefing: "09:30", check: "14:30" };
const at = kst => new Date(`${kst}+09:00`); // "2027-01-04T09:31:00" 같은 KST 시각
const on = { enabled: true, check_enabled: true };
const brief = (t, failed = 0, extra = {}) => ({ run_id: 1, started_at: at(t).toISOString(), failed, detail: { today: t.slice(0, 10), failed: [], ...extra } });
const check = (t, failed = 0) => ({ run_id: 2, started_at: at(t).toISOString(), failed, detail: { kind: "checkpoint", replies: [], failed: [] } });

test("마감 전과 주말, 휴무일에는 알리지 않는다", () => {
  assert.deepEqual(W.plan(at("2027-01-04T09:29:00"), { settings: on, runs: [] }, D), []);
  assert.deepEqual(W.plan(at("2027-01-09T10:00:00"), { settings: on, runs: [] }, D), []); // 토요일
  assert.deepEqual(W.plan(at("2027-01-04T10:00:00"), { settings: on, holidays: ["2027-01-04"], runs: [] }, D), []);
});

test("실행 기록이 없으면 missing, 스위치가 꺼져 있으면 기대하지 않는다", () => {
  const a = W.plan(at("2027-01-04T09:31:00"), { settings: on, runs: [] }, D);
  assert.deepEqual(a.map(x => [x.kind, x.reason]), [["briefing", "missing"]]);
  assert.deepEqual(W.plan(at("2027-01-04T15:00:00"), { settings: { enabled: false, check_enabled: true }, runs: [] }, D), []);
  const c = W.plan(at("2027-01-04T15:00:00"), { settings: { enabled: true, check_enabled: false }, runs: [brief("2027-01-04T09:00:05")] }, D);
  assert.deepEqual(c, []);
});

test("어제 실행은 오늘 것으로 치지 않고, 업무 중 확인과 브리핑을 구분한다", () => {
  const a = W.plan(at("2027-01-05T09:40:00"), { settings: on, runs: [brief("2027-01-04T09:00:05")] }, D);
  assert.equal(a[0].reason, "missing");
  const b = W.plan(at("2027-01-04T15:00:00"), { settings: on, runs: [brief("2027-01-04T09:00:05"), brief("2027-01-04T14:00:03", 0, {})] }, D);
  assert.deepEqual(b.map(x => [x.kind, x.reason]), [["check", "missing"]]);
  assert.deepEqual(W.plan(at("2027-01-04T15:00:00"), { settings: on, runs: [brief("2027-01-04T09:00:05"), check("2027-01-04T14:00:03")] }, D), []);
});

test("보내지 못한 고객사가 있으면 failed, 이미 보낸 종류는 다시 보내지 않는다", () => {
  const r = brief("2027-01-04T09:00:05", 1, { failed: [{ customer: "A고객사", error: "not_in_channel" }] });
  const a = W.plan(at("2027-01-04T09:31:00"), { settings: on, runs: [r] }, D);
  assert.deepEqual(a.map(x => [x.kind, x.reason, x.detail.failed_count]), [["briefing", "failed", 1]]);
  assert.match(W.message(a[0]), /2027-01-04\(월\) 아침 브리핑\(09:00\)에서 1개 고객사.*\n• A고객사 \(not_in_channel\)/);
  assert.deepEqual(W.plan(at("2027-01-04T09:31:00"), { settings: on, runs: [r], sent: ["briefing"] }, D), []);
  // 다시 실행해 성공하면 마지막 실행 기준으로 알리지 않는다.
  assert.deepEqual(W.plan(at("2027-01-04T09:50:00"), { settings: on, runs: [r, { ...brief("2027-01-04T09:45:00"), run_id: 3 }] }, D), []);
});

test("설정 값", () => {
  assert.equal(W.config({}).enabled, false);
  assert.equal(W.config({ OPSFLOW_OPS_CHANNEL_ID: "general" }).enabled, false);
  const c = W.config({ OPSFLOW_OPS_CHANNEL_ID: "C12345678", OPSFLOW_WATCH_BRIEFING_AT: "9:30", OPSFLOW_WATCH_CHECK_AT: "15:00", OPSFLOW_WATCH_INTERVAL_MS: "10" });
  assert.deepEqual([c.enabled, c.deadlines.briefing, c.deadlines.check, c.intervalMs], [true, "09:30", "15:00", 60000]);
  assert.match(W.message({ day: "2027-01-04", kind: "check", reason: "missing", detail: { deadline: "14:30" } }), /업무 중 확인\(14:00\) 실행 기록이 14:30까지 없습니다.*opsflow-followup-checkpoint/s);
});
