-- OpsFlow Phase 5H: register a JSM request once (opsflow database, owner opsflow_n8n)
-- JSM 요청 번호로 접수한 기록. 같은 JSM 요청이 내부 이슈 두 개가 되지 않게 막습니다(PX-04).
-- opsflow_n8n(테이블 소유자)으로 0010 다음에 한 번 실행합니다. 실제 요청 번호는 이 파일에 넣지 않습니다.
BEGIN;

CREATE TABLE IF NOT EXISTS jsm_request (
  jsm_key text PRIMARY KEY CHECK (jsm_key ~ '^[A-Z][A-Z0-9_]{0,9}-[1-9][0-9]{0,8}$'),
  intake_id text NOT NULL CHECK (intake_id ~ '^opsflow-[0-9]+$'),
  jira_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jsm_request_intake_idx ON jsm_request (intake_id);

-- 설정 API(admin-api)는 불러오기 전에 이미 등록된 요청인지 읽기만 합니다.
GRANT SELECT ON jsm_request TO opsflow_backend;

COMMIT;
