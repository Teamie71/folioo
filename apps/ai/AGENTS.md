# AI 작업 안내

수정자: 최진혁

최근 수정일: 2026-12-21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
|---|---|---|
| 2026-12-21 | 최진혁 | 재시도 스트림 연결 현황 반영 [FO-252] |
| 2026-12-21 | 최진혁 | 웹 채팅·경험 선택 제출 HTTP 스트림 연결 현황 반영 [FO-252] |
| 2026-12-21 | 최진혁 | 도구별 폴더(`tools/<도구>/`) 구조 반영 [FO-252] |
| 2026-12-19 | 최진혁 | 기본 도구에 conversation_lookup 연결 반영 [FO-251] |
| 2026-12-18 | 최진혁 | 기본 도구에 experience_lookup 연결 반영 [FO-250] |
| 2026-12-18 | 최진혁 | 첨부파일 조회(file_lookup)·형식별 추출 연결 현황·파일 처리 모듈 위치·실행기 조립 위치 반영 [FO-248] |
| 2026-12-16 | 최진혁 | 신규 에이전트 이관·저장 계약 반영 [FO-246] |
| 2026-12-16 | 최진혁 | 실제 DB 조회 전용·변경 SQL 사용자 직접 적용 원칙 기록 [FO-247] |
| 2026-12-17 | 최진혁 | LangGraph 실행·도구 등록·Studio 연결(입력 사용자/활동 선택)과 자동 DDL 금지, 테스트 DB 보호 반영 [FO-247] |
| 2026-12-15 | 최진혁 | 인증·기록 저장소 이관 [FO-246] |
| 2026-12-15 | 최진혁 | FO-245: 옛 코드 정리·신규 에이전트 구조 준비, 이관·이력 규칙 명시 |
| 2026-10-30 | 최진혁 | AI 이관 후 문서 정리·현행 안내 반영 |

> 기준일: 2026-12-21

이 문서는 `apps/ai`에 적용합니다. 설치·환경변수·명령의 상세 설명은 [README](README.md)를 참고하세요.

## 현재 구조

| 경로 | 역할 |
|---|---|
| `app/api/v1/` | FastAPI 라우터 |
| `app/schemas/` | API 요청·응답 스키마 |
| `common/` | LLM·HTTP 클라이언트, DB 연결, checkpointer |
| `features/experience_agent/` | 인증·기록·맵/템플릿·백엔드 계약·내부 메인 그래프·여섯 도구 입력/등록·첨부파일 추출/조회(`file_lookup`)·경험 조회(`experience_lookup`)·대화 조회(`conversation_lookup`). 경험 정리(`experience_organize`)·맵 저장·웹 채팅·재시도 HTTP 연결. 나머지 도구·카카오 실행은 후속 |
| `features/experience_agent/tools/` | 도구 하나에 폴더 하나(`<도구>/tool.py`). 한 도구만 쓰는 내부 단계는 그 폴더에, 여러 곳이 쓰는 DB·외부 연동은 `storage/`·`integrations/`에 둠 |
| `features/correction/` | 기업 분석(RAG)·첨삭 생성 |
| `features/portfolio/pdf_extraction/` | 첨삭용 PDF 추출·구조화 |
| `scripts/experience_map/` | 로컬 DB·티켓 도구 |
| `tests/` | 기능별 테스트 |
| `tests/test_features/test_experience_agent/memory_runtime.py` | 외부 호출 없는 메모리 맵·템플릿·객체 저장소 대역 |
| `docs/architecture/` | 경험맵·첨삭의 핵심 API 계약 |
| `deploy/main-server/` | AI 서버 배포 안내 |

