// 접수 웹(/)과 설정 화면(/admin/)이 함께 쓰는 로그인 도우미.
// 1) API가 401(로그인 만료)을 돌려주면 로그인 페이지로 보낸다.
// 2) 상단 띠 오른쪽에 로그아웃 버튼을 단다.
// 화면 스크립트보다 먼저 불러야 한다(<script defer> 순서).
"use strict";
(() => {
  const here = location.pathname.startsWith("/admin/") ? "/admin/" : "/";
  const toLogin = (reason) => location.replace(`/login/?reason=${reason}&next=${encodeURIComponent(here)}`);

  const original = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const res = await original(...args);
    const url = String(args[0] && args[0].url ? args[0].url : args[0]);
    if (res.status === 401 && url.startsWith("/api/")) toLogin("expired");
    return res;
  };

  document.addEventListener("DOMContentLoaded", () => {
    if (new URLSearchParams(location.search).get("mock")) return;
    const host = document.querySelector(".bar-right") || document.querySelector(".bar");
    if (!host) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bar-logout";
    btn.textContent = "로그아웃";
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        await original("/auth/logout", { method: "POST", headers: { "X-OpsFlow-Request": "1" }, credentials: "same-origin" });
      } catch {
        // 연결이 끊겨도 로그인 페이지로 보낸다. 쿠키는 12시간 뒤 저절로 만료된다.
      }
      location.replace("/login/?reason=logout");
    });
    host.appendChild(btn);
  });
})();
