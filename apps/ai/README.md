# Folioo AI

수정자: 최진혁

최근 수정일: 2026-12-21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
|---|---|---|
| 2026-12-16 | 최진혁 | 신규 에이전트 이관·저장 계약 반영 [FO-246] |
| 2026-12-16 | 최진혁 | 요청·대화 선저장과 DB 적용 순서 안내 [FO-247] |
| 2026-12-17 | 최진혁 | LangGraph 실행·도구 등록·Studio 연결·수동 DB 준비, 테스트 DB 보호 규칙 안내·checkpoint 초기화 대상 확인 안내 [FO-247] |
| 2026-12-21 | 최진혁 | 웹 채팅·경험 선택 제출 스트림 연결 반영 [FO-252] |
| 2026-12-15 | 최진혁 | 인증·기록 저장소 이관 [FO-246] |
| 2026-12-15 | 최진혁 | FO-245: 옛 코드 정리 및 신규 에이전트 폴더 구조 준비 |
| 2026-10-30 | 최진혁 | AI 이관 후 문서 정리·현행 안내 반영 |

> 기준일: 2026-12-21

Folioo AI는 대화와 파일 입력으로 경험맵을 정리하고, 포트폴리오 첨삭·RAG·PDF 추출을 제공하는 AI 백엔드입니다. FastAPI와 LangGraph를 사용하며 메인 NestJS 백엔드와 연동됩니다.

## 주요 기능

- 경험맵 세션 생성·기존 메시지·요청 상태 조회·취소 플래그 기록
- 기존 카카오 턴 상태 조회
- 포트폴리오 첨삭·RAG·PDF 추출
- PostgreSQL checkpointer 기반 LangGraph 상태 저장

**FO-245 정리 완료 / FO-246 기반 이관 중:** 기존 경험정리 그래프·노드·프롬프트·파일 추출 엔진을 제거했습니다.
웹 경험맵 채팅·경험 선택 제출은 새 에이전트로 실행합니다(SSE, FO-252). 첨부는 턴 티켓의 `aids`로만 받습니다.
웹 재시도도 조건 검사 후 SSE로 실행합니다. 카카오 턴 접수는 아직 `503 experience_agent_unavailable`을 반환합니다.
첨삭과 첨삭용 PDF 추출, 공통 클라이언트·DB·checkpointer, 기존 DB·GCS 데이터는 유지합니다.
경험맵의 AI 직접 업로드·추출 후 원본 삭제·임시 파일 정리 코드와 옛 1개·5MB 제한도 제거했습니다.
새 파일 처리는 메인 서버·GCS 원본 조회와 추출 저장·재사용을 연결했습니다.
일일 요청 횟수 차감과 관련한 옛 실패 사용량 복구 호출·조건도 제거했습니다.
보완 질문(gap) 저장과 다음 답변 연결을 위한 기반, 요청 실행권 관리는 유지하며 새 에이전트 명세에 맞춰 연결합니다.

