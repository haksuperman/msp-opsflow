// 접수 웹(/)과 설정 화면(/admin/)이 함께 쓰는 로그인 도우미.
// 1) API가 401(로그인 만료)을 돌려주면 로그인 페이지로 보낸다.
// 2) 상단 띠 오른쪽에 로그아웃 버튼을 단다. 접수 웹에는 그 옆에 설정(톱니바퀴) 아이콘도 단다.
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
    const host = document.querySelector(".bar-right") || document.querySelector(".bar");
    if (!host) return;
    if (here === "/" && !document.querySelector('.bar a[href="/admin/"]')) {
      const link = document.createElement("a");
      link.className = "bar-icon";
      link.href = "/admin/";
      link.title = "설정";
      link.setAttribute("aria-label", "설정");
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      for (const d of [
        "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z",
        "M19.4 13.5a7.7 7.7 0 0 0 0-3l2-1.6-2-3.4-2.4.9a7.6 7.6 0 0 0-2.6-1.5L14 2.4h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.4l-2.4-.9-2 3.4 2 1.6a7.7 7.7 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4.9 2-3.4Z",
      ]) {
        const path = document.createElementNS(NS, "path");
        path.setAttribute("d", d);
        svg.appendChild(path);
      }
      link.appendChild(svg);
      host.appendChild(link);
    }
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
