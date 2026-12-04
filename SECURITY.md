# Public repository boundary

Publish only reusable source code, sanitized documentation and synthetic fixtures.
Do not publish actual organization or customer names, mailbox addresses, tenant or
resource IDs, addresses or internal domains, Jira projects or tickets, support requests,
secrets, webhook URLs, private screenshots, or customer data in any Git object. This
includes commit messages, n8n workflow exports, pinned data, test logs and pull requests.

- Keep credentials in n8n Credentials or an approved secret store. Preserve the
  n8n encryption key securely and independently of the public repository.
- Use explicit file staging and inspect the staged diff. Review workflow JSON for
  embedded URLs, identifiers, credential references and sample or pinned data.
- Run Gitleaks on the staged change and Git history. A clean scan is not a substitute
  for manual review of private identifiers and operational details.
- Check repository-level secret scanning and push protection after creation. Never
  bypass a real alert; revoke exposed credentials and follow incident procedures.
- Use synthetic inputs until data owner approval covers model/provider, processing
  region, data minimization, retention, access, and logging.
- Never file public issues with production traces or credentials.
