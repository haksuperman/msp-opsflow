// Code - 카드 검색 조건 (opsflow-similar-card, Run Once for All Items)
// 입력: Jira - 서비스 계정 조회(GET /rest/api/3/myself) 결과 하나
// 출력: { since_jql, bot_account_id }
// JQL의 날짜는 호출한 계정(서비스 계정)의 시간대로 읽히므로, 그 시간대로 'yyyy/MM/dd HH:mm'을 만듭니다.
// 분 단위라 같은 분의 이슈를 다시 읽을 수 있지만, 지문이 같으면 AI를 부르지 않으므로 괜찮습니다.
const setting = $('Postgres - 카드 설정 읽기').first().json;
const me = $input.first().json;
if (!me || !me.accountId) {
  throw new Error('서비스 계정 정보를 읽지 못했습니다. Jira - 서비스 계정 조회 노드의 자격 증명을 확인하세요.');
}
const tz = me.timeZone || 'UTC';

const since = new Date(setting.since);
if (isNaN(since)) throw new Error('similar_card_cursor.since 값을 읽지 못했습니다.');
// 1분 여유를 두고 읽음
const from = new Date(since.getTime() - 60 * 1000);

const parts = Object.fromEntries(
  new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(from).map(p => [p.type, p.value]),
);
const sinceJql = `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute}`;

return [{ json: { since_jql: sinceJql, bot_account_id: String(me.accountId), time_zone: tz } }];
