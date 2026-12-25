-- OpsFlow Phase 4C: mail-file intake (opsflow database, owner opsflow_n8n)
-- 메일 파일 접수. 등록한 메일을 기록해서 같은 메일의 재등록을 막고(ML-07),
-- 회신·전달 메일이 어느 이슈의 메일인지 헤더와 본문 인용으로 찾습니다(ML-03).
-- 본문과 첨부는 저장하지 않습니다(ML-10).
BEGIN;

CREATE TABLE IF NOT EXISTS mail_message (
  -- Message-ID with angle brackets, or 'nomid:<sender>|<sent minute>|<subject>' when the mail has none.
  -- Message-ID(꺾쇠 포함). 없으면 'nomid:<발신자>|<보낸 시각(분)>|<제목>'.
  message_key text PRIMARY KEY CHECK (length(message_key) BETWEEN 3 AND 998),
  -- The OpsFlow intake that registered or linked this mail.
  -- 이 메일을 등록하거나 연결한 OpsFlow 접수 ID.
  intake_id text NOT NULL,
  -- Jira key; NULL while the create call has not been confirmed (same rule as jira_submission_guard).
  -- Jira 키. 생성 결과를 확인하기 전에는 NULL(jira_submission_guard와 같은 규칙).
  jira_key text,
  role text NOT NULL DEFAULT 'first' CHECK (role IN ('first', 'linked')),
  sender text NOT NULL DEFAULT '',          -- lower-case address / 소문자 주소
  sent_at timestamptz,                       -- from the Date header / Date 헤더
  subject_norm text NOT NULL DEFAULT '',     -- subject without RE/FW prefixes / 회신·전달 접두어를 뗀 제목
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Quoted-block lookup: subject and sent minute (sender is compared when the quote has an address).
-- 인용 블록 대조용: 제목과 보낸 시각(분). 인용에 주소가 있으면 발신자도 비교합니다.
CREATE INDEX IF NOT EXISTS mail_message_subject_idx ON mail_message (subject_norm);
CREATE INDEX IF NOT EXISTS mail_message_intake_idx ON mail_message (intake_id);

COMMIT;
