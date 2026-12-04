# MVP design

## Intake and deduplication

Normalize email and form submissions to a shared schema. Routing is based on an
approved mapping, not an AI guess. An unknown mapping or ambiguous thread goes to
manual review. Keep quoted replies, signatures and attachments out of inference in
the pilot. Treat message text and model output as untrusted data. Validate length,
allowed fields and routing independently of the model.

### Groupware mailbox (POP3 with TLS)

Use scheduled polling, not an IMAP session or push trigger. Start with a dedicated,
approved test mailbox and synthetic mail. A small server-side adapter should
validate TLS certificates, use UIDL to discover messages, and retrieve only
eligible unseen messages using RETR. Never send DELE. Verify that server-side
retention keeps the original in the mailbox independently of the client.
Require stable UIDL across sessions, a permitted non-interactive authentication
method, and connectivity from the workload before enabling collection. No UIDL
or unstable UIDL is a rollout blocker, not a reason to silently fall back to a
message sequence number. Do not pass full mail through a public webhook or logs.

On initial enrollment, record existing UIDLs as the starting boundary without
retrieving or processing the backlog. Persist each eligible new message with a
unique key (source, mailbox alias, POP3 UIDL). Do not persist POP3 sequence
numbers as identities. Continue checking visible unseen UIDLs after reconnect
so messages received while the collector was down can be picked up. Use an
independent idempotency key for manual form submissions.

Resolve the customer via approved mapping and classify message type separately.
A verified routine notice is not a Jira candidate. A new, mapped customer
support request may become a draft. An ambiguous customer, a forwarded notice
with a possible request, or a reply without an unambiguous issue link requires
manual review. POP3 has no provider thread ID: treat Message-ID, In-Reply-To and
References as correlation hints, not unique delivery IDs or proof of identity.
Never auto-create another issue from an uncertain reply. Never write back to
the mailbox or automatically add a Jira comment.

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

## Future: existing JSM as an intake source

Keep the internal Jira space as the system of record for OpsFlow-managed issues.
An approved event from the existing JSM help desk can later create or link an
internal issue. JSM is a source, not a write destination. Preserve a stable,
private source-ID-to-issue mapping. Do not change JSM status, post public comments,
or notify a customer. When the same request arrives through both email and JSM, reuse an
explicit source link if available; otherwise surface it for manual review rather
than merging based on similar text. Verify event authenticity and restrict the
source scope before enabling this integration.

## Intake edge cases

- Reconnect twice and check that a synthetic message retains its UIDL and original server copy.
- Verify that initial enrollment does not ingest old mail, and that mail received during a polling outage is picked up once.
- Exercise new customer request, routine provider notice, forwarded notice with a possible request, and an existing-issue reply. Only the eligible new request should become an automatic draft candidate. No test sends a Jira comment.
- Simulate a sandbox issue created successfully with its response dropped. It
  must enter reconciliation. An immediate empty Jira search does not prove that
  create failed; search may lag. Never issue a second create based on that alone.
  See [Jira search consistency](https://developer.atlassian.com/cloud/jira/platform/search-and-reconcile/).
