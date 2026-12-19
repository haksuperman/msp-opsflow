// OpsFlow 관리자 페이지 (Phase 5F.2~5F.3): 로그인한 사용자와 역할, 그리고 읽기 전용 현황(요약, 설정, 고객사 연결, 최근 실행, 변경 기록).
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
    const who = document.getElementById("who");
    who.innerHTML = `<strong>${text(body.display_name)}</strong><span class="login">(${text(body.login)})</span><span class="role">${text(body.role_label)}</span>`;
    who.hidden = false;
    const intake = body.can_intake === false ? " 이 역할은 접수 웹에서 이슈를 등록할 수 없습니다." : "";
    headline("운영 현황", `${body.display_name} 님은 ${body.role_label} 역할입니다. 이 화면은 아직 읽기 전용입니다.${intake}`,
      { kind: "info", icon: "#i-lock", text: "읽기 전용" });
    document.getElementById("next").hidden = false;
    await loadOverview(useMock);
    return;
  }
  if (status === 403) {
    const reason = body && REASONS[body.reason] ? REASONS[body.reason] : "이 계정으로는 관리자 페이지를 쓸 수 없습니다.";
    headline("접근 권한 없음", reason, { kind: "warn", icon: "#i-alert", text: "권한 없음" });
    const login = body && body.login ? `<p>로그인 ID: <code>${text(body.login)}</code></p>` : "";
    show(`<h2>관리자 페이지를 열 수 없습니다</h2><p>${text(reason)}</p>${login}`);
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
    section("settings", `<p class="alert danger">현황을 불러오지 못했습니다(HTTP ${status || "연결 실패"}). n8n에서 관리자 API 워크플로의 현황 조회가 Publish되어 있는지 확인하세요.</p>`);
    return;
  }

  const cs = Array.isArray(o.customers) ? o.customers : [];
  const count = st => cs.filter(c => c.state === st).length;
  const attention = count("no_channel") + count("not_in_jira");
  const summary = document.getElementById("summary");
  summary.innerHTML = `
    <div class="stat"><span>고객사</span><strong>${cs.length}</strong></div>
    <div class="stat ok"><span>연결됨</span><strong>${count("connected")}</strong></div>
    <div class="stat${attention ? " warn" : ""}"><span>확인 필요(채널 없음·Jira에 없음)</span><strong>${attention}</strong></div>
    <div class="stat"><span>오늘 브리핑 보냄</span><strong>${cs.filter(c => c.briefed_today).length}</strong></div>`;
  summary.hidden = false;

  const s = o.settings || {};
  section("settings", `<ul class="switches">
      <li>아침 브리핑·알림 ${onOff(s.enabled)}</li>
      <li>AI 분석 ${onOff(s.ai_enabled)}</li>
      <li>업무 중 확인(14:00) ${onOff(s.check_enabled)}</li>
    </ul>
    <p class="settings-foot"><span>Jira 링크 주소 ${s.jira_site_url ? `<code>${text(s.jira_site_url)}</code>` : "없음"}</span>${s.updated_at ? `<span>마지막 변경 ${text(kst(s.updated_at))}</span>` : ""}</p>`);

  const warn = o.jira_error ? `<p class="alert warn">Jira 고객사 선택지를 읽지 못해 DB에 등록된 고객사만 보여 줍니다. (${text(o.jira_error)})</p>` : "";
  const rows = cs.map(c => {
    const [label, cls] = STATE[c.state] || [c.state, "off"];
    const owners = c.state === "no_channel" ? DASH
      : `${id(c.owner)} / ${id(c.backup)}${!c.owner && !c.backup ? '<p class="note">담당이 없으면 업무 중 확인 답글이 채널에도 보입니다.</p>' : ""}`;
    return `<tr>
      <td><span class="name">${text(c.name)}</span>${c.jira_disabled ? '<p class="note">Jira에서 비활성</p>' : ""}</td>
      <td><span class="pill ${cls}">${text(label)}</span></td>
      <td>${c.state === "no_channel" ? DASH : id(c.channel_id)}</td>
      <td>${owners}</td>
      <td>${c.briefed_today ? '<span class="pill ok">보냄</span>' : DASH}</td>
    </tr>`;
  }).join("");
  section("customers", `${warn}${cs.length
    ? table("<th>고객사</th><th>상태</th><th>Slack 채널</th><th>정 담당 / 부 담당</th><th>오늘 브리핑</th>", rows)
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

load();
