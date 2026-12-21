// Code - 등록 요청 검증 (opsflow-intake-submit-api)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Webhook - 등록 요청 수신 → Jira - 담당자 그룹 조회 → (이 노드)
// 검증 실패는 오류를 던지지 않고 ok: false와 errors로 돌려준다. 다음 If 노드가 400 응답으로 보낸다.
const body = $("Webhook - 등록 요청 수신").first().json.body ?? {};
const str = v => typeof v === "string" ? v.trim() : "";
const errors = {};
const channels = { email: "메일", messaging: "메신저", phone: "유선", jsm: "OCI-HelpCenter (JSM)" };

const intake_id = str(body.intake_id);
if (!/^opsflow-\d+$/.test(intake_id)) errors.intake_id = "접수 ID 형식이 올바르지 않습니다.";
const source_label = channels[str(body.source_channel)] ?? "";
if (!source_label) errors.source_channel = "접수 경로를 선택하세요.";
const source_text = typeof body.source_text === "string" ? body.source_text : "";
if (!source_text.trim()) errors.source_text = "상세 내용이 비어 있습니다.";
else if (source_text.length > 30000) errors.source_text = "상세 내용이 30,000자를 넘습니다. 나눠서 등록하세요.";
const title = str(body.title);
if (!title) errors.title = "제목을 입력하세요.";
else if (title.length > 255) errors.title = "제목은 255자 이하로 입력하세요.";
const contact = str(body.contact);
if (!contact) errors.contact = "고객담당자를 입력하세요.";
const customer = str(body.customer);
if (!customer) errors.customer = "고객사를 선택하세요.";
const origin = str(body.origin);
if (!origin) errors.origin = "발생 경로를 선택하세요.";
const start_date = str(body.start_date);
if (!/^\d{4}-\d{2}-\d{2}$/.test(start_date) || !DateTime.fromISO(start_date).isValid) {
  errors.start_date = "시작일은 YYYY-MM-DD 형식으로 입력하세요.";
}

// 담당자: 빈 문자열은 미배정. 값이 있으면 담당자 그룹의 활성 멤버인지 다시 확인한다.
let assignee_account_id = "";
let assignee_name = "";
if (typeof body.assignee_account_id !== "string") {
  errors.assignee_account_id = "담당자를 고르세요. 아직 정하지 않았으면 「미배정」을 고르세요.";
} else {
  assignee_account_id = body.assignee_account_id.trim();
  if (assignee_account_id) {
    const members = groupMembers();
    const member = members?.find(u => u.accountId === assignee_account_id);
    if (!member) {
      errors.assignee_account_id = "고른 담당자를 Jira에서 배정할 수 없습니다. 담당자를 다시 고르세요.";
    } else {
      assignee_name = member.displayName ?? "";
    }
  }
}

// 참여자(부): 선택 사항. 값이 있으면 같은 그룹의 활성 멤버이고 담당자와 달라야 한다.
let participant_account_id = "";
let participant_name = "";
if (body.participant_account_id !== undefined && typeof body.participant_account_id !== "string") {
  errors.participant_account_id = "고른 참여자를 Jira에 넣을 수 없습니다. 참여자를 다시 고르세요.";
} else {
  participant_account_id = str(body.participant_account_id);
  if (participant_account_id) {
    const member = groupMembers()?.find(u => u.accountId === participant_account_id);
    if (!member) {
      errors.participant_account_id = "고른 참여자를 Jira에 넣을 수 없습니다. 참여자를 다시 고르세요.";
    } else if (participant_account_id === assignee_account_id) {
      errors.participant_account_id = "참여자는 담당자와 다른 사람을 고르세요.";
    } else {
      participant_name = member.displayName ?? "";
    }
  }
}

// 담당자 그룹의 활성 멤버. 조회에 실패하면 null.
function groupMembers() {
    let members = null;
    try {
      const items = $("Jira - 담당자 그룹 조회").all();
      if (!items.some(it => it.json?.error)) {
        members = items.flatMap(it => (it.json.body ?? it.json).values ?? [])
          .filter(u => u && u.accountId && u.active !== false && (u.accountType ?? "atlassian") === "atlassian");
      }
    } catch (e) {
      members = null;
    }
    return members;
}

