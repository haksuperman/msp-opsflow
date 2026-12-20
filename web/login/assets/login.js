// OpsFlow 로그인 페이지(/login/). ID·비밀번호를 /auth/login으로 보내고, 성공하면 원래 가려던 화면으로 간다.
"use strict";

// 로그인 뒤에 갈 곳은 이 서버 안의 화면으로만 제한한다.
function nextPath() {
  const next = new URLSearchParams(location.search).get("next") || "/";
  return /^\/((admin|help)\/)?(\?[A-Za-z0-9=&_.-]*)?$/.test(next) ? next : "/";
}

const MESSAGES = {
  401: "로그인 ID 또는 비밀번호가 맞지 않습니다.",
  429: "로그인 시도가 너무 많습니다. 1분쯤 뒤에 다시 시도하세요.",
  500: "로그인 설정이 준비되지 않았습니다. OpsFlow 관리자에게 문의하세요.",
};

function showError(text) {
  document.getElementById("error-text").textContent = text;
  document.getElementById("error").hidden = !text;
}

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("login-form");
  const login = document.getElementById("login");
  const password = document.getElementById("password");
  const submit = document.getElementById("submit");
  const toggle = document.getElementById("toggle");

  const reason = new URLSearchParams(location.search).get("reason");
  if (reason === "expired" || reason === "logout") {
    const notice = document.getElementById("notice");
    notice.textContent = reason === "logout" ? "로그아웃했습니다." : "로그인이 만료되었습니다. 다시 로그인하세요.";
    notice.hidden = false;
  }

  toggle.addEventListener("click", () => {
    const show = password.type === "password";
    password.type = show ? "text" : "password";
    toggle.setAttribute("aria-pressed", String(show));
    toggle.setAttribute("aria-label", show ? "비밀번호 숨기기" : "비밀번호 보기");
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");
    login.removeAttribute("aria-invalid");
    password.removeAttribute("aria-invalid");
    if (!login.value.trim()) { login.setAttribute("aria-invalid", "true"); login.focus(); showError("로그인 ID를 입력하세요."); return; }
    if (!password.value) { password.setAttribute("aria-invalid", "true"); password.focus(); showError("비밀번호를 입력하세요."); return; }

    submit.disabled = true;
    submit.textContent = "확인하는 중…";
    let status = 0;
    try {
      const res = await fetch("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-OpsFlow-Request": "1", Accept: "application/json" },
        body: JSON.stringify({ login: login.value.trim(), password: password.value }),
        credentials: "same-origin",
        cache: "no-store",
      });
      status = res.status;
    } catch {
      status = 0;
    }
    if (status === 200) {
      location.replace(nextPath());
      return;
    }
    submit.disabled = false;
    submit.textContent = "로그인";
    password.value = "";
    password.focus();
    showError(MESSAGES[status] || `로그인 서버에 연결하지 못했습니다(${status ? `HTTP ${status}` : "연결 실패"}).`);
  });
});
