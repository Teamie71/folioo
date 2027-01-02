# API Status & Smoke Testing

This document tracks:

- What APIs exist (from controllers and OpenAPI).
- Which endpoints are implemented vs not implemented.
- How to manually obtain an access token and test via Swagger.
- How to run the automated dev smoke tests.

Notes:

- In non-local environments, Swagger UI is mounted at `/docs` and protected by Basic Auth (`/docs-json` too).
- Most API endpoints are protected by a global JWT guard and require `Authorization: Bearer <accessToken>`.

## Environments

- Dev base URL: `https://dev-api.folioo.ai.kr`
- Swagger UI: `https://dev-api.folioo.ai.kr/docs`
- OpenAPI JSON: `https://dev-api.folioo.ai.kr/docs-json`
- Health check (public): `https://dev-api.folioo.ai.kr/health`

## OpenAPI Spec File

`apps/server/openapi.json` is the committed API spec. Other parts read it without waiting for a dev deployment.

- When an API changes, run `pnpm run api:openapi` at the repository root and commit `openapi.json` in the same PR.
- The command builds the server and needs no database or environment variables.
- CI runs `pnpm run api:openapi:check` after the build and fails when the file differs from the code.
- If `openapi.json` conflicts, rebase first and run the command again instead of merging by hand.

## Auth Model (How Requests Are Authorized)

- Default: global `JwtAuthGuard` is applied (all routes require access token unless explicitly public).
- Access token is read from `Authorization: Bearer <token>`.
- Refresh token is stored in an `httpOnly` cookie named `refreshToken` and used by `POST /auth/refresh`.

## Manual Testing via Swagger

### Step 1. Open Swagger UI (Basic Auth)

Open:

`https://dev-api.folioo.ai.kr/docs`

This may prompt for Basic Auth credentials (configured by `SWAGGER_USER` / `SWAGGER_PASSWORD` in non-local).

### Step 2. Do Kakao or Google login in the browser

Do NOT try to execute OAuth redirects from Swagger.

Open one of these in a new browser tab:

`https://dev-api.folioo.ai.kr/auth/kakao`

`https://dev-api.folioo.ai.kr/auth/google`

After completing the social login flow, the server sets an `httpOnly` cookie `refreshToken` and redirects to the client.

### Step 3. Issue access token using refresh cookie

Back in Swagger:

- Execute `POST /auth/refresh`
- This reads the `refreshToken` cookie and returns a new access token string in `result`

If you see `AUTH4012` (refresh token missing), your browser does not have the `refreshToken` cookie for this domain.

### Step 4. Authorize Swagger with the access token

Click the `Authorize` button and paste the access token.

Swagger will send `Authorization: Bearer <token>` for endpoints that require JWT.

## Automated Smoke Tests (Dev)

We use OpenAPI (`/docs-json`) to enumerate endpoints and fire requests against the dev server.

Script:

- `scripts/smoke-dev-api.mjs`

### Run GET-only smoke (safe)

```bash
export FOLIOO_ACCESS_TOKEN="<paste-access-token>"
node scripts/smoke-dev-api.mjs
```

### Run GET + POST/PATCH/DELETE smoke

This will hit mutating endpoints too.

```bash
export FOLIOO_ACCESS_TOKEN="<paste-access-token>"
node scripts/smoke-dev-api.mjs --mutate --exclude '^/auth/(kakao|google|naver)'
```

### Run Internal API smoke (X-API-Key)

Internal API는 JWT 대신 X-API-Key로 인증하므로 별도 플래그를 사용합니다.

```bash
export FOLIOO_INTERNAL_API_KEY="<paste-api-key>"
node scripts/smoke-dev-api.mjs --internal
```

변형 요청(PATCH/POST) 포함:

```bash
node scripts/smoke-dev-api.mjs --internal --mutate
```

### Multipart file upload endpoints

By default, multipart/form-data endpoints (e.g. PDF extract) are skipped.
To test them, provide a local file with `--file`:

```bash
node scripts/smoke-dev-api.mjs --mutate --file ./sample.pdf
```

### CLI Options

