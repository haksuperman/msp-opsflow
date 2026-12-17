-- OpsFlow Phase 5C: mail records per customer (opsflow database, owner opsflow_app)
-- 메일 기록을 고객사별로 나눕니다. 같은 메일과 그 회신·전달은 같은 고객사일 때만 막고,
-- A고객사에 보낸 메일을 B고객사에 다시 전달하는 경우는 B고객사의 새 이슈로 등록할 수 있게 합니다.
-- 고객사가 빈 값('')인 행(이 마이그레이션 전에 기록된 메일)은 모든 고객사와 겹치는 것으로 보고 막습니다.
-- Safe to run twice. / 두 번 실행해도 됩니다.
BEGIN;

ALTER TABLE mail_message ADD COLUMN IF NOT EXISTS customer text NOT NULL DEFAULT '';

-- Primary key: the same mail may be registered once per customer.
-- 기본 키: 같은 메일은 고객사마다 한 번만 등록할 수 있습니다.
ALTER TABLE mail_message DROP CONSTRAINT IF EXISTS mail_message_pkey;
ALTER TABLE mail_message ADD CONSTRAINT mail_message_pkey PRIMARY KEY (message_key, customer);

COMMIT;
