# Folioo Infrastructure (Terraform)

This directory is the Terraform skeleton for Folioo's GCP migration.

## Scope

- Implemented: WIF, Artifact Registry, CI identity, GCE compute (dev/prod), networking (Cloud NAT), Cloudflare tunnel, dev/prod attachment buckets, per-environment VM service accounts.
- Excluded:
  - Cloud SQL: Folioo uses Supabase as fixed external DB.

## Layout

```
infra/
  versions.tf
  providers.tf
  backend.tf
  variables.tf
  main.tf
  outputs.tf
  wif.tf              # WIF pool/provider + GitHub Actions SA + IAM bindings
  artifact-registry.tf # Docker image repository
  attachment-storage.tf # Attachment buckets (dev/prod) + VM SA bucket/sign IAM
  environments/
    dev.tfvars.example
    prod.tfvars.example
  modules/
    networking/
    compute/
    cloudflare/
  docs/
    backend-bootstrap.md      # One-time bootstrap procedure
    env-contract.md           # Environment/secret contract
    TERRAFORM_HANDOVER.md     # Terraform handover guide
    GCP_MIGRATION_GUIDE.md    # GCP project migration runbook
```

## Required Inputs

- GCP: `project_id`, `region`, `zone`
- GitHub OIDC/WIF: `github_repository` (e.g., `Teamie71/folioo`)
- Cloudflare (when enabled): `cloudflare_api_token`, `cloudflare_account_id`, `cloudflare_zone_id`

## Security Rules

- **No static SA keys**: All CI auth uses WIF (OIDC token exchange).
- **tfvars in GCS, not git**: Real variable values live in a GCS bucket.
- Do not commit real `*.tfvars` files.
- Do not commit API tokens or credentials.
- Keep real values in GitHub Secrets and GCP Secret Manager.

## Validation Commands

```bash
terraform -chdir=infra init -backend=false
terraform -chdir=infra fmt -check
terraform -chdir=infra validate
```

## Bootstrap

First-time setup requires a manual bootstrap sequence.
See [docs/backend-bootstrap.md](docs/backend-bootstrap.md) for the full procedure.

## Handover & Migration

- [docs/TERRAFORM_HANDOVER.md](docs/TERRAFORM_HANDOVER.md) — Terraform 인수인계 가이드 (운영 시나리오, 트러블슈팅 포함)
- [docs/GCP_MIGRATION_GUIDE.md](docs/GCP_MIGRATION_GUIDE.md) — GCP 프로젝트 마이그레이션 런북

## CI Workflow

`.github/workflows/terraform.yml` runs on `infra/**` changes:

- **PR**: `terraform plan` with PR comment
- **Push to dev**: `terraform apply` (auto-approve)

Required GitHub Secrets: `GCP_PROJECT_ID`, `WIF_PROVIDER`, `WIF_SERVICE_ACCOUNT`, `TF_STATE_BUCKET`.

## Key Outputs

| Output                    | Purpose                                                      |
| ------------------------- | ------------------------------------------------------------ |
| `wif_provider`            | WIF provider resource name (GitHub secret)                   |
| `github_actions_sa_email` | SA email for CI (GitHub secret)                              |
| `artifact_registry_url`   | Docker image URL prefix                                      |
| `deploy_config`           | JSON with GCE names/zones — exported to GCS for CD workflows |
| `dev_attachment_bucket`   | Dev attachment bucket (`ATTACHMENT_BUCKET`)                  |
| `prod_attachment_bucket`  | Prod attachment bucket (`ATTACHMENT_BUCKET`)                 |
| `nat_static_egress_ip`    | Static egress IP for Cloud NAT                               |
| `dev_tunnel_token`        | Cloudflare tunnel token for dev cloudflared                  |
| `prod_tunnel_token`       | Cloudflare tunnel token for prod cloudflared                 |
