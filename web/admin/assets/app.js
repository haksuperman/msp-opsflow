// OpsFlow 설정 화면(/admin/, Phase 5F.2~5F.4): 로그인한 사용자와 역할, 고객사 연결(관리자·운영자는 연결·수정·테스트 메시지·연결 해제), 알림 설정, 최근 실행, 변경 기록.
// 모양은 접수 웹과 같은 틀(어두운 상단 띠, 흰 패널)을 쓴다.
// ?mock=admin|operator|engineer|viewer|forbidden 은 API를 부르지 않고 가상 응답으로 화면만 확인한다.
"use strict";

const MOCK = {
  admin: { status: "ok", login: "admin-sample", role: "admin", can_intake: true, can_write: true, role_label: "관리자", display_name: "가상 관리자" },
  operator: { status: "ok", login: "operator-sample", role: "operator", can_intake: true, can_write: true, role_label: "운영자", display_name: "가상 운영자" },
  engineer: { status: "ok", login: "engineer-sample", role: "engineer", can_intake: true, can_write: false, role_label: "엔지니어", display_name: "가상 엔지니어" },
  viewer: { status: "ok", login: "viewer-sample", role: "viewer", can_intake: false, can_write: false, role_label: "조회", display_name: "가상 조회자" },
  forbidden: { status: "forbidden", reason: "not_registered", login: "unknown-sample" },
};

// 가상 현황(mock). 실제 채널·멤버 ID가 아니다.
const MOCK_OVERVIEW = {
  status: "ok",
  jira_error: "",
  settings: { enabled: true, ai_enabled: true, check_enabled: true, jira_site_url: "https://example.atlassian.net", updated_at: "2026-12-17T00:23:00Z" },
  customers: [
    { option_id: "10002", name: "B고객사", state: "no_channel", channel_id: "", owner: "", backup: "", briefed_today: false },
    { option_id: "19999", name: "옛 고객사", state: "not_in_jira", channel_id: "<SAMPLE_CHANNEL_9>", owner: "", backup: "", briefed_today: false },
    { option_id: "10003", name: "C고객사", state: "off", channel_id: "<SAMPLE_CHANNEL_3>", owner: "", backup: "", briefed_today: false },
    { option_id: "10001", name: "A고객사", state: "connected", channel_id: "<SAMPLE_CHANNEL_1>", owner: "<SAMPLE_USER_1>", backup: "<SAMPLE_USER_2>", briefed_today: true },
  ],
  runs: [
    { run_id: 12, started_at: "2026-12-18T05:00:00Z", kind: "check", candidates: 4, sent: 2, unmapped: 0, failed: 0, failed_customers: [], unmapped_customers: [], skip_reason: "" },
    { run_id: 11, started_at: "2026-12-18T00:00:00Z", kind: "briefing", candidates: 9, sent: 7, unmapped: 2, failed: 0, failed_customers: [], unmapped_customers: ["B고객사"], skip_reason: "" },
  ],
  audit: [
    { at: "2026-12-19T03:00:00Z", actor: "admin-sample", action: "member.bootstrap", target: "admin-sample", reason: "첫 관리자 등록(psql)" },
  ],
};

const STATE = {
  connected: ["연결됨", "ok"],
  off: ["꺼짐", "off"],
  no_channel: ["채널 없음", "warn"],
  not_in_jira: ["Jira에 없음", "warn"],
};

let ME = null;
let USE_MOCK = false;
let CUSTOMERS = [];

const REASONS = {
  no_login: "로그인 정보가 전달되지 않았습니다. OpsFlow 주소로 다시 접속하세요.",
  not_registered: "OpsFlow 회원으로 등록되지 않은 계정입니다. 관리자에게 등록을 요청하세요.",
  disabled: "꺼진 회원입니다. 관리자에게 문의하세요.",
};

function text(s) {
  const d = document.createElement("div");
  d.textContent = String(s ?? "");
  return d.innerHTML;
}

// 상단 띠의 제목·설명·상태 칩(접수 웹과 같은 자리).
function headline(title, lead, chip) {
  document.getElementById("page-title").textContent = title;
  document.getElementById("page-lead").textContent = lead;
  const el = document.getElementById("status-chip");
  if (!chip) { el.hidden = true; return; }
  el.className = `status-chip ${chip.kind}`;
  document.getElementById("status-chip-icon").setAttribute("href", chip.icon);
  document.getElementById("status-chip-text").textContent = chip.text;
  el.hidden = false;
}

