# Release Harness

A model-agnostic engineering release harness that handles the post-PR lifecycle: test, review, deploy, monitor, and rollback safely.

## What It Does

Once a PR is merged, Release Harness takes over:

1. **Diff Analysis** — Parses the merge diff, classifies what changed (backend, frontend, infra, billing, auth, etc.)
2. **Safety Gates** — Opinionated, configurable rules per change category. Some changes auto-pass; others require human sign-off.
3. **Test Generation** — Generates targeted regression tests against the actual diff, not the whole codebase.
4. **Staged Deployment** — Promotes through environments (staging → prod) with automated smoke tests between stages.
5. **Post-Deploy Monitoring** — Watches error rates, latency, and user-facing anomalies. Auto-rollback if thresholds breached.
6. **Incident Response** — When things go wrong, provides a structured rollback + postmortem flow.

## Why It's Different

- **Model-agnostic** — Bring your own LLM for diff analysis (OpenAI, Anthropic, local models, whatever). The harness doesn't care.
- **Opinionated about safety** — Strong defaults about what's dangerous. Billing changes need approval. Auth changes need review. No exceptions.
- **Pluggable everything** — Monitoring (Axiom, Datadog, CloudWatch), deployment (AWS, Vercel, fly.io), notifications (Slack, Telegram, Discord).
- **Configurable per repo** — One YAML file defines the safety profile for a project. Skriber's config looks different from a side project's config.

## Quick Start

```bash
# Install
npm install -g @coalfocks/release-harness

# Initialize a project
release-harness init

# Run the harness on a merged PR
release-harness run --pr 123 --repo owner/repo
```

## GitHub Actions Integration

```yaml
# .github/workflows/release-harness.yml
name: Release Harness
on:
  pull_request:
    types: [closed]

jobs:
  release:
    if: github.event.pull_request.merged == true
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: coalfocks/release-harness@main
        with:
          config: .release-harness.yml
          github-token: ${{ secrets.GITHUB_TOKEN }}
```

## Configuration

```yaml
# .release-harness.yml
project:
  name: my-app
  language: typescript

# Define what types of changes exist and what gates they trigger
change_types:
  frontend:
    paths: ["src/**", "app/**"]
    gates: [lint, test, snapshot]
  backend:
    paths: ["api/**", "services/**"]
    gates: [lint, test, integration, smoke]
  billing:
    paths: ["billing/**", "payments/**"]
    gates: [lint, test, integration, smoke, manual-approval]
    approvers: ["@coal"]
  auth:
    paths: ["auth/**", "middleware/auth*"]
    gates: [lint, test, integration, security-scan, manual-approval]
    approvers: ["@coal"]
  infra:
    paths: ["terraform/**", "infra/**", ".github/workflows/**"]
    gates: [dry-run, plan-review, manual-approval]

# Monitoring providers (pluggable)
monitoring:
  provider: axiom  # or datadog, cloudwatch, prometheus
  config:
    api_key: ${AXIOM_API_KEY}
    org_id: ${AXIOM_ORG_ID}
    error_threshold: 0.05  # 5% error rate triggers rollback
    latency_threshold_ms: 2000

# Deployment targets
deployment:
  strategy: staged
  environments:
    - name: staging
      auto_promote: true
      smoke_tests: true
    - name: production
      auto_promote: false  # requires harness approval or manual trigger
      smoke_tests: true
      rollback_on_failure: true

# LLM provider for diff analysis (model-agnostic)
analysis:
  provider: openai  # or anthropic, local, none
  model: gpt-4o
  api_key: ${OPENAI_API_KEY}
  # Or don't use an LLM at all — rule-based analysis only
  # provider: none

# Notifications
notifications:
  provider: slack  # or telegram, discord, webhook
  config:
    webhook_url: ${SLACK_WEBHOOK_URL}
    channel: "#releases"
```

## Architecture

```
PR Merged
   │
   ▼
┌─────────────┐
│  Diff Parser │ ──→ Classifies changed paths
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ Gate Engine  │ ──→ Runs applicable safety gates
└──────┬──────┘     (test, lint, scan, approval, etc.)
       │
       ▼
┌─────────────┐
│ Test Generator│ ──→ Creates targeted regression tests
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ Deploy Manager│ ──→ Staged promotion (staging → prod)
└──────┬──────┘
       │
       ▼
┌─────────────┐
│ Monitor      │ ──→ Watches error rates, latency, sessions
└──────┬──────┘
       │
    ┌──┴──┐
    │     │
   OK    FAIL
    │     │
    ▼     ▼
 Done  Rollback → Alert → Postmortem
```

## License

MIT
