# 경험정리 에이전트 로컬 Dev 데모 화면

작성자: 최진혁

최초 작성일: 2026-12-22

서비스 코드(`features/experience_agent/`)나 배포 이미지(`Dockerfile`)와 분리된 로컬 전용 검증 화면입니다.
별도 엔진을 복제하지 않고 `assembly.build_agent_runtime()`의 동일한 `AgentRuntime`을 호출합니다.

## 사전 준비

`apps/ai/.env`에 기존 Studio와 동일한 개발/로컬 DB 설정이 있어야 합니다.

```env
STUDIO_DATABASE_URL=postgresql://...
STUDIO_CHECKPOINT_DATABASE_URL=postgresql://...
STUDIO_USER_ID=123
STUDIO_ACTIVITY_ID=456
STUDIO_DEVELOPER=your-name
OPENROUTER_API_KEY=...
```

- **실제 저장(commit) 토글**을 켜려면 `MAIN_BACKEND_URL`과 `MAIN_BACKEND_API_KEY`도 함께 설정해야 합니다. 켜면 개발 메인 서버를 통해 실제 경험맵이 바뀝니다.
- **실제 활동 추가**는 드라이런 토글과 관계없이 메인 서버 사용자 로그인 API로 활동을 저장합니다. `DEMO_MAIN_ACCESS_TOKEN`에 테스트 사용자의 액세스 토큰을 서버 환경변수로 설정하면 활성화됩니다. 토큰은 브라우저에 전달하지 않으며, 토큰의 맵과 선택한 User ID의 미분류 그룹이 일치할 때만 실제 활동을 생성합니다. 맵 버전 충돌 시 다시 조회하고, 응답이 유실되면 중복 생성 전에 활동 목록을 확인하세요.
- 기본값은 **드라이런**입니다. 변경안(`state.draft.items`)을 왼쪽 경험맵 트리 위에 Diff로 보여 주고 **경험맵에는 저장하지 않습니다.**
- **파일 첨부**는 활동 추가와 같은 `DEMO_MAIN_ACCESS_TOKEN` 및 `MAIN_BACKEND_API_KEY`가 필요합니다. 파일을 선택하고 전송하면 드라이런에서도 메인 서버와 GCS에 실제 업로드되고 요청에 연결됩니다. 전송된 파일 내용은 모델에 전달될 수 있으므로 테스트 파일을 사용하세요. PDF·PNG·JPG·DOCX·PPTX·TXT·MD를 파일당 100MB, 한 번에 최대 5개까지 지원하며 메시지 없이 파일만 전송할 수도 있습니다. 업로드만 하고 보내지 않은 파일은 서버 정책에 따라 만료됩니다.
- 드라이런에서도 요청·대화 기록은 Studio와 같이 `STUDIO_DATABASE_URL`의 DB에 남습니다. 변경안이 생긴 요청은 `commit_not_connected`(저장 기능 미연결) 실패로 기록되므로 테스트용 사용자·활동으로만 사용하세요.
- 채팅을 보내면 실제 모델을 호출하므로 사용량이 발생합니다.
- 경험 선택을 이어 제출할 때 원문 접근 확인은 로컬 데모에서 항상 통과시킵니다.
- 채팅 연결이 끊기거나 중단을 누르면 실행기에 중단을 요청합니다. 이미 보낸 저장은
  결과를 확인해야 하므로 바로 취소·실패로 단정하지 않습니다. 확인이 필요하면 실행권
  만료 후 한 번 확인하며, 여전히 불명확하면 요청을 진행 중으로 유지합니다. 데모 서버가
  중간에 종료되면 이 백그라운드 확인은 이어지지 않습니다.
- 운영 DB 주소를 절대 넣지 마세요.

## 실행 방법

저장소 루트 또는 `apps/ai`에서 실행합니다.

```bash
cd apps/ai
uv run python -m scripts.experience_agent.demo.server
```

실행 후 브라우저에서 `http://127.0.0.1:8090`을 엽니다. (포트 변경 시 `DEMO_PORT=8091`)

## 화면 구성

- **상단 바**: `User ID` · `활동 목록` 드롭다운 · `Activity ID` 입력 · 드라이런 / 실제 저장(commit) 토글
- **왼쪽 패널 (경험맵 · 활동 상세)**
  - 활동명, `activity_version` / `map_version`, 카테고리별 블록 트리(최대 5단계)
  - 변경안(`draft.items`) 발생 시 `+ 추가(초록)` · `~ 수정(노랑)` · `- 삭제(빨강)` · `⇄ 이동(파랑)` Diff 표시
  - 하단 접기 영역에서 활동 첨부파일 목록 및 읽기 가능 상태 확인
- **오른쪽 패널 (채팅 · 디버그)**
  - 대화 이력 조회, 메시지 전송, 실시간 실행 단계 표시(`STEP_PHRASES`), 요청 중단
  - 파일 선택·선택 취소 후 채팅 전송 시 업로드 및 첨부
  - 복수 경험 후보가 감지되면 체크박스 카드로 선택 제출 / 취소
  - 각 AI 응답 아래 `디버그`를 펼치면 `status` · `phase` · `code` · 도구 호출 내역 · `sources` · `draft` · `commit_result` 확인
