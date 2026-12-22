# Folioo GCP 프로젝트 이관 가이드

> Folioo 서버 인프라를 새 GCP 계정·프로젝트로 옮기는 절차입니다.
> 2026-12-22에 모노레포 배포 구조(`deploy-server.yml`) 기준으로 다시 썼습니다. 2026-12-23에 이 절차로 dev·prod 전환까지 마쳤습니다(FO-257). API가 끊긴 시간은 dev 약 3.4초, prod 약 1.8초였습니다.
>
> **작업 티켓**: FO-257

## 한눈에 보기

| Phase | 할 일                             | 담당   | 서비스 영향                      |
| ----- | --------------------------------- | ------ | -------------------------------- |
| 0     | 새 계정·프로젝트 준비, 백업 확인  | 사람   | 없음                             |
| 1     | 변수 설정, API 활성화             | 작업자 | 없음                             |
| 2     | state 버킷, tfvars                | 작업자 | 없음                             |
| 3     | Terraform apply, test VM 생성     | 작업자 | 없음                             |
| 4     | 시크릿 등록 (**터널 토큰 제외**)  | 작업자 | 없음                             |
| 5     | GitHub Secrets 교체               | 작업자 | 이때부터 배포가 새 프로젝트로 감 |
| 6     | 새 VM에 배포, 내부 확인           | 작업자 | 없음                             |
| 7     | 트래픽 전환 (dev → prod)          | 작업자 | **전환 중 잠깐 끊김**            |
| 8     | 검증, 문서 갱신, 이관 브랜치 머지 | 작업자 | 없음                             |
| 9     | 구 프로젝트 정리                  | 사람   | 없음                             |

**Phase 5부터 7이 끝날 때까지 `dev`, `main` 머지를 멈춥니다.**

### FO-257 이관에서 바꾼 구조 (FO-200 일부)

| VM   | 서비스 계정                 | 접근 가능한 첨부 버킷 |
| ---- | --------------------------- | --------------------- |
| dev  | `folioo-dev-vm-runtime-sa`  | dev만                 |
| prod | `folioo-prod-vm-runtime-sa` | prod만 (버킷 신규)    |
| test | `folioo-vm-runtime-sa`      | 없음                  |

VM 계정의 Secret Manager 권한도 없앴습니다. 나머지는 기존 구조와 같습니다.

### 이관 대상

| 항목                                                     | 이관 방법                                                                        |
| -------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 네트워크, dev·prod VM, Artifact Registry, WIF, 첨부 버킷 | Terraform이 새로 만듦                                                            |
| test VM (`folioo-test-server`)                           | Terraform 밖이라 직접 생성 (3-3)                                                 |
| 시크릿 `folioo-{dev,prod,test}-config`                   | 값 복사 (Phase 4)                                                                |
| Docker 이미지                                            | 옮기지 않음. 배포 워크플로가 다시 빌드                                           |
| `folioo-server-temp-*` 시크릿 14개                       | 임시 Cloud Run 서버용. 2026-12-22 기준 Cloud Run 서비스가 없어 옮기지 않음       |
| Supabase, Upstash, AI 서버(Render)                       | GCP 밖이라 대상 아님                                                             |
| Cloudflare 터널·DNS                                      | Terraform으로 관리하지 않음 (`enable_cloudflare = false`). 기존 터널을 그대로 씀 |

### 꼭 지킬 것

