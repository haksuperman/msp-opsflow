# OpsFlow requirements

[English](#opsflow-requirements) · [한국어](#한국어)

This document is the living statement of what OpsFlow must achieve. It records goals, scope and rules, not verification results. See the [OCI rollout plan](oci-rollout-plan.md) for phase order, exit criteria and what has actually been verified, and the [MVP design](mvp-design.md) for workflow details. When requirements change, update this document first and add an entry to the [change log](#change-log).

Requirement IDs (for example `SR-03`) stay stable once published. Retire a requirement by marking it as withdrawn rather than reusing its ID.

## Purpose

Customer requests and next actions are scattered across individual inboxes, messengers and call notes. OpsFlow brings them into internal Jira Cloud so that an MSP team can pick up each case without missing who owes the next action.

## Scope

| Area | Phases | Status (2026-12-22) |
| --- | --- | --- |
| 1. Customer request intake | 4–5A | In operation; linking an issue by hand after an uncertain create is on hold |
| 1A. Mail-file intake | 5C | In operation: reading mail files, refusing registered mails, spotting replies, uploading files; candidates, GenAI help, linking and mail fields not built |
| 2. Follow-up reminders | 5B | In operation on a weekday schedule; more than 100 results not verified |
| 2A. AI briefing and signals | 5D–5E | In operation: 09:00 briefing and 14:00 check; rules for whose turn it is and for set dates (AI-20, AI-21) published 2026-12-22, scheduled runs still to be checked |
| 2B. Similar issues and past fixes | 5I | Partly verified: running on the operations VM since 2026-12-21; turning on the Jira comments not yet confirmed |
| 3. Oracle SR archive | 6 | **Out of OpsFlow scope** (2026-12-20, owner): SRFlow (a separate app) syncs SRs into the Jira SR space; SR-01 to SR-14 stay as reference for that app |
| 4. Operation and expansion | 7–8 | In operation: operations environment built (2026-12-22), behind API Gateway, several customers connected |
| 5. Admin page | 5F | In operation: settings page on the operations VM since 2026-12-20; the quiet-failure alert is optional and off |
| 6. Sign-in and members | 5G | In operation in part: one sign-in, one member list, one shared team account; single sign-on not built |

Priority and status here are a summary. The rollout plan is the record of what was verified.

### 1. Customer request intake

- **IN-01** An engineer drops a mail file they chose (see [1A](#1a-mail-file-intake)), or pastes selected messenger text or writes call notes, into an internal form. Mail is taken only as a file, so that every mail goes through the duplicate and first-mail checks (ML-02, ML-07); messenger and phone are typed in. OpsFlow does not connect to or monitor mailboxes, forward messages or send replies.
- **IN-02** AI drafts a title, the customer and customer contact only when they are explicit in the source, and one to four summary bullets whose labels and number depend on the content. Customer requests focus on the symptom and requested action, OCI notices on schedule and impact, and MSP findings on observations and follow-up. Unknown values stay blank. The Jira title is registered as `[<customer>] <title>`.
- **IN-03** A human reviews and edits every proposed value before anything is written to Jira. Jira is created from the reviewed values, not the raw AI output. The reviewer picks the assignee (정) and optionally a participant (부) from the same team group (participant added 2026-12-21, owner's request).
- **IN-04** Customer and origin choices come from Jira's current create metadata. Customer option IDs are not hard-coded in the workflow.
- **IN-05** The communication channel (Jira field `소통 채널`, formerly `요청접수채널`) is separate from the origin and is recorded for every origin from the intake path chosen on the first screen, including cases where we contacted the customer first; the origin carries the direction. The start date is the day the customer contacted us or we first contacted them: AI prefills it only when the source text states it clearly, otherwise it is left empty, and a human must confirm it. It is a date only. Customer contact is required text; a secondary participant is optional.
- **IN-06** Source text is kept below the reviewed bullets, under a divider, as normal text with line breaks intact, so tables and pictures can be added in Jira (changed 2026-12-24 at the owner's request; it was a code block). Tab-separated lines become a table. Text too long for Jira's limit in this form is kept in a code block. Placing the tables and pictures of a mail file automatically, and original formatting, are later requirements. For mail files, attachments and inline images are kept as Jira attachments (ML-06). For 메신저 and 유선 the engineer can add files by hand (for example a screenshot sent in the messenger); they are uploaded to the new issue as attachments and are not sent to the AI draft (2026-12-21, owner's request).
- **IN-07** Each submission has an intake ID, an internal tag the intake web makes at random for each draft (not a running number). The ID is reserved in PostgreSQL before the Jira create call and linked to the returned Jira key. A repeated ID never creates another issue. It is not shown to people and not stored in Jira; people use the Jira issue key (owner decision 2026-12-20).
- **IN-08** If a create result is uncertain, do not retry blindly. Look for an existing Jira issue with the same title created at that time and link it before any retry. A single empty search does not prove that no issue was created.
- **IN-09** The existing customer-facing JSM and portal stay unchanged.

### 1A. Mail-file intake

Added 2026-12-15. The goal: register only the **first mail** of a conversation, received or sent, as a Jira issue, and recognise replies and forwards of a case that is already in Jira instead of creating another issue.

- **ML-01** The engineer drops one or more mail files on the intake web: `.eml` (the groupware webmail's original download) or `.msg` (dragging a mail out of classic Outlook). The page reads the file in the browser. Pasting text stays available. No mailbox connection, IMAP polling or forwarding address.
- **ML-02** Only the first mail of a conversation creates a new issue. A reply or forward of a registered case does not, even when its subject was edited or the `RE:`/`FW:` prefix removed.
- **ML-03** The first-mail check runs in this order, and each result is shown to the reviewer with its evidence:
  1. **Headers:** an `In-Reply-To` or `References` value that matches a stored Message-ID means the mail belongs to that issue. A value that matches nothing still means the mail is not a first mail.
  2. **Quoted blocks in the body:** every quoted header block (sender, sent time, subject) is compared with stored mails. Sender address and subject must match exactly after prefix removal, and the time to the minute. When the quoted block shows a name without an address, subject and minute alone count as a match. A one-line attribution header (Gmail or Outlook on the web: *2026년 12월 1일 (화) 오후 5:14, name <address>님이 작성:* or *On …, name <address> wrote:*, possibly wrapped over up to three lines) also counts as a quoted block; it has no subject, so the current mail's subject after prefix removal is used.
  3. **Candidates:** the subject without reply or forward prefixes (with or without a following space, repeated, in English or Korean), the sender and the customer are used to list recent open issues that may be the same case.
  4. **Human decision:** a repeated Message-ID (ML-07) and a reply or forward matched to a registered mail by step 1 or 2 are blocked automatically and cannot be registered as new for the customer that mail was registered for. They may become a new issue only when the reviewer ticks *separate issue* (for example two requests in one mail, or a notice forwarded on to another customer); the submit API checks again for the chosen customer, and a separate issue for the same customer is left out of the mail records. Only when a mail shows reply signs but no registered original is found does the reviewer decide whether it is a new request.
- **ML-04** GenAI is used where formats vary: it splits the body into the newly written part and quoted earlier mails, reads each quoted header block, classifies the mail (first, reply, forward, reply that raises a new request, unclear) with a one-line reason, and ranks candidate issues when nothing matches exactly. Code checks that every value the model extracted appears verbatim in the mail before using it, and IDs and times are compared by code, not by the model. The existing draft call receives only the newly written part.
- **ML-05** The mail subject has no Jira field of its own; it is in the description (changed 2026-12-24 at the owner's request). The Message-ID is stored in the Jira text field `메일 Message-ID`. The source text in the description starts with the sender, recipients, sent time and subject. The issue summary remains the reviewed title.
- **ML-06** Every file part of the mail, including inline images such as signature logos, is uploaded as a Jira attachment by default. Files are not chosen one by one (changed 2026-12-18 at the owner's request). Pictures that appear only in an earlier mail below the new text are left out unless the reviewer includes the quoted mails, and the page says how many were left out; if their place cannot be told, they are uploaded (changed 2026-12-24 at the owner's request). The original `.eml` or `.msg` file itself is not uploaded (changed 2026-12-18 at the owner's request); only image files count as inline images, so a document Outlook tags with a content ID is listed as 첨부. A file over Jira's size limit is reported on the result screen, never dropped silently.
- **ML-07** For each registered or linked mail, PostgreSQL stores the Message-ID, sender, sent time, normalised subject and Jira key. It also stores the customer: a repeated Message-ID never creates another issue for the same customer. If a mail has no Message-ID, sender, sent time and subject together act as the key.
- **ML-08** A first mail we sent (the sender is in our own domain) is registered the same way: the customer contact is proposed from the recipients, the origin as one where we contacted the customer first, and the start date from the mail's `Date` header in the business timezone. The reviewer confirms all three.
- **ML-09** Linking a reply to an existing issue stores that mail's details (ML-07) so that later replies match by header or quoted block. Writing the reply into Jira as a comment or attachment is a later, separate decision (it would also change FU-11).
- **ML-10** Only the mail's text goes to GenAI; attachments do not. The OpsFlow database keeps mail details for matching, not bodies or files. Real mail is used only after PR-04 approval; development uses synthetic mails between the engineer's own accounts.

### 2. Follow-up reminders

- **FU-01** Customer-response due dates and SR next-action due dates are calculated separately. *SR part withdrawn 2026-12-20: OpsFlow tracks only the request space; SR due dates belong to the separate SR application.*
- **FU-02** An explicit commitment comes first; otherwise a configurable fallback applies. Request side (2026-12-14): three business days with no Jira update, excluding weekends and the holidays registered in `alert_holiday` (since 2026-12-22: Christmas and New Year's Day).
- **FU-03** Bot comments, routine sync and the other track's updates never reset either clock.
- **FU-04** *Withdrawn 2026-12-20:* OpsFlow does not read the SR space, so it no longer groups a request and its linked SR into one notification.
- **FU-05** Repeated runs do not send duplicate reminders for the same open action. *Exception (2026-12-14): the request-side alert is a daily morning briefing that intentionally lists every matching issue on each weekday run; `alert_sent` keeps the history.*
- **FU-06** *Withdrawn (2026-12-14).* Next check dates are not normally recorded in Jira, so the passed-check rule was dropped. Replaced by FU-09.
- **FU-07** A dedicated Slack app (OpsFlow) posts with a bot token (`chat:write`) to each customer's internal Slack channel, looked up by channel ID. There is no shared fallback channel. The bot token is kept only in an n8n credential, and channel IDs only in the private database, never in the repository, Jira or execution exports. *(Revised 2026-12-14; previously one test channel by webhook.)*
- **FU-08** The request side is built and verified first, without the SR space. *Revised 2026-12-20:* SR next-action clocks and grouped notifications (FU-01, FU-04) are not planned in OpsFlow.
- **FU-09** The request side raises two rules: an open request with no assignee, and an open request with no Jira update for three business days.
- **FU-10** Requests whose customer has no route, channels the bot cannot post to, and send failures are not posted to Slack. Each run records them in the private database and in n8n's execution list.
- **FU-11** While n8n writes to Jira only when creating issues and alerts write only to Slack, Jira's `updated` value counts as the last update. If n8n starts writing to Jira (comments, sync), switch to the issue changelog and exclude writes that n8n recorded. Since 2026-12-19 Jira calls use the service account `opsflow-bot`, so its comments can be told apart from people's by account ID; the similar-issue comments (SG-05) are excluded this way (SG-07).

### 2A. AI briefing and signals

Added 2026-12-15. The rule-only briefing (FU-09) caught neglected issues but said little about what to do. GenAI reads each open issue's description and comments and judges what only that text shows. AI proposes; it never acts (PR-02).

**Morning briefing (built, Phase 5D)**

- **AI-01** When AI is on, the weekday briefing lists every open request of each routed customer, not only rule hits. Each line adds a one-line status and the next action, and lines are grouped by whose turn it is: *MSP's turn*, *can close*, *waiting for the customer*, *waiting for Oracle*, *unclear*. The no-assignee and three-business-day rules (FU-09) stay as markers on the line.
- **AI-02** All Jira text is written by MSP engineers, so the model infers the customer's or Oracle's turn from what engineers recorded. Day counts and the rules are computed by code, not by the model. The model also returns the evidence (which comment) for each judgement; it is stored, not posted.
- **AI-03** AI never changes Jira status, assignee or fields and never writes comments, so FU-11 stays valid. The Slack message says that status lines are AI suggestions. *Planned exception (2026-12-21, SG-05):* the similar-issue suggestion and its one follow-up may be written as comments by `opsflow-bot`, only after the rule changes of SG-07 are in place; status and fields are still never changed.
- **AI-04** *(revised 2026-12-20)* Every open issue of a connected customer is analysed again each morning; a judgement from an earlier run is not reused, even if the issue did not change. Each judgement is stored in the private database (`ai_issue_insight`), without description or comment text, for the 14:00 check. At most 60 issues are analysed per run; the rest are listed without a judgement that day.
- **AI-05** AI has its own switch (`alert_setting.ai_enabled`, off by default). Off, the briefing is exactly the rule-only briefing. Only issues of routed customers are analysed. Only the issue's title, status, whether it has an assignee, dates, description and up to 50 latest comments (ten until 2026-12-22) are sent. Customer names and comment authors are not sent. People mentioned in Jira are replaced with role labels (`@MSP담당1`, `@MSP담당2`, the same person always the same label within an issue), and so are their names where they are typed as plain text (2026-12-17). Names that were never mentioned, such as a customer's or Oracle engineer's name typed as text, cannot be recognised and may still be sent. Real data needs PR-04 approval first.
- **AI-06** If AI fails for an issue, the briefing is still sent and that issue appears under *no AI judgement* with its rule markers. Failures are recorded in `alert_run.detail`.
- **AI-20** *(2026-12-22)* The AI reads the whole record in order, from the description to the last comment, and first writes the flow (who asked whom for what, and whether it was handled). The turn follows the latest request that is still open: who asked, and who has to answer. Text pasted from a customer or Oracle counts as their words even though an engineer registered it; without a sign of pasting, a comment is the engineer's own, and a question about the scope or schedule of a customer's request is MSP asking the customer. A customer reply that asks for a review or an answer is *MSP's turn*, and so is a request whose speaker cannot be told. A short comment with no subject, such as `고객 안내 완료`, is the engineer's own record and closes the request before it; what is still open decides the turn. If the AI reads the latest request as MSP's to answer but returns *waiting for the customer* or *can close*, code changes the turn to *MSP's turn*. An issue with a confirmed work date still ahead is not *can close*; if the AI says so, code changes it to *MSP's turn* too. The model runs at temperature 0 so that the same record gives the same judgement as far as possible.
- **AI-21** *(2026-12-22)* *Date ahead:* for an issue with a work date or promise still ahead, the 14:00 check says that it is waiting for that date instead of *record gap* (AI-16), after the same one or two business days, sends reminders three business days before it and on the last business day before it, and uses *promise overdue* (AI-07) if it passes with no new comment. A date with no time counts until 18:00 that day. The morning briefing still lists every open issue with its markers.

**Daytime checks (built, Phase 5E; owner decisions 2026-12-15)**

The request space is an internal issue log: the assignee records progress as comments, and customers never write in it. A missing comment therefore means a missing record, and daytime checks remind the assignee to keep the record, not to react to customer messages. Customer channels also carry event and threshold alarms, so these checks stay few and quiet.

- **AI-13** The check runs once a day at 14:00 KST on business days (weekends and registered holidays excluded, 2026-12-22), after the 09:00 briefing has shown every open issue. Business hours are 09:00 to 18:00 KST; one business day is nine business hours.
- **AI-14** *Unassigned:* an open request still has no assignee two business hours after it was created. Rule only.
- **AI-15** *No first record:* an assignee was set and no comment exists four business hours after the assignment (time taken from the issue changelog). Rule only.
- **AI-16** *Record gap:* no comment for one business day when the AI turn is *MSP's turn* or *unclear*, and for two business days when it is *waiting for the customer* or *waiting for Oracle*. Measured from the last comment, not from Jira `updated`, because field edits are not progress records. The turn comes from the AI-01 judgement.
- **AI-07** *Promise overdue:* the AI reads open promises with a date from comments (for example "we will reply by Friday"), and the date has passed with no comment after it. A promise without a time is due at 18:00 on that day. The AI returns only promises that later comments do not show as kept. This implements the explicit-commitment part of FU-02.
- **AI-09** *Can close:* the AI judges the last comment as finished work (turn *can close*) while the issue is still open.
- **AI-17** *Delivery:* one thread reply per customer and day, under that day's morning briefing message, starting with one line that mentions the customer's main and backup owner, then up to ten issues, each as the issue key link with its summary and a plain sentence that says why it was picked, followed by the next action from the AI analysis. If no briefing was posted that day, the check posts one channel message instead. Nothing is sent when nothing matched.
- **AI-18** *Mentions:* each customer has a fixed main owner and backup owner, stored as Slack member IDs in `alert_route`. Operators set them in the admin page (AD-01); until Phase 5F is built, with `psql`. The check reply mentions both once at the top; issue lines carry no mentions. No Slack scope is added for mentions (see AD-08 for the admin page). With no owner set, the reply is also sent to the channel so someone sees it.
- **AI-19** *Once per crossing:* each condition is reported once, at the first check after it becomes true; an overdue promise is also marked in the morning briefing and then not repeated by the check. The key is the issue, the rule and its basis (creation, assignment, last comment or promise), stored in `alert_sent`. A new comment or a new assignment starts a new basis.
- **AI-01 marker:** the morning briefing also marks overdue promises (AI-07) so that promises that fall due overnight are not missed.

**Changed or held (2026-12-15)**

- **AI-10** *Withdrawn.* Customer signals appear in Jira only after the assignee records them, so a same-day alert would echo the assignee's own comment. Urgent wording may still order the morning briefing later.
- **AI-08** (planned work), **AI-11** (same symptom at several customers) and **AI-12** (missing information) stay planned and are not part of the daytime checks.

### 2B. Similar issues and past fixes

Added 2026-12-21 at the owner's request. Status: both workflows run on the operations VM since 2026-12-21; turning on the Jira comments is not yet confirmed. Real data falls under PR-04. Build guide: [Phase 5I](phases/phase-5i.md).

- **SG-01** *Cards:* every issue in the request space, open or resolved, has a short AI card: request type, target, work purpose, symptom, error code or message, trigger, process (constraints found, options ruled out, agreed direction, read from the engineer comments), cause, action, result and whether the record is enough. The card keeps the customer as the Jira option ID, never the name, and drops the `[customer]` title prefix.
- **SG-02** *Kept current:* one backfill reads every issue; afterwards a run every 30 minutes redoes only issues whose title, description, status, resolution or engineer comments changed.
- **SG-03** *Search:* a new issue (created in the last day, still open) is summarised the same way; the 30 nearest cards by vector search go to the AI, which picks at most three; the originals and engineer comments of those are read again from Jira and the AI checks them once more. New issues are also stored as provisional cards at once, so issues registered together or one after another find each other in the same or the next run.
- **SG-04** *What counts as similar:* *same problem* when target and work purpose (or symptom) match and the error code or the trigger matches too; *worth a look* when target and work purpose (or symptom) match, or the error code matches on another target. The same target with a different purpose (for example bucket backup and bucket creation) is a different task. Judged on what the new issue has; the candidate's process only rules out other tasks. A shared target, customer, requester or a few title words alone never count. At most three, weaker ones are not shown.
- **SG-05** *Delivery:* one Jira comment on the new issue by `opsflow-bot`, headed `[OpsFlow AI 제안]`, one list, same-customer cases first. Each case is one line `<key> : [customer] title (state, grade)` with link, and sub-bullets for the reason (one sentence), the symptom, the cause and action of resolved cases or the progress of open ones, and what to check first (changed 2026-12-25; before, cases were split into same-customer and other-customer groups and other customers' names and titles were not shown). No comment when nothing qualifies. When an open case linked in that comment is resolved while the new issue is still open, one follow-up comment gives its cause and action.
- **SG-06** *Switches:* `similar_enabled` runs both workflows; `similar_comment_enabled` lets the suggestion workflow write. With comments off the comment is only built and shown in the n8n execution (dry run).
- **SG-07** *Not fed back:* comments by `opsflow-bot` are removed by account ID, in code, from every AI input (cards, suggestion, morning analysis AI-01, daytime checks) and from the record rules (FU-09 three-day rule, AI-15 first record, AI-16 record gap). This is done before `similar_comment_enabled` is turned on. Build step: [Phase 5I, 5I.9](phases/phase-5i.md#5i9-turn-comments-on). When a follow-up comment by `opsflow-bot` is the last change of an issue, the three-day rule counts from the time the issue's card last changed (the card ignores bot comments).
- **SG-10** *Masked before the AI:* mention names become role labels (AI-05) and e-mail addresses, links, phone numbers, IP addresses, OCIDs, registered customer names, OpsFlow member names and names followed by a job title in issue text and comments are replaced in code before any AI call. Names written with no title can remain.
- **SG-08** *Stored:* the card and its vector, and only state values for the suggestion (handled or not, and the link for a follow-up). Suggestion text, issue text and comments are not stored.
- **SG-09** *Store:* pgvector in the existing PostgreSQL 17 container (image `pgvector/pgvector`), no new server or managed service.

### 3. Oracle SR archive

> **Out of OpsFlow scope (2026-12-20, owner decision).** SRFlow, a separate application and not OpsFlow, monitors Oracle SRs and syncs them into the Jira SR space. The two Jira spaces only share Jira settings such as the `고객사` field. SR-01 to SR-14 are kept unchanged as reference for that application; OpsFlow does not build them.

- **SR-01** Sync the SR list, detail and full conversation of one approved OCI tenancy, as seen in the OCI Console Support menu, one way into a separate internal Jira SR space.
- **SR-02** The Jira SR space is an internal archive and a link target for customer request issues. Live checking, replies and status changes are done by operators directly in My Oracle Support (MOS). No writes from Jira to MOS and no status propagation to customer requests.
- **SR-03** Preserve each conversation message as close to the original as possible: full body, order, original author and original timestamp. No AI summary or excerpt replaces the original.
- **SR-04** Verify separately what the API actually provides for attachments, images and tables. Record each item as matched, not provided or not verified.
- **SR-05** Syncing metadata alone does not complete this area. If the original conversation cannot be retrieved, report it and get the owner's decision before narrowing the scope. If only text bodies are available, a text archive that includes the MOS link is an option for the owner to decide.
- **SR-06** One SR maps to one Jira issue, keyed by tenancy plus SR number. One source message maps to one Jira comment, deduplicated by the source activity ID.
- **SR-07** Process messages of the same SR in order. Different SRs may run in limited parallel.
- **SR-08** Do not assume Jira system fields can hold the original author or time. Show the importing account and time separately from the original author and time.
- **SR-09** Never treat a failed or missing poll result as closure or deletion.
- **SR-10** Prefer an initial backfill plus periodic incremental sync over real-time sync. Do not rely only on an update-time filter until it is confirmed that ordinary replies change it.
- **SR-11** PostgreSQL keeps mapping, checkpoints and retry state, not a second copy of conversation bodies.
- **SR-12** Round-trip test files, long bodies, line breaks, Korean text and duplicates with synthetic data. Never truncate silently.
- **SR-13** Run as a Python/OCI SDK service separate from n8n, with a dedicated read-only identity. Compare running it on a separate server with running it as an independent service in the existing pilot Docker Compose.
- **SR-14** Verify read-only access first in a development environment. Do not deploy the service, create Jira issues or start a bulk backfill until that check passes and the owner approves.

### 4. Operation and expansion

- **PX-01** Run a limited pilot with one approved customer before expanding. *Changed by the owner on 2026-12-20: several customers are connected from the start.*
- **PX-02** Turn on rule-based reminders first. AI may then suggest the next actor, action, evidence and next check date from approved data only. *The request-side rules are on (Phase 5B); AI suggestions are specified in [2A](#2a-ai-briefing-and-signals).*
- **PX-03** Jira creation, SR sync and notifications can each be paused independently.
- **PX-04** Expansion may add customers and use existing JSM requests as an input source only, deduplicated by source ID. Built in Phase 5H (2026-12-20): an engineer picks a JSM request from the list of recent requests on the intake page (or loads it by key); OpsFlow reads only the summary, reporter and description (comments are left out since 2026-12-21), never writes to JSM, and registers one JSM key once. The files attached when the request was created are copied to the new issue like a mail's files (2026-12-21, owner's request); files added later with comments are not.

### 5. Admin page

Planned 2026-12-18 at the owner's request. The owner approved the plan without choosing among the open options, so it proceeds with the recommended ones; AD-03, AD-04 and AD-08 note what is still open.

- **AD-01** Settings that operators now change with `psql` are added, changed and removed with forms and buttons in an internal admin page: connecting a customer to a Slack channel, changing the channel, the main and backup owner, the per-customer switch, disconnecting a customer, the alert, AI and check switches, the Jira site address, re-analysing every AI judgement, and admin accounts. `psql` remains only for migrations, the first admin account and recovery when the admin page is down.
- **AD-02** The customer list comes from Jira's current Customer options (IN-04). The admin page attaches a channel and owners to an option and never creates customer names. Customers that exist in Jira without a route are shown as not connected, so a new customer is not silently left out of alerts (FU-10).
- **AD-03** *Access* (revised 2026-12-19): the admin page is served at `/admin/` by the intake web's nginx, behind the same OpsFlow sign-in (MB-01, MB-02), reached the same way as the intake web: OCI Bastion and SSH forwarding on the pilot, and from Phase 7 an OCI API Gateway that accepts only company IP ranges over HTTPS and forwards to the VM's private address (owner decision 2026-12-20); it is never open to the internet at large (PR-05). nginx always overwrites the user header sent to n8n, and the admin API has its own webhook key, separate from the intake key.
- **AD-04** *Roles* (revised 2026-12-19): the member roles of MB-03. In the admin page, admin may change everything including members, operator may change customer channels, owners, per-customer switches and holidays and send test messages (holidays added 2026-12-20), and engineer and viewer read only. The global switches apply to every customer and are not turned off from the page (owner decision 2026-12-20; a special case uses the per-customer switch); turning one back on, the Jira link address and members are admin only, and the last enabled admin cannot be demoted or turned off. The admin API checks the role in `opsflow_member` on every request; an unknown or disabled member gets `403` even after a successful sign-in. Limiting an operator to some customers is left for later.
- **AD-05** *Change record:* every write is stored together with an `admin_audit` row (who, when, what, previous and new value, reason) in one transaction. A reason is required for channel changes. Audit rows are only added, never changed or deleted.
- **AD-06** *Checks before saving:* channel and member ID formats follow the database constraints and are shown as field errors. A test message button posts one message to the channel with the existing `chat:write` token and shows Slack's error (for example `not_in_channel`) as it is.
- **AD-07** The existing workflows (5B, 5D, 5E) keep reading `alert_route` and `alert_setting` unchanged; a change applies from their next run.
- **AD-08** IDs are typed or pasted. Since 2026-12-20 (owner request, replacing the 2026-12-19 choice of no new scope) the bot also has `users:read`, `channels:read` and `groups:read`, and the settings page shows each channel and owner as `name(ID)`; without the scopes it shows only IDs and the test message (AD-06) checks names through the mention. Picking channels and people from Slack lists stays for step 5F.7, when the team grows.
- **AD-09** Bot and Jira tokens are never shown. Real channel IDs, member IDs and account names stay out of the repository. The backend (since 2026-12-20 its own container `backend`, reachable only from nginx on the Docker network with a shared key) uses its own database role that can write only the members, settings, holidays and audit tables and delete AI judgements; its Slack and Jira tokens are kept in the VM's `.env`, not in the repository.
- **AD-10** *Quiet failures* (2026-12-20; optional and off by owner decision the same day, runs are checked with the admin manual): on a business day, if the 09:00 morning briefing has no run by 09:30 or its last run could not post to a customer, and likewise the 14:00 check by 14:30, an operations Slack channel is told once that day. Switches that are off and holidays are not alerted. It runs apart from n8n so that n8n being down is also noticed.

### 6. Sign-in and members

Added 2026-12-19 at the owner's request: OpsFlow as a whole, not only the admin page, has sign-in and member management.

- **MB-01** *One sign-in:* every OpsFlow page and API (intake web, admin page) is behind one sign-in at one entry. A person signs in once and moves between the pages without signing in again.
- **MB-02** *Sign-in method:* an OpsFlow sign-in page in the intake web's look, checked by the entry nginx, with a 12-hour session cookie (HttpOnly, SameSite=Strict) and a sign-out button; passwords are stored only as PBKDF2 hashes on the VM; at most ten attempts per minute per address. One shared team account is allowed (owner plan, 2026-12-19); the change record then names the shared login. Company single sign-on can replace it later; OpsFlow then stores no passwords.
- **MB-03** *Members and roles:* members are kept in one table, `opsflow_member` (sign-in ID, display name, role, on or off). Roles: admin (everything, including members), operator (customer settings in the admin page and intake), engineer (intake; admin page read only) and viewer (admin page read only; no intake). A member is turned off rather than deleted.
- **MB-04** *Checked on every request:* each API reads the signed-in member's role and on/off state on every request; signing in is not enough. An unknown or turned-off member gets `403`.
- **MB-05** *Member screen:* admins add members, change roles and turn members off in the admin page, with a reason; each change is stored in `admin_audit`. The last admin cannot remove their own admin role or turn themselves off. The password of a sign-in account is still set on the VM (MB-02).
- **MB-06** *Who registered:* the intake records the signed-in member who registered each issue in the OpsFlow database and in one line of the Jira description, because Jira's reporter is the service account.

## Principles

- **PR-01** The customer request Jira and the SR Jira are separate spaces connected only by links. Neither closes the other or resets the other's due dates. An SR reply does not mean the customer was answered.
- **PR-02** Engineers own customer and vendor communication, status changes and closure. AI proposes; it does not act.
- **PR-03** The public repository holds only synthetic data and publishable documents. See [SECURITY.md](../SECURITY.md).
- **PR-04** Real data is used only after customer and company approval covers processing region, storage, retention and access.
- **PR-05** The n8n editor, forms and database are not exposed publicly. Only the OpsFlow entry (intake web, settings, guides and their APIs, behind the sign-in) is reachable, and from Phase 7 only through an API Gateway limited to company IP ranges; n8n and PostgreSQL stay on the VM's loopback and the bastion.

## Out of scope

- Automatic mailbox or messenger ingestion, automatic replies to customers or vendors
- Writes to MOS or to the customer-facing JSM
- Automatic closure or status propagation between the two Jira spaces

## Change log

| Date | Change |
| --- | --- |
| 2026-12-25 | SG-01, SG-04 and SG-05 at the owner's request (Phase 5I, 5I.10): cards and new issues carry a work purpose and the process read from engineer comments; a case needs target and purpose (or the error code) to match; each case shows its title, other customers' cases show the customer name, and the reason is one sentence. |
| 2026-12-24 | ML-05 at the owner's request: the Jira field `메일 제목` is removed, because the subject is already in the description (Phase 5C, step 5C.4b). |
| 2026-12-24 | ML-06 at the owner's request: pictures found only in an earlier mail of the thread are no longer uploaded unless the quoted mails are included (Phase 5C, step 5C.14b). |
| 2026-12-24 | IN-06 at the owner's request: in the Jira description the source text moves from a code block to normal text below a divider, and tab-separated lines become a table (Phase 5A, step 5A.5c). |
| 2026-12-22 | The owner confirmed that the operations environment is built; area 4 renamed *Operation and expansion*. Open checks and PR-04 are unchanged. |
| 2026-12-22 | Status of every area brought up to date, and the phase guides rewritten as build documents for a new setup at the owner's request. PX-01 notes that several customers are connected instead of one. |
| 2026-12-22 | At the owner's request the 8 n8n workflows can be built by pasting: `workflows/setup.html` takes the company's values and copies each workflow (Phase 3, step 3.8b). |
| 2026-12-22 | The owner registered Christmas and New Year's Day as holidays, replacing the 2026-12-17 decision to skip only weekends (FU-02, AI-13). |
| 2026-12-22 | AI-21 added at the owner's request: the 14:00 check reports an issue with a set date as waiting for it, with reminders three business days and one business day before the date, instead of a record gap; the morning briefing is unchanged. |
| 2026-12-22 | AI-20 added after the owner found a customer's request listed under *waiting for the customer*: the turn follows the latest open request, with a check in code. |
| 2026-12-21 | 2B. Similar issues and past fixes (SG-01 to SG-09) added at the owner's request, Phase 5I: cards for open and resolved issues, vector search plus two AI checks, one Jira comment on the new issue and one follow-up. AI-03 gets a planned exception for these comments; FU-11 updated for the service account. |
| 2026-12-21 | IN-03 at the owner's request: the review screen adds an optional participant (부) next to the assignee (정), from the same team group, written to the Jira field 참여자 (Phase 5A.5b). |
| 2026-12-21 | PX-04 at the owner's request: only the files attached when the JSM request was created are copied (attachment time within 60 seconds of the request's creation); files added later with comments stay in JSM to avoid duplicating progress updates (Phase 5H, 5H.7). |
| 2026-12-21 | PX-04 and IN-06 at the owner's request: a JSM request's attachments are copied to the new issue; 메신저 and 유선 get a field to add files by hand, uploaded after the issue is created (Phase 5H). |
| 2026-12-21 | IN-02 at the owner's request: the Jira title starts with the customer in brackets, for example `[A고객사] VM 접속 지연 문의`, so the customer shows in Jira lists. |
| 2026-12-21 | ML-03 step 4 at the owner's request: one mail can carry several requests, so a registered mail or its reply can be registered again as a separate issue, also for the same customer, after the reviewer ticks *별개의 이슈 등록 건임을 직접 확인했습니다*. That issue is left out of the mail records. |
| 2026-12-20 | Owner request: names follow what each part does. Containers `intake-web` → `frontend` (nginx) and `admin-api` → `backend`; `n8n` stays beside `backend` for automation. Key `OPSFLOW_ADMIN_WEBHOOK_KEY` → `OPSFLOW_BACKEND_KEY`, database accounts `opsflow_admin` → `opsflow_backend` and `opsflow_app` → `opsflow_n8n` with their password variables, browser paths `/api/admin/v1/…` → `/api/backend/v1/…`. The settings page `/admin/` and the role `admin` keep their names. |
| 2026-12-20 | PX-04 at the owner's request: the JSM route shows the recent requests of the JSM project (last 30 days, up to 50) and the engineer ticks the one to register; registered requests are greyed out with the internal issue key; typing a key stays for older requests (Phase 5H). |
| 2026-12-20 | IN-07 and IN-08 at the owner's request: the intake ID stays only as an internal tag against double registration. The intake web makes it at random instead of from the n8n run number, no longer shows it, and checks an unclear result again by itself once; the `OpsFlow 접수 ID` Jira field is dropped; people use the Jira issue key. |
| 2026-12-20 | Owner decision: Oracle SR sync (area 3, Phase 6) moves to SRFlow, a separate application; OpsFlow manages only the issues it registers. FU-01 (SR part) and FU-04 withdrawn, FU-08 revised. |
| 2026-12-20 | PX-04 at the owner's request: JSM requests become a new intake route (second on the page, after mail), loaded by request key (owner chose this over automatic copying); Phase 5H. |
| 2026-12-20 | AD-03 and PR-05 at the owner's request: from Phase 7 OpsFlow runs on a new operations VM and is reached through an OCI API Gateway limited to company IP ranges instead of SSH forwarding; requests go to a new Jira space; JSM joins as an intake source by request key (owner choice, PX-04). |
| 2026-12-20 | AD-08 at the owner's request: the bot gets `users:read`, `channels:read` and `groups:read` so the settings page shows Slack channels and owners as `name(ID)` (replaces the 2026-12-19 choice of no new scope). |
| 2026-12-20 | Owner decisions: AI-04 the AI judges every open issue each morning (no reuse, up to 60), so clearing AI judgements is removed; AD-04 and AD-05 the global switches are on by default and not turned off from the page, special cases use the per-customer switch; the run list leaves the settings page; AD-10 optional and off. Added the [user manual](user-manual.md). |
| 2026-12-20 | AD-10 at the owner's request: an operations channel is told when the morning briefing or the daytime check did not run or could not post (stage 5F.8). |
| 2026-12-20 | AD-09: the admin API moves from n8n to a separate backend container `admin-api` (owner decision: the settings are not a fixed workflow, so they are deployed as code with tests rather than built as n8n nodes). |
| 2026-12-20 | AD-04 at the owner's request to build the remaining settings: holidays on the settings page for admin and operator; global switches, Jira address, AI reset and members admin only; the last admin kept (5F.5, 5G.4). The navigation is a gear icon for settings, and the logo and *접수 화면으로* go back to the intake page. |
| 2026-12-19 | Sign-in method (MB-02, MB-05) at the owner's request: an OpsFlow sign-in page in the intake web's look, checked by nginx, replaces the browser's Basic authentication box; accounts stay on the VM as PBKDF2 hashes. The owner plans one shared team account with access limited to the company network. |
| 2026-12-19 | Owner decisions for the admin page: it is shown as **설정** (settings), the place for what was done with `psql`, not a separate admin console; owners stay Slack member IDs checked by the test message, with no new Slack scope (AD-08). Stage 5F.4 (customer and owner forms) written, and an [operations runbook](operations-runbook.md) added for customers, owners, people, credentials and routine checks. |
| 2026-12-19 | Added 6 Sign-in and members (MB-01 to MB-06) and Phase 5G at the owner's request: the intake web and the admin page share one sign-in at one entry (the admin page moves to `/admin/` of the intake web) and one member list `opsflow_member` with four roles (engineer added). AD-03, AD-04 and AD-09 revised. Sign-in method stays Basic authentication in the pilot until the owner chooses (MB-02). |
| 2026-12-18 | Added 5 Admin page (AD-01 to AD-10) and Phase 5F at the owner's request: settings now changed with `psql` move to forms in an internal admin page with sign-in, three roles and a change record. The owner approved the plan, so it proceeds with the recommended options (nginx Basic authentication in the pilot, single sign-on for team access later, no new Slack scope at first). AI-18 revised: owners are set in the admin page. |
| 2026-12-17 | People mentioned in Jira are sent to GenAI as role labels (`@MSP담당N`), and so are their names typed as text (AI-05), at the owner's request. |
| 2026-12-17 | Public holidays are not listed; only weekends are skipped (FU-02, AI-13), owner decision. |
| 2026-12-17 | Display at the owner's request: morning briefing group titles get an icon (🛠️ MSP 차례, ✅, ⏳, 🎫, ❓, ⚪, 🙋, 🕒) and a divider (AI-01); in check replies each issue is `key: summary`, then an indented 💬 line with the reason and an indented 👉🏻 line with the AI's next action (AI-17). |
| 2026-12-16 | Check reply wording at the owner's request: no rule icons; each issue is its key and summary, then a sentence such as "MSP가 할 차례인데 1영업일째 기록이 없어요." and the AI's next action (AI-17). |
| 2026-12-16 | Mentions go to each customer's fixed main and backup owner, set in `alert_route`, once at the top of the reply instead of per issue (AI-17, AI-18), at the owner's request. |
| 2026-12-16 | Daytime check moved to once a day at 14:00 KST (AI-13, AI-17, AI-19), at the owner's request: the 09:00 briefing shows everything first and 14:00 points at what was left. An overdue promise is marked in the morning briefing; other conditions wait for the next 14:00. |
| 2026-12-16 | AI-01 wording: the *our turn* group is renamed *MSP's turn* (MSP 차례) at the owner's request; the briefing uses Slack blocks without colour icons: a bold `[<group>] - n건` title and bullets per group, each issue as a plain line with flags as inline-code badges, then one-level bullets `상황:` and `조치:`, and a blank line between groups; 다음 조치 starts with who acts. Slack accepts only one table per message, so per-group tables were dropped. |
| 2026-12-15 | Daytime checks designed (Phase 5E): unassigned, no first record, record gap by AI turn, promise overdue (AI-07) and can close (AI-09) at 13:30 and 16:30 as thread replies under the morning briefing with assignee mentions (AI-13 to AI-19). AI-10 withdrawn because the space is an internal log written by assignees; AI-08, AI-11 and AI-12 stay planned. |
| 2026-12-15 | Added 2A AI briefing and signals (AI-01 to AI-12): AI morning briefing for every open request of routed customers, grouped by whose turn it is, re-analysed only when Jira `updated` changes, behind its own switch; signals AI-07 to AI-12 planned. 2A becomes the current priority. PX-02 note added. |
| 2026-12-15 | Added 1A mail-file intake (ML-01 to ML-10): `.eml`/`.msg` files dropped by the engineer, first mail only, mail subject field, attachments and original file in Jira, header plus quoted-block matching with GenAI help. IN-01 and IN-06 revised. Mailbox connection stays out of scope. |
| 2026-12-17 | 1A, at the owner's request: before a draft is made, the intake web checks a dropped mail against registered mails. The same mail is refused (also by the submit API, claimed together with the intake ID, IN-07), a mail whose earlier attempt has an unknown result is refused (IN-08), and a reply or forward of a registered mail, or a mail with reply signs but no registered original, needs the reviewer to tick *new request*. ML-03 step 2 also matches a quoted name without an address. Mail header lines in the source text carry names only, because the 5D/5E AI reads the description. |
| 2026-12-17 | IN-01, at the owner's request: the intake web splits input by channel. **메일** offers *파일 올리기* (mail file, no text box; the source text is built from the file) or *직접 입력* (text box, no mail checks); **메신저** and **유선** take only typed or pasted text. A mailbox-connected list with checkboxes is a later step. |
| 2026-12-17 | IN-01 and ML-03 step 4, at the owner's request: mail *직접 입력* removed, so mail is taken only as a file and always checked. A reply or forward matched to a registered issue is now refused like a duplicate, with no *new request* tick, because a reviewer could tick it without knowing the issue exists. |
| 2026-12-17 | ML-03 step 4 and ML-07, first step of the duplicate-prevention plan agreed with the owner: mail records carry the customer. The same mail and its replies are refused only for the customer they were registered for, so a mail forwarded on to another customer (for example a vendor notice) can be that customer's first issue. The submit API repeats the check for the chosen customer, so the browser check cannot be skipped. |
| 2026-12-18 | ML-06 and the intake screen, at the owner's request: every file of the mail is uploaded with no per-file checkbox; the type label (본문 이미지, 첨부, 원본 메일) comes first in each row. The registered-mail warning moves out of the mail card, right below it, and says *이미 생성된 Jira 이슈에 이어서 기록하세요*; the tick box now states that the reviewer checked the mail is separate from the named issue and registers it as a new issue, and the note under it asks to review the draft before registering. **파일 빼기** reads **파일 빼기 (이전으로)**. |
| 2026-12-18 | Intake screen, at the owner's request after trying a real mail on the pilot: the first-mail note and the registration verdict are merged into one note below the mail card, with the reply signs as *근거* in short words; the tick for a reply whose original is not registered says the reviewer looked in Jira and found no issue; **초안 만들기** is disabled until a mail file is dropped; the drop area is taller and centred; **파일 빼기 (이전으로)** is an outlined button; more space between the parts of the mail card; *.eml 혹은 .msg* in the page text. |
| 2026-12-18 | Intake screen, at the owner's request: **초안 만들기** is disabled for every channel until there is input (no channel chosen, no mail file, or empty **상세 내용**), with a grey note saying what to do; **상세 내용** and the mail drop area share one hover style (green border only; the drop area fills only while a file is dragged). |
| 2026-12-18 | IN-01 and the intake screen, at the owner's request: a mail file is taken only when dropped on the **메일 파일** area after **메일** is chosen (no longer anywhere on the page, and a drop no longer switches the channel); the hint above the draft button that repeated *choose a channel* is removed; **메일** is selected by default (on open and after *새 접수*), since a mail cannot be registered by mistake without a file. The page lead is shortened to *접수 경로를 고르고 원문을 넣으면, AI 초안을 확인한 뒤 Jira에 등록합니다.* and the channel cards use the same hover as the input areas (green border only). |
| 2026-12-18 | ML-03 step 2, after the owner dropped a real Outlook reply on the pilot: one-line attribution headers (*…님이 작성:*, *On … wrote:*) are recognised as quoted blocks, so the earlier mails are split off from the new text and matched against registered mails. |
| 2026-12-18 | ML-06, at the owner's request: the original `.eml`/`.msg` file is no longer uploaded to Jira; only attachments and inline images are. Only image files are labelled 본문 이미지 (a spreadsheet Outlook gave a content ID was shown as one). |
| 2026-12-14 | Request-side alert becomes a weekday 09:00 morning briefing that repeats every matching issue (FU-05 exception). |
| 2026-12-14 | Request-side follow-up decisions: rules are no assignee and three business days with no Jira update (FU-02 revised, FU-09); FU-06 withdrawn; Slack via a dedicated bot to per-customer channels with no shared channel (FU-07 revised, FU-10); `updated` as last update and the personal-token constraint (FU-11). |
| 2026-12-14 | Moved follow-up reminders (Phase 5B) ahead of the SR archive at the owner's request, starting with the request side. Added FU-06 to FU-08: unassigned and passed-check detection, Slack test channel, request side first. |
| 2026-12-13 | First version. Consolidated goals from the handover notes, including the full-conversation goal for the Phase 6 SR archive. The rollout plan's Phase 6 section still describes metadata-first sync and will be aligned separately. |

---

## 한국어

이 문서는 OpsFlow가 달성해야 할 목표와 범위, 원칙을 계속 관리하는 요구사항 문서입니다. 검증 결과를 기록하는 곳은 아닙니다. 단계 순서와 완료 기준, 실제로 검증한 내용은 [OCI 구축 계획](oci-rollout-plan.md#한국어)을, 워크플로 세부 설계는 [MVP 설계](mvp-design.md#한국어)를 참고하세요. 요구사항이 바뀌면 이 문서를 먼저 고치고 [변경 이력](#변경-이력)에 남깁니다.

요구사항 ID(예: `SR-03`)는 한 번 공개하면 바꾸지 않습니다. 더 이상 쓰지 않는 항목은 ID를 재사용하지 않고 폐기로 표시합니다.

### 목적

고객 요청과 다음 조치가 개인 메일함·메신저·통화 메모에 흩어져 있으면 누가 다음 조치를 해야 하는지 놓치기 쉽습니다. OpsFlow는 이를 내부 Jira Cloud로 모아 MSP 팀이 누락 없이 이어받게 합니다.

### 범위

| 영역 | Phase | 상태(2026-12-22) |
| --- | --- | --- |
| 1. 고객 요청 접수 | 4~5A | 운영 중. 생성 결과 미확정 때 직접 연결하는 복구는 보류 |
| 1A. 메일 파일 접수 | 5C | 운영 중: 메일 파일 읽기, 등록된 메일 거절, 회신 알아보기, 첨부 올리기. 후보·GenAI 보조·연결·메일 필드 미구축 |
| 2. 지연 알림 | 5B | 평일 예약 운영 중. 100건 초과 미검증 |
| 2A. AI 브리핑과 신호 알림 | 5D~5E | 운영 중: 09:00 브리핑과 14:00 확인. 차례 판단과 예정일 규칙(AI-20, AI-21)을 2026-12-22 Publish, 예약 실행은 확인 전 |
| 2B. 유사 이슈와 조치 제안 | 5I | 일부 검증: 2026-12-21부터 운영 VM에서 실행. Jira 댓글 켜기는 확인 전 |
| 3. Oracle SR 아카이브 | 6 | **OpsFlow 범위 밖**(2026-12-20, 소유자): 별도 앱 SRFlow가 SR을 Jira SR 스페이스로 동기화. SR-01~14는 그 앱의 참고로 남김 |
| 4. 운영과 확장 | 7~8 | 운영 중: 운영 환경 구축 완료(2026-12-22), API Gateway로 접속, 여러 고객사 연결 |
| 5. 관리자 페이지 | 5F | 운영 중: 2026-12-20부터 운영 VM의 설정 화면. 조용한 실패 알림은 선택이고 꺼 둠 |
| 6. 로그인과 회원 | 5G | 일부 운영 중: 로그인 하나, 회원 목록 하나, 팀 공용 계정 하나. SSO 미구축 |

이 표의 우선순위와 상태는 요약입니다. 실제 검증 기록은 구축 계획을 기준으로 합니다.

#### 1. 고객 요청 접수

- **IN-01** 엔지니어가 직접 고른 메일 파일을 끌어다 놓거나([1A](#1a-메일-파일-접수) 참고), 선택한 메신저 내용이나 통화 메모를 내부 폼에 붙여넣습니다. 모든 메일이 중복·첫 메일 확인(ML-02, ML-07)을 거치도록 메일은 파일로만 받고, 메신저·유선은 직접 입력합니다. 메일함 연결·자동 수집, 전달, 자동 답장은 하지 않습니다.
- **IN-02** AI는 제목, 원문에 명시된 경우에만 고객사·고객담당자, 내용에 맞춰 이름과 개수(1~4개)가 바뀌는 요약 불릿을 제안합니다. 고객 요청은 현상과 조치 요청, OCI 공지는 일정과 영향, MSP 자체 발견은 관찰과 후속 조치 중심입니다. 모르는 값은 비워 둡니다. Jira 제목은 `[<고객사>] <제목>`으로 등록합니다.
- **IN-03** Jira에 쓰기 전에 사람이 모든 제안값을 검토하고 수정합니다. Jira에는 AI 원본이 아니라 검토한 값으로 등록합니다. 검토자는 같은 팀 그룹에서 담당자(정)와, 선택으로 참여자(부)를 고릅니다(참여자는 2026-12-21 소유자 요청으로 추가).
- **IN-04** 고객사·발생 경로 선택지는 Jira의 현재 생성 메타데이터에서 가져옵니다. 고객사 옵션 ID를 워크플로에 하드코딩하지 않습니다.
- **IN-05** 소통 채널(Jira 필드 `소통 채널`, 이전 이름 `요청접수채널`)은 발생 경로와 별개이며, 우리가 먼저 연락한 경우를 포함해 모든 발생 경로에서 첫 화면의 접수 경로를 기록합니다. 연락 방향은 발생 경로가 나타냅니다. 시작일은 고객이 연락했거나 우리가 먼저 연락한 날입니다. 원문에 날짜가 분명할 때만 AI가 미리 채우고, 아니면 비워 두며, 사람이 반드시 확인합니다. 날짜만 기록합니다. 고객담당자는 텍스트 필수, 참여자(부 담당자)는 선택입니다.
- **IN-06** 원문은 검토한 불릿 아래 구분선을 두고 그 밑에 일반 본문으로, 줄바꿈을 유지해 보존합니다. 그래서 Jira에서 표와 사진을 이어 넣을 수 있습니다(2026-12-24 소유자 요청으로 변경, 이전에는 코드 블록). 탭으로 나뉜 줄은 표로 바꿉니다. 이 형태로 Jira 한도를 넘는 긴 원문은 코드 블록에 넣습니다. 메일 파일의 표와 사진을 자동으로 제자리에 넣는 것과 원본 서식은 이후 요구사항입니다. 메일 파일은 첨부와 본문 이미지를 Jira 첨부로 보존합니다(ML-06). 메신저와 유선은 엔지니어가 파일(예: 메신저로 받은 캡처)을 직접 올릴 수 있고, 새 이슈에 첨부로 올라가며 AI 초안에는 넣지 않습니다(2026-12-21, 소유자 요청).
- **IN-07** 제출마다 접수 ID를 둡니다. 접수 웹이 초안마다 무작위로 만드는 내부 꼬리표입니다(순번 아님). Jira 생성 호출 전에 PostgreSQL에서 선점하고, 반환된 Jira 키와 연결합니다. 같은 ID로는 이슈를 다시 만들지 않습니다. 사람에게 보여 주지 않고 Jira에도 저장하지 않으며, 사람은 Jira 이슈 키를 씁니다(2026-12-20 소유자 결정).
- **IN-08** 생성 결과가 불명확하면 무조건 재시도하지 않습니다. 같은 시각에 같은 제목으로 만든 기존 Jira 이슈를 찾아 연결한 뒤에만 재시도를 검토합니다. 검색 결과가 한 번 비었다고 생성되지 않았다고 판단하지 않습니다.
- **IN-09** 기존 고객용 JSM과 포털은 그대로 유지합니다.

#### 1A. 메일 파일 접수

2026-12-15 추가. 목표는 대화의 **첫 메일**(받은 메일이든 보낸 메일이든)만 Jira 이슈로 등록하고, 이미 Jira에 있는 건의 회신·전달은 새 이슈로 만들지 않고 알아보는 것입니다.

- **ML-01** 엔지니어가 접수 웹에 메일 파일을 하나 이상 끌어다 놓습니다. `.eml`(그룹웨어 웹메일의 원문 받기) 또는 `.msg`(클래식 Outlook에서 메일을 끌어낸 파일)입니다. 파일은 브라우저에서 읽습니다. 붙여넣기 입력은 그대로 둡니다. 메일함 연결, IMAP 조회, 전달용 주소는 쓰지 않습니다.
- **ML-02** 대화의 첫 메일만 새 이슈를 만듭니다. 등록된 건의 회신·전달은 제목을 고치거나 `RE:`/`FW:` 접두어를 지웠더라도 새 이슈를 만들지 않습니다.
- **ML-03** 첫 메일 판별은 아래 순서로 하고, 결과마다 근거를 검토자에게 보여 줍니다.
  1. **헤더:** `In-Reply-To`나 `References` 값이 저장된 Message-ID와 같으면 그 이슈의 메일입니다. 아무것과도 맞지 않는 값이 있어도 첫 메일은 아닙니다.
  2. **본문 인용 블록:** 인용된 머리글 블록(보낸 사람, 보낸 시각, 제목)을 모두 찾아 저장된 메일과 비교합니다. 발신자 주소와 접두어를 뗀 제목은 정확히 같아야 하고, 시각은 분 단위까지 같아야 합니다. 인용 블록에 주소 없이 이름만 있으면 제목과 분 단위 시각만으로 맞춥니다. 한 줄짜리 인용 머리글(Gmail·웹 Outlook의 *2026년 12월 1일 (화) 오후 5:14, 이름 <주소>님이 작성:*이나 *On …, name <address> wrote:*, 세 줄까지 접혀 있어도 됨)도 인용 블록으로 보며, 제목이 없으므로 지금 메일의 접두어를 뗀 제목을 씁니다.
  3. **후보:** 회신·전달 접두어(뒤에 공백이 있든 없든, 반복되든, 영문이든 한글이든)를 뗀 제목, 발신자, 고객사로 같은 건일 수 있는 최근 미완료 이슈를 보여 줍니다.
  4. **사람이 결정:** 같은 Message-ID(ML-07)와, 1·2단계로 등록된 메일에 맞춰진 회신·전달은 자동으로 막고 그 메일을 등록한 고객사로는 새 건으로 등록할 수 없습니다. 검토자가 *별개의 이슈 등록 건*을 체크한 경우에만(예: 한 메일에 요청 두 건, 공고를 다른 고객사에 다시 전달) 새 이슈가 될 수 있고, 등록 API가 고른 고객사로 다시 확인합니다. 같은 고객사의 별개 건은 메일 기록에 남기지 않습니다. 회신 신호는 있는데 등록된 원래 메일을 찾지 못한 경우에만 검토자가 새 요청인지 정합니다.
- **ML-04** 형식이 제각각인 부분은 GenAI를 씁니다. 본문을 새로 쓴 부분과 인용된 이전 메일로 나누고, 인용 머리글 블록을 읽고, 메일 성격(첫 메일, 회신, 전달, 회신이지만 새 요청, 불확실)을 근거 한 줄과 함께 분류하고, 정확히 맞는 건이 없을 때 후보 이슈의 순위를 매깁니다. 모델이 뽑은 값은 메일에 글자 그대로 있는지 코드로 확인한 뒤에만 쓰고, ID와 시각 비교는 모델이 아니라 코드가 합니다. 기존 초안 호출에는 새로 쓴 부분만 넣습니다.
- **ML-05** 메일 제목은 Jira 필드로 따로 두지 않고 설명에만 적습니다(2026-12-24 소유자 요청으로 변경). Message-ID는 Jira 텍스트 필드 `메일 Message-ID`에 저장합니다. 설명의 원문 맨 위에 발신자, 수신자, 보낸 시각, 제목을 적습니다. 이슈 요약(제목)은 지금처럼 검토한 제목을 씁니다.
- **ML-06** 서명 로고 같은 인라인 이미지를 포함해 메일의 모든 파일을 기본으로 Jira 첨부로 올립니다. 파일별로 고르지 않습니다(2026-12-18 소유자 요청으로 변경). 새로 쓴 글 아래 붙은 이전 메일에만 있는 사진은 검토자가 이전 메일 인용을 넣기로 했을 때만 올리고, 뺀 개수를 화면에 알립니다. 사진의 자리를 알 수 없으면 올립니다(2026-12-24 소유자 요청으로 변경). 원본 `.eml`·`.msg` 파일 자체는 올리지 않습니다(2026-12-18 소유자 요청으로 변경). 본문 이미지는 이미지 파일만 해당하며, Outlook이 본문용 ID를 붙인 문서 파일도 첨부로 표시합니다. Jira 크기 제한을 넘는 파일은 결과 화면에 알리고, 조용히 빼지 않습니다.
- **ML-07** 등록하거나 연결한 메일마다 Message-ID, 발신자, 보낸 시각, 정규화한 제목, Jira 키를 PostgreSQL에 저장합니다. 고객사도 함께 저장하며, 같은 고객사로는 같은 Message-ID로 이슈를 다시 만들지 않습니다. Message-ID가 없는 메일은 발신자·보낸 시각·제목 조합을 키로 씁니다.
- **ML-08** 우리가 먼저 보낸 첫 메일(발신자가 우리 도메인)도 같은 방식으로 등록합니다. 고객담당자는 수신자에서, 발생 경로는 우리가 먼저 연락한 경우로, 시작일은 메일 `Date` 헤더의 업무 시간대 날짜로 제안하고 검토자가 확인합니다.
- **ML-09** 회신을 기존 이슈에 연결하면 그 메일 정보도 저장해서(ML-07) 다음 회신이 헤더나 인용 블록으로 맞춰지게 합니다. 회신 내용을 Jira 댓글이나 첨부로 남기는 것은 나중에 따로 정합니다(FU-11도 바뀌기 때문).
- **ML-10** GenAI에는 메일 텍스트만 보내고 첨부는 보내지 않습니다. OpsFlow DB에는 대조용 메일 정보만 두고 본문과 파일은 두지 않습니다. 실제 메일은 PR-04 승인 뒤에만 쓰고, 개발은 엔지니어 본인 계정끼리 주고받은 가상 메일로 합니다.

#### 2. 지연 알림

- **FU-01** 고객 응대 기한과 SR 다음 조치 기한을 따로 계산합니다. *SR 부분 폐기(2026-12-20): OpsFlow는 요청 스페이스만 추적하고, SR 기한은 별도 SR 앱이 맡습니다.*
- **FU-02** 약속한 기한을 우선하고, 없으면 설정 가능한 기본값을 적용합니다. 요청 쪽(2026-12-14): 주말을 뺀 3영업일 동안 Jira 업데이트가 없을 때. `alert_holiday`에 등록한 휴일도 뺍니다(2026-12-22부터 성탄절과 신정).
- **FU-03** 봇 댓글, 정기 동기화, 상대편 기록의 갱신은 어느 쪽 기한도 초기화하지 않습니다.
- **FU-04** *폐기(2026-12-20):* OpsFlow는 SR 스페이스를 읽지 않으므로 요청과 연결된 SR을 한 알림으로 묶지 않습니다.
- **FU-05** 재실행해도 같은 미해결 조치에 대한 알림을 중복으로 보내지 않습니다. *예외(2026-12-14): 요청 쪽 알림은 평일 아침 브리핑으로, 실행마다 조건에 걸린 이슈 전체를 일부러 다시 보냅니다. `alert_sent`에 이력을 남깁니다.*
- **FU-06** *폐기(2026-12-14).* Jira에 다음 확인일을 평소 기록하지 않아 확인일 경과 규칙을 뺐습니다. FU-09로 대체합니다.
- **FU-07** 전용 Slack 앱(OpsFlow)이 봇 토큰(`chat:write`)으로 고객사별 내부 Slack 채널에 보내며, 채널은 채널 ID로 찾습니다. 공통 채널은 두지 않습니다. 봇 토큰은 n8n 자격 증명에만, 채널 ID는 비공개 DB에만 두고 저장소·Jira·실행 기록 내보내기에 넣지 않습니다. *(2026-12-14 수정, 이전에는 웹훅으로 테스트 채널 한 곳)*
- **FU-08** SR 스페이스 없이 요청 쪽을 먼저 구축하고 검증합니다. *2026-12-20 수정:* SR 다음 조치 기한과 연결 건 묶음 알림(FU-01, FU-04)은 OpsFlow에서 하지 않습니다.
- **FU-09** 요청 쪽 규칙은 두 가지입니다. 담당자가 없는 미완료 요청, 3영업일 동안 Jira 업데이트가 없는 미완료 요청.
- **FU-10** 경로가 등록되지 않은 고객사, 봇이 들어가 있지 않은 채널, 전송 실패는 Slack에 보내지 않고 실행마다 비공개 DB와 n8n 실행 목록에 기록합니다.
- **FU-11** n8n이 Jira에 쓰는 것이 이슈 생성뿐이고 알림은 Slack에만 쓰는 동안에는 Jira의 `updated` 값을 마지막 업데이트로 봅니다. n8n이 Jira에 댓글·동기화 등을 쓰게 되면 변경 이력을 기준으로 바꾸고 n8n이 기록한 변경을 뺍니다. 2026-12-19부터 Jira 호출은 서비스 계정 `opsflow-bot`으로 하므로, 계정 ID로 이 계정의 댓글을 사람의 댓글과 구분할 수 있습니다. 유사 이슈 댓글(SG-05)은 이 방법으로 뺍니다(SG-07).

#### 2A. AI 브리핑과 신호 알림

2026-12-15 추가. 규칙 브리핑(FU-09)은 방치된 이슈는 잡지만 무엇을 하면 되는지는 거의 알려 주지 않았습니다. GenAI가 열린 이슈의 본문과 댓글을 읽고 그 내용으로만 알 수 있는 판단을 합니다. AI는 제안만 하고 실행하지 않습니다(PR-02).

**아침 브리핑 (구현, Phase 5D)**

- **AI-01** AI를 켜면 평일 브리핑에 규칙에 걸린 건만이 아니라 경로가 있는 고객사의 열린 요청 전체를 보냅니다. 줄마다 지금 상황 한 줄과 다음 조치를 붙이고, 누구 차례인지에 따라 *MSP 차례*, *완료 처리 가능*, *고객 회신 대기*, *Oracle 대기*, *판단 어려움*으로 묶습니다. 담당자 없음과 3영업일 규칙(FU-09)은 줄의 표시로 남깁니다.
- **AI-02** Jira의 글은 모두 MSP 엔지니어가 쓰므로, 고객이나 Oracle 차례인지는 엔지니어가 기록한 내용으로 추론합니다. 경과일과 규칙은 모델이 아니라 코드가 계산합니다. 모델은 판단마다 근거(어느 댓글인지)도 돌려주며, 근거는 저장만 하고 Slack에는 올리지 않습니다.
- **AI-03** AI는 Jira 상태·담당자·필드를 바꾸지 않고 댓글도 쓰지 않으므로 FU-11은 그대로 유효합니다. Slack 메시지에 상황 문구가 AI 제안이라고 적습니다. *예정된 예외(2026-12-21, SG-05):* 유사 이슈 제안과 후속 한 번은 `opsflow-bot`이 댓글로 쓸 수 있습니다. SG-07의 규칙 변경을 마친 뒤에만 켭니다. 상태와 필드는 계속 바꾸지 않습니다.
- **AI-04** *(2026-12-20 수정)* 연결된 고객사의 열린 이슈를 매일 아침 모두 다시 분석합니다. 이슈가 바뀌지 않았어도 전에 한 판단을 다시 쓰지 않습니다. 판단은 14:00 확인을 위해 비공개 DB(`ai_issue_insight`)에 저장하고 본문·댓글 원문은 저장하지 않습니다. 실행 한 번에 최대 60건을 분석하고, 나머지는 그날 판단 없이 보입니다.
- **AI-05** AI는 별도 스위치(`alert_setting.ai_enabled`, 기본 꺼짐)로 켭니다. 끄면 기존 규칙 브리핑과 똑같습니다. 경로가 있는 고객사의 이슈만 분석합니다. 이슈 제목, 상태, 담당자 유무, 날짜, 본문, 최신 댓글 최대 50개(2026-12-22 전에는 10개)만 보냅니다. 고객사 이름과 댓글 작성자는 보내지 않습니다. Jira에서 멘션한 사람은 역할 표시(`@MSP담당1`, `@MSP담당2`, 한 이슈 안에서 같은 사람은 늘 같은 표시)로 바꾸고, 그 사람의 이름이 글자로 적힌 곳도 같은 표시로 바꿉니다(2026-12-17). 멘션한 적 없이 글자로만 적은 이름(예: 고객·Oracle 엔지니어 이름)은 코드가 알아볼 수 없어 그대로 갈 수 있습니다. 실데이터는 PR-04 승인이 먼저입니다.
- **AI-06** 어떤 이슈의 AI 분석이 실패해도 브리핑은 보내고, 그 이슈는 규칙 표시와 함께 *AI 판단 없음*에 둡니다. 실패는 `alert_run.detail`에 기록합니다.
- **AI-20** *(2026-12-22)* AI는 본문부터 마지막 댓글까지 순서대로 읽고, 누가 누구에게 무엇을 요청했고 처리됐는지 흐름을 먼저 정리합니다. 차례는 아직 열려 있는 가장 나중의 요청을 누가 했고 누가 답해야 하는지로 정합니다. 엔지니어가 등록했더라도 고객이나 Oracle의 말을 옮겨 적은 글은 그쪽의 말로 봅니다. 옮겨 적은 표시가 없으면 엔지니어가 직접 쓴 말이고, 고객 요청의 범위나 일정을 되묻는 말은 MSP가 고객에게 한 질문으로 봅니다. 고객이 답하면서 검토나 회신을 부탁하면 *MSP 차례*이고, 누가 한 말인지 가릴 수 없는 요청도 *MSP 차례*로 둡니다. `고객 안내 완료`처럼 주어 없는 짧은 댓글은 엔지니어의 처리 기록이고 그 앞의 요청에 답한 것으로 보며, 차례는 남은 일로 정합니다. AI가 가장 나중의 요청을 MSP가 답할 것으로 읽고도 *고객 회신 대기*나 *완료 처리 가능*으로 답하면 코드가 *MSP 차례*로 바로잡습니다. 확정된 작업 날짜가 아직 남은 이슈는 *완료 처리 가능*이 아니며, AI가 그렇게 답하면 역시 코드가 *MSP 차례*로 바로잡습니다. 같은 기록에는 되도록 같은 판단이 나오게 temperature를 0으로 둡니다.
- **AI-21** *(2026-12-22)* *예정일 기준:* 작업 날짜나 약속이 남은 이슈는 14:00 확인에서 *기록 공백*(AI-16) 대신 같은 1~2영업일 기준으로 *예정일 대기 중*이라고 안내합니다. 예정일 3영업일 전과 직전 영업일에 한 번씩 미리 알리고, 날짜가 지났는데 새 댓글이 없으면 *약속일 경과*(AI-07)로 알립니다. 시각이 없는 날짜는 그날 18:00까지로 봅니다. 아침 브리핑은 지금처럼 열린 이슈를 표시와 함께 모두 보냅니다.

**업무 중 확인 알림 (구현, Phase 5E, 소유자 결정 2026-12-15)**

요청 스페이스는 내부 이슈 기록용입니다. 진행자가 진행 상황을 댓글로 남기고 고객은 직접 쓰지 않습니다. 그래서 댓글이 없다는 건 기록이 빠졌다는 뜻이고, 업무 중 확인은 고객 반응을 쫓는 대신 진행자가 기록을 챙기도록 짚어 줍니다. 고객사 채널에는 이벤트·임계치 알람도 오므로 횟수와 소리를 최소로 둡니다.

- **AI-13** 09:00 브리핑으로 열린 이슈 전체를 본 뒤, 영업일 14:00(KST)에 하루 한 번 확인합니다(주말과 등록한 휴일 제외, 2026-12-22). 업무 시간은 09:00~18:00(KST)이고, 1영업일은 업무 시간 9시간입니다.
- **AI-14** *미배정:* 열린 요청이 생성 후 업무 시간 2시간이 지나도록 담당자가 없음. 규칙만 사용.
- **AI-15** *첫 기록 없음:* 담당자가 정해지고(변경 이력의 지정 시각) 업무 시간 4시간이 지나도록 댓글이 없음. 규칙만 사용.
- **AI-16** *기록 공백:* AI 판단이 *MSP 차례*나 *판단 어려움*이면 1영업일, *고객 회신 대기*나 *Oracle 대기*면 2영업일 동안 댓글이 없음. 필드 수정은 진행 기록이 아니므로 Jira `updated`가 아니라 마지막 댓글 시각으로 셉니다. 차례는 AI-01 판단을 씁니다.
- **AI-07** *약속일 경과:* AI가 댓글에서 날짜가 있는 약속(예: "금요일까지 회신")을 읽었는데, 그 날짜가 지나도록 이후 댓글이 없음. 시각이 없는 약속은 그날 18:00까지로 봅니다. AI는 이후 댓글로 지켜진 것이 확인되지 않은 약속만 돌려줍니다. FU-02의 "약속한 기한 우선"을 구현합니다.
- **AI-09** *완료 처리 가능:* AI가 마지막 댓글을 조치 완료로 판단했는데(차례 *완료 처리 가능*) 이슈가 열려 있음.
- **AI-17** *전달:* 하루 한 번 고객사별로 그날 아침 브리핑 메시지에 스레드 답글 하나를 답니다. 맨 위 한 줄에 고객사 정 담당과 부 담당을 멘션하고, 그 아래 최대 10건을 이슈 키 링크와 요약, 고른 이유를 말하는 문장, AI 분석의 다음 조치로 씁니다. 그날 브리핑이 없었으면 채널 메시지 하나로 보냅니다. 걸린 게 없으면 보내지 않습니다.
- **AI-18** *멘션:* 고객사마다 정 담당과 부 담당이 정해져 있고, Slack 멤버 ID로 `alert_route`에 저장합니다. 운영자는 관리자 페이지에서 넣고(AD-01), Phase 5F 구축 전까지는 `psql`로 넣습니다. 확인 답글 맨 위에서 두 사람을 한 번 멘션하고, 이슈 줄에는 멘션을 달지 않습니다. 멘션을 위해 Slack 권한을 추가하지는 않습니다(관리자 페이지는 AD-08). 담당을 정하지 않았으면 답글을 채널에도 함께 보내 누군가 보게 합니다.
- **AI-19** *한 번만:* 조건마다 처음 참이 된 뒤 첫 확인에서 한 번만 알립니다. 기한 지난 약속은 아침 브리핑에도 표시하고, 그 뒤 확인에서는 다시 보내지 않습니다. 이슈·규칙·기준(생성, 지정, 마지막 댓글, 약속)을 `alert_sent`에 기록하고, 새 댓글이나 새 지정이 생기면 기준이 바뀝니다.
- **AI-01 표시:** 밤사이 기한이 지난 약속을 놓치지 않도록 아침 브리핑에도 약속일 경과(AI-07)를 표시합니다.

**바뀌거나 보류한 항목 (2026-12-15)**

- **AI-10** *폐기.* 고객 신호는 진행자가 기록해야 Jira에 나타나므로, 당일 알림은 진행자 자신의 댓글을 되풀이하게 됩니다. 긴급 표현은 나중에 아침 브리핑 정렬에만 쓸 수 있습니다.
- **AI-08**(예정 작업), **AI-11**(여러 고객사 같은 증상), **AI-12**(정보 부족)는 예정으로 두고 업무 중 확인에는 넣지 않습니다.

#### 2B. 유사 이슈와 조치 제안

2026-12-21 소유자 요청으로 추가. 상태: 2026-12-21부터 두 워크플로가 운영 VM에서 실행 중. Jira 댓글 켜기는 확인 전. 실데이터는 PR-04 대상. 구축 가이드: [Phase 5I](phases/phase-5i.md#한국어).

- **SG-01** *카드:* 요청 스페이스의 모든 이슈(열린 이슈와 해결된 이슈)에 짧은 AI 카드를 둡니다. 요청 종류, 대상, 작업 목적, 증상, 오류 코드·메시지, 계기, 진행 흐름(엔지니어 댓글에서 읽은 제약, 제외한 방안, 정한 방향), 원인, 조치, 결과, 기록 충분 여부입니다. 고객사는 이름이 아니라 Jira 옵션 ID로 두고, 제목의 `[고객사]` 머리말은 뗍니다.
- **SG-02** *최신 유지:* 처음 한 번 모든 이슈를 읽고(백필), 그 뒤 30분마다 제목, 본문, 상태, 해결, 엔지니어 댓글이 바뀐 이슈만 다시 만듭니다.
- **SG-03** *찾기:* 신규 이슈(하루 안에 만들어지고 열려 있음)를 같은 모양으로 정리하고, 벡터 검색으로 가까운 카드 30개를 AI에 보내 최대 3건을 고릅니다. 고른 건은 Jira에서 원본과 엔지니어 댓글을 다시 읽어 AI가 한 번 더 확인합니다. 신규 이슈도 바로 임시 카드로 저장해, 함께 또는 연달아 등록된 이슈끼리 같은 실행이나 다음 실행에서 서로 찾습니다.
- **SG-04** *비슷함의 기준:* 대상과 작업 목적(또는 증상)이 같고 오류 코드나 계기도 같으면 *같은 문제*, 대상과 작업 목적(또는 증상)이 같거나 대상은 달라도 오류 코드가 같으면 *참고할 만함*입니다. 대상이 같아도 작업 목적이 다르면(예: 버킷 백업과 버킷 생성) 다른 작업입니다. 신규 이슈에 있는 정보로 판단하고, 후보의 진행 흐름은 다른 작업을 빼는 데만 씁니다. 대상, 고객사, 요청자, 제목 단어 몇 개만 같으면 비슷하다고 보지 않습니다. 최대 3건이고 약한 건은 보여 주지 않습니다.
- **SG-05** *전달:* `opsflow-bot`이 신규 이슈에 `[OpsFlow AI 제안]` 댓글 하나를 남깁니다. 사례는 목록 하나로, 같은 고객사 사례를 먼저 적습니다. 사례마다 `이슈 키 : [고객사] 제목 (상태, 등급)` 한 줄(링크)과, 그 아래 하위 불릿으로 근거(한 문장), 증상, 해결된 건의 원인·조치 또는 진행 중인 건의 진행 내용, 먼저 확인할 점을 적습니다(2026-12-25 변경. 전에는 같은 고객사와 다른 고객사로 나누고 다른 고객사 이름과 제목은 쓰지 않음). 맞는 건이 없으면 댓글을 남기지 않습니다. 댓글에 적은 진행 중 건이 해결되고 신규 이슈가 아직 열려 있으면 원인·조치를 담은 후속 댓글을 한 번 남깁니다.
- **SG-06** *스위치:* `similar_enabled`는 두 워크플로를 켜고, `similar_comment_enabled`는 제안 워크플로가 Jira에 쓰게 합니다. 댓글이 꺼져 있으면 댓글을 만들어 n8n 실행 결과에만 보여 줍니다(dry run).
- **SG-07** *다시 읽지 않기:* `opsflow-bot`이 쓴 댓글은 프롬프트가 아니라 코드에서 계정 ID로 걸러, 모든 AI 입력(카드, 제안, 아침 분석 AI-01, 업무 중 확인)과 기록 규칙(FU-09 3영업일, AI-15 첫 기록, AI-16 기록 공백)에서 뺍니다. `similar_comment_enabled`를 켜기 전에 마칩니다. 구축 단계: [Phase 5I의 5I.9](phases/phase-5i.md#5i9-댓글-켜기). `opsflow-bot`의 후속 댓글이 이슈의 마지막 변경이면 3영업일 규칙은 이슈 카드가 마지막으로 바뀐 시각부터 셉니다(카드는 봇 댓글을 보지 않음).
- **SG-10** *AI 전에 가리기:* 멘션 이름은 역할 표시로(AI-05), 이슈 본문과 댓글의 이메일, 링크, 전화번호, IP 주소, OCID, 등록된 고객사 이름, OpsFlow 회원 이름, 직함이 붙은 이름은 AI를 부르기 전에 코드에서 바꿉니다. 직함 없이 적힌 이름은 남을 수 있습니다.
- **SG-08** *저장:* 카드와 벡터, 그리고 제안의 상태값(처리 여부, 후속 댓글용 연결)만 저장합니다. 제안 내용, 이슈 본문, 댓글은 저장하지 않습니다.
- **SG-09** *저장소:* 지금 쓰는 PostgreSQL 17 컨테이너에 pgvector(이미지 `pgvector/pgvector`)를 씁니다. 새 서버나 관리형 서비스는 두지 않습니다.

#### 3. Oracle SR 아카이브

> **OpsFlow 범위 밖(2026-12-20, 소유자 결정).** Oracle SR 모니터링과 Jira SR 스페이스 동기화는 OpsFlow가 아닌 별도 앱 SRFlow가 맡습니다. 두 Jira 스페이스는 `고객사` 필드 같은 Jira 설정만 같이 씁니다. SR-01~14는 그 앱의 참고로 그대로 남기고, OpsFlow에서는 만들지 않습니다.

- **SR-01** 승인된 OCI 테넌시 한 곳의 Support 메뉴에서 보이는 SR 목록·상세·대화 전체를 별도 내부 Jira SR 스페이스로 단방향 동기화합니다.
- **SR-02** Jira SR 스페이스는 팀 내부 아카이브이자 고객 요청 Jira에서 링크로 참고하는 곳입니다. 실시간 확인, 실제 답변, 상태 변경은 운영자가 MOS(My Oracle Support)에서 직접 합니다. Jira → MOS 쓰기와 고객 요청 상태 연동은 하지 않습니다.
- **SR-03** 대화 메시지는 본문 전체, 순서, 원 작성자, 원 시각을 가능한 원형 그대로 보존합니다. AI 요약이나 발췌로 원문을 대신하지 않습니다.
- **SR-04** 첨부·이미지·표는 API가 실제로 어디까지 제공하는지 별도로 검증하고, 항목마다 일치 / 미제공 / 미검증으로 기록합니다.
- **SR-05** 메타데이터만 들어간 상태는 완료가 아닙니다. 원문을 확보하지 못하면 범위를 줄이기 전에 소유자에게 알리고 결정을 받습니다. 본문만 가능한 경우 MOS 링크를 포함한 텍스트 보관안은 소유자가 결정합니다.
- **SR-06** SR 하나는 Jira 이슈 하나이며 테넌시 + SR 번호로 매핑합니다. 원본 메시지 하나는 Jira 댓글 하나이며 원본 활동 ID로 중복을 막습니다.
- **SR-07** 같은 SR 안의 메시지는 순서대로 처리합니다. 다른 SR은 필요하면 제한된 병렬로 처리합니다.
- **SR-08** Jira 시스템 필드에 원 작성자·시각을 넣을 수 있다고 가정하지 않습니다. 가져온 계정·시각과 원본 작성자·시각을 구분해 표시합니다.
- **SR-09** 조회 실패나 누락을 종료 또는 삭제로 해석하지 않습니다.
- **SR-10** 실시간보다 초기 백필 + 주기적 증분 동기화를 우선 검토합니다. 일반 답변이 목록의 갱신 시각을 실제로 바꾸는지 확인하기 전에는 시간 필터만 믿지 않습니다.
- **SR-11** PostgreSQL에는 매핑, 체크포인트, 재처리 상태만 두고 대화 원문을 중복 저장하지 않습니다.
- **SR-12** 파일, 긴 본문, 줄바꿈, 한국어, 중복을 가상 데이터로 왕복 검증합니다. 조용히 잘라내지 않습니다.
- **SR-13** n8n과 분리된 Python/OCI SDK 서비스로 전용 읽기 전용 계정을 사용합니다. 별도 서버에 올리는 방안과 기존 파일럿 Docker Compose의 독립 서비스로 올리는 방안을 비교합니다.
- **SR-14** 개발 환경에서 읽기 전용 조회를 먼저 확인합니다. 그 확인과 소유자 승인 전에는 서비스 배포, Jira 생성, 대량 백필을 시작하지 않습니다.

#### 4. 운영과 확장

- **PX-01** 확장 전에 승인된 고객사 한 곳에서 제한된 파일럿을 합니다. *2026-12-20 소유자 결정으로 변경: 처음부터 여러 고객사를 연결합니다.*
- **PX-02** 규칙 기반 알림을 먼저 켭니다. 이후 AI가 승인된 데이터만으로 다음 담당 주체·조치·근거·확인일을 제안할 수 있습니다. *요청 쪽 규칙은 켜져 있고(Phase 5B), AI 제안은 [2A](#2a-ai-브리핑과-신호-알림)에 정합니다.*
- **PX-03** Jira 등록, SR 동기화, 알림은 각각 독립적으로 멈출 수 있어야 합니다.
- **PX-04** 확장 시 고객사를 추가하고, 기존 JSM 요청은 원본 ID로 중복을 막는 입력 전용으로만 연동합니다. Phase 5H(2026-12-20)로 구현: 엔지니어가 접수 웹의 최근 요청 목록에서 JSM 요청을 고릅니다(또는 번호로 불러옵니다). OpsFlow는 제목, 요청자, 내용만 읽고(2026-12-21부터 댓글은 읽지 않음) JSM에 쓰지 않으며, JSM 요청 번호 하나는 한 번만 등록합니다. 요청을 만들 때 올린 첨부파일은 메일 파일처럼 새 이슈에 첨부로 옮기고, 나중에 댓글로 올린 파일은 옮기지 않습니다(2026-12-21, 소유자 요청).

#### 5. 관리자 페이지

2026-12-18 소유자 요청으로 계획했습니다. 소유자가 열린 선택지를 따로 고르지 않고 계획을 승인해 권장안으로 진행하며, 아직 열린 부분은 AD-03, AD-04, AD-08에 적었습니다.

- **AD-01** 지금 운영자가 `psql`로 바꾸는 설정을 내부 관리자 페이지의 입력 폼과 버튼으로 추가·수정·삭제합니다: 고객사와 Slack 채널 연결, 채널 변경, 정·부 담당, 고객사별 켜기·끄기, 연결 해제, 알림·AI·업무 중 확인 스위치, Jira 사이트 주소, AI 판단 전체 다시 하기, 관리자 계정. `psql`은 마이그레이션, 첫 관리자 계정, 관리자 페이지 장애 시 복구에만 씁니다.
- **AD-02** 고객사 목록은 Jira의 현재 고객사 옵션에서 읽습니다(IN-04). 관리자 페이지는 옵션에 채널과 담당자를 붙이기만 하고 고객사 이름을 새로 만들지 않습니다. Jira에는 있는데 경로가 없는 고객사는 미연결로 보여 줘서, 새 고객사가 알림에서 조용히 빠지지 않게 합니다(FU-10).
- **AD-03** *접근*(2026-12-19 수정): 관리자 페이지는 접수 웹 nginx가 같은 OpsFlow 로그인(MB-01, MB-02) 뒤에서 `/admin/`으로 제공합니다. 접수 웹과 같은 방법으로 접속합니다. 파일럿은 OCI Bastion과 SSH 포워딩, Phase 7부터는 회사 IP 대역만 HTTPS로 받아 VM 사설 주소로 넘기는 OCI API Gateway입니다(2026-12-20 소유자 결정). 인터넷 전체에는 열지 않습니다(PR-05). nginx는 n8n으로 보내는 사용자 헤더를 항상 덮어쓰고, 관리자 API는 접수 웹과 다른 Webhook 키를 씁니다.
- **AD-04** *역할*(2026-12-19 수정): MB-03의 회원 역할을 씁니다. 관리자 페이지에서 관리자는 회원을 포함해 전부, 운영자는 고객사 채널·담당자·고객사별 켜기와 끄기·휴무일·테스트 메시지를 바꾸고(휴무일은 2026-12-20 추가), 엔지니어와 조회는 읽기만 합니다. 전체 스위치는 모든 고객사에 기본 적용되고 화면에서 끄지 않습니다(2026-12-20 소유자 결정. 특수한 경우는 고객사별 스위치). 다시 켜기, Jira 링크 주소, 회원은 관리자만 바꾸고, 켜진 마지막 관리자는 역할을 내리거나 끌 수 없습니다. 관리자 API가 요청마다 `opsflow_member`에서 역할을 확인하고, 등록되지 않았거나 꺼진 회원은 로그인에 성공해도 `403`입니다. 운영자를 일부 고객사로 제한하는 것은 나중에 정합니다.
- **AD-05** *변경 기록:* 모든 쓰기는 `admin_audit` 기록(누가, 언제, 무엇을, 이전 값과 새 값, 사유)과 한 트랜잭션으로 저장합니다. 채널 변경은 사유가 필수입니다. 기록은 추가만 하고 고치거나 지우지 않습니다.
- **AD-06** *저장 전 확인:* 채널 ID와 멤버 ID 형식은 DB 제약과 같은 규칙으로 검사해 입력 칸 오류로 보여 줍니다. 테스트 메시지 버튼은 기존 `chat:write` 토큰으로 그 채널에 메시지 한 건을 보내고 Slack 오류(예: `not_in_channel`)를 그대로 보여 줍니다.
- **AD-07** 기존 워크플로(5B, 5D, 5E)는 지금처럼 `alert_route`와 `alert_setting`을 읽고 고치지 않습니다. 바뀐 값은 다음 실행부터 적용됩니다.
- **AD-08** ID는 입력하거나 붙여 넣습니다. 2026-12-20부터(소유자 요청, 2026-12-19의 "권한 추가 없음" 결정을 바꿈) 봇에 `users:read`, `channels:read`, `groups:read`가 있고, 설정 화면은 채널과 담당자를 `이름(ID)`로 보여 줍니다. 권한이 없으면 ID만 보이고, 테스트 메시지(AD-06)의 멘션으로 이름을 확인합니다. Slack 목록에서 채널과 사람을 고르는 기능은 팀이 커질 때 5F.7 단계로 둡니다.
- **AD-09** 봇·Jira 토큰은 화면에 보이지 않습니다. 실제 채널 ID, 멤버 ID, 계정 이름은 저장소에 넣지 않습니다. 백엔드(2026-12-20부터 별도 컨테이너 `backend`. Docker 내부망에서 공용 키를 가진 nginx만 부를 수 있음)는 회원·설정·휴무일·기록 테이블에만 쓰고 AI 판단은 지우기만 할 수 있는 별도 DB 계정을 씁니다. Slack·Jira 토큰은 저장소가 아니라 VM의 `.env`에 둡니다.
- **AD-10** *조용한 실패*(2026-12-20. 같은 날 소유자 결정으로 선택·꺼 둠, 실행 확인은 관리자 매뉴얼로): 영업일에 09:00 아침 브리핑이 09:30까지 실행 기록이 없거나 마지막 실행이 고객사에 보내지 못했으면, 14:00 확인도 14:30까지 같으면, 운영 Slack 채널에 그날 한 번 알립니다. 꺼진 스위치와 휴무일은 알리지 않습니다. n8n과 따로 돌아 n8n이 멈춘 것도 알아챕니다.

#### 6. 로그인과 회원

2026-12-19 소유자 요청으로 추가: 관리자 페이지만이 아니라 OpsFlow 전체에 로그인과 회원 관리를 둡니다.

- **MB-01** *로그인 하나:* OpsFlow의 모든 화면과 API(접수 웹, 관리자 페이지)는 입구 하나의 로그인 하나 뒤에 있습니다. 한 번 로그인하면 다시 로그인하지 않고 화면 사이를 오갑니다.
- **MB-02** *로그인 방식:* 입구 nginx가 확인하는 접수 웹 모양의 OpsFlow 로그인 페이지. 12시간 세션 쿠키(HttpOnly, SameSite=Strict)와 로그아웃 버튼이 있고, 비밀번호는 VM에 PBKDF2 해시로만 저장하며, 주소마다 1분에 10번까지 시도할 수 있습니다. 팀 공용 계정 하나도 허용합니다(소유자 계획, 2026-12-19). 이때 변경 기록에는 공용 로그인이 남습니다. 나중에 회사 SSO로 바꿀 수 있으며, 그때 OpsFlow는 비밀번호를 저장하지 않습니다.
- **MB-03** *회원과 역할:* 회원은 테이블 하나 `opsflow_member`(로그인 ID, 표시 이름, 역할, 켜짐)에 둡니다. 역할: 관리자(회원 포함 전부), 운영자(관리자 페이지의 고객사 설정과 접수), 엔지니어(접수, 관리자 페이지는 읽기만), 조회(관리자 페이지 읽기만, 접수 안 됨). 회원은 지우지 않고 끕니다.
- **MB-04** *요청마다 확인:* 각 API가 요청마다 로그인한 회원의 역할과 켜짐을 읽습니다. 로그인만으로는 부족하고, 등록되지 않았거나 꺼진 회원은 `403`입니다.
- **MB-05** *회원 관리 화면:* 관리자가 관리자 페이지에서 사유와 함께 회원을 추가하고 역할을 바꾸고 끕니다. 변경마다 `admin_audit`에 남습니다. 마지막 관리자는 자기 관리자 역할을 빼거나 자기를 끌 수 없습니다. 로그인 계정의 비밀번호는 여전히 VM에서 정합니다(MB-02).
- **MB-06** *등록한 사람:* Jira 보고자는 서비스 계정이므로, 접수는 이슈를 등록한 로그인 회원을 OpsFlow DB와 Jira 본문 한 줄에 남깁니다.

### 원칙

- **PR-01** 고객 요청 Jira와 SR Jira는 별도 스페이스이며 링크로만 연결합니다. 서로 자동으로 종료하거나 기한을 초기화하지 않습니다. SR에 답변이 왔다고 고객 응대가 끝난 것은 아닙니다.
- **PR-02** 고객·벤더 응대, 상태 변경, 종료는 엔지니어가 합니다. AI는 제안만 하고 실행하지 않습니다.
- **PR-03** 공개 저장소에는 가상 데이터와 공개 가능한 문서만 둡니다. [SECURITY.md](../SECURITY.md#한국어)를 따릅니다.
- **PR-04** 실데이터는 고객·회사 승인과 처리 리전·저장·보존·열람 권한 확인 후에만 사용합니다.
- **PR-05** n8n 편집기, 폼, DB를 외부에 공개하지 않습니다. 로그인 뒤의 OpsFlow 입구(접수 웹, 설정, 가이드와 그 API)만 열고, Phase 7부터는 회사 IP 대역만 허용한 API Gateway로만 엽니다. n8n과 PostgreSQL은 VM 루프백과 Bastion에만 둡니다.

### 범위 밖

- 메일함·메신저 자동 수집, 고객·벤더 자동 답장
- MOS 또는 고객용 JSM에 쓰기
- 두 Jira 스페이스 사이의 자동 종료나 상태 연동

### 변경 이력

| 날짜 | 변경 |
| --- | --- |
| 2026-12-25 | 소유자 요청으로 SG-01, SG-04, SG-05 변경(Phase 5I, 5I.10): 카드와 신규 이슈에 작업 목적과 엔지니어 댓글에서 읽은 진행 흐름을 담음. 대상과 작업 목적(또는 오류 코드)이 같아야 사례로 나옴. 사례마다 제목을, 다른 고객사 사례에는 고객사 이름도 보여 주고 근거는 한 문장. |
| 2026-12-24 | 소유자 요청으로 ML-05 변경: 메일 제목이 이미 설명에 있어 Jira `메일 제목` 필드를 없앰(Phase 5C의 5C.4b). |
| 2026-12-24 | 소유자 요청으로 ML-06 변경: 스레드의 이전 메일에만 있는 사진은 이전 메일 인용을 넣기로 했을 때만 올림(Phase 5C의 5C.14b). |
| 2026-12-24 | 소유자 요청으로 IN-06 변경: Jira 설명의 원문을 코드 블록 대신 구분선 아래 일반 본문으로 넣고, 탭으로 나뉜 줄은 표로 바꿈(Phase 5A의 5A.5c). |
| 2026-12-22 | 소유자가 운영 환경 구축 완료를 확인. 4번 영역 이름을 *운영과 확장*으로 변경. 남은 확인 항목과 PR-04는 그대로. |
| 2026-12-22 | 소유자 요청으로 n8n 워크플로 8개를 붙여 넣어 만들 수 있게 함: `workflows/setup.html`에 회사 값을 넣고 워크플로마다 복사(Phase 3의 3.8b). |
| 2026-12-22 | 영역별 상태를 현재에 맞추고, 소유자 요청으로 Phase 가이드를 신규 구축용 기술 문서로 정리. PX-01에 한 곳이 아니라 여러 고객사를 연결했다는 점을 적음. |
| 2026-12-22 | 소유자가 성탄절과 신정을 휴일로 등록. 주말만 빼기로 한 2026-12-17 결정을 대신함(FU-02, AI-13). |
| 2026-12-22 | 소유자 요청으로 AI-21 추가: 14:00 확인은 정해진 날짜가 있으면 기록 공백 대신 예정일 대기 중으로 안내하고 3영업일 전과 직전 영업일에 미리 알림. 아침 브리핑은 그대로. |
| 2026-12-22 | 고객의 요청이 *고객 회신 대기*로 묶인 것을 소유자가 발견해 AI-20 추가: 차례는 가장 나중의 열린 요청으로 정하고 코드로 한 번 더 점검. |
| 2026-12-21 | 소유자 요청으로 2B. 유사 이슈와 조치 제안(SG-01~09)과 Phase 5I 추가: 열린 이슈와 해결된 이슈의 카드, 벡터 검색과 AI 두 번 확인, 신규 이슈에 Jira 댓글 하나와 후속 한 번. AI-03에 이 댓글의 예외를 예정으로 두고, FU-11을 서비스 계정 기준으로 고침. |
| 2026-12-21 | 소유자 요청으로 IN-03 변경: 검토 화면에 담당자(정) 옆 선택 항목 참여자(부)를 추가, 같은 팀 그룹에서 고르고 Jira 참여자 필드에 넣음(Phase 5A.5b). |
| 2026-12-21 | 소유자 요청으로 PX-04 변경: JSM 요청을 만들 때 올린 첨부만 옮김(첨부 시각이 요청 생성 60초 안). 나중에 댓글로 올린 파일은 진행 상황이 겹치지 않도록 JSM에 둠(Phase 5H, 5H.7). |
| 2026-12-21 | 소유자 요청으로 PX-04, IN-06 변경: JSM 요청의 첨부파일을 새 이슈에 옮기고, 메신저·유선에 파일을 직접 올리는 칸을 추가해 이슈를 만든 뒤 올림(Phase 5H). |
| 2026-12-21 | 소유자 요청으로 IN-02 변경: Jira 목록에서 고객사가 보이도록 Jira 제목 앞에 고객사를 대괄호로 붙임(예: `[A고객사] VM 접속 지연 문의`). |
| 2026-12-21 | 소유자 요청으로 ML-03 4단계 변경: 한 메일에 요청이 여러 건일 수 있어, 등록된 메일이나 그 회신도 검토자가 *별개의 이슈 등록 건임을 직접 확인했습니다*를 체크하면 같은 고객사로도 별개의 이슈로 다시 등록할 수 있음. 그 이슈는 메일 기록에 남기지 않음. |
| 2026-12-20 | 소유자 요청으로 이름을 하는 일에 맞춤: 컨테이너 `intake-web` → `frontend`(nginx), `admin-api` → `backend`. `n8n`은 `backend` 옆에서 자동화를 맡습니다. 키 `OPSFLOW_ADMIN_WEBHOOK_KEY` → `OPSFLOW_BACKEND_KEY`, DB 계정 `opsflow_admin` → `opsflow_backend`, `opsflow_app` → `opsflow_n8n`(비밀번호 변수도 함께), 브라우저 경로 `/api/admin/v1/…` → `/api/backend/v1/…`. 설정 화면 `/admin/`과 역할 `admin`은 그대로입니다. |
| 2026-12-20 | 소유자 요청으로 PX-04 수정: JSM 경로에서 JSM 프로젝트의 최근 요청(30일, 최대 50건)을 목록으로 보여 주고 엔지니어가 등록할 요청을 체크합니다. 등록된 요청은 흐리게 내부 이슈 키와 함께 보이고, 오래된 요청은 번호 입력으로 불러옵니다(Phase 5H). |
| 2026-12-20 | 소유자 요청으로 IN-07·IN-08 수정: 접수 ID는 중복 등록을 막는 내부 꼬리표로만 남김. n8n 실행 번호 대신 접수 웹이 무작위로 만들고, 화면에 보이지 않으며, 결과가 불명확하면 한 번 저절로 다시 확인. Jira의 `OpsFlow 접수 ID` 필드도 없앰. 사람은 Jira 이슈 키를 씀. |
| 2026-12-20 | 소유자 결정: Oracle SR 동기화(3장, Phase 6)는 별도 앱 SRFlow가 맡고 OpsFlow는 자신이 등록한 이슈만 관리. FU-01(SR 부분)·FU-04 폐기, FU-08 수정. |
| 2026-12-20 | 소유자 요청으로 PX-04 구체화: JSM 요청을 새 접수 경로(화면에서 메일 다음 두 번째)로, 요청 번호로 불러옵니다(소유자가 자동 복제 대신 선택). Phase 5H. |
| 2026-12-20 | 소유자 요청으로 AD-03, PR-05 변경: Phase 7부터 새 운영 VM에서 SSH 포워딩 대신 회사 IP 대역만 허용한 OCI API Gateway로 접속, 요청은 새 Jira 스페이스에 쌓음, JSM은 요청 번호로 가져오는 접수 경로로 추가(소유자 선택, PX-04). |
| 2026-12-20 | 소유자 요청으로 AD-08 변경: 설정 화면이 Slack 채널과 담당자를 `이름(ID)`로 보여 주도록 봇에 `users:read`, `channels:read`, `groups:read` 추가(2026-12-19 "권한 추가 없음" 결정을 바꿈). |
| 2026-12-20 | 소유자 결정: AI-04 AI가 매일 아침 열린 이슈를 모두 판단(재사용 없음, 최대 60건)하므로 AI 판단 지우기 삭제. AD-04·AD-05 전체 스위치는 기본 적용이고 화면에서 끄지 않으며 특수한 경우는 고객사별 스위치. 설정 화면에서 실행 목록 제외. AD-10 선택·꺼 둠. [사용자 매뉴얼](user-manual.md) 추가. |
| 2026-12-20 | 소유자 요청으로 AD-10 추가: 아침 브리핑이나 업무 중 확인이 돌지 않았거나 보내지 못하면 운영 채널에 알림(5F.8 단계). |
| 2026-12-20 | AD-09: 관리자 API를 n8n에서 별도 백엔드 컨테이너 `admin-api`로 옮김(소유자 결정: 설정은 고정된 워크플로가 아니므로 n8n 노드 대신 테스트가 있는 코드로 배포). |
| 2026-12-20 | 소유자 요청으로 남은 설정 기능을 만들며 AD-04 수정: 휴무일은 설정 화면에서 관리자·운영자가, 전체 스위치·Jira 주소·AI 지우기·회원은 관리자만, 마지막 관리자는 유지(5F.5, 5G.4). 화면 이동은 설정 톱니바퀴 아이콘, 로고와 *접수 화면으로*로 접수 화면에 돌아감 |
| 2026-12-19 | 소유자 요청으로 로그인 방식(MB-02, MB-05) 변경: 브라우저 Basic 인증 창 대신 nginx가 확인하는 접수 웹 모양의 OpsFlow 로그인 페이지. 계정은 VM에 PBKDF2 해시로 둠. 소유자는 팀 공용 계정 하나와 사내망 접근 제한을 계획 |
| 2026-12-19 | 관리자 페이지 소유자 결정: 화면 이름은 **설정**(따로 된 관리 콘솔이 아니라 `psql`로 하던 일을 하는 곳). 담당자는 Slack 멤버 ID로 두고 테스트 메시지로 확인하며 Slack 권한은 추가하지 않음(AD-08). 5F.4 단계(고객사·담당자 입력) 작성, 고객사·담당자·사람·인증 정보·정기 확인을 담은 [운영 매뉴얼](operations-runbook.md#한국어) 추가 |
| 2026-12-19 | 소유자 요청으로 6. 로그인과 회원(MB-01~06)과 Phase 5G 추가: 접수 웹과 관리자 페이지가 입구 하나의 로그인 하나(관리자 페이지는 접수 웹의 `/admin/`으로 이동)와 역할 네 가지(엔지니어 추가)의 회원 목록 `opsflow_member` 하나를 씀. AD-03, AD-04, AD-09 수정. 로그인 방식은 소유자가 고를 때까지 파일럿 Basic 인증 유지(MB-02). |
| 2026-12-18 | 소유자 요청으로 5. 관리자 페이지(AD-01~10)와 Phase 5F 추가: 지금 `psql`로 바꾸는 설정을 로그인·세 가지 역할·변경 기록이 있는 내부 관리자 페이지의 입력 폼으로 옮김. 소유자가 계획을 승인해 권장안(파일럿은 nginx Basic 인증, 팀 접근은 나중에 SSO, 처음에는 Slack 권한 추가 없음)으로 진행. AI-18 수정: 정·부 담당은 관리자 페이지에서 넣음. |
| 2026-12-17 | 소유자 요청으로 Jira에서 멘션한 사람과 그 사람의 이름이 글자로 적힌 곳을 역할 표시(`@MSP담당N`)로 바꿔 GenAI에 보냄(AI-05). |
| 2026-12-17 | 소유자 결정으로 공휴일은 따로 등록하지 않고 주말만 뺌(FU-02, AI-13). |
| 2026-12-17 | 소유자 요청으로 표시 변경: 아침 브리핑 묶음 제목 앞 아이콘(🛠️ MSP 차례, ✅, ⏳, 🎫, ❓, ⚪, 🙋, 🕒)과 구분선(AI-01), 확인 답글은 이슈마다 `키: 요약` 아래 들여 쓴 💬 사유 줄과 👉🏻 AI 다음 조치 줄(AI-17). |
| 2026-12-16 | 소유자 요청으로 확인 답글 문구 변경: 규칙 아이콘을 빼고, 이슈마다 키와 요약, "MSP가 할 차례인데 1영업일째 기록이 없어요." 같은 문장과 AI 다음 조치를 씀(AI-17). |
| 2026-12-16 | 소유자 요청으로 멘션을 이슈별 담당자 대신 `alert_route`에 정한 고객사별 정·부 담당에게, 답글 맨 위에 한 번 보냄(AI-17, AI-18). |
| 2026-12-16 | 소유자 요청으로 업무 중 확인을 14:00(KST) 하루 한 번으로 변경(AI-13, AI-17, AI-19): 09:00 브리핑으로 전체를 먼저 보고 14:00에 남은 것을 짚음. 기한 지난 약속은 아침 브리핑에 표시하고, 다른 조건은 다음 14:00까지 기다림. |
| 2026-12-16 | AI-01 문구: 소유자 요청으로 *우리 차례* 묶음을 *MSP 차례*로 바꾸고, 브리핑을 색 아이콘 없이 묶음마다 굵은 `[묶음] - n건` 제목과 불릿을 둔 Slack 블록으로 표시. 이슈 줄은 불릿 없이 비고를 인라인 코드 배지로, 그 아래 한 단계 불릿 `상황:`, `조치:`와 묶음 사이 빈 줄을 두고, 다음 조치는 할 주체로 시작. Slack은 메시지 하나에 표를 하나만 받아 묶음별 표는 접음. |
| 2026-12-15 | 업무 중 확인 알림 설계(Phase 5E): 미배정, 첫 기록 없음, AI 차례별 기록 공백, 약속일 경과(AI-07), 완료 처리 가능(AI-09)을 13:30·16:30에 아침 브리핑 스레드 답글과 담당자 멘션으로 보냄(AI-13~19). 스페이스가 진행자가 쓰는 내부 기록이라 AI-10 폐기. AI-08·11·12는 예정 유지. |
| 2026-12-15 | 2A AI 브리핑과 신호 알림(AI-01~12) 추가: 경로가 있는 고객사의 열린 요청 전체를 누구 차례인지로 묶는 AI 아침 브리핑, Jira `updated`가 바뀐 이슈만 재분석, 별도 스위치. 신호 알림 AI-07~12는 예정. 2A를 현재 우선순위로 지정. PX-02에 메모 추가. |
| 2026-12-15 | 1A 메일 파일 접수 추가(ML-01~10): 엔지니어가 고른 `.eml`·`.msg` 파일, 첫 메일만 등록, 메일 제목 필드, 첨부와 원본 파일 Jira 첨부, 헤더와 인용 블록 대조에 GenAI 활용. IN-01·IN-06 수정. 메일함 연결은 계속 범위 밖. |
| 2026-12-17 | 1A, 소유자 요청: 초안을 만들기 전에 접수 웹이 놓은 메일을 등록된 메일과 대조. 같은 메일은 거절(등록 API도 접수 ID와 함께 선점해 거절, IN-07), 이전 시도 결과가 미확정인 메일도 거절(IN-08), 등록된 메일의 회신·전달이나 회신 신호가 있는데 원래 메일을 못 찾은 메일은 검토자가 *새 요청* 체크를 해야 진행. ML-03의 2단계는 주소 없이 이름만 인용된 경우도 맞춤. 5D/5E AI가 설명을 읽으므로 원문의 메일 머리글 줄에는 이름만 넣음. |
| 2026-12-17 | IN-01, 소유자 요청: 접수 웹 입력을 경로별로 나눔. **메일**은 *파일 올리기*(메일 파일, 글 칸 없음, 원문은 파일에서 만듦)와 *직접 입력*(글 칸, 메일 확인 없음) 중에서 고르고, **메신저**·**유선**은 적거나 붙여넣은 글만 받음. 메일함 연동 목록에서 체크해 등록하는 방식은 다음 단계. |
| 2026-12-17 | IN-01과 ML-03 4단계, 소유자 요청: 메일 *직접 입력*을 없애 메일은 파일로만 받고 항상 확인함. 등록된 이슈에 맞춰진 회신·전달은 기존 이슈를 모르고 체크할 수 있어서 *새 요청* 체크 없이 중복처럼 거절함. |
| 2026-12-17 | ML-03 4단계와 ML-07, 소유자와 정한 중복 방지 계획의 첫 단계: 메일 기록에 고객사를 넣음. 같은 메일과 그 회신은 그 메일을 등록한 고객사로만 거절해, 다른 고객사에 다시 전달한 메일(예: 벤더 공고)은 그 고객사의 첫 이슈가 될 수 있음. 등록 API가 고른 고객사로 다시 확인하므로 브라우저 확인을 건너뛸 수 없음. |
| 2026-12-18 | ML-06과 접수 화면, 소유자 요청: 메일의 파일을 파일별 체크박스 없이 모두 올림. 각 줄은 종류 딱지(본문 이미지, 첨부, 원본 메일)를 앞에 둠. 등록된 메일 경고를 메일 카드 밖 바로 아래로 옮기고 *이미 생성된 Jira 이슈에 이어서 기록하세요*로 바꿈. 확인란은 검토자가 해당 이슈와 별개의 건임을 직접 확인했고 새 이슈로 등록한다는 문구로, 아래 안내는 초안을 검토한 뒤 등록하라는 문구로 바꿈. **파일 빼기**는 **파일 빼기 (이전으로)**. |
| 2026-12-18 | 접수 화면, 파일럿에서 실제 메일을 넣어 본 소유자 요청: 첫 메일 안내와 등록 판정 안내를 메일 카드 아래 안내 하나로 합치고 회신 신호는 짧은 *근거*로 표시. 원래 메일이 등록되지 않은 회신의 확인란은 Jira에서 찾아보고 이슈가 없음을 직접 확인했다는 문구로. 메일 파일을 놓기 전에는 **초안 만들기** 끔. 놓는 칸을 높이고 가운데 정렬, **파일 빼기 (이전으로)**는 테두리 버튼, 메일 카드 항목 사이 간격 넓힘, 안내 문구는 *.eml 혹은 .msg*. |
| 2026-12-18 | 접수 화면, 소유자 요청: 입력이 없으면(경로 미선택, 메일 파일 없음, **상세 내용** 빈칸) 모든 경로에서 **초안 만들기**를 끄고 할 일을 회색 안내로 표시. **상세 내용** 칸과 메일 놓는 칸의 호버를 같게(테두리만 초록, 놓는 칸 배경은 파일을 끌고 올 때만). |
| 2026-12-18 | IN-01과 접수 화면, 소유자 요청: 메일 파일은 **메일**을 고른 뒤 **메일 파일** 칸에 놓을 때만 받음(화면 어디에나 놓기와 놓을 때 경로 자동 전환은 없앰). 초안 버튼 위에서 *접수 경로를 고르세요*를 반복하던 안내는 뺌. 메일은 파일 없이는 잘못 등록될 수 없어서 **메일**을 기본 선택(화면을 열 때와 *새 접수* 뒤). 위 설명은 *접수 경로를 고르고 원문을 넣으면, AI 초안을 확인한 뒤 Jira에 등록합니다.*로 줄이고, 경로 카드 호버도 입력 칸과 같게(테두리만 초록). |
| 2026-12-14 | 요청 쪽 알림을 평일 9시 아침 브리핑으로 바꾸고 조건에 걸린 이슈를 매번 다시 보냄(FU-05 예외). |
| 2026-12-18 | ML-03 2단계, 소유자가 파일럿에서 실제 Outlook 회신 메일을 놓아 본 뒤: 한 줄짜리 인용 머리글(*…님이 작성:*, *On … wrote:*)도 인용 블록으로 알아봐, 이전 메일을 새로 쓴 부분에서 떼어 내고 등록된 메일과 대조함. |
| 2026-12-18 | ML-06, 소유자 요청: 원본 `.eml`·`.msg` 파일은 더 이상 Jira에 올리지 않고 첨부와 본문 이미지만 올림. 본문 이미지 딱지는 이미지 파일에만 붙임(Outlook이 본문용 ID를 붙인 엑셀이 본문 이미지로 보였음). |
| 2026-12-14 | 요청 쪽 후속 알림 결정 반영: 규칙은 담당자 없음과 3영업일 Jira 업데이트 없음(FU-02 수정, FU-09), FU-06 폐기, 공통 채널 없이 전용 봇으로 고객사별 채널에 전송(FU-07 수정, FU-10), `updated` 기준과 개인 토큰 제약(FU-11). |
| 2026-12-14 | 소유자 요청으로 지연 알림(Phase 5B)을 SR 아카이브보다 먼저 진행하고 요청 쪽부터 시작하도록 변경. FU-06~08(미배정·확인일 경과 감지, Slack 테스트 채널, 요청 쪽 우선) 추가. |
| 2026-12-13 | 최초 작성. 인수인계 메모의 목표를 정리하고 Phase 6 SR 아카이브의 대화 원문 보존 목표를 반영함. 구축 계획의 Phase 6은 아직 메타데이터 우선 동기화로 적혀 있어 별도로 맞출 예정. |
