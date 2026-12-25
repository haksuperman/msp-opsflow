// Code - 댓글 구성 (opsflow-similar-suggest, Run Once for All Items)
// 입력: OCI GenAI - 2차 확인 결과(On Error: Continue), 또는 앞의 If 노드들의 false 쪽(건너뜀)
// 출력:
//  - 댓글 쓰기가 켜져 있고 남길 댓글이 있으면: 댓글마다 { kind, issue_key, comment_body, ... }. 첫 항목에 run(처리 결과)
//  - 아니면: { skip: true, write, run, preview } 하나. 댓글 쓰기가 꺼져 있을 때는 preview에서 댓글 내용을 확인합니다(dry run).
// 약함(weak)으로 다시 매겨진 후보는 빼고, 최대 3건을 보여 줍니다(1차는 5건까지 넓게 고름).
// 근거는 AI가 쓴 한 문장(예: 둘 다 버킷 백업 설정 요청)으로 보여 주고, 없으면 같은 항목 이름을 씁니다.
// 같은 고객사 사례와 다른 고객사 사례로 나눠 보여 줍니다.
// 사례마다 '이슈 키 : [고객사] 제목'으로 쓰고, 다른 고객사 사례는 고객사별로 '다른 고객사 사례 (고객사)' 아래에 묶습니다(2026-12-25 결정).
// 제목과 고객사 이름은 AI가 아니라 Jira 원본에서 코드가 가져옵니다.
// Jira 링크 주소는 AI가 아니라 코드가 alert_setting.jira_site_url로 만듭니다.
const MAX_FOLLOWUPS = 10;
const MAX_SHOWN = 3;
const GRADES = ['same', 'related'];
const GRADE_LABEL = { same: '같은 문제', related: '참고할 만함' };
const FIELD_LABEL = { target: '대상', purpose: '작업 목적', symptom: '증상', error: '오류 코드', trigger: '계기', type: '요청 종류' };
const ran = name => { try { return $(name).isExecuted; } catch (e) { return false; } };

const setting = $('Postgres - 제안 설정 읽기').first().json;
const write = setting.similar_comment_enabled === true;
const site = String(setting.jira_site_url || '').replace(/\/+$/, '');
if (!/^https:\/\/[^\s/]+$/.test(site)) {
  throw new Error('alert_setting.jira_site_url이 비어 있거나 https://로 시작하지 않습니다.');
}
const KEY = /^[A-Z][A-Z0-9_]{0,9}-[1-9][0-9]{0,8}$/;
const link = key => {
  if (!KEY.test(String(key))) throw new Error(`이슈 키 형식이 맞지 않습니다: ${key}`);
  return `${site}/browse/${key}`;
};
const kstDate = iso => {
  const d = new Date(iso);
  return isNaN(d) ? '' : new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
};
const clean = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');

// 앞 단계에서 넘어온 실패·유사 없음 목록. 가장 마지막에 실행된 단계의 값이 누적값입니다.
let failed = [];
let noMatch = [];
for (const name of ['Code - 2차 확인 요청', 'Code - 1차 결과 정리', 'Code - 1차 비교 요청', 'Code - 후보 검색 SQL', 'Code - 신규 이슈 정리']) {
  if (!ran(name)) continue;
  const first = $(name).first().json;
  failed = (first.failed || []).slice();
  noMatch = (first.no_match || []).slice();
  break;
}

// ADF 도우미
const txt = (text, opt = {}) => {
  const node = { type: 'text', text: String(text) };
  const marks = [];
  if (opt.strong) marks.push({ type: 'strong' });
  if (opt.href) marks.push({ type: 'link', attrs: { href: opt.href } });
  if (marks.length) node.marks = marks;
  return node;
};
const para = (...nodes) => ({ type: 'paragraph', content: nodes.filter(n => n && n.text !== '') });
const bullets = items => ({ type: 'bulletList', content: items.map(blocks => ({ type: 'listItem', content: blocks })) });
// 미리보기(preview)용 글. 하위 목록은 두 칸 들여 씁니다.
const plainBlock = (b, depth) => {
  if (b.type === 'paragraph') return '  '.repeat(depth) + b.content.map(n => n.text).join('');
  return b.content.map(li => li.content.map((c, k) => (c.type === 'paragraph'
    ? '  '.repeat(depth) + (k === 0 ? '- ' : '  ') + c.content.map(n => n.text).join('')
    : plainBlock(c, depth + 1))).join('\n')).join('\n');
};
const plain = doc => doc.content.map(b => plainBlock(b, 0)).join('\n');