0. **이관 브랜치를 Phase 7이 끝나기 전에 머지하지 않습니다.** `infra/` 변경은 `dev`에 머지하면 자동 apply됩니다. GitHub Secrets 교체 전이면 운영 중인 구 프로젝트에 적용됩니다. 전환이 끝나면 다른 `infra/` 변경보다 **먼저** 머지합니다. 늦어지면 `dev`의 옛 코드가 새 프로젝트를 되돌리려 할 수 있습니다.
1. **`TUNNEL_TOKEN`을 Phase 7 전에 새 프로젝트에 넣지 않습니다.** 배포 스크립트는 토큰이 있으면 터널을 바로 켭니다. 구 VM과 같은 토큰으로 동시에 연결되면 트래픽이 나뉩니다 (2026-12-02에 실제로 발생, FO-243).
2. **구 계정에서 `gcloud auth revoke`를 하지 않습니다.** 콘솔 접속이 막힌 계정이면 다시 로그인하지 못할 수 있습니다.
3. **`enable_cloudflare`를 `true`로 바꾸지 않습니다.** 기존 터널·DNS가 state에 없어 생성이 충돌합니다.
4. **`.terraform.lock.hcl`을 지우지 않습니다.** provider 버전이 달라질 수 있습니다.
5. **시크릿 값을 터미널 출력이나 대화에 남기지 않습니다.**

---

## Phase 0: 준비 [사람]

1. 새 Google 계정을 만들고 2단계 인증 **백업 코드를 따로 보관**합니다.
2. 새 프로젝트를 만들고 결제 계정을 연결합니다. 체험 크레딧을 쓴다면 만료일을 기록합니다.
3. IAM에서 다른 팀원을 **Owner로 한 명 더** 초대하고, 콘솔에 실제로 들어가지는지 확인합니다.
4. 백업이 있는지 확인합니다. 구 계정에 접근하지 못해도 이 백업으로 진행할 수 있습니다.

```
~/folioo-gcp-backup/
  secrets/      Secret Manager 값
  tfstate/      terraform.tfvars, state, deploy-config.json
  attachments/  첨부 버킷 파일
  vm/           VM별 /home/folioo 설정
  meta/         IAM, VM, 방화벽 설정
```

백업 뒤에 구 프로젝트의 시크릿이 바뀌었다면 다시 받습니다.

---

## Phase 1: 변수와 API

모든 명령은 **이관 브랜치의 레포 루트, 같은 터미널**에서 실행합니다.

```bash
# ── 직접 입력 ──
export NEW_PROJECT="<새 프로젝트 ID>"
export NEW_ACCOUNT="<새 계정 이메일>"
export OLD_PROJECT="folioo-518503"   # 현재 운영 중인 프로젝트
export OLD_ACCOUNT="<구 계정 이메일>"

# ── 그대로 사용 ──
export REGION="asia-northeast3" ZONE="asia-northeast3-a"
export STATE_BUCKET="${NEW_PROJECT}-tfstate"
export DEV_BUCKET="${NEW_PROJECT}-dev-attachments"
export PROD_BUCKET="${NEW_PROJECT}-prod-attachments"
export BACKUP="$HOME/folioo-gcp-backup"
umask 077
```

구 계정 설정을 건드리지 않도록 gcloud 설정을 따로 만듭니다. 명령마다 `--account`와 `--project`를 붙여 대상을 분명히 합니다.

```bash
gcloud config configurations create folioo-new
gcloud auth login "${NEW_ACCOUNT}"
gcloud config set project "${NEW_PROJECT}"
gcloud auth application-default login   # Terraform용. 새 계정을 선택

gcloud services enable \
  compute.googleapis.com iam.googleapis.com iamcredentials.googleapis.com \
  cloudresourcemanager.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com storage.googleapis.com \
  iap.googleapis.com oslogin.googleapis.com sts.googleapis.com \
  monitoring.googleapis.com logging.googleapis.com \
  --project="${NEW_PROJECT}"
```

**확인**: `gcloud config list`에 새 계정과 새 프로젝트가 나옵니다.

---

## Phase 2: state 버킷과 tfvars

```bash
gcloud storage buckets create "gs://${STATE_BUCKET}" \
  --project="${NEW_PROJECT}" --location="${REGION}" \
  --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets update "gs://${STATE_BUCKET}" --versioning

sed "s|${OLD_PROJECT}|${NEW_PROJECT}|g" "${BACKUP}/tfstate/terraform.tfvars" \
  | grep -vE '^attachment_(dev|prod)_bucket_name' > infra/terraform.tfvars
printf '\nattachment_dev_bucket_name  = "%s"\nattachment_prod_bucket_name = "%s"\n' \
  "${DEV_BUCKET}" "${PROD_BUCKET}" >> infra/terraform.tfvars
gcloud storage cp infra/terraform.tfvars "gs://${STATE_BUCKET}/terraform.tfvars"
```

