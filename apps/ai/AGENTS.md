# AI 작업 안내

수정자: 최진혁

최근 수정일: 2026-12-15

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
|---|---|---|
| 2026-12-15 | 최진혁 | FO-245: 옛 코드 정리·신규 에이전트 구조 준비, 이관·이력 규칙 명시 |
| 2026-10-30 | 최진혁 | AI 이관 후 문서 정리·현행 안내 반영 |

> 기준일: 2026-12-15

이 문서는 `apps/ai`에 적용합니다. 설치·환경변수·명령의 상세 설명은 [README](README.md)를 참고하세요.

## 현재 구조

| 경로 | 역할 |
|---|---|
| `app/api/v1/` | FastAPI 라우터 |
| `app/schemas/` | API 요청·응답 스키마 |
| `common/` | LLM·HTTP 클라이언트, DB 연결, checkpointer |
| `features/experience_agent/` | 신규 에이전트 구조. 현재는 역할·이력만 작성했고 기능·서버 연결은 미구현 |
| `features/experience_map/` | 경험맵 저장소·조회·인증·백엔드 클라이언트·테스트 대역 |
| `features/correction/` | 기업 분석(RAG)·첨삭 생성 |
| `features/portfolio/pdf_extraction/` | 첨삭용 PDF 추출·구조화 |
| `scripts/experience_map/` | 로컬 DB·티켓 도구 |
| `tests/` | 기능별 테스트 |
| `docs/architecture/` | 경험맵·첨삭의 핵심 API 계약 |
| `deploy/main-server/` | AI 서버 배포 안내 |

PPTX 생성 워커와 구형 인터뷰·포트폴리오 생성 API는 제거했습니다.
기존 경험정리 엔진과 파일 추출 경로는 제거했습니다. 신규 실행 API는 새 엔진 연결 전까지 `503`으로 거절합니다.
기존 기록 조회·취소 플래그, 첨삭용 PDF 처리·공통 코드는 유지합니다. DB 테이블·GCS 원본은 삭제하지 않습니다.
옛 AI 직접 업로드·추출 후 원본 삭제·TTL 정리 경로도 제거했습니다. 신규 파일 조회·추출 연동은 후속 개발 범위입니다.
일일 횟수 차감·실패 사용량 복구는 사용하지 않습니다. gap 질문·답변 연결과 요청 실행권처럼 신규 명세에 필요한 기반은 유지합니다.

- 현재 호출이 없다는 이유만으로 신규 명세에 필요한 코드를 삭제하지 않습니다. 폐기한 기능 전용 코드와 재사용할 기반을 구분합니다.
- 새 에이전트 구현은 `features/experience_agent/`에서 진행합니다. 기존 API 참조 전환과 검증이 끝나기 전에는 `experience_map`을 통째로 삭제하지 않습니다.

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

- `EXPMAP_TEST_DATABASE_URL`은 직접 pytest를 실행할 때도 필수입니다.
- 개발·운영 DB를 테스트 DB로 사용하지 마세요. 테스트는 스키마 준비와 데이터 정리를 수행합니다.
- `ai:test`·`ai:check`는 DB 연결 실패를 실패 처리합니다. LLM·외부 HTTP는 테스트 대역을 사용합니다.
- 수동 LLM 테스트는 실제 사용량이 발생하며, 자동 테스트와 별도로 결과를 기록합니다.

## 수정 원칙

- Python 3.12 타입 힌트, Ruff 포맷·import 정렬, 한국어 docstring을 사용합니다.
- 기능 코드와 테스트 구조를 맞추고, 삭제한 심볼의 import·라우터·그래프·문서 참조도 확인합니다.
- API 삭제 시 호출 방향을 구분합니다. AI 진입점 제거와 AI → 백엔드 클라이언트 제거는 별개입니다.
- 첨삭 API는 비동기 작업을 접수합니다. `202`만으로 처리·저장 성공을 판단하지 마세요.
- PDF·첨삭 결과 저장에는 백엔드의 사전 상태·저장 항목 준비가 필요합니다.
- 옛 경험맵 테스트 화면·엔진은 제거했습니다. `test_runtime.py`에는 순수 메모리 맵·템플릿·객체 저장소 대역만 두며 그래프 실행기를 추가하지 않습니다. 메모리 대역은 실제 백엔드·GCS 연동 검증을 대체하지 않습니다.
- `.env`, 인증 키, 사용자 원문·생성 결과를 커밋하거나 로그에 출력하지 마세요.
- `docs/local-migration/`은 Git에서 제외된 개인 검증 공간입니다. 공유할 계약은 추적되는 문서에 기록합니다.

## 파일 설명과 수정 이력

- 새 코드 파일에는 프로그램 설명·작성자·최초 작성일·수정 이력을 파일 상단에 기록합니다.
- Python은 모듈 docstring을 사용합니다. 다른 언어는 해당 언어의 주석 형식을 사용합니다.
- 기존 파일을 수정할 때는 기존 작성자·최초 작성일·수정 이력을 보존하고 변경 내역을 추가합니다.
- 최초 작성자·작성일의 근거가 없으면 `미확인`으로 표시합니다. 이관 커밋 날짜를 실제 최초 작성일로 단정하지 않습니다.
- 작성 정보와 수정 이력은 빈 줄로 구분하고, 수정 이력은 날짜·수정자·수정 내용의 표로 기록합니다. 같은 날 같은 작업은 한 항목으로 묶습니다.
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