const HEAD = txt('[OpsFlow AI 제안]', { strong: true });
const FOOT = para(txt('OpsFlow가 자동으로 남긴 참고용 댓글이에요. 판단은 원본 이슈를 확인한 뒤 해 주세요.'));

const caseBlocks = c => {
  const state = c.issue_state === 'resolved'
    ? `해결됨${kstDate(c.resolved_at) ? `(${kstDate(c.resolved_at)})` : ''}`
    : '진행 중';
  const why = c.reason || c.matched.map(m => FIELD_LABEL[m]).filter(Boolean).join(', ');
  const lines = [
    // 첫 줄: 이슈 키 : [고객사] 제목
    para(txt(c.issue_key, { href: link(c.issue_key) }),
      txt(c.title ? ` : ${c.customer_name ? `[${c.customer_name}] ` : ''}${c.title}` : '')),
    para(txt(`${state} ${GRADE_LABEL[c.grade]}`)),
    why ? para(txt(`근거: ${why}`)) : null,
    c.symptom ? para(txt(`증상: ${c.symptom}`)) : null,
  ];
  if (c.issue_state === 'resolved') {
    if (c.cause || c.action) {
      if (c.cause) lines.push(para(txt(`당시 원인: ${c.cause}`)));
      if (c.action) lines.push(para(txt(`당시 조치: ${c.action}`)));
    } else {
      lines.push(para(txt('기록된 원인·조치가 없어요. 원본 이슈를 확인해 주세요.')));
    }
  } else {
    lines.push(para(txt(`지금까지 진행: ${c.progress || '기록된 진행 내용이 아직 없어요.'}`)));
  }
  if (c.check_first) lines.push(para(txt(`먼저 확인할 점: ${c.check_first}`)));
  // 첫 줄(이슈 키, 상태, 등급) 아래 항목은 하위 목록으로 둡니다.
  const [head, ...rest] = lines.filter(Boolean);
  return rest.length ? [head, bullets(rest.map(p => [p]))] : [head];
};

const comments = [];
const statuses = [];

// 1) 신규 이슈 제안
if (ran('OCI GenAI - 2차 확인') && ran('Code - 2차 확인 요청')) {
  const reqs = $('Code - 2차 확인 요청').all().map(i => i.json);
  const res = $input.all().map(i => i.json);
  reqs.forEach((q, i) => {
    const r = res[i] || {};
    try {
      if (r.error) {
        const msg = r.error.message || r.error.description || r.error;
        throw new Error('GenAI 호출 실패: ' + String(typeof msg === 'string' ? msg : JSON.stringify(msg)));
      }
      const body = r.body ?? r;
      const content = String(body.choices?.[0]?.message?.content ?? '').trim()
        .replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      let d;
      try { d = JSON.parse(content); } catch (e) { throw new Error('AI 응답을 JSON으로 읽지 못했습니다.'); }
      if (!Array.isArray(d.cases)) throw new Error('AI 응답에 cases가 없습니다.');
      const shown = [];
      for (const v of d.cases) {
        const c = q.cases.find(x => x.id === String(v && v.id));
        if (!c || !GRADES.includes(v.grade) || shown.some(s => s.id === c.id)) continue;
        const matched = (Array.isArray(v.matched) ? v.matched : []).filter(m => FIELD_LABEL[m]);
        const has = k => matched.includes(k);
        // 등급 기준을 코드로 한 번 더 지킵니다. AI가 기준보다 후하게 매긴 경우를 낮추거나 뺍니다.
        // 대상만 같은 것은 통과하지 않습니다. 대상과 작업 목적(또는 증상)이 함께 같거나, 오류 코드가 같아야 합니다.
        // 작업 요청(task)끼리는 작업 목적이 같아야 합니다(같은 버킷이라도 백업과 생성·권한은 다른 작업).
        // same: 위 조건에 더해 오류 코드나 계기 중 하나도 같음.
        const core = has('target') && (has('purpose') || has('symptom'));
        const taskOk = !(c.request_type === 'task') || has('purpose') || has('error');
        if (!(core || has('error')) || !taskOk) continue;
        let grade = v.grade;
        if (grade === 'same' && !(core && (has('error') || has('trigger')))) grade = 'related';
        shown.push({
          ...c,
          grade,
          matched,
          reason: clean(v.reason, 80),
          symptom: clean(c.card.symptom, 120),
          cause: c.issue_state === 'resolved' ? clean(v.cause, 160) : '',
          action: c.issue_state === 'resolved' ? clean(v.action, 160) : '',
          progress: c.issue_state === 'open' ? clean(v.progress, 160) : '',
          check_first: clean(v.check_first, 120),
        });
      }
      if (!shown.length) { noMatch.push({ issue_key: q.issue_key, attempts: q.attempts }); return; }
      // 같은 문제 먼저, 같은 등급이면 같은 고객사 먼저(배열 정렬은 안정 정렬이라 AI가 고른 순서는 유지)
      shown.sort((a, b) => (a.grade === b.grade ? (a.same_customer === b.same_customer ? 0 : a.same_customer ? -1 : 1) : a.grade === 'same' ? -1 : 1));
      shown.splice(MAX_SHOWN);
      const same = shown.filter(c => c.same_customer);
      const other = shown.filter(c => !c.same_customer);
      const content2 = [para(HEAD, txt(` 비슷한 이슈 ${shown.length}건을 찾았어요.`))];
      if (same.length) {
        content2.push(para(txt('같은 고객사 사례', { strong: true })));
        content2.push(bullets(same.map(caseBlocks)));
      }
      // 다른 고객사 사례는 고객사별로 묶어 제목에 고객사 이름을 붙입니다. 이름을 못 읽은 사례는 이름 없이 묶습니다.
      const byCustomer = new Map();
      for (const c of other) {
        const k = c.customer_name || '';
        if (!byCustomer.has(k)) byCustomer.set(k, []);
        byCustomer.get(k).push(c);
      }
      for (const [name, list] of byCustomer) {
        content2.push(para(txt(name ? `다른 고객사 사례 (${name})` : '다른 고객사 사례', { strong: true })));
        content2.push(bullets(list.map(caseBlocks)));
      }
      content2.push(FOOT);
      const doc = { type: 'doc', version: 1, content: content2 };
      comments.push({
        kind: 'suggest',
        issue_key: q.issue_key,
        attempts: q.attempts,
        open_links: shown.filter(c => c.issue_state === 'open').map(c => c.issue_key),
        comment_body: { body: doc },
        text: plain(doc),
      });
    } catch (e) {
      failed.push({ issue_key: q.issue_key, attempts: q.attempts, error: String(e.message || e).slice(0, 200) });
    }
  });
}