**확인**: `infra/terraform.tfvars`에서 `github_repository = "Teamie71/folioo"`, `enable_cloudflare = false`인지 봅니다.

> 버킷 이름은 GCP 전체에서 하나뿐이라 새 이름을 씁니다. 구 버킷을 먼저 지울 필요가 없고, 되돌리기도 쉽습니다.

---

## Phase 3: 인프라 생성

### 3-1. Terraform

```bash
terraform -chdir=infra init -reconfigure -backend-config="bucket=${STATE_BUCKET}"
terraform -chdir=infra state list      # 아무것도 나오지 않아야 함
terraform -chdir=infra plan -var-file=terraform.tfvars -out=migration.tfplan
```

plan이 **전부 생성(add)** 이고 변경·삭제가 0인지 확인한 뒤 적용합니다.

```bash
terraform -chdir=infra apply migration.tfplan
rm infra/migration.tfplan infra/terraform.tfvars
```

### 3-2. 배포 설정 업로드

```bash
terraform -chdir=infra output -raw deploy_config \
  | gcloud storage cp - "gs://${STATE_BUCKET}/deploy-config.json"
terraform -chdir=infra output -raw nat_static_egress_ip
```

나온 NAT IP를 맨 아래 이력 표에 적습니다.

> `apply`가 막 끝난 서비스 계정을 찾지 못해 실패하면(권한 전파 지연) 1~2분 뒤 plan부터 다시 실행합니다.

### 3-3. test VM

```bash
jq -r '.[] | select(.name=="folioo-test-server") | .metadata.items[]
  | select(.key=="startup-script") | .value' \
  "${BACKUP}/meta/instances.json" > /tmp/folioo-test-startup.sh

gcloud compute instances create folioo-test-server \
  --project="${NEW_PROJECT}" --zone="${ZONE}" --machine-type=e2-small \
  --image-family=ubuntu-2204-lts --image-project=ubuntu-os-cloud \
  --boot-disk-size=30GB --boot-disk-type=pd-balanced \
  --network=folioo-vpc --subnet=folioo-private-app-subnet \
  --private-network-ip=10.30.0.12 --no-address \
  --tags=api-server,folioo-test --labels=env=test,managed-by=manual \
  --service-account="folioo-vm-runtime-sa@${NEW_PROJECT}.iam.gserviceaccount.com" \
  --scopes=cloud-platform --deletion-protection \
  --metadata=enable-oslogin=TRUE \
  --metadata-from-file=startup-script=/tmp/folioo-test-startup.sh
```

**확인**: VM 3대에서 Docker 버전이 나옵니다.

```bash
for vm in dev prod test; do
  gcloud compute ssh "folioo-${vm}-server" --project="${NEW_PROJECT}" --zone="${ZONE}" \
    --tunnel-through-iap --command='docker --version'
done
```

---

## Phase 4: 시크릿 등록 (터널 토큰 제외)

```bash
for t in dev prod test; do
  gcloud secrets create "folioo-${t}-config" \
    --project="${NEW_PROJECT}" --replication-policy=automatic
done

jq --arg b "${DEV_BUCKET}" 'del(.TUNNEL_TOKEN) | .ATTACHMENT_BUCKET = $b' \
  "${BACKUP}/secrets/folioo-dev-config" \
  | gcloud secrets versions add folioo-dev-config --project="${NEW_PROJECT}" --data-file=-

jq --arg b "${PROD_BUCKET}" \
  'del(.TUNNEL_TOKEN, .ATTACHMENT_UPLOAD_ENABLED) | .ATTACHMENT_BUCKET = $b' \
  "${BACKUP}/secrets/folioo-prod-config" \
  | gcloud secrets versions add folioo-prod-config --project="${NEW_PROJECT}" --data-file=-

jq 'del(.TUNNEL_TOKEN)' "${BACKUP}/secrets/folioo-test-config" \
  | gcloud secrets versions add folioo-test-config --project="${NEW_PROJECT}" --data-file=-
```

