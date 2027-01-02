# Dev DB Reset

When changing DB naming policy (snake_case) or schema definitions, the dev DB may become inconsistent.
This project uses Supabase SQL migrations and keeps TypeORM `synchronize` disabled.

## Dev/Prod 서버

Dev/Prod 환경에서는 Supabase를 사용합니다.
DB 리셋이 필요한 경우 Supabase 대시보드에서 직접 수행하거나 `supabase db reset` CLI를 사용하세요.

### 첨부 버킷 비우기 (dev DB를 초기화할 때)

dev 첨부 버킷에는 자동 삭제 규칙이 없습니다. 삭제는 서버 정리 작업(FO-190)이 DB 행을 보고 처리하므로,
DB만 초기화하면 버킷의 원본은 DB 행 없이 남고 불일치 점검(FO-192)이 "GCS에만 있는 파일"로 알립니다.
dev DB를 초기화했다면 dev 버킷의 `attachments/`도 비웁니다. 이미 발급된 업로드 URL로 늦게 들어오는 파일까지 지우려면 순서를 지킵니다.

1. dev 버킷을 쓰는 서버(dev, 로컬)에서 `ATTACHMENT_UPLOAD_ENABLED`를 끕니다. 끈 뒤에도 이미 발급된 업로드 URL은 5분 동안 유효합니다.
2. 끈 시각부터 **15분**(URL 유효 5분 + 늦은 업로드 여유 10분, 정리 작업의 재삭제 기준과 같음)을 기다립니다.
3. DB를 초기화하고 아래 명령으로 버킷을 비웁니다. 비우는 도중이나 뒤에 업로드가 들어오면 DB 행 없는 파일이 다시 생기고, 30일 자동 삭제가 없으므로 직접 지울 때까지 남습니다.

```bash
# 실행 전 담당자 확인. 버킷 이름은 dev 버킷인지 다시 확인한다 (prod 버킷에 실행하지 않는다).
gcloud storage ls "gs://<dev 첨부 버킷>/attachments/" | head
gcloud storage rm "gs://<dev 첨부 버킷>/attachments/**"
```

- 다 비운 뒤 `ATTACHMENT_UPLOAD_ENABLED`를 다시 켭니다.
- 로컬 서버가 dev 버킷을 함께 쓰는 경우(로컬 ADC로 dev 서비스 계정 사용), 로컬에서 올린 파일도 같은 버킷에 있습니다.
  dev DB를 초기화할 때 함께 지워져도 되는지 확인합니다.
- dev 점검 결과는 `attachment_consistency_check` 테이블에 있으므로 DB 초기화와 함께 사라집니다.

## Local

로컬에서 Docker로 PostgreSQL을 실행하는 경우 `down -v`로 볼륨을 삭제하고 재생성합니다.

```bash
docker compose down -v
docker compose up -d --force-recreate --wait
```

로컬 DB만 초기화할 때는 dev 첨부 버킷을 비우지 않습니다. 버킷은 dev 서버와 함께 쓰므로 dev 사용자 원본까지 지워집니다.
로컬에서 dev 버킷에 올린 테스트 파일은 dev 불일치 점검에서 "GCS에만 있는 파일"로 잡힐 수 있으며, 확인한 뒤 개별로 지웁니다
(`ATTACHMENT_CONSISTENCY_RUNBOOK.md`).
