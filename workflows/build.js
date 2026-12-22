#!/usr/bin/env node
// 워크플로 폴더의 Code·SQL 파일로 n8n에 붙여 넣을 workflow.json 8개와 값 입력 페이지 setup.html을 만든다.
//   node workflows/build.js          다시 만들기
//   node workflows/build.js --check  만들어 둔 파일이 최신인지 확인(다르면 종료 코드 1)
// Code나 SQL 파일을 고치면 이 스크립트를 다시 실행하고 결과도 함께 커밋한다.
// 실제 값은 넣지 않는다. <JIRA_PROJECT_KEY> 같은 자리표시자는 setup.html에서 브라우저 안에서만 바꾼다.
"use strict";
const fs = require("fs");
const path = require("path");

const DIR = __dirname;
const read = f => fs.readFileSync(path.join(DIR, f), "utf8").replace(/\r/g, "");
const expr = s => "=" + s;

// ---- 자격 증명: 저장할 때 n8n이 이름으로 찾아 연결한다(Phase 3의 3.8, 4.1, 5B.3에서 만든 이름) ----
const CRED = {
  jira: { httpBasicAuth: { id: null, name: "opsflow-jira-bot-work" } },
  group: { httpBasicAuth: { id: null, name: "opsflow-jira-bot-group-read" } },
  genai: { httpBearerAuth: { id: null, name: "opsflow-genai-api-key" } },
  hook: { httpHeaderAuth: { id: null, name: "opsflow-frontendhook-key" } },
  db: { postgres: { id: null, name: "opsflow-postgres" } },
  slack: { slackApi: { id: null, name: "opsflow-followup-slack-bot" } },
};

// ---- 노드 ----
const node = (type, typeVersion, name, parameters, extra = {}) =>
  ({ name, type: "n8n-nodes-base." + type, typeVersion, parameters, ...extra });

const CONTINUE = { onError: "continueRegularOutput" };
const ALWAYS = { alwaysOutputData: true };

const code = (name, file) => node("code", 2, name, { jsCode: read(file) });

const webhook = (name, action) => node("webhook", 2, name, {
  httpMethod: "POST", path: "opsflow/intake/v1/" + action,
  authentication: "headerAuth", responseMode: "responseNode", options: {},
}, { webhookId: "opsflow-intake-v1-" + action, credentials: CRED.hook });

const respond = (name, status, body) => node("respondToWebhook", 1.1, name,
  body ? { respondWith: "json", responseBody: expr(body), options: { responseCode: status } }
       : { respondWith: "firstIncomingItem", options: { responseCode: status } });

const bool = (name, left, want = true) => node("if", 2.2, name, {
  conditions: {
    options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 2 },
    conditions: [{ id: "c1", leftValue: expr(left), rightValue: "", operator: { type: "boolean", operation: want ? "true" : "false", singleValue: true } }],
    combinator: "and",
  },
  options: {},
});
const filled = (name, left) => node("if", 2.2, name, {
  conditions: {
    options: { caseSensitive: true, leftValue: "", typeValidation: "loose", version: 2 },
    conditions: [{ id: "c1", leftValue: expr(left), rightValue: "", operator: { type: "string", operation: "notEmpty", singleValue: true } }],
    combinator: "and",
  },
  looseTypeValidation: true,
  options: {},
});
// 할 일이 없으면 Code 노드가 { skip: true } 하나를 돌려준다. true 출력 = 할 일 있음.
const hasWork = name => bool(name, "{{ $json.skip === true }}", false);

// 파일 맨 앞의 설명 주석은 뺀다(주석 속 {{ }}를 n8n이 Expression으로 읽지 않게).
const sqlBody = text => text.replace(/^(\s*--[^\n]*\n|\s*\n)+/, "").trim();
const sqlFile = f => sqlBody(read(f));
const sqlPart = (file, tag) => {
  const m = read(file).match(new RegExp(`^-- ${tag}\\)[^]*?(?=^-- \\d[A-Z]?\\)|(?![^]))`, "m"));
  if (!m) throw new Error(`${file}: ${tag}) 구역이 없습니다`);
  return sqlBody(m[0]);
};
const sql = (name, query, params, extra = {}) => node("postgres", 2.5, name, {
  operation: "executeQuery", query, options: params ? { queryReplacement: expr(params) } : {},
}, { credentials: CRED.db, ...extra });