| Option               | Default                           | Description                         |
| -------------------- | --------------------------------- | ----------------------------------- |
| `--base <url>`       | `https://dev-api.folioo.ai.kr`    | Dev server base URL                 |
| `--token-env <name>` | `FOLIOO_ACCESS_TOKEN`             | Env var containing access token     |
| `--mutate`           | off                               | Enable POST/PATCH/DELETE endpoints  |
| `--internal`         | off                               | Run Internal API smoke (X-API-Key)  |
| `--internal-key-env` | `FOLIOO_INTERNAL_API_KEY`         | Env var containing internal API key |
| `--file <path>`      | _(none)_                          | Attach file to multipart endpoints  |
| `--delay-ms <n>`     | 120                               | Delay between requests (ms)         |
| `--timeout-ms <n>`   | 15000                             | Per-request timeout (ms)            |
| `--include <regex>`  | _(none)_                          | Only run paths matching regex       |
| `--exclude <regex>`  | _(none)_                          | Skip paths matching regex           |
| `--out <path>`       | `/tmp/folioo_dev_smoke_<ts>.json` | Report output path                  |

### Result Classification

Each endpoint result is classified into one of:

| Classification     | HTTP Status    | Meaning                                 |
| ------------------ | -------------- | --------------------------------------- |
| `implemented`      | 2xx            | Endpoint works correctly                |
| `not_implemented`  | 501            | Endpoint is stubbed / not yet built     |
| `validation_error` | 400            | Payload rejected by DTO validation      |
| `not_found`        | 404            | Resource not found                      |
| `auth_required`    | 401            | Authentication missing or invalid       |
| `payment_required` | 402            | Payment required                        |
| `server_error`     | 500+ (not 501) | Unexpected server error                 |
| `skipped`          | _(n/a)_        | Skipped by rule (env, multipart, OAuth) |
| `network_error`    | _(n/a)_        | Timeout or connection failure           |

### Environment-Dependent Skipping

Some endpoints are auto-skipped when prerequisite data is unavailable:

- `POST /auth/refresh` - always skipped (needs httpOnly `refreshToken` cookie, not Bearer)
- `GET /auth/kakao`, `GET /auth/google`, `GET /auth/naver`(및 callback 경로) - skipped (OAuth redirect, not meaningful as API call)
- Multipart endpoints - skipped unless `--file` is provided

### Output

The script prints a human-readable classification summary and writes a JSON report under `/tmp`.

The report includes:

- request URL
- HTTP status
- classification category (see table above)
- standardized error code (when provided)
- standardized reason (when provided)
- `classification` - aggregate count per classification category
- `buckets` - legacy HTTP status code buckets (backward-compatible)

## Current Implementation Status (Controllers)

Legend:

- IMPLEMENTED: endpoint has real logic (may still fail due to missing data)
- NOT_IMPLEMENTED: throws `BusinessException(ErrorCode.NOT_IMPLEMENTED)` -> typically `501`
- EMPTY: controller exists but no routes

### Common

- GET `/health` -> IMPLEMENTED (Public)

### Internal (X-API-Key 인증, AI 서버 연동)

> Internal API는 JWT 대신 `X-API-Key` 헤더로 인증합니다. `@Public()` + `InternalApiKeyGuard` 조합.

#### Health

- GET `/internal/health` -> IMPLEMENTED (Internal API 헬스 체크)

#### Portfolio

- GET `/internal/portfolios/{portfolioId}` -> IMPLEMENTED (포트폴리오 원문 조회, AI 첨삭 생성 시 원문 참조)

#### Correction

- GET `/corrections/{correctionId}` -> IMPLEMENTED (첨삭 데이터 조회, RAG/생성 시 company_name 등 참조)
- PATCH `/corrections/{correctionId}/status` -> IMPLEMENTED (첨삭 상태 전이: NOT_STARTED→DOING_RAG, COMPANY_INSIGHT→GENERATING 등)
- PATCH `/corrections/{correctionId}/company-insight` -> IMPLEMENTED (기업 분석 저장 + 상태→COMPANY_INSIGHT 전이)
- PATCH `/corrections/{correctionId}/result` -> IMPLEMENTED (첨삭 결과 저장 + 상태→DONE 전이)
- POST `/corrections/{correctionId}/rag-data` -> IMPLEMENTED (Tavily RAG 검색 결과 저장)
- GET `/corrections/{correctionId}/rag-data` -> IMPLEMENTED (저장된 RAG 검색 결과 조회, createdAt 오름차순)

#### Experience Map (AI 에이전트)

