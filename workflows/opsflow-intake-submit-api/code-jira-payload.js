// Code - Jira 등록 데이터 구성 (opsflow-intake-submit-api)
// Mode: Run Once for All Items, Language: JavaScript
// <JIRA_PROJECT_KEY>, <ISSUE_TYPE_ID>, <CF_*>: 테스트 Jira 값으로 바꾼다. 확인 위치는 docs/phases/phase-3.md 3.2~3.4단계(필드 ID·프로젝트 키·업무 유형 ID)를 참고한다.
// 접수 ID(req.intake_id)는 중복 등록 방지용 내부 꼬리표라 Jira 필드에 넣지 않는다(2026-12-20 소유자 결정).
// 업무 유형은 「작업」 하나만 쓴다. 보고자는 이 요청을 보내는 API 토큰의 계정으로 남는다.
const FIELD = {
  startDate: "<CF_START_DATE>", // 시작일
  contact: "<CF_CONTACT>",      // 고객담당자
  customer: "<CF_CUSTOMER>",    // 고객사
  channel: "<CF_CHANNEL>",      // 소통 채널
  origin: "<CF_ORIGIN>",        // 발생 경로
  // Phase 5C 메일 필드(docs/phases/phase-5c.md 5C.4~5C.5). 아직 만들지 않았으면 자리표시자 그대로 두면 넣지 않는다.
  mailSubject: "<CF_MAIL_SUBJECT>",      // 메일 제목
  mailMessageId: "<CF_MAIL_MESSAGE_ID>", // 메일 Message-ID
  // 참여자(부). 사용자 선택 필드(여러 명 또는 한 명). 자리표시자 그대로 두면 넣지 않는다.
  participants: "<CF_PARTICIPANTS>"
};
const ready = id => /^customfield_\d+$/.test(id);

const raw = $("Jira - 생성 메타데이터 조회").first().json;
const meta = raw.body ?? raw;
const list = meta.fields ?? meta.values ?? [];
const fields = Array.isArray(list) ? list :
  Object.entries(list).map(([key, field]) => ({ key, ...field }));

const req = $("Code - 등록 요청 검증").first().json;
const str = v => String(v ?? "").trim();
const norm = v => str(v).normalize("NFKC").replace(/\s+/g, "").toLowerCase();

function select(id, values) {
  const field = fields.find(f => (f.fieldId ?? f.key) === id);
  if (!field) {
    throw new Error("Jira 필드를 찾지 못했습니다: " + id);
  }
  const wanted = values.map(norm).filter(Boolean);
  const matches = (field.allowedValues ?? [])
    .filter(o => !o.disabled && wanted.includes(norm(o.value)));
  if (matches.length !== 1 || !matches[0].id) {
    throw new Error("Jira 선택지를 하나로 확인하지 못했습니다: " + (field.name ?? id) + " / " + values[0]);
  }
  return { [id]: { id: String(matches[0].id) } };
}

const paragraph = text => ({ type: "paragraph", content: [{ type: "text", text }] });
const bullet = (...content) => ({ type: "listItem", content });
const lines = req.bullets.map(b => b.label + ": " + b.text);
const channelAliases = { "메일": ["이메일", "Email"], "유선": ["전화", "유선 전화"], "OCI-HelpCenter (JSM)": ["OCI-HelpCenter", "JSM"] };
// JSM 요청으로 접수했으면(Phase 5H) 설명 맨 위에 원래 요청을 링크로 남긴다. 주소가 없으면 번호만.
const jsmLine = req.jsm ? [bullet({
  type: "paragraph",
  content: [{ type: "text", text: "OCI-HelpCenter (JSM) 요청: " }, req.jsm.url
    ? { type: "inlineCard", attrs: { url: req.jsm.url } }
    : { type: "text", text: req.jsm.key }]
})] : [];

// Jira 제목은 "[고객사] 제목". 검토자가 이미 같은 머리말을 붙였으면 두 번 붙이지 않는다. Jira 제목 한도는 255자.
const customerTag = "[" + req.customer + "]";
const summary = req.title.startsWith(customerTag) ? req.title.slice(0, 255) : (customerTag + " " + req.title).slice(0, 255);