새 구현 위치는 [`features/experience_agent/`](features/experience_agent/README.md)입니다.
티켓 인증·분당 요청 보호·설정·오류와 세션·대화 조회·요청 저장소를 새 위치로 이관했습니다.
DB 테이블·기존 기록은 유지하며 API는 역할별 저장소를 사용합니다.
옛 자동 재시도·일괄 만료 실패·완료 후 대화 저장 함수는 가져오지 않았습니다.
원문 선저장과 답변 갱신은 `storage/turns.py`에서 요청 상태와 함께 원자적으로 처리합니다.
`runtime.py`·`graph.py`는 내부 모델/도구 반복 실행과 답변 저장을 연결합니다.
웹 HTTP 접수·독립 취소·실제 맵 commit·결과 확인 후 복구를 연결했습니다.
요청별 상태와 최신 checkpoint 복구 조건 검사는 `state.py`·`checkpoint.py`로 구현했습니다.
기존 실행권으로 명시적 checkpoint 재개를 지원하며 자동 실행 인수는 하지 않습니다.
맵 조회·트리 변환은 새 `integrations/map_reader.py`·`map_context.py`로 이관했습니다.
기존 전체 맵 조회 형식은 유지하고, 신규 현재 활동 조회는 내용·두 버전을 같은 시점에 읽습니다.
템플릿 자료형·조회·캐시는 새 `integrations/templates.py`로 이관했으며 기존 조회·캐시 정책을 유지합니다.
기존 commit·결과 조회와 요청·결과 호환 자료형도 새 `integrations/backend.py`·`contracts.py`로 이관했습니다.
활동 버전·이동·배치·요청 근거의 전송과 구조화 오류 해석도 반영했습니다.
기존 API 결과에는 선택적 활동 버전 필드·move 결과가 추가되며 과거 기록의 누락값은 만들지 않습니다.
현재 메시지의 원문 인용 대조와 DB 기준 활동 버전 기록은 연결했습니다.
경험 정리의 맵 정책 검증·실제 commit·HTTP 실행을 연결했습니다. 나머지 도구의 후속 범위는 신규 에이전트 README에 기록했습니다.
세션 생성·대화/요청 상태 조회·기존 취소 표시와 실행 차단은 새 `service.py`로 이관했고 기존 API가 사용합니다.
기존 주소·응답·권한 검사·대화 페이지 조회를 유지합니다.
카카오는 새 `channels/kakao/`·`storage/kakao.py`·`integrations/kakao_notify.py`로 이관했고 API·초기화도 새 경로를 사용합니다.
카카오는 기존 상태 조회·503 접수 차단을 유지하며 실행·복구 루프를 시작하지 않습니다. 옛 미사용 48시간 기록 삭제 함수는 제거했습니다.
Folioo dev 채널 생성·Test URL·인증값·개발/운영 실제 연결 설정은 추후 진행합니다.
메모리 대역은 `tests/test_features/test_experience_agent/memory_runtime.py`로 옮겼고 옛 기능 패키지는 제거했습니다.
Docker 이미지는 신규 패키지를 복사합니다. 여섯 도구의 SDK 입력·등록 구조는 구현했으며 실제 기능 핸들러는 후속 연결입니다.