PPTX 생성 워커와 구형 인터뷰·포트폴리오 생성 API는 제거했습니다.
기존 경험정리 엔진과 파일 추출 경로는 제거했습니다. 웹 채팅·경험 선택 제출·재시도는 새 실행기로 연결했고(SSE), 카카오 접수는 아직 `503`으로 거절합니다.
기존 기록 조회·취소 플래그, 첨삭용 PDF 처리·공통 코드는 유지합니다. DB 테이블·GCS 원본은 삭제하지 않습니다.
옛 AI 직접 업로드·추출 후 원본 삭제·TTL 정리 경로도 제거했습니다.
신규 파일 조회는 `file_lookup`과 `experience_agent/integrations/files/`로 구현했습니다. 메인 서버 resolve로 받은 원본을 형식별로 추출(TXT·MD 파서, PDF·이미지 시각 추출, DOCX 파서·변환 후 시각 추출, PPTX 변환 후 시각 추출)해 저장하고 재사용합니다.
처음 읽는 파일은 시각 추출 비용이 발생합니다. 상세 흐름은 `features/experience_agent/README.md`의 파일 조회 절을 참고하세요.
일일 횟수 차감·실패 사용량 복구는 사용하지 않습니다. gap 질문·답변 연결과 요청 실행권처럼 신규 명세에 필요한 기반은 유지합니다.
세션·기록 조회와 기존 취소 플래그는 `experience_agent/storage`를 사용합니다.
기존 경험정리 API는 새 `experience_agent/service.py`의 조회·취소 표시·실행 차단을 사용합니다.
웹 채팅 첨부는 요청 본문이 아니라 턴 티켓의 `aids`만 인정하고 메인 서버 resolve로 확인합니다.
`AgentRuntime` 내부 실행은 구현했으며 모델·도구·DB를 주입해 검증합니다. 실행기와 기본 도구(`experience_lookup`·`conversation_lookup`·`file_lookup`)는 `experience_agent/assembly.py`에서 조립하며 Studio와 웹 채팅 HTTP가 사용합니다. 카카오 실행은 아직 503을 유지합니다.
Studio는 `langgraph.json`·`studio.py`에서 동일한 `AgentRuntime`으로 실제 활동 조회·최근 대화 1턴·대화 저장을 실행합니다.
Studio 전용 DB 주소와 실행자(`STUDIO_DEVELOPER`)를 명시하고, 테스트 사용자·활동은 화면 입력 또는 `.env` 기본값으로 정하며 서비스 전역 연결을 바꾸거나 실행권 검사를 생략하지 않습니다.
입력한 활동이 그 사용자 것인지 DB를 쓰기 전에 확인합니다. Studio 실행이 취소되면 그 실행이 확보한 요청만 실패로 정리합니다. 만료 요청 자동 정리·실행 인수는 하지 않습니다.
사용자가 수동 실행할 테스트용 개발 활동을 사용하고, 자동 검증은 반드시 일회용 DB에서 수행합니다.
카카오 API·초기화는 `experience_agent/channels/kakao`·`storage/kakao.py`를 사용합니다.
콜백 전송·완료 통지 기반은 이관하되 새 실행·복구 루프는 시작하지 않습니다.
옛 48시간 기록 삭제 함수는 가져오지 않으며, dev 채널 생성·Test URL·실제 연결 설정은 추후 진행합니다.
맵 읽기·트리 변환은 `experience_agent/integrations`를 사용합니다. 기존 전체 조회를 유지하고,
신규 현재 활동 조회는 활동 버전·전체 맵 버전·내용을 같은 읽기 시점으로 제공합니다.
템플릿 조회·캐시도 `experience_agent/integrations/templates.py`를 사용합니다.
메인 프롬프트·모델 호출은 내부 실행기에 연결했습니다. 템플릿을 사용하는 경험 정리 도구의 실제 기능은 후속 구현입니다.
기존 commit·결과 조회와 호환 자료형은 `integrations/backend.py`·`contracts.py`를 사용합니다.
활동 버전·이동·배치·명시적 요청 근거의 전송과 구조화 오류 해석을 반영했습니다.
기존 API 결과에 선택적 활동 버전·move 결과를 추가하며 과거 결과의 누락값은 생성하지 않습니다.
현재 요청의 원문 인용 대조와 DB 기준 활동 버전 기록은 연결했습니다. 맵 구조·숫자 검사와 메인 서버 저장(commit)·웹 채팅 HTTP 실행을 연결했습니다.
옛 완료 후 대화 저장·자동 재시도·일괄 만료 실패 처리는 가져오지 않습니다.
원문 선저장·동일 행 답변 갱신·요청 활동 버전 기록은 `storage/turns.py`로 구현했습니다.
현재 활동 내용·두 버전의 일관된 조회와 내부 그래프 실행은 구현했습니다. HTTP 연결·독립 중단·commit·결과 확인 후 복구는 후속입니다.
`state.py`·`checkpoint.py`는 요청별 상태·복구 검사를 구현했습니다. 조회만으로 재실행하거나 실행권을 재발급하지 않습니다.
checkpointer 서버 초기화는 스키마 조회만 하며 `.setup()`으로 실제 DB를 자동 변경하지 않습니다.

- 현재 호출이 없다는 이유만으로 신규 명세에 필요한 코드를 삭제하지 않습니다. 폐기한 기능 전용 코드와 재사용할 기반을 구분합니다.
- 새 에이전트 구현은 `features/experience_agent/`에서 진행합니다. 기존 API·초기화·테스트 참조 전환 후 옛 기능 패키지는 제거했습니다. Docker 이미지도 신규 패키지를 복사합니다.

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
- 테스트 스키마(`scripts/experience_map/schema.sql`)는 메인 서버·AI migration을 적용한 구조와 같게 유지합니다. migration을 바꾸면 함께 맞춥니다.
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

- 파일 상단에 프로그램 설명·작성자·최초 작성일·수정 이력을 둡니다. Python은 모듈 docstring, 다른 언어는 해당 주석 형식을 사용합니다.
- 기존 작성 정보·이력은 보존합니다. 근거가 없을 때만 `미확인`을 쓰며 이관 날짜를 최초 작성일로 대신하지 않습니다.
- 작성 정보와 이력은 빈 줄로 구분합니다. 이력은 날짜·수정자·내용 표를 쓰고 같은 날짜·수정자·이슈의 이관은 한 줄로 묶습니다.
- 기능·계약·구조 변경만 짧게 기록합니다. 작성 정보 복원·주석·타입 표기 정리는 별도 행을 추가하지 않고 상세 과정은 Git 이력으로 확인합니다.
- 함수 설명은 역할이나 주의할 제약을 한 문장으로 씁니다. 이름·코드로 명확한 내용을 길게 반복하지 않습니다.
- 이력을 추가하려고 이번 작업과 관계없는 파일을 일괄 수정하지 않습니다.

```python
"""프로그램 설명: 파일의 역할

작성자: 최진혁
최초 작성일: YYYY.MM.DD
최근 수정일: YYYY.MM.DD

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| YYYY.MM.DD | 최진혁 | 변경 내용 |
"""
```
