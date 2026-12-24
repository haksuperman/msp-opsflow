// OpsFlow 접수 웹: 메일 파일(.eml, .msg) 분석 (Phase 5C, ML-01)
// 파일은 브라우저 안에서만 읽고 서버로 보내지 않는다. 분석 라이브러리(assets/vendor/mail-parsers.js)는
// 파일을 처음 놓았을 때만 불러온다. 화면 표시는 app.js가 textContent로만 한다.
(() => {
  "use strict";

  const VENDOR_SRC = "assets/vendor/mail-parsers.js";
  const MAX_BYTES = 50 * 1024 * 1024;
  const TZ = "Asia/Seoul";

  let vendorPromise = null;
  function loadVendor() {
    if (window.OpsFlowMailParsers) return Promise.resolve(window.OpsFlowMailParsers);
    if (!vendorPromise) {
      vendorPromise = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = VENDOR_SRC;
        s.async = true;
        s.onload = () => window.OpsFlowMailParsers ? resolve(window.OpsFlowMailParsers) : reject(new Error("vendor"));
        s.onerror = () => { vendorPromise = null; reject(new Error("vendor")); };
        document.head.append(s);
      });
    }
    return vendorPromise;
  }

  // ---------- 순수 함수 (Node에서도 시험 가능) ----------

  // 맨 앞의 회신·전달 접두어를 공백 유무, 반복과 상관없이 뗀다. [테스트] 같은 태그는 남긴다.
  const PREFIX = /^\s*(?:re|fw|fwd|회신|전달|답장|답변)\s*(?:\[\d+\])?\s*[:：]\s*/i;
  function normalizeSubject(subject) {
    let s = String(subject || "").replace(/\s+/g, " ").trim();
    let found = false;
    while (PREFIX.test(s)) { s = s.replace(PREFIX, ""); found = true; }
    return { subject: s.trim(), hadPrefix: found };
  }

  function cleanText(text) {
    return String(text || "")
      .replace(/\r\n?/g, "\n")
      .replace(/[​‌‍﻿]/g, "")
      .replace(/ /g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  // 그룹웨어가 텍스트 파트에 남기는 &lt; &gt; 같은 HTML 엔티티를 되돌린다.
  function decodeEntities(text) {
    return String(text || "")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"")
      .replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
  }

  // 인용된 이전 메일의 머리글 블록. 첫 줄(보낸 사람)과 그 뒤 8줄 안의 날짜·제목 줄로 알아본다.
  const QUOTE_FROM = /^\s*(?:>\s*)?(?:보내는\s*사람|보낸\s*사람|From)\s*[:：]/i;
  const QUOTE_DATE = /^\s*(?:>\s*)?(?:보낸\s*날짜|보낸\s*시간|날짜|Sent|Date)\s*[:：]/i;
  const QUOTE_SUBJECT = /^\s*(?:>\s*)?(?:제목|Subject)\s*[:：]/i;
  const QUOTE_RULE = /^\s*(?:-{2,}\s*(?:Original Message|Forwarded message|원본 메시지|원본 메일|전달된 메시지)\s*-{2,}|_{8,})\s*$/i;

  // 한 줄짜리 인용 머리글(Gmail·Outlook 웹 등): 「2026년 12월 1일 (화) 오후 5:14, 이름 <주소>님이 작성:」,
  // 「On Tue, Dec 1, 2026 at 5:14 PM, Name <addr> wrote:」. 긴 줄은 2~3줄로 접혀 들어오므로 이어 붙여 본다.
  // 이 형식에는 제목이 없어, 지금 메일의 정규화 제목(회신이면 같은 제목)을 대신 쓴다.
  const QUOTE_ATTR_KO = /^\s*(?:>\s*)?(\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일[^\n]*?\d{1,2}:\d{2})\s*,\s*(.+?)\s*님이\s*작성\s*[:：]\s*$/;
  const QUOTE_ATTR_EN = /^\s*(?:>\s*)?On\s+(.+?\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*,?\s+(.+?)\s+wrote\s*:\s*$/i;
  function attributionAt(lines, i) {
    for (let n = 1; n <= 3 && i + n <= lines.length; n++) {
      const joined = lines.slice(i, i + n).map(l => l.trim()).join(" ");
      const m = joined.match(QUOTE_ATTR_KO) || joined.match(QUOTE_ATTR_EN);
      if (m) return { sent: m[1], from: m[2], span: n };
    }
    return null;
  }

  function findQuoteBlocks(text, fallbackSubject) {
    const lines = text.split("\n");
    const blocks = [];
    for (let i = 0; i < lines.length; i++) {
      if (!QUOTE_FROM.test(lines[i])) {
        const at = /\d{1,2}:\d{2}|^\s*(?:>\s*)?On\s/i.test(lines[i]) ? attributionAt(lines, i) : null;
        if (!at) continue;
        blocks.push({
          line: i, from: at.from, sent: at.sent, subject: "",
          sender: addressOf(at.from), sentMinute: quoteMinute(at.sent), subjectNorm: fallbackSubject || ""
        });
        i += at.span - 1;
        continue;
      }
      const win = lines.slice(i, i + 9);
      const di = win.findIndex(l => QUOTE_DATE.test(l));
      const si = win.findIndex(l => QUOTE_SUBJECT.test(l));
      if (di < 0 || si < 0) continue;
      const value = l => l.replace(/^[^:：]*[:：]\s*/, "").trim();
      let start = i;
      if (start > 0 && QUOTE_RULE.test(lines[start - 1])) start -= 1;
      else if (start > 1 && !lines[start - 1].trim() && QUOTE_RULE.test(lines[start - 2])) start -= 2;
      const from = value(lines[i]), sent = value(win[di]), subject = value(win[si]);
      blocks.push({
        line: start, from, sent, subject,
        sender: addressOf(from), sentMinute: quoteMinute(sent), subjectNorm: normalizeSubject(subject).subject
      });
      i += Math.max(di, si);
    }
    return blocks;
  }

  // 인용 머리글의 보낸 시각을 분 단위 ISO(KST)로 바꾼다. 시간대가 적혀 있지 않으면 KST로 본다.
  // 받는 형식: 2026-12-15 23:13:37 (그룹웨어), Tuesday, December 15, 2026 11:15 PM (영문 Outlook),
  // 2026년 12월 15일 화요일 오후 11:15 (한글 Outlook)
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function quoteMinute(text) {
    const s = String(text || "").trim();
    let y, mo, d, h, mi, ap = "", m;
    if ((m = s.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})\.?\s+(?:\([^)]*\)\s*)?(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i))) {
      [, y, mo, d, ap, h, mi] = m; ap = ap || m[7] || "";
    } else if ((m = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\s+(?:at\s+)?(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i))) {
      [, mo, d, y, h, mi, ap] = m; mo = MONTHS[mo.toLowerCase()]; ap = ap || "";
    } else if ((m = s.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i))) {
      [, d, mo, y, h, mi, ap] = m; mo = MONTHS[mo.toLowerCase()]; ap = ap || "";
    } else if ((m = s.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일[^\d]*?(오전|오후)?\s*(\d{1,2}):(\d{2})/))) {
      [, y, mo, d, ap, h, mi] = m; ap = ap || "";
    } else return "";
    h = +h; mi = +mi;
    if (!mo || h > 23 || mi > 59) return "";
    if (/^(오후|pm)$/i.test(ap) && h < 12) h += 12;
    if (/^(오전|am)$/i.test(ap) && h === 12) h = 0;
    const pad = n => String(n).padStart(2, "0");
    return y + "-" + pad(mo) + "-" + pad(d) + "T" + pad(h) + ":" + pad(mi) + ":00+09:00";
  }

  function addressOf(text) {
    const s = String(text || "");
    const m = s.match(/<\s*([^<>\s@]+@[^<>\s]+)\s*>/) || s.match(/([^\s<>"'(),;:]+@[^\s<>"'(),;:]+\.[A-Za-z]{2,})/);
    return m ? m[1].toLowerCase().replace(/^mailto:/, "") : "";
  }

  // 본문을 새로 쓴 부분과 인용된 이전 메일로 나눈다.
  function splitBody(text, fallbackSubject) {
    const clean = cleanText(decodeEntities(text));
    const blocks = findQuoteBlocks(clean, fallbackSubject);
    if (!blocks.length) return { fresh: clean, quoted: "", blocks };
    const lines = clean.split("\n");
    return {
      fresh: lines.slice(0, blocks[0].line).join("\n").trim(),
      quoted: lines.slice(blocks[0].line).join("\n").trim(),
      blocks
    };
  }

  // HTML만 있는 메일: 스크립트를 실행하지 않는 DOMParser로 글자만 꺼낸다.
  function htmlToText(html) {
    if (!html || typeof DOMParser === "undefined") return "";
    const doc = new DOMParser().parseFromString(String(html), "text/html");
    doc.querySelectorAll("script, style, head").forEach(el => el.remove());
    doc.querySelectorAll("br").forEach(el => el.replaceWith("\n"));
    doc.querySelectorAll("p, div, li, tr, h1, h2, h3, h4, h5, h6, blockquote, table").forEach(el => el.append("\n"));
    return doc.body ? doc.body.textContent : "";
  }

  // ---------- 본문 사진의 자리 ----------
  // 사진이 새로 쓴 부분에 있는지, 그 아래 붙은 이전 메일에 있는지 본문 안의 cid 자리로 가린다.
  const cidKey = v => {
    let s = String(v || "").trim().replace(/^<|>$/g, "");
    try { s = decodeURIComponent(s); } catch { /* 그대로 쓴다 */ }
    return s.toLowerCase();
  };
  const IMG = /\uE000([^\uE001]*)\uE001/g;
  const CUT = "\uE002";

  // HTML → 글자. 사진 자리에는 cid 표시를, 메일 프로그램이 남긴 인용 시작 요소 앞에는 CUT을 넣는다.
  function htmlWithImages(html) {
    if (!html || typeof DOMParser === "undefined") return "";
    const doc = new DOMParser().parseFromString(String(html), "text/html");
    if (!doc.body) return "";
    doc.querySelectorAll("script, style, head, title").forEach(el => el.remove());
    // HTML 원본의 줄바꿈은 화면에서 빈칸이다. 그대로 두면 인용 머리글이 줄 중간에서 끊긴다.
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode;
      if (!t.parentElement.closest("pre")) t.data = t.data.replace(/[ \t\r\n]+/g, " ");
    }
    doc.querySelectorAll("img").forEach(el => {
      const src = el.getAttribute("src") || "";
      el.replaceWith(/^cid:/i.test(src) ? "\uE000" + cidKey(src.slice(4)) + "\uE001" : "");
    });
    const cut = doc.querySelector("#appendonsend, #divRplyFwdMsg, .gmail_quote, blockquote[type=cite]");
    if (cut) cut.before("\n" + CUT);
    doc.querySelectorAll("br").forEach(el => el.replaceWith("\n"));
    doc.querySelectorAll("p, div, li, tr, h1, h2, h3, h4, h5, h6, blockquote, table").forEach(el => { el.prepend("\n"); el.append("\n"); });
    return doc.body.textContent;
  }

  // 이전 메일 부분에만 나오는 사진의 cid. 경계를 확실히 찾지 못하면 빈 집합(모두 올린다).
  function quotedImages(html, text, fallbackSubject) {
    const marked = htmlWithImages(html);
    const plain = String(text || "").replace(/\[cid:([^\]\s]+)\]/gi, (m, id) => "\uE000" + cidKey(id) + "\uE001");
    for (const source of [marked, plain]) {
      if (source.search(IMG) < 0) continue;
      const body = splitBody(source.split(CUT).join(""), fallbackSubject);
      let fresh = body.fresh, quoted = body.quoted;
      if (!quoted) {
        const at = source.indexOf(CUT);
        if (at < 0) continue;
        fresh = source.slice(0, at); quoted = source.slice(at);
      }
      const seen = s => [...s.matchAll(IMG)].map(m => m[1]);
      const keep = new Set(seen(fresh));
      return new Set(seen(quoted).filter(id => !keep.has(id)));
    }
    return new Set();
  }

  // Outlook .msg는 HTML 본문을 RTF 안에 감싸 넣을 때가 많다(\fromhtml1). 감싼 HTML만 되돌린다.
  function rtfToHtml(rtf) {
    if (!/\\fromhtml1/.test(rtf.slice(0, 2000))) return "";
    const page = (rtf.match(/\\ansicpg(\d+)/) || [])[1] || "1252";
    const label = { 949: "euc-kr", 932: "shift_jis", 936: "gbk", 950: "big5", 65001: "utf-8" }[page] || "windows-" + page;
    let decoder;
    try { decoder = new TextDecoder(label); } catch { decoder = new TextDecoder("windows-1252"); }
    let out = "", bytes = [], skipChars = 0;
    const flush = () => { if (bytes.length) { out += decoder.decode(new Uint8Array(bytes)); bytes = []; } };
    const put = s => { flush(); out += s; };
    const stack = [];
    // tag: htmltag 그룹 안, off: 화면에 없는 그룹, rtfOnly: \htmlrtf 구간, uc: \u 뒤에 건너뛸 글자 수
    let st = { tag: false, off: false, rtfOnly: false, uc: 1 };
    const shown = () => !st.off && (st.tag || !st.rtfOnly);
    const token = /\\'([0-9a-f]{2})|\\([a-z]+)(-?\d+)? ?|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n])/gi;
    let m, star = false;
    while ((m = token.exec(rtf))) {
      const [, hex, word, num, sym, brace, ch] = m;
      if (brace === "{") { stack.push(st); st = Object.assign({}, st); skipChars = 0; continue; }
      if (brace === "}") { st = stack.pop() || st; skipChars = 0; continue; }
      if (word) {
        const w = word.toLowerCase();
        if (star) { star = false; if (w === "htmltag") { st.tag = true; st.off = false; } else st.off = true; continue; }
        if (w === "htmlrtf") st.rtfOnly = num !== "0";
        else if (/^(fonttbl|colortbl|stylesheet|info|pntext|pict)$/.test(w)) st.off = true;
        else if (w === "uc") st.uc = Number(num || 1);
        else if (w === "u") { if (shown()) put(String.fromCharCode(Number(num) & 0xFFFF)); skipChars = st.uc; }
        else if (shown()) {
          if (w === "par" || w === "line") put("\r\n");
          else if (w === "tab") put("\t");
          else { const q = { lquote: "\u2018", rquote: "\u2019", ldblquote: "\u201C", rdblquote: "\u201D", bullet: "\u2022", endash: "\u2013", emdash: "\u2014" }[w]; if (q) put(q); }
        }
        continue;
      }
      if (sym) {
        if (sym === "*") star = true;
        else if (shown()) { if (/[\\{}]/.test(sym)) put(sym); else if (sym === "~") put("&nbsp;"); else if (sym === "_") put("-"); }
        continue;
      }
      if (hex || ch) {
        if (skipChars > 0) { skipChars--; continue; }
        if (!shown()) continue;
        if (hex) bytes.push(parseInt(hex, 16));
        // 한글 두 바이트 중 뒤 바이트가 일반 글자로 올 수 있어, 앞 바이트가 남아 있으면 이어 붙인다.
        else if (bytes.length && ch.charCodeAt(0) < 256 && openLead(bytes)) bytes.push(ch.charCodeAt(0));
        else put(ch);
      }
    }
    flush();
    return out;

    function openLead(list) {
      if (!/^(euc-kr|shift_jis|gbk|big5)$/.test(label)) return false;
      let i = 0;
      while (i < list.length) i += list[i] > 0x80 && !(label === "shift_jis" && list[i] >= 0xA1 && list[i] <= 0xDF) ? 2 : 1;
      return i > list.length;
    }
  }

  function formatKst(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d)) return { iso: "", text: "" };
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(d).map(p => [p.type, p.value]));
    const day = parts.year + "-" + parts.month + "-" + parts.day;
    return { iso: day, text: day + " " + parts.hour + ":" + parts.minute };
  }

  function nameOnly(text) {
    const s = String(text || "").trim();
    const name = s.replace(/<[^<>]*>/g, "").replace(/["']/g, "").trim();
    return name || s;
  }

  function person(p) {
    if (!p) return "";
    const name = String(p.name || "").trim();
    const addr = String(p.address || p.email || "").trim();
    if (name && addr && name !== addr) return name + " <" + addr + ">";
    return addr || name;
  }

  function headerValue(raw, name) {
    const m = new RegExp("^" + name + ":[ \\t]*((?:.*)(?:\\r?\\n[ \\t].*)*)", "im").exec(String(raw || ""));
    return m ? m[1].replace(/\r?\n[ \t]+/g, " ").trim() : "";
  }

  function ids(value) {
    return (String(value || "").match(/<[^<>\s]+>/g) || []);
  }

  // Message-ID를 꺾쇠를 포함한 한 가지 형태로 맞춘다. 꺾쇠가 없는 서버도 있어 감싸 준다.
  function normalizeId(value) {
    const found = ids(value)[0];
    if (found) return found;
    const s = String(value || "").trim();
    return s && !/[\s<>]/.test(s) ? "<" + s + ">" : "";
  }

  // 판별 근거(ML-03 1~2단계의 사전 표시). 기존 이슈와의 대조는 아직 하지 않는다.
  function classify(mail) {
    const reasons = [];
    if (mail.inReplyTo || mail.references.length) reasons.push("회신 헤더");
    if (mail.subjectHadPrefix) reasons.push("제목의 Re·Fw");
    if (mail.quoteBlocks.length) reasons.push("본문의 이전 메일 인용 " + mail.quoteBlocks.length + "개");
    return { firstMail: reasons.length === 0, reasons };
  }

  function finish(base) {
    const norm = normalizeSubject(base.subject);
    const body = splitBody(base.text || htmlToText(base.html), norm.subject);
    const sent = formatKst(base.date);
    // 화면에 이전 메일 인용이 있다고 나올 때만 가린다. 인용을 넣기로 체크하면 사진도 함께 올린다.
    const old = body.quoted ? quotedImages(base.html, base.text, norm.subject) : new Set();
    const mail = {
      format: base.format,
      fileName: base.fileName,
      fileSize: base.fileSize,
      // 원본 메일 파일. 브라우저에서 읽기만 하고 Jira에는 올리지 않는다(서버에도 저장하지 않음).
      file: base.file || null,
      subject: String(base.subject || "").trim(),
      subjectNormalized: norm.subject,
      subjectHadPrefix: norm.hadPrefix,
      from: base.from || "",
      sender: addressOf(base.from),
      sentIso: base.date && !isNaN(new Date(base.date)) ? new Date(base.date).toISOString() : "",
      to: base.to || [],
      cc: base.cc || [],
      sentAt: sent.text,
      sentDate: sent.iso,
      messageId: normalizeId(base.messageId),
      inReplyTo: base.inReplyTo || "",
      references: base.references || [],
      fresh: body.fresh,
      quoted: body.quoted,
      quoteBlocks: body.blocks,
      // 본문 이미지는 이미지 파일만. Outlook은 일반 첨부에도 본문용 ID를 붙일 때가 있어 엑셀 등이 본문 이미지로 잡히지 않게 한다.
      attachments: (base.attachments || []).map(a => Object.assign(a, {
        inline: Boolean(a.inline) && isImage(a),
        quoted: isImage(a) && Boolean(a.cid) && old.has(cidKey(a.cid))
      }))
    };
    mail.kind = classify(mail);
    // 등록 메일 키(ML-07): Message-ID, 없으면 발신자·보낸 시각(분)·정규화한 제목 조합
    mail.key = mail.messageId ||
      ("nomid:" + mail.sender + "|" + (mail.sentIso ? mail.sentIso.slice(0, 16) : "") + "|" + mail.subjectNormalized);
    return mail;
  }

  function isImage(a) {
    return /^image\//i.test(a.mime || "") || /\.(png|jpe?g|gif|bmp|webp|tiff?|emf|wmf)$/i.test(a.name || "");
  }

  // ---------- 파일 형식별 읽기 ----------

  async function parseEml(buffer, file) {
    const { PostalMime } = await loadVendor();
    const m = await PostalMime.parse(buffer, { attachmentEncoding: "arraybuffer" });
    return finish({
      format: "eml",
      file,
      fileName: file.name,
      fileSize: file.size,
      subject: m.subject,
      from: person(m.from),
      to: (m.to || []).map(person).filter(Boolean),
      cc: (m.cc || []).map(person).filter(Boolean),
      date: m.date,
      messageId: m.messageId || "",
      inReplyTo: m.inReplyTo || "",
      references: ids(m.references),
      text: m.text,
      html: m.html,
      attachments: (m.attachments || []).map((a, i) => ({
        name: a.filename || ("첨부 " + (i + 1)),
        size: a.content ? a.content.byteLength : 0,
        mime: a.mimeType || "",
        inline: a.disposition === "inline" || a.related === true,
        cid: a.contentId || "",
        isMessage: a.mimeType === "message/rfc822",
        blob: a.content ? new Blob([a.content], { type: a.mimeType || "application/octet-stream" }) : null
      }))
    });
  }

  // .msg 첨부의 내용. 메일 안에 넣은 메일(innerMsgContent) 등 꺼내지 못하면 null: 원본 메일 파일에는 들어 있다.
  function msgBlob(reader, a) {
    try {
      const x = reader.getAttachment(a);
      if (!x || !x.content || !x.content.length) return null;
      return new Blob([x.content], { type: a.attachMimeTag || "application/octet-stream" });
    } catch {
      return null;
    }
  }

  // HTML 본문이 적어 둔 문자 집합으로 읽는다. 없으면 UTF-8.
  function decodeHtml(bytes) {
    const head = new TextDecoder("windows-1252").decode(bytes.slice(0, 2048));
    const label = (head.match(/charset\s*=\s*["']?([\w-]+)/i) || [])[1] || "utf-8";
    try { return new TextDecoder(label === "ks_c_5601-1987" ? "euc-kr" : label).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
  }

  function msgRtfHtml(data, decompressRTF) {
    if (!data || !data.length) return "";
    try {
      const raw = decompressRTF(Array.from(data));
      let rtf = "";
      for (let i = 0; i < raw.length; i += 8192) rtf += String.fromCharCode.apply(null, raw.slice(i, i + 8192));
      return rtfToHtml(rtf);
    } catch {
      return "";
    }
  }

  async function parseMsg(buffer, file) {
    const { MsgReader, decompressRTF } = await loadVendor();
    const reader = new MsgReader(buffer);
    const d = reader.getFileData();
    if (!d || d.error) throw new Error("msg");
    const raw = d.headers || "";
    const recip = kind => (d.recipients || [])
      .filter(r => (r.recipType || "to") === kind)
      .map(r => person({ name: r.name, address: r.smtpAddress || r.email }))
      .filter(Boolean);
    const dateText = headerValue(raw, "Date") || d.clientSubmitTime || d.messageDeliveryTime || d.creationTime || "";
    return finish({
      format: "msg",
      file,
      fileName: file.name,
      fileSize: file.size,
      subject: d.subject || headerValue(raw, "Subject"),
      from: person({ name: d.senderName, address: d.senderSmtpAddress || d.senderEmail }),
      to: recip("to"),
      cc: recip("cc"),
      date: dateText ? new Date(dateText) : null,
      messageId: headerValue(raw, "Message-ID") || d.internetMessageId || "",
      inReplyTo: headerValue(raw, "In-Reply-To") || d.inReplyToId || "",
      references: ids(headerValue(raw, "References")),
      text: d.body || "",
      html: d.bodyHtml || (d.html ? decodeHtml(d.html) : "") || msgRtfHtml(d.compressedRtf, decompressRTF),
      attachments: (d.attachments || []).map((a, i) => ({
        name: a.fileName || a.fileNameShort || a.name || (a.innerMsgContent ? "첨부 메일 " + (i + 1) + ".msg" : "첨부 " + (i + 1)),
        size: a.contentLength || 0,
        mime: a.attachMimeTag || "",
        inline: Boolean(a.attachmentHidden || a.pidContentId),
        cid: a.pidContentId || "",
        isMessage: Boolean(a.innerMsgContent),
        blob: msgBlob(reader, a)
      }))
    });
  }

  async function parseFile(file) {
    const name = String(file && file.name || "").toLowerCase();
    const ext = name.endsWith(".eml") ? "eml" : name.endsWith(".msg") ? "msg" : "";
    if (!ext) return { error: "type" };
    if (file.size > MAX_BYTES) return { error: "size" };
    let buffer;
    try { buffer = await file.arrayBuffer(); } catch { return { error: "read" }; }
    try {
      const mail = ext === "eml" ? await parseEml(buffer, file) : await parseMsg(buffer, file);
      return { mail };
    } catch (e) {
      return { error: e && e.message === "vendor" ? "vendor" : "parse" };
    }
  }

  // 「상세 내용」에 넣을 글: 메일 머리글 몇 줄과 새로 쓴 부분. 인용은 includeQuoted일 때만 붙인다.
  // 상세 내용은 Jira 설명에 들어가고 5D AI 브리핑이 GenAI로 보내므로, 메일 주소는 빼고 이름만 적는다.
  function composeSource(mail, includeQuoted) {
    const names = list => list.map(nameOnly).join(", ");
    const head = [
      "제목: " + mail.subject,
      mail.from && "보낸 사람: " + nameOnly(mail.from),
      mail.to.length && "받는 사람: " + names(mail.to),
      mail.cc.length && "참조: " + names(mail.cc),
      mail.sentAt && "보낸 날짜: " + mail.sentAt + " (KST)"
    ].filter(Boolean).join("\n");
    const body = includeQuoted && mail.quoted ? mail.fresh + "\n\n" + mail.quoted : mail.fresh;
    let text = head + "\n\n" + (body || "(본문 없음)");
    if (includeQuoted) text = text.replace(/<\s*[^<>\s@]+@[^<>\s]+\s*>/g, "").replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+\.[A-Za-z]{2,}/g, "<메일 주소>");
    return text;
  }

  // 메일 확인 API(/api/intake/v1/mail-check)와 등록 API의 mail 값
  function checkRequest(mail) {
    return {
      message_key: mail.key,
      references: [...new Set([mail.inReplyTo, ...mail.references]
        .flatMap(v => ids(v).length ? ids(v) : [normalizeId(v)]).filter(Boolean))].slice(0, 50),
      quotes: mail.quoteBlocks.filter(b => b.subjectNorm && b.sentMinute)
        .map(b => ({ sender: b.sender, sent_minute: b.sentMinute, subject_norm: b.subjectNorm })).slice(0, 20)
    };
  }
  function submitMail(mail) {
    return {
      message_key: mail.key,
      sender: mail.sender,
      sent_at: mail.sentIso,
      subject: mail.subject.slice(0, 255),
      subject_norm: mail.subjectNormalized.slice(0, 255),
      // 등록 API가 같은 고객사 기준으로 회신·전달을 다시 판정할 때 쓴다(ML-03).
      references: checkRequest(mail).references,
      quotes: checkRequest(mail).quotes
    };
  }

  function formatSize(n) {
    if (!n) return "";
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return Math.round(n / 1024) + " KB";
    return (n / 1024 / 1024).toFixed(1) + " MB";
  }

  const api = { parseFile, composeSource, checkRequest, submitMail, formatSize, normalizeSubject, splitBody, findQuoteBlocks, quoteMinute, addressOf, formatKst, classify, quotedImages, rtfToHtml, MAX_BYTES };
  if (typeof window !== "undefined") window.OpsFlowMail = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
