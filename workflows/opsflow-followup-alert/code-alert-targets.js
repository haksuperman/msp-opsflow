// OpsFlow 아침 브리핑 구성 (n8n Code 노드 "Code - 알림 대상 계산", Run Once for All Items)
// 입력: Postgres - AI 분석 저장 또는 If - AI 분석할 이슈 있음의 false 쪽. 데이터는 노드 이름으로 읽습니다.
// - ai_enabled = false: 기존 규칙 브리핑(담당자 미배정, 미업데이트 3영업일)만 보냅니다.
// - ai_enabled = true: 경로가 있는 고객사의 열린 이슈 전체를 AI 판단(누구 차례인지)으로 묶어 보냅니다.
//   두 규칙은 각 줄의 표시로 남깁니다. alert_sent에는 지금처럼 규칙에 걸린 건만 기록합니다.
const STALE_BUSINESS_DAYS = 3;
const MAX_LINES = 10;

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

// AI 판단: 저장된 판단 중 Jira updated가 같은 것 + 이번 실행에서 새로 읽은 것
const executed = name => {
  try { return $(name).isExecuted !== false && $(name).all().length > 0; } catch (e) { return false; }
};
const insights = new Map();
let aiFailed = [];
let aiFresh = 0;
if (aiEnabled) {
  if (executed('Postgres - AI 분석 캐시 읽기')) {
    for (const r of $('Postgres - AI 분석 캐시 읽기').all().map(i => i.json)) {
      if (r.issue_key) insights.set(String(r.issue_key), r);
    }
  }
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
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const now = new Date();
const today = kstDay(now);
const nowKstDate = new Date(now.getTime() + 9 * 3600 * 1000);
const nowKst = nowKstDate.toISOString().slice(11, 16);
const weekday = '일월화수목금토'[nowKstDate.getUTCDay()];

// AI 판단 묶음(표시 순서대로)
const GROUPS = [
  ['us', 'MSP 차례', '🔴'],
  ['done_candidate', '완료 처리 가능', '🟢'],
  ['customer', '고객 회신 대기', '🟡'],
  ['oracle', 'Oracle 대기', '🟣'],
  ['unclear', '판단 어려움', '⚪'],
  ['none', 'AI 판단 없음', '▫️'],
];

const byCustomer = new Map();
const unmapped = [];
let candidates = 0;
let listed = 0;

for (const issue of issues) {
  const f = issue.fields || {};
  const customer = f[customerFieldId];
  const optionId = customer && customer.id != null ? String(customer.id) : null;
  const updatedDay = kstDay(toDate(f.updated));
  const idle = businessDaysBetween(updatedDay, today);

  const hits = [];
  if (!f.assignee) hits.push({ rule: 'unassigned', basis: String(f.created) });
  if (idle >= STALE_BUSINESS_DAYS) hits.push({ rule: 'stale_3bd', basis: String(f.updated) });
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

  const link = `<${site}/browse/${issue.key}|${issue.key}>`;
  if (!aiEnabled) {
    // 두 조건에 모두 걸리면 두 구역에 각각 한 줄씩
    const line = `${link} : ${esc(f.summary)}`;
    for (const h of hits) c[h.rule].push(line);
    continue;
  }

  listed++;
  const ins = insights.get(issue.key);
  const valid = ins && String(ins.issue_updated) === String(f.updated);
  // 이슈마다 두 줄: 1) 키·요약·규칙 표시 2) AI 상황 → 다음 조치
  const flags = [];
  if (!f.assignee) flags.push('`미배정`');
  if (idle >= STALE_BUSINESS_DAYS) flags.push(`\`${idle}영업일 업데이트 없음\``);
  let line = `${link}  ${esc(f.summary)}${flags.length ? '  ' + flags.join(' ') : ''}`;
  if (valid) {
    line += `\n\u2003↳ ${esc(ins.status_line)}`;
    if (ins.next_action) line += ` → ${esc(ins.next_action)}`;
  }
  c.groups.get(valid ? ins.turn : 'none').push({ line, idle });
}

const section = (title, list) => {
  if (!list.length) return [];
  const lines = ['', `*[${title}]*`, ...list.slice(0, MAX_LINES).map(line => `- ${line}`)];
  if (list.length > MAX_LINES) lines.push(`- 외 ${list.length - MAX_LINES}건은 Jira에서 확인하세요.`);
  return lines;
};
// AI 묶음: 아이콘 제목, 이슈마다 두 줄, 묶음 사이 빈 줄
const aiSection = (icon, label, list) => {
  if (!list.length) return [];
  const lines = ['', `*${icon} ${label} ${list.length}건*`, ...list.slice(0, MAX_LINES).map(line => `• ${line}`)];
  if (list.length > MAX_LINES) lines.push(`• 외 ${list.length - MAX_LINES}건은 Jira에서 확인하세요.`);
  return lines;
};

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
for (const c of byCustomer.values()) {
  const title = `*[OpsFlow] ${esc(c.route.name)} 미처리 이슈 브리핑* · ${today}(${weekday}) ${nowKst} KST`;
  let body;
  if (!aiEnabled) {
    body = [
      ...section('담당자 미배정', c.unassigned),
      ...section(`미업데이트 ${STALE_BUSINESS_DAYS}영업일 경과`, c.stale_3bd),
    ];
  } else {
    const total = [...c.groups.values()].reduce((n, l) => n + l.length, 0);
    const counts = GROUPS.map(([key, label]) => [label, c.groups.get(key).length]).filter(x => x[1]);
    body = [`열린 이슈 ${total}건 · ${counts.map(([label, n]) => `${label} ${n}`).join(' · ')}`];
    for (const [key, label, icon] of GROUPS) {
      const list = c.groups.get(key).sort((a, b) => b.idle - a.idle).map(x => x.line);
      body.push(...aiSection(icon, label, list));
    }
    body.push('', '_↳ 줄은 AI가 Jira 기록을 읽고 제안한 내용입니다. 확인한 뒤 Jira에서 직접 처리하세요._');
  }
  out.push({ json: {
    channel_id: c.route.channel_id,
    customer_name: c.route.name,
    text: [title, ...body].join('\n'),
    records: c.records,
    run,
  } });
}
if (!out.length) out.push({ json: { skip: true, run } });
return out;
