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
      attachments: (base.attachments || []).map(a => Object.assign(a, { inline: Boolean(a.inline) && isImage(a) }))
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
      html: d.bodyHtml || (d.html ? new TextDecoder().decode(d.html) : ""),
      attachments: (d.attachments || []).map((a, i) => ({
        name: a.fileName || a.fileNameShort || a.name || (a.innerMsgContent ? "첨부 메일 " + (i + 1) + ".msg" : "첨부 " + (i + 1)),
        size: a.contentLength || 0,
        mime: a.attachMimeTag || "",
        inline: Boolean(a.attachmentHidden || a.pidContentId),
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

  const api = { parseFile, composeSource, checkRequest, submitMail, formatSize, normalizeSubject, splitBody, findQuoteBlocks, quoteMinute, addressOf, formatKst, classify, MAX_BYTES };
  if (typeof window !== "undefined") window.OpsFlowMail = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