const http = (name, method, url, cred, { body, options = {}, ...params } = {}, extra = {}) => {
  const type = Object.keys(CRED[cred])[0];
  return node("httpRequest", 4.2, name, {
    method, url,
    ...(type === "slackApi"
      ? { authentication: "predefinedCredentialType", nodeCredentialType: type }
      : { authentication: "genericCredentialType", genericAuthType: type }),
    ...(body ? { sendBody: true, specifyBody: "json", jsonBody: body } : {}),
    ...params, options,
  }, { credentials: CRED[cred], ...extra });
};
const batch = n => ({ batching: { batch: { batchSize: n, batchInterval: 1000 } } });
const API = "<JIRA_API_BASE>/rest/api/3";

const meta = () => http("Jira - 생성 메타데이터 조회", "GET",
  `${API}/issue/createmeta/<JIRA_PROJECT_KEY>/issuetypes/<ISSUE_TYPE_ID>`, "jira");
const team = () => http("Jira - 담당자 그룹 조회", "GET",
  `${API}/group/member?groupname=<JIRA_TEAM_GROUP_URL>&includeInactiveUsers=false&maxResults=50`, "group", {}, { ...ALWAYS, ...CONTINUE });
const ask = name => http(name, "POST", "<OCI_GENAI_CHAT_URL>", "genai",
  { body: expr("{{ JSON.stringify($json.genai_body) }}"), options: { ...batch(5), timeout: 60000 } }, CONTINUE);
const embed = name => http(name, "POST", "<OCI_GENAI_EMBED_URL>", "genai",
  { body: expr("{{ JSON.stringify(Object.assign({}, $json.embed_body, { compartmentId: '<OCI_COMPARTMENT_OCID>' })) }}"), options: { timeout: 60000 } }, CONTINUE);
const manual = () => node("manualTrigger", 1, "Trigger manually", {});
const cron = (name, expression) => node("scheduleTrigger", 1.2, name, { rule: { interval: [{ field: "cronExpression", expression }] } });
const every = (name, minutes) => node("scheduleTrigger", 1.2, name, { rule: { interval: [{ field: "minutes", minutesInterval: minutes }] } });

// ---- 워크플로 ----
// main: 위쪽 한 줄로 이어지는 노드. If는 true 출력이 다음 노드로 간다.
// also: 같은 첫 노드로 들어가는 다른 시작 노드. no: If의 false 출력이 갈 곳(노드 또는 이름). err: 오류 출력이 갈 노드.
const FLOWS = [];
const flow = (name, tags, desc, main, { also = [], no = {}, err = {} } = {}) => FLOWS.push({ name, tags, desc, main, also, no, err });

