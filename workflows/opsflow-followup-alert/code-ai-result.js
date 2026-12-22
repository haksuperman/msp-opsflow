// Code - AI 결과 정리 (opsflow-followup-alert, Run Once for All Items)
// 입력: OCI GenAI - 이슈 분석 결과(On Error: Continue). 순서는 Code - AI 요청 구성과 같습니다.
// 출력: item 하나 { sql, fresh, failed }
//  - fresh: 이번 실행에서 읽은 판단(브리핑에 바로 씀)
//  - 저장(sql)은 댓글까지 읽은 판단만. 댓글을 못 읽었거나 실패한 이슈는 다음 실행에 다시 분석합니다.
const TURNS = ['us', 'customer', 'oracle', 'done_candidate', 'unclear'];
const reqs = $('Code - AI 요청 구성').all().map(i => i.json);
const res = $input.all().map(i => i.json);

// 약속: { text, due_date: 'YYYY-MM-DD', due_time: 'HH:MM' | null } -> { promise_text, promise_due(ISO, KST) }
// 시각이 없으면 그날 18:00(업무 종료)까지로 봅니다. 형식이 맞지 않으면 약속 없음으로 둡니다.
const readPromise = p => {
  if (!p || typeof p !== 'object') return { promise_text: null, promise_due: null };
  const date = String(p.due_date || '');
  const time = p.due_time == null || p.due_time === '' ? '18:00' : String(p.due_time).replace(/^(\d):/, '0$1:').replace(/^(\d{2}:\d{2}):\d{2}$/, '$1');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { promise_text: null, promise_due: null };
  const due = new Date(`${date}T${time}:00+09:00`);
  if (isNaN(due)) return { promise_text: null, promise_due: null };
  const text = typeof p.text === 'string' ? p.text.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  return { promise_text: text || '약속', promise_due: due.toISOString() };
};
const clean = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/[.。]$/, '').slice(0, 80) : '');
// 차례 점검(AI-20): AI가 가장 나중의 열린 요청을 'MSP가 답할 것'으로 읽고도 고객 회신 대기나 완료로 답하면 MSP 차례로 바로잡음
// 고객 요청을 놓치는 쪽이 더 위험하므로 MSP 차례로만 옮기고, 반대로는 옮기지 않습니다. 틀린 상황·조치 문구도 함께 바꿉니다.
// 날짜가 남은 약속·작업이 있는데 완료로 답한 경우도 MSP 차례로 바로잡음
const PARTIES = ['msp', 'customer', 'oracle'];
// 앞으로의 작업 날짜(KST, 오늘 포함): work_date와 약속을 먼저 보고, 없으면 상황·조치·근거 문구에 적힌 날짜를 봄
const upcomingDay = (d, useText = true) => {
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const days = [];
  const add = (y, m, dd) => {
    const s = `${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    const t = new Date(s + 'T00:00:00Z');
    if (!isNaN(t) && t.toISOString().slice(0, 10) === s) days.push(s);
  };
  const scan = v => {
    const text = typeof v === 'string' ? v : '';
    for (const m of text.matchAll(/(\d{4})-(\d{1,2})-(\d{1,2})/g)) add(m[1], m[2], m[3]);
    for (const m of text.matchAll(/(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일/g)) {
      // 연도가 없으면 올해, 반년 넘게 지난 날짜면 내년으로 봄(12월에 적은 1월 5일)
      let y = Number(m[1] || today.slice(0, 4));
      if (!m[1] && (new Date(today) - new Date(Date.UTC(y, m[2] - 1, m[3]))) / 86400000 > 183) y += 1;
      add(y, m[2], m[3]);
    }
  };
  scan(d.work_date);
  scan(d.promise && d.promise.due_date);
  if (useText && !days.some(s => s >= today)) [d.status_line, d.next_action, readEvidence(d)].forEach(scan);
  return days.filter(s => s >= today).sort()[0] || null;
};
const checkTurn = d => {
  const turn = TURNS.includes(d.turn) ? d.turn : 'unclear';
  const q = d.last_request && typeof d.last_request === 'object' ? d.last_request : {};
  const last_request = {
    record: clean(q.record),
    from: PARTIES.includes(q.from) ? q.from : 'unknown',
    to: PARTIES.includes(q.to) ? q.to : 'unknown',
  };
  const day = upcomingDay(d);
  if (last_request.to !== 'msp' && turn === 'done_candidate' && day) {
    return { turn: 'us', turn_before_check: turn, next_action: `MSP가 ${day} 일정의 진행 결과를 확인하고 기록`, last_request };
  }
  if (last_request.to !== 'msp' || !['customer', 'done_candidate'].includes(turn)) return { turn, last_request };
  return {
    turn: 'us',
    turn_before_check: turn,
    status_line: `${last_request.from === 'customer' ? '고객' : '마지막'} 요청에 대한 MSP 검토와 회신 필요`,
    next_action: `MSP가 ${last_request.record || '마지막 기록'}의 요청을 검토하고 회신`,
    last_request,
  };
};
// 근거: 배열이나 객체로 답해도 글자로 합치고, 비어 있으면 마지막 요청이나 흐름의 마지막 줄을 씀
const readEvidence = d => {
  const e = d.evidence;
  const text = e && typeof e === 'object' ? Object.values(e).filter(v => typeof v === 'string' || typeof v === 'number').join(' ') : e;
  const flow = Array.isArray(d.flow) ? d.flow : [];
  return clean(text) || clean(d.last_request && d.last_request.record) || clean(flow[flow.length - 1]);
};
// 약속이 없고 앞으로의 작업 날짜만 있으면 그 날짜를 약속으로 저장(AI-21). 업무 중 확인이 직전 영업일에 미리 알리고, 지나면 약속일 경과로 알림
// 문구에서 찾은 날짜는 MSP나 Oracle이 움직일 차례일 때만 씀(고객에게 물은 후보 날짜를 예정으로 보지 않게)
const withWorkDate = (d, turn) => {
  const p = readPromise(d.promise);
  const day = p.promise_due ? null : upcomingDay(d, turn === 'us' || turn === 'oracle');
  return day ? readPromise({ text: '예정된 작업', due_date: day, due_time: null }) : p;
};
const fresh = [];
const failed = [];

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
    try {
      d = JSON.parse(content);
    } catch (e) {
      throw new Error('AI 응답을 JSON으로 읽지 못했습니다.');
    }
    const statusLine = clean(d.status_line);
    if (!statusLine) throw new Error('AI 응답에 status_line이 없습니다.');
    const checked = checkTurn(d);
    fresh.push({
      issue_key: q.issue_key,
      issue_updated: q.issue_updated,
      status_line: statusLine,
      next_action: clean(d.next_action),
      ...checked, // turn, last_request. 바로잡았으면 status_line, next_action, turn_before_check도 덮어씀
      evidence: readEvidence(d),
      // 흐름은 실행 결과에서 판단 과정을 확인할 때만 쓰고 저장하지 않음
      flow: (Array.isArray(d.flow) ? d.flow : []).slice(0, 20).map(clean).filter(Boolean),
      ...withWorkDate(d, checked.turn),
      comment_count: Number.isInteger(q.comment_count) ? q.comment_count : null,
      last_comment_at: q.last_comment_at || null,
      input_truncated: Boolean(q.input_truncated),
      comments_ok: Boolean(q.comments_ok),
      model: String(q.genai_body && q.genai_body.model || ''),
    });
  } catch (e) {
    failed.push({ issue_key: q.issue_key, error: String(e.message || e).slice(0, 200) });
  }
});

const rows = fresh.filter(f => f.comments_ok).map(({ flow, ...f }) => f);
const json = JSON.stringify(rows);
const TAG = '$opsflow$';
if (json.includes(TAG)) throw new Error('AI 결과에 예약된 구분자가 들어 있습니다.');

const sql = [
  `WITH p AS (SELECT ${TAG}${json}${TAG}::jsonb AS j),`,
  'ins AS (',
  '  INSERT INTO ai_issue_insight (issue_key, issue_updated, turn, status_line, next_action, evidence, input_truncated, model, analyzed_at,',
  '                                comment_count, last_comment_at, promise_text, promise_due)',
  "  SELECT x->>'issue_key', x->>'issue_updated', x->>'turn', x->>'status_line', x->>'next_action', x->>'evidence',",
  "         (x->>'input_truncated')::boolean, x->>'model', now(),",
  "         (x->>'comment_count')::int, (x->>'last_comment_at')::timestamptz, x->>'promise_text', (x->>'promise_due')::timestamptz",
  '  FROM p, jsonb_array_elements(p.j) x',
  '  ON CONFLICT (issue_key) DO UPDATE SET',
  '    issue_updated = EXCLUDED.issue_updated, turn = EXCLUDED.turn, status_line = EXCLUDED.status_line,',
  '    next_action = EXCLUDED.next_action, evidence = EXCLUDED.evidence,',
  '    input_truncated = EXCLUDED.input_truncated, model = EXCLUDED.model, analyzed_at = now(),',
  '    comment_count = EXCLUDED.comment_count, last_comment_at = EXCLUDED.last_comment_at,',
  '    promise_text = EXCLUDED.promise_text, promise_due = EXCLUDED.promise_due',
  '  RETURNING 1',
  ')',
  'SELECT count(*)::int AS saved FROM ins;',
].join('\n');

return [{ json: { sql, fresh, failed } }];