function show(html) {
  const el = document.getElementById("state");
  el.innerHTML = html;
  el.hidden = false;
}

async function load() {
  const mock = new URLSearchParams(location.search).get("mock");
  const useMock = Boolean(mock && MOCK[mock]);
  USE_MOCK = useMock;
  document.getElementById("mock-badge").hidden = !useMock;
  let status = 0;
  let body = null;
  if (useMock) {
    body = MOCK[mock];
    status = body.status === "ok" ? 200 : 403;
  } else {
    try {
      const res = await fetch("/api/admin/v1/me", { headers: { Accept: "application/json" }, cache: "no-store" });
      status = res.status;
      body = await res.json().catch(() => null);
    } catch {
      status = 0;
    }
  }

  if (status === 200 && body && body.status === "ok") {
    ME = body;
    const intake = body.can_intake === false ? " 이 역할은 접수 웹에서 이슈를 등록할 수 없습니다." : "";
    headline("설정", body.can_write
      ? `고객사별 Slack 채널과 정·부 담당을 연결하고 바꿉니다.${intake}`
      : `고객사별 Slack 채널과 정·부 담당을 확인합니다. 이 계정은 ${body.role_label} 역할이라 보기만 할 수 있습니다.${intake}`,
      body.can_write ? null : { kind: "info", icon: "#i-lock", text: "읽기 전용" });
    await loadOverview(useMock);
    return;
  }
  if (status === 403) {
    const reason = body && REASONS[body.reason] ? REASONS[body.reason] : "이 계정으로는 설정 화면을 쓸 수 없습니다.";
    headline("접근 권한 없음", reason, { kind: "warn", icon: "#i-alert", text: "권한 없음" });
    const login = body && body.login ? `<p>로그인 ID: <code>${text(body.login)}</code></p>` : "";
    show(`<h2>설정 화면을 열 수 없습니다</h2><p>${text(reason)}</p>${login}`);
    return;
  }
  headline("확인하지 못함", "관리자 API가 응답하지 않았습니다.", { kind: "warn", icon: "#i-alert", text: `HTTP ${status || "연결 실패"}` });
  show(`<h2>관리자 API가 응답하지 않았습니다</h2><p>HTTP ${status || "연결 실패"}. n8n에서 관리자 API 워크플로가 Publish되어 있는지 확인하세요.</p>`);
}

// 시각은 한국 시간으로 보여 준다.
function kst(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
}

function section(id, html) {
  document.getElementById(`${id}-body`).innerHTML = html;
  document.getElementById(id).hidden = false;
}

function onOff(on) {
  return on ? '<span class="pill ok">켜짐</span>' : '<span class="pill off">꺼짐</span>';
}

function id(v) {
  return v ? `<code>${text(v)}</code>` : '<span class="muted">없음</span>';
}

const DASH = '<span class="muted">-</span>';

