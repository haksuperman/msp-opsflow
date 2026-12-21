-- OpsFlow Phase 5I: similar issues and past fixes (opsflow database, owner opsflow_n8n)
-- 유사 이슈와 조치 제안. 이슈마다 AI가 만든 짧은 카드와 벡터를 두고, 신규 이슈에 비슷한 사례를 Jira 댓글로 제안합니다.
-- 이슈 본문·댓글 원문과 제안 댓글 내용은 저장하지 않습니다. 카드는 Jira에서 언제든 다시 만들 수 있습니다.
-- 먼저 관리자 계정(postgres)으로 CREATE EXTENSION vector; 를 실행한 뒤(Phase 5I 가이드 5I.3),
-- opsflow_n8n(테이블 소유자)으로 0011 다음에 한 번 실행합니다.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
    RAISE EXCEPTION 'pgvector 확장이 없습니다. postgres 계정으로 CREATE EXTENSION vector; 를 먼저 실행하세요.';
  END IF;
END
$$;

-- Switches. similar_enabled runs both workflows; similar_comment_enabled lets the suggestion workflow write
-- to Jira. With comments off the suggestion is built and shown only in the n8n execution (dry run).
-- similar_enabled: 두 워크플로를 켜고 끔. similar_comment_enabled: 꺼져 있으면 댓글을 만들기만 하고 Jira에 쓰지 않음.
ALTER TABLE alert_setting
  ADD COLUMN similar_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN similar_comment_enabled boolean NOT NULL DEFAULT false;

-- Where the card workflow continues: the Jira updated time of the last issue it read.
-- 카드 워크플로가 이어서 읽을 위치. 처음에는 아주 오래된 시각이라 첫 실행부터 모든 이슈를 차례로 읽습니다(백필).
CREATE TABLE similar_card_cursor (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  since timestamptz NOT NULL DEFAULT '2000-01-01T00:00:00Z',
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO similar_card_cursor (id) VALUES (1);

-- One card per issue, open or resolved. source_hash tells whether the issue changed since the card was made.
-- 이슈마다 카드 하나. source_hash가 같으면 AI를 다시 부르지 않습니다. 고객사는 이름이 아니라 Jira 옵션 ID입니다.
CREATE TABLE similar_issue_card (
  issue_key text PRIMARY KEY CHECK (issue_key ~ '^[A-Z][A-Z0-9_]{0,9}-[1-9][0-9]{0,8}$'),
  customer_option_id text,
  summary text NOT NULL,
  issue_state text NOT NULL CHECK (issue_state IN ('open', 'resolved')),
  request_type text NOT NULL CHECK (request_type IN ('incident', 'question', 'task', 'unclear')),
  symptom text NOT NULL DEFAULT '',
  target text NOT NULL DEFAULT '',
  error_text text NOT NULL DEFAULT '',
  trigger_condition text NOT NULL DEFAULT '',
  cause text NOT NULL DEFAULT '',
  action text NOT NULL DEFAULT '',
  result text NOT NULL DEFAULT '',
  record_quality text NOT NULL CHECK (record_quality IN ('enough', 'thin')),
  created_at timestamptz NOT NULL,
  resolved_at timestamptz,
  source_hash text NOT NULL,
  embedding vector(1024) NOT NULL,
  embed_model text NOT NULL,
  card_model text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX similar_issue_card_embedding_idx ON similar_issue_card USING hnsw (embedding vector_cosine_ops);

-- One row per new issue the suggestion workflow handled, so it is not handled twice.
-- 신규 이슈마다 한 줄. 같은 이슈에 두 번 제안하지 않습니다. failed는 한 번만 다시 시도합니다.
CREATE TABLE similar_issue_run (
  issue_key text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('commented', 'dry_run', 'no_match', 'failed')),
  attempts int NOT NULL DEFAULT 1,
  detail text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- A new issue and an open similar issue it was told about, for the one follow-up comment when that issue is resolved.
-- 신규 이슈와, 제안할 때 진행 중이던 유사 이슈의 연결. 유사 이슈가 해결되면 후속 댓글을 한 번만 남깁니다.
CREATE TABLE similar_issue_link (
  new_issue_key text NOT NULL,
  open_issue_key text NOT NULL,
  followup_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (new_issue_key, open_issue_key)
);

COMMIT;