const payload = {
  project: { key: "<JIRA_PROJECT_KEY>" },
  issuetype: { id: "<ISSUE_TYPE_ID>" },
  summary,
  description: description(),
  [FIELD.startDate]: req.start_date,
  [FIELD.contact]: req.contact,
  ...select(FIELD.customer, [req.customer]),
  ...select(FIELD.origin, [req.origin]),
  ...select(FIELD.channel, [req.source_label, ...(channelAliases[req.source_label] ?? [])]),
  ...(req.assignee_account_id ? { assignee: { accountId: req.assignee_account_id } } : {}),
  ...participantField(),
  ...(req.mail && ready(FIELD.mailSubject) && req.mail.subject ? { [FIELD.mailSubject]: req.mail.subject } : {}),
  ...(req.mail && ready(FIELD.mailMessageId) ? { [FIELD.mailMessageId]: req.mail.message_key.slice(0, 255) } : {})
};

// 설명: 검토한 불릿, 구분선, 원문 순서. 원문은 코드 블록이 아닌 일반 본문이라 Jira에서 표와 사진을 이어 넣을 수 있다.
// Jira는 설명을 ADF JSON 길이로 세어 32,767자까지만 받는다. 넘을 것 같으면 원문만 길이가 짧은 코드 블록으로 넣는다.
function description() {
  const doc = source => ({
    type: "doc",
    version: 1,
    content: [
      { type: "bulletList", content: [...jsmLine, ...lines.map(line => bullet(paragraph(line)))] },
      { type: "rule" },
      ...source
    ]
  });
  const body = doc(sourceBlocks(req.source_text));
  if (JSON.stringify(body).length <= 32000) return body;
  return doc([{ type: "codeBlock", content: [{ type: "text", text: req.source_text }] }]);
}

// 원문 → ADF 블록. 빈 줄은 문단을 나누고 줄바꿈은 그대로 둔다.
// 탭으로 나뉘고 칸 수가 같은 줄이 두 줄 이상 이어지면(엑셀·웹메일 표를 붙여넣은 모양) 표로 바꾼다.
function sourceBlocks(text) {
  const rows = text.replace(/\r\n?/g, "\n").split("\n");
  const cells = row => row.split("\t");
  const blocks = [];
  let para = [];
  const flush = () => {
    if (para.length) {
      blocks.push({ type: "paragraph", content: para.flatMap((t, i) => i ? [{ type: "hardBreak" }, { type: "text", text: t }] : [{ type: "text", text: t }]) });
    }
    para = [];
  };
  for (let i = 0; i < rows.length; i++) {
    if (!rows[i].trim()) { flush(); continue; }
    const n = cells(rows[i]).length;
    let end = i;
    while (n > 1 && end < rows.length && rows[end].trim() && cells(rows[end]).length === n) end++;
    const table = rows.slice(i, end).map(cells);
    // 첫 칸이 모두 비었으면 표가 아니라 탭으로 들여 쓴 글이다.
    if (table.length > 1 && table.some(r => r[0].trim())) {
      flush();
      blocks.push({ type: "table", content: table.map(r => ({
        type: "tableRow",
        content: r.map(c => ({ type: "tableCell", content: [c.trim() ? paragraph(c.trim()) : { type: "paragraph", content: [] }] }))
      })) });
      i = end - 1;
    } else {
      para.push(rows[i]);
    }
  }
  flush();
  return blocks;
}

// 참여자 필드가 여러 명 필드면 배열로, 한 명 필드면 객체로 보낸다.
function participantField() {
  if (!req.participant_account_id || !ready(FIELD.participants)) return {};
  const field = fields.find(f => (f.fieldId ?? f.key) === FIELD.participants);
  if (!field) throw new Error("Jira 필드를 찾지 못했습니다: " + FIELD.participants + " (참여자 필드가 생성 화면에 있는지 확인하세요)");
  const user = { accountId: req.participant_account_id };
  return { [FIELD.participants]: field.schema?.type === "array" ? [user] : user };
}

return [{ json: { fields: payload } }];