원문 선저장의 DB 적용 순서와 사용법은 [신규 에이전트 안내](features/experience_agent/README.md#요청대화-저장--fo-247)를 참고하세요.
실제 DB는 조회만 하며 변경 SQL은 사용자가 직접 적용합니다.

## 기술 스택

- Python 3.12+
- FastAPI, Uvicorn
- LangGraph, LangChain
- OpenRouter 호환 ChatOpenAI 클라이언트
- PostgreSQL checkpointer
- uv, Ruff, pytest

## 시작하기

아래 명령은 **저장소 루트(`folioo`)**에서 실행합니다.
Python `3.12.14`·uv `0.11.7`은 루트 `mise.toml`로 관리하고, Python 의존성은 기존 `uv.lock`을 사용합니다.
Node.js·pnpm도 루트 `mise.toml`의 공통 버전(`24.22.1`·`10.33.0`)을 사용합니다.
설치·명령 범위는 [루트 개발 안내](../../README.md)를 함께 확인하세요.

mise 설치 후 도구와 의존성을 준비합니다. macOS에서는 `brew install mise`로 설치할 수 있습니다.

```bash
mise trust
mise install
eval "$(mise activate zsh)"
pnpm install --frozen-lockfile
pnpm run ai:setup:local
```

Bash에서는 활성화 명령을 `eval "$(mise activate bash)"`로 바꿉니다.
새 터미널에서도 적용하려면 해당 줄을 zsh는 `~/.zshrc`, Bash는 `~/.bashrc`에 한 번 추가하세요.
셸을 활성화하지 않으면 각 명령 앞에 `mise exec --`를 붙입니다.

`apps/ai/.env.example`을 참고해 `apps/ai/.env`와 개발 DB를 준비한 뒤 실행합니다.
로컬 PostgreSQL은 다음 명령으로 초기화합니다. 개발용 경험맵 DB와 checkpoint DB가 생성됩니다.

```bash
uv run --locked --project apps/ai --group local-db python apps/ai/scripts/experience_map/local_db.py init
```

출력된 `DATABASE_URL`·`CHECKPOINT_DATABASE_URL`을 `.env`에 설정하고 두 DB는 분리합니다.
서버는 checkpoint 테이블을 자동 생성·변경하지 않습니다. 빈 checkpoint DB는 사용자가 한 번 초기화합니다.
아래 명령은 지정한 DB의 테이블과 migration 이력을 생성·변경합니다. 표시된 접속 대상을 확인한 뒤 승인하세요.

서비스용은 `CHECKPOINT_DATABASE_URL`, Studio용은 `STUDIO_CHECKPOINT_DATABASE_URL`을 지정합니다.
두 주소가 같은 DB라면 한 번만 실행합니다. `apps/ai/.env`의 값을 직접 읽으며 셸의 같은 이름 설정은 사용하지 않습니다.

```bash
# Studio용은 마지막 인자를 STUDIO_CHECKPOINT_DATABASE_URL로 바꿔 실행
uv run --locked --project apps/ai python - CHECKPOINT_DATABASE_URL <<'PY'
import asyncio
import os
import sys
from dotenv import dotenv_values
from psycopg.conninfo import conninfo_to_dict
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

key = sys.argv[1]
if key not in ('CHECKPOINT_DATABASE_URL', 'STUDIO_CHECKPOINT_DATABASE_URL'):
    raise SystemExit('허용되지 않은 DB 설정입니다.')
url = dotenv_values('apps/ai/.env').get(key)
if not url:
    raise SystemExit(f'{key}가 apps/ai/.env에 없습니다.')
params = conninfo_to_dict(url)
if not all(params.get(name) for name in ('host', 'port', 'dbname')) or params.get('service'):
    raise SystemExit('호스트·포트·DB 이름이 명시된 주소가 필요합니다 (service 사용 불가).')
print(f"초기화 대상: host={params['host']} hostaddr={params.get('hostaddr', '(없음)')} "
      f"port={params['port']} dbname={params['dbname']}", flush=True)
# libpq의 암묵적 연결 대상·초기 스키마 설정이 표시한 값을 바꾸지 않도록 제거한다.
for name in ('PGHOSTADDR', 'PGSERVICE', 'PGSERVICEFILE', 'PGOPTIONS'):
    os.environ.pop(name, None)
with open('/dev/tty', 'r+') as tty:
    tty.write('이 DB를 변경하려면 yes를 입력하세요: ')
    tty.flush()
    if tty.readline().strip() != 'yes':
        raise SystemExit('초기화 취소')

async def prepare():
    async with AsyncPostgresSaver.from_conn_string(url) as saver:
        await saver.setup()

asyncio.run(prepare())
PY
```

클러스터는 Git에서 제외된 `apps/ai/.local/pgdata/`에 저장됩니다. 관리 명령은
위 명령의 `init`을 `start`·`stop`·`status`·`psql expmap`·`psql checkpoint`로 바꿔 사용합니다.

```bash
pnpm run ai:dev
```

외부 PostgreSQL을 사용하는 경우 `pnpm run ai:setup` 후 `pnpm run ai:dev:external`로 실행합니다.
이 명령은 로컬 DB 도구(`local-db` 그룹)를 설치하지 않습니다. `.env`의 DB 주소는 별도로 설정해야 합니다.
Linux ARM64처럼 `pgserver`를 지원하지 않는 환경에서도 이 방식을 사용합니다.

AI 서버는 `ai:dev`로 따로 실행합니다. 공통 `pnpm dev`에는 포함되지 않습니다.

기본 주소는 `http://127.0.0.1:8000`이며 `/health`에서 상태를 확인합니다.
`PORT`, `UVICORN_HOST`, `UVICORN_RELOAD`로 실행 옵션을 조정할 수 있습니다.

## 개발 명령어

| 명령 | 설명 |
| --- | --- |
| `pnpm run ai:setup` | 기본·개발 의존성 설치 |
| `pnpm run ai:setup:local` | 로컬 DB 도구까지 설치 |
| `pnpm run ai:dev` | 로컬 DB 도구를 포함해 서버 실행 |
| `pnpm run ai:dev:external` | 외부 PostgreSQL 환경에서 서버 실행 |
| `pnpm run ai:lint` | 린트 검사 |
| `pnpm run ai:format:check` | 포맷 검사 |
| `pnpm run ai:format` | 포맷 수정 |
| `pnpm run ai:test` | 전체 AI 테스트 |
| `pnpm run ai:check` | AI 린트·포맷·테스트 |
| `pnpm check` | 기존 공통 포맷·린트·타입·빌드 검사 |
| `pnpm run check:all` | 공통 검사와 AI 린트·포맷·전체 테스트 |

테스트에는 서버용 DB와 분리한 `folioo_ai_test`를 먼저 생성합니다.
로컬 도구의 `psql postgres`로 접속한 뒤 `CREATE DATABASE folioo_ai_test;`를 실행하고
`\q`로 나옵니다. 이미 DB가 있다면 생성은 생략합니다.
테스트 fixture는 스키마를 준비하고 사용자 ID 900만 이상인 테스트 행을 정리합니다.
테스트 스키마(`scripts/experience_map/schema.sql`)는 메인 서버·AI migration을 적용한 실제 구조와 같게 유지합니다.

```bash
EXPMAP_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/folioo_ai_test OPENROUTER_API_KEY=ci-dummy-key pnpm run ai:check
```

`EXPMAP_TEST_DATABASE_URL`은 직접 `pytest`를 실행할 때도 필수이며 `apps/ai/.env`에 적어 두면 매번 입력하지 않아도 됩니다.
미설정 시 테스트 시작 전에 실패하며, 개발용 `DATABASE_URL`을 대신 사용하지 않습니다.
테스트는 테이블 생성·데이터 삭제를 하므로 **로컬 호스트(`localhost`·`127.0.0.1`·`::1`)에 있고 이름이 `_test`로 끝나는 DB**만 허용합니다.
원격 DB(Supabase 등)나 개발 DB 주소를 넣으면 접속 전에 거절합니다. 테스트 중 LangSmith 추적은 `.env`와 관계없이 항상 끕니다.
`ai:test`는 DB 연결에 실패해도 실패 처리합니다. 기존 `pnpm check`에는 AI 도구와 테스트 DB가 필요 없습니다.
AI 검사는 캐시 없이 실행하고, CI도 같은 `ai:*` 명령을 사용합니다.
위 명령은 macOS·Linux 셸 기준이며 Windows에서는 WSL을 사용합니다.

LangGraph Studio로 에이전트를 직접 돌려볼 수 있습니다(`langgraph.json`, `features/experience_agent/studio.py`).
`.env`에 `STUDIO_DEVELOPER`와 Studio용 DB 주소를 넣고 `apps/ai`에서 `uv sync --dev` → `uv run langgraph dev`로 실행합니다.
서비스와 같은 `AgentRuntime`이 화면에 입력한(없으면 `.env` 기본값) 테스트 사용자·활동으로 실행되며, 질문·답변·checkpoint는 지정한 DB에 실제로 저장됩니다.
LangSmith 기록은 팀 공용 `folioo-dev`(Local 환경)에 `developer:이름` 태그로 남습니다.
설정·입력 예시·주의사항은 [에이전트 Studio 안내](features/experience_agent/README.md#studio에서-흐름-확인)를 참고하세요.

## 주요 환경변수

| 변수 | 설명 |
| --- | --- |
| `OPENROUTER_API_KEY` | OpenRouter LLM API 키 |
| `LLM_MODEL_NAME` | 기본 LLM 모델명 |
| `PDF_EXTRACTION_MODEL_NAME` | PDF 추출용 LLM 모델명 |
| `FILE_PROCESSOR_MODEL_NAME` | 업로드 파일 처리용 LLM 모델명 |
| `DATABASE_URL` | 기본 PostgreSQL 연결 문자열 |
| `CHECKPOINT_DATABASE_URL` | LangGraph checkpointer 전용 PostgreSQL 연결 문자열. 기본 DB와 분리해 설정하며, 미설정 시 checkpointer 초기화 실패 |
| `AI_SERVICE_API_KEY` | 메인 백엔드가 AI 서버 호출 시 사용하는 API 키 |
| `MAIN_BACKEND_URL` | 메인 NestJS 백엔드 URL |
| `MAIN_BACKEND_API_KEY` | AI 서버가 메인 백엔드 호출 시 사용하는 API 키 |
| `ALLOWED_ORIGINS` | CORS 허용 origin 목록 |
| `TAVILY_API_KEY` | 웹 검색용 Tavily API 키 |
| `EXPMAP_TICKET_SECRET` | 프론트 직접 요청(경험정리 티켓) 서명 키. `AI_SERVICE_API_KEY`와 다른 값 |
| `EXPERIENCE_MAP_ENABLED` | `true`일 때만 경험정리·카카오 API 경로를 연다 |
| `EXPMAP_TEST_DATABASE_URL` | pytest 전용 DB. 로컬 호스트의 `_test` DB만 허용 |
| `STUDIO_DEVELOPER`, `STUDIO_*` | Studio 실행자 이름과 Studio용 DB·테스트 사용자·활동 |
| `LANGSMITH_*` | 실행 기록(선택). 팀 공용 `folioo-dev` 사용 방법은 에이전트 Studio 안내 참고 |

전체 예시와 설명은 [`.env.example`](.env.example)을 참고하세요.

## API 문서

첨삭은 메인 서버가 호출하는 다음 세 경로를 제공합니다.

- `POST /api/v1/corrections/{correction_id}/rag`
- `POST /api/v1/corrections/{correction_id}/generate`
- `POST /api/v1/corrections/{correction_id}/pdf-extraction`

첨삭 입력·포트폴리오 원문 조회와 결과·상태 저장은 `MAIN_BACKEND_URL`의 내부 API를 사용합니다.
사용자용 조회·수정·삭제·재시도는 메인 서버가 담당합니다.

서버 실행 후 다음 경로에서 OpenAPI 문서를 확인할 수 있습니다.

- Swagger UI: `/docs`
- ReDoc: `/redoc`
- Health check: `/health`

## 경험맵 개발 확인

옛 브라우저 테스트 화면과 고정 데모 API·실행 스크립트는 FO-245에서 제거했습니다.
이전 데모·테스트 UI 환경변수로 화면을 다시 노출하거나 서버를 메모리 실행기로 바꿀 수 없습니다.
기존 경험맵 API의 조회·인증과 `tests/test_features/test_experience_agent/memory_runtime.py`의 메모리 맵·템플릿·객체 저장소 대역은 유지합니다.
옛 LangGraph 실행기와 AI 직접 업로드 경로는 제거했으며 새 엔진은 아직 연결하지 않았습니다.
메모리 실행 결과는 실제 백엔드·GCS 저장 연동 검증을 대신하지 않습니다.

카카오의 `KAKAO_WEB_EXPERIENCE_URL`은 사용자가 이동할 실제 프론트 경험맵의 HTTPS 주소입니다.

## API 계약·배포 안내

- [현재 AI API 전체 목록·기능](docs/architecture/api-reference.md)

- [이관 후 API·전용 코드 정리 내역](docs/architecture/api-cleanup.md)

- [경험맵 API·SSE 계약](docs/architecture/experience-map-api-spec.md)
- [첨삭·RAG·PDF 추출 계약](docs/architecture/correction-api.md)
- [AI 서버 배포 안내](deploy/main-server/README.md)