function table(head, rows) {
  return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

async function loadOverview(useMock) {
  let status = 0;
  let o = null;
  if (useMock) {
    status = 200;
    o = MOCK_OVERVIEW;
  } else {
    try {
      const res = await fetch("/api/admin/v1/overview", { headers: { Accept: "application/json" }, cache: "no-store" });
      status = res.status;
      o = await res.json().catch(() => null);
    } catch {
      status = 0;
    }
  }
  if (status !== 200 || !o || o.status !== "ok") {
    for (const id of ["customers", "settings", "runs", "audit"]) {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    }
    show(`<div class="load-error">
      <span class="load-error-icon"><svg class="ico"><use href="#i-alert"/></svg></span>
      <div>
        <h2>현황을 불러오지 못했습니다</h2>
        <p>잠시 뒤 다시 시도하세요. 계속되면 OpsFlow 관리자에게 알려 주세요.</p>
        <button id="retry" class="btn ghost small" type="button">다시 시도</button>
        <p class="tech">HTTP ${status || "연결 실패"} · n8n의 관리자 API 워크플로에 현황 조회(/overview)가 Publish되어 있는지 확인합니다.</p>
      </div>
    </div>`);
    document.getElementById("retry").addEventListener("click", async (event) => {
      event.currentTarget.disabled = true;
      await loadOverview(useMock);
    });
    return;
  }
  document.getElementById("state").hidden = true;

  const cs = Array.isArray(o.customers) ? o.customers : [];
  CUSTOMERS = cs;
  const canWrite = Boolean(ME && ME.can_write);
  const s = o.settings || {};
  section("settings", `<ul class="switches">
      <li>아침 브리핑·알림 ${onOff(s.enabled)}</li>
      <li>AI 분석 ${onOff(s.ai_enabled)}</li>
      <li>업무 중 확인(14:00) ${onOff(s.check_enabled)}</li>
    </ul>
    <p class="settings-foot"><span>Jira 링크 주소 ${s.jira_site_url ? `<code>${text(s.jira_site_url)}</code>` : "없음"}</span>${s.updated_at ? `<span>마지막 변경 ${text(kst(s.updated_at))}</span>` : ""}</p>`);

  const warn = o.jira_error ? `<p class="alert warn">Jira 고객사 선택지를 읽지 못해 DB에 등록된 고객사만 보여 줍니다. (${text(o.jira_error)})</p>` : "";
  const rows = cs.map((c, i) => {
    const [label, cls] = STATE[c.state] || [c.state, "off"];
    const owners = c.state === "no_channel" ? DASH
      : `${id(c.owner)} / ${id(c.backup)}${!c.owner && !c.backup ? '<p class="note">담당이 없으면 업무 중 확인 답글이 채널에도 보입니다.</p>' : ""}`;
    return `<tr>
      <td><span class="name">${text(c.name)}</span>${c.jira_disabled ? '<p class="note">Jira에서 비활성</p>' : ""}</td>
      <td><span class="pill ${cls}">${text(label)}</span></td>
      <td>${c.state === "no_channel" ? DASH : id(c.channel_id)}</td>
      <td>${owners}</td>
      <td>${c.briefed_today ? '<span class="pill ok">보냄</span>' : DASH}</td>
      ${canWrite ? `<td class="act"><button type="button" class="btn ${c.state === "no_channel" ? "primary" : "ghost"} row-btn" data-edit="${i}">${c.state === "no_channel" ? "연결하기" : "수정"}</button></td>` : ""}
    </tr>`;
  }).join("");
  section("customers", `${warn}${cs.length
    ? table(`<th>고객사</th><th>상태</th><th>Slack 채널</th><th>정 담당 / 부 담당</th><th>오늘 브리핑</th>${canWrite ? '<th><span class="sr">작업</span></th>' : ""}`, rows)
    : '<p class="empty">고객사가 없습니다.</p>'}`);

  const runs = Array.isArray(o.runs) ? o.runs : [];
  const runRows = runs.map(r => {
    const notes = [];
    if (r.unmapped_customers && r.unmapped_customers.length) notes.push(`채널 없음: ${r.unmapped_customers.map(text).join(", ")}`);
    if (r.failed_customers && r.failed_customers.length) notes.push(`실패: ${r.failed_customers.map(text).join(", ")}`);
    if (r.skip_reason) notes.push(`건너뜀: ${text(r.skip_reason)}`);
    return `<tr>
      <td>${text(kst(r.started_at))}<p class="note">${r.kind === "check" ? "업무 중 확인" : "아침 브리핑"}</p></td>
      <td class="num">${text(r.candidates)}</td>
      <td class="num">${text(r.sent)}</td>
      <td class="num">${text(r.unmapped)}</td>
      <td class="num">${r.failed ? `<span class="pill danger">${text(r.failed)}</span>` : "0"}</td>
      <td>${notes.join("<br>") || DASH}</td>
    </tr>`;
  }).join("");
  section("runs", runs.length
    ? table('<th>시작(KST)</th><th class="num">후보</th><th class="num">보냄</th><th class="num">채널 없음</th><th class="num">실패</th><th>메모</th>', runRows)
    : '<p class="empty">실행 기록이 없습니다.</p>');

  const audit = Array.isArray(o.audit) ? o.audit : [];
  const auditRows = audit.map(a => `<tr>
      <td>${text(kst(a.at))}<p class="note">${text(a.actor)}</p></td>
      <td><code>${text(a.action)}</code><p class="note">${text(a.target)}</p></td>
      <td>${text(a.reason) || DASH}</td>
    </tr>`).join("");
  section("audit", audit.length
    ? table("<th>시각(KST)·한 사람</th><th>작업·대상</th><th>사유</th>", auditRows)
    : '<p class="empty">변경 기록이 없습니다.</p>');
}

// ---------- 고객사 연결 수정(5F.4): 관리자·운영자만 ----------
const $id = x => document.getElementById(x);
const FIELDS = ["channel_id", "owner", "backup", "reason"];
let editing = null;
let lastFocus = null;

function openEditor(c) {
  editing = c;
  lastFocus = document.activeElement;
  const isNew = c.state === "no_channel";
  $id("drawer-kicker").textContent = isNew ? "새 고객사 연결" : "고객사 연결 수정";
  $id("drawer-title").textContent = c.name;
  $id("drawer-sub").textContent = `Jira 고객사 선택지 ID ${c.option_id}${c.state === "not_in_jira" ? " · Jira에 없는 선택지" : ""}`;
  $id("new-steps").hidden = !isNew;
  $id("channel_id").value = c.channel_id || "";
  $id("owner").value = c.owner || "";
  $id("backup").value = c.backup || "";
  $id("reason").value = "";
  $id("enabled").checked = c.state !== "off";
  $id("btn-disconnect").hidden = isNew;
  $id("confirm").hidden = true;
  clearErrors();
  setAlert("");
  $id("backdrop").hidden = false;
  $id("drawer").hidden = false;
  $id("channel_id").focus();
}

function closeEditor() {
  $id("drawer").hidden = true;
  $id("backdrop").hidden = true;
  editing = null;
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}

function clearErrors() {
  for (const f of FIELDS) {
    const box = $id(`f-${f}`);
    if (box) box.classList.remove("is-invalid");
    const e = document.querySelector(`.error[data-for="${f}"]`);
    if (e) e.textContent = "";
  }
}

function showErrors(errors) {
  let first = null;
  for (const [f, msg] of Object.entries(errors || {})) {
    const e = document.querySelector(`.error[data-for="${f}"]`);
    if (!e) continue;
    e.textContent = msg;
    $id(`f-${f}`).classList.add("is-invalid");
    if (!first) first = $id(f);
  }
  if (first) first.focus();
  return Boolean(first);
}

function setAlert(msg, kind = "info") {
  const a = $id("form-alert");
  a.textContent = msg;
  a.className = `alert ${kind}`;
  a.hidden = !msg;
}

function payload(action) {
  return {
    action,
    option_id: editing.option_id,
    customer_name: editing.name,
    channel_id: $id("channel_id").value.trim(),
    enabled: $id("enabled").checked,
    owner: $id("owner").value.trim(),
    backup: $id("backup").value.trim(),
    reason: $id("reason").value.trim(),
  };
}

// 서버와 같은 형식 검사(빠른 안내용). 최종 판단은 관리자 API가 한다.
function localErrors(p) {
  const e = {};
  if (p.action === "disconnect") {
    if (!p.reason) e.reason = "연결을 해제하는 이유를 적어 주세요.";
    return e;
  }
  if (!/^[CG][A-Z0-9]{8,}$/.test(p.channel_id)) e.channel_id = "채널 ID는 C로 시작하는 대문자·숫자입니다(채널 이름이 아님).";
  if (p.owner && !/^[UW][A-Z0-9]{8,}$/.test(p.owner)) e.owner = "멤버 ID는 U 또는 W로 시작하는 대문자·숫자입니다.";
  if (p.backup && !/^[UW][A-Z0-9]{8,}$/.test(p.backup)) e.backup = "멤버 ID는 U 또는 W로 시작하는 대문자·숫자입니다.";
  if (p.owner && p.backup && p.owner === p.backup) e.backup = "정 담당과 다른 사람이어야 합니다.";
  if (!p.owner && p.backup) e.owner = "부 담당만 두지 말고 정 담당부터 넣으세요.";
  if (p.action === "save" && editing.channel_id && editing.channel_id !== p.channel_id && !p.reason) e.reason = "채널을 바꾸는 이유를 적어 주세요.";
  return e;
}

async function callRoute(p) {
  if (USE_MOCK) return mockRoute(p);
  try {
    const res = await fetch("/api/admin/v1/route", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-OpsFlow-Request": "1" },
      body: JSON.stringify(p),
      cache: "no-store",
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch {
    return { status: 0, body: null };
  }
}

const DENY = {
  read_only: "이 역할은 설정을 바꿀 수 없습니다.",
  not_registered: "OpsFlow 회원으로 등록되지 않은 계정입니다.",
  disabled: "꺼진 회원입니다.",
  no_login: "로그인 정보가 전달되지 않았습니다.",
  not_found: "이미 연결이 해제된 고객사입니다. 화면을 새로 고치세요.",
};

async function submit(action, button) {
  if (!editing) return;
  clearErrors();
  setAlert("");
  const p = payload(action);
  if (showErrors(localErrors(p))) return;
  button.classList.add("is-busy");
  button.disabled = true;
  const r = await callRoute(p);
  button.classList.remove("is-busy");
  button.disabled = false;
  const b = r.body || {};
  if (r.status === 200 && b.status === "ok") {
    if (action === "test") {
      if (b.slack && b.slack.ok) setAlert("테스트 메시지를 보냈습니다. Slack 채널에서 멘션된 이름이 맞는지 확인한 뒤 저장하세요.", "ok");
      else setAlert(`보내지 못했습니다(${(b.slack && b.slack.error) || "알 수 없음"}). ${(b.slack && b.slack.hint) || ""}`, "danger");
      return;
    }
    const name = editing.name;
    closeEditor();
    toast(action === "disconnect" ? `${name} 연결을 해제했습니다.` : `${name} 연결을 저장했습니다.`);
    await loadOverview(USE_MOCK);
    return;
  }
  if (r.status === 400 && b.errors && showErrors(b.errors)) return;
  const reason = DENY[b.reason] || (r.status ? `요청이 거부되었습니다(HTTP ${r.status}).` : "관리자 API에 연결하지 못했습니다.");
  setAlert(reason, "danger");
}

let toastTimer = 0;
function toast(msg) {
  const t = $id("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}

// 미리보기(?mock=…)에서는 API 대신 가상 응답을 쓴다. 채널 ID가 0 여섯 개로 끝나면 봇이 없는 채널로 흉내 낸다.
function mockRoute(p) {
  if (!ME || !ME.can_write) return { status: 403, body: { status: "forbidden", reason: "read_only" } };
  const c = MOCK_OVERVIEW.customers.find(x => x.option_id === p.option_id);
  if (p.action === "test") {
    const bad = /0{6}$/.test(p.channel_id);
    return { status: 200, body: { status: "ok", result: "tested", slack: bad ? { ok: false, error: "not_in_channel", hint: "봇이 채널에 없습니다. 그 채널에서 /invite @OpsFlow 를 실행한 뒤 다시 보내세요." } : { ok: true } } };
  }
  const before = c.state === "no_channel" ? null : { channel_id: c.channel_id };
  if (p.action === "disconnect") Object.assign(c, { state: "no_channel", channel_id: "", owner: "", backup: "" });
  else Object.assign(c, { state: p.enabled ? "connected" : "off", channel_id: p.channel_id, owner: p.owner, backup: p.backup });
  MOCK_OVERVIEW.audit.unshift({ at: new Date().toISOString(), actor: ME.login, action: p.action === "disconnect" ? "route.delete" : before ? "route.update" : "route.create", target: `${c.name} (${c.option_id})`, reason: p.reason });
  return { status: 200, body: { status: "ok", result: p.action === "disconnect" ? "deleted" : "saved" } };
}

$id("customers-body").addEventListener("click", e => {
  const b = e.target.closest("[data-edit]");
  if (b) openEditor(CUSTOMERS[Number(b.dataset.edit)]);
});
$id("drawer-close").addEventListener("click", closeEditor);
$id("backdrop").addEventListener("click", closeEditor);
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$id("drawer").hidden) closeEditor(); });
$id("route-form").addEventListener("submit", e => { e.preventDefault(); submit("save", $id("btn-save")); });
$id("btn-test").addEventListener("click", () => submit("test", $id("btn-test")));
$id("btn-disconnect").addEventListener("click", () => { $id("confirm").hidden = false; $id("reason").focus(); });
$id("btn-disconnect-no").addEventListener("click", () => { $id("confirm").hidden = true; });
$id("btn-disconnect-yes").addEventListener("click", () => submit("disconnect", $id("btn-disconnect-yes")));

load();
