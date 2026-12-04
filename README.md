# OpsFlow

A self-hosted workflow automation project for managed service provider (MSP) engineers. OpsFlow captures support requests that arrive outside a service desk, prepares Jira Cloud issues, and surfaces follow-up work in a separate internal Jira space. It can coexist with Jira Service Management (JSM) but does not write to JSM, replace the customer portal, or inspect customer cloud resources.

**Status: Phase 0.** This repository contains design, a preflight checklist and synthetic fixtures only. No deployment, runnable workflow, integration or AI provider is implemented yet.

## MVP

1. Read a dedicated test Gmail inbox without modifying messages. Turn the first eligible inbound request in a thread into an issue candidate. Do not append replies automatically.
2. Let engineers capture calls and other requests through a simple internal form. Use the same validation and Jira draft path for both sources.
3. Start with one test customer mapping and an internal Jira sandbox. Dry run is the default and never writes to Jira. A separate enablement step controls sandbox writes.
4. Read Jira to flag unassigned and stale cases. Digest alerts go only to an approved internal destination. AI can draft text and suggest actions, not apply transitions, close issues, or contact customers.

## Architecture

```text
Test Gmail / Internal form
            |
            v
n8n on one OCI Compute VM (Docker Compose)
    |-- PostgreSQL (separate databases and roles)
    |-- Internal Jira Cloud test space
    |-- Internal digest destination
    +-- AI inference sub-workflow -> OCI Generative AI (planned first)
```

Use one VM and one PostgreSQL instance for the pilot. Keep the n8n application database and the OpsFlow business database separate, with distinct connection roles. AI calls will use a shared n8n sub-workflow with a small, versioned input/output contract; providers have no Jira credentials or write tools. OCI Generative AI is the first planned provider. OpenAI, Bedrock, Azure OpenAI, Vertex AI and local models are future considerations, not supported integrations.

## Roadmap

| Phase | Scope |
| --- | --- |
| 0 | Initialize repository and check prerequisites |
| 1 | Set up an approved OCI VM and private network access |
| 2 | Deploy n8n and PostgreSQL; test backup and restore |
| 3 | Validate sandbox integrations with synthetic input |
| 4 | Gmail intake and Jira dry run, then gated sandbox writes |
| 5 | Internal manual capture |
| 6 | Read-only monitoring, draft assistance and internal briefs |
| 7 | Company mail, optional inbound Chat, source-only JSM intake and additional mappings |
| 8 | Explore Oracle Support Request integration |

Kubernetes, Redis, GPUs, RAG, multi-node workers and a custom UI are out of scope for the MVP.

## Repository guide

- [Phase 0 preflight](docs/phase-0-preflight.md)
- [Design decisions and MVP tests](docs/mvp-design.md)
- [Public repository security rules](SECURITY.md)
- `deploy/`, `db/`, `workflows/`: reserved for later phases
- `fixtures/`: synthetic examples only
- `.env.example`: safe placeholder settings, not a deployment contract

Never commit real mail, customer identifiers, private endpoints, credential material, workflow execution data or screenshots from an internal system.
