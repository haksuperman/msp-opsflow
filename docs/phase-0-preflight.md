# Phase 0 preflight

Phase 0 does not provision resources or connect a live integration. Record actual
values in an approved private work location, never in this repository.

| Check | Gate before the next phase |
| --- | --- |
| OCI regions and capacity | Authorized managing tenancy, confirmed Compute and inference region subscriptions, supported image/shape, quota and budget. Start evaluating 2 OCPUs and 16 GiB, not a committed allocation. |
| Connectivity | Reuse an approved private subnet and admin path. Allow only necessary outbound HTTPS and DNS through approved routing. Do not publish n8n or PostgreSQL ports. |
| Jira Cloud | Use an isolated internal Jira space for testing and a dedicated internal Jira space for live operations. Verify permissions and notifications before writes. JSM is not a write target. |
| Groupware POP3 | Approved dedicated test mailbox, authenticated and certificate-validated POP3/TLS access from the VM, stable UIDL, and verified retention without DELE. Do not use IMAP or connect the live mailbox during preflight. |
| OCI GenAI | Confirm an available on-demand model, endpoint, approved authentication and retention. Use synthetic input only until approved for real data. |
| Persistence | Separate database roles; agree backup location, retention, recovery ownership and restore test. |
| GitHub | Confirm owner/visibility and scan all tracked files. Check secret scanning and push protection. |

## Verification sequence

1. Console: tenancy region menu → Manage Regions. In the Compute region, use
   Governance & Administration → Limits, Quotas and Usage to look up shape limits.
   Shape visibility does not prove capacity at deployment.
2. Console: in the inference region, open Analytics & AI → AI Services →
   Generative AI. Confirm the selected model and API support. Do not enter real case text.
3. Identify Jira's sandbox write path and test notification destination. An internal
   manual form and outbound brief come before inbound Chat webhooks.
4. Review the staged Git diff. Do not paste console output, identifiers, screenshots,
   or credentials into a public issue or chat.

## Official references

- [OCI service limits](https://docs.oracle.com/en-us/iaas/Content/General/service-limits/view-tenancy.htm)
- [OCI GenAI model and endpoint regions](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm)
- [OCI GenAI data handling](https://docs.oracle.com/en-us/iaas/Content/generative-ai/data-handling.htm)
- [n8n Docker Compose installation](https://docs.n8n.io/deploy/host-n8n/install-options/install-using-docker-compose/)
- [POP3: RFC 1939](https://www.rfc-editor.org/rfc/rfc1939)
- [TLS for email access: RFC 8314](https://www.rfc-editor.org/rfc/rfc8314)
- [Jira Cloud issue APIs](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/)
- [GitHub push protection](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/prevent-future-leaks/enable-push-protection)