{
  const f = "opsflow-intake-draft-api/";
  flow("opsflow-intake-draft-api", ["opsflow", "intake", "api"], "AI 초안과 담당자 목록", [
    webhook("Webhook - 초안 요청 수신", "draft"),
    node("set", 3.4, "Set - 입력 정규화", {
      assignments: {
        assignments: [
          { id: "a1", name: "접수 경로", type: "string", value: expr("{{ ({ email: '메일', messaging: '메신저', phone: '유선' })[$json.body.source_channel] ?? '' }}") },
          { id: "a2", name: "상세 내용", type: "string", value: expr("{{ $json.body.source_text ?? '' }}") },
          { id: "a3", name: "submittedAt", type: "string", value: expr("{{ $now.setZone('Asia/Seoul').toISO() }}") },
        ],
      },
      options: {},
    }),
    http("OCI GenAI - 초안 생성", "POST", "<OCI_GENAI_CHAT_URL>", "genai", { body: expr(read(f + "genai-body.expression.txt").trim()) }),
    code("Code - 초안 파싱", f + "code-draft-parse.js"),
    meta(),
    team(),
    code("Code - 초안 응답 구성", f + "code-draft-response.js"),
    respond("Respond - 초안 응답", 200),
  ]);
}
{
  const f = "opsflow-intake-submit-api/", guard = f + "jira-submission-guard.sql";
  const req = "$('Code - 등록 요청 검증').first().json";
  const claim = ["intake_id", "mail_message_key", "mail_sender", "mail_sent_at", "mail_subject_norm", "customer", "mail_references_json", "mail_quotes_json", "jsm_key"];
  flow("opsflow-intake-submit-api", ["opsflow", "intake", "api"], "Jira 이슈 등록, 중복 막기", [
    webhook("Webhook - 등록 요청 수신", "submit"),
    team(),
    code("Code - 등록 요청 검증", f + "code-submit-validate.js"),
    bool("If - 요청 검증 통과", "{{ $json.ok }}"),
    meta(),
    code("Code - Jira 등록 데이터 구성", f + "code-jira-payload.js"),
    sql("Postgres - 접수 ID 선점", sqlPart(guard, "2J"), `{{ [ ${claim.map(k => `${req}.${k}`).join(", ")} ] }}`),
    bool("If - 신규 접수 여부", "{{ $json.should_create }}"),
    // POST를 재시도하면 이슈가 두 번 생길 수 있어 Retry On Fail은 켜지 않는다.
    http("Jira - 이슈 생성", "POST", `${API}/issue`, "jira", { body: expr("{{ JSON.stringify($('Code - Jira 등록 데이터 구성').first().json) }}") }, { retryOnFail: false }),
    sql("Postgres - Jira 키 저장", sqlPart(guard, "3J"), `{{ [ ${req}.intake_id, $json.key ] }}`, ALWAYS),
    respond("Respond - 등록 완료", 200, `{{ JSON.stringify({ status: $json.status === 'succeeded' ? 'created' : 'created_unrecorded', intake_id: ${req}.intake_id, jira_key: $('Jira - 이슈 생성').first().json.key }) }}`),
  ], {
    no: {
      "If - 요청 검증 통과": respond("Respond - 검증 실패", 400, `{{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}`),
      "If - 신규 접수 여부": respond("Respond - 중복 접수", 409, `{{ JSON.stringify({ status: "duplicate", intake_id: ${req}.intake_id, mail_duplicate: $json.mail_duplicate === true, mail_linked: $json.mail_linked === true, jsm_duplicate: $json.jsm_duplicate === true, jira_key: $json.mail_jira_key ?? $json.jsm_jira_key ?? $json.guard_jira_key ?? null }) }}`),
    },
  });
}
{
  const f = "opsflow-intake-mail-check-api/";
  flow("opsflow-intake-mail-check-api", ["opsflow", "intake", "api"], "이미 등록된 메일인지 확인", [
    webhook("Webhook - 메일 확인 요청 수신", "mail-check"),
    code("Code - 메일 확인 요청 검증", f + "code-mail-check-validate.js"),
    bool("If - 메일 확인 요청 통과", "{{ $json.ok }}"),
    sql("Postgres - 등록 메일 대조", sqlFile(f + "mail-check.sql"), "{{ [ $json.message_key, $json.references_json, $json.quotes_json ] }}", ALWAYS),
    code("Code - 메일 판정 응답 구성", f + "code-mail-check-response.js"),
    respond("Respond - 메일 판정", 200, "{{ JSON.stringify($json) }}"),
  ], {
    no: { "If - 메일 확인 요청 통과": respond("Respond - 메일 확인 검증 실패", 400, `{{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}`) },
  });
}
{
  const f = "opsflow-intake-attach-api/", file = "$('Code - 첨부 파일 꺼내기').first().json";
  flow("opsflow-intake-attach-api", ["opsflow", "intake", "api"], "만든 이슈에 파일 첨부", [
    webhook("Webhook - 첨부 요청 수신", "attach"),
    code("Code - 첨부 요청 검증", f + "code-attach-validate.js"),
    bool("If - 첨부 요청 통과", "{{ $json.ok }}"),
    sql("Postgres - 첨부 대상 확인", sqlFile(f + "attach-target.sql"), "{{ [ $json.intake_id, $json.jira_key ] }}"),
    bool("If - 첨부 대상 맞음", "{{ $json.allowed }}"),
    code("Code - 첨부 파일 꺼내기", f + "code-attach-file.js"),
    http("Jira - 첨부 추가", "POST", expr(`${API}/issue/{{ $json.jira_key }}/attachments`), "jira", {
      sendHeaders: true, headerParameters: { parameters: [{ name: "X-Atlassian-Token", value: "no-check" }] },
      sendBody: true, contentType: "multipart-form-data",
      bodyParameters: { parameters: [{ parameterType: "formBinaryData", name: "file", inputDataFieldName: "data" }] },
    }, { onError: "continueErrorOutput" }),
    respond("Respond - 첨부 완료", 200, `{{ JSON.stringify({ status: "ok", jira_key: ${file}.jira_key, file_name: ${file}.file_name }) }}`),
  ], {
    no: {
      "If - 첨부 요청 통과": respond("Respond - 첨부 검증 실패", 400, `{{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}`),
      "If - 첨부 대상 맞음": respond("Respond - 첨부 대상 아님", 403, `{{ JSON.stringify({ status: "forbidden" }) }}`),
    },
    err: { "Jira - 첨부 추가": respond("Respond - 첨부 실패", 502, `{{ JSON.stringify({ status: "jira_error" }) }}`) },
  });
}

