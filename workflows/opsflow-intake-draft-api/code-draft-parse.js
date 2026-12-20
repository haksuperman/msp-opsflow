// Code - 초안 파싱 (opsflow-intake-draft-api)
// Mode: Run Once for All Items, Language: JavaScript
// 재구성(Reconstructed): 원본 노드 코드는 저장소에 기록되지 않았다. 출력 키는 아래 노드들이 실제로 읽는 이름과 같다.
// 출력: submission_id, title, customer_company, customer_contact, start_date, bullet_points[{label, text}]
const res = $("OCI GenAI - 초안 생성").first().json;
const body = res.body ?? res;
const content = String(body.choices?.[0]?.message?.content ?? "").trim();
const text = content.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");

let data;
try {
  data = JSON.parse(text);
} catch (e) {
  throw new Error("AI 응답을 JSON으로 읽지 못했습니다.");
}

const str = v => (typeof v === "string" ? v.trim() : "");
const startDate = /^\d{4}-\d{2}-\d{2}$/.test(str(data.start_date)) ? str(data.start_date) : "";
const bullets = (Array.isArray(data.bullet_points) ? data.bullet_points : [])
  .map(b => ({ label: str(b?.label), text: str(b?.text) }))
  .filter(b => b.label && b.text)
  .slice(0, 4);

return [{
  json: {
    // 2026-12-20부터 접수 웹은 이 값을 쓰지 않고 무작위 꼬리표를 직접 만든다. 옛 화면과 맞추려고 남겨 둔다.
    submission_id: "opsflow-" + $execution.id,
    title: str(data.title),
    customer_company: str(data.customer_company),
    customer_contact: str(data.customer_contact),
    start_date: startDate,
    bullet_points: bullets
  }
}];