// 2) 후속 댓글: 제안 때 진행 중이던 유사 이슈가 해결됨
for (const f of (setting.followups || []).slice(0, MAX_FOLLOWUPS)) {
  const content2 = [
    para(HEAD, txt(' 앞서 알려 드린 진행 중 이슈 '), txt(f.open_issue_key, { href: link(f.open_issue_key) }),
      txt(`가 해결됐어요${kstDate(f.resolved_at) ? `(${kstDate(f.resolved_at)})` : ''}.`)),
  ];
  const cause = clean(f.cause, 160);
  const action = clean(f.action, 160);
  if (f.record_quality === 'enough' && (cause || action)) {
    if (cause) content2.push(para(txt(`원인: ${cause}`)));
    if (action) content2.push(para(txt(`조치: ${action}`)));
    content2.push(para(txt('이번 이슈에도 같은 원인인지 확인해 보세요.')));
  } else {
    content2.push(para(txt('해결 기록에 원인·조치가 충분하지 않아요. 원본 이슈를 확인해 주세요.')));
  }
  content2.push(FOOT);
  const doc = { type: 'doc', version: 1, content: content2 };
  comments.push({
    kind: 'followup',
    issue_key: f.new_issue_key,
    open_issue_key: f.open_issue_key,
    comment_body: { body: doc },
    text: plain(doc),
  });
}

// 처리 결과(Code - 기록 SQL이 Jira 등록 결과와 합쳐 similar_issue_run에 남김)
for (const c of comments.filter(c => c.kind === 'suggest')) {
  statuses.push({ issue_key: c.issue_key, status: write ? 'commented' : 'dry_run', attempts: Number(c.attempts || 0) + 1, detail: null });
}
for (const n of noMatch) statuses.push({ issue_key: n.issue_key, status: 'no_match', attempts: Number(n.attempts || 0) + 1, detail: null });
for (const f of failed) statuses.push({ issue_key: f.issue_key, status: 'failed', attempts: Number(f.attempts || 0) + 1, detail: f.error || null });
const run = { write, statuses };

if (write && comments.length) {
  return comments.map((c, i) => ({ json: i === 0 ? { ...c, run } : c }));
}
return [{
  json: {
    skip: true,
    write,
    run,
    preview: comments.map(c => ({ kind: c.kind, issue_key: c.issue_key, open_issue_key: c.open_issue_key || null, text: c.text })),
  },
}];