// 아침 브리핑과 업무 중 확인이 함께 쓰는 앞부분: 열린 이슈를 찾아 AI로 판단하고 저장한다.
const openIssues = expand => http("Jira - 후보 검색", "POST", `${API}/search/jql`, "jira", {
  body: JSON.stringify({ jql: "project = <JIRA_PROJECT_KEY> AND statusCategory != Done ORDER BY updated ASC", fields: ["*all"], expand, maxResults: 100 }, null, 2),
  options: {
    pagination: {
      pagination: {
        paginationMode: "updateAParameterInEachRequest",
        parameters: { parameters: [{ type: "body", name: "nextPageToken", value: expr("{{ $response.body.nextPageToken }}") }] },
        paginationCompleteWhen: "other", completeExpression: expr("{{ $response.body.isLast !== false }}"),
        limitPagesFetched: true, maxRequests: 20,
      },
    },
  },
});
const judge = () => {
  const f = "opsflow-followup-alert/";
  return [
    sql("Postgres - AI 분석 캐시 읽기", sqlFile(f + "ai-cache.sql"), null, { ...ALWAYS, executeOnce: true }),
    code("Code - AI 분석 대상 고르기", f + "code-ai-select.js"),
    filled("If - AI 분석할 이슈 있음", "{{ $json.issue_key }}"),
    http("Jira - 최근 댓글 조회", "GET", expr(`${API}/issue/{{ $json.issue_key }}/comment?orderBy=-created&maxResults=50`), "jira", {}, CONTINUE),
    code("Code - AI 요청 구성", f + "code-ai-request.js"),
    ask("OCI GenAI - 이슈 분석"),
    code("Code - AI 결과 정리", f + "code-ai-result.js"),
    sql("Postgres - AI 분석 저장", expr("{{ $json.sql }}"), null, { ...ALWAYS, ...CONTINUE }),
  ];
};
{
  const f = "opsflow-followup-alert/";
  flow("opsflow-followup-alert", ["opsflow", "followup"], "아침 브리핑(영업일 09:00)", [
    cron("Schedule - 평일 9시", "0 9 * * 1-5"),
    sql("Postgres - 알림 설정 읽기", sqlFile(f + "alert-settings.sql")),
    bool("If - 알림 켜짐", "{{ $json.enabled }}"),
    openIssues("names"),
    ...judge(),
    code("Code - 알림 대상 계산", f + "code-alert-targets.js"),
    filled("If - 보낼 메시지 있음", "{{ $json.channel_id }}"),
    node("slack", 2.3, "Slack - 알림 전송", {
      resource: "message", operation: "post", select: "channel",
      channelId: { __rl: true, mode: "id", value: expr("{{ $json.channel_id }}") },
      messageType: "block", blocksUi: expr("{{ $json.blocks_json }}"), text: expr("{{ $json.text }}"),
      otherOptions: { includeLinkToWorkflow: false },
    }, { webhookId: "opsflow-followup-alert-slack", credentials: CRED.slack, ...CONTINUE }),
    code("Code - 기록 SQL 구성", f + "code-record-sql.js"),
    sql("Postgres - 발송 기록 저장", expr("{{ $json.sql }}")),
  ], { also: [manual()], no: { "If - AI 분석할 이슈 있음": "Code - 알림 대상 계산", "If - 보낼 메시지 있음": "Code - 기록 SQL 구성" } });
}
{
  const f = "opsflow-followup-checkpoint/";
  flow("opsflow-followup-checkpoint", ["opsflow", "followup"], "업무 중 확인(영업일 14:00)", [
    cron("Schedule - 평일 14시", "0 14 * * 1-5"),
    sql("Postgres - 알림 설정 읽기", sqlFile(f + "check-settings.sql")),
    bool("If - 확인 켜짐", "{{ $json.check_enabled }}"),
    openIssues("names,changelog"),
    ...judge(),
    code("Code - 확인 대상 계산", f + "code-check-targets.js"),
    filled("If - 보낼 메시지 있음", "{{ $json.channel_id }}"),
    http("Slack - 확인 답글 전송", "POST", "https://slack.com/api/chat.postMessage", "slack", { body: expr("{{ JSON.stringify($json.slack_body) }}") }, CONTINUE),
    code("Code - 확인 기록 SQL 구성", f + "code-check-record-sql.js"),
    sql("Postgres - 확인 기록 저장", expr("{{ $json.sql }}")),
  ], { also: [manual()], no: { "If - AI 분석할 이슈 있음": "Code - 확인 대상 계산", "If - 보낼 메시지 있음": "Code - 확인 기록 SQL 구성" } });
}
{
  const f = "opsflow-similar-card/", end = "Code - 카드 저장 SQL";
  flow("opsflow-similar-card", ["opsflow", "similar"], "유사 이슈용 AI 카드(30분마다)", [
    every("Schedule - 30분마다", 30),
    sql("Postgres - 카드 설정 읽기", sqlFile(f + "card-settings.sql")),
    bool("If - 기능 켜짐", "{{ $json.similar_enabled }}"),
    code("Code - 카드 검색 조건", f + "code-card-search.js"),
    http("Jira - 바뀐 이슈 검색", "POST", `${API}/search/jql`, "jira", {
      body: expr(`{{ JSON.stringify({ jql: 'project = <JIRA_PROJECT_KEY> AND updated >= "' + $json.since_jql + '" ORDER BY updated ASC', fields: ['*all'], expand: 'names', maxResults: 50 }) }}`),
    }),
    code("Code - 카드 후보 정리", f + "code-card-candidates.js"),
    hasWork("If - 바뀐 이슈 있음"),
    http("Jira - 댓글 조회", "GET", expr(`${API}/issue/{{ $json.issue_key }}/comment?orderBy=-created&maxResults=100`), "jira", { options: batch(10) }, CONTINUE),
    code("Code - 카드 요청 구성", f + "code-card-request.js"),
    hasWork("If - 만들 카드 있음"),
    ask("OCI GenAI - 카드 요약"),
    code("Code - 카드 결과 정리", f + "code-card-result.js"),
    hasWork("If - 저장할 카드 있음"),
    embed("OCI GenAI - 카드 임베딩"),
    code(end, f + "code-card-sql.js"),
    sql("Postgres - 카드 저장", expr("{{ $json.sql }}")),
  ], { also: [manual()], no: { "If - 바뀐 이슈 있음": end, "If - 만들 카드 있음": end, "If - 저장할 카드 있음": end } });
}
{
  const f = "opsflow-similar-suggest/", end = "Code - 댓글 구성";
  flow("opsflow-similar-suggest", ["opsflow", "similar"], "유사 이슈 제안(10분마다)", [
    every("Schedule - 10분마다", 10),
    sql("Postgres - 제안 설정 읽기", sqlFile(f + "suggest-settings.sql")),
    bool("If - 기능 켜짐", "{{ $json.similar_enabled }}"),
    http("Jira - 신규 이슈 검색", "POST", `${API}/search/jql`, "jira", {
      body: JSON.stringify({ jql: "project = <JIRA_PROJECT_KEY> AND created >= -1d AND statusCategory != Done ORDER BY created ASC", fields: ["*all"], expand: "names", maxResults: 20 }, null, 2),
    }),
    code("Code - 제안 대상 고르기", f + "code-suggest-select.js"),
    hasWork("If - 제안 대상 있음"),
    ask("OCI GenAI - 신규 이슈 분석"),
    code("Code - 신규 이슈 정리", f + "code-suggest-query.js"),
    hasWork("If - 정리된 이슈 있음"),
    embed("OCI GenAI - 질의 임베딩"),
    code("Code - 후보 검색 SQL", f + "code-suggest-search-sql.js"),
    hasWork("If - 검색할 이슈 있음"),
    sql("Postgres - 후보 검색", expr("{{ $json.sql }}"), null, ALWAYS),
    code("Code - 1차 비교 요청", f + "code-suggest-compare.js"),
    hasWork("If - 비교할 후보 있음"),
    ask("OCI GenAI - 1차 비교"),
    code("Code - 1차 결과 정리", f + "code-suggest-pick.js"),
    hasWork("If - 확인할 후보 있음"),
    http("Jira - 후보 원본 조회", "GET", expr(`${API}/issue/{{ $json.cand_key }}?fields=summary,description,status,resolutiondate,comment`), "jira", {}, CONTINUE),
    code("Code - 2차 확인 요청", f + "code-suggest-verify.js"),
    ask("OCI GenAI - 2차 확인"),
    code(end, f + "code-suggest-comment.js"),
    hasWork("If - 댓글 남김"),
    http("Jira - 제안 댓글 등록", "POST", expr(`${API}/issue/{{ $json.issue_key }}/comment`), "jira",
      { body: expr("{{ JSON.stringify($json.comment_body) }}"), options: batch(5) }, CONTINUE),
    code("Code - 기록 SQL", f + "code-suggest-record-sql.js"),
    sql("Postgres - 처리 결과 기록", expr("{{ $json.sql }}")),
  ], {
    also: [manual()],
    no: {
      "If - 제안 대상 있음": end, "If - 정리된 이슈 있음": end, "If - 검색할 이슈 있음": end,
      "If - 비교할 후보 있음": end, "If - 확인할 후보 있음": end, "If - 댓글 남김": "Code - 기록 SQL",
    },
  });
}

