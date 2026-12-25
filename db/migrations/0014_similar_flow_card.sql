-- OpsFlow Phase 5I: flow cards for similar issues (opsflow database, owner opsflow_n8n)
-- 유사 이슈 카드에 작업 목적(purpose)과 진행 흐름(process)을 더합니다.
-- 같은 대상이라도 하려는 일이 다르면(예: 버킷 백업 vs 버킷 생성·권한) 다른 사례로 구분하기 위해서입니다.
-- 기존 카드는 빈 값으로 남고, 카드 워크플로가 카드 버전(v2)이 바뀐 것을 보고 차례로 다시 만듭니다(Phase 5I 가이드 5I.10).
-- opsflow_n8n으로 0013 다음에 한 번 실행합니다.
BEGIN;

ALTER TABLE similar_issue_card
  ADD COLUMN purpose text NOT NULL DEFAULT '',
  ADD COLUMN process text NOT NULL DEFAULT '';

COMMIT;
