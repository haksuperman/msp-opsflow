-- OpsFlow Phase 5F.8: quiet-failure watch for the morning briefing and the daytime check
-- 아침 브리핑과 업무 중 확인이 조용히 멈추거나 실패하면 운영 채널에 알리는 감시의 기록 테이블입니다.
-- 하루에 같은 종류의 알림은 한 번만 보내도록 (날짜, 종류)를 키로 둡니다.
-- opsflow_n8n(테이블 소유자)으로 0008 다음에 한 번 실행합니다.
BEGIN;

CREATE TABLE ops_watch_alert (
  day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('briefing', 'check')),
  reason text NOT NULL CHECK (reason IN ('missing', 'failed')),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, kind)
);

-- admin-api가 알림을 차지(INSERT)하고, Slack 전송이 실패하면 지워서 다음 확인 때 다시 보냅니다.
GRANT SELECT, INSERT, DELETE ON ops_watch_alert TO opsflow_backend;

COMMIT;
