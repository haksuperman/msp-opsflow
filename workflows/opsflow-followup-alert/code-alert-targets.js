// OpsFlow 아침 브리핑 구성 (n8n Code 노드 "Code - 알림 대상 계산", Run Once for All Items)
// 입력: Postgres - AI 분석 저장 또는 If - AI 분석할 이슈 있음의 false 쪽. 데이터는 노드 이름으로 읽습니다.
// - ai_enabled = false: 기존 규칙 브리핑(담당자 미배정, 미업데이트 3영업일)만 보냅니다.
// - ai_enabled = true: 경로가 있는 고객사의 열린 이슈 전체를 AI 판단(누구 차례인지)으로 묶어 보냅니다.
//   두 규칙은 각 줄의 표시로 남깁니다. alert_sent에는 지금처럼 규칙에 걸린 건만 기록합니다.
// - 서비스 계정(opsflow-bot)의 후속 댓글(Phase 5I)이 마지막 수정이면, 미업데이트는 그 전 기록 시각부터 셉니다(SG-07).
//   설정 쿼리의 bot_touch가 없으면 지금처럼 Jira 수정 시각만 씁니다.
// - 유사 이슈 제안(Phase 5I)이 재시도까지 모두 실패한 이슈는 직전 브리핑 뒤에 실패한 것만 '유사 이슈 확인 실패'로 표시합니다.
const STALE_BUSINESS_DAYS = 3;
const MAX_LINES = 10;
const LAYOUT = 'list'; // 'list': 묶음마다 굵은 제목과 불릿 목록(기본), 'table': 표 하나에 묶음 줄을 넣은 Slack 표

const setting = $('Postgres - 알림 설정 읽기').first().json;
const aiEnabled = setting.ai_enabled === true;
const routes = new Map((setting.routes || []).map(r => [String(r.option_id), r]));
const holidays = new Set(setting.holidays || []);
const site = String(setting.jira_site_url || '').replace(/\/+$/, '');
if (!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/.test(site)) {
  throw new Error('alert_setting.jira_site_url이 비어 있거나 형식이 다릅니다. 예: https://회사.atlassian.net');
}

// Jira 검색 결과(페이지별 item)를 하나로 모음
const pages = $('Jira - 후보 검색').all().map(i => i.json);
const issues = pages.flatMap(p => p.issues || []);
const names = Object.assign({}, ...pages.map(p => p.names || {}));
const customerFieldId = Object.keys(names).find(id => names[id] === '고객사');
if (!customerFieldId) {
  throw new Error('Jira 검색 결과에서 "고객사" 필드를 찾지 못했습니다. Jira - 후보 검색 노드 Body의 "expand": "names"를 확인하세요.');
}

// AI 판단: 이번 실행에서 새로 읽은 것만 씀(2026-12-20 소유자 결정: 어제 판단은 다시 쓰지 않음)
const executed = name => {
  try { return $(name).isExecuted !== false && $(name).all().length > 0; } catch (e) { return false; }
};
const insights = new Map();
let aiFailed = [];
let aiFresh = 0;
if (aiEnabled) {
  if (executed('Code - AI 결과 정리')) {
    const out = $('Code - AI 결과 정리').first().json;
    for (const r of out.fresh || []) insights.set(r.issue_key, r);
    aiFresh = (out.fresh || []).length;
    aiFailed = out.failed || [];
  }
}

