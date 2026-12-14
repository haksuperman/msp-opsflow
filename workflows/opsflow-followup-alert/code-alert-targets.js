// OpsFlow 후속 알림 대상 계산 (n8n Code 노드, Run Once for All Items)
const STALE_BUSINESS_DAYS = 3;
const MAX_LINES = 10;

const setting = $('Postgres - 알림 설정 읽기').first().json;
const routes = new Map((setting.routes || []).map(r => [String(r.option_id), r]));
const holidays = new Set(setting.holidays || []);
const sentKeys = new Set(setting.sent_keys || []);
const site = String(setting.jira_site_url || '').replace(/\/+$/, '');
if (!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/.test(site)) {
  throw new Error('alert_setting.jira_site_url이 비어 있거나 형식이 다릅니다. 예: https://회사.atlassian.net');
}

// Jira 검색 결과(페이지별 item)를 하나로 모음
const pages = $input.all().map(i => i.json);
const issues = pages.flatMap(p => p.issues || []);
const names = Object.assign({}, ...pages.map(p => p.names || {}));
const customerFieldId = Object.keys(names).find(id => names[id] === '고객사');
if (!customerFieldId) {
  throw new Error('Jira 검색 결과에서 "고객사" 필드를 찾지 못했습니다. Jira - 후보 검색 노드 Body의 "expand": "names"를 확인하세요.');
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

const today = kstDay(new Date());
const byCustomer = new Map();
const unmapped = [];
let candidates = 0;

for (const issue of issues) {
  const f = issue.fields || {};
  const customer = f[customerFieldId];
  const optionId = customer && customer.id != null ? String(customer.id) : null;
  const updatedDay = kstDay(toDate(f.updated));
  const idle = businessDaysBetween(updatedDay, today);

  const hits = [];
  if (!f.assignee) hits.push({ rule: 'unassigned', basis: String(f.created) });
  if (idle >= STALE_BUSINESS_DAYS) hits.push({ rule: 'stale_3bd', basis: String(f.updated) });
  const fresh = hits.filter(h => !sentKeys.has(`${issue.key}|${h.rule}|${h.basis}`));
  if (!fresh.length) continue;
  candidates++;

  const route = optionId ? routes.get(optionId) : undefined;
  if (!route) {
    unmapped.push({ issue_key: issue.key, rules: fresh.map(h => h.rule), customer: customer ? customer.value : null });
    continue;
  }
  if (!byCustomer.has(optionId)) byCustomer.set(optionId, { route, unassigned: [], stale_3bd: [], records: [] });
  const c = byCustomer.get(optionId);
  for (const h of fresh) c.records.push({ issue_key: issue.key, rule: h.rule, basis: h.basis });

  // 한 이슈는 한 줄만: 담당자 없음이 새로 걸리면 그 구역에, 아니면 업데이트 없음 구역에
  const isStale = fresh.some(h => h.rule === 'stale_3bd');
  const link = `<${site}/browse/${issue.key}|${issue.key}> ${esc(f.summary)}`;
  if (fresh.some(h => h.rule === 'unassigned')) {
    c.unassigned.push(link + (isStale ? ` · ${idle}영업일째 업데이트 없음` : ''));
  } else {
    c.stale_3bd.push(`${link} · 담당 ${esc(f.assignee ? f.assignee.displayName : '없음')} · ${idle}영업일째 업데이트 없음`);
  }
}

const section = (title, list) => {
  if (!list.length) return [];
  const lines = [`*${title} ${list.length}건*`, ...list.slice(0, MAX_LINES).map(line => `• ${line}`)];
  if (list.length > MAX_LINES) lines.push(`• 외 ${list.length - MAX_LINES}건은 Jira에서 확인하세요.`);
  return lines;
};

const run = { candidates, unmapped_count: unmapped.length, unmapped, today };
const out = [];
for (const c of byCustomer.values()) {
  const total = c.unassigned.length + c.stale_3bd.length;
  const text = [
    `*[OpsFlow] ${esc(c.route.name)} 후속 확인 필요 ${total}건* (${today} 기준)`,
    ...section('담당자 없음', c.unassigned),
    ...section(`${STALE_BUSINESS_DAYS}영업일 이상 업데이트 없음`, c.stale_3bd),
  ].join('\n');
  out.push({ json: {
    channel_id: c.route.channel_id,
    customer_name: c.route.name,
    text,
    records: c.records,
    run,
  } });
}
if (!out.length) out.push({ json: { skip: true, run } });
return out;