- POST `/api/v1/experience-map/usage/failed` -> IMPLEMENTED (실패한 턴을 일일 사용 횟수에서 제외, body: `user_id`, `request_id`, 멱등)
- POST `/api/v1/experience-map/commit` (활동 단위) -> IMPLEMENTED (FO-234. `activity_id`·`base_activity_version`을 보내면 활동 버전만 비교해 다르면 409 `EXPERIENCE_MAP4093`, 맵 버전 차이로는 거절하지 않음. 두 필드가 없는 예전 형식은 기존처럼 `base_map_version` 검사(409 `EXPERIENCE_MAP4091`). 성공 시 맵·활동 버전 각각 +1, 응답에 `activity_id`·`previous_activity_version`·`activity_version` 추가(FO-234 배포 전에 저장된 응답을 같은 `request_id` 재요청·결과 조회로 받으면 세 필드가 없다). 작업: 활동명 변경(20자, `explicit_request` 필수), 사용자 카테고리 생성(3단계, `section_kind` 없이 이름은 `content`)·이름 변경, 3~5단계 CONTENT 삭제(새 형식은 `explicit_request` 필수), `move`(같은 활동 안 3~5단계, `explicit_request` 필수, 이동 후 5단계 이내). `placement`(`first`/`last`/`after`) 생략 시 `after_id` 있으면 그 뒤, 없으면(null·생략) 맨 끝. 빈 문자열 `after_id`는 422 `INVALID_PLACEMENT`. 기본 카테고리 이름 변경·삭제·이동은 422 `EXPERIENCE_MAP4224`. 실패 응답 `error.details`에 `item_id`(요청 전체 문제는 null)·`code`·`reason`·`required_condition`·`recovery`(`repair`/`refresh`/`ask_user`/`stop`). `applied[].path`는 새 형식이면 그룹부터 대상 블록 자신까지(삭제는 삭제 전 경로, 이름 없는 미분류 루트는 제외), 예전 형식이면 기존처럼 활동부터 부모까지. 대상·부모 블록이 사용자 맵에 없으면(다른 사용자 블록·삭제된 블록) `INVALID_TARGET`/`stop`. 공백뿐인 내용은 `details.code=CONTENT_EMPTY`(HTTP 오류 코드는 길이 초과와 같은 `BLOCK_CONTENT_TOO_LONG`). `explicit_request`는 `{message_id(정수 문자열), quote}` 형식과 요청·활동 연결만 검사)
- POST `/api/v1/experience-map/commit` 늦은 저장 차단 -> IMPLEMENTED (FO-235. 맵을 잠근 직후 버전 검사보다 먼저 확인한다. 활동 삭제로 중단 통지가 기록된 요청은 410 `EXPERIENCE_MAP4101` `details.code=ACTIVITY_DELETED`, 사용자가 중지한 요청(`status=failed`, `error.code=cancelled`)은 같은 410 `details.code=REQUEST_CANCELLED`. 둘 다 `recovery=stop`, 예전 형식에도 적용)
- DELETE `/experience-map/blocks/:blockId` 활동 삭제 시 AI 요청 중단 -> IMPLEMENTED (FO-235. 활동(EXPERIENCE) 자체를 지우면 같은 트랜잭션에서 `status=running` 요청마다 `ai_request_cancel_event`에 기록하고, 커밋 뒤 AI 서버 `POST /internal/experience-map/requests/cancel`을 요청별로 호출. 2xx면 전달 완료, 404·408·425·429·5xx·시간 초과는 같은 `event_id`·같은 본문으로 10초부터 2배씩(최대 1시간) 재전송하고 24시간이 지나면 포기, 그 외 4xx는 바로 포기. 활동 안 블록 삭제·그룹 삭제는 대상 아님. 통지는 7일 뒤 삭제)
- POST·PATCH·DELETE `/experience-map/blocks` 수동 편집 4종(생성, 내용 수정, 삭제, 이동)의 활동 버전 검사 -> IMPLEMENTED (FO-236. 선택 필드 `expectedActivityId`와 `expectedActivityVersion`을 함께 보내고 편집이 그 활동 하나만 바꾸면 그 활동 버전만 비교해 다르면 409 `EXPERIENCE_MAP4093`, 다른 활동의 변경으로 맵 버전만 달라졌으면 저장. 생략했거나 대상이 그 사이 다른 활동으로 옮겨졌거나 활동 밖 편집(그룹 생성과 이름 변경, 활동의 그룹 이동)과 두 활동에 걸친 블록 이동은 기존처럼 `expectedMapVersion`으로 비교(409 `EXPERIENCE_MAP4091`). 검사는 맵을 잠근 뒤 변경 전에 하고, `expectedMapVersion`은 계속 필수)
- POST·PATCH·DELETE `/experience-map/blocks` 수동 편집 4종과 POST `/api/v1/experience-map/revert`의 에이전트 실행 중 차단 -> IMPLEMENTED (FO-230. 편집이 닿는 활동(두 활동에 걸친 이동은 두 활동 모두)에 `status=running`이고 lease가 남은 AI 요청이 있으면 409 `EXPERIENCE_MAP4094`, `details.runningActivityIds`. 맵을 잠근 뒤 버전 검사보다 먼저 확인한다. 요청이 완료, 실패, 취소되거나 lease가 만료되면 다시 편집할 수 있다. 활동 밖 편집(그룹 생성과 이름 변경, 그룹 삭제, 활동의 그룹 이동)과 활동 자체 삭제(FO-235 AI 중단 흐름)는 막지 않는다)
- POST `/api/v1/experience-map/revert` (활동 단위) -> IMPLEMENTED (FO-234. body `{activity_id?, request_id}`. 활동별 최신 AI 반영 1건을 되돌리고 다른 활동은 유지. 그 활동의 버전이 AI 반영 직후와 다르면 409 `EXPERIENCE_MAP4093`, 최신 기록이 아니거나 24시간 경과·사용자가 그 활동을 직접 편집했으면 410. 생성·수정·삭제·이동을 모두 복원하고 맵·활동 버전 각각 +1. 응답 `activity_id`·`activity_version`·`map_version`·`reverted_request_id`)

