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

  function findQuoteBlocks(text) {
    const lines = text.split("\n");
    const blocks = [];
    for (let i = 0; i < lines.length; i++) {
      if (!QUOTE_FROM.test(lines[i])) continue;
      const win = lines.slice(i, i + 9);
      const di = win.findIndex(l => QUOTE_DATE.test(l));
      const si = win.findIndex(l => QUOTE_SUBJECT.test(l));
      if (di < 0 || si < 0) continue;
      const value = l => l.replace(/^[^:：]*[:：]\s*/, "").trim();
      let start = i;
      if (start > 0 && QUOTE_RULE.test(lines[start - 1])) start -= 1;
      else if (start > 1 && !lines[start - 1].trim() && QUOTE_RULE.test(lines[start - 2])) start -= 2;
      blocks.push({ line: start, from: value(lines[i]), sent: value(win[di]), subject: value(win[si]) });
      i += Math.max(di, si);
    }
    return blocks;
  }

  // 본문을 새로 쓴 부분과 인용된 이전 메일로 나눈다.
  function splitBody(text) {
    const clean = cleanText(decodeEntities(text));
    const blocks = findQuoteBlocks(clean);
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

  // 판별 근거(ML-03 1~2단계의 사전 표시). 기존 이슈와의 대조는 아직 하지 않는다.
  function classify(mail) {
    const reasons = [];
    if (mail.inReplyTo || mail.references.length) reasons.push("회신·전달 헤더(In-Reply-To·References)가 있음");
    if (mail.subjectHadPrefix) reasons.push("제목에 회신·전달 접두어가 있음");
    if (mail.quoteBlocks.length) reasons.push("본문에 이전 메일 인용 " + mail.quoteBlocks.length + "개");
    return { firstMail: reasons.length === 0, reasons };
  }

  function finish(base) {
    const norm = normalizeSubject(base.subject);
    const body = splitBody(base.text || htmlToText(base.html));
    const sent = formatKst(base.date);
    const mail = {
      format: base.format,
      fileName: base.fileName,
      fileSize: base.fileSize,
      subject: String(base.subject || "").trim(),
      subjectNormalized: norm.subject,
      subjectHadPrefix: norm.hadPrefix,
      from: base.from || "",
      to: base.to || [],
      cc: base.cc || [],
      sentAt: sent.text,
      sentDate: sent.iso,
      messageId: base.messageId || "",
      inReplyTo: base.inReplyTo || "",
      references: base.references || [],
      fresh: body.fresh,
      quoted: body.quoted,
      quoteBlocks: body.blocks,
      attachments: base.attachments || []
    };
    mail.kind = classify(mail);
    return mail;
  }

  // ---------- 파일 형식별 읽기 ----------

  async function parseEml(buffer, file) {
    const { PostalMime } = await loadVendor();
    const m = await PostalMime.parse(buffer, { attachmentEncoding: "arraybuffer" });
    return finish({
      format: "eml",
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
        isMessage: a.mimeType === "message/rfc822"
      }))
    });
  }

  async function parseMsg(buffer, file) {
    const { MsgReader } = await loadVendor();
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
      html: d.bodyHtml || (d.html ? new TextDecoder().decode(d.html) : ""),
      attachments: (d.attachments || []).map((a, i) => ({
        name: a.fileName || a.fileNameShort || a.name || (a.innerMsgContent ? "첨부 메일 " + (i + 1) + ".msg" : "첨부 " + (i + 1)),
        size: a.contentLength || 0,
        mime: a.attachMimeTag || "",
        inline: Boolean(a.attachmentHidden || a.pidContentId),
        isMessage: Boolean(a.innerMsgContent)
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
  function composeSource(mail, includeQuoted) {
    const head = [
      "제목: " + mail.subject,
      mail.from && "보낸 사람: " + mail.from,
      mail.to.length && "받는 사람: " + mail.to.join(", "),
      mail.cc.length && "참조: " + mail.cc.join(", "),
      mail.sentAt && "보낸 날짜: " + mail.sentAt + " (KST)"
    ].filter(Boolean).join("\n");
    const body = includeQuoted && mail.quoted ? mail.fresh + "\n\n" + mail.quoted : mail.fresh;
    return head + "\n\n" + (body || "(본문 없음)");
  }

  function formatSize(n) {
    if (!n) return "";
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return Math.round(n / 1024) + " KB";
    return (n / 1024 / 1024).toFixed(1) + " MB";
  }

  const api = { parseFile, composeSource, formatSize, normalizeSubject, splitBody, findQuoteBlocks, formatKst, classify, MAX_BYTES };
  if (typeof window !== "undefined") window.OpsFlowMail = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
