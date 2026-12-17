// Code - 첨부 파일 꺼내기 (opsflow-intake-attach-api)
// Mode: Run Once for All Items, Language: JavaScript
// 앞 노드: If - 첨부 대상 맞음(true) → (이 노드) → Jira - 첨부 추가
// Postgres 노드를 지나면 파일(binary)이 떨어지므로 Webhook에서 다시 꺼내 이름을 data로 맞춘다.
const v = $("Code - 첨부 요청 검증").first().json;
const file = $("Webhook - 첨부 요청 수신").first().binary[v.binary_key];
return [{ json: { jira_key: v.jira_key, intake_id: v.intake_id, file_name: file.fileName ?? "" }, binary: { data: file } }];
