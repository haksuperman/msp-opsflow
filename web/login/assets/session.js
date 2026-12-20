// 접수 웹(/)과 설정 화면(/admin/)이 함께 쓰는 로그인 도우미(모양은 /login/assets/topbar.css).
// 1) API가 401(로그인 만료)을 돌려주면 로그인 페이지로 보낸다.
// 2) 상단 띠 오른쪽에 사용자 가이드·관리자 가이드 메뉴, 설정(톱니바퀴) 아이콘과 계정 이름을 단다.
//    좁은 화면에서는 두 가이드를 계정 메뉴 안으로 옮긴다(topbar.css). 이름을 누르면 로그인 ID·역할·로그아웃이 나온다.
//    접수 화면으로는 왼쪽 로고(OpsFlow)와 설정 화면의 '접수 화면으로' 링크로 돌아간다.
// 화면 스크립트보다 먼저 불러야 한다(<script defer> 순서).
"use strict";
(() => {
  const here = location.pathname.startsWith("/admin/") ? "/admin/"
    : location.pathname.startsWith("/help/") ? `/help/${location.search.includes("doc=admin") ? "?doc=admin" : ""}` : "/";
  const mock = Boolean(new URLSearchParams(location.search).get("mock"));
  const toLogin = (reason) => location.replace(`/login/?reason=${reason}&next=${encodeURIComponent(here)}`);

  const original = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const res = await original(...args);
    const url = String(args[0] && args[0].url ? args[0].url : args[0]);
    if (res.status === 401 && url.startsWith("/api/")) toLogin("expired");
    return res;
  };

  const el = (tag, props = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "text") node.textContent = v;
      else node.setAttribute(k, v);
    }
    for (const c of children) node.appendChild(c);
    return node;
  };

  function gearIcon() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "of-gear");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    for (const d of [
      "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
      "M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
    ]) {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", d);
      svg.appendChild(p);
    }
    return svg;
  }

  function caret() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "of-caret");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", "m6 9.5 6 6 6-6");
    svg.appendChild(path);
    return svg;
  }

  async function whoAmI() {
    if (mock) return { name: "미리보기", login: "가상 응답", role: "" };
    try {
      const res = await original("/api/admin/v1/me", { headers: { Accept: "application/json" }, cache: "no-store" });
      if (res.status === 401) { toLogin("expired"); return null; }
      const body = await res.json().catch(() => null);
      if (!body || !body.login) return { name: "로그인됨", login: "", role: "" };
      if (body.status === "ok") return { name: body.display_name || body.login, login: body.login, role: body.role_label || "" };
      return { name: body.login, login: body.login, role: "회원 등록 안 됨" };
    } catch {
      return { name: "로그인됨", login: "", role: "" };
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const bar = document.querySelector(".bar");
    if (!bar) return;

    const doc = location.pathname.startsWith("/help/") ? (location.search.includes("doc=admin") ? "admin" : "user") : "";
    const guide = (key, label, cls) => {
      const a = el("a", { class: cls, href: `/help/?doc=${key}`, text: label });
      if (doc === key) a.setAttribute("aria-current", "page");
      return a;
    };
    const guides = el("nav", { class: "of-guides", "aria-label": "가이드" }, [
      guide("user", "사용자 가이드", "of-guide"), guide("admin", "관리자 가이드", "of-guide"),
    ]);
    const gear = el("a", { class: "of-icon-btn", href: "/admin/", title: "설정", "aria-label": "설정" }, [gearIcon()]);
    if (here === "/admin/") gear.setAttribute("aria-current", "page");

    const name = el("span", { class: "of-name", text: "" });
    const btn = el("button", { class: "of-account-btn", type: "button", "aria-haspopup": "menu", "aria-expanded": "false" }, [name, caret()]);
    const headName = el("strong", { text: "" });
    const headLogin = el("span", { text: "" });
    const headRole = el("span", { class: "of-role", text: "" });
    const logout = el("button", { class: "of-menu-item", type: "button", role: "menuitem", text: "로그아웃" });
    const menu = el("div", { class: "of-menu", role: "menu", hidden: "" }, [
      el("div", { class: "of-menu-head" }, [headName, headLogin, headRole]),
      guide("user", "사용자 가이드", "of-menu-item of-menu-guide"),
      guide("admin", "관리자 가이드", "of-menu-item of-menu-guide"),
      logout,
    ]);
    const account = el("div", { class: "of-account" }, [btn, menu]);
    bar.appendChild(el("div", { class: "of-top" }, [guides, gear, account]));

    const open = (on) => {
      menu.hidden = !on;
      btn.setAttribute("aria-expanded", String(on));
    };
    btn.addEventListener("click", () => open(menu.hidden));
    document.addEventListener("click", (e) => { if (!account.contains(e.target)) open(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { open(false); btn.focus(); } });

    logout.addEventListener("click", async () => {
      logout.disabled = true;
      try {
        await original("/auth/logout", { method: "POST", headers: { "X-OpsFlow-Request": "1" }, credentials: "same-origin" });
      } catch {
        // 연결이 끊겨도 로그인 페이지로 보낸다. 쿠키는 12시간 뒤 저절로 만료된다.
      }
      location.replace("/login/?reason=logout");
    });

    const me = await whoAmI();
    if (!me) return;
    name.textContent = me.name;
    btn.setAttribute("title", me.login ? `${me.name} (${me.login})` : me.name);
    headName.textContent = me.name;
    headLogin.textContent = me.login;
    headLogin.hidden = !me.login || me.login === me.name;
    headRole.textContent = me.role;
    headRole.hidden = !me.role;
  });
})();
