// Code - 메일 확인 요청 검증 (opsflow-intake-mail-check-api)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: Webhook - 메일 확인 요청 수신 → (이 노드)
// 접수 웹이 메일 파일에서 꺼낸 값만 받는다: 메일 키, 회신 헤더의 Message-ID 목록, 본문 인용 블록.
// 본문과 첨부는 받지 않는다(ML-10). 검증 실패는 ok: false로 돌려주고 다음 If가 400으로 보낸다.
const body = $("Webhook - 메일 확인 요청 수신").first().json.body ?? {};
const str = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
const errors = {};

const message_key = str(body.message_key, 998);
if (message_key.length < 3) errors.message_key = "메일 키가 없습니다.";

const references = (Array.isArray(body.references) ? body.references : [])
  .map(v => str(v, 998)).filter(v => /^<[^<>\s]+>$/.test(v)).slice(0, 50);

const quotes = (Array.isArray(body.quotes) ? body.quotes : []).slice(0, 20).map(q => ({
  sender: str(q?.sender, 320).toLowerCase(),
  sent_minute: str(q?.sent_minute, 40),
  subject_norm: str(q?.subject_norm, 255)
})).filter(q => q.subject_norm && !Number.isNaN(Date.parse(q.sent_minute)));

return [{ json: {
  ok: Object.keys(errors).length === 0, errors,
  message_key,
  references_json: JSON.stringify(references),
  quotes_json: JSON.stringify(quotes),
  reference_count: references.length,
  quote_count: quotes.length
} }];
