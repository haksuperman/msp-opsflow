-- OpsFlow Phase 5E: daytime checks (opsflow database, owner opsflow_app)
-- 업무 중 확인(영업일 14:00 하루 한 번). 아침 브리핑 메시지에 스레드 답글로 담당자를 멘션합니다.
-- Slack 멤버 ID와 Jira 계정 ID는 운영자가 직접 넣고 저장소에는 넣지 않습니다.
BEGIN;

-- Separate switch for the daytime checks. Off (default) until the operator turns it on.
-- 업무 중 확인 스위치. 꺼져 있으면(기본값) 확인 워크플로가 아무것도 보내지 않습니다.
ALTER TABLE alert_setting ADD COLUMN check_enabled boolean NOT NULL DEFAULT false;

-- Optional triage person per customer, mentioned on unassigned lines.
-- 고객사별 선택 항목: 미배정 줄에 멘션할 분배 담당자의 Slack 멤버 ID.
ALTER TABLE alert_route ADD COLUMN triage_slack_user text
  CHECK (triage_slack_user ~ '^[UW][A-Z0-9]{8,}$');

-- Comment facts and the open promise read with each AI judgement.
-- AI 판단과 함께 읽은 댓글 수, 마지막 댓글 시각, 지켜졌는지 확인되지 않은 약속.
ALTER TABLE ai_issue_insight
  ADD COLUMN comment_count integer,
  ADD COLUMN last_comment_at timestamptz,
  ADD COLUMN promise_text text,
  ADD COLUMN promise_due timestamptz;

-- New rules in the send history.
-- 발송 이력에 업무 중 확인 규칙을 더합니다.
ALTER TABLE alert_sent DROP CONSTRAINT alert_sent_rule_check;
ALTER TABLE alert_sent ADD CONSTRAINT alert_sent_rule_check CHECK (rule IN (
  'unassigned', 'stale_3bd',
  'unassigned_2h', 'no_first_record', 'record_gap', 'promise_overdue', 'done_candidate'
));
CREATE INDEX alert_sent_rule_idx ON alert_sent (rule, issue_key);

-- The morning briefing's Slack message per customer and day, for thread replies.
-- 고객사별 그날 아침 브리핑 메시지. 업무 중 확인은 이 메시지에 스레드 답글을 답니다.
CREATE TABLE alert_message (
  day date NOT NULL,
  customer_option_id text NOT NULL,
  channel_id text NOT NULL,
  ts text NOT NULL CHECK (ts ~ '^[0-9]+\.[0-9]+$'),
  run_id bigint REFERENCES alert_run (run_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, customer_option_id)
);

-- Jira account ID to Slack member ID, filled by an operator.
-- Jira 계정 ID와 Slack 멤버 ID 연결. 운영자가 직접 넣습니다.
CREATE TABLE alert_person (
  jira_account_id text PRIMARY KEY,
  slack_user_id text NOT NULL CHECK (slack_user_id ~ '^[UW][A-Z0-9]{8,}$'),
  display_name text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Re-analyse every issue so the new columns are filled.
-- 새 열을 채우도록 모든 이슈를 다시 분석합니다(다음 실행부터 최대 30건씩).
TRUNCATE ai_issue_insight;

COMMIT;