// ---- workflow.json ----
function build({ name, main, also, no, err }) {
  const nodes = [], connections = {};
  const add = (n, x, y) => { nodes.push({ id: `${name}-${nodes.length + 1}`, ...n, position: [x, y] }); return n.name; };
  const link = (from, out, to) => {
    const c = connections[from] ??= { main: [] };
    while (c.main.length <= out) c.main.push([]);
    c.main[out].push({ node: to, type: "main", index: 0 });
  };
  main.forEach((n, i) => add(n, i * 220, 0));
  main.slice(1).forEach((n, i) => link(main[i].name, 0, n.name));
  also.forEach((n, i) => { add(n, 0, 180 * (i + 1)); link(n.name, 0, main[1].name); });
  for (const [from, to] of [...Object.entries(no), ...Object.entries(err)]) {
    const x = main.findIndex(n => n.name === from);
    if (x < 0) throw new Error(`${name}: ${from} 노드가 없습니다`);
    link(from, 1, typeof to === "string" ? to : add(to, (x + 1) * 220, 200));
  }
  const names = new Set(nodes.map(n => n.name));
  if (names.size !== nodes.length) throw new Error(`${name}: 노드 이름이 겹칩니다`);
  // Code가 $("이름")으로 읽는 노드가 실제로 있는지 본다.
  for (const n of nodes) for (const m of JSON.stringify(n.parameters).matchAll(/\$\((?:\\"|')([^"'\\]+)(?:\\"|')\)/g)) {
    if (!names.has(m[1])) throw new Error(`${name}: ${n.name}가 읽는 「${m[1]}」 노드가 없습니다`);
  }
  return { name, nodes, connections, settings: { executionOrder: "v1", timezone: "Asia/Seoul" }, pinData: {}, active: false };
}

const out = new Map();
const pack = FLOWS.map(f => {
  const wf = build(f);
  out.set(`${f.name}/workflow.json`, JSON.stringify(wf, null, 2) + "\n");
  return { name: f.name, tags: f.tags, desc: f.desc, workflow: wf };
});
// </script>와 섞이지 않게 <는 모두 \u003c로 넣는다.
const data = JSON.stringify(pack).replace(/</g, "\\u003c");
out.set("setup.html", read("setup.template.html").replace("/*WORKFLOWS*/[]", () => data));

const check = process.argv.includes("--check");
let stale = 0;
for (const [f, text] of out) {
  const p = path.join(DIR, f);
  if (fs.existsSync(p) && fs.readFileSync(p, "utf8") === text) continue;
  stale++;
  console.log((check ? "다름: " : "만듦: ") + f);
  if (!check) fs.writeFileSync(p, text);
}
if (check && stale) { console.log("node workflows/build.js를 실행해 다시 만드세요."); process.exit(1); }
if (!stale) console.log("모두 최신입니다.");
