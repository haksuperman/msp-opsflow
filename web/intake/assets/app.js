// OpsFlow 고객 요청 접수 웹 (정적 페이지)
// 호출 경로: /api/intake/v1/draft, /api/intake/v1/submit, /api/intake/v1/mail-check (nginx가 n8n Webhook으로 전달)
// 화면에 넣는 값은 모두 textContent로만 표시하고 innerHTML을 쓰지 않는다.
(() => {
  "use strict";

  const API = {
    draft: "/api/intake/v1/draft",
    submit: "/api/intake/v1/submit",
    mailCheck: "/api/intake/v1/mail-check",
    attach: "/api/intake/v1/attach",
    // JSM 요청 불러오기(Phase 4D). 백엔드가 같은 Jira 사이트에서 읽는다.
    jsm: "/api/backend/v1/jsm-request",
    jsmAttach: "/api/backend/v1/jsm-attachment",
    jsmList: "/api/backend/v1/jsm-requests"
  };
  // 첨부 한 개의 최대 크기. nginx(16MB)와 n8n 기본 요청 한도(16MB)보다 조금 작게 둔다.
  const ATTACH_MAX = 15 * 1024 * 1024;
  const LIMITS = { source: 30000, title: 255, bulletsMin: 1, bulletsMax: 4 };
  const TIMEOUT_MS = { draft: 130000, submit: 90000, mailCheck: 20000, attach: 120000 };
  const CHANNEL_LABEL = { email: "메일", messaging: "메신저", phone: "유선", jsm: "OCI-HelpCenter (JSM)" };
  const config = Object.assign({ jiraBrowseBase: "" }, window.OPSFLOW_CONFIG || {});
  const MOCK = new URLSearchParams(location.search).get("mock") === "1";

  const $ = sel => document.querySelector(sel);
  const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // mailSplit: 등록된 메일과 같은 메일이지만 별개의 요청이라고 사람이 확인하고 초안을 만든 경우.
  const state = { input: null, draft: null, submitting: false, locked: false, mail: null, mailCheck: null, mailSplit: false, jsm: null, jsmFiles: [], extraFiles: [] };

  // ---------- 공통 ----------
  const HEADLINES = {
    input: ["요청을 접수하세요", "접수 경로를 고르고 원문을 넣으면, AI 초안을 확인한 뒤 Jira에 등록합니다."],
    review: ["초안을 확인하고 고쳐 주세요", "원문과 비교해 AI 초안을 고치세요. 이 화면의 값 그대로 Jira에 등록됩니다."],
    result: ["등록 결과", ""]
  };
  const CHANNEL_ICON = { email: "#i-mail", messaging: "#i-chat", phone: "#i-phone", jsm: "#i-ticket" };

  function show(view, headline) {
    const [title, lead] = headline || HEADLINES[view];
    $("#page-title").textContent = title;
    $("#page-lead").textContent = lead;
    $("#page-lead").hidden = !lead;
    if (view !== "result") $("#status-chip").hidden = true;
    for (const id of ["input", "review", "result"]) {
      const el = $("#view-" + id);
      const entering = id === view && el.hidden;
      el.hidden = id !== view;
      if (entering) {
        el.classList.remove("is-entering");
        void el.offsetWidth;
        el.classList.add("is-entering");
      }
    }
    const order = ["input", "review", "result"];
    document.querySelectorAll(".steps li").forEach(li => {
      const i = order.indexOf(li.dataset.step);
      const cur = order.indexOf(view);
      li.classList.toggle("is-current", i === cur);
      li.classList.toggle("is-done", i < cur);
    });
    window.scrollTo({ top: 0, behavior: REDUCED_MOTION ? "auto" : "smooth" });
  }

  function setError(scope, name, message) {
    const el = scope.querySelector('[data-error-for="' + name + '"]');
    if (el) el.textContent = message || "";
    const field = el && el.closest(".field");
    if (field) field.classList.toggle("is-invalid", Boolean(message));
  }

  function clearErrors(scope) {
    scope.querySelectorAll("[data-error-for]").forEach(el => { el.textContent = ""; });
    scope.querySelectorAll(".is-invalid").forEach(el => el.classList.remove("is-invalid"));
    scope.querySelectorAll(".bullet .error").forEach(el => { el.textContent = ""; });
  }

  async function getJson(url, timeoutMs) {
    if (MOCK) return mockGet(url);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers: { "Accept": "application/json" }, signal: ctrl.signal, credentials: "same-origin", cache: "no-store" });
      let data = null;
      try { data = await res.json(); } catch { data = null; }
      return { http: res.status, data };
    } catch (err) {
      return { http: 0, data: null, aborted: err && err.name === "AbortError" };
    } finally {
      clearTimeout(timer);
    }
  }

  async function post(url, body, timeoutMs) {
    if (MOCK) return mockPost(url, body);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
        credentials: "same-origin",
        cache: "no-store"
      });
      let data = null;
      try { data = await res.json(); } catch { data = null; }
      return { http: res.status, data };
    } catch (err) {
      return { http: 0, data: null, aborted: err && err.name === "AbortError" };
    } finally {
      clearTimeout(timer);
    }
  }

  // 파일 하나를 multipart로 보낸다(JSON이 아님). Content-Type은 브라우저가 경계값과 함께 정한다.
  async function postForm(url, form, timeoutMs) {
    if (MOCK) return mockPostForm(url, form);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Accept": "application/json" }, body: form,
        signal: ctrl.signal, credentials: "same-origin", cache: "no-store" });
      let data = null;
      try { data = await res.json(); } catch { data = null; }
      return { http: res.status, data };
    } catch (err) {
      return { http: 0, data: null, aborted: err && err.name === "AbortError" };
    } finally {
      clearTimeout(timer);
    }
  }

  // 이슈를 만든 뒤 체크한 파일을 하나씩 올린다. 실패해도 이슈는 그대로이고, 실패한 파일은 Jira에서 직접 첨부하도록 안내한다.
  // 파일마다 상태 딱지(대기 → 올리는 중 → 첨부됨 / 실패, 올리지 못하는 파일은 직접 첨부)를 두고, 제목 줄과 막대로 전체 진행을 보여 준다.
  const ATTACH_STATE = {
    wait: { icon: "", text: "대기" },
    busy: { icon: "", text: "올리는 중" },
    ok:   { icon: "i-check", text: "첨부됨" },
    fail: { icon: "i-alert", text: "실패" },
    skip: { icon: "i-info", text: "직접 첨부 필요" }
  };
  function setAttachState(el, kind, text) {
    const s = ATTACH_STATE[kind];
    el.className = "attach-state " + kind;
    el.replaceChildren();
    if (kind === "busy") { const sp = document.createElement("span"); sp.className = "attach-spin"; sp.setAttribute("aria-hidden", "true"); el.append(sp); }
    if (s.icon) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("class", "ico"); svg.setAttribute("aria-hidden", "true");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use"); use.setAttribute("href", "#" + s.icon);
      svg.append(use); el.append(svg);
    }
    el.append(text || s.text);
  }
  // 접수 경로별로 새 이슈에 올릴 파일: 메일은 메일 안의 파일, JSM은 요청의 첨부(등록 뒤 내려받음), 메신저·유선은 직접 고른 파일.
  function attachList(channel) {
    if (channel === "email") return state.mailFiles || [];
    if (channel === "jsm") return state.jsmFiles || [];
    if (channel === "messaging" || channel === "phone") return state.extraFiles || [];
    return [];
  }
  const canSend = f => f.pick && (f.blob || f.jsmId);
  // JSM 첨부는 등록한 뒤에야 내려받는다(초안만 만들고 그만두면 받지 않게).
  async function jsmBlob(f) {
    if (MOCK) { await new Promise(r => setTimeout(r, 400)); return new Blob(["가상 첨부 " + f.name]); }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS.attach);
    try {
      const res = await fetch(API.jsmAttach + "?key=" + encodeURIComponent(f.jsmKey) + "&id=" + encodeURIComponent(f.jsmId),
        { signal: ctrl.signal, credentials: "same-origin", cache: "no-store" });
      return res.ok ? await res.blob() : null;
    } catch { return null; } finally { clearTimeout(timer); }
  }
  async function uploadAttachments(intakeId, jiraKey, channel) {
    const all = attachList(channel);
    const files = all.filter(canSend);
    const skipped = all.filter(f => !canSend(f));
    if (!files.length && !skipped.length) return;
    const box = $("#result-attach");
    const list = $("#result-attach-list");
    const title = $("#result-attach-title");
    const sub = $("#result-attach-sub");
    const bar = $("#result-attach-bar");
    list.replaceChildren();
    box.hidden = false;
    box.className = "result-attach";
    const row = (f, cls) => {
      const li = document.createElement("li"); if (cls) li.className = cls;
      const g = document.createElement("span"); g.className = "tag"; g.textContent = f.tag || "첨부";
      const n = document.createElement("span"); n.className = "name"; n.textContent = f.name; n.title = f.name;
      const s = document.createElement("span"); s.className = "size";
      const why = cls === "off" ? (/15MB/.test(f.note || "") ? "15MB 초과" : !f.blob && !f.jsmId ? "내용을 꺼내지 못함" : "") : "";
      s.textContent = [f.size != null ? Mail.formatSize(f.size) : "", why].filter(Boolean).join(" · ");
      const st = document.createElement("span");
      li.append(g, n, s, st);
      list.append(li);
      return st;
    };
    const rows = files.map(f => { const st = row(f); setAttachState(st, "wait"); return st; });
    for (const f of skipped) setAttachState(row(f, "off"), "skip");
    const icon = $("#result-attach-icon");
    icon.setAttribute("href", "#i-clip");
    const progress = done => { bar.hidden = !files.length; bar.style.setProperty("--done", files.length ? (done / files.length * 100) + "%" : "0%"); };
    progress(0);
    let ok = 0;
    const fails = [];
    for (let i = 0; i < files.length; i++) {
      title.textContent = "Jira 이슈에 파일을 첨부하고 있습니다";
      sub.textContent = (i + 1) + " / " + files.length + " · 창을 닫지 말고 잠시 기다려 주세요.";
      setAttachState(rows[i], "busy");
      if (!files[i].blob && files[i].jsmId) {
        files[i].blob = await jsmBlob(files[i]);
        if (!files[i].blob) {
          fails.push(files[i].name);
          setAttachState(rows[i], "fail", "실패 · JSM에서 내려받지 못함");
          progress(i + 1);
          continue;
        }
      }
      const form = new FormData();
      form.append("intake_id", intakeId);
      form.append("jira_key", jiraKey);
      form.append("file", files[i].blob, files[i].name);
      const res = await postForm(API.attach, form, TIMEOUT_MS.attach);
      if (res.http === 200 && res.data && res.data.status === "ok") {
        ok += 1; setAttachState(rows[i], "ok");
      } else {
        fails.push(files[i].name);
        setAttachState(rows[i], "fail", "실패" + (res.http ? " · HTTP " + res.http : res.aborted ? " · 시간 초과" : " · 연결 실패"));
      }
      progress(i + 1);
    }
    bar.hidden = true;
    if (!files.length) {
      title.textContent = "Jira에 올릴 파일이 없습니다";
      sub.textContent = "필요한 파일은 Jira 이슈에서 직접 첨부하세요.";
    } else if (!fails.length) {
      box.classList.add("done"); icon.setAttribute("href", "#i-check");
      title.textContent = "파일 " + ok + "개를 Jira 이슈에 첨부했습니다";
      sub.textContent = skipped.length ? "올리지 않은 파일은 필요하면 Jira 이슈에서 직접 첨부하세요." : "";
    } else {
      box.classList.add("partial"); icon.setAttribute("href", "#i-alert");
      title.textContent = "파일 " + files.length + "개 중 " + ok + "개를 첨부했습니다";
      sub.textContent = "실패한 " + fails.length + "개는 Jira 이슈에서 직접 첨부하세요.";
    }
    sub.hidden = !sub.textContent;
  }

  function bindCounter(input, counter, limit) {
    const update = () => {
      counter.textContent = input.value.length.toLocaleString("ko-KR");
      counter.parentElement.classList.toggle("over", input.value.length > limit);
    };
    input.addEventListener("input", update);
    update();
  }

  // ---------- 1. 원문 입력 ----------
  const formInput = $("#form-input");
  const sourceText = $("#source_text");
  bindCounter(sourceText, $("#source_count"), LIMITS.source);
  sourceText.addEventListener("input", () => updateDraftGate());

  // ---------- 1-1. 메일 파일 (.eml, .msg) ----------
  // 파일은 브라우저에서만 읽고, 「상세 내용」에는 메일 머리글과 새로 쓴 본문만 넣는다(ML-01).
  const Mail = window.OpsFlowMail;
  const dropzone = $("#dropzone");
  const mailInput = $("#mail-file");
  const MAIL_ERRORS = {
    type: ".eml이나 .msg 파일만 놓을 수 있습니다.",
    size: "50MB가 넘는 메일 파일은 읽지 않습니다. 첨부를 빼고 다시 저장하세요.",
    read: "파일을 읽지 못했습니다. 다시 저장한 뒤 놓아 주세요.",
    vendor: "메일 분석 기능을 불러오지 못했습니다. 페이지를 새로고침한 뒤 다시 시도하세요.",
    parse: "메일 형식을 알아보지 못했습니다. 원문을 직접 붙여넣어 주세요."
  };

  function addMeta(dl, label, value, cls) {
    if (!value) return;
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    if (cls) dd.className = cls;
    dl.append(dt, dd);
  }

  function renderMailCard(mail) {
    $("#mail-file-name").textContent = mail.fileName;
    const meta = $("#mail-meta");
    meta.replaceChildren();
    addMeta(meta, "제목", mail.subject || "(제목 없음)", "subject");
    addMeta(meta, "보낸 사람", mail.from);
    addMeta(meta, "받는 사람", mail.to.join(", "));
    addMeta(meta, "참조", mail.cc.join(", "));
    addMeta(meta, "보낸 날짜", mail.sentAt ? mail.sentAt + " (KST)" : "확인 안 됨");

    // 첫 메일인지(규칙 판단)는 따로 띄우지 않고, 아래 등록 여부 판정 안내 하나에 합쳐 보여 준다(judgeMail).

    $("#mail-quoted-wrap").hidden = !mail.quoted;
    $("#mail-include-quoted").checked = false;
    renderMailFiles(mail);
    dropzone.hidden = true;
    $("#mail-card").hidden = false;
    $("#mail-verdict").hidden = false;
  }

  // 메일 카드의 파일 목록. 「이전 메일 인용도…」 체크가 바뀌면 다시 그린다.
  function renderMailFiles(mail) {
    // Jira에 올릴 파일: 첨부와 본문 이미지. 하나씩 고르지 않는다. 원본 메일 파일(.eml·.msg)은 올리지 않는다.
    // 아래에 붙은 이전 메일에만 있는 사진은 인용을 넣기로 체크했을 때만 올린다(ML-06).
    const withQuoted = $("#mail-include-quoted").checked;
    const attachments = mail.attachments.filter(a => withQuoted || !a.quoted);
    const left = mail.attachments.length - attachments.length;
    // 내용을 꺼내지 못했거나 너무 크면 올리지 않고, Jira에서 직접 첨부하도록 안내한다.
    state.mailFiles = attachments.map(a => ({ name: a.name, size: a.blob ? a.blob.size : a.size, blob: a.blob,
      tag: a.isMessage ? "첨부 메일" : a.inline ? "본문 이미지" : "첨부" }))
    .map(f => Object.assign(f, {
      note: !f.blob ? "직접 첨부" : f.size > ATTACH_MAX ? "15MB 초과 · 직접 첨부" : "",
      pick: Boolean(f.blob) && f.size <= ATTACH_MAX
    }));
    const list = $("#mail-files");
    list.replaceChildren();
    state.mailFiles.forEach((f, i) => {
      const li = document.createElement("li");
      li.classList.toggle("off", !f.pick);
      // 종류 딱지를 앞에 두어 목록을 위에서 아래로 훑을 때 종류가 한 줄로 맞춰 보이게 한다.
      const g = document.createElement("span"); g.className = "tag"; g.textContent = f.tag;
      const n = document.createElement("span"); n.className = "name"; n.textContent = f.name; n.title = f.name;
      const s = document.createElement("span"); s.className = "size"; s.textContent = Mail.formatSize(f.size);
      li.append(g, n, s);
      if (f.note) { const w = document.createElement("span"); w.className = "state fail"; w.textContent = f.note; li.append(w); }
      list.append(li);
      li.dataset.index = String(i);
    });
    const files = attachments.length;
    const inline = attachments.filter(a => a.inline).length;
    $("#mail-files-title").textContent = files
      ? "Jira에 올릴 파일 " + files + "개 (첨부 " + (files - inline) + " · 본문 이미지 " + inline + ")"
      : left ? "Jira에 올릴 파일 없음" : "첨부 없음";
    list.hidden = !files;
    $("#mail-files-note").hidden = !files;
    $("#mail-files-left").hidden = !left;
    $("#mail-files-left").textContent = left ? "이전 메일에 있던 사진 " + left + "개는 올리지 않습니다. 필요하면 아래 「이전 메일 인용도 AI 초안 분석에 넣기」를 체크하세요." : "";
  }

  // 메일 경로의 원문: 상세 내용 칸 없이 메일 파일에서 만든다(머리글 줄 + 새로 쓴 본문, 인용은 선택 시).
  function mailSource() {
    return state.mail ? Mail.composeSource(state.mail, $("#mail-include-quoted").checked).slice(0, LIMITS.source) : "";
  }

  // 접수 경로에 따라 입력 칸을 나눈다: 메일은 파일만(중복 확인을 위해), 메신저·유선은 직접 입력.
  const NOTES = {
    email: "메일 머리글과 새로 쓴 본문으로 초안을 만들고, 시작일은 메일 보낸 날짜로 채웁니다.",
    messaging: "날짜가 적힌 줄을 남겨 두면 시작일이 자동으로 채워집니다. 비밀번호, 키, 개인정보는 지우고 붙여넣으세요.",
    phone: "통화한 날짜를 적어 두면 시작일이 자동으로 채워집니다. 비밀번호, 키, 개인정보는 적지 마세요.",
    jsm: "불러온 내용은 고쳐도 됩니다. 비밀번호, 키, 개인정보가 있으면 지우고 초안을 만드세요."
  };
  function currentChannel() {
    const c = formInput.querySelector('input[name="source_channel"]:checked');
    return c ? c.value : "";
  }
  function usesMailFile() {
    return currentChannel() === "email";
  }
  function applyChannel() {
    const ch = currentChannel();
    const file = usesMailFile();
    $("#mail-field").hidden = !file;
    $("#jsm-field").hidden = ch !== "jsm";
    $("#extra-field").hidden = ch !== "messaging" && ch !== "phone";
    // JSM은 불러온 뒤에만 상세 내용 칸을 보여 준다(불러온 원문을 고칠 수 있게).
    $("#text-field").hidden = !ch || file || (ch === "jsm" && !state.jsm);
    if (!file && state.mail) clearMail();
    if (ch !== "jsm" && state.jsm) clearJsm(true);
    if (ch === "jsm" && !jsmList.loaded && !jsmList.loading) loadJsmList();
    updateDraftGate();
  }

  // ---------- 1-1b. JSM 요청 번호로 불러오기 (Phase 4D) ----------
  const jsmKeyInput = $("#jsm-key");
  const JSM_ERRORS = {
    bad_key: "요청 번호 형식이 아닙니다. 예: HELP-123",
    not_allowed_project: "OpsFlow에서 불러오도록 정한 JSM 프로젝트가 아닙니다.",
    not_found: "JSM에서 이 요청을 찾지 못했습니다. 번호를 확인하세요. OpsFlow 계정에 그 JSM 프로젝트 보기 권한이 없을 때도 이렇게 보입니다.",
    moved: "요청이 다른 번호로 옮겨졌습니다.",
    jira_denied: "OpsFlow 계정이 이 JSM 요청을 볼 수 없습니다. OpsFlow 담당자에게 알리세요.",
    jsm_off: "JSM 스페이스가 아직 연결되지 않았습니다. OpsFlow 담당자에게 알리세요.",
    no_intake: "이 계정에는 접수 권한이 없습니다."
  };
  // 최근 요청 목록. 고르면 아래 loadJsm()으로 그 요청 하나를 읽어 온다.
  const jsmList = { loaded: false, loading: false, items: [] };
  const LIST_ERRORS = {
    jsm_off: JSM_ERRORS.jsm_off,
    no_intake: JSM_ERRORS.no_intake,
    jira_denied: "OpsFlow 계정이 JSM 요청을 볼 수 없습니다. OpsFlow 담당자에게 알리세요.",
    jira_not_configured: "OpsFlow의 Jira 연결 정보가 없습니다. OpsFlow 담당자에게 알리세요."
  };
  function listMsg(text, isError) {
    const el = $("#jsm-list-msg");
    el.textContent = text || "";
    el.hidden = !text;
    el.classList.toggle("is-error", !!isError);
  }
  function syncJsmList() {
    const cur = state.jsm ? state.jsm.key : "";
    $("#jsm-list").querySelectorAll(".jsm-item").forEach(row => {
      const input = row.querySelector("input");
      input.checked = input.value === cur;
      row.classList.toggle("is-on", input.checked);
    });
  }
  function markJsmDone(key, jiraKey) {
    const it = jsmList.items.find(i => i.key === key);
    if (it) { it.registered = true; it.jira_key = jiraKey || it.jira_key || null; renderJsmList(); }
  }
  function renderJsmList() {
    const box = $("#jsm-list");
    box.textContent = "";
    if (jsmList.items.length) {
      const head = document.createElement("div");
      head.className = "jsm-head";
      head.setAttribute("aria-hidden", "true");
      ["", "요청 번호", "조직", "제목 · 보고자 · 요청일", "상태"].forEach(t => {
        const c = document.createElement("span");
        c.textContent = t;
        head.appendChild(c);
      });
      box.appendChild(head);
    }
    jsmList.items.forEach(it => {
      const row = document.createElement("label");
      row.className = "jsm-item" + (it.registered ? " is-done" : "");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "jsm_pick";
      input.value = it.key;
      input.disabled = !!it.registered;
      const tone = it.registered ? "" : ({ new: " st-new", indeterminate: " st-doing", done: " st-done" }[it.status_category] || "");
      const key = document.createElement("span");
      key.className = "jsm-item-key";
      key.textContent = it.key;
      const org = document.createElement("span");
      org.className = "jsm-item-org" + (it.organization ? "" : " is-none");
      org.textContent = it.organization || "—";
      org.title = it.organization || "조직 없음";
      const main = document.createElement("span");
      main.className = "jsm-item-main";
      const title = document.createElement("span");
      title.className = "jsm-item-title";
      title.textContent = it.summary || "(제목 없음)";
      title.title = it.summary || "";
      const meta = document.createElement("span");
      meta.className = "jsm-item-meta";
      meta.textContent = [it.reporter, it.created].filter(Boolean).join(" · ");
      main.append(title, meta);
      const badge = document.createElement("span");
      badge.className = "jsm-item-badge" + (it.registered ? " done" : tone);
      badge.textContent = it.registered ? (it.jira_key ? "등록됨 " + it.jira_key : "등록 시도됨") : (it.status || "");
      row.append(input, key, org, main, badge);
      input.addEventListener("change", () => { if (input.checked) pickJsm(it.key); });
      box.appendChild(row);
    });
    syncJsmList();
  }
  async function loadJsmList() {
    jsmList.loading = true;
    const btn = $("#btn-jsm-refresh");
    btn.disabled = true;
    $("#jsm-list").setAttribute("aria-busy", "true");
    listMsg("목록을 불러오는 중입니다…");
    const res = await getJson(API.jsmList, 45000);
    jsmList.loading = false;
    btn.disabled = false;
    $("#jsm-list").setAttribute("aria-busy", "false");
    const d = res.data || {};
    if (res.http === 200 && d.status === "ok" && Array.isArray(d.items)) {
      jsmList.loaded = true;
      jsmList.items = d.items;
      renderJsmList();
      const open = d.items.filter(i => !i.registered).length;
      listMsg(d.items.length
        ? (open ? "" : "최근 30일 요청은 모두 등록되어 있습니다.")
        : "최근 30일 동안 들어온 요청이 없습니다. 더 오래된 요청은 아래에서 번호로 불러오세요.");
      return;
    }
    listMsg(LIST_ERRORS[d.reason] || ("목록을 불러오지 못했습니다" + (res.http ? "(HTTP " + res.http + ")" : res.aborted ? "(응답 시간 초과)" : "(연결 실패)") + ". 「목록 새로 고침」을 누르거나 아래에서 번호로 불러오세요."), true);
  }
  async function pickJsm(key) {
    jsmKeyInput.value = key;
    await loadJsm();
    syncJsmList();
  }
  $("#btn-jsm-refresh").addEventListener("click", loadJsmList);

  function clearJsm(keepKey) {
    state.jsm = null;
    renderJsmFiles([]);
    if (!keepKey) jsmKeyInput.value = "";
    $("#jsm-card").hidden = true;
    setError(formInput, "jsm", "");
    syncJsmList();
  }
  function renderJsmCard(j) {
    const link = $("#jsm-card-link");
    link.hidden = !j.url;
    link.textContent = j.url ? j.key : "";
    if (j.url) link.href = j.url; else link.removeAttribute("href");
    $("#jsm-card-plain").textContent = j.url ? "" : j.key;
    $("#jsm-card-title").textContent = j.summary || "(제목 없음)";
    const notes = [];
    if (j.reporter) notes.push("요청자 " + j.reporter);
    if (j.jsm_status) notes.push("JSM 상태 " + j.jsm_status);
    if (j.truncated) notes.push("길어서 뒷부분은 잘림");
    if (Number(j.attachments_later) > 0) notes.push("댓글 등 나중에 올린 첨부 " + Number(j.attachments_later) + "개는 옮기지 않음(JSM에서 확인)");
    $("#jsm-card-note").textContent = notes.join(" · ");
    $("#jsm-card").hidden = false;
  }
  async function loadJsm() {
    const key = jsmKeyInput.value.trim().toUpperCase();
    jsmKeyInput.value = key;
    setError(formInput, "jsm", "");
    if (!/^[A-Z][A-Z0-9_]{0,9}-[1-9][0-9]{0,8}$/.test(key)) { setError(formInput, "jsm", JSM_ERRORS.bad_key); jsmKeyInput.focus(); return; }
    if (state.jsm && state.jsm.key === key) return;
    if (state.jsm && sourceText.value.trim() && !window.confirm("상세 내용을 새 요청의 내용으로 바꿉니다. 계속할까요?")) { jsmKeyInput.value = state.jsm.key; syncJsmList(); return; }
    const btn = $("#btn-jsm-load");
    btn.disabled = true;
    jsmKeyInput.disabled = true;
    const res = await getJson(API.jsm + "?key=" + encodeURIComponent(key), 45000);
    btn.disabled = false;
    jsmKeyInput.disabled = false;
    const d = res.data || {};
    if (res.http === 200 && d.status === "ok" && typeof d.text === "string") {
      state.jsm = { key: d.key, url: d.url || "", summary: d.summary || "" };
      renderJsmFiles((Array.isArray(d.attachments) ? d.attachments : []).map(a => ({
        name: String(a.name || "첨부"), size: Number(a.size) || 0, tag: "JSM 첨부", blob: null, jsmId: String(a.id), jsmKey: d.key,
        pick: (Number(a.size) || 0) <= ATTACH_MAX, note: (Number(a.size) || 0) > ATTACH_MAX ? "15MB 초과 · 직접 첨부" : ""
      })));
      sourceText.value = d.text.slice(0, LIMITS.source);
      sourceText.dispatchEvent(new Event("input"));
      renderJsmCard(d);
      applyChannel();
      return;
    }
    state.jsm = null;
    renderJsmFiles([]);
    $("#jsm-card").hidden = true;
    applyChannel();
    let msg;
    if (res.http === 409 && d.status === "duplicate") {
      markJsmDone(key, d.jira_key);
      msg = d.jira_key
        ? "이미 등록한 요청입니다. 내부 이슈 " + d.jira_key + "에 이어서 기록하세요."
        : "이 요청으로 등록을 시도한 기록이 있지만 결과가 확인되지 않았습니다. Jira에서 요청 번호나 제목으로 먼저 찾아보세요.";
    } else if (d.reason === "moved" && d.moved_to) {
      msg = JSM_ERRORS.moved + " 새 번호 " + d.moved_to + "로 다시 불러오세요.";
    } else {
      msg = JSM_ERRORS[d.reason] || ("JSM 요청을 불러오지 못했습니다" + (res.http ? "(HTTP " + res.http + ")" : res.aborted ? "(응답 시간 초과)" : "(연결 실패)") + ". 잠시 후 다시 누르세요.");
    }
    setError(formInput, "jsm", msg);
  }
  $("#btn-jsm-load").addEventListener("click", loadJsm);

  // 파일 목록 한 줄: 종류 딱지, 이름, 크기, (올리지 못하면) 이유, (직접 고른 파일이면) 빼기 버튼.
  function fileRow(f, onRemove) {
    const li = document.createElement("li");
    li.classList.toggle("off", !f.pick);
    const g = document.createElement("span"); g.className = "tag"; g.textContent = f.tag;
    const n = document.createElement("span"); n.className = "name"; n.textContent = f.name; n.title = f.name;
    const s = document.createElement("span"); s.className = "size"; s.textContent = Mail.formatSize(f.size);
    li.append(g, n, s);
    if (f.note) { const w = document.createElement("span"); w.className = "state fail"; w.textContent = f.note; li.append(w); }
    if (onRemove) {
      const b = document.createElement("button"); b.type = "button"; b.className = "file-remove"; b.textContent = "빼기";
      b.setAttribute("aria-label", f.name + " 빼기"); b.addEventListener("click", onRemove); li.append(b);
    }
    return li;
  }
  function renderJsmFiles(files) {
    state.jsmFiles = files;
    const list = $("#jsm-files");
    list.replaceChildren(...files.map(f => fileRow(f)));
    $("#jsm-files-title").textContent = "Jira에 올릴 파일 " + files.length + "개 (고객이 처음 요청할 때 올린 첨부)";
    $("#jsm-files-wrap").hidden = !files.length;
  }

  // ---------- 1-1c. 메신저·유선의 첨부파일 직접 올리기 ----------
  const EXTRA_MAX_COUNT = 20;
  const extraInput = $("#extra-file");
  function renderExtraFiles() {
    const list = $("#extra-files");
    list.replaceChildren(...state.extraFiles.map((f, i) => fileRow(f, () => {
      state.extraFiles.splice(i, 1);
      setError(formInput, "extra_file", "");
      renderExtraFiles();
    })));
    list.hidden = !state.extraFiles.length;
  }
  function addExtraFiles(fileList) {
    const notes = [];
    for (const file of fileList) {
      if (state.extraFiles.some(f => f.name === file.name && f.size === file.size)) continue;
      if (state.extraFiles.length >= EXTRA_MAX_COUNT) { notes.push("파일은 최대 " + EXTRA_MAX_COUNT + "개까지 고를 수 있습니다. 나머지는 Jira에서 직접 첨부하세요."); break; }
      if (!file.size) { notes.push(file.name + ": 빈 파일이라 뺐습니다."); continue; }
      const big = file.size > ATTACH_MAX;
      state.extraFiles.push({ name: file.name, size: file.size, blob: big ? null : file, tag: "첨부", pick: !big, note: big ? "15MB 초과 · 직접 첨부" : "" });
    }
    setError(formInput, "extra_file", notes.join(" "));
    renderExtraFiles();
  }
  extraInput.addEventListener("change", () => { addExtraFiles([...extraInput.files]); extraInput.value = ""; });
  jsmKeyInput.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); loadJsm(); } });
  jsmKeyInput.addEventListener("input", () => {
    setError(formInput, "jsm", "");
    if (state.jsm && jsmKeyInput.value.trim().toUpperCase() !== state.jsm.key) {
      // 번호를 바꾸면 불러온 내용과 맞지 않으므로 다시 불러오게 한다. 상세 내용은 지우지 않는다.
      state.jsm = null;
      renderJsmFiles([]);
      $("#jsm-card").hidden = true;
      updateDraftGate();
    }
  });
  formInput.querySelectorAll('input[name="source_channel"]').forEach(r => r.addEventListener("change", () => {
    setError(formInput, "source_channel", "");
    setError(formInput, "mail_file", "");
    applyChannel();
  }));

  // ---------- 1-2. 등록된 메일과 대조 (ML-02, ML-07) ----------
  // 서버가 같은 메일(Message-ID)·회신 헤더·본문 인용으로 등록 기록을 찾는다.
  // 막는 경우: 같은 메일이 이미 등록됐거나 결과 미확정이면 항상, 회신·전달이거나
  // 첫 메일이 아닌 신호가 있으면 「새 요청이 맞습니다」를 체크할 때까지.
  const MATCH_LABEL = { reply_header: "회신 헤더", quoted_mail: "본문 인용" };

  function keyText(key) { return key || "(Jira 키 확인 중)"; }

  const OVERRIDE_TEXT = {
    newRequest: "Jira에서 찾아보고 원래 메일의 이슈가 없음을 직접 확인했습니다. 새 Jira 이슈로 등록합니다.",
    // 겹친 기록의 고객사 이름을 넣어, 어느 고객사 건이 아닌지 바로 알 수 있게 한다.
    // 사람이 직접 확인했고, 그래서 새 이슈로 등록한다는 확인. 어느 이슈와 별개인지 키와 고객사를 함께 보여 준다.
    otherCustomer: refs => refs + "와 별개의 건임을 직접 확인했습니다. 중복 등록이 아니므로 새 Jira 이슈로 등록합니다.",
    // 같은 고객사라도 한 메일에 요청이 여러 건이면, 사람이 확인하고 나머지 건을 따로 등록할 수 있다.
    separate: refs => refs + "와 별개의 이슈 등록 건임을 직접 확인했습니다. 새 Jira 이슈로 등록합니다."
  };
  const customerText = list => list.map(c => c || "고객사 기록 없음").join("·");
  // 겹친 등록 기록을 "키(고객사)" 꼴로. 확인란과 하단 안내가 같은 표현을 쓴다.
  function hitRefs() {
    const c = state.mailCheck;
    if (!c || c.failed) return "";
    if (c.verdict === "linked") return c.issues.map(i => keyText(i.jira_key) + "(" + customerText(i.customers || [""]) + ")").join(", ");
    return keyText(c.same_mail && c.same_mail.jira_key) + "(" + customerText(mailHitCustomers()) + ")";
  }

  // 이 메일과 겹치는 등록 기록(같은 메일 또는 회신·전달)의 고객사 목록. 빈 값("")은 고객사 없이 기록된 옛 행.
  function mailHitCustomers() {
    const c = state.mailCheck;
    if (!c || c.failed) return [];
    if (c.verdict === "duplicate" || c.verdict === "pending") return (c.same_mail && c.same_mail.customers) || [""];
    if (c.verdict === "linked") return [...new Set(c.issues.flatMap(i => i.customers || [""]))];
    return [];
  }
  // 검토 화면에서 고른 고객사가 등록 기록과 같은 고객사인지. 옛 행("")은 모든 고객사와 같다고 본다.
  function mailBlocksCustomer(customer) {
    const list = mailHitCustomers();
    return list.includes("") || list.includes(customer);
  }

  function judgeMail() {
    const mail = state.mail;
    const c = state.mailCheck;
    if (!mail) return { block: false, override: false };
    if (!c) return { block: true, override: false, pending: true, message: "등록 여부를 확인하고 있습니다…", cls: "info" };
    if (c.failed) {
      const first = mail.kind.firstMail;
      return {
        block: !first, override: !first, overrideText: OVERRIDE_TEXT.newRequest, cls: "warn",
        message: "등록된 메일인지 확인하지 못했습니다(" + c.failed + "). " +
          (first ? "같은 메일은 Jira 등록 단계에서 다시 확인해 막습니다."
                 : "회신·전달 메일로 보이니 Jira에서 원래 메일의 이슈를 먼저 찾아보세요.\n근거: " + mail.kind.reasons.join(" · "))
      };
    }
    // 같은 메일과 회신·전달은 기본으로 막는다. 등록된 이슈와 별개의 요청(같은 메일에 담긴 다른 요청, 다른 고객사 건)이라고
    // 사람이 확인란을 체크하면 새 이슈로 진행한다. 같은 고객사로 등록하면 그 건은 메일 중복 기록에서 빠진다(mail.split).
    if (c.verdict === "duplicate") {
      return { block: true, override: true, overrideKind: "separate", overrideText: OVERRIDE_TEXT.separate(hitRefs()), cls: "danger", key: c.same_mail.jira_key,
        message: "이미 Jira에 등록된 메일입니다: " + keyText(c.same_mail.jira_key) + " (" + customerText(mailHitCustomers()) + ")\n" +
          "이미 생성된 Jira 이슈에 이어서 기록하세요. 같은 메일에 담긴 다른 요청이면 아래 확인란을 체크하세요." };
    }
    if (c.verdict === "pending") {
      return { block: true, override: false, cls: "danger",
        message: "이 메일로 등록을 시도한 기록이 있지만 결과가 확인되지 않았습니다. Jira에서 메일 제목으로 먼저 검색하고, 없으면 OpsFlow 담당자에게 알리세요." };
    }
    if (c.verdict === "linked") {
      const list = c.issues.map(i => keyText(i.jira_key) + "(" + customerText(i.customers || [""]) + ", " +
        i.matches.map(m => MATCH_LABEL[m] || m).join("·") + ")").join(", ");
      return { block: true, override: true, overrideKind: "separate", overrideText: OVERRIDE_TEXT.separate(hitRefs()), cls: "danger", key: c.issues[0] && c.issues[0].jira_key,
        message: "등록된 이슈의 회신·전달 메일입니다: " + list + "\n이미 생성된 Jira 이슈에 댓글로 이어서 기록하세요. 별개의 요청이면 아래 확인란을 체크하세요." };
    }
    if (!mail.kind.firstMail) {
      return { block: true, override: true, overrideText: OVERRIDE_TEXT.newRequest, cls: "warn",
        message: "회신·전달 메일로 보이지만, 등록된 원래 메일을 찾지 못했습니다.\n" +
          "OpsFlow 밖에서 등록됐을 수 있으니 Jira에서 메일 제목으로 먼저 찾아보세요.\n" +
          "근거: " + mail.kind.reasons.join(" · ") };
    }
    return { block: false, override: false, cls: "ok", message: "첫 메일로 보이고, 등록된 메일과 겹치지 않습니다. 새 이슈로 등록할 수 있습니다." };
  }

  function renderMailCheck() {
    const box = $("#mail-check");
    const wrap = $("#mail-override-wrap");
    if (!state.mail) { box.hidden = true; wrap.hidden = true; return; }
    const j = judgeMail();
    box.className = "alert " + (j.cls === "ok" ? "info" : j.cls);
    fillWithKeyLinks($("#mail-check-text"), j.message);
    box.hidden = false;
    wrap.hidden = !j.override;
    if (j.overrideText && $("#mail-override-text").textContent !== j.overrideText) {
      $("#mail-override-text").textContent = j.overrideText;
      $("#mail-override").checked = false;
    }
    if (!j.override) $("#mail-override").checked = false;
    updateDraftGate();
  }

  // 안내 속 Jira 이슈 키를 Jira 이슈 링크로 바꾼다(주소를 설정했을 때만).
  function fillWithKeyLinks(el, text) {
    el.replaceChildren();
    const base = /^https:\/\//.test(config.jiraBrowseBase) ? config.jiraBrowseBase.replace(/\/?$/, "/") : "";
    if (!base) { el.textContent = text; return; }
    const re = /\b[A-Z][A-Z0-9_]{0,19}-\d{1,9}\b/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      el.append(text.slice(last, m.index));
      const a = document.createElement("a");
      a.href = base + encodeURIComponent(m[0]); a.target = "_blank"; a.rel = "noopener noreferrer";
      a.textContent = m[0]; a.title = "Jira에서 열기";
      el.append(a);
      last = m.index + m[0].length;
    }
    el.append(text.slice(last));
  }

  // 메일이 막힌 동안은 「초안 만들기」를 끄고, 버튼 옆 안내에 이유를 미리 보여 준다.
  function updateDraftGate() {
    const btn = $("#btn-draft");
    const note = $("#compose-note");
    if (!$("#draft-loading").hidden) return;
    // 아직 입력이 없으면(경로 미선택, 메일 파일 없음, 상세 내용 빈칸) 버튼을 막고 무엇을 하면 되는지 알려 준다.
    // 이 안내는 오류가 아니라서 빨간색(blocked)으로 보이지 않는다.
    const ch = currentChannel();
    const empty = !ch ? "접수 경로를 고르면 초안을 만들 수 있습니다."
      : usesMailFile() ? (state.mail ? "" : "메일 파일을 올리면 초안을 만들 수 있습니다.")
      : ch === "jsm" && !state.jsm ? "등록할 JSM 요청을 목록에서 고르면 초안을 만들 수 있습니다."
      : sourceText.value.trim() ? "" : "상세 내용을 입력하면 초안을 만들 수 있습니다. 비밀번호, 키, 개인정보는 지우고 적으세요.";
    const reason = empty || (usesMailFile() && state.mail ? mailBlockReason() : "");
    btn.disabled = Boolean(reason);
    note.classList.toggle("blocked", Boolean(reason) && !empty);
    // 중복 확인란을 체크하고 넘어가면, 초안을 꼭 검토하라는 안내를 남긴다.
    const overridden = !reason && usesMailFile() && state.mail && judgeMail().block && $("#mail-override").checked;
    note.textContent = reason || (overridden ? (judgeMail().overrideKind === "separate" ? "등록된 이슈와 별개의 요청으로 진행합니다. " : "새 요청으로 진행합니다. ") + "만들어진 초안은 반드시 검토한 뒤 등록하세요." : "") ||
      NOTES[currentChannel()] || "비밀번호, 키, 개인정보는 넣지 마세요.";
  }

  // 등록을 막아야 하면 이유를, 아니면 빈 문자열을 돌려준다.
  function mailBlockReason() {
    const j = judgeMail();
    if (!j.block) return "";
    if (j.pending) return "등록 여부 확인이 끝난 뒤 진행하세요.";
    if (j.override && $("#mail-override").checked) return "";
    if (j.override && j.overrideKind === "separate") return "등록된 이슈 " + hitRefs() + "와 별개의 요청이면 위 확인란을 체크하고 진행하세요. 만들어진 초안은 반드시 검토한 뒤 등록하세요.";
    return j.override ? "Jira에 원래 메일의 이슈가 없으면 위 확인란을 체크하고 진행하세요. 만들어진 초안은 반드시 검토한 뒤 등록하세요." : "이미 등록됐거나 확인이 필요한 메일이라 새로 등록하지 않습니다.";
  }

  async function checkMail(mail) {
    state.mailCheck = null;
    renderMailCheck();
    const res = await post(API.mailCheck, Mail.checkRequest(mail), TIMEOUT_MS.mailCheck);
    if (state.mail !== mail) return; // 그사이 파일을 바꿨다
    const d = res.data || {};
    state.mailCheck = res.http === 200 && d.status === "ok" && ["duplicate", "pending", "linked", "unknown"].includes(d.verdict)
      ? { verdict: d.verdict, same_mail: d.same_mail || {}, issues: Array.isArray(d.issues) ? d.issues : [] }
      : { failed: res.http ? "HTTP " + res.http : res.aborted ? "응답 시간 초과" : "연결 실패" };
    renderMailCheck();
  }

  async function readMailFile(file) {
    if (!file || !Mail) return;
    setError(formInput, "mail_file", "");
    $("#draft-alert").hidden = true;
    $("#mail-reading").hidden = false;
    dropzone.hidden = true;
    const r = await Mail.parseFile(file);
    $("#mail-reading").hidden = true;
    if (r.error) {
      dropzone.hidden = !$("#mail-card").hidden;
      setError(formInput, "mail_file", MAIL_ERRORS[r.error] || MAIL_ERRORS.parse);
      return;
    }
    state.mail = r.mail;
    const email = formInput.querySelector('input[name="source_channel"][value="email"]');
    email.checked = true;
    setError(formInput, "source_channel", "");
    applyChannel();
    renderMailCard(r.mail);
    checkMail(r.mail);
  }

  function clearMail() {
    state.mail = null;
    state.mailFiles = [];
    state.mailCheck = null;
    state.mailSplit = false;
    $("#mail-override").checked = false;
    renderMailCheck();
    mailInput.value = "";
    $("#mail-card").hidden = true;
    $("#mail-verdict").hidden = true;
    $("#mail-reading").hidden = true;
    dropzone.hidden = false;
    setError(formInput, "mail_file", "");
    updateDraftGate();
  }

  mailInput.addEventListener("change", () => readMailFile(mailInput.files[0]));
  $("#mail-override").addEventListener("change", () => { setError(formInput, "mail_file", ""); updateDraftGate(); });
  $("#mail-include-quoted").addEventListener("change", () => { if (state.mail) renderMailFiles(state.mail); });
  $("#btn-mail-clear").addEventListener("click", clearMail);

  // 메일 경로를 고른 뒤 「메일 파일」 칸에 놓은 파일만 받는다(소유자 요청, 2026-12-18).
  // 그 밖의 곳에 놓으면 받지 않고, 브라우저가 파일을 열어 화면을 떠나지 않게만 막는다.
  let dragDepth = 0;
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  const extraOn = () => !$("#extra-field").hidden;
  const onInput = () => !$("#view-input").hidden && ((usesMailFile() && !dropzone.hidden) || extraOn()) && !formInput.querySelector("textarea").disabled;
  const inZone = e => Boolean(e.target && e.target.closest && e.target.closest(extraOn() ? "#extra-drop" : "#dropzone"));
  window.addEventListener("dragenter", e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (onInput() && ++dragDepth === 1) document.body.classList.add("is-dragging");
  });
  window.addEventListener("dragleave", e => {
    if (!hasFiles(e)) return;
    if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove("is-dragging"); }
  });
  window.addEventListener("dragover", e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = onInput() && inZone(e) ? "copy" : "none";
  });
  window.addEventListener("drop", e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    document.body.classList.remove("is-dragging");
    if (!onInput() || !inZone(e)) return;
    const files = [...e.dataTransfer.files];
    if (extraOn()) { addExtraFiles(files); return; }
    if (files[0]) readMailFile(files[0]).then(() => {
      if (files.length > 1 && state.mail) setError(formInput, "mail_file", "메일 파일은 한 번에 하나씩 놓아 주세요. 첫 파일만 읽었습니다.");
    });
  });

  formInput.addEventListener("submit", async e => {
    e.preventDefault();
    clearErrors(formInput);
    $("#draft-alert").hidden = true;

    const channel = formInput.querySelector('input[name="source_channel"]:checked');
    const isMail = Boolean(channel) && usesMailFile();
    const text = isMail ? mailSource() : sourceText.value;
    let ok = true;
    if (!channel) { setError(formInput, "source_channel", "접수 경로를 선택하세요."); ok = false; }
    else if (isMail) {
      const mailBlock = state.mail ? mailBlockReason() : "메일 파일을 놓거나 「파일 선택」으로 고르세요.";
      if (mailBlock) { setError(formInput, "mail_file", mailBlock); ok = false; }
      else if (!text.trim()) { setError(formInput, "mail_file", "메일 내용을 읽지 못했습니다. 메일 파일을 다시 저장해 올려 주세요."); ok = false; }
    } else if (channel.value === "jsm" && !state.jsm) { setError(formInput, "jsm", "등록할 JSM 요청을 목록에서 고르세요."); ok = false; }
    else if (!text.trim()) { setError(formInput, "source_text", "상세 내용을 입력하세요."); ok = false; }
    else if (text.length > LIMITS.source) {
      setError(formInput, "source_text", "상세 내용이 30,000자를 넘습니다. 나눠서 접수하세요."); ok = false;
    }
    if (!ok) return;

    state.input = { source_channel: channel.value, source_text: text };
    // 등록된 메일과 겹치는데 확인란을 체크하고 넘어온 경우. 검토 화면에서 같은 고객사를 골라도 막지 않는다.
    state.mailSplit = Boolean(usesMailFile() && state.mail && judgeMail().overrideKind === "separate" && $("#mail-override").checked);
    const btn = $("#btn-draft");
    btn.disabled = true;
    formInput.querySelectorAll("input, textarea").forEach(el => { el.disabled = true; });
    $("#draft-loading").hidden = false;
    const started = Date.now();
    const tick = setInterval(() => {
      $("#draft-elapsed").textContent = String(Math.floor((Date.now() - started) / 1000));
    }, 1000);

    const res = await post(API.draft, state.input, TIMEOUT_MS.draft);

    clearInterval(tick);
    $("#draft-elapsed").textContent = "0";
    $("#draft-loading").hidden = true;
    btn.disabled = false;
    updateDraftGate();
    formInput.querySelectorAll("input, textarea").forEach(el => { el.disabled = false; });

    if (res.http === 200 && res.data && res.data.status === "ok") {
      // 중복 등록 방지용 내부 꼬리표. 초안마다 브라우저가 무작위로 만든다(순번이 아님, 화면에 보이지 않음).
      // 형식은 서버 검증·DB 규칙(opsflow-숫자)에 맞춘다.
      state.draft = Object.assign({}, res.data, { intake_id: newIntakeTag() });
      state.locked = false;
      renderReview(res.data);
      show("review");
      return;
    }
    const alert = $("#draft-alert");
    alert.textContent = res.aborted
      ? "초안 응답이 2분 넘게 오지 않았습니다. 입력한 내용은 그대로 있으니 잠시 후 「초안 만들기」를 다시 누르세요. Jira에는 아무것도 등록되지 않았습니다."
      : "초안을 만들지 못했습니다" + (res.http ? "(HTTP " + res.http + ")" : "(연결 실패)") +
        ". 입력한 내용은 그대로 있으니 다시 시도하세요. 계속 실패하면 OpsFlow 담당자에게 알리세요. Jira에는 아무것도 등록되지 않았습니다.";
    alert.hidden = false;
  });

  // ---------- 2. 검토·수정 ----------
  const formReview = $("#form-review");
  const bulletsEl = $("#bullets");
  const tplBullet = $("#tpl-bullet");
  bindCounter($("#f-title"), $("#title_count"), LIMITS.title);

  // 담당자: Jira 그룹 <JIRA_TEAM_GROUP>의 활성 멤버 목록. 값은 Jira 계정 ID, 「미배정」은 UNASSIGNED.
  const UNASSIGNED = "__unassigned__";
  function fillAssignees(list) {
    const select = $("#f-assignee");
    const hint = $("#assignee-hint");
    select.replaceChildren();
    const add = (value, label) => {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      select.append(opt);
    };
    add("", "담당자 선택");
    add(UNASSIGNED, "미배정 (나중에 배정)");
    const people = Array.isArray(list)
      ? list.filter(u => u && typeof u.account_id === "string" && u.account_id && typeof u.name === "string")
      : null;
    // 참여자(부): 같은 그룹. 선택 사항이라 「없음」이 기본값이다.
    const part = $("#f-participant");
    part.replaceChildren();
    const none = document.createElement("option");
    none.value = "";
    none.textContent = "없음";
    part.append(none);
    if (people && people.length) {
      for (const u of people) {
        add(u.account_id, u.name);
        const opt = document.createElement("option");
        opt.value = u.account_id;
        opt.textContent = u.name;
        part.append(opt);
      }
      hint.className = "hint";
      hint.textContent = "팀 담당자 그룹에 있는 사람만 보입니다. 아직 정하지 않았으면 「미배정」을 고르세요.";
    } else {
      hint.className = "hint warn";
      hint.textContent = "Jira 담당자 목록을 불러오지 못했습니다. 「미배정」으로 등록하고 Jira에서 배정하세요.";
    }
  }
  function assigneeName(value) {
    const opt = [...$("#f-assignee").options].find(o => o.value === value);
    return value === UNASSIGNED ? "미배정" : opt ? opt.textContent : "";
  }

  function fillSelect(select, values, selected, placeholder) {
    select.replaceChildren();
    const first = document.createElement("option");
    first.value = "";
    first.textContent = placeholder;
    select.append(first);
    for (const v of values || []) {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      if (v === selected) opt.selected = true;
      select.append(opt);
    }
  }

  function renderReview(d) {
    clearErrors(formReview);
    $("#review-alert").hidden = true;
    const SOURCE_KIND = { email: "메일 본문", messaging: "메신저 대화", phone: "유선 통화 메모", jsm: "OCI-HelpCenter (JSM) 요청" };
    $("#review-channel").textContent = SOURCE_KIND[state.input.source_channel] || "원문";
    $("#review-channel-icon").firstElementChild.setAttribute("href", CHANNEL_ICON[state.input.source_channel] || "#i-mail");
    $("#review-source").textContent = state.input.source_text;
    const reviewMail = $("#review-mail");
    reviewMail.replaceChildren();
    reviewMail.hidden = !state.mail;
    if (state.mail) {
      addMeta(reviewMail, "메일 제목", state.mail.subject || "(제목 없음)", "subject");
      addMeta(reviewMail, "메일 파일", state.mail.fileName);
      addMeta(reviewMail, "첨부", state.mailFiles.length ? state.mailFiles.map(f => f.name).join(", ") : "없음");
    }

    const draft = d.draft || {};
    const title = $("#f-title");
    title.value = draft.title || "";
    title.dispatchEvent(new Event("input"));
    $("#f-contact").value = draft.contact || "";
    const mailDate = state.mail && state.mail.sentDate && state.mail.sentDate <= todayKst() ? state.mail.sentDate : "";
    const startDate = mailDate || (/^\d{4}-\d{2}-\d{2}$/.test(draft.start_date || "") ? draft.start_date : "");
    setStartDate(startDate, false);
    const startHint = $("#start-date-hint");
    if (mailDate) {
      startHint.className = "hint";
      startHint.textContent = "메일을 보낸 날짜입니다. 고객이 연락했거나 우리가 먼저 연락한 날이 맞는지 확인하세요.";
    } else if (startDate) {
      startHint.className = "hint";
      startHint.textContent = "원문에서 찾은 날짜입니다. 고객이 연락했거나 우리가 먼저 연락한 날이 맞는지 확인하세요.";
    } else {
      startHint.className = "hint warn";
      startHint.textContent = "원문에서 날짜를 찾지 못했습니다. 고객이 연락했거나 우리가 먼저 연락한 날을 입력하세요.";
    }

    const options = d.options || {};
    fillSelect($("#f-customer"), options.customers, draft.customer, "고객사 선택");
    updateTitlePreview();
    const hint = $("#customer-hint");
    if (!draft.customer && draft.customer_suggested) {
      hint.textContent = "원문의 ‘" + draft.customer_suggested + "’" + josa(draft.customer_suggested, "과", "와") + " 정확히 일치하는 고객사가 목록에 없습니다. 목록에서 고르세요.";
      hint.className = "hint warn";
      hint.hidden = false;
    } else if (!draft.customer) {
      hint.textContent = "원문에서 고객사를 찾지 못했습니다. 목록에서 고르세요.";
      hint.className = "hint warn";
      hint.hidden = false;
    } else {
      hint.hidden = true;
    }
    fillSelect($("#f-origin"), options.origins, "", "발생 경로 선택");
    fillAssignees(options.assignees);
    updateOriginHint();

    bulletsEl.replaceChildren();
    const items = Array.isArray(draft.bullets) && draft.bullets.length ? draft.bullets : [{ label: "", text: "" }];
    items.slice(0, LIMITS.bulletsMax).forEach(b => addBullet(b.label, b.text));
    syncBulletTools();
    setSubmitEnabled(true);
    updateSubmitStatus();
  }

  // 필수값이 몇 개 남았는지 등록 버튼 옆에 보여 준다.
  function updateSubmitStatus() {
    if (!state.draft) return;
    const p = collectReview();
    let missing = 0;
    if (!p.title) missing++;
    if (!p.customer) missing++;
    if (!p.contact) missing++;
    if (!p.origin) missing++;
    if (!$("#f-assignee").value) missing++;
    if (!p.start_date) missing++;
    missing += p.bullets.filter(b => !b.label || !b.text).length;
    const el = $("#submit-status");
    el.textContent = missing ? "입력할 항목 " + missing + "개 남음" : "등록할 준비가 됐습니다";
    el.classList.toggle("ready", !missing);
  }
  // 값을 고치면 그 칸의 오류 안내를 바로 지웁니다.
  function clearFieldError(e) {
    const name = e.target && e.target.name;
    if (name && e.target.value) setError(formReview, name, "");
    // 참여자 오류(담당자와 같음)는 참여자를 「없음」으로 돌리거나 담당자를 바꿔도 풀린다.
    if (name === "participant" || name === "assignee") setError(formReview, "participant", "");
  }
  formReview.addEventListener("input", clearFieldError);
  formReview.addEventListener("change", clearFieldError);
  formReview.addEventListener("input", updateSubmitStatus);
  formReview.addEventListener("change", updateSubmitStatus);

  // ---------- 시작일 날짜 선택 ----------
  // 값은 숨은 입력(#f-start-date)에 YYYY-MM-DD로 두고, 화면에는 「2026년 12월 11일 (목)」으로 보여 줍니다.
  const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
  const dp = {
    input: $("#f-start-date"),
    btn: $("#start-date-btn"),
    entry: $("#start-date-entry"),
    panel: $("#start-date-picker"),
    title: $("#dp-title"),
    days: $("#dp-days"),
    view: null,   // 보고 있는 달의 1일 (UTC Date)
    focus: null   // 키보드 초점 날짜 (YYYY-MM-DD)
  };
  const isoToDate = iso => new Date(iso + "T00:00:00Z");
  const dateToIso = d => d.toISOString().slice(0, 10);
  const addDays = (iso, n) => { const d = isoToDate(iso); d.setUTCDate(d.getUTCDate() + n); return dateToIso(d); };
  const addMonths = (iso, n) => {
    const d = isoToDate(iso), day = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
    return dateToIso(d);
  };
  const todayKst = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  function formatDateKo(iso) {
    const d = isoToDate(iso);
    return d.getUTCFullYear() + "년 " + (d.getUTCMonth() + 1) + "월 " + d.getUTCDate() + "일 (" + WEEKDAYS[d.getUTCDay()] + ")";
  }
  // 입력칸 표시: 2026-12-11 (목)
  function formatEntry(iso) {
    const d = isoToDate(iso);
    return iso + " (" + WEEKDAYS[d.getUTCDay()] + ")";
  }

  // 키보드 입력을 날짜로 바꿉니다. 받는 형식: 20261211, 2026.12.11, 2026-12-11, 2026/12/11,
  // 2026년 12월 11일, 12.11, 12/11, 1211, 12월 11일, 오늘, 어제. 연도가 없으면 오늘보다 늦지 않은 가장 가까운 해로 봅니다.
  function parseEntry(text) {
    const t = String(text || "").replace(/\([^)]*\)/g, "").replace(/\s+/g, "").trim();
    if (!t) return { iso: "" };
    const today = todayKst();
    if (t === "오늘") return { iso: today };
    if (t === "어제") return { iso: addDays(today, -1) };
    let y, m, d, m2;
    if ((m2 = t.match(/^(\d{4})(\d{2})(\d{2})$/))) [, y, m, d] = m2;
    else if ((m2 = t.match(/^(\d{4})[.\-\/년](\d{1,2})[.\-\/월](\d{1,2})[.일]?$/))) [, y, m, d] = m2;
    else if ((m2 = t.match(/^(\d{2})(\d{2})$/))) [, m, d] = m2;
    else if ((m2 = t.match(/^(\d{1,2})[.\-\/월](\d{1,2})[.일]?$/))) [, m, d] = m2;
    else return { error: "날짜를 알아볼 수 없습니다. 2026-12-11처럼 입력하세요." };
    m = +m; d = +d;
    if (!y) {
      y = +today.slice(0, 4);
      const pad = n => String(n).padStart(2, "0");
      if (y + "-" + pad(m) + "-" + pad(d) > today) y -= 1;
    }
    const date = new Date(Date.UTC(+y, m - 1, d));
    if (date.getUTCFullYear() !== +y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
      return { error: "없는 날짜입니다. 월과 일을 확인하세요." };
    }
    const iso = dateToIso(date);
    if (iso > today) return { error: "시작일은 오늘보다 늦을 수 없습니다." };
    return { iso };
  }

  function commitEntry() {
    const r = parseEntry(dp.entry.value);
    if (r.error) {
      dp.input.value = "";
      setError(formReview, "start_date", r.error);
      updateSubmitStatus();
      return false;
    }
    if (r.iso !== dp.input.value || dp.entry.value !== (r.iso ? formatEntry(r.iso) : "")) setStartDate(r.iso, true);
    return true;
  }

  function setStartDate(iso, notify) {
    dp.input.value = iso || "";
    dp.entry.value = iso ? formatEntry(iso) : "";
    if (notify) {
      // 사람이 고른 날짜이므로 「원문에서 찾은 날짜」 안내를 기본 안내로 돌립니다.
      const hint = $("#start-date-hint");
      hint.className = "hint";
      hint.textContent = "고객이 연락했거나 우리가 먼저 연락한 날입니다.";
      dp.input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function renderPicker() {
    const today = todayKst();
    const y = dp.view.getUTCFullYear(), m = dp.view.getUTCMonth();
    dp.title.textContent = y + "년 " + (m + 1) + "월";
    dp.panel.querySelector('[data-dp="next"]').disabled = dateToIso(new Date(Date.UTC(y, m + 1, 1))) > today;
    const start = new Date(Date.UTC(y, m, 1 - new Date(Date.UTC(y, m, 1)).getUTCDay()));
    dp.days.textContent = "";
    for (let w = 0; w < 6; w++) {
      const row = document.createElement("div");
      row.className = "dp-row";
      row.setAttribute("role", "row");
      for (let i = 0; i < 7; i++) {
        const d = new Date(start); d.setUTCDate(start.getUTCDate() + w * 7 + i);
        const iso = dateToIso(d);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "dp-day";
        b.setAttribute("role", "gridcell");
        b.dataset.date = iso;
        b.textContent = d.getUTCDate();
        b.setAttribute("aria-label", formatDateKo(iso) + (iso === today ? ", 오늘" : ""));
        if (d.getUTCMonth() !== m) b.classList.add("is-outside");
        if (iso === today) b.classList.add("is-today");
        if (iso === dp.input.value) b.setAttribute("aria-selected", "true");
        if (iso > today) b.disabled = true;
        b.tabIndex = iso === dp.focus ? 0 : -1;
        row.appendChild(b);
      }
      dp.days.appendChild(row);
    }
  }

  function moveFocus(iso) {
    const today = todayKst();
    if (iso > today) iso = today;
    dp.focus = iso;
    const d = isoToDate(iso);
    if (d.getUTCFullYear() !== dp.view.getUTCFullYear() || d.getUTCMonth() !== dp.view.getUTCMonth()) {
      dp.view = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    }
    renderPicker();
    const cell = dp.days.querySelector('[data-date="' + iso + '"]');
    if (cell) cell.focus();
  }

  function openPicker() {
    const base = dp.input.value || todayKst();
    const d = isoToDate(base);
    dp.view = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    dp.focus = base;
    dp.panel.hidden = false;
    dp.btn.setAttribute("aria-expanded", "true");
    renderPicker();
    const cell = dp.days.querySelector('[data-date="' + base + '"]');
    if (cell) cell.focus();
    document.addEventListener("pointerdown", onOutside, true);
  }

  function closePicker(returnFocus) {
    if (dp.panel.hidden) return;
    dp.panel.hidden = true;
    dp.btn.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", onOutside, true);
    if (returnFocus) dp.entry.focus();
  }

  function onOutside(e) {
    if (!dp.panel.contains(e.target) && !dp.btn.contains(e.target)) closePicker(false);
  }

  function pick(iso) {
    setStartDate(iso, true);
    closePicker(true);
  }

  dp.btn.addEventListener("click", () => {
    if (!dp.panel.hidden) return closePicker(true);
    commitEntry();
    openPicker();
  });
  dp.entry.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); commitEntry(); }
    else if (e.altKey && e.key === "ArrowDown") { e.preventDefault(); commitEntry(); openPicker(); }
  });
  dp.entry.addEventListener("blur", () => { if (dp.panel.hidden) commitEntry(); });
  dp.entry.addEventListener("focus", () => dp.entry.select());
  dp.panel.addEventListener("click", e => {
    const day = e.target.closest(".dp-day");
    if (day && !day.disabled) return pick(day.dataset.date);
    const act = e.target.closest("[data-dp]");
    if (!act) return;
    const kind = act.dataset.dp;
    if (kind === "today") return pick(todayKst());
    if (kind === "yesterday") return pick(addDays(todayKst(), -1));
    const step = kind === "prev" ? -1 : 1;
    dp.view = new Date(Date.UTC(dp.view.getUTCFullYear(), dp.view.getUTCMonth() + step, 1));
    dp.focus = dateToIso(dp.view);
    renderPicker();
  });
  dp.panel.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); return closePicker(true); }
    const day = e.target.closest(".dp-day");
    if (!day) return;
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in moves) { e.preventDefault(); return moveFocus(addDays(day.dataset.date, moves[e.key])); }
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      return moveFocus(addMonths(day.dataset.date, e.key === "PageUp" ? -1 : 1));
    }
    if (e.key === "Home") { e.preventDefault(); return moveFocus(addDays(day.dataset.date, -isoToDate(day.dataset.date).getUTCDay())); }
    if (e.key === "End") { e.preventDefault(); return moveFocus(addDays(day.dataset.date, 6 - isoToDate(day.dataset.date).getUTCDay())); }
  });

  function updateOriginHint() {
    const hint = $("#origin-hint");
    const origin = $("#f-origin").value;
    const label = CHANNEL_LABEL[state.input ? state.input.source_channel : ""] || "";
    if (origin && label) {
      hint.textContent = "소통 채널은 접수 경로와 같은 ‘" + label + "’" + withRo(label) + " 함께 등록됩니다.";
      hint.hidden = false;
    } else {
      hint.hidden = true;
    }
  }
  $("#f-origin").addEventListener("change", updateOriginHint);
  $("#f-customer").addEventListener("change", e => {
    if (e.target.value) $("#customer-hint").hidden = true;
    updateTitlePreview();
  });
  $("#f-title").addEventListener("input", updateTitlePreview);

  // Jira 제목 앞에는 등록 API가 [고객사]를 붙인다(이미 붙어 있으면 그대로). 등록될 제목을 미리 보여 준다.
  function jiraSummary(title, customer) {
    const t = title.trim();
    if (!customer || !t) return t;
    const tag = "[" + customer + "]";
    return t.startsWith(tag) ? t.slice(0, 255) : (tag + " " + t).slice(0, 255);
  }
  // 고객사를 고르기 전에도 안내를 보여 준다. 제목 칸에는 고객사 머리말 없이 제목만 적게 한다.
  function updateTitlePreview() {
    const el = $("#title-preview");
    const customer = $("#f-customer").value;
    const title = $("#f-title").value.trim();
    el.textContent = customer && title
      ? "Jira 제목: " + jiraSummary(title, customer) + " (고객사 머리말은 등록할 때 붙습니다. 제목 칸에는 머리말 없이 적으세요.)"
      : "Jira에 등록할 때 제목 앞에 [고객사] 머리말이 붙습니다. 제목 칸에는 머리말 없이 제목만 검토하세요.";
  }

  function addBullet(label = "", text = "") {
    const node = tplBullet.content.firstElementChild.cloneNode(true);
    node.querySelector("input").value = label;
    node.querySelector("textarea").value = text;
    bulletsEl.append(node);
    return node;
  }

  const liveBullets = () => [...bulletsEl.children].filter(li => !li.classList.contains("is-removing"));

  function syncBulletTools() {
    const items = liveBullets();
    items.forEach((li, i) => {
      li.querySelector('[data-act="up"]').disabled = i === 0;
      li.querySelector('[data-act="down"]').disabled = i === items.length - 1;
      li.querySelector('[data-act="remove"]').disabled = items.length <= LIMITS.bulletsMin;
    });
    $("#btn-add-bullet").disabled = items.length >= LIMITS.bulletsMax;
    $("#bullet-count").textContent = items.length + " / " + LIMITS.bulletsMax;
    updateSubmitStatus();
  }

  $("#btn-add-bullet").addEventListener("click", () => {
    if (liveBullets().length >= LIMITS.bulletsMax) return;
    const li = addBullet();
    li.classList.add("is-adding");
    li.addEventListener("animationend", () => li.classList.remove("is-adding"), { once: true });
    li.querySelector("input").focus();
    syncBulletTools();
  });

  bulletsEl.addEventListener("click", e => {
    const btn = e.target.closest("button[data-act]");
    if (!btn || btn.disabled) return;
    const li = btn.closest(".bullet");
    if (btn.dataset.act === "remove") {
      if (bulletsEl.querySelectorAll(".bullet:not(.is-removing)").length <= LIMITS.bulletsMin) return;
      if (REDUCED_MOTION) { li.remove(); syncBulletTools(); return; }
      li.classList.add("is-removing");
      syncBulletTools();
      li.addEventListener("animationend", () => {
        const others = [...bulletsEl.children].filter(x => x !== li);
        flip(others, () => li.remove());
        syncBulletTools();
      }, { once: true });
      return;
    }
    const items = [...bulletsEl.children];
    flip(items, () => {
      if (btn.dataset.act === "up" && li.previousElementSibling) li.previousElementSibling.before(li);
      if (btn.dataset.act === "down" && li.nextElementSibling) li.nextElementSibling.after(li);
    });
    btn.focus();
    syncBulletTools();
  });

  // 순서가 바뀌거나 항목이 빠질 때 다른 항목이 제자리로 부드럽게 이동하게 한다(FLIP).
  function flip(items, change) {
    const before = new Map(items.map(el => [el, el.getBoundingClientRect().top]));
    change();
    if (REDUCED_MOTION) return;
    for (const el of items) {
      if (!el.isConnected) continue;
      const dy = before.get(el) - el.getBoundingClientRect().top;
      if (!dy) continue;
      el.animate([{ transform: "translateY(" + dy + "px)" }, { transform: "none" }],
        { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }

  function collectReview() {
    return {
      intake_id: state.draft.intake_id,
      source_channel: state.input.source_channel,
      source_text: state.input.source_text,
      title: $("#f-title").value.trim(),
      customer: $("#f-customer").value,
      contact: $("#f-contact").value.trim(),
      origin: $("#f-origin").value,
      assignee_account_id: $("#f-assignee").value === UNASSIGNED ? "" : $("#f-assignee").value,
      assignee_name: assigneeName($("#f-assignee").value),
      participant_account_id: $("#f-participant").value,
      participant_name: $("#f-participant").value ? $("#f-participant").selectedOptions[0].textContent : "",
      start_date: $("#f-start-date").value,
      ...(state.mail && state.input.source_channel === "email" ? { mail: submitMailFor($("#f-customer").value) } : {}),
      ...(state.jsm && state.input.source_channel === "jsm" ? { jsm: { key: state.jsm.key, url: state.jsm.url } } : {}),
      bullets: liveBullets().map(li => ({
        label: li.querySelector("input").value.trim(),
        text: li.querySelector("textarea").value.trim()
      }))
    };
  }

  // 별개의 요청으로 확인했고 고른 고객사가 등록 기록과 같으면 split을 붙인다. 등록 API는 이 건을 메일 중복 기록에 남기지 않는다.
  // 다른 고객사를 고르면 split 없이 보내, 그 고객사 기준의 메일 기록은 그대로 남긴다.
  function submitMailFor(customer) {
    const m = Mail.submitMail(state.mail);
    return state.mailSplit && customer && mailBlocksCustomer(customer) ? { ...m, split: true } : m;
  }

  // 서버(n8n)도 같은 규칙으로 다시 검증한다. 여기서는 빠른 안내만 한다.
  function validateReview(p) {
    const errors = {};
    if (!p.title) errors.title = "제목을 입력하세요.";
    else if (p.title.length > LIMITS.title) errors.title = "제목은 255자 이하로 입력하세요.";
    if (!p.customer) errors.customer = "고객사를 선택하세요.";
    else if (p.mail && !p.mail.split && mailBlocksCustomer(p.customer)) {
      errors.customer = "이 메일(또는 원래 메일)은 이미 " + (p.customer) + josa(p.customer, "으로", "로") +
        " 등록됐습니다. 기존 이슈에 이어서 기록하세요. 다른 고객사에서 진행한 메일이면 그 고객사를 고르세요.";
    }
    if (!p.contact) errors.contact = "고객담당자를 입력하세요.";
    if (!p.origin) errors.origin = "발생 경로를 선택하세요.";
    if (!$("#f-assignee").value) errors.assignee = "담당자를 고르세요. 아직 정하지 않았으면 「미배정」을 고르세요.";
    if (p.participant_account_id && p.participant_account_id === p.assignee_account_id) {
      errors.participant = "참여자는 담당자와 다른 사람을 고르세요.";
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.start_date)) errors.start_date = "시작일을 입력하세요.";
    if (p.bullets.length < LIMITS.bulletsMin || p.bullets.length > LIMITS.bulletsMax) {
      errors.bullets = MSG.bullets;
    }
    const seen = new Set();
    p.bullets.forEach((b, i) => {
      const key = b.label.replace(/\s+/g, "").toLowerCase();
      if (!b.label) errors["bullets." + i + ".label"] = "항목 이름을 입력하세요.";
      else if (seen.has(key)) errors["bullets." + i + ".label"] = "같은 이름의 항목이 있습니다.";
      else if (!b.text) errors["bullets." + i + ".text"] = "항목 내용을 입력하세요.";
      seen.add(key);
    });
    return errors;
  }

  // 서버(n8n) 검증 오류는 화면 용어에 맞춘 문구로 보여 준다. 모르는 키는 서버 문구를 그대로 쓴다.
  const MSG = {
    intake_id: "요청 정보가 올바르지 않습니다. 「이전」을 눌러 초안을 다시 만드세요.",
    source_channel: "접수 경로가 없습니다. 「이전」을 눌러 초안을 다시 만드세요.",
    source_text: "상세 내용이 비었거나 30,000자를 넘습니다. 「이전」을 눌러 초안을 다시 만드세요.",
    title: "제목을 입력하세요. 255자까지 쓸 수 있습니다.",
    customer: "고객사를 선택하세요.",
    contact: "고객담당자를 입력하세요.",
    origin: "발생 경로를 선택하세요.",
    assignee_account_id: "고른 담당자를 Jira에서 배정할 수 없습니다. 담당자를 다시 고르세요.",
    participant_account_id: "고른 참여자를 Jira에 넣을 수 없습니다. 참여자를 다시 고르세요.",
    start_date: "시작일을 입력하세요. 고객이 연락했거나 우리가 먼저 연락한 날입니다.",
    bullets: "요약 항목은 1~4개여야 합니다.",
    bulletLabel: "항목 이름이 비었거나, 다른 항목과 같거나, 쓸 수 없는 이름(제목·고객사 등)입니다.",
    bulletText: "항목 내용을 입력하세요."
  };

  function serverMessage(key, fallback) {
    const m = /^bullets\.\d+\.(label|text)$/.exec(key);
    if (m) return m[1] === "label" ? MSG.bulletLabel : MSG.bulletText;
    return MSG[key] || fallback;
  }

  // 받침에 따라 조사를 고른다. 한글이 아니면 두 형태를 함께 쓴다.
  function josa(word, withFinal, withoutFinal) {
    const code = String(word).charCodeAt(String(word).length - 1) - 0xac00;
    if (Number.isNaN(code) || code < 0 || code > 11171) return withFinal + "/" + withoutFinal;
    return code % 28 === 0 ? withoutFinal : withFinal;
  }

  function withRo(word) {
    const code = word.charCodeAt(word.length - 1) - 0xac00;
    if (code < 0 || code > 11171) return "(으)로";
    const jong = code % 28;
    return jong === 0 || jong === 8 ? "로" : "으로";
  }

  function showErrors(errors) {
    const items = liveBullets();
    for (const [key, msg] of Object.entries(errors)) {
      const m = /^bullets\.(\d+)\.(label|text)$/.exec(key);
      if (m && items[+m[1]]) {
        items[+m[1]].querySelector(".error").textContent = msg;
        items[+m[1]].querySelector(m[2] === "label" ? "input" : "textarea").classList.add("is-invalid");
      } else if (formReview.querySelector('[data-error-for="' + key + '"]')) {
        setError(formReview, key, msg);
      } else {
        const alert = $("#review-alert");
        alert.textContent = (alert.hidden ? "" : alert.textContent + "\n") + msg;
        alert.hidden = false;
      }
    }
    const first = formReview.querySelector('.is-invalid input:not([type="hidden"]), .is-invalid select, .is-invalid textarea, input.is-invalid, textarea.is-invalid');
    if (first) first.focus();
  }

  function newIntakeTag() {
    const buf = new Uint32Array(2);
    crypto.getRandomValues(buf);
    // 15자리 무작위 숫자. 앞자리 0도 그대로 둔다.
    const digits = (String(buf[0]).padStart(10, "0") + String(buf[1]).padStart(10, "0")).slice(0, 15);
    return "opsflow-" + digits;
  }

  function setSubmitEnabled(on) {
    const btn = $("#btn-submit");
    btn.disabled = !on;
    btn.classList.toggle("is-busy", state.submitting);
  }

  formReview.addEventListener("submit", async e => {
    e.preventDefault();
    if (state.submitting || state.locked) return;
    clearErrors(formReview);
    formReview.querySelectorAll(".is-invalid").forEach(el => el.classList.remove("is-invalid"));
    $("#review-alert").hidden = true;

    const payload = collectReview();
    state.lastPayload = payload;
    const errors = validateReview(payload);
    if (Object.keys(errors).length) { showErrors(errors); return; }

    state.submitting = true;
    setSubmitEnabled(false);
    $("#btn-restart").disabled = true;
    const res = await post(API.submit, payload, TIMEOUT_MS.submit);
    state.submitting = false;
    $("#btn-restart").disabled = false;
    setSubmitEnabled(true);

    const data = res.data || {};
    if (res.http === 400 && data.status === "invalid") {
      const mapped = {};
      for (const [k, v] of Object.entries(data.errors || {})) {
        mapped[k === "assignee_account_id" ? "assignee" : k === "participant_account_id" ? "participant" : k] = serverMessage(k, v);
      }
      showErrors(mapped);
      return;
    }
    // 여기부터는 Jira 생성이 시도됐을 수 있으므로 같은 화면에서 다시 보내지 않는다.
    state.locked = true;
    showSubmitResult(res, payload, true);
  });

  // 등록 결과 화면. 「결과 다시 확인」은 같은 내용을 같은 내부 꼬리표(intake_id)로 다시 보낸다.
  // 이미 등록됐으면 서버가 중복으로 막고, 등록 전에 멈췄으면 그때 한 번만 등록된다.
  // autoRetry: 결과가 불명확하면 사람이 누르기 전에 한 번 저절로 다시 확인한다.
  function showSubmitResult(res, payload, autoRetry) {
    const data = res.data || {};
    if (res.http === 200 && data.status === "created") {
      renderResult("ok", "✓", "Jira에 등록했습니다", "이슈에서 담당자를 배정하고 다음 조치를 이어 가세요.", data);
      if (data.jira_key) uploadAttachments(payload.intake_id, data.jira_key, payload.source_channel);
    } else if (res.http === 200 && data.status === "created_unrecorded") {
      renderResult("warn", "!", "Jira 이슈는 만들었지만 접수 기록을 저장하지 못했습니다",
        "같은 요청을 다시 접수하지 마세요. OpsFlow 담당자에게 아래 Jira 이슈 키를 전달하세요.", data);
    } else if (res.http === 409 && data.status === "duplicate" && data.mail_linked) {
      renderResult("info", "i", "등록된 이슈의 회신·전달 메일입니다",
        "같은 고객사에 이 메일의 원래 메일로 만든 이슈가 있어 새 이슈를 만들지 않았습니다. 그 이슈에 댓글로 이어서 기록하세요.", data);
    } else if (res.http === 409 && data.status === "duplicate" && data.jsm_duplicate) {
      renderResult("info", "i", "이미 등록된 OCI-HelpCenter (JSM) 요청입니다",
        data.jira_key
          ? "같은 JSM 요청으로 만든 내부 이슈가 있어 새 이슈를 만들지 않았습니다. 기존 이슈에 이어서 기록하세요."
          : "같은 JSM 요청으로 등록을 시도한 기록이 있어 새 이슈를 만들지 않았습니다. Jira에서 요청 번호로 기존 이슈를 먼저 찾아보세요.", data);
    } else if (res.http === 409 && data.status === "duplicate" && data.mail_duplicate) {
      renderResult("info", "i", "이미 등록된 메일입니다",
        data.jira_key
          ? "같은 메일로 만든 이슈가 있어 새 이슈를 만들지 않았습니다. 기존 이슈에 이어서 기록하세요."
          : "같은 메일로 등록을 시도한 기록이 있어 새 이슈를 만들지 않았습니다. Jira에서 메일 제목으로 기존 이슈를 먼저 찾아보세요.", data);
    } else if (res.http === 409 && data.status === "duplicate") {
      renderResult("info", "i", "이미 접수된 요청입니다",
        data.jira_key
          ? "이 화면에서 이미 등록한 요청이라 새 이슈를 만들지 않았습니다. 아래 이슈에 이어서 기록하세요."
          : "이 화면에서 등록을 시도한 기록이 있어 새 이슈를 만들지 않았습니다. Jira에서 제목으로 찾아보고, 없으면 OpsFlow 담당자에게 알리세요.", data);
    } else {
      renderResult("danger", "?", "등록 결과를 확인하지 못했습니다",
        (autoRetry ? "잠시 뒤 자동으로 다시 확인합니다. " : "다시 확인해도 결과를 받지 못했습니다. 잠시 뒤 「결과 다시 확인」을 누르고, 계속되면 OpsFlow 담당자에게 알리세요. ") +
        "이미 등록됐으면 새로 만들지 않고, 등록 전에 멈췄으면 한 번만 등록합니다." +
        (res.http ? " (HTTP " + res.http + ")" : res.aborted ? " (응답 시간 초과)" : " (연결 실패)"),
        {});
      if (autoRetry) setTimeout(recheck, 3000);
    }
  }

  $("#btn-recheck").addEventListener("click", () => recheck());

  async function recheck() {
    const payload = state.lastPayload;
    if (!payload || state.submitting) return;
    const btn = $("#btn-recheck");
    state.submitting = true;
    btn.disabled = true;
    btn.classList.add("is-busy");
    const res = await post(API.submit, payload, TIMEOUT_MS.submit);
    state.submitting = false;
    btn.disabled = false;
    btn.classList.remove("is-busy");
    showSubmitResult(res, payload, false);
  }

  // 「이전」: 검토 화면에서 고친 내용은 버리고, 접수 경로와 원문은 그대로 둔 채 1단계로 돌아갑니다.
  $("#btn-restart").addEventListener("click", () => {
    if (!window.confirm("검토 화면에서 고친 내용은 사라지고, 붙여넣은 원문은 그대로 남습니다. 이전 화면으로 갈까요? Jira에는 아무것도 등록되지 않습니다.")) return;
    state.draft = null;
    state.locked = false;
    state.lastPayload = null;
    clearErrors(formInput);
    $("#draft-alert").hidden = true;
    show("input");
  });

  // ---------- 3. 결과 ----------
  const RESULT_STATUS = {
    ok: ["#i-check", "등록 완료"],
    warn: ["#i-alert", "확인 필요"],
    info: ["#i-info", "중복 접수"],
    danger: ["#i-question", "결과 확인 필요"]
  };

  function renderResult(kind, _icon, title, body, data) {
    const [icon, label] = RESULT_STATUS[kind] || RESULT_STATUS.info;
    const chip = $("#status-chip");
    chip.className = "status-chip " + kind;
    $("#status-chip-icon").setAttribute("href", icon);
    $("#status-chip-text").textContent = label;
    chip.hidden = false;

    const key = data.jira_key || "";
    // 접수 ID는 내부 꼬리표라 보여 주지 않는다. Jira 키가 없으면(중복·결과 불명확) 「확인 필요」로 둔다.
    $("#result-key-label").textContent = "Jira 이슈 키";
    const keyEl = $("#result-key");
    keyEl.textContent = "";
    const browseUrl = key && /^https:\/\//.test(config.jiraBrowseBase)
      ? config.jiraBrowseBase.replace(/\/?$/, "/") + encodeURIComponent(key)
      : "";
    if (browseUrl) {
      // 이슈 키 자체도 Jira 이슈로 가는 링크로 둡니다.
      const link = document.createElement("a");
      link.href = browseUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = key;
      link.title = "Jira에서 열기";
      keyEl.appendChild(link);
    } else {
      keyEl.textContent = key || "확인 필요";
    }
    $("#btn-copy-text").textContent = "키 복사";
    $("#btn-copy-key").hidden = !key;
    $("#btn-copy-key").classList.remove("done");
    const open = $("#btn-open-jira");
    const newBtn = $("#btn-new");
    if (browseUrl) {
      // 링크가 있으면 「Jira에서 열기」가 다음 할 일이므로 진한 버튼, 「새 요청 접수」는 보조 버튼으로 둡니다.
      open.href = browseUrl;
      open.hidden = false;
      newBtn.className = "btn ghost";
    } else {
      open.removeAttribute("href");
      open.hidden = true;
      newBtn.className = "btn primary";
    }

    $("#btn-recheck").hidden = kind !== "danger";
    renderSummary(state.lastPayload);
    show("result", [title, body]);
  }

  function renderSummary(p) {
    const dl = $("#result-summary");
    dl.replaceChildren();
    if (!p) { dl.hidden = true; return; }
    dl.hidden = false;
    const add = (label, value, wide, muted) => {
      const div = document.createElement("div");
      if (wide) div.className = "wide";
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      if (value instanceof Node) dd.append(value); else dd.textContent = value;
      if (muted) dd.className = "muted";
      div.append(dt, dd);
      dl.append(div);
    };
    add("제목", p.title, true);
    add("고객사", p.customer);
    add("고객담당자", p.contact);
    add("시작일", p.start_date);
    add("발생 경로", p.origin);
    add("담당자 (정)", p.assignee_name || "미배정");
    add("참여자 (부)", p.participant_name || "없음");
    add("소통 채널", CHANNEL_LABEL[p.source_channel] || "");
    const ul = document.createElement("ul");
    for (const b of p.bullets) {
      const li = document.createElement("li");
      li.textContent = b.label + ": " + b.text;
      ul.append(li);
    }
    add("요약 항목", ul, true);

    // 상세 내용(원문): 길면 4줄만 보이고 펼쳐 볼 수 있습니다.
    const wrap = document.createElement("div");
    wrap.className = "source-block";
    const box = document.createElement("div");
    box.className = "source-text";
    const text = document.createElement("p");
    text.className = "source-lines is-clamped";
    text.id = "result-source-text";
    text.textContent = p.source_text || "";
    box.append(text);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "source-toggle";
    toggle.setAttribute("aria-controls", text.id);
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "전체 보기";
    toggle.hidden = true;
    toggle.addEventListener("click", () => {
      const open = text.classList.toggle("is-clamped") === false;
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "접기" : "전체 보기";
    });
    wrap.append(box, toggle);
    add("상세 내용(원문)", wrap, true);
    requestAnimationFrame(() => { toggle.hidden = text.scrollHeight <= text.clientHeight + 1; });
  }

  $("#btn-copy-key").addEventListener("click", async () => {
    const text = $("#result-key").textContent;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const range = document.createRange();
      range.selectNodeContents($("#result-key"));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand("copy");
      sel.removeAllRanges();
    }
    const btn = $("#btn-copy-key");
    const span = $("#btn-copy-text");
    const before = span.textContent;
    btn.classList.add("done");
    span.textContent = "복사했습니다";
    setTimeout(() => { btn.classList.remove("done"); span.textContent = before; }, 1600);
  });

  $("#btn-new").addEventListener("click", resetAll);

  function resetAll() {
    $("#result-attach").hidden = true;
    $("#result-attach-list").replaceChildren();
    state.input = null;
    state.draft = null;
    state.locked = false;
    state.lastPayload = null;
    formInput.reset();
    state.extraFiles = [];
    renderExtraFiles();
    setError(formInput, "extra_file", "");
    clearMail();
    clearJsm(false);
    applyChannel();
    sourceText.dispatchEvent(new Event("input"));
    clearErrors(formInput);
    $("#draft-alert").hidden = true;
    show("input");
  }

  window.addEventListener("beforeunload", e => {
    if (!$("#view-review").hidden && !state.locked) { e.preventDefault(); e.returnValue = ""; }
  });

  // ---------- 미리보기 모드 (?mock=1, 가상 응답만 사용) ----------
  let mockCount = 0;
  const mockClaimed = new Set();
  const mockJsm = new Set();

  // 미리보기의 가상 JSM 요청. HELP-404는 없는 요청, 한 번 등록한 번호는 중복으로 흉내 낸다.
  async function mockGet(url) {
    await new Promise(r => setTimeout(r, 500));
    if (new URL(url, location.href).pathname === API.jsmList) {
      const items = [
        ["HELP-13", "가상 신규 인스턴스 생성 요청", "가상 C고객사", "가상 고객 C", "2026-12-20 11:10", "요청 접수", "new"],
        ["HELP-12", "가상 VPN 접속이 자주 끊김", "가상 A고객사", "가상 고객 A", "2026-12-20 09:30", "진행 중", "indeterminate"],
        ["HELP-11", "가상 Object Storage 버킷 권한 문의", "", "가상 고객 B", "2026-12-19 16:05", "해결됨", "done"],
        ["HELP-10", "가상 DB 백업 실패 알림", "가상 A고객사", "가상 고객 A", "2026-12-18 08:40", "대기 중", "new"]
      ].map(([key, summary, organization, reporter, created, status, status_category]) => ({ key, summary, organization, reporter, created, status, status_category,
        registered: mockJsm.has(key) || key === "HELP-10", jira_key: mockJsm.has(key) || key === "HELP-10" ? "MOCK-1" : null }));
      return { http: 200, data: { status: "ok", projects: ["HELP"], items } };
    }
    const key = new URL(url, location.href).searchParams.get("key") || "";
    if (!/^HELP-/.test(key)) return { http: 400, data: { status: "invalid", reason: "not_allowed_project" } };
    if (key === "HELP-404") return { http: 404, data: { status: "jira_error", reason: "not_found" } };
    if (mockJsm.has(key)) return { http: 409, data: { status: "duplicate", key, jira_key: "MOCK-1", intake_id: "opsflow-mock-1" } };
    return { http: 200, data: { status: "ok", key, summary: "가상 VPN 접속이 자주 끊김", reporter: "가상 고객", jsm_status: "대기 중",
      url: "", truncated: false,
      attachments: [{ id: "501", name: "가상-VPN-오류로그.txt", size: 2048, mime: "text/plain" }, { id: "502", name: "가상-화면캡처.png", size: 184320, mime: "image/png" }],
      attachments_later: 1,
      text: "[JSM 요청] " + key + "\n제목: 가상 VPN 접속이 자주 끊김\n요청자: 가상 고객\n요청 시각(KST): 2026-12-20 09:30\nJSM 상태: 대기 중\n\n요청 내용:\n어제부터 테스트 VM VPN이 10분마다 끊깁니다." } };
  }
  // 가상 등록 메일 기록(새로고침하면 사라짐). 서버 대조 SQL과 같은 규칙으로 흉내 낸다.
  const mockMails = [];
  const minuteOf = s => { const t = Date.parse(s); return Number.isNaN(t) ? NaN : Math.floor(t / 60000); };
  // customer를 주면 등록 API처럼 같은 고객사(또는 옛 행 "")의 기록만 본다.
  function mockMailCheck(body, customer) {
    const pool = customer == null ? mockMails : mockMails.filter(m => m.customer === customer || m.customer === "");
    const same = pool.filter(m => m.message_key === body.message_key);
    if (same.length) {
      const hit = same.find(m => m.jira_key) || same[0];
      return { status: "ok", verdict: hit.jira_key ? "duplicate" : "pending",
        same_mail: { jira_key: hit.jira_key, intake_id: same[0].intake_id, pending: same.some(m => !m.jira_key), customers: [...new Set(same.map(m => m.customer))] }, issues: [] };
    }
    const issues = new Map();
    const add = (m, match) => {
      const cur = issues.get(m.jira_key) || { jira_key: m.jira_key, pending: !m.jira_key, matches: [], customers: [] };
      if (!cur.matches.includes(match)) cur.matches.push(match);
      if (!cur.customers.includes(m.customer)) cur.customers.push(m.customer);
      issues.set(m.jira_key, cur);
    };
    for (const m of pool) {
      if ((body.references || []).includes(m.message_key)) add(m, "reply_header");
      for (const q of body.quotes || []) {
        if (q.subject_norm === m.subject_norm && minuteOf(q.sent_minute) === minuteOf(m.sent_at) &&
            (!q.sender || !m.sender || q.sender === m.sender)) add(m, "quoted_mail");
      }
    }
    return { status: "ok", verdict: issues.size ? "linked" : "unknown", same_mail: null, issues: [...issues.values()].slice(0, 5) };
  }

  async function mockPostForm(url, form) {
    await new Promise(r => setTimeout(r, 900));  // 미리보기에서 올리는 중 상태가 보이도록 조금 기다린다.
    const f = form.get("file");
    if (!/^opsflow-/.test(String(form.get("intake_id"))) || !form.get("jira_key") || !f) return { http: 400, data: { status: "invalid" } };
    return { http: 200, data: { status: "ok", jira_key: form.get("jira_key"), file_name: f.name } };
  }

  async function mockPost(url, body) {
    if (url === API.mailCheck) {
      await new Promise(r => setTimeout(r, 400));
      return { http: 200, data: mockMailCheck(body) };
    }
    await new Promise(r => setTimeout(r, url === API.draft ? 1200 : 700));
    if (url === API.draft) {
      mockCount += 1;
      return { http: 200, data: {
        status: "ok",
        intake_id: "opsflow-mock-" + mockCount,
        submitted_at: new Date().toISOString(),
        source_channel: CHANNEL_LABEL[body.source_channel],
        draft: {
          title: "테스트 VM 접속 지연 원인 확인 요청",
          customer: "B고객사",
          customer_suggested: "B고객사",
          contact: "김가상",
          start_date: new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date(Date.now() - 86400000)),
          bullets: [
            { label: "현상", text: "테스트 VM 접속이 오후부터 느려짐" },
            { label: "요청사항", text: "원인 확인을 요청함" }
          ]
        },
        options: {
          customers: ["A고객사", "B고객사"],
          origins: ["고객 요청", "OCI 공지·알람", "MSP 자체 발견"],
          assignees: [{ account_id: "mock-1", name: "가상 엔지니어 1" }, { account_id: "mock-2", name: "가상 엔지니어 2" }]
        },
        defaults: { start_date: new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()) }
      } };
    }
    if (mockClaimed.has(body.intake_id)) {
      return { http: 409, data: { status: "duplicate", intake_id: body.intake_id } };
    }
    if (body.mail && !body.mail.split) {
      const r = mockMailCheck(body.mail, body.customer);
      if (r.verdict === "duplicate" || r.verdict === "pending") {
        return { http: 409, data: { status: "duplicate", intake_id: body.intake_id, mail_duplicate: true, mail_linked: false, jira_key: r.same_mail.jira_key } };
      }
      if (r.verdict === "linked") {
        return { http: 409, data: { status: "duplicate", intake_id: body.intake_id, mail_duplicate: false, mail_linked: true, jira_key: r.issues[0].jira_key } };
      }
    }
    if (body.jsm) {
      if (mockJsm.has(body.jsm.key)) return { http: 409, data: { status: "duplicate", intake_id: body.intake_id, jsm_duplicate: true, jira_key: "MOCK-1" } };
      mockJsm.add(body.jsm.key);
    }
    mockClaimed.add(body.intake_id);
    const jiraKey = "MOCK-" + mockCount;
    if (body.mail && !body.mail.split) mockMails.push({ intake_id: body.intake_id, jira_key: jiraKey, customer: body.customer,
      message_key: body.mail.message_key, sender: body.mail.sender, sent_at: body.mail.sent_at, subject_norm: body.mail.subject_norm });
    return { http: 200, data: { status: "created", intake_id: body.intake_id, jira_key: jiraKey } };
  }

  if (MOCK) $("#mock-badge").hidden = false;
  applyChannel();
  show("input");
})();
