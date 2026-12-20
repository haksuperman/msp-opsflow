-- OpsFlow Phase 5F·5G: members, roles and change record (opsflow database, owner opsflow_n8n)
-- OpsFlow 회원·역할과 변경 기록. 접수 웹과 관리자 페이지가 같은 회원 목록을 씁니다.
-- 실제 로그인 ID, 이름, 비밀번호는 이 파일에 넣지 않습니다.
-- 먼저 Phase 5F 가이드 5F.2.1에서 postgres 계정으로 opsflow_backend 로그인 역할을 만든 뒤 opsflow_n8n으로 실행합니다.
BEGIN;

-- OpsFlow members. login is the ID that nginx (later the SSO proxy) passes to n8n in X-OpsFlow-User.
-- OpsFlow 회원. login은 nginx(나중에는 SSO 프록시)가 X-OpsFlow-User 헤더로 n8n에 넘기는 로그인 ID입니다.
-- 역할: admin(전부, 회원 관리 포함), operator(고객사 채널·담당자·켜기와 끄기, 접수),
--       engineer(접수, 관리자 페이지는 읽기만), viewer(관리자 페이지 읽기만, 접수 안 됨).
CREATE TABLE opsflow_member (
  login text PRIMARY KEY CHECK (login ~ '^[A-Za-z0-9._@-]{2,64}$'),
  role text NOT NULL CHECK (role IN ('admin', 'operator', 'engineer', 'viewer')),
  display_name text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Change record. Written in the same transaction as each change; rows are only added.
-- 변경 기록(회원 변경 포함). 변경과 같은 트랜잭션에서 추가만 합니다.
CREATE TABLE admin_audit (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  action text NOT NULL,
  target text NOT NULL DEFAULT '',
  before jsonb,
  after jsonb,
  reason text NOT NULL DEFAULT ''
);
CREATE INDEX admin_audit_at_idx ON admin_audit (at DESC);

-- The admin API's own database role: members, settings and the change record only.
-- 관리자 API 전용 DB 계정 권한: 회원, 설정 테이블, 변경 기록만. 메일·AI 판단·발송 이력은 쓰지 못합니다.
-- 접수 API는 기존 opsflow_n8n 자격 증명으로 opsflow_member를 읽습니다(테이블 소유자).
GRANT USAGE ON SCHEMA public TO opsflow_backend;
GRANT SELECT, INSERT, UPDATE ON opsflow_member TO opsflow_backend;
GRANT SELECT, INSERT ON admin_audit TO opsflow_backend;
GRANT USAGE ON SEQUENCE admin_audit_id_seq TO opsflow_backend;
GRANT SELECT, INSERT, UPDATE, DELETE ON alert_route TO opsflow_backend;
GRANT SELECT, UPDATE ON alert_setting TO opsflow_backend;
GRANT SELECT ON alert_run, alert_message, alert_holiday TO opsflow_backend;

COMMIT;
