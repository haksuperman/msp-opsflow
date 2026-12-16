-- OpsFlow Phase 5D: AI morning briefing (opsflow database, owner opsflow_app)
-- AI 아침 브리핑. 이슈별 마지막 AI 판단을 저장해 Jira updated가 바뀐 이슈만 다시 분석합니다.
-- 이슈 본문·댓글 원문은 저장하지 않습니다. 실제 고객 데이터는 PR-04 승인 전에는 넣지 않습니다.
BEGIN;

-- Separate switch for AI analysis. Off (default) keeps the rule-only briefing.
-- AI 분석 스위치. 꺼져 있으면(기본값) 기존 규칙 브리핑만 보냅니다.
ALTER TABLE alert_setting ADD COLUMN ai_enabled boolean NOT NULL DEFAULT false;

-- Last AI judgement per issue, keyed by the Jira updated value it was made from.
-- 이슈마다 마지막 AI 판단 한 줄. issue_updated가 Jira의 updated와 같으면 다시 분석하지 않습니다.
CREATE TABLE ai_issue_insight (
  issue_key text PRIMARY KEY,
  issue_updated text NOT NULL,
  turn text NOT NULL CHECK (turn IN ('us', 'customer', 'oracle', 'done_candidate', 'unclear')),
  status_line text NOT NULL,
  next_action text NOT NULL DEFAULT '',
  evidence text NOT NULL DEFAULT '',
  input_truncated boolean NOT NULL DEFAULT false,
  model text NOT NULL,
  analyzed_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
