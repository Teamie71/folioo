# AI 작업 안내

> 기준일: 2026-12-23

이 문서는 `apps/ai`에 적용합니다. 설치·환경변수·명령의 상세 설명은 [README](README.md)를 참고하세요.

## 현재 구조

| 경로 | 역할 |
|---|---|
| `app/api/v1/` | FastAPI 라우터 |
| `app/schemas/` | API 요청·응답 스키마 |
| `common/` | LLM·HTTP 클라이언트, DB 연결, checkpointer |
| `features/experience_agent/` | 경험정리 에이전트. 조립은 `assembly.py`, 설정·오류는 `config.py`·`errors.py`, Studio 진입점은 `studio.py` |
| `features/experience_agent/agent/` | 요청 하나의 실행: 실행기·그래프·모델 호출·입력 구성·상태·checkpoint·맵 저장·재시도 규칙 |
| `features/experience_agent/api/` | 웹 API 연결: 티켓 인증·세션/대화 조회·실행 연결·SSE 이벤트 |
| `features/experience_agent/tools/` | 여섯 도구. 도구 하나에 폴더 하나(`<도구>/tool.py`). 한 도구만 쓰는 내부 단계는 그 폴더에 둠 |
| `features/experience_agent/integrations/` | 여러 곳이 쓰는 외부 연동: 메인 서버 저장(`backend.py`·`contracts.py`), 맵·템플릿 읽기(`map/`), 첨부파일(`files/`) |
| `features/experience_agent/storage/` | 세션·대화·요청·파일 추출·카카오 기록의 DB 저장소 |
| `features/experience_agent/channels/kakao/` | 카카오 접수·실행·번호 선택·콜백·완료 통지 |
| `features/correction/` | 기업 분석(RAG)·첨삭 생성 |
| `features/portfolio/pdf_extraction/` | 첨삭용 PDF 추출·구조화 |
| `scripts/experience_agent/` | 로컬 DB·티켓 도구, 로컬 데모 화면(`demo/`) |
| `tests/` | 기능별 테스트. 경험정리 테스트는 서비스 코드와 같은 폴더 구조를 씀 |
| `tests/test_features/test_experience_agent/memory_runtime.py` | 외부 호출 없는 메모리 맵·템플릿·객체 저장소 대역 |
| `docs/architecture/` | 경험맵·첨삭의 핵심 API 계약 |
| `deploy/main-server/` | AI 서버 배포 안내 |

## 경험정리 에이전트 현황

상세 흐름은 [에이전트 README](features/experience_agent/README.md)에 있습니다.

- 여섯 도구(`file_lookup`·`experience_lookup`·`conversation_lookup`·`experience_organize`·`block_edit`·`map_change_lookup`)를 모두 구현했고 `assembly.build_tool_registry`에서 등록합니다.
- 웹 채팅·경험 선택 제출·재시도는 SSE로 실행하고 맵은 메인 서버를 통해 저장합니다. 카카오도 같은 실행기를 쓰며, 접수 뒤 뒤에서 실행하고 45초가 넘으면 안내만 먼저 보냅니다. `KAKAO_WEB_EXPERIENCE_URL`이 없으면 접수하지 않습니다(`400`).
- Studio·웹 채팅·로컬 데모는 같은 `AgentRuntime`을 씁니다. Studio는 맵을 저장하지 않습니다.
- 웹 채팅 첨부는 요청 본문이 아니라 턴 티켓의 `aids`만 인정하고 메인 서버 resolve로 확인합니다.
- 처음 읽는 파일은 시각 추출 비용이 발생하고, 추출 결과는 저장해 재사용합니다.
- 사용자 원문은 실행 전에 저장하고 같은 행에 답변을 채웁니다(`storage/turns.py`).
- 저장 응답이 끊기면 다시 보내지 않고 같은 요청 ID로 저장 여부를 확인합니다(`agent/commit.py`).
- 실행권이 만료된 요청은 상태 조회 때 정리합니다. checkpoint 조회만으로 재실행하거나 실행권을 다시 주지 않습니다.
- checkpointer 서버 초기화는 스키마 조회만 하며 `.setup()`으로 실제 DB를 자동 변경하지 않습니다.
- Studio는 전용 DB 주소와 실행자(`STUDIO_DEVELOPER`)를 명시하고, 입력한 활동이 그 사용자 것인지 DB를 쓰기 전에 확인합니다. 테스트용 개발 활동만 사용합니다.
- 옛 경험정리 엔진·AI 직접 업로드·48시간 기록 삭제·일일 횟수 차감은 제거했습니다. 되살리지 않습니다. 기존 DB 테이블·GCS 원본은 삭제하지 않습니다.

- 현재 호출이 없다는 이유만으로 신규 명세에 필요한 코드를 삭제하지 않습니다. 폐기한 기능 전용 코드와 재사용할 기반을 구분합니다.
- 파일을 옮기면 `langgraph.json`(`studio.py`)·Dockerfile·문자열로 적힌 모듈 경로(`integrations/files/extraction/visual.py`)도 확인합니다.

## 실행과 검사

아래 명령은 저장소 루트에서 실행합니다. 도구 버전은 루트 `mise.toml`, Python 의존성은
`apps/ai/pyproject.toml`과 `uv.lock`으로 관리합니다.