const toDate = s => new Date(String(s).replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
const kstDay = d => new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const isBusinessDay = day => {
  const wd = new Date(day + 'T00:00:00Z').getUTCDay();
  return wd !== 0 && wd !== 6 && !holidays.has(day);
};
// from 다음 날부터 to 당일까지의 영업일 수
const businessDaysBetween = (fromDay, toDay) => {
  let n = 0;
  const d = new Date(fromDay + 'T00:00:00Z');
  const end = new Date(toDay + 'T00:00:00Z');
  while (true) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d > end) break;
    if (isBusinessDay(d.toISOString().slice(0, 10))) n++;
  }
  return n;
};
// bot_touch: { 이슈 키: { at: 후속 댓글을 남긴 시각, prev: 그 이슈의 사람 기록이 마지막으로 바뀐 시각(카드 갱신 시각) } }
const botTouch = setting.bot_touch || {};
const BOT_WINDOW_MS = 5 * 60 * 1000; // 댓글 등록과 기록 사이의 여유. 이보다 뒤에 바뀌었으면 사람이 손댄 것으로 봄
const lastUpdate = (key, f) => {
  const upd = toDate(f.updated);
  const t = botTouch[key];
  const at = t ? new Date(t.at) : null;
  const prev = t && t.prev ? new Date(t.prev) : null;
  if (at && prev && !isNaN(at) && !isNaN(prev) && prev < at && upd.getTime() <= at.getTime() + BOT_WINDOW_MS) {
    return { date: prev, basis: prev.toISOString() };
  }
  return { date: upd, basis: String(f.updated) };
};
// similar_failed: { 이슈 키: 마지막으로 실패한 시각 }. 직전 영업일 9시(KST) 뒤에 실패한 것만 표시해 한 번만 보이게 함
const similarFailed = setting.similar_failed || {};
const prevBriefing = (() => {
  const d = new Date(kstDay(new Date()) + 'T00:00:00Z'); // 오늘 9시 KST = 오늘 0시 UTC
  do { d.setUTCDate(d.getUTCDate() - 1); } while (!isBusinessDay(d.toISOString().slice(0, 10)));
  return d;
})();
const similarFailedSince = key => {
  const at = similarFailed[key] ? new Date(similarFailed[key]) : null;
  return Boolean(at && !isNaN(at) && at > prevBriefing);
};
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const now = new Date();
const today = kstDay(now);
const nowKstDate = new Date(now.getTime() + 9 * 3600 * 1000);
const nowKst = nowKstDate.toISOString().slice(11, 16);
const weekday = '일월화수목금토'[nowKstDate.getUTCDay()];

// AI 판단 묶음(표시 순서대로)
const GROUPS = [
  ['us', 'MSP 차례'],
  ['done_candidate', '완료 처리 가능'],
  ['customer', '고객 회신 대기'],
  ['oracle', 'Oracle 대기'],
  ['unclear', '판단 어려움'],
  ['none', 'AI 판단 없음'],
];
// 묶음 제목 앞 아이콘: 묶음의 뜻을 한눈에(누가 움직일 차례인지)
const GROUP_ICON = {
  'MSP 차례': '🛠️', '완료 처리 가능': '✅', '고객 회신 대기': '⏳', 'Oracle 대기': '🎫',
  '판단 어려움': '❓', 'AI 판단 없음': '⚪', '담당자 미배정': '🙋',
};
const groupIcon = label => GROUP_ICON[label] || (label.startsWith('미업데이트') ? '🕒' : '▪️');

const byCustomer = new Map();
const unmapped = [];
let candidates = 0;
let listed = 0;

for (const issue of issues) {
  const f = issue.fields || {};
  const customer = f[customerFieldId];
  const optionId = customer && customer.id != null ? String(customer.id) : null;
  const lu = lastUpdate(issue.key, f);
  const updatedDay = kstDay(lu.date);
  const idle = businessDaysBetween(updatedDay, today);

  const hits = [];
  if (!f.assignee) hits.push({ rule: 'unassigned', basis: String(f.created) });
  if (idle >= STALE_BUSINESS_DAYS) hits.push({ rule: 'stale_3bd', basis: lu.basis });
  if (hits.length) candidates++;

  const route = optionId ? routes.get(optionId) : undefined;
  if (!route) {
    if (hits.length) unmapped.push({ issue_key: issue.key, rules: hits.map(h => h.rule), customer: customer ? customer.value : null });
    continue;
  }
  if (!aiEnabled && !hits.length) continue;

  if (!byCustomer.has(optionId)) {
    byCustomer.set(optionId, { route, unassigned: [], stale_3bd: [], groups: new Map(GROUPS.map(g => [g[0], []])), records: [] });
  }
  const c = byCustomer.get(optionId);
  for (const h of hits) c.records.push({ issue_key: issue.key, rule: h.rule, basis: h.basis });

  // 한 이슈 = { key, url, summary, tags, status, action }
  const entry = { key: issue.key, url: `${site}/browse/${issue.key}`, summary: String(f.summary ?? ''), tags: [], status: '', action: '', idle };
  if (!f.assignee) entry.tags.push('미배정');
  if (idle >= STALE_BUSINESS_DAYS) entry.tags.push(`${idle}영업일 경과`);
  if (similarFailedSince(issue.key)) entry.tags.push('유사 이슈 확인 실패');
  if (!aiEnabled) {
    // 두 조건에 모두 걸리면 두 묶음에 각각 넣음
    for (const h of hits) c[h.rule].push(entry);
    continue;
  }

  listed++;
  const ins = insights.get(issue.key);
  const valid = ins && String(ins.issue_updated) === String(f.updated);
  // AI가 읽은 지금 상황과 그에 따른 다음 조치를 함께 보여 줌
  if (valid) {
    entry.status = String(ins.status_line || '');
    entry.action = String(ins.next_action || '');
    // 약속일 경과(Phase 5E, AI-07): 기한이 지났고 그 뒤 댓글이 없으면 비고로 표시하고 기록
    // 기록해 두면 업무 중 확인이 같은 약속을 다시 보내지 않습니다.
    if (ins.promise_due) {
      const due = new Date(ins.promise_due);
      const last = ins.last_comment_at ? new Date(ins.last_comment_at) : null;
      if (!isNaN(due) && due < now && (!last || last < due)) {
        entry.tags.push('약속일 경과');
        c.records.push({ issue_key: issue.key, rule: 'promise_overdue', basis: due.toISOString() });
      }
    }
  }
  c.groups.get(valid ? ins.turn : 'none').push(entry);
}

