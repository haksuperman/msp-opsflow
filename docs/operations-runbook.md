# OpsFlow admin manual (operations runbook)

[English](#opsflow-admin-manual-operations-runbook) · [한국어](#한국어) · [All phases](phases/README.md)

For whoever runs OpsFlow. Team members who only use OpsFlow read the [user manual](user-manual.md).

## Before you start

### Common tasks

| You want to | Go to |
| --- | --- |
| Check that today's alerts went out | *Check every business day* |
| Find out why no briefing came | *No morning briefing* |
| Find out why a new issue got no similar-issue comment | *No similar-issue comment* |
| Connect a new customer | *Add a new customer* |
| Change the owners | *Set or change the main and backup owner* |
| Register a public holiday | *Add a holiday* |
| Add a team member or reset a password | *Add a person*, *Remove a person or reset a password* |
| Bring a merged change to the server | *Apply a change from GitHub* |

### Rules to keep

- **Status (2026-12-22):** in operation.
- **Customer data:** real customer data is used only within the approval of requirement PR-04 (region, retention, access, deletion). That approval is not recorded yet (*Known gaps*). Tests use synthetic data.
- **Secrets:** never paste tokens, keys, real channel or member IDs into GitHub, Jira comments or chat.
- **Make changes on the settings page.** **변경 기록** keeps who changed what and when. Use `psql` only when the settings page is down. A `psql` change is not recorded there, so write the reason in the team log.

### Who can do what

| Role | Intake web | Settings page |
| --- | --- | --- |
| 관리자 `admin` | Yes | Read and change everything, members included |
| 운영자 `operator` | Yes | Read; connect customers, owners, holidays, per-customer switch, test message |
| 엔지니어 `engineer` | Yes | Read only |
| 조회 `viewer` | No | Read only |

### Open OpsFlow

- **Where:** the browser on the company network.
- **Do:** open one of these addresses and sign in.
  - Intake web: `https://<OPSFLOW_HOST>/`
  - Settings page: `https://<OPSFLOW_HOST>/admin/`
- **Success:** your account name is at the top right.
- **If it fails:**
  - No answer at all: you are outside the allowed company ranges, or the API Gateway is down. Look at OCI Console → API Gateway → the deployment's logs.
  - *로그인 ID 또는 비밀번호가 맞지 않습니다*: wrong password, or your login is not in the sign-in file (*Add a person*).
  - *로그인 시도가 너무 많습니다*: wait a minute.
  - *접근 권한 없음*: you are not registered as a member, or you are turned off (*Add a person*).

> **Placeholder** `<OPSFLOW_HOST>`: the host name people type to open OpsFlow. Without a DNS name of its own, it is the API Gateway's: OCI Console → **Developer Services** → **API Gateway** → **Gateways** → the gateway → **Hostname**.

<details>
<summary>Open it through SSH forwarding, without the API Gateway</summary>

1. Open a bastion session (OCI Console → **Bastion** → **Create session**, *Managed SSH session*, user `opc`) and connect with the forward `-L <INTAKE_LOCAL_PORT>:127.0.0.1:8080` added to the copied SSH command. With a saved Tabby profile, just connect.
2. In the browser, open `http://localhost:<INTAKE_LOCAL_PORT>/`.

*Connection refused* means the SSH session or the forward is not open.

> **Placeholder** `<INTAKE_LOCAL_PORT>`: the local port of the SSH forward to `127.0.0.1:8080`. Any free port on your PC; in Tabby it is under **Ports** of the profile.

</details>

### Open the database shell

Every `psql` way on this page runs here. Enter the VM through the bastion and paste the block. The database is never reachable through the API Gateway.

```bash
cd <OPS_DIR>
sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow
```

> **Placeholder** `<OPS_DIR>`: the folder of the Compose project on the VM, where `compose.yaml` and `.env` are. If you forgot it, run `sudo docker compose ls` and look at **CONFIG FILES**. "VM shell" on this page always means this folder.

## Routine checks

### Check every business day

- **Where:** Slack, then the settings page.
- **Do:**
  1. Check that the morning briefing arrived in the customer channels at 09:00. If not, see *No morning briefing*.
  2. Check that the 14:00 check replied under the briefing of customers that still have issues left.
  3. On the settings page, check that **고객사 연결** has no *채널 없음* or *Jira에 없음* that nobody expects. If a customer should have a channel, see *Add a new customer*.

### Check every month

- **Do:**
  1. Take a backup and check it ([restore drill](phase-2-restore-drill.md) section 1). Keep it only in an approved place.
  2. Compare the expiry dates in *Credentials* with the team calendar.
  3. Read **변경 기록** for changes nobody remembers.

## When something goes wrong

### No morning briefing

Check in this order.

1. **Day off:** on a weekend or a day in **휴무일**, nothing is expected.
2. **Customer connection:** the customer is *연결됨*, and **테스트 메시지** arrives. If the test fails, see *When a test message fails*.
3. **Today's run:** find the 09:00 run with *Look at run history*.
   - No run: check that `opsflow-followup-alert` is published in n8n, and that n8n is `Up` with `sudo docker compose ps` in the VM shell.
   - `failed` above `0`: `detail` names the customer and the Slack error.
4. **Something to send:** a run with no failure and nothing posted means that no open issue matched the rules.

### When a test message fails

| Error | Meaning | Fix |
| --- | --- | --- |
| `not_in_channel` | The bot is not in the channel | `/invite @OpsFlow` in the channel |
| `channel_not_found` | Wrong ID, or a private channel without the bot | Copy the ID again and invite the bot |
| `is_archived` | The channel is archived | Use another channel |
| `invalid_auth` | The Slack token is wrong or revoked | *Replace the Slack bot token* |

### Look at run history

Runs of the 09:00 briefing and the 14:00 check are kept in n8n and in the database table `alert_run`. The settings page does not show them.

- **Where:** n8n in the browser (`http://localhost:5678`, needs SSH forwarding).
- **Do:**
  1. In **Overview**, open `opsflow-followup-alert` (09:00) or `opsflow-followup-checkpoint` (14:00).
  2. Click **Executions**. A red run shows the node that failed and its error.
- **Success:** there is a run near 09:00 today, and after 14:00 one near 14:00.
- **If it fails:** no run today: see *No morning briefing*, step 3.

<details>
<summary>See results per customer in the database (psql)</summary>

Run it in *Open the database shell*.

  ```sql
  SELECT started_at AT TIME ZONE 'Asia/Seoul' AS kst, candidates, sent, unmapped, failed,
         CASE WHEN detail ? 'replies' OR detail ? 'skip_reason' THEN '14:00 check' ELSE 'briefing' END AS kind
    FROM alert_run ORDER BY started_at DESC LIMIT 10;
  SELECT detail->'failed' AS failed, detail->'unmapped' AS unmapped
    FROM alert_run WHERE failed > 0 OR unmapped > 0 ORDER BY started_at DESC LIMIT 5;
  ```

- `failed` at `0` is normal.
- `unmapped` above `0`: a customer with open issues has no channel (*Add a new customer*).

</details>

### No similar-issue comment

A new issue normally gets the `opsflow-bot` comment within 5 minutes, or none when AI finds nothing close enough. Check in *Open the database shell*.

  ```sql
  SELECT similar_enabled, similar_comment_enabled FROM alert_setting WHERE id = 1;
  SELECT issue_key, status, attempts, detail, updated_at AT TIME ZONE 'Asia/Seoul' AS kst
    FROM similar_issue_run ORDER BY updated_at DESC LIMIT 10;
  ```

| What you see | Meaning | Do this |
| --- | --- | --- |
| `similar_comment_enabled` is `f` | Comments are off; suggestions are only shown in n8n (dry run) | `UPDATE alert_setting SET similar_comment_enabled = true, updated_at = now() WHERE id = 1;` |
| The issue is not in the list | Not handled yet, or not found (more than a day old, or already done) | Wait 5 minutes; check **Executions** of `opsflow-similar-suggest` |
| `commented` | The comment was left | Look again in Jira |
| `no_match` | AI found nothing close enough | Nothing. To look again, see below |
| `failed`, `attempts` below 4 | A call to AI or Jira failed; tried again in the next runs | Wait |
| `failed`, `attempts` 4 | Every retry failed; the next morning briefing tags the issue `유사 이슈 확인 실패` | Read `detail`. A `403` means `opsflow-bot` may not comment in the space |
| A comment showed a case that is a different task (same target) | Old cards without a work purpose are still in use, or AI misread the purpose | Run `SELECT count(*) FILTER (WHERE purpose <> ''), count(*) FROM similar_issue_card;`. If the first number is far below the second, *Remake every card* below. Otherwise send the two issue keys to whoever maintains the prompts |

- **Look at one issue again:** `DELETE FROM similar_issue_run WHERE issue_key = '<ISSUE_KEY>';` It is handled in the next run if it was created within a day and is still open. If a similar issue is found, a real comment is left.
- **Turn comments off:** run the `UPDATE` above with `false`. Cards keep being made.
- **Remake every card:** turn comments off, then `UPDATE similar_card_cursor SET since = '2000-01-01';`. The card workflow remakes 30 cards per run (about five hours for 300 issues; **Execute workflow** in `opsflow-similar-card` makes it faster). Turn comments on again when the two numbers of the check above are close.
- **Turn the whole feature off:** `UPDATE alert_setting SET similar_enabled = false, updated_at = now() WHERE id = 1;`

> **Placeholder** `<ISSUE_KEY>`: the key of the Jira issue, shown at the top of the issue.

## Customers

### Add a new customer

Once the name is an option of the Jira field `고객사`, the intake web offers it. Slack alerts start after you connect a channel.

- **Where:** Jira (admin rights needed), Slack, then the settings page.
- **Do:**
  1. **Add the name in Jira:** **⚙ Settings** → **Work items** → **Fields** → `고객사` → **⋯** → **Contexts and default value** → **Edit options**. Type the name exactly as the team writes it and click **Add**.
  2. **Create the Slack channel:** make an internal alert channel and run `/invite @OpsFlow` in it. A private channel is fine. Do not invite the customer.
  3. **Copy the IDs:** the channel name → **About** → **Channel ID** (starts with `C`). Copy the owners' member IDs too (*Set or change the main and backup owner*).
  4. **Connect:** settings page → **고객사 연결** → **연결하기** on the new customer, which shows *채널 없음*. Fill in the IDs and type `신규 고객사 연결` as **변경 사유**.
  5. **Check and save:** click **테스트 메시지**, check in Slack that the right people are mentioned, then **저장**.
- **Success:**
  - The customer turns *연결됨* and **변경 기록** shows `route.create`.
  - The next business-day 09:00 briefing posts in the new channel. Nothing comes if there is no open issue.
- **If it fails:**
  - The customer is not on the settings page: reload after a minute. If it is still missing, the Jira option is in another field context or is disabled.
  - *not_in_channel* on the test: the `/invite` of step 2 was skipped.

<details>
<summary>When the settings page is down: register with psql</summary>

Get the option ID first: in a browser signed in to Jira, open `https://<JIRA_SITE>/rest/api/3/issue/<ISSUE_KEY>/editmeta`, find `"고객사"`, and note the `"id"` next to the customer's `"value"`. Then run this in *Open the database shell*.

> **Placeholder** `<JIRA_SITE>`: the host name in the address bar of Jira. `<ISSUE_KEY>`: any issue whose edit screen has `고객사`.

  ```sql
  \prompt 'Customer option ID: ' oid
  \prompt 'Customer name: ' cname
  \prompt 'Channel ID: ' cid
  \prompt 'Main owner member ID: ' own
  \prompt 'Backup owner member ID: ' bak
  INSERT INTO alert_route (customer_option_id, customer_name, channel_id, owner_slack_user, backup_slack_user)
    VALUES (:'oid', :'cname', :'cid', NULLIF(:'own', ''), NULLIF(:'bak', ''));
  ```

`violates check constraint` means a channel name was entered instead of its ID.

</details>

### Retire a customer

To pause for a while, use *Pause alerts for one customer*. The steps below are for the end of a contract.

- **Where:** settings page, then Jira.
- **Do:**
  1. On the settings page, open the customer → **연결 해제** → type the reason (for example `계약 종료 2027-01-31`) → **해제**.
  2. In Jira, **Edit options** of `고객사` → **Disable** the option. Do not delete it, so that old issues keep their value.
  3. Archive the Slack channel when nobody needs it.
- **Success:** the customer disappears from the list, and **변경 기록** shows `route.delete` with the reason.
- **If it fails:** the customer stays as *Jira에 없음*: the option was disabled before the connection was removed. Open the customer and click **연결 해제**.

<details>
<summary>When the settings page is down: disconnect with psql</summary>

```sql
DELETE FROM alert_route WHERE customer_option_id = '<CUSTOMER_OPTION_ID>';
```

> **Placeholder** `<CUSTOMER_OPTION_ID>`: the customer's Jira option ID. The customer panel on the settings page shows it as *Jira 고객사 선택지 ID …*. If the page is down, find it with `SELECT customer_option_id, customer_name FROM alert_route;`.

</details>

### Set or change the main and backup owner

The owners are the people mentioned in the 14:00 check reply. They are separate from the Jira assignee and are stored as Slack member IDs.

- **Where:** Slack, then the settings page.
- **Do:**
  1. In Slack, click the person → **View full profile** → **⋮** → **Copy member ID** (starts with `U` or `W`).
  2. Settings page → the customer → **수정** → paste it into **정 담당 멤버 ID** or **부 담당 멤버 ID**.
  3. Check that the Slack name under the field is the right person.
  4. Check the mention with **테스트 메시지**, then **저장**.
- **Success:** the table shows the new name, and **변경 기록** shows `route.update` with the previous and new owner.
- **If it fails:**
  - *정 담당과 다른 사람이어야 합니다*: main and backup have the same ID.
  - The field turns red: a name or an e-mail was entered. Copy the member ID.
  - Only the ID shows, no name: the bot lacks the read scopes (*Add the Slack scopes for names*).
  - The mention is *@unknown* or a stranger: the ID is from another workspace or another person.

> **Note** Changing the **channel** of a connected customer needs a **변경 사유**. Changing only the owners does not.

<details>
<summary>When the settings page is down: change with psql</summary>

Copy both member IDs in Slack, then run this in *Open the database shell*. The first line shows each customer's option ID.

  ```sql
  SELECT customer_option_id, customer_name, owner_slack_user, backup_slack_user FROM alert_route;
  \prompt 'Customer option ID: ' oid
  \prompt 'Main owner member ID: ' own
  \prompt 'Backup owner member ID: ' bak
  UPDATE alert_route SET owner_slack_user = NULLIF(:'own', ''), backup_slack_user = NULLIF(:'bak', ''), updated_at = now()
    WHERE customer_option_id = :'oid';
  ```

`UPDATE 1` means it worked; `UPDATE 0` means the option ID is wrong. `violates check constraint` means a value is not a member ID (it starts with `U` or `W`). An empty answer clears that owner.

</details>

### Pause alerts for one customer

Alerts stay on for every customer by default. Turn off one customer only in a special case, such as a paused contract or the customer's request.

- **Where:** settings page → **고객사 연결** → the customer's **수정**.
- **Do:** clear **이 고객사 알림 받기**, type a reason (for example `계약 일시 중지`) and **저장**. To resume, tick it again and save.
- **Success:** the customer shows *꺼짐*. The channel and owners stay, and the next 09:00 briefing and 14:00 check skip it.
- **If it fails:** alerts show as off for every customer: someone turned a global switch off with `psql` earlier. An `admin` clicks **켜기** next to it.

<details>
<summary>When the settings page is down: pause with psql</summary>

```sql
UPDATE alert_route SET enabled = false, updated_at = now() WHERE customer_option_id = '<CUSTOMER_OPTION_ID>';
```

To resume, run it with `true` instead of `false`. For `<CUSTOMER_OPTION_ID>`, see the note in *Retire a customer*.

</details>

### Add a holiday

Weekends are skipped automatically. Public holidays are skipped only when they are registered. Christmas (2026-12-25) and New Year's Day (2027-01-01) are registered now.

- **Where:** settings page → **휴무일**.
- **Do:** type the date (for example `2027-02-08` or `2.8`) or pick it in the calendar, type the name and click **추가**. **삭제** removes one.
- **Success:** the list shows the day. No briefing or check runs that day.
- **If it fails:** a day with a red dot in the calendar is already registered.

<details>
<summary>When the settings page is down: add with psql</summary>

  ```sql
  INSERT INTO alert_holiday (holiday, name) VALUES ('<YYYY-MM-DD>', '<HOLIDAY_NAME>');
  SELECT holiday, name FROM alert_holiday WHERE holiday >= current_date ORDER BY holiday;
  ```

`INSERT 0 1` means it worked. `duplicate key` means the day is already there.

> **Placeholders** `<YYYY-MM-DD>`: the date, for example `2027-02-17`. `<HOLIDAY_NAME>`: a label such as `설날`.

</details>

### Allow another JSM project on the intake page

The **OCI-HelpCenter (JSM)** list on the intake web shows only requests of the JSM projects written in `.env`.

- **Where:** Jira admin, then the VM shell.
- **Do:**
  1. Ask the Jira admin to give the account of the OpsFlow read token (`opsflow-backend-read`) **Browse projects** in the new project.
  2. Paste the block below. It shows the current keys. Type **the old keys and the new one together**, separated by commas.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo grep '^OPSFLOW_JSM_PROJECT_KEYS=' .env
  read -r -p 'all JSM project keys (comma separated): ' k
  sudo sed -i '/^OPSFLOW_JSM_PROJECT_KEYS=/d' .env
  printf 'OPSFLOW_JSM_PROJECT_KEYS=%s\n' "$k" | sudo tee -a .env >/dev/null; unset k
  sudo docker compose up -d backend
  ```

- **Success:** requests of the new project appear in the list on the intake page.
- **If it fails:**
  - *OpsFlow에서 불러오도록 정한 JSM 프로젝트가 아닙니다*: the key is missing from the list.
  - *볼 수 없습니다* or *찾지 못했습니다*: the permission of step 1 is missing.

## People

### Add a person

For someone who uses the shared team account, tell them the shared login and start at step 3.

- **Where:** VM shell, settings page, Atlassian Administration.
- **Do:**
  1. **Sign-in account:** run the block below. The person types the password themselves, or you set a temporary one and tell them in person.
  2. **Member:** settings page → **회원** → **회원 추가** (`admin` only), with exactly the login ID of step 1. Use `engineer` for people who register requests and `operator` for those who also connect customers.
  3. **Jira group:** if they will be assigned issues, add them to the Jira group `<JIRA_TEAM_GROUP>` (Atlassian Administration → **Directory** → **Groups** → the group → **Add group members**; needs an organization admin).
  4. **Tell them** *Open OpsFlow*. If they will work on the VM, also give them bastion access (OCI policy, their SSH key).
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py set frontend/auth/users
  ```

- **Success:** they can sign in, and their name is in the intake web's assignee list.
- **If it fails:** *접근 권한 없음*: the login IDs of steps 1 and 2 differ. Upper and lower case count.

> **Placeholder** `<JIRA_TEAM_GROUP>`: the Jira group behind the assignee list of the intake web. The same name is in the URL of the n8n node `Jira - 담당자 그룹 조회`.

<details>
<summary>When the settings page is down: add a member with psql</summary>

```sql
INSERT INTO opsflow_member (login, role, display_name) VALUES ('<LOGIN>', '<ROLE>', '<DISPLAY_NAME>');
```

> **Placeholders**
> - `<LOGIN>`: the same ID as in the sign-in file. Letters, digits, `.`, `_`, `@`, `-` only.
> - `<ROLE>`: `admin`, `operator`, `engineer` or `viewer`.
> - `<DISPLAY_NAME>`: the name to show.

</details>

### Remove a person or reset a password

**Remove**

1. In the VM shell, delete the sign-in account. `<LOGIN>` is the person's login ID.

   ```bash
   cd <OPS_DIR>
   sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py delete frontend/auth/users <LOGIN>
   ```

2. Settings page → **회원** → the person's **수정** → turn them off. Members are not deleted, so the change record keeps the name.
3. Remove them from the Jira group `<JIRA_TEAM_GROUP>`.
4. If they were a customer's owner, set someone else (*Set or change the main and backup owner*).

**Reset a password**

Run the block of *Add a person* again with the same login ID. Everyone signed in with that account is signed out at once. Do the same when someone who used the shared account leaves the team. No container needs a restart.

<details>
<summary>When the settings page is down: turn a member off with psql</summary>

```sql
UPDATE opsflow_member SET enabled = false, updated_at = now() WHERE login = '<LOGIN>';
```

</details>

## Credentials

Keep the expiry dates in the team calendar, owned by a role, not a person.

**These expire**

| Credential | Where it is used | Expires | How to replace |
| --- | --- | --- | --- |
| Jira tokens `opsflow-jira-bot-work`, `opsflow-jira-bot-group-read` | every Jira call of n8n | **2027-06-30** | *Rotate the Jira tokens* |
| Jira read token `opsflow-backend-read` | settings page, JSM request list | **2027-06-30** | *Rotate the Jira tokens* |
| OCI Generative AI key `opsflow-genai-key` | AI drafts, briefing, similar issues | **2027-06-30** (key 1), **2027-12-31** (key 2) | *Replace the OCI Generative AI key* |

**These do not expire** (replace them when leaked)

| Credential | Where it is used | How to replace |
| --- | --- | --- |
| Slack bot token (one copy in n8n, one in `.env`) | briefing, check, test message | *Replace the Slack bot token* |
| `OPSFLOW_INTAKE_WEBHOOK_KEY` | nginx → n8n | *Replace a webhook key* |
| `OPSFLOW_BACKEND_KEY` | nginx → `backend` | *Replace a webhook key* |
| `OPSFLOW_SESSION_SECRET` | sign-in cookie | *Replace a webhook key* |
| `OPSFLOW_BACKEND_DB_PASSWORD` | database account of `backend` | *Change the admin database password* |
| Sign-in passwords | `frontend/auth/users` | *Remove a person or reset a password* |

### Rotate the Jira tokens

Start two weeks before they expire. Delete an old token only after the new one is checked.

**The two tokens n8n uses:**

| Token and n8n credential | Scopes |
| --- | --- |
| `opsflow-jira-bot-work` | classic `read:jira-work`, `write:jira-work` |
| `opsflow-jira-bot-group-read` | granular `read:group:jira`, `read:user:jira`, `read:avatar:jira` |

- **Where:** Atlassian Administration → **Directory** → **Service accounts** → `opsflow-bot`, then n8n → **Overview** → **Credentials**.
- **Do:** once for each token.
  1. **Create credentials**: a new API token with the same name, the scopes above and a new expiry date. It is shown only once.
  2. In n8n, open the credential of the same name, replace only **Password** and **Save**. No workflow needs to be published again.
  3. In the intake web, make a draft and register it with synthetic data, and check in n8n **Executions** that no Jira node returns 401.
  4. On `opsflow-bot` → **Credentials**, delete the old token. Update the expiry date in the table above.
- **Success:** only the new tokens are listed, and the assignee list, registration and attachments work.
- **If it fails:** 401 after the change: the scopes differ from the table, or **Password** has a stray space. Put the old token back if it still exists. Scopes cannot be edited, so create the token again.

**`opsflow-backend-read`, which the settings page uses:**

- **Where:** Atlassian Administration, then the VM shell.
- **Do:**
  1. On `opsflow-bot`, create a new token the same way, with only the classic scope `read:jira-work`.
  2. Paste the block below and type the new token. What you type is not shown.
  3. After the check succeeds, delete the old token and update the expiry date in the table above.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -s -p 'Jira read token: ' v; echo
  sudo sed -i '/^OPSFLOW_JIRA_API_TOKEN=/d' .env
  printf 'OPSFLOW_JIRA_API_TOKEN=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v
  sudo docker compose up -d backend
  ```

- **Success:** the settings page shows the customers with no yellow Jira note, and the JSM list on the intake web loads.

### Replace the Slack bot token

Do this when the token may have leaked, or when n8n **Executions** shows `invalid_auth` or `token_revoked`.

- **Where:** `https://api.slack.com/apps` → the OpsFlow app, n8n, then the VM shell.
- **Do:**
  1. **If it leaked, revoke it first:** call `auth.revoke` with the old token, or remove the app from the workspace. Alerts stop until step 4.
  2. **Get a new token:** **OAuth & Permissions** → **Install to Workspace** (or **Reinstall**) → **Allow**. Put the new **Bot User OAuth Token** (`xoxb-…`) only in the password manager.
  3. **Put it in n8n:** **Credentials** → `opsflow-followup-slack-bot` → replace **Access Token** → **Save**.
  4. **Put it in the settings page:** paste the block below and type the new token.
  5. **If the app was removed:** run `/invite @OpsFlow` again in every customer channel.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -s -p 'Slack bot token: ' v; echo
  sudo sed -i '/^OPSFLOW_SLACK_BOT_TOKEN=/d' .env
  printf 'OPSFLOW_SLACK_BOT_TOKEN=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v
  sudo docker compose up -d backend
  ```

- **Success:** n8n shows *Connection tested successfully*, and **테스트 메시지** on the settings page arrives for each customer.
- **If it fails:** see *When a test message fails*.
- **Source:** Reconstructed from the Slack token documentation; not run.

### Add the Slack scopes for names

Do this when the settings page shows Slack IDs instead of names, with a yellow note.

- **Where:** `https://api.slack.com/apps` → the OpsFlow app → **OAuth & Permissions**.
- **Do:**
  1. **Bot Token Scopes** → **Add an OAuth Scope**: `users:read` and `channels:read`. Add `groups:read` too if a customer channel is private.
  2. The yellow bar → **Reinstall to Workspace** → **Allow**. A workspace admin may have to approve it.
  3. Check whether **Bot User OAuth Token** changed. It normally stays the same. If it changed, do steps 3 and 4 of *Replace the Slack bot token*.
- **Success:** after a minute, reload the settings page. Names appear next to the IDs, for example `박가상(U…)`.
- **If it fails:**
  - The yellow note stays: the app was not reinstalled (step 2).
  - Only a private channel still shows its ID: `groups:read` is missing, or the bot is not in that channel.
- **Source:** Reconstructed from the Slack `users.info` and `conversations.info` documentation; checked locally with a fake Slack server.

### Replace the OCI Generative AI key

- **Where:** OCI Console, then n8n.
- **Do:**
  1. **Analytics & AI** → **Generative AI** → **API keys** → **Create API key**, in the same region and compartment as the current key. Copy the secret of key one at once: it is shown only once.
  2. Open the new key and copy its **OCID**.
  3. **Identity & Security** → **Policies** → `opsflow-genai-policy` → edit the statements. Copy the two existing statements and change only `request.principal.id` in the copies to the new OCID. Keep the old ones for now.
  4. In n8n, replace **Token** in the credential `opsflow-genai-api-key` and **Save**.
  5. Make one draft with a synthetic request. After it works, **Deactivate** the old key and remove its two statements.
- **Success:** a synthetic request gives a draft in the intake web.
- **If it fails:** 401 in the n8n node `OCI GenAI - 초안 생성`: the **Token** is wrong, or the new key is not in the policy.

### Replace a webhook key

These keys are used between the containers. The block changes `OPSFLOW_BACKEND_KEY`; for another key, change the name in the block.

| Key | Also do |
| --- | --- |
| `OPSFLOW_BACKEND_KEY` | Nothing |
| `OPSFLOW_INTAKE_WEBHOOK_KEY` | Put the new value in **Value** of the n8n credential `opsflow-frontendhook-key` |
| `OPSFLOW_SESSION_SECRET` | Nothing. Everyone signs in again |

- **Where:** VM shell.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo sed -i "s/^OPSFLOW_BACKEND_KEY=.*/OPSFLOW_BACKEND_KEY=$(openssl rand -hex 32)/" .env
  sudo grep -c '^OPSFLOW_BACKEND_KEY=' .env
  sudo docker compose up -d frontend backend
  ```

- **Success:** it prints `1` and the settings page opens.
- **If it fails:** the settings page says *확인하지 못함 (HTTP 403)*: a container still has the old value. Run the `up -d` line again; `restart` is not enough.

### Change the admin database password

- **Where:** VM shell.
- **Do:** paste the block. It makes a new random password, writes it to `.env` and sets it in the database. The password is not shown.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo sed -i "s/^OPSFLOW_BACKEND_DB_PASSWORD=.*/OPSFLOW_BACKEND_DB_PASSWORD=$(openssl rand -hex 32)/" .env
  pw=$(sudo grep '^OPSFLOW_BACKEND_DB_PASSWORD=' .env | cut -d= -f2-)
  printf "ALTER ROLE opsflow_backend PASSWORD '%s';\n" "$pw" \
    | sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1
  unset pw
  sudo docker compose up -d backend
  ```

- **Success:** it prints `ALTER ROLE`, and the settings page opens after a reload.
- **If it fails:** no `ALTER ROLE`: the database still has the old password. Put `.env.bak-<time>` back as `.env` and run the last line again.

## Apply a change from GitHub

Every merged change reaches the VM the same way. The block is safe to run even when only one part changed.

- **Where:** VM shell, and n8n if needed.
- **Do:**
  1. Open the merged PR and its phase guide step. Note whether it needs a database migration, a `.env` value or changed n8n nodes.
  2. Paste the block below.
  3. If there is a migration or a `.env` value, do it as the guide says.
  4. If n8n nodes changed, change them as the guide says and **Publish**.
  5. Reload the browser with Ctrl+Shift+R.
- **Paste:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  ts=$(date +%Y%m%d-%H%M)
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$ts
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo cp ~/opsflow-repo/docs/user-manual.md frontend/html/help/user-manual.md
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 5; sudo docker compose ps
  curl -s -o /dev/null -w 'me without sign-in %{http_code}\n' "http://$(sudo grep -oP '^OPSFLOW_WEB_BIND=\K.*' .env || echo 127.0.0.1):8080/api/backend/v1/me"
  unset ts
  ```

- **Success:** every container is `Up` and the last line is `me without sign-in 401`. `backend` turns `healthy` after a few seconds.
- **If it fails:**
  - `frontend` keeps restarting: look at `sudo docker compose logs --tail 20 frontend`. A template line it cannot read means that `compose.override.yaml` also changed in the PR, so run `sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml` and then `sudo docker compose up -d`. In a hurry, put back `frontend.conf.template.bak-<time>`.
  - `backend` is `unhealthy`: look at `sudo docker compose logs --tail 30 backend`.
  - The guides still show old text: the two `docs` copies in the block were skipped.

## How it is set up

### Workflows (n8n)

Keep all eight n8n workflows published.

| Workflow | What it does | Runs when |
| --- | --- | --- |
| `opsflow-intake-draft-api` | AI draft and the assignee list | **초안 만들기** on the intake web |
| `opsflow-intake-submit-api` | Creates the Jira issue and stops duplicates | **Jira에 등록** on the intake web |
| `opsflow-intake-attach-api` | Attaches files to the new issue | After registration, when there are files |
| `opsflow-intake-mail-check-api` | Checks whether a mail is already registered | When a mail file is added |
| `opsflow-followup-alert` | Morning briefing | 09:00 on business days |
| `opsflow-followup-checkpoint` | Daytime check, mentions the main and backup owner | 14:00 on business days |
| `opsflow-similar-card` | AI cards used to find similar issues; replaces the provisional cards of new issues; writes nothing to Jira | Every 30 minutes |
| `opsflow-similar-suggest` | Finds similar issues and past fixes for new issues and leaves one Jira comment by `opsflow-bot` (on since 2026-12-24; off from 2026-12-25 while the cards are remade with work purpose and process, back on after a preview check), plus one follow-up when a listed open issue is resolved | Every 5 minutes |

- **If one stops:** the intake web shows an error for the four `intake` workflows. For the two `followup` workflows, see *No morning briefing*.
- **Publish version name:** `vX.Y.Z - <change summary>`. Raise Y for a feature and Z for a fix.
- **Archived workflows** never run. Find one in **Overview** with **filter → Show archived workflows** and click **Unarchive**.

### Containers

Four containers run in `<OPS_DIR>` on the VM.

| Container | What it does | Database account |
| --- | --- | --- |
| `frontend` | Sign-in, intake page, settings page, guides; passes API calls on | None |
| `backend` | Member roles, settings, Slack names, JSM request list and attachments | `opsflow_backend` |
| `n8n` | AI drafts, Jira registration, mail checks, briefing and follow-up alerts | `opsflow_n8n` (also runs the migrations) |
| `postgres` | The `opsflow` database and n8n's own database (`n8n_app`) | |

### The Jira space

OpsFlow fills these fields when it creates an issue (type `작업`). All of them must be on the type's create screen.

| Field | What OpsFlow puts in |
| --- | --- |
| 요약 | `[<customer>] <reviewed title>` |
| 설명 | Reviewed summary lines, then the source text below a divider; a JSM request adds its link on top |
| 고객사, 발생 경로 | The chosen option |
| 소통 채널 | One of 메일, OCI-HelpCenter(JSM), 메신저, 유선 |
| 고객 담당자, 시작일 | Reviewed values |
| 담당자 | 담당자 (정), or empty for 미배정 |
| 참여자 | 참여자 (부), optional |
| Attachments | Files in the mail, JSM request attachments, files added by hand. Pictures found only in an earlier mail are left out unless the engineer includes the quoted mails |

- **Source text in 설명:** normal text, so tables and pictures can be added in Jira. Text copied from a spreadsheet becomes a table. Very long text or a large table stays in a code block because of Jira's length limit; that is not an error. Issues registered before 2026-12-24 keep the code block.
- **메일 제목 field:** no longer filled since 2026-12-24; the subject is in the first line of the source text. Before deleting the field in Jira, register one mail and see that it works. If you go back to an n8n version from before that date, mail registration may need the field again.
- **You may change** the name of a field.
- **Do not change** option names: they must match the intake page. If a field is recreated and its ID changes, also change the ID in `FIELD` at the top of the n8n node `Code - Jira 등록 데이터 구성` (`opsflow-intake-submit-api`) and **Publish**.

<details>
<summary>Optional: two Jira automations</summary>

These rules are set in Jira. Whether they are on is not recorded here.

- **참여자 gets notifications:** Jira notifies only the assignee, reporter and watchers. Trigger *필드 값 변경됨* `참여자` → *관찰자 관리*, add users from `참여자`.
- **Issues on the calendar:** the calendar uses only *시작 날짜* and *기한*. Trigger *이슈 생성됨* → edit *시작 날짜* (or *기한*) to `{{issue.created.convertToTimeZone("Asia/Seoul").jiraDate}}`.

</details>

## Known gaps

As of the review on 2026-12-22.

**Watch out for**

- **A suggestion run longer than 5 minutes can overlap the next one,** and the same new issue may then get two comments. Runs usually end within a few minutes. If **Executions** of `opsflow-similar-suggest` shows runs over 4 minutes, ask for overlap protection.
- **Nobody is told automatically when an alert fails.** Look yourself with *Check every business day*. The operations-channel alert is optional and off.
- **Older JSM requests may not be greyed out.** This applies to requests registered before the submit API kept JSM records. Check Jira before registering one again.
- **Sign-in passwords are managed by hand on the VM.** There is no single sign-on yet.

**Needs an approval or a decision**

- Approval for real customer data (PR-04): who, which customers, region, retention, access. This guide is not that approval.
- An encrypted backup off the VM.
- Retention and deletion rules for mail records, AI judgements and run history.

**Not yet confirmed**

- The 14:00 run with the 2026-12-22 rules
- Similar-issue match check with known answers; English customer names in issue text are not hidden from AI
- JSM duplicate refusal and attachments
- The participant field
- The 2026-12-24 intake changes in real use: source text below a divider, pictures of earlier mails left out, mail registration without the 메일 제목 field
- Deactivating the previous GenAI key
- A second engineer's access

---

## 한국어

OpsFlow를 운영하는 사람을 위한 안내입니다. OpsFlow를 쓰기만 하는 팀원은 [사용자 매뉴얼](user-manual.md#한국어)을 봅니다.

### 시작하기 전에

#### 자주 찾는 일

| 하려는 일 | 볼 곳 |
| --- | --- |
| 오늘 알림이 잘 나갔는지 확인 | 「영업일마다 확인할 것」 |
| 브리핑이 안 왔을 때 | 「아침 브리핑이 오지 않음」 |
| 신규 이슈에 유사 이슈 댓글이 없을 때 | 「유사 이슈 댓글이 없음」 |
| 새 고객사 연결 | 「신규 고객사 등록」 |
| 담당자 변경 | 「정·부 담당 지정과 변경」 |
| 공휴일 등록 | 「휴무일 추가」 |
| 새 팀원, 비밀번호 | 「사람 추가」, 「사람 제거, 비밀번호 재설정」 |
| 머지한 변경을 서버에 반영 | 「GitHub 변경 반영」 |

#### 꼭 지킬 것

- **상태(2026-12-22):** 운영 중입니다.
- **고객 데이터:** 실제 고객 데이터는 요구사항 PR-04의 승인(리전, 보존, 접근, 삭제) 범위에서만 씁니다. 이 승인은 아직 기록되어 있지 않습니다(「알려진 빈틈」). 시험은 가상 데이터로 합니다.
- **비밀 값:** 토큰, 키, 실제 채널·멤버 ID를 GitHub, Jira 댓글, 채팅에 붙여 넣지 않습니다.
- **변경은 설정 화면에서 합니다.** 누가, 언제, 무엇을 바꿨는지 **변경 기록**에 남습니다. `psql`은 설정 화면이 멈췄을 때만 씁니다. `psql`로 바꾼 것은 남지 않으니 팀 기록에 사유를 따로 적습니다.

#### 역할별로 할 수 있는 일

| 역할 | 접수 웹 | 설정 화면 |
| --- | --- | --- |
| 관리자 `admin` | 사용 | 모두 보고 바꿈(회원 포함) |
| 운영자 `operator` | 사용 | 보기, 고객사 연결·담당자·휴무일, 고객사별 켜기와 끄기, 테스트 메시지 |
| 엔지니어 `engineer` | 사용 | 보기만 |
| 조회 `viewer` | 사용 안 함 | 보기만 |

#### OpsFlow 열기

- **화면:** 회사 네트워크의 브라우저.
- **할 일:** 아래 주소를 열고 로그인합니다.
  - 접수 웹: `https://<OPSFLOW_HOST>/`
  - 설정 화면: `https://<OPSFLOW_HOST>/admin/`
- **성공 시:** 오른쪽 위에 계정 이름이 보입니다.
- **실패 시 확인:**
  - 아무 답이 없음: 허용된 회사 대역 밖이거나 API Gateway가 멈췄습니다. OCI 콘솔 → API Gateway → 배포 기록을 봅니다.
  - *로그인 ID 또는 비밀번호가 맞지 않습니다*: 비밀번호가 틀렸거나 로그인 파일에 내 로그인이 없습니다(「사람 추가」).
  - *로그인 시도가 너무 많습니다*: 1분 기다립니다.
  - *접근 권한 없음*: 회원으로 등록되지 않았거나 꺼져 있습니다(「사람 추가」).

> **참고** `<OPSFLOW_HOST>`: 사람들이 OpsFlow를 열 때 입력하는 호스트 이름. 따로 정한 DNS 이름이 없으면 API Gateway의 이름이며, OCI 콘솔 → **Developer Services** → **API Gateway** → **Gateways** → 게이트웨이 → **Hostname**에서 봅니다.

<details>
<summary>API Gateway 없이 SSH 포워딩으로 열기</summary>

1. Bastion 세션을 열고(OCI 콘솔 → **Bastion** → **Create session**, *Managed SSH session*, 사용자 `opc`), 복사한 SSH 명령에 `-L <INTAKE_LOCAL_PORT>:127.0.0.1:8080`을 붙여 접속합니다. Tabby에 저장한 프로필이 있으면 그 프로필로 접속합니다.
2. 브라우저에서 `http://localhost:<INTAKE_LOCAL_PORT>/`를 엽니다.

*Connection refused*가 나오면 SSH 세션이나 포워딩이 열려 있지 않습니다.

> **참고** `<INTAKE_LOCAL_PORT>`: `127.0.0.1:8080`으로 가는 SSH 포워딩의 내 PC 쪽 포트. 비어 있는 포트면 되고, Tabby에서는 프로필의 **Ports**에 있습니다.

</details>

#### DB 셸 열기

이 문서의 `psql` 방법은 모두 여기서 실행합니다. Bastion으로 VM에 들어가 아래를 붙여 넣습니다. DB는 API Gateway로 열리지 않습니다.

```bash
cd <OPS_DIR>
sudo docker compose exec postgres psql -U opsflow_n8n -d opsflow
```

> **참고** `<OPS_DIR>`: VM의 Compose 프로젝트 폴더로, `compose.yaml`과 `.env`가 있는 곳입니다. 기억나지 않으면 `sudo docker compose ls`의 **CONFIG FILES**에서 봅니다. 이 문서의 「VM 셸」은 모두 이 폴더에서 실행합니다.

### 정기 확인

#### 영업일마다 확인할 것

- **화면:** Slack, 그다음 설정 화면.
- **할 일:**
  1. 09:00에 고객사 채널마다 아침 브리핑이 왔는지 봅니다. 안 왔으면 「아침 브리핑이 오지 않음」을 봅니다.
  2. 14:00에 남은 이슈가 있는 고객사의 브리핑 아래에 업무 중 확인 답글이 달렸는지 봅니다.
  3. 설정 화면의 **고객사 연결**에 예상하지 못한 *채널 없음*이나 *Jira에 없음*이 없는지 봅니다. 채널이 있어야 할 고객사면 「신규 고객사 등록」을 합니다.

#### 매달 확인할 것

- **할 일:**
  1. 백업을 만들고 확인합니다([복원 시험](phase-2-restore-drill.md#한국어) 1절). 승인된 곳에만 둡니다.
  2. 「인증 정보」의 만료일을 팀 달력과 맞춰 봅니다.
  3. **변경 기록**에 아무도 기억하지 못하는 변경이 없는지 봅니다.

### 문제가 생겼을 때

#### 아침 브리핑이 오지 않음

이 순서로 확인합니다.

1. **쉬는 날인지:** 주말이거나 **휴무일**에 등록한 날이면 오지 않는 게 맞습니다.
2. **고객사 연결:** 고객사가 *연결됨*인지 보고 **테스트 메시지**를 보내 봅니다. 실패하면 「테스트 메시지가 실패할 때」를 봅니다.
3. **오늘 실행:** 「실행 기록 보기」로 09:00 실행을 찾습니다.
   - 실행이 없음: n8n에서 `opsflow-followup-alert`가 Publish되어 있는지, VM 셸에서 `sudo docker compose ps`로 n8n이 `Up`인지 봅니다.
   - `failed`가 `0`보다 큼: `detail`에 고객사와 Slack 오류가 나옵니다.
4. **보낼 이슈:** 실패 없이 아무것도 안 올라왔다면 규칙에 맞는 열린 이슈가 없었습니다.

#### 테스트 메시지가 실패할 때

| 오류 | 뜻 | 조치 |
| --- | --- | --- |
| `not_in_channel` | 봇이 채널에 없음 | 채널에서 `/invite @OpsFlow` |
| `channel_not_found` | ID가 틀렸거나 봇 없는 비공개 채널 | ID를 다시 복사하고 봇을 초대 |
| `is_archived` | 보관된 채널 | 다른 채널 사용 |
| `invalid_auth` | Slack 토큰이 틀렸거나 폐기됨 | 「Slack 봇 토큰 교체」 |

#### 실행 기록 보기

09:00 브리핑과 14:00 확인의 실행 기록은 n8n과 DB 표 `alert_run`에 남습니다. 설정 화면에는 보이지 않습니다.

- **화면:** 브라우저에서 n8n(`http://localhost:5678`, SSH 포워딩 필요).
- **할 일:**
  1. **Overview**에서 `opsflow-followup-alert`(09:00)나 `opsflow-followup-checkpoint`(14:00)를 엽니다.
  2. **Executions**를 누릅니다. 빨간 실행을 열면 실패한 노드와 오류가 보입니다.
- **성공 시:** 오늘 09:00 무렵 실행이 있습니다. 14:00 뒤에는 14:00 무렵 실행도 있습니다.
- **실패 시 확인:** 오늘 실행이 없으면 「아침 브리핑이 오지 않음」의 3을 봅니다.

<details>
<summary>DB에서 고객사별 결과 보기(psql)</summary>

「DB 셸 열기」로 들어가 실행합니다.

  ```sql
  SELECT started_at AT TIME ZONE 'Asia/Seoul' AS kst, candidates, sent, unmapped, failed,
         CASE WHEN detail ? 'replies' OR detail ? 'skip_reason' THEN '14:00 check' ELSE 'briefing' END AS kind
    FROM alert_run ORDER BY started_at DESC LIMIT 10;
  SELECT detail->'failed' AS failed, detail->'unmapped' AS unmapped
    FROM alert_run WHERE failed > 0 OR unmapped > 0 ORDER BY started_at DESC LIMIT 5;
  ```

- `failed`가 `0`이면 정상입니다.
- `unmapped`가 `0`보다 크면 열린 이슈가 있는 고객사에 채널이 없습니다(「신규 고객사 등록」).

</details>

#### 유사 이슈 댓글이 없음

신규 이슈에는 보통 5분 안에 `opsflow-bot` 댓글이 달립니다. AI가 충분히 비슷한 사례를 찾지 못하면 달리지 않습니다. 「DB 셸 열기」로 들어가 확인합니다.

  ```sql
  SELECT similar_enabled, similar_comment_enabled FROM alert_setting WHERE id = 1;
  SELECT issue_key, status, attempts, detail, updated_at AT TIME ZONE 'Asia/Seoul' AS kst
    FROM similar_issue_run ORDER BY updated_at DESC LIMIT 10;
  ```

| 보이는 것 | 뜻 | 할 일 |
| --- | --- | --- |
| `similar_comment_enabled`가 `f` | 댓글이 꺼져 있어 n8n에서만 보임(dry run) | `UPDATE alert_setting SET similar_comment_enabled = true, updated_at = now() WHERE id = 1;` |
| 목록에 그 이슈가 없음 | 아직 처리 전이거나 대상이 아님(만든 지 하루가 넘었거나 이미 완료) | 5분 기다리고, `opsflow-similar-suggest`의 **Executions**를 봅니다 |
| `commented` | 댓글을 남김 | Jira를 다시 봅니다 |
| `no_match` | AI가 충분히 비슷한 사례를 찾지 못함 | 할 일 없음. 다시 보게 하려면 아래를 봅니다 |
| `failed`, `attempts` 4 미만 | AI나 Jira 호출이 실패했고 다음 실행에서 다시 시도함 | 기다립니다 |
| `failed`, `attempts` 4 | 재시도까지 모두 실패. 다음 아침 브리핑에 `유사 이슈 확인 실패` 표시 | `detail`을 읽습니다. `403`이면 `opsflow-bot`이 스페이스에 댓글을 달 권한이 없습니다 |
| 대상만 같고 다른 작업인 사례가 댓글에 나옴 | 작업 목적이 없는 옛 카드가 아직 쓰이거나, AI가 작업 목적을 잘못 읽음 | `SELECT count(*) FILTER (WHERE purpose <> ''), count(*) FROM similar_issue_card;`를 실행합니다. 앞 숫자가 뒤보다 많이 작으면 아래 *카드 모두 다시 만들기*를 합니다. 아니면 두 이슈 키를 프롬프트 관리자에게 보냅니다 |

- **이슈 하나 다시 보기:** `DELETE FROM similar_issue_run WHERE issue_key = '<ISSUE_KEY>';` 만든 지 하루 안이고 열려 있으면 다음 실행에서 다시 처리합니다. 비슷한 이슈를 찾으면 실제 댓글이 달립니다.
- **댓글만 끄기:** 위 `UPDATE`를 `false`로 실행합니다. 카드는 계속 만듭니다.
- **카드 모두 다시 만들기:** 댓글을 끈 뒤 `UPDATE similar_card_cursor SET since = '2000-01-01';`를 실행합니다. 카드 워크플로가 실행마다 30개씩 다시 만듭니다(이슈 300건이면 5시간쯤, `opsflow-similar-card`에서 **Execute workflow**를 누르면 빨라짐). 위 확인의 두 숫자가 비슷해지면 댓글을 다시 켭니다.
- **기능 전체 끄기:** `UPDATE alert_setting SET similar_enabled = false, updated_at = now() WHERE id = 1;`

> **자리표시자** `<ISSUE_KEY>`: Jira 이슈 키. 이슈 화면 맨 위에 있습니다.

### 고객사

#### 신규 고객사 등록

Jira `고객사` 필드에 선택지를 넣으면 접수 웹에 바로 나옵니다. Slack 알림은 채널을 연결한 뒤부터 갑니다.

- **화면:** Jira(관리자 권한 필요), Slack, 그다음 설정 화면.
- **할 일:**
  1. **Jira에 이름 추가:** **⚙ 설정** → **Work items** → **Fields** → `고객사` → **⋯** → **Contexts and default value** → **Edit options**에서 팀이 쓰는 그대로 고객사 이름을 넣고 **Add**를 누릅니다.
  2. **Slack 채널 만들기:** 내부 알림 채널을 만들고 채널에서 `/invite @OpsFlow`를 입력합니다. 비공개 채널도 됩니다. 고객은 초대하지 않습니다.
  3. **ID 복사:** 채널 이름 → **정보** → **채널 ID**(C로 시작). 정·부 담당의 멤버 ID도 복사합니다(「정·부 담당 지정과 변경」).
  4. **연결:** 설정 화면 → **고객사 연결** → *채널 없음*인 새 고객사의 **연결하기**. 복사한 ID를 넣고 **변경 사유**에 `신규 고객사 연결`을 적습니다.
  5. **확인하고 저장:** **테스트 메시지**를 눌러 Slack에서 맞는 사람이 멘션됐는지 보고 **저장**합니다.
- **성공 시:**
  - 고객사가 *연결됨*으로 바뀌고 **변경 기록**에 `route.create`가 남습니다.
  - 다음 영업일 09:00 브리핑이 새 채널에 올라옵니다. 열린 이슈가 없으면 아무것도 오지 않습니다.
- **실패 시 확인:**
  - 설정 화면에 고객사가 안 보임: 1분 뒤 새로 고칩니다. 그래도 없으면 Jira 선택지가 다른 필드 컨텍스트에 있거나 비활성입니다.
  - 테스트에서 *not_in_channel*: 2의 `/invite`를 건너뛰었습니다.

<details>
<summary>설정 화면이 멈췄을 때: psql로 등록</summary>

먼저 선택지 ID를 확인합니다. Jira에 로그인한 브라우저에서 `https://<JIRA_SITE>/rest/api/3/issue/<ISSUE_KEY>/editmeta`를 열고 `"고객사"`를 찾아, 해당 고객사 `"value"` 옆의 `"id"`를 메모합니다. 그다음 「DB 셸 열기」로 들어가 실행합니다.

> **참고** `<JIRA_SITE>`: Jira 주소창에 보이는 호스트 이름. `<ISSUE_KEY>`: 편집 화면에 `고객사`가 있는 이슈 아무거나.

  ```sql
  \prompt 'Customer option ID: ' oid
  \prompt 'Customer name: ' cname
  \prompt 'Channel ID: ' cid
  \prompt 'Main owner member ID: ' own
  \prompt 'Backup owner member ID: ' bak
  INSERT INTO alert_route (customer_option_id, customer_name, channel_id, owner_slack_user, backup_slack_user)
    VALUES (:'oid', :'cname', :'cid', NULLIF(:'own', ''), NULLIF(:'bak', ''));
  ```

`violates check constraint`가 나오면 ID 대신 채널 이름을 넣은 것입니다.

</details>

#### 고객사 종료

잠시 멈추는 것이면 「고객사 하나만 알림 끄기」를 합니다. 아래는 계약이 끝났을 때입니다.

- **화면:** 설정 화면, 그다음 Jira.
- **할 일:**
  1. 설정 화면에서 고객사 → **연결 해제** → 사유 입력(예: `계약 종료 2027-01-31`) → **해제**.
  2. Jira `고객사`의 **Edit options**에서 선택지를 **Disable**합니다. 지난 이슈가 값을 유지하도록 지우지는 않습니다.
  3. 더 쓰지 않는 Slack 채널은 보관합니다.
- **성공 시:** 고객사가 목록에서 사라지고, **변경 기록**에 `route.delete`가 사유와 함께 남습니다.
- **실패 시 확인:** 고객사가 *Jira에 없음*으로 남음: 연결보다 선택지를 먼저 껐습니다. 고객사를 열어 **연결 해제**합니다.

<details>
<summary>설정 화면이 멈췄을 때: psql로 연결 해제</summary>

```sql
DELETE FROM alert_route WHERE customer_option_id = '<CUSTOMER_OPTION_ID>';
```

> **참고** `<CUSTOMER_OPTION_ID>`: 고객사의 Jira 선택지 ID. 설정 화면의 고객사 패널에 *Jira 고객사 선택지 ID …*로 보입니다. 화면이 멈췄으면 `SELECT customer_option_id, customer_name FROM alert_route;`로 찾습니다.

</details>

#### 정·부 담당 지정과 변경

정·부 담당은 14:00 업무 중 확인 답글에서 멘션되는 사람입니다. Jira 담당자와는 별개이고, Slack 멤버 ID로 저장합니다.

- **화면:** Slack, 그다음 설정 화면.
- **할 일:**
  1. Slack에서 사람 이름 → **전체 프로필 보기** → **⋮** → **멤버 ID 복사**(U나 W로 시작).
  2. 설정 화면 → 고객사 → **수정** → **정 담당 멤버 ID**나 **부 담당 멤버 ID**에 붙여 넣습니다.
  3. 칸 아래에 나오는 Slack 이름이 맞는 사람인지 봅니다.
  4. **테스트 메시지**로 멘션을 확인하고 **저장**합니다.
- **성공 시:** 표에 새 이름이 보이고, **변경 기록**에 이전·새 담당자와 함께 `route.update`가 남습니다.
- **실패 시 확인:**
  - *정 담당과 다른 사람이어야 합니다*: 정·부 담당에 같은 ID를 넣었습니다.
  - 칸이 빨개짐: 이름이나 이메일을 넣었습니다. 멤버 ID를 복사합니다.
  - 이름 없이 ID만 보임: 봇에 읽기 권한이 없습니다(「Slack 이름 보기 권한 추가」).
  - 멘션이 *@unknown*이나 다른 사람: 다른 워크스페이스나 다른 사람의 ID입니다.

> **참고** 이미 연결된 고객사의 **채널**을 바꿀 때는 **변경 사유**가 꼭 필요합니다. 담당자만 바꿀 때는 없어도 됩니다.

<details>
<summary>설정 화면이 멈췄을 때: psql로 변경</summary>

Slack에서 두 사람의 멤버 ID를 복사한 뒤 「DB 셸 열기」로 들어가 실행합니다. 첫 줄에서 고객사별 선택지 ID가 나옵니다.

  ```sql
  SELECT customer_option_id, customer_name, owner_slack_user, backup_slack_user FROM alert_route;
  \prompt 'Customer option ID: ' oid
  \prompt 'Main owner member ID: ' own
  \prompt 'Backup owner member ID: ' bak
  UPDATE alert_route SET owner_slack_user = NULLIF(:'own', ''), backup_slack_user = NULLIF(:'bak', ''), updated_at = now()
    WHERE customer_option_id = :'oid';
  ```

`UPDATE 1`이면 바뀐 것이고, `UPDATE 0`이면 선택지 ID가 틀린 것입니다. `violates check constraint`가 나오면 멤버 ID(U나 W로 시작)가 아닌 값을 넣은 것입니다. 비워 두고 Enter를 누르면 그 담당이 지워집니다.

</details>

#### 고객사 하나만 알림 끄기

알림은 모든 고객사에 켜 두는 것이 기본입니다. 계약 일시 중지나 고객 요청 같은 특수한 경우에만 그 고객사 하나를 끕니다.

- **화면:** 설정 화면 → **고객사 연결** → 그 고객사의 **수정**.
- **할 일:** **이 고객사 알림 받기** 체크를 풀고, 사유(예: `계약 일시 중지`)를 적고 **저장**합니다. 다시 받을 때는 체크하고 저장합니다.
- **성공 시:** 고객사가 *꺼짐*으로 보입니다. 채널과 담당은 그대로 남고, 다음 09:00 브리핑과 14:00 확인에서 빠집니다.
- **실패 시 확인:** 모든 고객사의 알림이 꺼짐으로 보임: 예전에 `psql`로 전체 스위치를 끈 것입니다. `admin`이 옆의 **켜기**를 누릅니다.

<details>
<summary>설정 화면이 멈췄을 때: psql로 끄기</summary>

```sql
UPDATE alert_route SET enabled = false, updated_at = now() WHERE customer_option_id = '<CUSTOMER_OPTION_ID>';
```

다시 켤 때는 `false`를 `true`로 바꿔 실행합니다. `<CUSTOMER_OPTION_ID>`는 「고객사 종료」의 참고를 봅니다.

</details>

#### 휴무일 추가

주말은 자동으로 건너뜁니다. 공휴일은 등록한 날만 건너뜁니다. 지금은 성탄절(2026-12-25)과 신정(2027-01-01)이 등록되어 있습니다.

- **화면:** 설정 화면 → **휴무일**.
- **할 일:** 날짜를 입력하거나(예: `2027-02-08`, `2.8`) 달력에서 고르고, 이름을 적고 **추가**를 누릅니다. 지울 때는 **삭제**를 누릅니다.
- **성공 시:** 목록에 그날이 보입니다. 그날은 브리핑과 확인이 돌지 않습니다.
- **실패 시 확인:** 달력에 빨간 점이 있는 날은 이미 등록된 날입니다.

<details>
<summary>설정 화면이 멈췄을 때: psql로 추가</summary>

  ```sql
  INSERT INTO alert_holiday (holiday, name) VALUES ('<YYYY-MM-DD>', '<HOLIDAY_NAME>');
  SELECT holiday, name FROM alert_holiday WHERE holiday >= current_date ORDER BY holiday;
  ```

`INSERT 0 1`이 나오면 성공입니다. `duplicate key`는 이미 있는 날입니다.

> **참고** `<YYYY-MM-DD>`: 날짜(예: `2027-02-17`). `<HOLIDAY_NAME>`: `설날` 같은 이름.

</details>

#### 접수 웹에서 JSM 프로젝트 하나 더 허용

접수 웹의 **OCI-HelpCenter (JSM)** 목록에는 `.env`에 적은 JSM 프로젝트의 요청만 나옵니다.

- **화면:** Jira 관리자, 그다음 VM 셸.
- **할 일:**
  1. Jira 관리자에게 OpsFlow 읽기 토큰(`opsflow-backend-read`)의 계정에 새 프로젝트의 **프로젝트 찾아보기** 권한을 요청합니다.
  2. 아래 블록을 붙여 넣습니다. 지금 키 목록이 보이면 **기존 키와 새 키를 함께** 쉼표로 이어 입력합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo grep '^OPSFLOW_JSM_PROJECT_KEYS=' .env
  read -r -p 'all JSM project keys (comma separated): ' k
  sudo sed -i '/^OPSFLOW_JSM_PROJECT_KEYS=/d' .env
  printf 'OPSFLOW_JSM_PROJECT_KEYS=%s\n' "$k" | sudo tee -a .env >/dev/null; unset k
  sudo docker compose up -d backend
  ```

- **성공 시:** 접수 화면 목록에 새 프로젝트의 요청이 보입니다.
- **실패 시 확인:**
  - *OpsFlow에서 불러오도록 정한 JSM 프로젝트가 아닙니다*: 목록에 키가 없습니다.
  - *볼 수 없습니다*나 *찾지 못했습니다*: 1의 권한이 없습니다.

### 사람

#### 사람 추가

팀 공용 계정을 쓰는 사람에게는 공용 로그인만 알려 주고 3부터 합니다.

- **화면:** VM 셸, 설정 화면, Atlassian Administration.
- **할 일:**
  1. **로그인 계정:** 아래 블록을 실행합니다. 비밀번호는 본인이 직접 치거나, 임시 비밀번호를 정해 직접 전합니다.
  2. **회원:** 설정 화면 → **회원** → **회원 추가**(`admin`만). 1의 로그인 ID와 똑같이 넣습니다. 요청을 등록하는 사람은 `engineer`, 고객사 연결까지 하는 사람은 `operator`입니다.
  3. **Jira 그룹:** 이슈를 배정받을 사람이면 Jira 그룹 `<JIRA_TEAM_GROUP>`에 넣습니다. Atlassian Administration → **Directory** → **Groups** → 그룹 → **Add group members**이며, 조직 관리자 권한이 필요합니다.
  4. **안내:** 「OpsFlow 열기」를 알려 줍니다. VM 작업을 할 사람에게는 Bastion 접근(OCI 정책, 본인 SSH 키)도 줍니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py set frontend/auth/users
  ```

- **성공 시:** 로그인이 되고, 접수 웹 담당자 목록에 이름이 나옵니다.
- **실패 시 확인:** *접근 권한 없음*: 1과 2의 로그인 ID가 다릅니다. 대소문자도 같아야 합니다.

> **참고** `<JIRA_TEAM_GROUP>`: 접수 웹 담당자 목록에 쓰는 Jira 그룹 이름. n8n 노드 `Jira - 담당자 그룹 조회`의 URL에 같은 이름이 있습니다.

<details>
<summary>설정 화면이 멈췄을 때: psql로 회원 추가</summary>

```sql
INSERT INTO opsflow_member (login, role, display_name) VALUES ('<LOGIN>', '<ROLE>', '<DISPLAY_NAME>');
```

> **참고**
> - `<LOGIN>`: 로그인 파일과 같은 ID. 영문자, 숫자, `.`, `_`, `@`, `-`만 씁니다.
> - `<ROLE>`: `admin`, `operator`, `engineer`, `viewer` 중 하나.
> - `<DISPLAY_NAME>`: 화면에 보일 이름.

</details>

#### 사람 제거, 비밀번호 재설정

**제거**

1. VM 셸에서 로그인 계정을 지웁니다. `<LOGIN>`은 그 사람의 로그인 ID입니다.

   ```bash
   cd <OPS_DIR>
   sudo python3 ~/opsflow-repo/deploy/nginx/opsflow-passwd.py delete frontend/auth/users <LOGIN>
   ```

2. 설정 화면 → **회원** → 그 사람의 **수정**에서 끕니다. 변경 기록에 이름이 남도록 지우지 않습니다.
3. Jira 그룹 `<JIRA_TEAM_GROUP>`에서 뺍니다.
4. 고객사의 정·부 담당이었다면 다른 사람으로 바꿉니다(「정·부 담당 지정과 변경」).

**비밀번호 재설정**

「사람 추가」의 블록을 같은 로그인 ID로 다시 실행합니다. 그 계정으로 로그인한 사람은 모두 바로 로그아웃됩니다. 공용 계정을 쓰던 팀원이 나갈 때도 이렇게 바꿉니다. 컨테이너는 다시 시작하지 않아도 됩니다.

<details>
<summary>설정 화면이 멈췄을 때: psql로 회원 끄기</summary>

```sql
UPDATE opsflow_member SET enabled = false, updated_at = now() WHERE login = '<LOGIN>';
```

</details>

### 인증 정보

만료일은 팀 달력에 넣고, 특정 사람이 아니라 역할이 맡습니다.

**만료되는 것**

| 인증 정보 | 쓰는 곳 | 만료 | 교체 방법 |
| --- | --- | --- | --- |
| Jira 토큰 `opsflow-jira-bot-work`, `opsflow-jira-bot-group-read` | n8n의 모든 Jira 호출 | **2027-06-30** | 「Jira 토큰 교체」 |
| Jira 읽기 토큰 `opsflow-backend-read` | 설정 화면, JSM 요청 목록 | **2027-06-30** | 「Jira 토큰 교체」 |
| OCI Generative AI 키 `opsflow-genai-key` | AI 초안, 브리핑, 유사 이슈 | **2027-06-30**(키 1), **2027-12-31**(키 2) | 「OCI Generative AI 키 교체」 |

**만료되지 않는 것**(유출됐을 때 교체)

| 인증 정보 | 쓰는 곳 | 교체 방법 |
| --- | --- | --- |
| Slack 봇 토큰(n8n과 `.env`에 하나씩) | 브리핑, 확인, 테스트 메시지 | 「Slack 봇 토큰 교체」 |
| `OPSFLOW_INTAKE_WEBHOOK_KEY` | nginx → n8n | 「Webhook 키 교체」 |
| `OPSFLOW_BACKEND_KEY` | nginx → `backend` | 「Webhook 키 교체」 |
| `OPSFLOW_SESSION_SECRET` | 로그인 쿠키 | 「Webhook 키 교체」 |
| `OPSFLOW_BACKEND_DB_PASSWORD` | `backend`의 DB 계정 | 「관리자 DB 비밀번호 변경」 |
| 로그인 비밀번호 | `frontend/auth/users` | 「사람 제거, 비밀번호 재설정」 |

#### Jira 토큰 교체

만료 두 주 전에 시작합니다. 옛 토큰은 새 토큰을 확인한 뒤에 지웁니다.

**n8n이 쓰는 토큰 두 개**는 이렇게 바꿉니다.

| 토큰과 n8n 자격 증명 이름 | 스코프 |
| --- | --- |
| `opsflow-jira-bot-work` | classic `read:jira-work`, `write:jira-work` |
| `opsflow-jira-bot-group-read` | granular `read:group:jira`, `read:user:jira`, `read:avatar:jira` |

- **화면:** Atlassian Administration → **Directory** → **Service accounts** → `opsflow-bot`, 그다음 n8n → **Overview** → **Credentials**.
- **할 일:** 토큰마다 한 번씩 합니다.
  1. **자격 증명 만들기**로 같은 이름, 위 표의 스코프, 새 만료일의 API 토큰을 만듭니다. 토큰은 한 번만 보입니다.
  2. n8n에서 같은 이름의 자격 증명을 열어 **Password**만 바꾸고 **Save**합니다. 워크플로를 다시 Publish하지 않아도 됩니다.
  3. 접수 웹에서 가상 데이터로 초안을 만들고 등록한 뒤, n8n **Executions**의 Jira 노드에 401이 없는지 봅니다.
  4. `opsflow-bot` → **Credentials**에서 옛 토큰을 지우고, 위 표의 만료일을 고칩니다.
- **성공 시:** 새 토큰만 목록에 있고 담당자 목록, 등록, 첨부가 됩니다.
- **실패 시 확인:** 바꾼 뒤 401: 스코프가 표와 다르거나 **Password**에 공백이 들어갔습니다. 옛 토큰이 남아 있으면 되돌립니다. 스코프는 고칠 수 없으니 토큰을 다시 만듭니다.

**설정 화면이 쓰는 `opsflow-backend-read`**는 이렇게 바꿉니다.

- **화면:** Atlassian Administration, 그다음 VM 셸.
- **할 일:**
  1. `opsflow-bot`에서 같은 방법으로 새 토큰을 만듭니다. 스코프는 classic `read:jira-work` 하나만 고릅니다.
  2. 아래 블록을 붙여 넣고 새 토큰을 입력합니다. 입력한 글자는 보이지 않습니다.
  3. 성공을 확인한 뒤 옛 토큰을 지우고, 위 표의 만료일을 고칩니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -s -p 'Jira read token: ' v; echo
  sudo sed -i '/^OPSFLOW_JIRA_API_TOKEN=/d' .env
  printf 'OPSFLOW_JIRA_API_TOKEN=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v
  sudo docker compose up -d backend
  ```

- **성공 시:** 설정 화면에 고객사가 보이고 노란 Jira 안내가 없습니다. 접수 웹의 JSM 목록도 나옵니다.

#### Slack 봇 토큰 교체

토큰이 유출됐을 수 있거나, n8n **Executions**에 `invalid_auth`나 `token_revoked`가 보일 때 합니다.

- **화면:** `https://api.slack.com/apps` → OpsFlow 앱, n8n, 그다음 VM 셸.
- **할 일:**
  1. **유출됐다면 먼저 폐기:** 옛 토큰으로 `auth.revoke`를 부르거나 워크스페이스에서 앱을 제거합니다. 4까지 알림이 멈춥니다.
  2. **새 토큰 받기:** **OAuth & Permissions** → **Install to Workspace**(또는 **Reinstall**) → **허용**. 새 **Bot User OAuth Token**(`xoxb-…`)은 비밀번호 관리자에만 넣습니다.
  3. **n8n에 넣기:** **Credentials** → `opsflow-followup-slack-bot` → **Access Token**을 바꾸고 **Save**.
  4. **설정 화면에 넣기:** 아래 블록을 붙여 넣고 새 토큰을 입력합니다.
  5. **앱을 제거했었다면:** 고객사 채널마다 `/invite @OpsFlow`를 다시 합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  read -r -s -p 'Slack bot token: ' v; echo
  sudo sed -i '/^OPSFLOW_SLACK_BOT_TOKEN=/d' .env
  printf 'OPSFLOW_SLACK_BOT_TOKEN=%s\n' "$v" | sudo tee -a .env >/dev/null; unset v
  sudo docker compose up -d backend
  ```

- **성공 시:** n8n에 *Connection tested successfully*가 나오고, 고객사마다 설정 화면의 **테스트 메시지**가 도착합니다.
- **실패 시 확인:** 「테스트 메시지가 실패할 때」를 봅니다.
- **근거:** Slack 토큰 문서로 재구성. 실행하지 않았습니다.

#### Slack 이름 보기 권한 추가

설정 화면에 Slack 이름 대신 ID만 보이고 노란 안내가 나올 때 합니다.

- **화면:** `https://api.slack.com/apps` → OpsFlow 앱 → **OAuth & Permissions**.
- **할 일:**
  1. **Bot Token Scopes** → **Add an OAuth Scope**에서 `users:read`, `channels:read`를 넣습니다. 비공개 고객사 채널이 있으면 `groups:read`도 넣습니다.
  2. 노란 띠의 **Reinstall to Workspace** → **허용**. 워크스페이스 관리자 승인이 필요할 수 있습니다.
  3. **Bot User OAuth Token**이 바뀌었는지 봅니다. 보통 그대로입니다. 바뀌었으면 「Slack 봇 토큰 교체」의 3, 4를 합니다.
- **성공 시:** 1분 뒤 설정 화면을 새로 고치면 ID 옆에 이름이 보입니다. 예: `박가상(U…)`.
- **실패 시 확인:**
  - 노란 안내가 계속 보임: 2의 재설치를 하지 않았습니다.
  - 비공개 채널만 ID로 보임: `groups:read`가 없거나 봇이 그 채널에 없습니다.
- **근거:** Slack `users.info`, `conversations.info` 문서로 재구성. 가짜 Slack 서버로 로컬 확인.

#### OCI Generative AI 키 교체

- **화면:** OCI 콘솔, 그다음 n8n.
- **할 일:**
  1. **Analytics & AI** → **Generative AI** → **API keys** → **Create API key**로 지금 키와 같은 리전, 같은 컴파트먼트에 새 키를 만듭니다. key one의 secret은 한 번만 보이니 바로 복사합니다.
  2. 새 키를 열어 **OCID**를 복사합니다.
  3. **Identity & Security** → **Policies** → `opsflow-genai-policy`의 문장 편집에서 기존 두 문장을 복사해 덧붙이고, 덧붙인 문장의 `request.principal.id`만 새 OCID로 바꿉니다. 옛 문장은 아직 둡니다.
  4. n8n 자격 증명 `opsflow-genai-api-key`의 **Token**을 바꾸고 **Save**합니다.
  5. 가상 요청으로 초안을 한 번 만들어 봅니다. 잘 되면 옛 키를 **Deactivate**하고 옛 문장 두 개를 지웁니다.
- **성공 시:** 접수 웹에서 가상 요청으로 초안이 나옵니다.
- **실패 시 확인:** n8n의 `OCI GenAI - 초안 생성`에 401: **Token**이 틀렸거나 정책에 새 키가 없습니다.

#### Webhook 키 교체

컨테이너끼리 쓰는 키입니다. 아래는 `OPSFLOW_BACKEND_KEY`를 바꾸는 예입니다. 다른 키는 블록의 이름을 바꿔 실행합니다.

| 바꿀 키 | 더 할 일 |
| --- | --- |
| `OPSFLOW_BACKEND_KEY` | 없음 |
| `OPSFLOW_INTAKE_WEBHOOK_KEY` | n8n 자격 증명 `opsflow-frontendhook-key`의 **Value**도 새 값으로 바꿉니다 |
| `OPSFLOW_SESSION_SECRET` | 없음. 모두 다시 로그인합니다 |

- **화면:** VM 셸.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo sed -i "s/^OPSFLOW_BACKEND_KEY=.*/OPSFLOW_BACKEND_KEY=$(openssl rand -hex 32)/" .env
  sudo grep -c '^OPSFLOW_BACKEND_KEY=' .env
  sudo docker compose up -d frontend backend
  ```

- **성공 시:** `1`이 나오고 설정 화면이 열립니다.
- **실패 시 확인:** 설정 화면에 *확인하지 못함 (HTTP 403)*: 컨테이너가 옛 값을 쓰고 있습니다. `restart`가 아니라 위의 `up -d`를 다시 실행합니다.

#### 관리자 DB 비밀번호 변경

- **화면:** VM 셸.
- **할 일:** 아래 블록을 붙여 넣습니다. 새 비밀번호를 무작위로 만들어 `.env`에 쓰고 DB에도 맞춥니다. 비밀번호는 화면에 나오지 않습니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  sudo cp -p .env .env.bak-$(date +%Y%m%d-%H%M)
  sudo sed -i "s/^OPSFLOW_BACKEND_DB_PASSWORD=.*/OPSFLOW_BACKEND_DB_PASSWORD=$(openssl rand -hex 32)/" .env
  pw=$(sudo grep '^OPSFLOW_BACKEND_DB_PASSWORD=' .env | cut -d= -f2-)
  printf "ALTER ROLE opsflow_backend PASSWORD '%s';\n" "$pw" \
    | sudo docker compose exec -T postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1
  unset pw
  sudo docker compose up -d backend
  ```

- **성공 시:** `ALTER ROLE`이 나오고, 설정 화면을 새로 고치면 열립니다.
- **실패 시 확인:** `ALTER ROLE`이 나오지 않음: DB에는 옛 비밀번호가 남아 있습니다. `.env.bak-<시각>`을 `.env`로 되돌리고 마지막 줄을 다시 실행합니다.

### GitHub 변경 반영

머지한 변경은 모두 같은 방법으로 VM에 반영합니다. 일부만 바뀌었어도 아래 블록을 그대로 실행해도 됩니다.

- **화면:** VM 셸, 필요하면 n8n.
- **할 일:**
  1. 머지된 PR과 그 Phase 가이드 단계를 열어 DB 마이그레이션, `.env` 값, n8n 노드 변경이 있는지 봅니다.
  2. 아래 블록을 붙여 넣습니다.
  3. 마이그레이션이나 `.env` 값이 있으면 가이드대로 합니다.
  4. n8n 노드가 바뀌었으면 가이드대로 고치고 **Publish**합니다.
  5. 브라우저를 Ctrl+Shift+R로 새로고침합니다.
- **붙여 넣을 내용:**

  ```bash
  cd <OPS_DIR>
  git -C ~/opsflow-repo pull --ff-only
  ts=$(date +%Y%m%d-%H%M)
  sudo cp -p frontend/templates/frontend.conf.template frontend/templates/frontend.conf.template.bak-$ts
  sudo cp ~/opsflow-repo/deploy/nginx/templates/frontend.conf.template frontend/templates/
  sudo cp ~/opsflow-repo/web/intake/index.html frontend/html/index.html
  sudo cp -r ~/opsflow-repo/web/intake/assets/. frontend/html/assets/
  sudo cp -r ~/opsflow-repo/web/admin/. frontend/admin/
  sudo cp -r ~/opsflow-repo/web/login/. frontend/login/
  sudo cp -r ~/opsflow-repo/web/help/. frontend/html/help/
  sudo cp ~/opsflow-repo/docs/user-manual.md frontend/html/help/user-manual.md
  sudo cp ~/opsflow-repo/docs/operations-runbook.md frontend/html/help/admin-manual.md
  sudo rm -rf backend && sudo cp -r ~/opsflow-repo/services/backend backend && sudo rm -rf backend/node_modules backend/test
  sudo docker compose up -d --build backend
  sudo docker compose up -d --no-deps --force-recreate frontend
  sleep 5; sudo docker compose ps
  curl -s -o /dev/null -w 'me without sign-in %{http_code}\n' "http://$(sudo grep -oP '^OPSFLOW_WEB_BIND=\K.*' .env || echo 127.0.0.1):8080/api/backend/v1/me"
  unset ts
  ```

- **성공 시:** 컨테이너가 모두 `Up`이고 마지막 줄이 `me without sign-in 401`입니다. `backend`는 몇 초 뒤 `healthy`가 됩니다.
- **실패 시 확인:**
  - `frontend`가 계속 재시작: `sudo docker compose logs --tail 20 frontend`를 봅니다. 읽지 못하는 템플릿 줄이 있으면 PR에서 `compose.override.yaml`도 바뀐 것이니 `sudo cp ~/opsflow-repo/deploy/compose/compose.override.yaml compose.override.yaml`로 복사하고 `sudo docker compose up -d`를 실행합니다. 급하면 `frontend.conf.template.bak-<시각>`을 되돌립니다.
  - `backend`가 `unhealthy`: `sudo docker compose logs --tail 30 backend`를 봅니다.
  - 가이드가 예전 내용: 블록에서 `docs` 복사 두 줄이 빠졌습니다.

### 구성 참고

#### 워크플로(n8n)

n8n 워크플로 8개를 모두 Publish해 둡니다.

| 워크플로 | 하는 일 | 언제 돎 |
| --- | --- | --- |
| `opsflow-intake-draft-api` | AI 초안과 담당자 목록 | 접수 웹의 **초안 만들기** |
| `opsflow-intake-submit-api` | Jira 이슈 생성, 중복 등록 막기 | 접수 웹의 **Jira에 등록** |
| `opsflow-intake-attach-api` | 만든 이슈에 파일 첨부 | 등록 뒤 첨부가 있을 때 |
| `opsflow-intake-mail-check-api` | 이미 등록된 메일인지 확인 | 메일 파일을 올릴 때 |
| `opsflow-followup-alert` | 아침 브리핑 | 영업일 09:00 |
| `opsflow-followup-checkpoint` | 업무 중 확인(정·부 담당 멘션) | 영업일 14:00 |
| `opsflow-similar-card` | 유사 이슈를 찾기 위한 AI 카드. 신규 이슈의 임시 카드를 정식 카드로 바꿈. Jira에는 쓰지 않음 | 30분마다 |
| `opsflow-similar-suggest` | 신규 이슈의 유사 이슈와 지난 조치를 찾아 `opsflow-bot` 댓글 하나(2026-12-24부터 켜짐. 2026-12-25부터 작업 목적·진행 흐름을 담은 카드로 다시 만드는 동안 끔, 미리보기 확인 뒤 다시 켬), 댓글에 나온 진행 중 이슈가 해결되면 후속 댓글 하나 | 5분마다 |

- **멈췄을 때:** `intake` 4개가 멈추면 접수 웹에 오류가 보입니다. `followup` 2개는 「아침 브리핑이 오지 않음」을 봅니다.
- **Publish 버전 이름:** `vX.Y.Z - 변경 요약`. 기능 추가는 Y, 수정은 Z를 올립니다.
- **아카이브된 워크플로:** 돌지 않습니다. **Overview**의 **필터 → Show archived workflows**에서 찾아 **Unarchive**합니다.

#### 컨테이너

VM의 `<OPS_DIR>`에서 컨테이너 네 개가 돕니다.

| 컨테이너 | 맡는 일 | DB 계정 |
| --- | --- | --- |
| `frontend` | 로그인, 접수 화면, 설정 화면, 가이드. API 요청 전달 | 없음 |
| `backend` | 회원 권한, 설정 저장, Slack 이름, JSM 요청 목록과 첨부 | `opsflow_backend` |
| `n8n` | AI 초안, Jira 등록, 메일 확인, 브리핑과 후속 알림 | `opsflow_n8n`(마이그레이션도 이 계정) |
| `postgres` | `opsflow` DB와 n8n 자체 DB(`n8n_app`) | |

#### Jira 스페이스

OpsFlow가 이슈(유형 `작업`)를 만들 때 채우는 필드입니다. 모두 그 유형의 생성 화면에 있어야 합니다.

| 필드 | OpsFlow가 넣는 값 |
| --- | --- |
| 요약 | `[<고객사>] <검토한 제목>` |
| 설명 | 검토한 요약 항목, 구분선 아래 원문. JSM 요청이면 맨 위에 요청 링크 |
| 고객사, 발생 경로 | 고른 선택지 |
| 소통 채널 | 메일, OCI-HelpCenter(JSM), 메신저, 유선 중 하나 |
| 고객 담당자, 시작일 | 검토한 값 |
| 담당자 | 담당자 (정). 미배정이면 비움 |
| 참여자 | 참여자 (부), 선택 |
| 첨부 | 메일에 든 파일, JSM 요청 첨부, 직접 올린 파일. 이전 메일에만 있는 사진은 엔지니어가 이전 메일 인용을 넣을 때만 올림 |

- **설명의 원문:** 일반 본문이라 Jira에서 표와 사진을 넣을 수 있습니다. 엑셀에서 복사한 표는 표로 들어갑니다. 아주 긴 원문이나 큰 표는 Jira 글자 수 한도 때문에 코드 블록으로 들어가며, 오류가 아닙니다. 2026-12-24 전에 등록한 이슈는 코드 블록 그대로입니다.
- **메일 제목 필드:** 2026-12-24부터 값을 넣지 않습니다. 제목은 원문 첫 줄에 있습니다. Jira에서 필드를 지우기 전에 메일 1건이 정상 등록되는지 봅니다. 그 전의 n8n 버전으로 되돌리면 메일 등록에 이 필드가 다시 필요할 수 있습니다.
- **바꿔도 되는 것:** 필드 이름.
- **바꾸면 안 되는 것:** 선택지 이름은 접수 화면과 같아야 합니다. 필드를 새로 만들어 ID가 바뀌면 n8n `opsflow-intake-submit-api`의 `Code - Jira 등록 데이터 구성` 맨 위 `FIELD`에 있는 ID도 고치고 **Publish**해야 합니다.

<details>
<summary>선택: Jira 자동화 두 가지</summary>

Jira에서 따로 설정하는 규칙입니다. 켜져 있는지는 여기 기록하지 않습니다.

- **참여자도 알림 받기:** Jira는 담당자, 보고자, 관찰자에게만 알립니다. 트리거 *필드 값 변경됨* `참여자` → *관찰자 관리*에서 `참여자`의 사용자를 추가합니다.
- **캘린더에 이슈 표시:** 캘린더는 *시작 날짜*와 *기한*만 씁니다. 트리거 *이슈 생성됨* → *시작 날짜*(또는 *기한*)를 `{{issue.created.convertToTimeZone("Asia/Seoul").jiraDate}}`로 편집합니다.

</details>

### 알려진 빈틈

2026-12-22 검토 기준입니다.

**운영할 때 조심할 것**

- **제안 실행이 5분보다 오래 걸리면 다음 실행과 겹칠 수 있고,** 그러면 같은 신규 이슈에 댓글이 두 번 달릴 수 있습니다. 보통은 몇 분 안에 끝납니다. `opsflow-similar-suggest`의 **Executions**에 4분이 넘는 실행이 보이면 겹침 방지를 요청합니다.
- **알림 실패를 자동으로 알려 주지 않습니다.** 「영업일마다 확인할 것」으로 직접 봅니다. 운영 채널 알림은 선택이고 꺼 둡니다.
- **예전에 등록한 JSM 요청은 흐리게 표시되지 않을 수 있습니다.** 등록 API가 JSM 기록을 남기기 전 요청이면 다시 등록하기 전에 Jira를 확인합니다.
- **로그인 비밀번호는 VM에서 손으로 관리합니다.** SSO는 아직 없습니다.

**승인이나 결정이 필요한 것**

- 실제 고객 데이터 승인(PR-04): 누가, 어느 고객사, 처리 리전, 보존, 열람 권한. 이 가이드는 그 승인이 아닙니다.
- VM 밖 암호화 백업.
- 메일 기록, AI 판단, 실행 기록의 보존·삭제 규칙.

**아직 확인하지 않은 것**

- 2026-12-22 규칙으로 도는 14:00 실행
- 정답을 아는 유사 이슈 사례 확인. 이슈 본문의 영어 고객사 이름은 AI에 보내기 전에 가리지 못함
- JSM 중복 거절과 첨부
- 참여자 필드
- 2026-12-24 접수 변경의 실제 사용 결과: 구분선 아래 원문, 이전 메일의 사진 빼기, 메일 제목 필드 없이 메일 등록
- 이전 GenAI 키 비활성화
- 두 번째 엔지니어의 접근

---

- [Jira Cloud: edit a custom field's options](https://support.atlassian.com/jira-cloud-administration/docs/edit-a-custom-fields-options/)
- [Slack: find a member ID](https://slack.com/help/articles/360003827751-Create-a-link-to-a-members-profile), [find a channel ID](https://slack.com/help/articles/221769328-Locate-your-Slack-URL-or-ID)
- [Slack API: auth.revoke](https://api.slack.com/methods/auth.revoke), [token types](https://api.slack.com/authentication/token-types), [token rotation](https://api.slack.com/authentication/rotation)
- [Atlassian: manage service account API tokens](https://support.atlassian.com/user-management/docs/manage-api-tokens-for-service-accounts/)
- [Docker Compose: `up` recreates containers when the environment changes](https://docs.docker.com/reference/cli/docker/compose/up/)
- [nginx: ngx_http_auth_basic_module](https://nginx.org/en/docs/http/ngx_http_auth_basic_module.html)
- [PostgreSQL: pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html)