> prod의 `ATTACHMENT_UPLOAD_ENABLED`는 구 값과 상관없이 지웁니다(기본 꺼짐). 켜기 전에 FO-183과 FO-200의 남은 항목을 끝냅니다.
>
> **지켜야 할 첨부 원본이 있는 환경은 `ATTACHMENT_BUCKET`도 넣지 않고** [첨부 원본 이관](#첨부-원본-이관) 순서를 따릅니다.

**확인**: 값은 출력하지 않고 프로필과 토큰 유무만 봅니다. 토큰은 모두 `false`여야 합니다.

```bash
for t in dev prod test; do
  gcloud secrets versions access latest --secret="folioo-${t}-config" --project="${NEW_PROJECT}" \
    | jq -c '{APP_PROFILE, ATTACHMENT_BUCKET, ATTACHMENT_UPLOAD_ENABLED, tunnel: has("TUNNEL_TOKEN"), keys: length}'
done
```

---

## Phase 5: GitHub Secrets 교체

**여기서 `dev`, `main` 머지를 멈춥니다.** 이후의 배포는 모두 새 프로젝트로 갑니다.

```bash
gh secret set GCP_PROJECT_ID      --repo Teamie71/folioo --body "${NEW_PROJECT}"
gh secret set TF_STATE_BUCKET     --repo Teamie71/folioo --body "${STATE_BUCKET}"
gh secret set WIF_PROVIDER        --repo Teamie71/folioo --body "$(terraform -chdir=infra output -raw wif_provider)"
gh secret set WIF_SERVICE_ACCOUNT --repo Teamie71/folioo --body "$(terraform -chdir=infra output -raw github_actions_sa_email)"
```

`SUPABASE_DB_URL`은 GitHub Environment(dev, prod)에 있고 바꾸지 않습니다.

> 되돌리려면 네 값을 구 프로젝트 값으로 다시 넣습니다. `WIF_PROVIDER`의 구 값은 `${BACKUP}/tfstate/terraform/state/default.tfstate`의 `outputs`에 있습니다.

---

## Phase 6: 배포와 내부 확인

test부터 하나씩 배포하고, 성공하면 다음으로 넘어갑니다.

```bash
gh workflow run deploy-server.yml --repo Teamie71/folioo --ref dev  -f target=test
gh workflow run deploy-server.yml --repo Teamie71/folioo --ref dev  -f target=dev
gh workflow run deploy-server.yml --repo Teamie71/folioo --ref main -f target=prod
gh run list --repo Teamie71/folioo --workflow=deploy-server.yml --limit 3
```

> dev와 prod 배포는 DB 마이그레이션도 실행합니다. 실행 전에 각 브랜치에 아직 적용되지 않은 마이그레이션이 있는지 확인합니다.
>
> 이때부터 전환이 끝날 때까지 신·구 서버의 예약 작업(첨부 정리, AI 취소 통지)이 같은 DB에서 함께 돕니다. **Phase 7까지 이어서 진행**합니다.
>
> 새 서버에 `ATTACHMENT_BUCKET`이 있으면 구 버킷에만 있는 파일도 삭제 대상으로 가져갑니다. 새 버킷에서 404가 나면 삭제 성공으로 기록하므로 구 버킷의 원본이 남습니다. 지켜야 할 첨부가 있으면 [첨부 원본 이관](#첨부-원본-이관)을 먼저 봅니다.

**확인**: Traefik을 거친 health가 200이고, `folioo-tunnel` 컨테이너가 **없어야** 합니다.

```bash
for t in dev prod; do
  gcloud compute ssh "folioo-${t}-server" --project="${NEW_PROJECT}" --zone="${ZONE}" \
    --tunnel-through-iap --command="
      sudo docker ps --format '{{.Names}} {{.Status}}'
      APP=\$(sudo docker ps --format '{{.Names}}' | grep -E '${t}-(blue|green)' | head -1)
      sudo docker exec \$APP curl -s -o /dev/null -w '%{http_code}\n' \
        -H 'Host: ${t}-api.folioo.ai.kr' http://folioo-traefik/health"
done
```

**버킷 격리 확인**: 각 VM의 계정으로 두 버킷을 조회합니다. dev VM은 `dev 200 / prod 403`, prod VM은 `dev 403 / prod 200`, test VM은 둘 다 403이어야 합니다.

```bash
for t in dev prod test; do
  echo "== ${t} VM"
  gcloud compute ssh "folioo-${t}-server" --project="${NEW_PROJECT}" --zone="${ZONE}" \
    --tunnel-through-iap --command="
      TOKEN=\$(curl -s -H 'Metadata-Flavor: Google' \
        http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token \
        | sed 's/.*\"access_token\":\"\([^\"]*\)\".*/\1/')
      for b in ${DEV_BUCKET} ${PROD_BUCKET}; do
        curl -s -o /dev/null -w \"\$b %{http_code}\n\" -H \"Authorization: Bearer \$TOKEN\" \
          https://storage.googleapis.com/storage/v1/b/\$b/o
      done"
done
```

---

## Phase 7: 트래픽 전환

외부 서비스에 IP 제한이 있으면 **전환 전에** 새 NAT IP를 추가합니다 (PayApp, Supabase, Upstash, OAuth 제공자, AI 서버).

`T=dev`로 7-1부터 7-4까지 마치고, 이상이 없으면 `T=prod`로 반복합니다.

### 7-1. 새 VM에 토큰 넣기

아직 터널은 켜지 않습니다. 끊기는 시간을 줄이도록 터널 이미지도 미리 받습니다.

```bash
T=dev
jq -r .TUNNEL_TOKEN "${BACKUP}/secrets/folioo-${T}-config" \
  | gcloud compute ssh "folioo-${T}-server" --project="${NEW_PROJECT}" --zone="${ZONE}" \
      --tunnel-through-iap --command="
        read -r TOKEN
        echo \"TUNNEL_TOKEN=\$TOKEN\" | sudo tee -a /home/folioo/.env.${T} >/dev/null
        cd /home/folioo && sudo docker compose --env-file .env.${T} \
          -f docker-compose.infra.yml -f docker-compose.${T}.yml pull -q cloudflared"
```

### 7-2. 구 터널 끄기 → 새 터널 켜기

두 명령을 바로 이어서 실행합니다. 첫 명령부터 외부 접속이 끊깁니다.

```bash
gcloud compute ssh "folioo-${T}-server" --account="${OLD_ACCOUNT}" \
  --project="${OLD_PROJECT}" --zone="${ZONE}" --tunnel-through-iap \
  --command='sudo docker stop folioo-tunnel'

gcloud compute ssh "folioo-${T}-server" --project="${NEW_PROJECT}" --zone="${ZONE}" \
  --tunnel-through-iap --command="
    cd /home/folioo && sudo docker compose --env-file .env.${T} \
      -f docker-compose.infra.yml -f docker-compose.${T}.yml up -d --no-deps cloudflared"
```

### 7-3. 확인

```bash
curl -s -o /dev/null -w '%{http_code}\n' "https://${T}-api.folioo.ai.kr/health"
```

200이 나오고, Cloudflare 대시보드에서 해당 터널의 커넥터가 **새 VM 하나뿐**인지 확인합니다.

**되돌리기**: 새 VM에서 `sudo docker stop folioo-tunnel`을 실행한 뒤, 구 VM에서 앱과 `folioo-tunnel`을 `sudo docker start`로 켭니다.

7-4 전이라면 이것으로 충분합니다. **7-4 이후라면** 새 프로젝트 시크릿에 토큰이 남아 있어 다음 배포 때 새 터널이 다시 켜지고 트래픽이 나뉩니다. 다음 배포 전에 토큰을 뺀 버전을 추가합니다.

```bash
gcloud secrets versions access latest --secret="folioo-${T}-config" --project="${NEW_PROJECT}" \
  | jq 'del(.TUNNEL_TOKEN)' \
  | gcloud secrets versions add "folioo-${T}-config" --project="${NEW_PROJECT}" --data-file=-
```

구 환경을 계속 쓸 거라면 GitHub Secrets 4개도 구 값으로 되돌립니다(Phase 5).

### 7-4. 시크릿에 토큰 반영

다음 배포가 `.env`를 시크릿 값으로 덮어쓰므로 **머지를 다시 열기 전에** 반영합니다.

```bash
gcloud secrets versions access latest --secret="folioo-${T}-config" --project="${NEW_PROJECT}" \
  | jq --slurpfile old "${BACKUP}/secrets/folioo-${T}-config" '.TUNNEL_TOKEN = $old[0].TUNNEL_TOKEN' \
  | gcloud secrets versions add "folioo-${T}-config" --project="${NEW_PROJECT}" --data-file=-
```

### 7-5. 구 앱 컨테이너 끄기

되돌릴 필요가 없다고 판단되면 구 서버의 예약 작업이 돌지 않게 앱을 끕니다.

```bash
gcloud compute ssh "folioo-${T}-server" --account="${OLD_ACCOUNT}" \
  --project="${OLD_PROJECT}" --zone="${ZONE}" --tunnel-through-iap \
  --command="sudo docker ps -q --filter name=folioo-${T}- | xargs -r sudo docker stop"
```

### 구 VM에 접속할 수 없다면

구 터널을 끌 수 없으므로 같은 토큰을 쓰지 않습니다. Cloudflare 대시보드에서 **새 터널**을 만들고, 새 VM을 새 토큰으로 연결한 뒤 `{dev,prod}-api.folioo.ai.kr`을 새 터널로 옮깁니다. 7-1과 7-4에서도 새 토큰을 씁니다. 구 VM은 옛 터널에 붙어 있어도 트래픽을 받지 않습니다.

---

## Phase 8: 검증과 마무리

- [ ] dev, prod `/health` 200
- [ ] dev에서 로그인, 첨부 업로드
- [ ] prod에서 로그인
- [ ] GitHub Secrets 4개가 새 프로젝트 값인지 다시 확인
- [ ] 이관 브랜치에서 아래 plan 결과 No changes
- [ ] 이관 브랜치를 `dev`에 머지하고 `terraform.yml` apply 결과가 변경 0건인지 확인
- [ ] `dev` 서버 배포 워크플로 통과, 배포 뒤에도 터널 유지
- [ ] 체험 크레딧 만료일을 팀에 공유
- [ ] 이 문서의 `OLD_PROJECT`와 이력 표, 다른 문서의 프로젝트 ID 갱신

Phase 3에서 로컬 tfvars를 지웠으므로 state 버킷에서 다시 받아 지정합니다. 없이 실행하면 변수 기본값으로 비교합니다.

```bash
gcloud storage cp "gs://${STATE_BUCKET}/terraform.tfvars" infra/terraform.tfvars
terraform -chdir=infra plan -var-file=terraform.tfvars
rm infra/terraform.tfvars
```

---

## 첨부 원본 이관

dev 버킷은 테스트 파일이고 30일 뒤 자동 삭제되므로 옮기지 않습니다. 이관 전에 올린 dev 첨부는 열리지 않고, 구 버킷에 남은 원본은 구 프로젝트를 삭제할 때 함께 지워집니다.

**prod에 사용자 첨부가 생긴 뒤에는 반드시 옮겨야 합니다.** 이 절차는 아직 실행해 본 적이 없으니 dev에서 먼저 연습합니다. 주의할 점은 두 가지입니다.

- 복사하면 GCS generation이 바뀝니다. 서버는 `attachment.generation`에 저장된 값으로 파일을 읽으므로 DB도 갱신해야 합니다.
- 신·구 서버가 같은 DB를 씁니다. generation을 전환 전에 바꾸면 구 서버가 파일을 읽지 못합니다.

| 시점          | 할 일                                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 5 전    | 구 환경 시크릿에서 `ATTACHMENT_UPLOAD_ENABLED`, `ATTACHMENT_TICKET_ENABLED`를 끄고 구 프로젝트에 재배포. 발급된 URL이 만료될 때까지 대기 |
| Phase 4       | 새 시크릿에 `ATTACHMENT_BUCKET`을 **넣지 않음**. 새 서버의 GCS 삭제 작업이 돌지 않음                                                     |
| Phase 7 전    | 구 버킷 → 새 버킷 1차 복사                                                                                                               |
| 7-3 확인 후   | 구 앱을 끔(7-5). 이때부터 다시 열 때까지 첨부를 읽을 수 없음                                                                             |
| 구 앱 종료 후 | 최종 동기화, 개수·크기 대조. 기존 `id`, `object_key`, `generation`을 백업하고 `object_key` 기준으로 새 generation을 한 트랜잭션에서 갱신 |
| 갱신 후       | 새 시크릿에 `ATTACHMENT_BUCKET`을 넣고 재배포. 기존 첨부가 열리는지 확인한 뒤 업로드를 다시 켬                                           |

**실패하면** 백업한 generation을 DB에 되돌리고 트래픽도 구 VM으로 함께 되돌립니다. 둘 중 하나만 되돌리면 첨부를 읽을 수 없습니다. 구 버킷은 검증이 끝날 때까지 지우지 않습니다.

---

## Phase 9: 구 프로젝트 정리 [사람]

며칠간 문제가 없는지 본 뒤 진행합니다. 프로젝트를 삭제하면 되돌릴 수 있는 기간은 30일입니다.

```bash
gcloud projects delete "${OLD_PROJECT}" --account="${OLD_ACCOUNT}"
```

`~/folioo-gcp-backup`에는 시크릿이 평문으로 있으니 이관이 끝나면 지웁니다. 구 VM이 쓰던 터널 토큰도 교체합니다 (FO-243).

---

## 문제 해결

| 증상                                 | 확인할 것                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| `terraform init`이 구 state를 가리킴 | `-reconfigure`와 `STATE_BUCKET` 값                                                    |
| 첨부 버킷 생성 409                   | tfvars의 `attachment_{dev,prod}_bucket_name`이 새 이름인지                            |
| dev에서 첨부 URL 발급 실패(502)      | dev VM 계정의 `serviceAccountTokenCreator`, 버킷 `objectUser`, `ATTACHMENT_BUCKET` 값 |
| VM SSH 불가                          | `iap.googleapis.com` 활성화, 새 계정의 Owner 권한                                     |
| Actions 인증 실패                    | `WIF_PROVIDER` 값, tfvars의 `github_repository`                                       |
| `folioo-*-config`를 읽을 수 없음     | Phase 4 시크릿 존재 여부                                                              |
| VM 시작 직후 배포 실패               | startup script가 Docker 설치를 마쳤는지 (`docker --version`)                          |
| 응답이 신·구 서버에서 번갈아 옴      | 구 VM의 `folioo-tunnel`이 꺼져 있는지                                                 |

## 이관 이력

| 날짜               | 구 프로젝트                      | 신규 프로젝트                    | NAT IP       | 비고                           |
| ------------------ | -------------------------------- | -------------------------------- | ------------ | ------------------------------ |
| -                  | -                                | `folioo-488916`                  | -            | 최초 구축                      |
| 2026-08-31         | `folioo-488916`                  | `project-70c92536-0c79-44bb-ba0` | -            |                                |
| 2026-11-29 ~ 12-02 | `project-70c92536-0c79-44bb-ba0` | `folioo-20261129`                | 34.50.6.111  | FO-178, 모노레포 배포 전환     |
| 2026-12-22 ~ 12-23 | `folioo-20261129`                | `folioo-518503`                  | 34.64.61.158 | FO-257, VM 계정·첨부 버킷 분리 |
