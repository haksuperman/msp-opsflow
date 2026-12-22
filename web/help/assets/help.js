// 가이드 화면(/help/?doc=user 또는 ?doc=admin). 서버에 같이 올린 매뉴얼(Markdown)의 한국어 부분을 읽어 보여 준다.
// 원본은 저장소 docs/user-manual.md, docs/operations-runbook.md이며, 서버에는 /help/에 복사한다(Phase 5F, 5F.3.3).
// 작은 Markdown 변환기: 제목, 문단, 목록(두 단계), 표, 코드 블록, 인용, 접는 칸(<details>), 굵게·기울임·코드·링크만 다룬다. 글은 모두 이스케이프한다.
"use strict";
(() => {
  const DOCS = {
    user: { file: "/help/user-manual.md", title: "사용자 가이드", lead: "접수 웹으로 요청을 등록하고, Slack 아침 브리핑과 14:00 확인에 대응하는 방법입니다." },
    admin: { file: "/help/admin-manual.md", title: "관리자 가이드", lead: "고객사·담당자 연결, 휴무일, 인증 정보 교체, 정기 확인과 문제 대응 방법입니다." },
  };
  const REPO = "https://github.com/haksuperman/opsflow-repo/blob/main/docs/";
  const LOCAL = { "user-manual.md": "/help/?doc=user", "operations-runbook.md": "/help/?doc=admin" };

  // 작업 단계의 이름표. 이 이름으로 시작하는 항목만 있는 목록은 왼쪽에 이름표, 오른쪽에 내용으로 그린다.
  const STEP = { "화면": "", "할 일": "do", "붙여 넣을 내용": "do", "성공 시": "ok", "실패 시 확인": "bad", "근거": "" };

  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function href(url) {
    if (/^https:\/\//.test(url)) return url;
    const [path, hash] = url.split("#");
    if (!path) return IDS.has(hash) ? `#${hash}` : null;
    const file = path.replace(/^\.\//, "");
    if (LOCAL[file]) return LOCAL[file] + (hash && hash !== "한국어" ? `#${hash}` : "");
    if (/^[\w./-]+$/.test(file)) return REPO + file.replace(/^(\.\.\/)+/, "");
    return null;
  }

  function inline(s) {
    const codes = [];
    let t = s.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
    t = esc(t);
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
      const h = href(url.replace(/&amp;/g, "&"));
      if (!h) return label;
      const ext = /^https:/.test(h);
      return `<a href="${esc(h)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>`;
    });
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>");
    // 「제목」이 이 가이드 안의 제목이면 그 자리로 가는 링크로 바꾼다.
    t = t.replace(/「([^」<]+)」/g, (m, title) => IDS.has(slug(title)) ? `<a href="#${slug(title)}">${title}</a>` : m);
    return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[Number(i)])}</code>`);
  }

  // GitHub와 같은 규칙의 제목 주소. 화면과 저장소에서 같은 링크를 쓴다.
  const slug = t => t.replace(/[`*]/g, "").trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
  let IDS = new Set();

  let SHIFT = 0; // 가장 큰 제목이 <h2>가 되도록 단계를 당긴다(한국어 부분은 ###부터 시작).
  let HEADS = [];
  let N2 = 0, N3 = 0; // 본문 제목 번호(목차와 같은 1., 1.1)

  function render(md) {
    const lines = md.replace(/\r/g, "").split("\n");
    const out = [];
    let i = 0;
    const isTable = l => /^\s*\|.*\|\s*$/.test(l);
    const cells = l => l.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
    while (i < lines.length) {
      const line = lines[i];
      const fence = line.match(/^(\s*)```/);
      if (fence) {
        const ind = fence[1].length, body = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { body.push(lines[i].slice(Math.min(ind, lines[i].search(/\S|$/)))); i++; }
        i++;
        out.push(`<div class="help-code"><button type="button" class="help-copy">복사</button><pre><code>${esc(body.join("\n"))}</code></pre></div>`);
        continue;
      }
      if (/^<details>\s*$/.test(line)) {
        const body = [];
        i++;
        while (i < lines.length && !/^<\/details>\s*$/.test(lines[i])) { body.push(lines[i]); i++; }
        i++;
        const m = (body[0] || "").match(/^<summary>(.*)<\/summary>\s*$/);
        out.push(`<details class="help-more"><summary>${esc(m ? m[1] : "더 보기")}</summary>${render(body.slice(m ? 1 : 0).join("\n"))}</details>`);
        continue;
      }
      if (!line.trim()) { i++; continue; }
      const h = line.match(/^(#{2,4})\s+(.*)$/);
      if (h) {
        const lv = Math.max(2, Math.min(h[1].length - SHIFT, 4));
        const id = slug(h[2]);
        let num = "";
        if (lv === 2) { N2++; N3 = 0; num = `${N2}.`; }
        else if (lv === 3) { N3++; num = N2 ? `${N2}.${N3}` : `${N3}.`; }
        HEADS.push({ lv, id, text: h[2], num });
        out.push(`<h${lv} id="${id}">${num ? `<span class="hnum">${num}</span>` : ""}${inline(h[2])}</h${lv}>`);
        i++;
        continue;
      }
      if (isTable(line)) {
        const rows = [];
        while (i < lines.length && isTable(lines[i])) { rows.push(lines[i]); i++; }
        const head = cells(rows[0]);
        const body = rows.slice(1).filter(r => !/^\s*\|[\s:|-]+\|\s*$/.test(r)).map(cells);
        out.push(`<div class="table-wrap"><table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
        continue;
      }
      if (/^\s*>/.test(line)) {
        const q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, "")); i++; }
        out.push(`<blockquote${/^\*\*주의\*\*/.test(q[0]) ? ' class="warn"' : ""}>${render(q.join("\n"))}</blockquote>`);
        continue;
      }
      if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
        const block = [];
        // 빈 줄 뒤라도 들여쓴 줄이나 같은 종류의 항목이 이어지면 한 목록으로 본다.
        const same = /^\s*\d/.test(line) ? /^\d+\.\s/ : /^[-*]\s/;
        while (i < lines.length) {
          const l = lines[i], next = lines[i + 1] || "";
          if (l.trim() === "") { if (!/^\s+\S/.test(next) && !same.test(next)) break; }
          else if (!/^\s/.test(l) && !same.test(l)) break;
          block.push(l);
          i++;
        }
        out.push(list(block));
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{2,4}\s|<\/?details>|\s*```|\s*>|\s*\||\s*([-*]|\d+\.)\s)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
      const text = para.join(" ");
      out.push(/^\*\*[^*]+\*\*(\([^)]*\))?$/.test(text) ? `<p class="help-sub">${inline(text)}</p>` : `<p>${inline(text)}</p>`);
    }
    return out.join("\n");
  }

  // 목록: 맨 앞 칸의 항목을 나누고, 항목 안의 들여쓴 줄(하위 목록, 코드, 표)은 다시 render로 그린다.
  function list(block) {
    const ordered = /^\s*\d+\./.test(block[0]);
    const items = [];
    for (const l of block) {
      const m = l.match(/^([-*]|\d+\.)\s+(.*)$/);
      if (m) items.push({ first: m[2], rest: [] });
      else if (items.length) items[items.length - 1].rest.push(l);
    }
    const label = it => (it.first.match(/^\*\*([^*]+):\*\*\s*(.*)$/) || []);
    const steps = !ordered && items.length > 1 && items.every(it => label(it)[1] in STEP);
    const html = items.map(it => {
      const ind = it.rest.filter(r => r.trim()).reduce((a, r) => Math.min(a, r.search(/\S/)), 99);
      const rest = it.rest.map(r => r.slice(Math.min(ind, 99))).join("\n");
      const cont = rest.trim() ? render(rest) : "";
      if (steps) {
        const [, name, text] = label(it);
        return `<li><span class="help-label ${STEP[name]}">${name}</span><div>${text ? `<p>${inline(text)}</p>` : ""}${cont}</div></li>`;
      }
      return `<li>${inline(it.first)}${cont}</li>`;
    }).join("");
    return ordered ? `<ol>${html}</ol>` : `<ul${steps ? ' class="help-steps"' : ""}>${html}</ul>`;
  }

  // 목차: 큰 제목(<h2>)과 그 아래 작업 제목(<h3>)을 링크로 모은다.
  function toc() {
    const groups = [];
    for (const h of HEADS) {
      if (h.lv === 2) groups.push({ h, kids: [] });
      else if (h.lv === 3 && groups.length) groups[groups.length - 1].kids.push(h);
    }
    if (groups.length < 2) return "";
    const link = h => `<a href="#${h.id}"><span class="hnum">${h.num}</span>${inline(h.text).replace(/<a [^>]*>|<\/a>/g, "")}</a>`;
    return `<nav class="help-toc" aria-label="목차"><details open><summary>목차</summary><ol>${groups.map(g =>
      `<li>${link(g.h)}${g.kids.length ? `<ul>${g.kids.map(k => `<li>${link(k)}</li>`).join("")}</ul>` : ""}</li>`).join("")}</ol></details></nav>`;
  }

  // 읽는 중인 제목을 목차에서 표시한다.
  function follow(box) {
    const links = new Map([...box.querySelectorAll(".help-toc a")].map(a => [decodeURIComponent(a.hash.slice(1)), a]));
    const heads = [...box.querySelectorAll("h2[id], h3[id]")].filter(h => links.has(h.id));
    const nav = box.querySelector(".help-toc");
    let now = null, queued = false;
    const mark = () => {
      queued = false;
      let cur = heads[0];
      for (const h of heads) { if (h.getBoundingClientRect().top > 120) break; cur = h; }
      const a = cur && links.get(cur.id);
      if (!a || a === now) return;
      if (now) now.removeAttribute("aria-current");
      a.setAttribute("aria-current", "true");
      now = a;
      // 목차가 길면 표시한 줄이 보이도록 목차 안에서만 움직인다(본문은 그대로).
      if (nav.scrollHeight > nav.clientHeight) nav.scrollTop = a.offsetTop - nav.clientHeight / 2;
    };
    addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(mark); } }, { passive: true });
    mark();
  }

  // 코드 블록의 복사 버튼. 클립보드를 쓸 수 없는 접속(HTTP)에서는 글을 선택해 준다.
  async function copy(btn) {
    const code = btn.parentElement.querySelector("code");
    try {
      await navigator.clipboard.writeText(code.textContent);
      btn.textContent = "복사됨";
    } catch {
      getSelection().selectAllChildren(code);
      btn.textContent = "Ctrl+C";
    }
    setTimeout(() => { btn.textContent = "복사"; }, 1500);
  }

  // 한국어 부분: "## 한국어" 다음부터 끝의 '---'(참고 링크) 앞까지. 첫 줄 제목은 화면 제목과 겹쳐서 뺀다.
  function korean(md) {
    const lines = md.replace(/\r/g, "").split("\n");
    const start = lines.findIndex(l => /^##\s+한국어\s*$/.test(l));
    const body = start >= 0 ? lines.slice(start + 1) : lines;
    const end = body.findIndex(l => l.trim() === "---");
    return (end >= 0 ? body.slice(0, end) : body).join("\n");
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const key = new URLSearchParams(location.search).get("doc") === "admin" ? "admin" : "user";
    const d = DOCS[key];
    document.title = `OpsFlow ${d.title}`;
    document.getElementById("page-title").textContent = d.title;
    document.getElementById("page-lead").textContent = d.lead;
    const box = document.getElementById("doc");
    try {
      const res = await fetch(d.file, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const md = korean(await res.text());
      const levels = [...md.matchAll(/^(#{2,4})\s/gm)].map(m => m[1].length);
      SHIFT = levels.length ? Math.min(...levels) - 2 : 0;
      HEADS = [];
      IDS = new Set([...md.matchAll(/^#{2,4}\s+(.*)$/gm)].map(m => slug(m[1])));
      N2 = 0; N3 = 0;
      const body = render(md);
      const nav = toc();
      box.innerHTML = `${nav}<div class="help-body">${body}</div>`;
      box.classList.toggle("has-toc", !!nav);
      if (nav) {
        if (matchMedia("(max-width: 1000px)").matches) box.querySelector(".help-toc details").open = false;
        follow(box);
      }
      box.addEventListener("click", e => { const b = e.target.closest(".help-copy"); if (b) copy(b); });
      const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) target.scrollIntoView();
    } catch (e) {
      box.innerHTML = `<p>가이드를 불러오지 못했습니다(${esc(String(e.message || e))}). 서버의 <code>frontend/html/help/</code>에 매뉴얼 파일이 있는지 확인하세요.</p>`;
    }
  });
})();
