// OpsFlow 관리자 페이지 (Phase 5F.2): 로그인한 사용자와 역할만 보여 준다.
// ?mock=admin|operator|engineer|viewer|forbidden 은 API를 부르지 않고 가상 응답으로 화면만 확인한다.
"use strict";

const MOCK = {
  admin: { status: "ok", login: "admin-sample", role: "admin", can_intake: true, can_write: true, role_label: "관리자", display_name: "가상 관리자" },
  operator: { status: "ok", login: "operator-sample", role: "operator", can_intake: true, can_write: true, role_label: "운영자", display_name: "가상 운영자" },
  engineer: { status: "ok", login: "engineer-sample", role: "engineer", can_intake: true, can_write: false, role_label: "엔지니어", display_name: "가상 엔지니어" },
  viewer: { status: "ok", login: "viewer-sample", role: "viewer", can_intake: false, can_write: false, role_label: "조회", display_name: "가상 조회자" },
  forbidden: { status: "forbidden", reason: "not_registered", login: "unknown-sample" },
};

const REASONS = {
  no_login: "로그인 정보가 전달되지 않았습니다. OpsFlow 주소로 다시 접속하세요.",
  not_registered: "OpsFlow 회원으로 등록되지 않은 계정입니다. 관리자에게 등록을 요청하세요.",
  disabled: "꺼진 회원입니다. 관리자에게 문의하세요.",
};

function show(html) {
  document.getElementById("state").innerHTML = html;
}

function text(s) {
  const d = document.createElement("div");
  d.textContent = String(s ?? "");
  return d.innerHTML;
}

async function load() {
  const mock = new URLSearchParams(location.search).get("mock");
  let status = 0;
  let body = null;
  if (mock && MOCK[mock]) {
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
    who.textContent = `${body.display_name} (${body.login}) · ${body.role_label}`;
    who.hidden = false;
    show(`<h2>로그인 확인</h2><p><strong>${text(body.display_name)}</strong> 님은 <span class="badge">${text(body.role_label)}</span> 역할입니다.</p>${body.can_intake === false ? '<p class="muted">이 역할은 접수 웹에서 이슈를 등록할 수 없습니다.</p>' : ""}`);
    document.getElementById("next").hidden = false;
    return;
  }
  if (status === 403) {
    const reason = body && REASONS[body.reason] ? REASONS[body.reason] : "이 계정으로는 관리자 페이지를 쓸 수 없습니다.";
    const login = body && body.login ? `<p class="muted">로그인 ID: ${text(body.login)}</p>` : "";
    show(`<h2>접근 권한 없음</h2><p>${text(reason)}</p>${login}`);
    return;
  }
  show(`<h2>확인하지 못함</h2><p>관리자 API가 응답하지 않았습니다(HTTP ${status || "연결 실패"}). n8n에서 관리자 API 워크플로가 Publish되어 있는지 확인하세요.</p>`);
}

load();