### Experience Map - AI 에이전트 티켓·사용량

- GET `/experience-map` (활동 버전) -> IMPLEMENTED (활동(EXPERIENCE) 노드의 `experienceMeta.activityVersion`(bigint 문자열). 활동명·내용·블록 구조·순서가 바뀔 때마다 +1, 블록을 다른 활동으로 옮기면 두 활동 모두 +1, 그룹 편집·활동의 그룹 이동·순서 변경은 그대로. 모든 맵 쓰기는 `experience_map`을 먼저 잠근다 (FO-219)). 활동 노드의 `experienceMeta.revertibleRequestId`는 그 활동에서 지금 되돌릴 수 있는 AI 요청(없으면 null, FO-234). 최상위 `revertibleRequestId`는 호환용으로 그중 가장 최근 것
- POST `/api/v1/experience-map/ticket` -> IMPLEMENTED (턴 실행용 `scope=turn` + `rid`(=request_id), 새 `request_id`면 사용량 1회 기록(일일 제한 없음). `attachment_ids`(턴당 최대 5개, READY 파일, **사용자가 첨부한 순서**)를 주면 그 순서(`position`)로 요청에 연결하고 티켓에 같은 순서의 `aids`로 담음. 6개 이상·중복이면 400 `COMMON400`. 연결과 기록은 한 트랜잭션. 같은 `request_id`로 다른 첨부나 다른 순서면 409 `ATTACHMENT4092`, `ATTACHMENT_TICKET_ENABLED`가 꺼져 있으면 503 `ATTACHMENT5031`)
- POST `/api/v1/experience-map/ticket/read` -> IMPLEMENTED (대화 내역 조회용 `scope=read`, 한도 차감 없음)
- GET `/api/v1/experience-map/usage` -> IMPLEMENTED (`used`/`limit`/`reset_at`, 모든 에이전트 합산, KST 자정 초기화, 실패 턴 제외. 일일 제한이 없어 `limit`은 항상 null (FO-219))
- GET `/api/v1/experience-map/activity-status` -> IMPLEMENTED (활동별 최신 요청의 `status`(running/completed/failed/cancelled)와 `seen`, `ai_experience_request` 직접 조회, lease 만료된 running은 failed)
- POST `/api/v1/experience-map/activity-status/{blockId}/seen` -> IMPLEMENTED (최신 요청을 확인 처리, 처리 중이면 기록 안 함, 멱등)

### Attachment (GCS 첨부 원본)

> 업로드 URL 발급은 `ATTACHMENT_UPLOAD_ENABLED=true`일 때만 켜지며 기본값은 꺼짐입니다(`ATTACHMENT503`). 버킷은 `ATTACHMENT_BUCKET`으로 받습니다.
> 경험정리 티켓에 첨부를 담는 것은 `ATTACHMENT_TICKET_ENABLED=true`일 때만 켜집니다(AI 서버 FO-189 배포 후).

