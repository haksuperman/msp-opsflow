// Code - 기록 SQL (opsflow-similar-suggest, Run Once for All Items)
// 입력: Jira - 제안 댓글 등록 결과(On Error: Continue), 또는 If - 댓글 남김의 false 쪽(건너뜀)
// 출력: { sql, summary } 하나. 다음 노드 Postgres - 처리 결과 기록의 Query에 {{ $json.sql }}로 넣습니다.
// 제안 내용은 저장하지 않고 상태값만 남깁니다.
//  - similar_issue_run: 신규 이슈마다 처리 상태(commented, dry_run, no_match, failed)
//  - similar_issue_link: 댓글로 알린 진행 중 유사 이슈(후속 댓글용). 후속 댓글을 남기면 followup_sent_at을 채움
const ran = name => { try { return $(name).isExecuted; } catch (e) { return false; } };
const built = $('Code - 댓글 구성').all().map(i => i.json);
const run = built[0].run;

const statuses = new Map(run.statuses.map(s => [s.issue_key, { ...s }]));
const links = [];
const sentFollowups = [];
let commentFailed = 0;

if (!built[0].skip && ran('Jira - 제안 댓글 등록')) {
  const res = $input.all().map(i => i.json);
  if (res.length !== built.length) {
    throw new Error(`댓글 등록 결과 수(${res.length})가 댓글 수(${built.length})와 다릅니다.`);
  }
  built.forEach((c, i) => {
    const r = res[i] || {};
    const ok = !r.error && r.id;
    if (!ok) commentFailed += 1;
    if (c.kind === 'suggest') {
      const s = statuses.get(c.issue_key);
      if (ok) {
        (c.open_links || []).forEach(k => links.push({ new_issue_key: c.issue_key, open_issue_key: k }));
      } else if (s) {
        s.status = 'failed';
        s.detail = '댓글 등록 실패: ' + String((r.error && (r.error.message || JSON.stringify(r.error))) || '응답에 id 없음').slice(0, 150);
      }
    } else if (c.kind === 'followup' && ok) {
      sentFollowups.push({ new_issue_key: c.issue_key, open_issue_key: c.open_issue_key });
    }
  });
}

const payload = {
  runs: [...statuses.values()],
  links,
  followups: sentFollowups,
};
const json = JSON.stringify(payload);
const TAG = '$opsflow$';
if (json.includes(TAG)) throw new Error('기록 내용에 예약된 구분자가 들어 있습니다.');

const sql = [
  `WITH p AS (SELECT ${TAG}${json}${TAG}::jsonb AS j),`,
  'runs AS (',
  '  INSERT INTO similar_issue_run (issue_key, status, attempts, detail, updated_at)',
  "  SELECT r.issue_key, r.status, r.attempts, r.detail, now() FROM p, jsonb_to_recordset(p.j->'runs') AS r(issue_key text, status text, attempts int, detail text)",
  '  ON CONFLICT (issue_key) DO UPDATE SET status = EXCLUDED.status, attempts = EXCLUDED.attempts, detail = EXCLUDED.detail, updated_at = now()',
  '  RETURNING 1),',
  'new_links AS (',
  '  INSERT INTO similar_issue_link (new_issue_key, open_issue_key)',
  "  SELECT l.new_issue_key, l.open_issue_key FROM p, jsonb_to_recordset(p.j->'links') AS l(new_issue_key text, open_issue_key text)",
  '  ON CONFLICT DO NOTHING',
  '  RETURNING 1),',
  'sent AS (',
  '  UPDATE similar_issue_link t SET followup_sent_at = now()',
  "  FROM p, jsonb_to_recordset(p.j->'followups') AS f(new_issue_key text, open_issue_key text)",
  '  WHERE t.new_issue_key = f.new_issue_key AND t.open_issue_key = f.open_issue_key',
  '  RETURNING 1),',
  'old_runs AS (',
  "  DELETE FROM similar_issue_run WHERE updated_at < now() - interval '30 days' RETURNING 1),",
  'old_links AS (',
  "  DELETE FROM similar_issue_link WHERE created_at < now() - interval '90 days' RETURNING 1)",
  'SELECT (SELECT count(*) FROM runs) AS runs_saved, (SELECT count(*) FROM new_links) AS links_saved,',
  '       (SELECT count(*) FROM sent) AS followups_marked, (SELECT count(*) FROM old_runs) AS old_runs_deleted,',
  '       (SELECT count(*) FROM old_links) AS old_links_deleted;',
].join('\n');

return [{
  json: {
    sql,
    summary: {
      write: run.write,
      commented: payload.runs.filter(r => r.status === 'commented').length,
      dry_run: payload.runs.filter(r => r.status === 'dry_run').length,
      no_match: payload.runs.filter(r => r.status === 'no_match').length,
      failed: payload.runs.filter(r => r.status === 'failed').length,
      followups_sent: sentFollowups.length,
      comment_failed: commentFailed,
    },
  },
}];
