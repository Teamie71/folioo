## Environment Management

This project manages runtime env values with GCP Secret Manager.

> 환경변수 키 목록과 JSON 예시는 [folioo-server `infra/docs/env-contract.md`](https://github.com/Teamie71/folioo-server/blob/dev/infra/docs/env-contract.md)를 참고하세요.

### Source of Truth

- `folioo-dev-config`
- `folioo-prod-config`

### GitHub Secrets (current set)

| Secret                 | Purpose                                                                       |
| ---------------------- | ----------------------------------------------------------------------------- |
| `GCP_PROJECT_ID`       | GCP 프로젝트 ID (`project-70c92536-0c79-44bb-ba0`)                            |
| `WIF_PROVIDER`         | Workload Identity Federation provider 리소스명                                |
| `WIF_SERVICE_ACCOUNT`  | GitHub Actions 서비스 계정 이메일                                             |
| `TF_STATE_BUCKET`      | Terraform state / deploy-config GCS 버킷명                                    |
| `SUPABASE_DEV_DB_URL`  | 마이그레이션 전용 dev DB URL (`supabase db push` 실행 시 사용, `:6543` 금지)  |
| `SUPABASE_PROD_DB_URL` | 마이그레이션 전용 prod DB URL (`supabase db push` 실행 시 사용, `:6543` 금지) |

> `SUPABASE_*_DB_URL` GitHub Secrets는 CI/CD에서 `supabase db push` 마이그레이션 전용입니다.
> 앱 런타임에서 사용하는 DB 연결 정보는 Secret Manager의 `folioo-dev-config` / `folioo-prod-config`에 있습니다.
> `SUPABASE_*_DB_URL`에는 transaction pooler 포트(`:6543`)를 사용하지 않습니다. migration은 direct/session `:5432` 경로를 사용하세요.

Removed legacy secrets: `ENV_DEV`, `ENV_PROD`, `LIGHTSAIL_*`, `DOCKERHUB_*`, `DOCKER_IMAGE`

### How CI/CD loads env

- `deploy-dev.yml`: reads `folioo-dev-config` and writes `/home/folioo/.env.dev` on dev GCE
- `deploy.yml`: reads `folioo-prod-config` and writes `/home/folioo/.env.prod` on prod GCE

### Local sync (safe from commit)

```bash
gcloud secrets versions access latest --project="${GCP_PROJECT_ID}" --secret="folioo-dev-config" \
  | jq -r 'to_entries[] | "\(.key | ascii_upcase)=\(.value)"' > .env.dev

gcloud secrets versions access latest --project="${GCP_PROJECT_ID}" --secret="folioo-prod-config" \
  | jq -r 'to_entries[] | "\(.key | ascii_upcase)=\(.value)"' > .env.prod
```

Output files are ignored by `.gitignore`.

### Backend handoff checklist (OAuth env changes)

When backend adds/changes OAuth values (Kakao/Google/Naver), update both Secret Manager payloads first:

- `folioo-dev-config`
- `folioo-prod-config`

Required OAuth keys:

- `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET`, `KAKAO_CALLBACK_URL`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`
- `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `NAVER_CALLBACK_URL`
- `CLIENT_REDIRECT_URI`
- `OAUTH_REFRESH_TOKEN_ENCRYPTION_KEY` (dev/prod 필수)

After changing secrets, trigger deployment so each server rewrites `/home/folioo/.env.dev` or `/home/folioo/.env.prod` from Secret Manager latest.

### Profile policy

- `local`: Docker Postgres
- `dev`: `SUPABASE_DB_URL` (required)
- `prod`: `SUPABASE_DB_URL` (required)

### Internal API keys (AI integration)

- `AI_BASE_URL`: main backend -> AI server base URL
- `AI_SERVICE_API_KEY`: main backend -> AI server `X-API-Key`
- `MAIN_BACKEND_API_KEY`: AI server -> main backend internal API `X-API-Key` (main backend validates)

### Attachment (GCS)

- `ATTACHMENT_UPLOAD_ENABLED`: 첨부 업로드 URL 발급 여부. `true`일 때만 켜지며 기본값은 꺼짐입니다. prod는 개인정보 검토가 끝날 때까지 켜지 않습니다(정리 작업 FO-190은 반영됨). 꺼져 있어도 이미 발급한 업로드의 complete와 AI의 첨부 읽기(resolve)는 동작합니다(`ATTACHMENT_BUCKET`과 권한은 유지).
- `ATTACHMENT_BUCKET`: 첨부 원본 버킷 이름(dev/prod 분리). 업로드를 켤 때 필수입니다. complete와 AI의 첨부 읽기(resolve)가 이 버킷을 쓰므로 저장된 첨부를 읽어야 하는 동안은 발급을 꺼도 유지해야 합니다. 새 업로드만 막으려면 `ATTACHMENT_UPLOAD_ENABLED`만 끕니다. 정리 작업의 GCS 원본 삭제도 이 버킷을 쓰며, 비워 두면 GCS 삭제를 건너뛰어 삭제한 파일의 원본이 남습니다. DB에는 버킷 이름을 저장하지 않습니다.
- `ATTACHMENT_TICKET_ENABLED`: 경험정리 AI 티켓에 첨부를 담을지 여부(FO-188). `true`일 때만 켜지며 기본값은 꺼짐입니다. AI 서버가 티켓의 `aids`와 resolve를 지원한 뒤(FO-189) 켭니다. 꺼져 있어도 첨부 없는 티켓과 이미 발급한 티켓의 resolve는 동작합니다.
- `ATTACHMENT_CONSISTENCY_CHECK_ENABLED`: 첨부 GCS·DB 불일치 점검(FO-192)을 켤지 여부. `true`일 때만 켜지며 기본값은 꺼짐입니다. `ATTACHMENT_BUCKET`도 있어야 돕니다. 하루 한 번 비교해 알리기만 하고 파일을 지우지 않습니다. DB를 백업에서 복구하는 동안에는 끕니다. 로컬 DB로 dev 버킷을 쓰는 로컬 서버에서는 켜지 않습니다. 대응 절차는 `docs/development/ATTACHMENT_CONSISTENCY_RUNBOOK.md`.
- 인증은 ADC를 사용하며 JSON 키 파일을 쓰지 않습니다. VM 서비스 계정에 버킷의 `roles/storage.objectUser`와 서명용 `roles/iam.serviceAccountTokenCreator`가 필요합니다(FO-186).
- 로컬에서 실제 버킷을 쓸 때: `gcloud auth application-default login --impersonate-service-account=<dev 서비스 계정>`
