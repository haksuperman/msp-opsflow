// OpsFlow 업무 중 확인 구성 (n8n Code 노드 "Code - 확인 대상 계산", Run Once for All Items)
// 워크플로: opsflow-followup-checkpoint (영업일 14:00 KST 하루 한 번, 아침 브리핑 뒤 방치된 이슈 확인)
// 입력: Postgres - AI 분석 저장 또는 If - AI 분석할 이슈 있음의 false 쪽. 데이터는 노드 이름으로 읽습니다.
// 멘션: 답글 맨 위에 alert_route의 고객사 정 담당(owner_slack_user)과 부 담당(backup_slack_user)을 한 번
// 출력: 보낼 고객사마다 item 하나 { channel_id, option_id, customer_name, slack_body, records, run },
//       보낼 것이 없으면 { skip: true, run } 하나
// 조건(요구사항 AI-07, AI-09, AI-14~19). 업무 시간은 영업일 09:00~18:00 KST, 1영업일 = 9시간.
//  - unassigned_2h:   담당자 없이 생성 후 업무 시간 2시간
//  - no_first_record: 담당자 지정(변경 이력의 마지막 지정 시각) 후 업무 시간 4시간째 댓글 없음
//  - record_gap:      마지막 댓글 후 MSP 차례·판단 어려움 1영업일, 고객 회신 대기·Oracle 대기 2영업일
//                     AI가 읽은 예정일(작업 날짜, 약속)이 남았으면 '기록 없음' 대신 '예정일 대기 중'으로 안내(AI-21).
//                     같은 시간 기준을 넘으면 대기 중이라고 한 번(basis 'waiting:날짜|마지막 댓글'), 예정일 3영업일 전(basis 'planned3:날짜')과
//                     직전 영업일(basis 'planned:날짜')에 한 번씩 미리 알림. 그날 실행이 빠지면 다음 실행에서 알림
//  - promise_overdue: AI가 읽은 약속 기한이 지났고 그 뒤 댓글 없음
//  - done_candidate:  AI가 완료 처리 가능으로 판단했는데 이슈가 열려 있음
// 같은 이슈·조건·기준(생성, 지정, 마지막 댓글, 약속 기한)은 alert_sent에 있으면 다시 보내지 않습니다.
// 댓글 수와 마지막 댓글 시각은 AI 분석(ai_issue_insight)에서 읽으므로, 판단이 최신이 아닌 이슈는
// 댓글 기준 조건을 건너뛰고 run.unknown에 남깁니다.
const MAX_LINES = 10;
const PLANNED_EARLY_DAYS = 3; // 예정일을 처음 미리 알리는 때(영업일). 직전 영업일에는 항상 한 번 더 알림
const HOURS = { unassigned_2h: 2, no_first_record: 4, record_gap_us: 9, record_gap_wait: 18 };

const setting = $('Postgres - 알림 설정 읽기').first().json;
const routes = new Map((setting.routes || []).map(r => [String(r.option_id), r]));
const holidays = new Set(setting.holidays || []);
const briefings = setting.briefings || {};
const sentKeys = new Set(setting.sent || []);
const site = String(setting.jira_site_url || '').replace(/\/+$/, '');
if (!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/.test(site)) {
  throw new Error('alert_setting.jira_site_url이 비어 있거나 형식이 다릅니다. 예: https://회사.atlassian.net');
}

const pages = $('Jira - 후보 검색').all().map(i => i.json);
const issues = pages.flatMap(p => p.issues || []);
const names = Object.assign({}, ...pages.map(p => p.names || {}));
const customerFieldId = Object.keys(names).find(id => names[id] === '고객사');
if (!customerFieldId) {
  throw new Error('Jira 검색 결과에서 "고객사" 필드를 찾지 못했습니다. Jira - 후보 검색 노드 Body의 "expand"에 names가 있는지 확인하세요.');
}

// AI 판단: 저장된 판단 + 이번 실행에서 새로 읽은 판단
const executed = name => {
  try { return $(name).isExecuted !== false && $(name).all().length > 0; } catch (e) { return false; }
};
const insights = new Map();
if (setting.ai_enabled === true) {
  if (executed('Postgres - AI 분석 캐시 읽기')) {
    for (const r of $('Postgres - AI 분석 캐시 읽기').all().map(i => i.json)) {
      if (r.issue_key) insights.set(String(r.issue_key), r);
    }
  }
  if (executed('Code - AI 결과 정리')) {
    for (const r of $('Code - AI 결과 정리').first().json.fresh || []) insights.set(r.issue_key, r);
  }
}

