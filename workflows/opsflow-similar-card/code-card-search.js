// Code - 카드 검색 조건 (opsflow-similar-card, Run Once for All Items)
// 입력: Postgres - 카드 설정 읽기 결과 하나(If - 기능 켜짐의 true 쪽)
// 출력: { since_jql, bot_account_id }
// JQL 날짜는 상대 시간(-NNNm)으로 씁니다. 절대 날짜는 호출한 계정의 시간대로 읽히는데,
// 서비스 계정 토큰으로는 그 시간대를 읽을 수 없기 때문입니다(2026-12-21).
// 1분 여유를 두고 읽어 같은 이슈를 다시 읽을 수 있지만, 지문이 같으면 AI를 부르지 않으므로 괜찮습니다.
const setting = $input.first().json;
const botId = String(setting.jira_bot_account_id || '');
if (!botId) {
  throw new Error('alert_setting.jira_bot_account_id가 비어 있습니다. Phase 5I 가이드 5I.3에서 서비스 계정 ID를 넣으세요.');
}
const since = new Date(setting.since);
if (isNaN(since)) throw new Error('similar_card_cursor.since 값을 읽지 못했습니다.');
const now = new Date(setting.db_now || Date.now());
const minutes = Math.max(1, Math.ceil((now.getTime() - since.getTime()) / 60000) + 1);
// 첫 실행(백필)처럼 아주 오래전이면 10년(520주)으로 줄임
const sinceJql = minutes > 520 * 7 * 24 * 60 ? '-520w' : `-${minutes}m`;

return [{ json: { since_jql: sinceJql, bot_account_id: botId } }];
