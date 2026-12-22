-- Postgres - AI 분석 캐시 읽기 (opsflow-followup-alert, opsflow-followup-checkpoint). 매개변수 없음.
SELECT issue_key, issue_updated, turn, status_line, next_action, comment_count, last_comment_at, promise_text, promise_due FROM ai_issue_insight;