// 시간 계산(KST)
const H = 3600 * 1000;
const toDate = s => (s instanceof Date ? s : new Date(String(s).replace(/([+-]\d{2})(\d{2})$/, '$1:$2')));
const kstDay = d => new Date(d.getTime() + 9 * H).toISOString().slice(0, 10);
const nextDay = day => {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const isBusinessDay = day => {
  const wd = new Date(day + 'T00:00:00Z').getUTCDay();
  return wd !== 0 && wd !== 6 && !holidays.has(day);
};
// day보다 n영업일 앞선 날
const businessDayBefore = (day, n) => {
  const d = new Date(day + 'T00:00:00Z');
  for (let i = 0; i < n; i++) {
    do d.setUTCDate(d.getUTCDate() - 1); while (!isBusinessDay(d.toISOString().slice(0, 10)));
  }
  return d.toISOString().slice(0, 10);
};
// from부터 to까지 업무 시간(영업일 09:00~18:00 KST) 합계, 시간 단위
const businessHours = (from, to) => {
  if (!(from < to)) return 0;
  let total = 0;
  const last = kstDay(to);
  let day = kstDay(from);
  for (let i = 0; i < 400 && day <= last; i++, day = nextDay(day)) {
    if (!isBusinessDay(day)) continue;
    const open = new Date(day + 'T09:00:00+09:00');
    const close = new Date(day + 'T18:00:00+09:00');
    const s = Math.max(open.getTime(), from.getTime());
    const e = Math.min(close.getTime(), to.getTime());
    if (e > s) total += (e - s) / H;
  }
  return total;
};
const iso = d => d.toISOString();
const md = d => { const k = new Date(d.getTime() + 9 * H).toISOString(); return `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))} ${k.slice(11, 16)}`; };
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const now = new Date();
const today = kstDay(now);
const nowKstDate = new Date(now.getTime() + 9 * H);
const nowKst = nowKstDate.toISOString().slice(11, 16);
const weekday = '일월화수목금토'[nowKstDate.getUTCDay()];
const run = { kind: 'checkpoint', today, at: nowKst, candidates: 0, already_sent: 0, unknown: [], deferred: 0 };

if (!isBusinessDay(today)) {
  return [{ json: { skip: true, reason: 'not_business_day', run } }];
}

// 담당자가 마지막으로 지정된 시각. 변경 이력에 지정 기록이 없고 이력이 모두 왔으면 생성 때 지정된 것으로 봄
// Jira 검색의 changelog는 이슈마다 최근 이력 일부만 줄 수 있어, 잘렸는데 지정 기록이 없으면 알 수 없음(null)
const assignedAt = issue => {
  const cl = issue.changelog;
  if (!cl || !Array.isArray(cl.histories)) return null;
  let best = null;
  for (const h of cl.histories) {
    for (const it of h.items || []) {
      if ((it.fieldId || it.field) === 'assignee' && it.to) {
        const d = toDate(h.created);
        if (!isNaN(d) && (!best || d > best)) best = d;
      }
    }
  }
  if (best) return best;
  const total = Number.isFinite(cl.total) ? cl.total : cl.histories.length;
  return total <= cl.histories.length ? toDate(issue.fields.created) : null;
};

const RULES = {
  unassigned_2h: { order: 1 },
  no_first_record: { order: 2 },
  promise_overdue: { order: 3 },
  record_gap: { order: 4 },
  done_candidate: { order: 5 },
};
// 이슈 아래 줄 앞 표시: 사유는 💬, 다음 조치는 👉🏻(밝은 피부색). 앞의 넓은 공백(em space) 한 칸이 들여쓰기
// (Slack이 줄 앞의 일반 공백을 지울 수 있어 em space 사용)
const REASON_MARK = '\u2003💬';
const ACTION_MARK = '\u2003👉🏻';
const TURN_LABEL = { us: 'MSP 차례', unclear: '판단 어려움', customer: '고객 회신 대기', oracle: 'Oracle 대기' };
// 사유 문장(줄글). 업무 시간 9시간 미만은 시간, 이상은 영업일로 씀
const TURN_PHRASE = { us: 'MSP가 할 차례인데', unclear: '진행 상황을 판단하기 어려운데', customer: '고객 회신을 기다리는 중인데', oracle: 'Oracle 답을 기다리는 중인데' };
const span = h => (h < 9 ? `업무 시간 ${Math.floor(h)}시간` : `${Math.floor(h / 9)}영업일`);

const byCustomer = new Map();
for (const issue of issues) {
  const f = issue.fields || {};
  const customer = f[customerFieldId];
  const optionId = customer && customer.id != null ? String(customer.id) : null;
  const route = optionId ? routes.get(optionId) : undefined;
  if (!route) continue; // 경로 없는 고객사는 확인하지 않음

  const ins = insights.get(issue.key);
  const valid = ins && String(ins.issue_updated) === String(f.updated) && Number.isInteger(ins.comment_count) ? ins : null;
  const lastComment = valid && valid.last_comment_at ? toDate(valid.last_comment_at) : null;
  const hits = [];

  if (!f.assignee) {
    const created = toDate(f.created);
    const h = businessHours(created, now);
    if (h >= HOURS.unassigned_2h) hits.push({ rule: 'unassigned_2h', basis: iso(created), reason: `담당자가 ${span(h)}째 배정되지 않았어요.`, hours: h });
  } else if (valid && valid.comment_count === 0) {
    const at = assignedAt(issue);
    if (!at) run.unknown.push({ issue_key: issue.key, why: 'assignment_time' });
    else {
      const h = businessHours(at, now);
      if (h >= HOURS.no_first_record) hits.push({ rule: 'no_first_record', basis: iso(at), reason: `담당자가 배정된 뒤 ${span(h)}이 지났는데 아직 기록이 없어요.`, hours: h });
    }
  }
  if (!valid) {
    if (setting.ai_enabled === true) run.unknown.push({ issue_key: issue.key, why: 'no_current_ai_judgement' });
  } else {
    if (valid.promise_due) {
      const due = toDate(valid.promise_due);
      if (!isNaN(due) && due < now && (!lastComment || lastComment < due)) {
        const what = valid.promise_text ? `(${String(valid.promise_text).slice(0, 30)})` : '';
        hits.push({ rule: 'promise_overdue', basis: iso(due), reason: `${md(due)}까지로 한 약속${what}이 지났는데 그 뒤 기록이 없어요.`, hours: businessHours(due, now) });
      }
    }
    const planned = valid.promise_due && toDate(valid.promise_due) >= now;
    const limit = ['customer', 'oracle'].includes(valid.turn) ? HOURS.record_gap_wait : HOURS.record_gap_us;
    const gap = lastComment && valid.comment_count > 0 && TURN_LABEL[valid.turn] ? businessHours(lastComment, now) : 0;
    if (planned) {
      const due = toDate(valid.promise_due);
      const dueDay = kstDay(due);
      const what = valid.promise_text ? `(${String(valid.promise_text).slice(0, 30)})` : '';
      const when = dueDay === today ? '오늘' : `${Number(dueDay.slice(5, 7))}/${Number(dueDay.slice(8, 10))}`;
      if (today >= businessDayBefore(dueDay, 1)) {
        hits.push({ rule: 'record_gap', basis: `planned:${dueDay}`, reason: `${when} 예정${what}이 다가왔어요. 준비 상황을 확인해 주세요.`, hours: 0 });
      } else if (today >= businessDayBefore(dueDay, PLANNED_EARLY_DAYS)) {
        hits.push({ rule: 'record_gap', basis: `planned3:${dueDay}`, reason: `예정일 대기 중이에요. ${when} 예정${what}이 ${PLANNED_EARLY_DAYS}영업일 안으로 다가왔어요.`, hours: 0 });
      } else if (gap >= limit) {
        hits.push({ rule: 'record_gap', basis: `waiting:${dueDay}|${iso(lastComment)}`, reason: `예정일 대기 중이에요. ${when} 예정${what}이에요.`, hours: gap });
      }
    } else if (gap >= limit) {
      hits.push({ rule: 'record_gap', basis: iso(lastComment), reason: `${TURN_PHRASE[valid.turn]} ${span(gap)}째 기록이 없어요.`, hours: gap });
    }
    if (valid.turn === 'done_candidate') {
      hits.push({ rule: 'done_candidate', basis: lastComment ? iso(lastComment) : String(f.updated), reason: '조치가 끝난 것으로 보여 완료 처리해도 될 것 같아요.', hours: 0 });
    }
  }
  if (!hits.length) continue;
  run.candidates += hits.length;

  const fresh = hits.filter(h => !sentKeys.has(`${issue.key}|${h.rule}|${h.basis}`));
  run.already_sent += hits.length - fresh.length;
  if (!fresh.length) continue;
  fresh.sort((a, b) => RULES[a.rule].order - RULES[b.rule].order);

  if (!byCustomer.has(optionId)) byCustomer.set(optionId, { route, lines: [] });
  byCustomer.get(optionId).lines.push({
    key: issue.key,
    order: RULES[fresh[0].rule].order,
    hours: Math.max(...fresh.map(h => h.hours)),
    // 이슈마다: '이슈 키(링크): 제목', 그 아래 💬 “사유 문장”, AI 판단이 최신이면 👉 다음 조치: …
    url: `${site}/browse/${issue.key}`,
    summary: String(f.summary ?? '').slice(0, 60),
    subs: [
      `${REASON_MARK} “${fresh.map(h => h.reason).join(' ')}”`,
      ...(valid && valid.next_action ? [`${ACTION_MARK} 다음 조치: ${valid.next_action}`] : []),
    ],
    records: fresh.map(h => ({ issue_key: issue.key, rule: h.rule, basis: h.basis })),
  });
}

const out = [];
for (const [optionId, c] of byCustomer) {
  const lines = c.lines.sort((a, b) => a.order - b.order || b.hours - a.hours);
  const shown = lines.slice(0, MAX_LINES);
  run.deferred += lines.length - shown.length;
  const briefing = briefings[optionId];
  // 그날 아침 브리핑이 같은 채널에 있으면 그 스레드에 답글, 없으면 채널에 새 메시지
  const threadTs = briefing && briefing.ts && briefing.channel_id === c.route.channel_id ? String(briefing.ts) : '';
  const title = threadTs
    ? `*${nowKst} 방치 이슈 확인* · ${shown.length}건`
    : `*${esc(c.route.name)} ${today}(${weekday}) ${nowKst} 방치 이슈 확인* · ${shown.length}건 (오늘 아침 브리핑이 없어 채널에 보냅니다)`;
  // 맨 위에 고객사 정·부 담당을 한 번 멘션하고, 그 아래 제목과 이슈 줄
  const owners = [c.route.owner, c.route.backup].filter(u => u && /^[UW][A-Z0-9]{8,}$/.test(u));
  const head = [...(owners.length ? [[...new Set(owners)].map(u => `<@${u}>`).join(', ')] : []), title].join('\n');
  // 이슈 목록은 rich_text 한 블록(아침 브리핑과 같은 방식). mrkdwn의 빈 줄은 Slack이 좁게 줄여서,
  // 이슈 사이에 폭 없는 공백 한 글자만 든 줄을 따로 넣음(아침 브리핑에서 넓게 보인 방식)
  const BLANK_LINE = { type: 'rich_text_section', elements: [{ type: 'text', text: '\u200b' }] };
  const line = (...els) => ({ type: 'rich_text_section', elements: els });
  const elements = [];
  shown.forEach((l, i) => {
    if (i > 0) elements.push(BLANK_LINE);
    elements.push(line({ type: 'link', url: l.url, text: l.key }, { type: 'text', text: `: ${l.summary}` }));
    for (const t of l.subs) elements.push(line({ type: 'text', text: t }));
  });
  if (lines.length > shown.length) {
    elements.push(BLANK_LINE);
    elements.push(line({ type: 'text', text: `외 ${lines.length - shown.length}건은 다음 영업일에 이어서 보냅니다.`, style: { italic: true } }));
  }
  const slackBody = {
    channel: c.route.channel_id,
    text: `[OpsFlow] ${c.route.name} ${nowKst} 방치 이슈 확인 ${shown.length}건`,
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: head } },
      { type: 'rich_text', elements },
    ],
    unfurl_links: false,
    unfurl_media: false,
  };
  if (threadTs) {
    slackBody.thread_ts = threadTs;
    // 정·부 담당이 정해지지 않았으면 채널에도 보여 누군가 보게 함
    if (!owners.length) slackBody.reply_broadcast = true;
  }
  out.push({ json: {
    channel_id: c.route.channel_id,
    option_id: optionId,
    customer_name: c.route.name,
    slack_body: slackBody,
    records: shown.flatMap(l => l.records),
    run,
  } });
}
if (!out.length) out.push({ json: { skip: true, reason: 'nothing_new', run } });
return out;
