// OpsFlow 설정 화면(/admin/, Phase 3.1–3.3~6.1): 로그인한 사용자와 역할, 고객사 연결(관리자·운영자는 연결·수정·테스트 메시지·연결 해제), 알림 설정, 최근 실행, 변경 기록.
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
  audit: [
    { at: "2026-12-19T03:00:00Z", actor: "admin-sample", action: "member.bootstrap", target: "admin-sample", reason: "첫 관리자 등록(psql)" },
  ],
  holidays: [
    { date: "2026-12-25", name: "성탄절" },
    { date: "2027-01-01", name: "신정" },
  ],
  members: [
    { login: "admin-sample", role: "admin", display_name: "가상 관리자", enabled: true },
    { login: "operator-sample", role: "operator", display_name: "가상 운영자", enabled: true },
    { login: "viewer-sample", role: "viewer", display_name: "", enabled: false },
  ],
};

const ROLE_LABEL = { admin: "관리자", operator: "운영자", engineer: "엔지니어", viewer: "조회" };
const ROLE_NOTE = {
  admin: "전부(회원·전체 스위치 포함)",
  operator: "고객사 연결·휴무일, 접수",
  engineer: "접수, 설정은 보기만",
  viewer: "설정 보기만, 접수 안 됨",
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
      const res = await fetch("/api/backend/v1/me", { headers: { Accept: "application/json" }, cache: "no-store" });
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
  headline("확인하지 못함", "백엔드가 응답하지 않았습니다.", { kind: "warn", icon: "#i-alert", text: `HTTP ${status || "연결 실패"}` });
  show(`<h2>백엔드가 응답하지 않았습니다</h2><p>HTTP ${status || "연결 실패"}. VM에서 <code>sudo docker compose ps backend</code>로 backend 컨테이너가 실행 중인지 확인하세요.</p>`);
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

// Slack ID는 이름이 오면 "이름(ID)"로 바뀐다(fillSlackNames).
function id(v) {
  return v ? `<span class="sid" data-sid="${text(v)}"><code>${text(v)}</code></span>` : '<span class="muted">없음</span>';
}

// ---------- Slack ID → 이름(2026-12-20) ----------
// backend가 Slack users.info·conversations.info로 읽는다. 권한이 없으면 ID만 남는다.
const SLACK_NAMES = new Map();
const MOCK_SLACK = {
  "<SAMPLE_CHANNEL_1>": { name: "#a고객사-알림", note: "" },
  "<SAMPLE_CHANNEL_3>": { name: "#c고객사-알림", note: "" },
  "<SAMPLE_CHANNEL_9>": { name: "#옛고객사", note: "보관된 채널" },
  "<SAMPLE_USER_1>": { name: "가상 정담당", note: "" },
  "<SAMPLE_USER_2>": { name: "가상 부담당", note: "" },
};
const SID_RE = /^([CG][A-Z0-9]{8,}|[UW][A-Z0-9]{8,})$/;

async function lookupSlack(ids) {
  const want = [...new Set(ids)].filter(v => v && !SLACK_NAMES.has(v) && (USE_MOCK || SID_RE.test(v)));
  let missing = [];
  if (want.length && USE_MOCK) {
    for (const v of want) SLACK_NAMES.set(v, MOCK_SLACK[v] || (/0{6}$/.test(v) ? { error: "not_found" } : { name: /^[CG]/.test(v) ? "#가상-채널" : "가상 사용자", note: "" }));
  } else if (want.length) {
    try {
      const res = await fetch(`/api/backend/v1/slack-names?ids=${encodeURIComponent(want.join(","))}`, { headers: { Accept: "application/json" }, cache: "no-store" });
      const b = await res.json().catch(() => null);
      if (res.ok && b && b.status === "ok") {
        for (const v of want) {
          if (b.names && b.names[v]) SLACK_NAMES.set(v, b.names[v]);
          else if (b.errors && ["user_not_found", "channel_not_found"].includes(b.errors[v])) SLACK_NAMES.set(v, { error: "not_found" });
        }
        missing = Array.isArray(b.missing_scope) ? b.missing_scope : [];
      }
    } catch { /* 이름 없이 ID만 보인다 */ }
  }
  return missing;
}

function sidHtml(v) {
  const n = SLACK_NAMES.get(v);
  if (!n || !n.name) return `<code>${text(v)}</code>${n && n.error === "not_found" ? '<span class="sid-note bad">Slack에서 찾지 못함</span>' : ""}`;
  return `<span class="sid-name">${text(n.name)}</span><code class="sid-id">(${text(v)})</code>${n.note ? `<span class="sid-note">${text(n.note)}</span>` : ""}`;
}

async function fillSlackNames() {
  const els = [...document.querySelectorAll("[data-sid]")];
  if (!els.length) return;
  const missing = await lookupSlack(els.map(e => e.dataset.sid));
  for (const e of els) e.innerHTML = sidHtml(e.dataset.sid);
  const note = document.getElementById("slack-scope-note");
  if (note) {
    note.hidden = !missing.length;
    note.innerHTML = missing.length
      ? `Slack 이름을 보려면 봇에 <code>${missing.map(text).join("</code>, <code>")}</code> 권한이 필요합니다. 지금은 ID만 보입니다(<a href="/help/?doc=admin#slack-이름-보기-권한-추가">관리자 가이드</a>의 「Slack 이름 보기 권한 추가」).`
      : "";
  }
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
      const res = await fetch("/api/backend/v1/overview", { headers: { Accept: "application/json" }, cache: "no-store" });
      status = res.status;
      o = await res.json().catch(() => null);
    } catch {
      status = 0;
    }
  }
  if (status !== 200 || !o || o.status !== "ok") {
    for (const id of ["customers", "settings", "holidays", "members", "audit"]) {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    }
    show(`<div class="load-error">
      <span class="load-error-icon"><svg class="ico"><use href="#i-alert"/></svg></span>
      <div>
        <h2>현황을 불러오지 못했습니다</h2>
        <p>잠시 뒤 다시 시도하세요. 계속되면 OpsFlow 관리자에게 알려 주세요.</p>
        <button id="retry" class="btn ghost small" type="button">다시 시도</button>
        <p class="tech">HTTP ${status || "연결 실패"} · backend 컨테이너가 실행 중인지(<code>sudo docker compose ps backend</code>), nginx 템플릿이 최신인지 확인합니다.</p>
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
  const canAdmin = Boolean(ME && ME.role === "admin");
  const s = o.settings || {};
  SETTINGS = s;
  // 전체 스위치는 기본 적용(2026-12-20 소유자 결정). 끄는 버튼은 없고, 꺼져 있을 때만 켜기를 보인다.
  const sw = (key, label) => `<li><span>${label}</span><span class="sw-state">${s[key] ? '<span class="pill ok">기본 적용</span>' : onOff(false)}${canAdmin && !s[key]
    ? `<button type="button" class="btn ghost small" data-switch="${key}">켜기</button>` : ""}</span></li>`;
  section("settings", `<ul class="switches">
      ${sw("enabled", "아침 브리핑·알림")}
      ${sw("ai_enabled", "AI 분석")}
      ${sw("check_enabled", "업무 중 확인(14:00)")}
    </ul>
    <div class="settings-rows">
      <div><span class="k">Jira 링크 주소</span><span class="v">${s.jira_site_url ? `<code>${text(s.jira_site_url)}</code>` : '<span class="muted">없음</span>'}</span>${canAdmin ? '<button type="button" class="btn ghost small" data-act="jira">바꾸기</button>' : ""}</div>
      <div><span class="k">AI 판단</span><span class="v">AI 분석이 켜져 있으면 매일 아침 브리핑에서 열린 이슈를 모두 새로 판단합니다(최대 60건).</span></div>
    </div>
    ${s.updated_at ? `<p class="settings-meta">마지막 변경 ${text(kst(s.updated_at))}</p>` : ""}`);

  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  const hs = Array.isArray(o.holidays) ? o.holidays : [];
  HOLIDAYS = hs;
  const dow = d => "일월화수목금토"[new Date(`${d}T00:00:00Z`).getUTCDay()];
  const hRows = hs.map((h, i) => `<tr class="${h.date < today ? "past" : ""}">
      <td><code>${text(h.date)}</code> <span class="note-inline">(${dow(h.date)})</span></td>
      <td>${text(h.name)}${h.date < today ? '<p class="note">지난 날</p>' : ""}</td>
      ${canWrite ? `<td class="act"><button type="button" class="btn quiet small danger-text" data-holiday="${i}">삭제</button></td>` : ""}
    </tr>`).join("");
  section("holidays", `${canWrite ? `<form id="holiday-form" class="add-row" novalidate>
      <div class="field" id="f-h_date"><label class="sr" for="h_date">날짜</label>${datePickerHtml("h_date")}<p class="error" data-for="h_date"></p></div>
      <div class="field" id="f-h_name"><label class="sr" for="h_name">이름</label><input type="text" id="h_name" maxlength="60" placeholder="이름(예: 설날, 회사 창립일)"><p class="error" data-for="h_name"></p></div>
      <button type="submit" class="btn primary" id="h_add"><span>추가</span></button>
    </form>` : ""}${hs.length
    ? table(`<th>날짜</th><th>이름</th>${canWrite ? '<th><span class="sr">작업</span></th>' : ""}`, hRows)
    : '<p class="empty">등록된 휴무일이 없습니다. 공휴일을 미리 넣어 두세요.</p>'}`);
  if (canWrite) mountDatePicker("h_date", HOLIDAYS.map(h => h.date));

  const ms = Array.isArray(o.members) ? o.members : null;
  MEMBERS = ms || [];
  if (ms && canAdmin) {
    const mRows = ms.map((m, i) => `<tr>
        <td><span class="name">${text(m.display_name || m.login)}</span>${m.display_name ? `<p class="note">${text(m.login)}</p>` : ""}</td>
        <td><span class="pill ${m.role === "admin" ? "ok" : "off"}">${text(ROLE_LABEL[m.role] || m.role)}</span></td>
        <td>${m.enabled ? '<span class="pill ok">켜짐</span>' : '<span class="pill off">꺼짐</span>'}</td>
        <td class="act"><button type="button" class="btn ghost row-btn" data-member="${i}">수정</button></td>
      </tr>`).join("");
    section("members", `<div class="panel-tools"><button type="button" class="btn ghost small" data-act="member_new"><svg class="ico"><use href="#i-plus"/></svg><span>회원 추가</span></button></div>
      ${table('<th>이름·로그인 ID</th><th>역할</th><th>상태</th><th><span class="sr">작업</span></th>', mRows)}
      <p class="note">로그인 비밀번호는 서버에서 <code>opsflow-passwd.py</code>로 따로 만듭니다(<a href="/help/?doc=admin#사람-추가">관리자 가이드</a>의 「사람 추가」). 여기서는 들어온 사람의 역할만 정합니다.</p>`);
  } else {
    document.getElementById("members").hidden = true;
  }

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
  section("customers", `${warn}<p class="alert warn" id="slack-scope-note" hidden></p>${cs.length
    ? table(`<th>고객사</th><th>상태</th><th>Slack 채널</th><th>정 담당 / 부 담당</th><th>오늘 브리핑</th>${canWrite ? '<th><span class="sr">작업</span></th>' : ""}`, rows)
    : '<p class="empty">고객사가 없습니다.</p>'}`);
  fillSlackNames();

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

// ---------- 알림 스위치·Jira 주소·AI 판단·휴무일·회원(6.2–6.3·6.2) ----------
const $id = x => document.getElementById(x);
let SETTINGS = {};
let HOLIDAYS = [];
let MEMBERS = [];
let modalSpec = null;
let modalFocus = null;

const SWITCH_LABEL = { enabled: "아침 브리핑·알림", ai_enabled: "AI 분석", check_enabled: "업무 중 확인(14:00)" };

function field(f) {
  const idf = `m_${f.name}`;
  const opt = f.optional ? ` <span class="optional">${text(f.optional)}</span>` : "";
  let input;
  if (f.type === "select") {
    input = `<select id="${idf}">${f.options.map(([v, l]) => `<option value="${text(v)}"${v === f.value ? " selected" : ""}>${text(l)}</option>`).join("")}</select>`;
  } else if (f.type === "check") {
    return `<label class="check switch-row"><input type="checkbox" id="${idf}"${f.value ? " checked" : ""}><span>${text(f.label)}${f.hint ? `<small>${text(f.hint)}</small>` : ""}</span></label>`;
  } else {
    input = `<input type="text" id="${idf}" value="${text(f.value || "")}" maxlength="${f.maxlength || 200}" autocomplete="off" spellcheck="false"${f.placeholder ? ` placeholder="${text(f.placeholder)}"` : ""}${f.readonly ? " readonly" : ""}>`;
  }
  return `<div class="field" id="f-${idf}"><label class="label" for="${idf}">${text(f.label)}${opt}</label>${input}${f.hint ? `<p class="hint">${text(f.hint)}</p>` : ""}<p class="error" data-for="${idf}"></p></div>`;
}

function openModal(spec) {
  modalSpec = spec;
  modalFocus = document.activeElement;
  $id("modal-title").textContent = spec.title;
  $id("modal-lead").textContent = spec.lead || "";
  $id("modal-fields").innerHTML = (spec.fields || []).map(field).join("");
  const ok = $id("modal-ok");
  ok.querySelector("span").textContent = spec.ok || "확인";
  ok.className = `btn ${spec.danger ? "danger" : "primary"}`;
  modalAlert("");
  $id("backdrop").hidden = false;
  $id("modal").hidden = false;
  const first = $id("modal-fields").querySelector("input:not([readonly]), select");
  (first || ok).focus();
}

function closeModal() {
  $id("modal").hidden = true;
  if ($id("drawer").hidden) $id("backdrop").hidden = true;
  modalSpec = null;
  if (modalFocus && modalFocus.focus) modalFocus.focus();
}

function modalAlert(msg, kind = "danger") {
  const a = $id("modal-alert");
  a.textContent = msg;
  a.className = `alert ${kind}`;
  a.hidden = !msg;
}

function modalValues() {
  const v = {};
  for (const f of modalSpec.fields || []) {
    const el = $id(`m_${f.name}`);
    v[f.name] = f.type === "check" ? el.checked : el.value.trim();
  }
  return v;
}

function markErrors(errors, prefix) {
  let first = null;
  for (const [k, msg] of Object.entries(errors || {})) {
    const e = document.querySelector(`.error[data-for="${prefix}${k}"]`);
    if (!e) continue;
    e.textContent = msg;
    $id(`f-${prefix}${k}`).classList.add("is-invalid");
    if (!first) first = $id(`${prefix}${k}`);
  }
  if (first) first.focus();
  return Boolean(first);
}

function unmark(root) {
  for (const el of root.querySelectorAll(".is-invalid")) el.classList.remove("is-invalid");
  for (const el of root.querySelectorAll(".error")) el.textContent = "";
}

async function callSettings(p) {
  if (USE_MOCK) return mockSettings(p);
  try {
    const res = await fetch("/api/backend/v1/settings", {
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

function failText(r) {
  const b = r.body || {};
  if (b.errors && b.errors.form) return b.errors.form;
  if (b.errors && b.errors.switches) return b.errors.switches;
  return DENY[b.reason] || (r.status === 404 ? "백엔드에 설정 변경(/settings)이 없습니다. nginx 템플릿과 backend가 최신인지 확인하세요."
    : r.status ? `요청이 거부되었습니다(HTTP ${r.status}).` : "백엔드에 연결하지 못했습니다.");
}

$id("modal-form").addEventListener("submit", async e => {
  e.preventDefault();
  if (!modalSpec) return;
  unmark($id("modal-fields"));
  modalAlert("");
  const values = modalValues();
  const local = modalSpec.check ? modalSpec.check(values) : {};
  if (markErrors(local, "m_")) return;
  const ok = $id("modal-ok");
  ok.classList.add("is-busy");
  ok.disabled = true;
  const r = await callSettings(modalSpec.payload(values));
  ok.classList.remove("is-busy");
  ok.disabled = false;
  if (r.status === 200 && r.body && r.body.status === "ok") {
    const msg = typeof modalSpec.done === "function" ? modalSpec.done(r.body) : modalSpec.done;
    closeModal();
    toast(msg);
    await loadOverview(USE_MOCK);
    return;
  }
  if (r.status === 400 && r.body && markErrors(r.body.errors, "m_")) return;
  modalAlert(failText(r));
});
$id("modal-cancel").addEventListener("click", closeModal);
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$id("modal").hidden) closeModal(); });

function openSwitch(key) {
  // 켜기만 있다. 꺼져 있는 건 예전에 psql로 끈 경우뿐이다.
  openModal({
    title: `${SWITCH_LABEL[key]}을(를) 다시 켤까요?`,
    lead: "기본 적용 상태로 돌아가고, 다음 예약 실행부터 다시 동작합니다.",
    fields: [{ name: "reason", label: "사유", optional: "선택 · 변경 기록에 남음" }],
    ok: "켜기",
    payload: v => ({ action: "switches", [key]: true, reason: v.reason }),
    done: `${SWITCH_LABEL[key]}을(를) 켰습니다.`,
  });
}

function openJira() {
  openModal({
    title: "Jira 링크 주소 바꾸기",
    lead: "Slack 알림의 이슈 링크가 이 주소로 만들어집니다.",
    fields: [
      { name: "jira_site_url", label: "Jira 사이트 주소", value: SETTINGS.jira_site_url || "", placeholder: "https://<사이트>.atlassian.net", hint: "Jira를 열었을 때 주소창의 맨 앞부분입니다." },
      { name: "reason", label: "사유", optional: "선택" },
    ],
    ok: "저장",
    check: v => (v.jira_site_url && !/^https:\/\/[a-z0-9-]+\.atlassian\.net\/?$/i.test(v.jira_site_url) ? { jira_site_url: "https://<사이트>.atlassian.net 형식이어야 합니다." } : {}),
    payload: v => ({ action: "jira_url", jira_site_url: v.jira_site_url, reason: v.reason }),
    done: "Jira 링크 주소를 저장했습니다.",
  });
}

function openHolidayDelete(h) {
  openModal({
    title: `${h.date} ${h.name}을(를) 지울까요?`,
    lead: "지우면 이 날도 아침 브리핑과 업무 중 확인이 돕니다.",
    fields: [],
    ok: "삭제",
    danger: true,
    payload: () => ({ action: "holiday_delete", date: h.date }),
    done: `${h.date} 휴무일을 지웠습니다.`,
  });
}

function openMember(m) {
  const isNew = !m;
  const roles = Object.keys(ROLE_LABEL).map(r => [r, `${ROLE_LABEL[r]} · ${ROLE_NOTE[r]}`]);
  openModal({
    title: isNew ? "회원 추가" : `${m.display_name || m.login} 수정`,
    lead: isNew ? "로그인 파일에 만든 로그인 ID와 똑같이 넣습니다(대소문자 구분)." : "",
    fields: [
      { name: "login", label: "로그인 ID", value: isNew ? "" : m.login, readonly: !isNew, maxlength: 64, placeholder: "예: opsflow-team" },
      { name: "display_name", label: "화면에 보일 이름", optional: "선택", value: isNew ? "" : m.display_name, maxlength: 60 },
      { name: "role", label: "역할", type: "select", options: roles, value: isNew ? "engineer" : m.role },
      { name: "enabled", label: "켜짐", type: "check", value: isNew ? true : m.enabled, hint: "끄면 로그인은 되어도 접수와 설정을 쓸 수 없습니다." },
      { name: "reason", label: "사유", optional: "선택 · 변경 기록에 남음" },
    ],
    ok: isNew ? "추가" : "저장",
    check: v => (!/^[A-Za-z0-9._@-]{2,64}$/.test(v.login) ? { login: "로그인 ID는 영문자·숫자·. _ @ - 로 2~64자입니다." } : {}),
    payload: v => ({ action: "member_save", ...v }),
    done: v => `${(v.data && (v.data.display_name || v.data.login)) || "회원"}을(를) 저장했습니다.`,
  });
}

$id("settings-body").addEventListener("click", e => {
  const s = e.target.closest("[data-switch]");
  if (s) return openSwitch(s.dataset.switch);
  const a = e.target.closest("[data-act]");
  if (a && a.dataset.act === "jira") return openJira();
});
$id("holidays-body").addEventListener("click", e => {
  const b = e.target.closest("[data-holiday]");
  if (b) openHolidayDelete(HOLIDAYS[Number(b.dataset.holiday)]);
});
$id("holidays-body").addEventListener("submit", async e => {
  if (e.target.id !== "holiday-form") return;
  e.preventDefault();
  const form = e.target;
  unmark(form);
  const p = { action: "holiday_add", date: $id("h_date_value").value, name: $id("h_name").value.trim() };
  const local = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) local.date = $id("h_date").dataset.error || "날짜를 고르세요.";
  if (!p.name) local.name = "이름을 적어 주세요.";
  if (markErrors(local, "h_")) return;
  const btn = $id("h_add");
  btn.classList.add("is-busy");
  btn.disabled = true;
  const r = await callSettings(p);
  btn.classList.remove("is-busy");
  btn.disabled = false;
  if (r.status === 200 && r.body && r.body.status === "ok") {
    toast(`${p.date} ${p.name}을(를) 휴무일로 넣었습니다.`);
    await loadOverview(USE_MOCK);
    return;
  }
  if (r.status === 400 && r.body && markErrors(r.body.errors, "h_")) return;
  toast(failText(r));
});
$id("members-body").addEventListener("click", e => {
  const b = e.target.closest("[data-member]");
  if (b) return openMember(MEMBERS[Number(b.dataset.member)]);
  const a = e.target.closest("[data-act]");
  if (a && a.dataset.act === "member_new") openMember(null);
});

// 미리보기용 가상 응답(서버와 같은 규칙 일부만).
function mockSettings(p) {
  const o = MOCK_OVERVIEW;
  const role = ME && ME.role;
  const adminOnly = ["switches", "jira_url", "member_save"].includes(p.action);
  if (!["admin", "operator"].includes(role)) return { status: 403, body: { status: "forbidden", reason: "read_only" } };
  if (adminOnly && role !== "admin") return { status: 403, body: { status: "forbidden", reason: "admin_only" } };
  const audit = (action, target) => o.audit.unshift({ at: new Date().toISOString(), actor: ME.login, action, target, reason: p.reason || "" });
  let data = null;
  if (p.action === "switches") {
    for (const k of ["enabled", "ai_enabled", "check_enabled"]) if (typeof p[k] === "boolean") o.settings[k] = p[k];
    o.settings.updated_at = new Date().toISOString();
    audit("setting.switches", Object.keys(p).filter(k => k in SWITCH_LABEL).join(","));
  } else if (p.action === "jira_url") {
    o.settings.jira_site_url = p.jira_site_url.replace(/\/+$/, "").toLowerCase();
    audit("setting.jira_url", "jira_site_url");
  } else if (p.action === "holiday_add") {
    o.holidays = o.holidays.filter(h => h.date !== p.date).concat([{ date: p.date, name: p.name }]).sort((a, b) => a.date.localeCompare(b.date));
    audit("holiday.add", p.date);
  } else if (p.action === "holiday_delete") {
    o.holidays = o.holidays.filter(h => h.date !== p.date);
    audit("holiday.delete", p.date);
  } else if (p.action === "member_save") {
    const t = o.members.find(m => m.login === p.login);
    const admins = o.members.filter(m => m.role === "admin" && m.enabled).length;
    if (t && t.role === "admin" && t.enabled && (p.role !== "admin" || !p.enabled) && admins <= 1) {
      return { status: 400, body: { status: "invalid", reason: "invalid_input", errors: { role: "마지막 관리자입니다. 다른 관리자를 먼저 두세요." } } };
    }
    const next = { login: p.login, role: p.role, display_name: p.display_name, enabled: p.enabled };
    if (t) Object.assign(t, next); else o.members.push(next);
    data = next;
    audit(t ? "member.update" : "member.create", p.login);
  }
  return { status: 200, body: { status: "ok", action: p.action, result: "saved", data } };
}

// ---------- 고객사 연결 수정(6.1): 관리자·운영자만 ----------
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
  for (const f of ["channel_id", "owner", "backup"]) showSidHint(f);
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

// 수정 패널: ID를 넣으면 칸 아래에 Slack 이름을 보여 준다(입력을 멈추고 1A.4초 뒤).
const sidTimers = {};
async function showSidHint(field) {
  const el = document.querySelector(`[data-sid-for="${field}"]`);
  if (!el) return;
  const v = $id(field).value.trim();
  el.className = "sid-hint";
  if (!v || !(USE_MOCK || SID_RE.test(v))) { el.innerHTML = ""; return; }
  await lookupSlack([v]);
  if ($id(field).value.trim() !== v) return;
  const n = SLACK_NAMES.get(v);
  if (n && n.error) el.className = "sid-hint bad";
  el.innerHTML = !n ? "" : n.name
    ? `<svg class="ico"><use href="#i-check"/></svg><span>${text(n.name)}</span>${n.note ? `<span class="sid-note">${text(n.note)}</span>` : ""}`
    : "Slack에서 찾지 못했습니다. ID를 다시 복사하세요.";
}
for (const f of ["channel_id", "owner", "backup"]) {
  document.getElementById(f)?.addEventListener("input", () => {
    clearTimeout(sidTimers[f]);
    sidTimers[f] = setTimeout(() => showSidHint(f), 400);
  });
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

// 서버와 같은 형식 검사(빠른 안내용). 최종 판단은 백엔드가 한다.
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
    const res = await fetch("/api/backend/v1/route", {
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
  admin_only: "관리자만 바꿀 수 있는 설정입니다.",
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
  const reason = DENY[b.reason] || (r.status ? `요청이 거부되었습니다(HTTP ${r.status}).` : "백엔드에 연결하지 못했습니다.");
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
$id("backdrop").addEventListener("click", () => (!$id("modal").hidden ? closeModal() : closeEditor()));
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$id("drawer").hidden) closeEditor(); });
$id("route-form").addEventListener("submit", e => { e.preventDefault(); submit("save", $id("btn-save")); });
$id("btn-test").addEventListener("click", () => submit("test", $id("btn-test")));
$id("btn-disconnect").addEventListener("click", () => { $id("confirm").hidden = false; $id("reason").focus(); });
$id("btn-disconnect-no").addEventListener("click", () => { $id("confirm").hidden = true; });
$id("btn-disconnect-yes").addEventListener("click", () => submit("disconnect", $id("btn-disconnect-yes")));

load();

// ---------- 휴무일 날짜 선택(접수 화면의 시작일과 같은 모양) ----------
// 화면 입력칸 id가 <id>, 실제 값(YYYY-MM-DD)은 숨은 <id>_value. 올해 1월 1일부터 고를 수 있다.
const DP_WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const dpIso = d => d.toISOString().slice(0, 10);
const dpDate = iso => new Date(iso + "T00:00:00Z");
const dpAdd = (iso, n) => { const d = dpDate(iso); d.setUTCDate(d.getUTCDate() + n); return dpIso(d); };
const dpToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
const dpEntry = iso => `${iso} (${DP_WEEK[dpDate(iso).getUTCDay()]})`;
const dpLong = iso => { const d = dpDate(iso); return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${DP_WEEK[d.getUTCDay()]})`; };

function datePickerHtml(id) {
  return `<input type="hidden" id="${id}_value">
    <div class="datefield">
      <div class="date-trigger">
        <input type="text" class="date-entry" id="${id}" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="예: 2027-02-08">
        <button type="button" class="date-open" id="${id}_btn" aria-haspopup="dialog" aria-expanded="false" aria-label="달력에서 고르기"><svg class="ico" aria-hidden="true"><use href="#i-calendar"/></svg></button>
      </div>
      <div class="datepicker" id="${id}_panel" role="dialog" aria-modal="false" aria-labelledby="${id}_title" hidden>
        <div class="dp-head">
          <button type="button" class="dp-nav" data-dp="prev" aria-label="이전 달"><svg class="ico" aria-hidden="true"><use href="#i-left"/></svg></button>
          <p class="dp-title" id="${id}_title" aria-live="polite"></p>
          <button type="button" class="dp-nav" data-dp="next" aria-label="다음 달"><svg class="ico" aria-hidden="true"><use href="#i-right"/></svg></button>
        </div>
        <div class="dp-grid" role="grid" aria-labelledby="${id}_title">
          <div class="dp-row dp-week" role="row"><span role="columnheader" class="sun">일</span><span role="columnheader">월</span><span role="columnheader">화</span><span role="columnheader">수</span><span role="columnheader">목</span><span role="columnheader">금</span><span role="columnheader" class="sat">토</span></div>
          <div class="dp-days"></div>
        </div>
        <div class="dp-foot">
          <button type="button" class="dp-quick" data-dp="today">오늘</button>
          <button type="button" class="dp-quick" data-dp="tomorrow">내일</button>
          <span class="dp-note">점은 이미 등록한 휴무일</span>
        </div>
      </div>
    </div>`;
}

function mountDatePicker(id, taken) {
  const entry = $id(id), value = $id(`${id}_value`), btn = $id(`${id}_btn`), panel = $id(`${id}_panel`);
  if (!entry) return;
  const title = $id(`${id}_title`), days = panel.querySelector(".dp-days");
  const used = new Set(taken || []);
  const min = () => `${dpToday().slice(0, 4)}-01-01`;
  let view = null, focus = null;

  function parse(text) {
    const t = String(text || "").replace(/\([^)]*\)/g, "").replace(/\s+/g, "").trim();
    if (!t) return { iso: "" };
    const today = dpToday();
    if (t === "오늘") return { iso: today };
    if (t === "내일") return { iso: dpAdd(today, 1) };
    let y, m, d, x;
    if ((x = t.match(/^(\d{4})(\d{2})(\d{2})$/))) [, y, m, d] = x;
    else if ((x = t.match(/^(\d{4})[.\-\/년](\d{1,2})[.\-\/월](\d{1,2})[.일]?$/))) [, y, m, d] = x;
    else if ((x = t.match(/^(\d{2})(\d{2})$/))) [, m, d] = x;
    else if ((x = t.match(/^(\d{1,2})[.\-\/월](\d{1,2})[.일]?$/))) [, m, d] = x;
    else return { error: "날짜를 알아볼 수 없습니다. 2027-02-08처럼 입력하세요." };
    m = +m; d = +d;
    if (!y) {
      // 연도가 없으면 오늘이거나 그 뒤인 가장 가까운 날로 본다(휴무일은 보통 앞으로의 날).
      y = +today.slice(0, 4);
      if (`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` < today) y += 1;
    }
    const date = new Date(Date.UTC(+y, m - 1, d));
    if (date.getUTCFullYear() !== +y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return { error: "없는 날짜입니다. 월과 일을 확인하세요." };
    const iso = dpIso(date);
    if (iso < min()) return { error: "올해 1월 1일 이후 날짜만 넣을 수 있습니다." };
    return { iso };
  }
  function set(iso) {
    value.value = iso || "";
    entry.value = iso ? dpEntry(iso) : "";
    delete entry.dataset.error;
    $id(`f-${id}`).classList.remove("is-invalid");
    const err = document.querySelector(`.error[data-for="${id}"]`);
    if (err) err.textContent = "";
  }
  function commit() {
    const r = parse(entry.value);
    if (r.error) { value.value = ""; entry.dataset.error = r.error; return; }
    if (r.iso !== value.value || entry.value !== (r.iso ? dpEntry(r.iso) : "")) set(r.iso);
  }
  function render() {
    const today = dpToday(), lo = min();
    const y = view.getUTCFullYear(), m = view.getUTCMonth();
    title.textContent = `${y}년 ${m + 1}월`;
    panel.querySelector('[data-dp="prev"]').disabled = dpIso(new Date(Date.UTC(y, m, 0))) < lo;
    const start = new Date(Date.UTC(y, m, 1 - new Date(Date.UTC(y, m, 1)).getUTCDay()));
    days.textContent = "";
    for (let w = 0; w < 6; w++) {
      const row = document.createElement("div");
      row.className = "dp-row";
      row.setAttribute("role", "row");
      for (let i = 0; i < 7; i++) {
        const d = new Date(start); d.setUTCDate(start.getUTCDate() + w * 7 + i);
        const iso = dpIso(d);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "dp-day";
        b.setAttribute("role", "gridcell");
        b.dataset.date = iso;
        b.textContent = d.getUTCDate();
        b.setAttribute("aria-label", dpLong(iso) + (iso === today ? ", 오늘" : "") + (used.has(iso) ? ", 이미 휴무일" : ""));
        if (d.getUTCMonth() !== m) b.classList.add("is-outside");
        if (iso === today) b.classList.add("is-today");
        if (used.has(iso)) b.classList.add("is-taken");
        if (i === 0) b.classList.add("is-sun");
        if (i === 6) b.classList.add("is-sat");
        if (iso === value.value) b.setAttribute("aria-selected", "true");
        if (iso < lo) b.disabled = true;
        b.tabIndex = iso === focus ? 0 : -1;
        row.appendChild(b);
      }
      days.appendChild(row);
    }
  }
  function moveTo(iso) {
    if (iso < min()) iso = min();
    focus = iso;
    const d = dpDate(iso);
    if (d.getUTCFullYear() !== view.getUTCFullYear() || d.getUTCMonth() !== view.getUTCMonth()) view = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    render();
    const c = days.querySelector(`[data-date="${iso}"]`);
    if (c) c.focus();
  }
  function open() {
    const base = value.value || dpToday();
    const d = dpDate(base);
    view = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    focus = base;
    panel.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    render();
    const c = days.querySelector(`[data-date="${base}"]`);
    if (c) c.focus();
    document.addEventListener("pointerdown", outside, true);
  }
  function close(back) {
    if (panel.hidden) return;
    panel.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", outside, true);
    if (back) entry.focus();
  }
  function outside(e) { if (!panel.contains(e.target) && !btn.contains(e.target)) close(false); }
  function pick(iso) { set(iso); close(true); }

  btn.addEventListener("click", () => { if (!panel.hidden) return close(true); commit(); open(); });
  entry.addEventListener("keydown", e => {
    if (e.key === "Enter") { commit(); }
    else if (e.altKey && e.key === "ArrowDown") { e.preventDefault(); commit(); open(); }
  });
  entry.addEventListener("blur", () => { if (panel.hidden) commit(); });
  entry.addEventListener("focus", () => entry.select());
  panel.addEventListener("click", e => {
    const day = e.target.closest(".dp-day");
    if (day && !day.disabled) return pick(day.dataset.date);
    const act = e.target.closest("[data-dp]");
    if (!act) return;
    const k = act.dataset.dp;
    if (k === "today") return pick(dpToday());
    if (k === "tomorrow") return pick(dpAdd(dpToday(), 1));
    view = new Date(Date.UTC(view.getUTCFullYear(), view.getUTCMonth() + (k === "prev" ? -1 : 1), 1));
    focus = dpIso(view);
    render();
  });
  panel.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); return close(true); }
    const day = e.target.closest(".dp-day");
    if (!day) return;
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in moves) { e.preventDefault(); return moveTo(dpAdd(day.dataset.date, moves[e.key])); }
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const d = dpDate(day.dataset.date);
      d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + (e.key === "PageUp" ? -1 : 1));
      return moveTo(dpIso(d));
    }
  });
}
