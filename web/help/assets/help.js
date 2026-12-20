// 가이드 화면(/help/?doc=user 또는 ?doc=admin). 서버에 같이 올린 매뉴얼(Markdown)의 한국어 부분을 읽어 보여 준다.
// 원본은 저장소 docs/user-manual.md, docs/operations-runbook.md이며, 파일럿에는 /help/에 복사한다(Phase 5F, 5F.5.2).
// 작은 Markdown 변환기: 제목, 문단, 목록(두 단계), 표, 코드 블록, 인용, 굵게·기울임·코드·링크만 다룬다. 글은 모두 이스케이프한다.
"use strict";
(() => {
  const DOCS = {
    user: { file: "/help/user-manual.md", title: "사용자 가이드", lead: "접수 웹으로 요청을 등록하고, Slack 아침 브리핑과 14:00 확인에 대응하는 방법입니다." },
    admin: { file: "/help/admin-manual.md", title: "관리자 가이드", lead: "고객사·담당자 연결, 휴무일, 인증 정보 교체, 정기 확인과 문제 대응 방법입니다." },
  };
  const REPO = "https://github.com/haksuperman/opsflow-repo/blob/main/docs/";
  const LOCAL = { "user-manual.md": "/help/?doc=user", "operations-runbook.md": "/help/?doc=admin" };

  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function href(url) {
    if (/^https:\/\//.test(url)) return url;
    if (url.startsWith("#")) return null;
    const [path] = url.split("#");
    const file = path.replace(/^\.\//, "");
    if (LOCAL[file]) return LOCAL[file];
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
    return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[Number(i)])}</code>`);
  }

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
        out.push(`<pre><code>${esc(body.join("\n"))}</code></pre>`);
        continue;
      }
      if (!line.trim()) { i++; continue; }
      const h = line.match(/^(#{2,4})\s+(.*)$/);
      if (h) {
        const lv = Math.max(2, Math.min(h[1].length - SHIFT, 4));
        const id = `s${HEADS.length + 1}`;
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
        out.push(`<blockquote>${render(q.join("\n"))}</blockquote>`);
        continue;
      }
      if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
        const block = [];
        while (i < lines.length && (lines[i].trim() === "" ? /^\s+([-*]|\d+\.|\S)/.test(lines[i + 1] || "") : !/^(#{2,4})\s/.test(lines[i]))) {
          if (lines[i].trim() === "" && !/^\s/.test(lines[i + 1] || "")) break;
          if (lines[i].trim() !== "" && !/^\s/.test(lines[i]) && !/^([-*]|\d+\.)\s+/.test(lines[i])) break;
          block.push(lines[i]);
          i++;
        }
        out.push(list(block));
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{2,4}\s|\s*```|\s*>|\s*\||\s*([-*]|\d+\.)\s)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
      out.push(`<p>${inline(para.join(" "))}</p>`);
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
    const html = items.map(it => {
      const ind = it.rest.filter(r => r.trim()).reduce((a, r) => Math.min(a, r.search(/\S/)), 99);
      const rest = it.rest.map(r => r.slice(Math.min(ind, 99))).join("\n");
      const cont = rest.trim() ? render(rest) : "";
      return `<li>${inline(it.first)}${cont}</li>`;
    }).join("");
    return ordered ? `<ol>${html}</ol>` : `<ul>${html}</ul>`;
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
    return `<nav class="help-toc" aria-label="목차"><p class="help-toc-title">목차</p><ol>${groups.map(g =>
      `<li>${link(g.h)}${g.kids.length ? `<ul>${g.kids.map(k => `<li>${link(k)}</li>`).join("")}</ul>` : ""}</li>`).join("")}</ol></nav>`;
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
      N2 = 0; N3 = 0;
      const body = render(md);
      box.innerHTML = toc() + body;
    } catch (e) {
      box.innerHTML = `<p>가이드를 불러오지 못했습니다(${esc(String(e.message || e))}). 서버의 <code>intake-web/html/help/</code>에 매뉴얼 파일이 있는지 확인하세요.</p>`;
    }
  });
})();