// 메일 파일로 접수한 경우(Phase 5C)만 mail이 온다. 없으면 기존과 같다.
// message_key는 Message-ID(꺾쇠 포함) 또는 'nomid:'로 시작하는 대체 키(ML-07).
let mail = null;
if (body.mail != null) {
  const m = typeof body.mail === "object" ? body.mail : {};
  const message_key = str(m.message_key);
  const sender = str(m.sender).toLowerCase();
  const sent_at = str(m.sent_at);
  const subject = str(m.subject).slice(0, 255);
  const subject_norm = str(m.subject_norm).slice(0, 255);
  if (!/^(<[^<>\s]+>|nomid:.+)$/.test(message_key) || message_key.length > 998) {
    errors.mail = "메일 정보가 올바르지 않습니다. 메일 파일을 다시 놓아 주세요.";
  } else if (sent_at && Number.isNaN(Date.parse(sent_at))) {
    errors.mail = "메일 보낸 시각이 올바르지 않습니다.";
  } else {
    // 서버 재확인용(ML-03): 회신 헤더의 Message-ID와 본문 인용 블록. 메일 확인 API와 같은 규칙으로 거른다.
    const references = (Array.isArray(m.references) ? m.references : [])
      .map(v => str(v).slice(0, 998)).filter(v => /^<[^<>\s]+>$/.test(v)).slice(0, 50);
    const quotes = (Array.isArray(m.quotes) ? m.quotes : []).slice(0, 20).map(q => ({
      sender: str(q?.sender).slice(0, 320).toLowerCase(),
      sent_minute: str(q?.sent_minute).slice(0, 40),
      subject_norm: str(q?.subject_norm).slice(0, 255)
    })).filter(q => q.subject_norm && !Number.isNaN(Date.parse(q.sent_minute)));
    // split: 등록된 메일과 같은 메일이지만, 사람이 별개의 이슈 등록 건임을 확인하고 같은 고객사로 보낸 경우.
    // 이 건은 메일 중복 확인과 기록(2C/2J)에서 빼고 일반 접수처럼 등록한다. 같은 초안을 두 번 등록하는 것은 접수 ID가 막는다.
    const split = m.split === true;
    mail = { message_key, sender, sent_at, subject, subject_norm, references, quotes, split };
  }
}

// JSM 요청 번호로 접수한 경우(Phase 5H)만 jsm이 온다. 접수 경로가 JSM이면 반드시 있어야 한다.
// key는 JSM 요청 번호(예: HELP-123), url은 그 요청의 Jira 주소(설정 화면의 Jira 주소가 없으면 빈 값).
let jsm = null;
const isJsm = str(body.source_channel) === "jsm";
if (body.jsm != null || isJsm) {
  const j = body.jsm && typeof body.jsm === "object" ? body.jsm : {};
  const key = str(j.key).toUpperCase();
  const url = str(j.url);
  if (!isJsm) {
    errors.jsm = "JSM 요청은 접수 경로를 OCI-HelpCenter (JSM)으로 골라야 합니다.";
  } else if (!/^[A-Z][A-Z0-9_]{0,9}-[1-9][0-9]{0,8}$/.test(key)) {
    errors.jsm = "JSM 요청 번호가 없습니다. 요청 번호를 넣고 「불러오기」를 다시 누르세요.";
  } else if (url && !/^https:\/\/[a-z0-9-]+\.atlassian\.net\/browse\/[A-Z][A-Z0-9_]{0,9}-[1-9][0-9]{0,8}$/.test(url)) {
    errors.jsm = "JSM 요청 주소가 올바르지 않습니다. 「불러오기」를 다시 누르세요.";
  } else if (url && !url.endsWith("/browse/" + key)) {
    errors.jsm = "JSM 요청 번호와 주소가 맞지 않습니다. 「불러오기」를 다시 누르세요.";
  } else if (mail) {
    errors.jsm = "메일 파일과 JSM 요청을 함께 등록할 수 없습니다.";
  } else {
    jsm = { key, url };
  }
}

const labelRule = /^[가-힣A-Za-z0-9][가-힣A-Za-z0-9 ·/()\-]{0,23}$/;
const reserved = new Set(["제목", "고객사", "고객담당자", "시작일", "발생경로", "본문"]);
const seen = new Set();
const bullets = [];
const input = Array.isArray(body.bullets) ? body.bullets : [];
if (input.length < 1 || input.length > 4) {
  errors.bullets = "요약 불릿은 1~4개여야 합니다.";
} else {
  input.forEach((b, i) => {
    const label = str(b?.label);
    const text = str(b?.text).replace(/\s+/g, " ").replace(/\.$/, "");
    const key = label.replace(/\s+/g, "").toLowerCase();
    if (!labelRule.test(label) || reserved.has(key) || seen.has(key)) {
      errors["bullets." + i + ".label"] = "불릿 이름이 비었거나 중복이거나 사용할 수 없는 이름입니다.";
    } else if (!text) {
      errors["bullets." + i + ".text"] = "불릿 내용을 입력하세요.";
    }
    seen.add(key);
    bullets.push({ label, text });
  });
}

// 메일 중복 확인(2C/2J)에 넘길 메일. 별개 건이면 넘기지 않는다(Jira의 메일 제목·Message-ID 필드는 그대로 채운다).
const guardMail = mail && !mail.split ? mail : null;

return [{ json: {
  ok: Object.keys(errors).length === 0, errors,
  intake_id, source_label, source_text, title, contact, customer, origin, start_date, bullets,
  assignee_account_id, assignee_name,
  participant_account_id, participant_name,
  mail,
  jsm,
  // Postgres - 접수 ID 선점의 Query Parameters에 그대로 쓴다. 메일이 없거나 별개 건(split)이면 빈 값.
  mail_message_key: guardMail?.message_key ?? "",
  mail_sender: guardMail?.sender ?? "",
  mail_sent_at: guardMail?.sent_at ?? "",
  mail_subject_norm: guardMail?.subject_norm ?? "",
  mail_references_json: JSON.stringify(guardMail?.references ?? []),
  mail_quotes_json: JSON.stringify(guardMail?.quotes ?? []),
  // Phase 5H 접수 ID 선점(2J)의 9번째 값. JSM이 아니면 빈 값.
  jsm_key: jsm?.key ?? ""
} }];