- POST `/attachments` -> IMPLEMENTED (body: `filename`, `content_type`, `size_bytes`. PDF/PNG/JPG/DOCX/PPTX/TXT/MD(`text/markdown`), 용량 제한 없음(컬럼 한계 약 2GB). PENDING 저장 후 PUT 서명 URL 5분, complete 기한 15분. 최근 1시간 30회·업로드 대기 5개 초과 시 429 `ATTACHMENT429`)
- POST `/attachments/{attachmentId}/complete` -> IMPLEMENTED (GCS 크기·Content-Type·파일 앞부분 확인 후 READY, 24시간 안에 전송하지 않으면 자동 삭제 대상. 멱등. 신고와 다른 파일이면 삭제 대상으로 바꾸고 400 `ATTACHMENT4003`)
- GET `/attachments` -> IMPLEMENTED (query: `cursor`, `limit`(기본 20, 최대 100). 다시 첨부할 수 있는 READY 파일만 최신순. 응답 `items`, `next_cursor`(마지막 페이지면 null). object_key·generation·URL은 주지 않음. 잘못된 cursor는 400)
- DELETE `/attachments/{attachmentId}` -> IMPLEMENTED (삭제 대상(`DELETE_PENDING`)으로 바꾸고 200. 원본은 1분 주기 정리 작업이 GCS에서 지움. 이미 삭제한 파일도 200(멱등). AI가 사용 중이면(티켓 만료 + 2분 안이고 AI 요청 기록이 없거나, AI 요청이 running이고 lease가 유효하거나 NULL) 409 `ATTACHMENT4093`. running이어도 lease가 만료됐고 다른 사용 중 연결이 없으면 삭제됨)
- POST `/internal/attachments/resolve` -> IMPLEMENTED (AI 서버용, `X-API-Key`. body: `user_id`, `request_id`. 요청에 연결된 첨부(최대 5개)를 첨부한 순서대로 `{files:[...]}`로 반환, 항상 200. 파일마다 `status`: `ok`면 5분짜리 GET 서명 URL(generation 고정)·`url_expires_at`·파일명·MIME·크기, `error`면 `code`·`message`·`recovery`(삭제됨 `ATTACHMENT4101`·READY 아님 `ATTACHMENT4091`은 `stop`, 저장소 오류 `ATTACHMENT502`는 `retry`). 실패한 파일도 순서의 자기 자리에 둠. URL 발급에 성공한 파일만 `expires_at`을 NULL로 바꿔 보관 확정, 멱등, 완료된 과거 요청도 재조회 가능. 연결이 하나도 없으면 404 `ATTACHMENT4041`(`recovery=stop`) (FO-233))
- 업로드 순서: `POST /attachments` → 응답의 `headers`를 그대로 붙여 `upload_url`로 PUT(로그인 헤더·쿠키 없이) → `complete`. PUT이 412를 받거나 응답이 유실되면 `complete`로 결과를 확인합니다.
- 정리 작업(FO-190): 서버가 1분마다 기한이 지난 PENDING·READY를 처리하고(보낸 파일은 보관), DELETE_PENDING 원본을 GCS에서 지운다. `ATTACHMENT_BUCKET`이 없으면 GCS 삭제는 건너뛴다. 회원 탈퇴 시 사용자의 PENDING·READY 파일은 모두 삭제 대상이 된다.
- 스모크 테스트: `FOLIOO_ACCESS_TOKEN=... node scripts/attachment-upload-smoke.mjs --file ./sample.pdf [--negative]` (`--negative`는 크기·Content-Type·조건 헤더를 바꾼 PUT이 GCS에서 거절되는지 확인)

### Auth

- GET `/auth/kakao` -> IMPLEMENTED (Public, OAuth redirect)
- GET `/auth/kakao/callback` -> IMPLEMENTED (Public, OAuth callback)
- POST `/auth/refresh` -> IMPLEMENTED (Public, requires refreshToken cookie)
- POST `/auth/logout` -> IMPLEMENTED
- GET `/auth/google` -> IMPLEMENTED (Public, OAuth redirect)
- GET `/auth/google/callback` -> IMPLEMENTED (Public, OAuth callback)
- GET `/auth/naver` -> IMPLEMENTED (Public, OAuth redirect)
- GET `/auth/naver/callback` -> IMPLEMENTED (Public, OAuth callback)

### User