// Slack Block Kit 목록형: 묶음마다 빈 줄과 굵은 제목(section), 불릿 목록(rich_text)
// 이슈 줄(불릿 없음): 이슈 키(링크): 제목 `비고` `비고`. 그 아래 불릿 한 단계 두 줄: 상황:, 조치:
const tx = (text, style) => (style ? { type: 'text', text, style } : { type: 'text', text });
// 이슈 사이 빈 줄: 폭 없는 공백 한 글자만 든 줄(Slack은 줄 앞의 줄바꿈을 지워서 별도 줄로 넣음)
const BLANK_LINE = { type: 'rich_text_section', elements: [{ type: 'text', text: '\u200b' }] };
const issueItem = e => {
  const els = [{ type: 'link', url: e.url, text: e.key }, tx(': ' + e.summary)];
  // 비고는 제목과 섞이지 않게 인라인 코드(회색 배지)로 하나씩 표시
  for (const t of e.tags) els.push(tx('  '), tx(t, { code: true }));
  return { type: 'rich_text_section', elements: els };
};
const labeled = (label, text) => ({ type: 'rich_text_section', elements: [tx(`${label}: ${text}`)] });
const groupBlock = (label, list) => {
  if (!list.length) return [];
  const elements = [];
  const push = (indent, item) => {
    const last = elements[elements.length - 1];
    if (last && last.type === 'rich_text_list' && last.indent === indent) last.elements.push(item);
    else elements.push({ type: 'rich_text_list', style: 'bullet', indent, elements: [item] });
  };
  list.slice(0, MAX_LINES).forEach((e, i) => {
    if (i > 0) elements.push(BLANK_LINE);
    elements.push(issueItem(e));
    if (e.status) push(0, labeled('상황', e.status));
    if (e.action) push(0, labeled('조치', e.action));
  });
  if (list.length > MAX_LINES) {
    elements.push(BLANK_LINE);
    elements.push({ type: 'rich_text_section', elements: [tx(`외 ${list.length - MAX_LINES}건은 Jira에서 확인하세요.`, { italic: true })] });
  }
  return [
    // 묶음마다 구분선, 그 아래 아이콘과 굵은 제목
    { type: 'divider' },
    { type: 'section', text: { type: 'mrkdwn', text: `${groupIcon(label)} *[${esc(label)}] - ${list.length}건*` } },
    { type: 'rich_text', elements },
  ];
};

