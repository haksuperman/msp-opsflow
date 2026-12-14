-- OpsFlow Phase 5B: daily briefing (2026-12-14). alert_sent becomes a send history.
-- 아침 브리핑으로 바꾸면서 alert_sent를 중복 방지 표가 아닌 발송 이력으로 바꿉니다.
-- Existing rows in alert_sent are test history and are dropped; alert_run is kept.
BEGIN;

DROP TABLE alert_sent;

CREATE TABLE alert_sent (
  id bigserial PRIMARY KEY,
  run_id bigint NOT NULL REFERENCES alert_run (run_id),
  issue_key text NOT NULL,
  rule text NOT NULL CHECK (rule IN ('unassigned', 'stale_3bd')),
  basis text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX alert_sent_issue_idx ON alert_sent (issue_key, sent_at);

COMMIT;
