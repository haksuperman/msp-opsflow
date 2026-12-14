// Code - 등록 요청 검증 (opsflow-intake-submit-api)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Webhook - 등록 요청 수신 → Jira - 담당자 그룹 조회 → (이 노드)
// 검증 실패는 오류를 던지지 않고 ok: false와 errors로 돌려준다. 다음 If 노드가 400 응답으로 보낸다.
const body = $("Webhook - 등록 요청 수신").first().json.body ?? {};
const str = v => typeof v === "string" ? v.trim() : "";
const errors = {};
const channels = { email: "메일", messaging: "메신저", phone: "유선" };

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
    const member = members?.find(u => u.accountId === assignee_account_id);
    if (!member) {
      errors.assignee_account_id = "고른 담당자를 Jira에서 배정할 수 없습니다. 담당자를 다시 고르세요.";
    } else {
      assignee_name = member.displayName ?? "";
    }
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

return [{ json: {
  ok: Object.keys(errors).length === 0, errors,
  intake_id, source_label, source_text, title, contact, customer, origin, start_date, bullets,
  assignee_account_id, assignee_name
} }];