```bash
mise exec -- pnpm run ai:setup
mise exec -- pnpm run ai:dev:external
mise exec -- pnpm run ai:lint
mise exec -- pnpm run ai:format:check
```

로컬 PostgreSQL 도구도 필요하면 `ai:setup:local`·`ai:dev`를 사용합니다.
전체 AI 검사는 별도 테스트 DB 주소를 지정해 실행합니다.

```bash
EXPMAP_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/folioo_ai_test OPENROUTER_API_KEY=ci-dummy-key mise exec -- pnpm run ai:check
```

- `EXPMAP_TEST_DATABASE_URL`은 직접 pytest를 실행할 때도 필수입니다. 로컬 호스트의 이름이 `_test`로 끝나는 DB만 허용합니다.
- 테스트 스키마(`scripts/experience_agent/schema.sql`)는 메인 서버·AI migration을 적용한 구조와 같게 유지합니다. migration을 바꾸면 함께 맞춥니다.
- 테스트는 `.env`와 관계없이 LangSmith 추적을 끕니다.
- 개발·운영 DB를 테스트 DB로 사용하지 마세요. 테스트는 스키마 준비와 데이터 정리를 수행합니다.
- `ai:test`·`ai:check`는 DB 연결 실패를 실패 처리합니다. LLM·외부 HTTP는 테스트 대역을 사용합니다.
- 수동 LLM 테스트는 실제 사용량이 발생하며, 자동 테스트와 별도로 결과를 기록합니다.

## 수정 원칙

- 실제 개발·운영 DB는 조회만 합니다. 변경 SQL은 코드로 준비하고 사용자가 직접 실행합니다. 에이전트가 DDL·데이터 변경·권한 변경 SQL을 실행하거나 자동 적용하지 않습니다.
- 자동 테스트의 DB 쓰기는 개발·운영과 분리한 일회용 테스트 DB에서만 수행합니다.
- Python 3.12 타입 힌트, Ruff 포맷·import 정렬, 한국어 docstring을 사용합니다.
- 기능 코드와 테스트 구조를 맞추고, 삭제한 심볼의 import·라우터·그래프·문서 참조도 확인합니다.
- API 삭제 시 호출 방향을 구분합니다. AI 진입점 제거와 AI → 백엔드 클라이언트 제거는 별개입니다.
- 첨삭 API는 비동기 작업을 접수합니다. `202`만으로 처리·저장 성공을 판단하지 마세요.
- PDF·첨삭 결과 저장에는 백엔드의 사전 상태·저장 항목 준비가 필요합니다.
- 옛 경험맵 테스트 화면·엔진은 제거했습니다. 메모리 대역은 `tests/test_features/test_experience_agent/memory_runtime.py`에만 두며 서비스 코드에서 import하거나 그래프 실행기를 추가하지 않습니다. 기존 add·update용 대역은 새 활동 버전·이동·권한·원자적 저장 및 실제 백엔드·GCS 검증을 대체하지 않습니다.
- `.env`, 인증 키, 사용자 원문·생성 결과를 커밋하거나 로그에 출력하지 마세요.
- `docs/local-migration/`은 Git에서 제외된 개인 검증 공간입니다. 공유할 계약은 추적되는 문서에 기록합니다.

## 파일 설명과 수정 이력

- 파일을 처음 만들 때는 상단에 프로그램 설명·작성자·최초 작성일만 씁니다. 무엇을 하는 파일인지 처음 보는 사람도 알 수 있게 짧고 쉽게 씁니다.
- 이후 기능·계약·구조가 바뀌면 그때 `최근 수정일`과 `수정 이력`을 추가합니다. 첫 작성은 이력에 적지 않습니다.
- 이미 이력이 있으면 지우지 않고 한 줄을 추가합니다. 같은 날짜·수정자·이슈의 변경은 한 줄로 묶습니다.
- 주석·오타·포맷·타입 표기 정리는 이력에 적지 않습니다. 자세한 과정은 Git으로 확인합니다.
- 동작이 바뀌면 프로그램 설명도 함께 고칩니다. 아직 없는 기능이나 앞으로 할 일은 설명에 적지 않습니다.
- 작성 정보의 근거가 없을 때만 `미확인`을 씁니다.
- 함수 설명은 역할이나 주의할 제약을 한 문장으로 씁니다. 이름·코드로 명확한 내용을 길게 반복하지 않습니다.
- 이력을 추가하려고 이번 작업과 관계없는 파일을 일괄 수정하지 않습니다.
- Python은 모듈 docstring, 다른 언어는 해당 주석 형식을 사용합니다.

처음 만들 때:

```python
"""프로그램 설명: 파일이 하는 일 한 줄

필요하면 처리 순서나 주의할 점을 짧게 덧붙인다.

작성자: 이름
최초 작성일: YYYY.MM.DD
"""
```

이후 수정했을 때:

```python
"""프로그램 설명: 파일이 하는 일 한 줄

작성자: 이름
최초 작성일: YYYY.MM.DD
최근 수정일: YYYY.MM.DD

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| YYYY.MM.DD | 이름 | 바뀐 내용 한 줄 [FO-번호] |
"""
```
