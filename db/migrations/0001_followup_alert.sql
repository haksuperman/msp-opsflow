-- OpsFlow Phase 5A: request-side follow-up alerts (opsflow database, owner opsflow_n8n)
-- 요청 쪽 후속 알림 테이블. 실제 채널 ID, 사이트 주소, 토큰은 이 파일에 넣지 않습니다.
BEGIN;

-- Global on/off switch and the Jira site used for browse links.
-- 전체 켜기/끄기와 Slack 메시지의 Jira 링크에 쓸 사이트 주소.
CREATE TABLE alert_setting (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  jira_site_url text CHECK (jira_site_url ~ '^https://[a-z0-9-]+\.atlassian\.net$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO alert_setting (id) VALUES (1);

-- Jira customer option ID -> Slack channel ID. One row per customer.
-- Jira 고객사 옵션 ID와 Slack 채널 ID 매핑. 고객사마다 한 줄.
CREATE TABLE alert_route (
  customer_option_id text PRIMARY KEY,
  customer_name text NOT NULL,
  channel_id text NOT NULL CHECK (channel_id ~ '^[CG][A-Z0-9]{8,}$'),
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Sent alerts, one row per issue, rule and basis (created or updated time).
-- 발송 기록. 같은 이슈·규칙·기준 시각에는 다시 보내지 않습니다.
CREATE TABLE alert_sent (
  issue_key text NOT NULL,
  rule text NOT NULL CHECK (rule IN ('unassigned', 'stale_3bd')),
  basis text NOT NULL,
  baseline boolean NOT NULL DEFAULT false,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (issue_key, rule, basis)
);

-- One row per run: candidates, sent, unmapped and failed counts.
-- 실행마다 후보·발송·매핑 없음·실패 건수를 남깁니다. 공통 Slack 채널은 두지 않습니다.
CREATE TABLE alert_run (
  run_id bigserial PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  candidates integer NOT NULL DEFAULT 0,
  sent integer NOT NULL DEFAULT 0,
  unmapped integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- Public holidays excluded from business-day counts.
-- 영업일 계산에서 뺄 공휴일.
CREATE TABLE alert_holiday (
  holiday date PRIMARY KEY,
  name text NOT NULL
);

COMMIT;