// 표형: Slack은 메시지 하나에 table 블록을 하나만 받으므로 모든 묶음을 표 하나에 넣고,
// 묶음마다 제목 열에 굵은 `[묶음] - n건` 줄을 먼저 둡니다. 열: 이슈 | 제목 | (현재 상황 | 다음 조치) | 비고
// withAi: AI가 정리한 두 열을 넣을지(AI 꺼짐이면 false). AI 판단 없음 묶음은 두 칸을 '-'로 둡니다.
const BLANK = '\u200b'; // 묶음 제목 줄의 빈 칸(빈 문자열은 거부될 수 있어 폭 없는 공백 사용)
const cellText = text => ({ type: 'raw_text', text: String(text || '-') });
const cellBold = text => ({ type: 'rich_text', elements: [{ type: 'rich_text_section', elements: [tx(text, { bold: true })] }] });
const cellLink = e => ({ type: 'rich_text', elements: [{ type: 'rich_text_section', elements: [{ type: 'link', url: e.url, text: e.key }] }] });
const buildTable = (groups, withAi) => {
  const cols = ['이슈', '제목', ...(withAi ? ['현재 상황', '다음 조치'] : []), '비고'];
  const rows = [cols.map(cellBold)];
  for (const [label, list] of groups) {
    if (!list.length) continue;
    const more = list.length > MAX_LINES ? ` (${MAX_LINES}건만 표시, 나머지는 Jira에서 확인)` : '';
    rows.push([cellText(BLANK), cellBold(`[${label}] - ${list.length}건${more}`), ...cols.slice(2).map(() => cellText(BLANK))]);
    for (const e of list.slice(0, MAX_LINES)) {
      rows.push([cellLink(e), cellText(e.summary), ...(withAi ? [cellText(e.status), cellText(e.action)] : []), cellText(e.tags.join(', '))]);
    }
  }
  if (rows.length === 1) return [];
  return [{ type: 'table', column_settings: [null, { is_wrapped: true }, ...(withAi ? [{ is_wrapped: true }, { is_wrapped: true }] : []), { is_wrapped: true }], rows }];
};
// groups: [[label, list], ...]
const render = (groups, withAi) => (LAYOUT === 'table'
  ? buildTable(groups, withAi)
  : groups.flatMap(([label, list]) => groupBlock(label, list)));

const run = {
  candidates,
  unmapped_count: unmapped.length,
  unmapped,
  today,
  ai: aiEnabled
    ? { enabled: true, listed, fresh: aiFresh, failed: aiFailed.length, failures: aiFailed }
    : { enabled: false },
};
const out = [];
for (const [optionId, c] of byCustomer) {
  const title = `${c.route.name} 미처리 이슈 브리핑`;
  const when = `${today}(${weekday}) ${nowKst} KST`;
  // 제목 옆에 날짜, 그 아래 회색 줄에는 건수만
  const blocks = [{ type: 'header', text: { type: 'plain_text', text: `${title} · ${today}(${weekday})`.slice(0, 150) } }];
  let summary;
  if (!aiEnabled) {
    summary = `담당자 미배정 ${c.unassigned.length}건 · 미업데이트 ${STALE_BUSINESS_DAYS}영업일 경과 ${c.stale_3bd.length}건`;
    blocks.push({ type: 'section', text: { type: 'mrkdwn', text: esc(summary) } });
    blocks.push(...render([['담당자 미배정', c.unassigned], [`미업데이트 ${STALE_BUSINESS_DAYS}영업일 경과`, c.stale_3bd]], false));
  } else {
    const total = [...c.groups.values()].reduce((n, l) => n + l.length, 0);
    const counts = GROUPS.map(([key, label]) => [label, c.groups.get(key).length]).filter(x => x[1]);
    summary = `열린 이슈 ${total}건 · ${counts.map(([label, n]) => `${label} ${n}`).join(' · ')}`;
    blocks.push({ type: 'section', text: { type: 'mrkdwn', text: esc(summary) } });
    blocks.push(...render(GROUPS.map(([key, label]) => [label, c.groups.get(key).sort((a, b) => b.idle - a.idle)]), true));
    if (LAYOUT !== 'table') blocks.push({ type: 'divider' }); // 안내 문구 앞 구분선
    blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `${LAYOUT === 'table' ? '현재 상황과 다음 조치 열은' : '상황과 조치는'} AI가 Jira 기록을 읽고 정리한 내용입니다. 확인한 뒤 Jira에서 직접 처리하세요.` }] });
  }
  out.push({ json: {
    channel_id: c.route.channel_id,
    option_id: optionId, // 업무 중 확인이 이 메시지에 스레드 답글을 달도록 기록 SQL에서 ts와 함께 저장
    customer_name: c.route.name,
    text: `[OpsFlow] ${title} · ${when}`, // 알림·검색용 대체 문구
    blocks_json: JSON.stringify({ blocks }),
    records: c.records,
    run,
  } });
}
if (!out.length) out.push({ json: { skip: true, run } });
return out;
