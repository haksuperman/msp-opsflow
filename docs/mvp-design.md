# Single-customer MVP design

See the [phased OCI rollout plan](oci-rollout-plan.md) for deployment order, exit criteria and the Korean guide.

## 1. Preflight

- Reuse the original private n8n/PostgreSQL Compose project, not the restore drill. See the [restore drill](phase-2-restore-drill.md) for how the two deployments differ.
- Prepare an internal Jira test space for requests and, when testing SR sync, a separate internal SR test space. Use a service account restricted to the relevant test space. Confirm create metadata, required fields, reporter, visibility, and notification recipients with test accounts before enabling writes.
- Configure a single synthetic customer and one fixed destination. Future customers use the same request space and a single-select Customer field. A filter is not a permission boundary.

## 2. Engineer-initiated intake

`Internal form → validate → AI draft → validate → editable preview and human approval → revalidate → dry run or gated test create`

Input: stable submission ID, source category (`email`, `messaging`, or `phone`), and selected free text or call notes. For `messaging`, an optional platform field can record Google Chat, KakaoTalk, SMS, or another service. All share the same intake path. Exclude attachments, quoted threads, and signatures from the initial workflow. Start with synthetic fixtures and mock inference before testing an approved model. No automatic mailbox or messaging ingestion, forwarding, or JSM writes.

Use one structured inference call. AI suggests a bounded title, issue type, and summary, with supporting excerpts and missing information flagged. The caller sets customer and target space from configuration and independently validates required fields. Unclear requests, possible duplicates, and invalid/unavailable inference go to a manual review path rather than automatic issue creation.

The default dry run never calls Jira create. Only after human approval and when explicitly enabled, a separate sandbox write path reserves a durable unique submission ID in the OpsFlow database before attempting create. Include the correlation ID in Jira and store the returned issue key. If a response is lost after a possible write, mark the outcome unknown and reconcile by correlation ID before retrying; do not blindly retry an ambiguous create or claim exactly-once delivery across systems.

## 3. Customer issue follow-up

- Record actual customer replies (time, channel and summary). Track assignee, status, last meaningful progress, next action, next check date, and the party being waited on. Use Jira views and scheduled rules to surface unassigned work, overdue checks, and no meaningful progress for a configurable period (initial test: seven days). Automation edits and SR sync must not reset the progress clock. Request and SR clocks run separately, including for unlinked items. If both linked records need action, combine the alert, not the clocks or Jira statuses.
- Honor a recorded reply commitment or next check date. Before the due date, a legitimate waiting state is not evidence of inaction.
- AI can suggest next actor, action, evidence, and next check based on the selected issue's approved context. If evidence is incomplete, ask for verification instead of asserting a missing action. Suppress duplicate reminders for the same unresolved interval. Only approved internal recipients receive alerts.
- Later, compare authorized historical cases or approved anonymized summaries, distinguishing similarities from evidence of the same cause. A human owns customer communications, transitions, and closure.

## 4. Oracle SR sync and follow-up

- Independently preflight `ListIncidents` / `GetIncident` with the actual approved read-only identity for one tenancy. Verify visibility of metadata and of timestamped conversation history separately; metadata access alone is not evidence of conversation access.
- A scheduled Python job using the OCI SDK writes approved metadata (SR number, title if approved, Oracle status, update time, source link) to a separate internal Jira SR space. Upsert by tenancy + SR number; track progress and failures independently. Do not infer closure from an absent record or failed poll. Do not copy attachments, modify Oracle, or auto-close a linked customer issue. Engineers link related Jira records after verifying the customer.
- In a separate n8n review workflow, a new reply or a due check can trigger analysis of approved conversation excerpts and linked Jira progress. Suggest MSP action, wait with a next-check date, vendor follow-up after an agreed deadline (or team-defined threshold), or manual verification. Quote or reference the evidence, not just the current Oracle status. If automated conversation access is unavailable, keep metadata sync and test the review via approved, manually supplied excerpts.
- Customer-facing JSM remains unchanged. A later source-only integration may bring selected JSM requests into the internal Jira issue space.

## 5. Acceptance checks

| Case | Expected result |
| --- | --- |
| Synthetic email, messenger (Google Chat, KakaoTalk, SMS, and another service), and phone inputs | Each validates into the same internal test space and fixed customer. |
| Dry run, invalid AI response, or uncertain duplicate | No automatic Jira create. |
| Replayed submission or lost create response | One issue for the same submission; unknown outcome reconciled before retry. |
| Only automation updated an eight-day-old issue | It remains eligible for follow-up; an agreed future check is respected. |
| Only one linked record needs follow-up | Notify only for that record. Neither record resets the other's timer. |
| SR reread, source state changes, or poll fails | One Jira SR per source key; known changes sync; failure never implies closure. |
| Oracle requests logs vs. misses a promised reply | Suggest MSP preparation vs. vendor follow-up; do not send a reply. |
| Missing evidence or inaccessible SR conversation | Flag for review or use the approved manual-input path. |
| Public export or logs | No client identifiers, raw messages, secrets, attachments, or execution data. |

Keep AI provider inputs versioned and limited to approved data. The model has no write access. Deployment instructions and restore evidence remain historical; this document is not evidence of live integrations.