- GET `/users/me` -> IMPLEMENTED
- POST `/users/me/terms` -> IMPLEMENTED (온보딩 약관 동의, `@AllowPending()`)
- PATCH `/users/me` -> IMPLEMENTED
- PATCH `/users/me/marketing-consent` -> IMPLEMENTED
- DELETE `/users/me` -> IMPLEMENTED (soft delete + social unlink policy. 비활성화와 같은 트랜잭션에서 사용자의 PENDING·READY 첨부를 모두 `DELETE_PENDING`으로 바꾸고, 원본은 첨부 정리 작업이 GCS에서 지움)
    - Provider behavior: Google/Kakao/Naver unlink uses stored OAuth refresh token (Naver/Kakao refresh access token first when needed).

### Experience

구형 경험 정리 CRUD 제거. 현재 경험맵은 유지합니다.

### Interview

구형 인터뷰 API 전체와 생성 결과 PATCH 콜백 제거. 첨삭 원문 GET은 유지합니다.

### Portfolio

- GET `/portfolios/{portfolioId}` -> IMPLEMENTED

### Portfolio-Correction

- GET `/portfolio-corrections` -> IMPLEMENTED
- POST `/portfolio-corrections` -> IMPLEMENTED (`title` required)
- GET `/portfolio-corrections/{correctionId}/status` -> IMPLEMENTED
- GET `/portfolio-corrections/{correctionId}/company-insight` -> IMPLEMENTED
- GET `/portfolio-corrections/{correctionId}` -> IMPLEMENTED (응답: `CorrectionResultResDTO`, `status: CorrectionStatus` 포함)
- POST `/portfolio-corrections/{correctionId}/company-insight` -> IMPLEMENTED
- PATCH `/portfolio-corrections/{correctionId}/company-insight` -> IMPLEMENTED
- POST `/portfolio-corrections/{correctionId}/select` -> IMPLEMENTED (선택 포트폴리오를 매핑 테이블에 활성화 상태로 저장, 최대 4개 초과 시 `CORRECTION4092`)
- POST `/portfolio-corrections/{correctionId}/generate` -> IMPLEMENTED (요청 본문 없이 활성화된 매핑 기준으로 생성 준비 수행, 활성 블록 4개 초과 시 `CORRECTION4092`)
- PATCH `/portfolio-corrections/{correctionId}` -> IMPLEMENTED
- DELETE `/portfolio-corrections/{correctionId}` -> IMPLEMENTED

### External Portfolios

- GET `/external-portfolios?correctionId=...` -> IMPLEMENTED (응답: `ExternalPortfolioListResDTO` = `{ status: PdfExtractionStatus, originalFileName: string \| null, portfolios: StructuredPortfolioResDTO[] }`)
- POST `/external-portfolios` -> IMPLEMENTED (활동 블록은 첨삭당 최대 4개, AI PDF 추출 상한과 동일. 4개일 때 추가 요청 시 `CORRECTION4092`)
- POST `/external-portfolios/extract` -> IMPLEMENTED (multipart PDF + `correctionId`, busboy 파싱, AI 추출 후 DB 저장)
- PATCH `/external-portfolios/{portfolioId}` -> IMPLEMENTED
- DELETE `/external-portfolios/{portfolioId}` -> IMPLEMENTED

### Insight

구형 인사이트 로그/태그/요약 및 내부 검색·조회 API 제거. 현재 첨삭 기업 분석 인사이트는 유지합니다.

### Payment

결제 API 전체 제거. 과거 결제 데이터와 DB 이력은 보존합니다.

### Event

공개 피드백 보상 모달/보상 수령 API 제거. 가입·피드백 보상 지급을 종료하며 피드백 저장은 유지합니다. 피드백 응답의 rewardGranted는 호환을 위해 항상 false로 반환합니다.

### Admin

관리자 페이지·보상 지급 API·정적 자산 전체 제거.

### Assessment (직무·기업형태 추천 분석)

- POST `/assessments/values-balance/next-question` -> IMPLEMENTED (Public, 가치관 밸런스게임 진행)
- POST `/assessments` -> IMPLEMENTED (Public, 로그인 시 결과가 자동으로 계정에 연결됨)
- GET `/assessments/status` -> IMPLEMENTED (로그인 계정 기준 완료 여부/uuid 조회)
- GET `/assessments/{uuid}` -> IMPLEMENTED (Public, 비로그인 조회 시 상세 마스킹)
- POST `/assessments/{uuid}/claim` -> IMPLEMENTED (익명 생성 결과를 로그인 계정에 등록)
- 배점표/직무·기업형태 콘텐츠/헤드라인 문구는 전부 placeholder 상태 — `seeds/production/`에 실제 데이터 채우고 `pnpm seed --profile=production` 실행 필요
