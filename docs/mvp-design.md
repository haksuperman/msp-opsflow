# MVP design

## Intake and deduplication

Normalize email and form submissions to a shared schema. Routing is based on an
approved mapping, not an AI guess. An unknown mapping or ambiguous thread goes to
manual review. Keep quoted replies, signatures and attachments out of inference in
the pilot. Treat message text and model output as untrusted data. Validate length,
allowed fields and routing independently of the model.

Keep a unique PostgreSQL key for (source, mailbox alias, provider message ID).
Use a separate (mailbox alias, thread ID) claim to enforce one issue per eligible
email thread during the pilot. Form submits get an independent idempotency ID.
Do not rely on RFC Message-ID as the primary key; retain it only if needed for
approved reconciliation. Gmail read-only access never marks, moves or deletes mail.

A dry run produces a preview without any create call. For sandbox writes, reserve a
stable correlation identifier and a single durable claim before attempting create.
Store the returned Jira issue key when the outcome is known. If Jira may have accepted
the request but the response was lost, mark it as unknown and reconcile via the
correlation identifier before retrying. Do not auto-repeat an ambiguous create.
No cross-system exactly-once guarantee is asserted.

## Jira and notifications

Use the Jira Cloud issue API with a dedicated internal Jira space and internal
reporter. Use a separate internal test space for the pilot. Do not write to JSM.
Confirm space rules, issue visibility, and notification behavior using test accounts
before writes. Do not create, share or alter any customer-facing requests.

Monitor issues using read operations. Clarify whether “stale” means no human update
rather than any change to Jira's updated timestamp. Start with one configurable
inactive threshold, unassigned cases, and one internal digest; add email/Jira status
comparison after mappings are reliable.

## AI sub-workflow

Inputs: version, operation (initially draft_issue), opaque correlation ID, and
sanitized text. Outputs: version, status, bounded summary and description draft,
and non-sensitive provider metadata. Caller revalidates the output and owns all
Jira write decisions. Route and credentials are never selected by the model.
Invalid AI output or unavailable inference falls back to a manual draft path.

## Acceptance cases for later phases

- First approved test message produces a draft; dry run creates no Jira issue and sends no notification.
- Replay, concurrent workers and follow-up emails produce no second issue.
- Unknown mapping and malformed model output do not create issues.
- Ambiguous Jira response is held for reconciliation, not retried blindly.
- Turning on sandbox writes makes one issue; confirm no customer-facing notification.
- A stale/unassigned fixture enters a read-only digest; human staff decide subsequent action.
- A backup restores application state with the retained encryption key.
