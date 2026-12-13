// OpsFlow 고객 요청 접수 웹 (정적 페이지)
// 호출 경로: /api/intake/v1/draft, /api/intake/v1/submit (nginx가 n8n Webhook으로 전달)
// 화면에 넣는 값은 모두 textContent로만 표시하고 innerHTML을 쓰지 않는다.
(() => {
  "use strict";

  const API = {
    draft: "/api/intake/v1/draft",
    submit: "/api/intake/v1/submit"
  };
  const LIMITS = { source: 30000, title: 255, bulletsMin: 1, bulletsMax: 4 };
  const TIMEOUT_MS = { draft: 130000, submit: 90000 };
  const CHANNEL_LABEL = { email: "메일", messaging: "메신저", phone: "유선" };
  const CUSTOMER_REQUEST_ORIGIN = "고객 요청";
  const config = Object.assign({ jiraBrowseBase: "" }, window.OPSFLOW_CONFIG || {});
  const MOCK = new URLSearchParams(location.search).get("mock") === "1";

  const $ = sel => document.querySelector(sel);
  const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const state = { input: null, draft: null, submitting: false, locked: false };

  // ---------- 공통 ----------
  const HEADLINES = {
    input: ["받은 요청을 붙여넣으세요", "AI가 제목과 요약 항목을 정리한 초안을 만듭니다. 검토를 마치고 등록하기 전에는 Jira에 아무것도 남지 않습니다."],
    review: ["초안을 확인하고 고쳐 주세요", "AI가 채운 값은 제안입니다. 원문과 비교해 고친 값 그대로 Jira에 등록됩니다."],
    result: ["등록 결과", ""]
  };
  const CHANNEL_ICON = { email: "#i-mail", messaging: "#i-chat", phone: "#i-phone" };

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

  // KST 기준 "YYYY-MM-DDTHH:mm" (datetime-local 입력값 형식)
  function kstLocal(date) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(date).map(p => [p.type, p.value]));
    return parts.year + "-" + parts.month + "-" + parts.day + "T" + parts.hour + ":" + parts.minute;
  }
  const LOCAL_DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

  function formatKst(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso || "";
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false
    }).format(d) + " KST";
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

  formInput.addEventListener("submit", async e => {
    e.preventDefault();
    clearErrors(formInput);
    $("#draft-alert").hidden = true;

    const channel = formInput.querySelector('input[name="source_channel"]:checked');
    const text = sourceText.value;
    let ok = true;
    if (!channel) { setError(formInput, "source_channel", "접수 경로를 선택하세요."); ok = false; }
    if (!text.trim()) { setError(formInput, "source_text", "상세 내용을 입력하세요."); ok = false; }
    else if (text.length > LIMITS.source) {
      setError(formInput, "source_text", "상세 내용이 30,000자를 넘습니다. 나눠서 접수하세요."); ok = false;
    }
    if (!ok) return;

    state.input = { source_channel: channel.value, source_text: text };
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
    formInput.querySelectorAll("input, textarea").forEach(el => { el.disabled = false; });

    if (res.http === 200 && res.data && res.data.status === "ok") {
      state.draft = res.data;
      state.locked = false;
      renderReview(res.data);
      show("review");
      return;
    }
    const alert = $("#draft-alert");
    alert.textContent = res.aborted
      ? "초안 응답이 130초 안에 오지 않았습니다. 입력한 내용은 그대로 있으니 잠시 후 「초안 만들기」를 다시 누르세요. Jira에는 아무것도 등록되지 않았습니다."
      : "초안을 만들지 못했습니다" + (res.http ? "(HTTP " + res.http + ")" : "(연결 실패)") +
        ". 입력한 내용은 그대로 있으니 다시 시도하세요. 계속 실패하면 OpsFlow 담당자에게 알리세요. Jira에는 아무것도 등록되지 않았습니다.";
    alert.hidden = false;
  });

  // ---------- 2. 검토·수정 ----------
  const formReview = $("#form-review");
  const bulletsEl = $("#bullets");
  const tplBullet = $("#tpl-bullet");
  bindCounter($("#f-title"), $("#title_count"), LIMITS.title);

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
    $("#review-channel").textContent = (CHANNEL_LABEL[state.input.source_channel] || d.source_channel || "") + "로 받음";
    $("#review-channel-icon").firstElementChild.setAttribute("href", CHANNEL_ICON[state.input.source_channel] || "#i-mail");
    $("#review-intake-id").textContent = d.intake_id;
    $("#review-submitted-at").textContent = formatKst(d.submitted_at);
    $("#review-source").textContent = state.input.source_text;

    const draft = d.draft || {};
    const title = $("#f-title");
    title.value = draft.title || "";
    title.dispatchEvent(new Event("input"));
    $("#f-contact").value = draft.contact || "";
    const requestedAt = LOCAL_DT.test(draft.requested_at || "") ? draft.requested_at : "";
    const reqInput = $("#f-requested-at");
    reqInput.value = requestedAt;
    reqInput.max = kstLocal(new Date());
    $("#requested-at-hint").textContent = requestedAt
      ? "원문에서 찾은 일시입니다. 원문과 맞는지 확인하세요."
      : "원문에서 일시를 찾지 못했습니다. 고객이 요청한 날짜와 시각을 입력하세요.";
    $("#requested-at-hint").className = requestedAt ? "hint" : "hint warn";
    state.startDateTouched = false;
    $("#f-start-date").value = requestedAt ? requestedAt.slice(0, 10) : ((d.defaults && d.defaults.start_date) || "");

    const options = d.options || {};
    fillSelect($("#f-customer"), options.customers, draft.customer, "고객사 선택");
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
    if (!p.start_date) missing++;
    if (!p.requested_at) missing++;
    missing += p.bullets.filter(b => !b.label || !b.text).length;
    const el = $("#submit-status");
    el.textContent = missing ? "입력할 항목 " + missing + "개 남음" : "등록할 준비가 됐습니다";
    el.classList.toggle("ready", !missing);
  }
  formReview.addEventListener("input", updateSubmitStatus);
  // 값을 고치면 그 필드의 오류 표시를 지운다.
  formReview.addEventListener("input", e => {
    if (e.target.name) setError(formReview, e.target.name, "");
  });
  formReview.addEventListener("change", updateSubmitStatus);

  function updateOriginHint() {
    const hint = $("#origin-hint");
    const origin = $("#f-origin").value;
    const label = CHANNEL_LABEL[state.input ? state.input.source_channel : ""] || "";
    if (origin === CUSTOMER_REQUEST_ORIGIN && label) {
      hint.textContent = "요청접수채널은 접수 경로와 같은 ‘" + label + "’" + withRo(label) + " 함께 등록됩니다.";
      hint.hidden = false;
    } else if (origin) {
      hint.textContent = "고객 요청이 아니므로 요청접수채널은 비워 둡니다.";
      hint.hidden = false;
    } else {
      hint.hidden = true;
    }
  }
  $("#f-origin").addEventListener("change", updateOriginHint);
  // 시작일을 직접 고치기 전까지는 고객 요청 일시의 날짜를 따라간다.
  $("#f-start-date").addEventListener("input", () => { state.startDateTouched = true; });
  $("#f-requested-at").addEventListener("input", e => {
    const v = e.target.value;
    if (LOCAL_DT.test(v) && !state.startDateTouched) $("#f-start-date").value = v.slice(0, 10);
    if (LOCAL_DT.test(v)) {
      $("#requested-at-hint").textContent = "고객이 요청한 시각(KST)입니다. 등록 시각은 따로 기록됩니다.";
      $("#requested-at-hint").className = "hint";
    }
  });
  $("#f-customer").addEventListener("change", e => {
    if (e.target.value) $("#customer-hint").hidden = true;
  });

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
      requested_at: $("#f-requested-at").value,
      start_date: $("#f-start-date").value,
      bullets: liveBullets().map(li => ({
        label: li.querySelector("input").value.trim(),
        text: li.querySelector("textarea").value.trim()
      }))
    };
  }

  // 서버(n8n)도 같은 규칙으로 다시 검증한다. 여기서는 빠른 안내만 한다.
  function validateReview(p) {
    const errors = {};
    if (!p.title) errors.title = "제목을 입력하세요.";
    else if (p.title.length > LIMITS.title) errors.title = "제목은 255자 이하로 입력하세요.";
    if (!p.customer) errors.customer = "고객사를 선택하세요.";
    if (!p.contact) errors.contact = "고객담당자를 입력하세요.";
    if (!p.origin) errors.origin = "발생 경로를 선택하세요.";
    if (!LOCAL_DT.test(p.requested_at)) errors.requested_at = "고객 요청 일시를 입력하세요.";
    else if (p.requested_at > kstLocal(new Date(Date.now() + 5 * 60000))) errors.requested_at = "고객 요청 일시가 현재보다 미래입니다.";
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
    intake_id: "접수 ID가 올바르지 않습니다. 「처음부터 다시」를 눌러 새로 접수하세요.",
    source_channel: "접수 경로가 없습니다. 「처음부터 다시」를 눌러 새로 접수하세요.",
    source_text: "상세 내용이 비었거나 30,000자를 넘습니다. 「처음부터 다시」를 눌러 새로 접수하세요.",
    title: "제목을 입력하세요. 255자까지 쓸 수 있습니다.",
    customer: "고객사를 선택하세요.",
    contact: "고객담당자를 입력하세요.",
    origin: "발생 경로를 선택하세요.",
    start_date: "시작일을 YYYY-MM-DD 형식으로 입력하세요.",
    requested_at: "고객 요청 일시를 입력하세요. 현재보다 미래일 수 없습니다.",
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
    const first = formReview.querySelector(".is-invalid input, .is-invalid select, .is-invalid textarea, input.is-invalid, textarea.is-invalid");
    if (first) first.focus();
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
      for (const [k, v] of Object.entries(data.errors || {})) mapped[k] = serverMessage(k, v);
      showErrors(mapped);
      return;
    }
    // 여기부터는 Jira 생성이 시도됐을 수 있으므로 같은 화면에서 다시 보내지 않는다.
    state.locked = true;
    if (res.http === 200 && data.status === "created") {
      renderResult("ok", "✓", "Jira에 등록했습니다", "이슈에서 담당자를 배정하고 다음 조치를 이어 가세요.", data);
    } else if (res.http === 200 && data.status === "created_unrecorded") {
      renderResult("warn", "!", "Jira 이슈는 만들었지만 접수 기록을 저장하지 못했습니다",
        "같은 요청을 다시 접수하지 마세요. OpsFlow 담당자에게 아래 접수 ID와 Jira 이슈 키를 전달하세요.", data);
    } else if (res.http === 409 && data.status === "duplicate") {
      renderResult("info", "i", "이미 접수된 요청입니다",
        "이 접수 ID로 등록한 기록이 있어 새 이슈를 만들지 않았습니다. Jira의 ‘OpsFlow 접수 ID’ 필드로 기존 이슈를 찾으세요.", data);
    } else {
      renderResult("danger", "?", "등록 결과를 확인하지 못했습니다",
        "Jira 이슈가 만들어졌을 수 있습니다. 다시 등록하지 말고, Jira의 ‘OpsFlow 접수 ID’ 필드에서 아래 접수 ID로 이슈가 있는지 먼저 확인하세요." +
        (res.http ? " (HTTP " + res.http + ")" : res.aborted ? " (응답 시간 초과)" : " (연결 실패)"),
        { intake_id: payload.intake_id });
    }
  });

  $("#btn-restart").addEventListener("click", () => {
    if (!confirmDiscard()) return;
    resetAll();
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

    const intakeId = data.intake_id || (state.draft && state.draft.intake_id) || "";
    const key = data.jira_key || "";
    // Jira 키가 없으면(중복·결과 불명확) 접수 ID를 대신 크게 보여 준다.
    $("#result-key-label").textContent = key ? "Jira 이슈 키" : "접수 ID";
    $("#result-key").textContent = key || intakeId;
    $("#btn-copy-text").textContent = key ? "키 복사" : "접수 ID 복사";
    $("#btn-copy-key").classList.remove("done");
    const open = $("#btn-open-jira");
    if (key && /^https:\/\//.test(config.jiraBrowseBase)) {
      open.href = config.jiraBrowseBase.replace(/\/?$/, "/") + encodeURIComponent(key);
      open.hidden = false;
    } else {
      open.removeAttribute("href");
      open.hidden = true;
    }

    renderSummary(state.lastPayload, key ? intakeId : "");
    $("#result-note").textContent = kind === "ok"
      ? "원문은 이슈 설명 맨 아래에 그대로 남았습니다."
      : "아래는 이번에 제출한 내용입니다.";
    show("result", [title, body]);
  }

  function renderSummary(p, intakeId) {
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
    add("고객 요청 일시", p.requested_at ? p.requested_at.replace("T", " ") + " KST" : "");
    add("시작일", p.start_date);
    add("발생 경로", p.origin);
    const isCustomer = p.origin === CUSTOMER_REQUEST_ORIGIN;
    add("요청접수채널", isCustomer ? CHANNEL_LABEL[p.source_channel] || "" : "비움", false, !isCustomer);
    if (intakeId) add("접수 ID", intakeId);
    const ul = document.createElement("ul");
    for (const b of p.bullets) {
      const li = document.createElement("li");
      li.textContent = b.label + ": " + b.text;
      ul.append(li);
    }
    add("요약 항목", ul, true);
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
    state.input = null;
    state.draft = null;
    state.locked = false;
    state.lastPayload = null;
    formInput.reset();
    sourceText.dispatchEvent(new Event("input"));
    clearErrors(formInput);
    $("#draft-alert").hidden = true;
    show("input");
  }

  function confirmDiscard() {
    return !$("#view-review").hidden
      ? window.confirm("검토 중인 내용을 버리고 처음부터 다시 할까요? Jira에는 아무것도 등록되지 않습니다.")
      : true;
  }

  window.addEventListener("beforeunload", e => {
    if (!$("#view-review").hidden && !state.locked) { e.preventDefault(); e.returnValue = ""; }
  });

  // ---------- 미리보기 모드 (?mock=1, 가상 응답만 사용) ----------
  let mockCount = 0;
  const mockClaimed = new Set();
  async function mockPost(url, body) {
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
          requested_at: kstLocal(new Date(Date.now() - 3 * 3600000)),
          bullets: [
            { label: "현상", text: "테스트 VM 접속이 오후부터 느려짐" },
            { label: "요청사항", text: "원인 확인을 요청함" }
          ]
        },
        options: { customers: ["A고객사", "B고객사"], origins: ["고객 요청", "OCI 공지·알람", "MSP 자체 발견"] },
        defaults: { start_date: new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()) }
      } };
    }
    if (mockClaimed.has(body.intake_id)) {
      return { http: 409, data: { status: "duplicate", intake_id: body.intake_id } };
    }
    mockClaimed.add(body.intake_id);
    return { http: 200, data: { status: "created", intake_id: body.intake_id, jira_key: "MOCK-" + mockCount } };
  }

  if (MOCK) $("#mock-badge").hidden = false;
  show("input");
})();
