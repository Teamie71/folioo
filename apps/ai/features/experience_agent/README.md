# 신규 경험정리 에이전트

작성자: 최진혁

최초 작성일: 2026-12-15

최근 수정일: 2026-12-21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026-12-16 | 최진혁 | 신규 에이전트 이관·저장 계약 반영 [FO-246] |
| 2026-12-16 | 최진혁 | Context 구성·요청과 대화의 원자적 저장 추가 [FO-247] |
| 2026-12-17 | 최진혁 | 요청 저장·메인 그래프·도구 등록·Studio 연결(개발자 태그·중단 정리·입력 사용자/활동 선택)과 모델 방침 반영·Studio checkpoint 초기화 대상 안내 [FO-247] |
| 2026-12-18 | 최진혁 | 첨부파일 추출·읽기·검색과 file_lookup 연결, 활동 첨부 목록·Context 예산·검색 조각 안내·PPTX 숨긴 슬라이드·발표자 노트·파일 처리 모듈 integrations/files 정리·실행기 조립 공통화 반영 [FO-248] |
| 2026-12-18 | 최진혁 | 경험정리 조회(experience_lookup) 기본 도구 연결 반영 [FO-250] |
| 2026-12-19 | 최진혁 | 대화 조회(conversation_lookup) 기본 도구 연결·대화 조회 저장소 반영 [FO-251] |
| 2026-12-21 | 최진혁 | tools를 도구별 폴더로 정리, 경험 정리 내부 단계 파일 구성 반영 [FO-252] |
| 2026-12-21 | 최진혁 | 선택 경험별 원문 묶음·원문 부족 시 추가 조회 후 재계획 반영 [FO-252] |
| 2026-12-21 | 최진혁 | 경험 정리 2단계 계획·맵 구조 검사·숫자 검사·변경안 합치기 반영 [FO-252] |
| 2026-12-21 | 최진혁 | 변경안 메인 서버 저장·응답 유실 확인·복구 확인 연결 [FO-252] |
| 2026-12-21 | 최진혁 | experience_organize 핸들러(후보 추출→선택 대기·바로 정리) 기본 도구 등록 [FO-252] |
| 2026-12-21 | 최진혁 | 경험 선택 제출 뒤 실행 이어가기(`AgentRuntime.submit_selection`) [FO-252] |
| 2026-12-21 | 최진혁 | 채팅·선택 제출 이벤트 변환, 단계 진행 알림, 상태 조회 전 만료 요청 정리·대기 중 선택, 메인 서버 저장 연결 [FO-252] |
| 2026-12-21 | 최진혁 | 선택 시간 만료 시 모든 경험 자동 선택·백그라운드 정리, 선택 결과 기록·조회, 안내 문구 표기 [FO-252] |
| 2026-12-21 | 최진혁 | 웹 채팅 스트림 실행 연결(티켓 첨부)·경험 선택 제출 스트림 추가, 재시도·카카오 접수는 계속 503 [FO-252] |
| 2026-12-21 | 최진혁 | 화면설계서 반영: 선택 대기 5분·대기 중 중지 시 바로 종료·첨부 1건 100MB 제한 [FO-252] |
| 2026-12-21 | 최진혁 | 처리 실패 첨부 기록·종료 이벤트·대화 기록 표시 [FO-252] |
| 2026-12-21 | 최진혁 | 재시도 스트림 실행(24시간·마지막 요청·저장 기록 먼저 확인) [FO-252] |
| 2026-12-21 | 최진혁 | 파일 ID로 파일 전체를 읽어 경험 후보 선택, 빈 칸 채우기·기존 묶음은 같은 업무만·단위 숫자 검사, 정리 모델 연결 상태 반영 [FO-252] |
| 2026-12-15 | 최진혁 | 인증·기록 저장소 이관 [FO-246] |
| 2026-12-15 | 최진혁 | FO-245: 새 폴더 구조와 파일별 역할 준비 |

## 현재 상태

**기존 조회·연동 기반 이관을 완료했습니다.** `auth.py`는 기존 티켓 검증과 분당 요청
보호를, `config.py`·`errors.py`는 기존 설정·오류 응답 계약을 유지합니다.
기존 API·미들웨어·초기화도 이 세 모듈을 사용합니다. 대응하는 옛 모듈과 테스트 경로는
새 위치로 옮겼습니다. 환경변수명·기존 API 경로·응답 형식은 유지합니다.

`storage/`에는 세션·대화 조회·요청 저장소와 연결부를 이관했습니다.
API와 서버 초기화가 이 저장소를 사용하고, 공통 DB 연결·기존 테이블·기록은 유지합니다.
옛 자동 재시도·일괄 만료 실패·완료 후 대화 저장 함수는 가져오지 않았습니다.
원문 선저장·동일 행 답변 갱신·요청 활동 버전 기록은 `storage/turns.py`로 연결했습니다.
내부 실행기는 원문 접수·그래프·답변·맵 저장을 연결하고, 웹 채팅·경험 선택 제출·재시도 HTTP 스트림이 이 실행기를 씁니다(FO-252). 카카오 접수는 아직 503입니다.

기존 맵 조회·트리 변환은 `integrations/map_reader.py`·`map_context.py`로 이관했습니다.
기존 전체 맵 조회·별칭 계약은 유지합니다. 신규 `get_activity_snapshot()`은 현재 활동의 내용과
두 버전을 읽기 전용 repeatable-read로 조회합니다. 경험정리 조회 도구의 검색·읽기 핸들러는 후속 구현입니다.
템플릿 자료형·조회·캐시는 `integrations/templates.py`로 이관했습니다.
기존 HTTP 경로·1시간 캐시·동시 조회 제어·응답 검증을 유지합니다.
LLM에 템플릿을 제공해 변경안을 작성하는 기능은 후속 구현입니다.
기존 commit·결과 조회는 `integrations/backend.py`, 요청·결과 호환 자료형은
`integrations/contracts.py`로 이관했습니다. 활동 버전·이동·배치·명시적 요청 근거를
전송하고 구조화 오류를 해석합니다. 기존 API에는 선택적 활동 버전 필드와 move 결과를
추가하며, 과거 결과에 없던 활동 버전은 생성하지 않고 응답에서도 생략합니다.
세션 생성·상태/대화 조회·기존 취소 표시와 실행 차단은 새 `service.py`로 이관했고,
기존 경험정리 API가 이 서비스를 사용합니다. 주소·응답·권한·페이지 조회 동작을 유지합니다.
카카오는 `channels/kakao/`로, DB 저장소는 `storage/kakao.py`, 메인 서버 완료 통지는
`integrations/kakao_notify.py`로 이관했습니다. API·서버 초기화도 새 경로를 사용합니다.
현재 카카오 서비스는 기존 상태 조회·503 접수 차단만 연결하며 실행·복구 루프는 시작하지 않습니다.
옛 미사용 48시간 기록 삭제 함수·설정은 이관하지 않으며 기존 DB 기록은 유지합니다.
메모리 맵·템플릿·객체 저장소 대역과 대응 테스트는 `tests/test_features/test_experience_agent/`로 옮겼습니다.
옛 기능 패키지는 제거했으며 Docker 이미지도 신규 패키지를 복사합니다.
메인 에이전트·도구 호출·내부 실행 흐름은 구현했습니다. 여섯 도구의 실제 기능 핸들러는 아직 연결하지 않았습니다.
`context.py`의 입력 구성과 `prompts.py`의 고정 지침은 구현했습니다.
`state.py`의 상태 형식과 `checkpoint.py`의 복구 검사는 구현했습니다.
현재 채팅 API는 아직 접수하지 않습니다. 도구·commit 검증·중단/복구 계약을 완성한 뒤 HTTP/SSE에 연결합니다.

## 파일과 폴더의 역할

| 위치 | 역할 |
| --- | --- |
| `agent.py` | 요청과 도구 결과를 보고 다음 행동 선택 |
| `graph.py` | 모델/도구 호출 기록·반복·사용자 응답 대기·최종 답변·저장 요청 기록 후 저장 경로 |
| `commit.py` | 변경안→저장 요청 변환(내부 필드 제거)·한 번 전송·충돌/거절 중단·응답 유실 시 저장 여부 확인 |
| `runtime.py` | 내부 실행 접수·맵/Context 조회·실행권 갱신·취소 검사·같은 대화 행 종료 |
| `context.py` | 직전 1턴 조회·유효한 작업 선택·역할별 입력 구성·도구 결과 연결·입력량 검사 |
| `prompts.py` | 메인 에이전트의 고정 서비스 규칙과 도구 선택 지침 |
| `state.py` | 신규 LangGraph 실행 상태 형식 정의 |
| `checkpoint.py` | 요청별 thread 구성·최신 checkpoint 조회·현재 DB 기준 복구 조건 검사 |
| `drafts.py` | 저장 전 변경안 읽기·교체·제외 |
| `auth.py` | 이관 완료: 티켓 서명·만료·세션·scope 검증 기반과 분당 요청 보호 |
| `config.py` | 기존 환경변수·티켓 키·블록 제약과 메인 모델·Context 설정 |
| `errors.py` | 이관 완료: 기존 인증·조회·저장 오류, 턴 첨부 조회 오류, 재시도 거절(409·410), 카카오용 임시 503 응답 형식 |
| `service.py` | 세션·대화·요청 조회와 취소 표시, 채팅 입력 구성(티켓 첨부 조회)·채팅·선택 제출·재시도 실행, 처리 실패 첨부 기록 |
| `retry_policy.py` | 재시도 가능한 실패 원인과 재시도 기간(24시간) |
| `storage/` | 세션·gap·요청·대화 조회 및 원문 선저장·종료의 트랜잭션 관리 |
| `integrations/` | 맵·템플릿 조회와 새 저장 계약 전송·결과 조회·구조화 오류 처리 |
| `integrations/files/` | 첨부 resolve·다운로드·활동 첨부 목록·추출 재사용·읽기/검색·조각 요약(FO-248). 형식별 추출은 `files/extraction/` |
| `channels/kakao/` | 요청·응답 형식·설정·기존 상태 조회·콜백 전송 이관. 신규 실행·실제 채널 연결은 후속 작업 |
| `tools/` | 여섯 도구의 등록부(`__init__.py`)·공통 형식(`contracts.py`)과 도구별 폴더. 한 도구만 쓰는 코드는 그 도구 폴더에 둠. `ToolRegistry()` 자체는 비어 있음 |
| `assembly.py` | 실행기 조립과 기본 도구 등록(`experience_lookup`·`conversation_lookup`·`file_lookup`). Studio와 HTTP 실행(`service._default_runtime`)이 사용 |

## 여섯 도구

도구 하나가 `tools/` 아래 폴더 하나입니다. 각 폴더의 `tool.py`가 입력 스키마와 핸들러를 담고,
그 도구만 쓰는 내부 단계도 같은 폴더에 둡니다. 여러 곳이 함께 쓰는 DB 저장소·외부 연동은
`storage/`·`integrations/`에 둡니다.

| 폴더 | 담당 기능 |
| --- | --- |
| `experience_lookup/` | 경험 검색·활동/블록 읽기. FO-250에서 실제 핸들러 연결 |
| `conversation_lookup/` | 과거 사용자 발언 검색(현재·지정·전체 활동)·앞뒤 턴 구간 읽기. FO-251에서 실제 핸들러 연결 |
| `file_lookup/` | 첨부 찾기·원문 읽기/검색. FO-248에서 실제 핸들러 연결(`assembly.build_tool_registry`) |
| `experience_organize/` | 정리 지시·원문 근거 참조로 후보 추출→선택 대기(2개 이상)·바로 정리(1개)·변경안 작성. 기본 도구에 등록 |
| `block_edit/` | 수정·삭제·이동·활동명/카테고리·변경안 보정 입력 스키마 |
| `map_change_lookup/` | 반영 이력·지정 요청 저장 결과 입력 스키마 |

`experience_organize/` 내부 구성 — FO-244 주요 함수 기준

| 파일 | 역할 |
| --- | --- |
| `tool.py` | 도구 입력 스키마 |
| `handler.py` | 도구 핸들러. 일반 원문은 후보 추출 후 2개 이상이면 선택 대기, 1개면 바로 정리, 선택 원문은 변경안 작성. source_refs의 파일 ID는 파일 전체 원문으로 바꿔 씀 |
| `file_sources.py` | 파일 ID의 저장된 추출 텍스트 전체를 쪽 단위 원문으로 불러옴(추출 대기·읽지 못한 쪽·글자 한도). 사용자가 파일 이름을 말하면 그 파일 우선 |
| `contracts.py` | 후보·선택·변경안 내부 계약 |
| `candidates.py` | 원문 기반 경험 후보 추출·인용 위치 검증 (`extract_experience_candidates`) |
| `selection.py`·`selection_public.py` | 복수 선택 대기 준비·프론트 공개 이벤트 형식 (`request_experience_selection`) |
| `selection_waiting.py` | 선택 대기 조회·제출 검증·실행권 확보 (`resume_experience_selection`) |
| `evidence.py`·`context.py`·`file_context.py` | 선택 인용 원문·주변 원문·이웃 쪽 추가 조회 (`resume_experience_selection`) |
| `bundle.py` | 선택 경험별 인용(확인된 근거)·주변 원문(소속 미확인)·이어 읽을 위치 묶음 (`resume_experience_selection`) |
| `selection_resume.py` | 선택 제출 뒤 checkpoint 변경: 원문 묶음 추가·선택 대기 종료·선택 원문 정리 호출 기록, 겹침 후보 계산 |
| `planning.py` | 경험별 원문을 계획 모델에 전달·원문 부족 시 이웃 쪽 추가 조회 후 재계획·변경안 검증 (`plan_experience_changes`) |
| `planner.py` | 사실 나누기→변경안 쓰기 2단계 모델 호출, 별칭→실제 ID 변환, 확인 범위·미처리 정리. 빈 칸·빈 템플릿 묶음은 채우고, 내용 있는 기존 앵커는 1단계가 같은 업무라고 한 경험만 붙임 (`assign_experience_facts`·`write_change_items`) |
| `map_policy.py` | 기존 블록 칸을 작성 가이드 문구로 판별, 카테고리·앵커·하위 템플릿 구조와 활동 버전 검사 (`validate_plan_batch`) |
| `fact_guard.py` | 다듬은 문장에 원문에 없는 숫자·영문 이름, 원문과 다른 단위의 숫자(3명→3개월)가 있으면 거절 (`validate_plan_batch`) |
| `reconcile.py` | 같은 블록 수정은 최신 작업으로 교체, 같은 추가는 근거만 합침 (`reconcile_experience_plan`) |

## 기록 저장소

| 파일 | 구현한 역할 |
| --- | --- |
| `storage/__init__.py` | 공통 풀을 저장소에 주입. `.sessions`·`.messages`·`.requests`·`.turns`로 접근 |
| `storage/models.py` | 기존 세션·요청·메시지 행 변환. 기존 취소 표시도 조회 |
| `storage/sessions.py` | 활동별 세션 생성·소유권 조회·보완 질문 저장 |
| `storage/messages.py` | 대화·직전 1턴 조회와 트랜잭션 내부의 원문 선저장·답변 갱신 |
| `storage/conversations.py` | conversation_lookup용 읽기 전용 조회. 맵에 남은 본인 활동의 대화방만 검색·앞뒤 턴 읽기 |
| `storage/requests.py` | 중복 요청 판정·세션 소속·실행권·취소 표시·완료/실패 저장 |
| `storage/turns.py` | 요청 확보+원문 저장, 요청 종료+답변 갱신을 각각 한 트랜잭션으로 처리 |
| `storage/kakao.py` | 기존 카카오 턴 조회·기록·전달 상태 기반. 실행 관련 함수는 새 정책 검증 후 연결 |

요청 완료는 유효한 소유 토큰·미만료 실행권·취소되지 않은 상태에서만 허용합니다.
새 요청은 이전 실패 기록을 임의로 바꾸지 않으며, 시간 경과만으로 실패시키지 않습니다.
실패 저장 시 원인 코드로 재시도 허용을 정합니다(`retry_policy.py`). 허용하면 `retry_expires_at`=실패 시각+24시간입니다.
실행권 갱신의 취소 감지는 기존 보조 수단입니다. 즉시 중단 통지와 공유 취소 기록은 별도 구현합니다.

## 구현할 전체 흐름

```text
API 접수·인증 → 요청 확보·원문 선저장 → Context 구성 → 메인 에이전트 판단
    → 필요한 도구 호출 → 변경안 관리 → 검증·취소 확인
    → 메인 서버에 저장 요청 → 실제 결과 기록·안내
```

조회·안내만 필요한 요청은 변경안 작성과 저장을 생략합니다.
실제 맵 쓰기는 메인 서버가 담당합니다.

### 맵 저장 — FO-252

- 최종 답변 뒤 변경안이 있으면 저장 요청을 먼저 checkpoint에 남기고(`commit_pending`) 한 번만 전송합니다.
  근거(`source_refs`)·후보(`candidate_ids`) 등 저장 형식에 없는 필드는 보내지 않습니다.
- 성공하면 실제 저장 결과(버전·되돌리기 정보)로 요청을 완료합니다. 사전 승인 없이 저장하고 되돌리기가 안전장치입니다.
- 응답 유실·시간 초과·응답 형식 오류는 같은 request_id의 저장 여부를 조회합니다. 저장됐으면 완료, 아니면 재시도 가능한 실패입니다.
  조회도 실패하면 요청을 `running`으로 두고(`commit_check_required`), 복구 시 저장을 다시 보내지 않고 결과만 확인합니다.
- 활동·맵 버전 충돌(`commit_conflict`)과 저장 조건 거절(`commit_rejected`)은 자동 재구성 없이 다시 요청하도록 안내합니다.
- `committer`가 없으면(Studio·기본 조립) 변경안을 저장하지 않고 `commit_not_connected`로 멈춥니다.
- 실행권이 만료된 요청은 상태 조회(`GET /state`·`GET /requests/{rid}`) 전에 `AgentRuntime.settle_expired`로 정리합니다(아래 참고).

### 경험 선택 제출 — FO-252

`AgentRuntime.submit_selection(turn, SelectionSubmission, verify_sources=...)`이 선택 대기 요청을 이어 실행합니다.
화면에 선택을 보여줄 때 `load_waiting_selection()`이 제시 기록을 남기며, 제출은 그 선택만 받습니다.

1. 고른 경험이 고르지 않은 경험과 같은 문장을 쓰면 확보 전에 `selection_overlap`과 함께 골라야 할 후보(`detail.candidate_ids`)를 돌려줍니다.
2. `claim_waiting_selection()`으로 실행권을 확보합니다. 만료·중복 제출·바뀐 checkpoint는 `selection_unavailable`입니다.
3. 경험별 원문 묶음을 만들고 선택 대기를 끝낸 뒤, 고른 경험의 인용으로 `experience_organize` 호출을 checkpoint에 남깁니다(모델 호출 없이 서버가 원문 범위를 정함).
4. 이어서 도구 실행 → 결과 안내 답변 → 저장까지 기존 그래프로 진행합니다.

원문 묶음 기록(담지 못한 주변 원문·읽지 못한 쪽)은 경험별 첫 인용에 남아 계획 단계로 전달됩니다.

### 화면 이벤트·상태 조회 — FO-252

`ExperienceMapService.run_chat`·`submit_selection`이 실행하며 이벤트를 순서대로 넘깁니다(SSE 연결은 HTTP 계층).

| 상황 | 이벤트 |
| --- | --- |
| 정리·저장 | `processing_started` → `node_status`* → `commit_result` → `message_complete` → `processing_complete(completed)` |
| 저장 없는 답변 | `processing_started` → `node_status`* → `message_complete` → `processing_complete(completed)` |
| 선택 대기 | … → `experience_selection_required` → `processing_complete(running)` |
| 실패 | … → `error` → `processing_complete(failed)` |
| 거절(겹침·중복 제출 등) | … → `error`(`details`에 추가 정보) → `processing_complete(running)` |

`node_status.node`는 새 단계 이름입니다: `agent`(요청 판단)·`conversation_lookup`·`experience_lookup`·`file_lookup`·`experience_organize`·`commit`. 문구는 `progress.py`에 있습니다.

상태 조회는 진행 중 요청의 실행권이 만료됐으면 먼저 정리합니다.

- 선택·질문 대기 중이고 기한이 남음 → 그대로 두고 응답의 `selection`으로 선택을 다시 보여줌(제시 기록도 남김)
- 저장 요청을 보냈을 수 있음 → 메인 서버에 저장 여부 확인 후 완료·실패. 확인 실패·취소 표시면 열어 둠
- 선택 시간(5분, 화면설계서 10-5) 지남 → 모든 경험을 고른 것으로 보고 정리·저장까지 이어 실행(디자인: "대기 시간이 만료되어 파일 내의 모든 경험이 선택되었어요.")
- 질문 답변 기한 지남 → `input_expired` 실패, 그 밖의 중단 → `execution_interrupted` 실패

정리는 최대 3초 기다립니다. 시간 만료 정리처럼 길면 응답은 `running`으로 돌려주고 백그라운드에서 계속합니다(화면은 상태를 다시 조회).

선택이 끝나면(직접 고름·시간 만료) 요청 행 `input_meta.selection_result`에 후보 전체(ID·한 줄 요약)·고른 ID·`auto_selected`를 남깁니다. 원문은 넣지 않습니다. 요청 상태 조회의 `selection_result`와 대화 기록 `messages[].selection`으로 돌려주며, 화면의 "선택된 경험 ⌄" 목록(고름 ⊙·안 고름 −)과 시간 만료 안내에 씁니다.

세션에는 진행 중 요청이 하나뿐이므로 새 채팅은 시작 전에 선택 대기 중이던 요청을 `selection_abandoned`로 닫고(시간이 지났어도 닫음, 대기 중 실행권 만료 시 먼저 확보), 그 밖의 멈춘 요청은 같은 규칙으로 정리합니다. 그사이 선택이 제출됐거나 시간 만료 정리가 시작됐으면 닫지 않습니다(실행권 비교).

### HTTP 스트림 — FO-252

| 경로 | 티켓 | 본문 |
| --- | --- | --- |
| `POST /sessions/{sid}/chat/stream` | turn(`rid`=요청 ID, `aids`=첨부 ID) | multipart `request` part JSON(`user_message`·`view`). `files` part는 422 |
| `POST /sessions/{sid}/requests/{rid}/selection/stream` | turn·read | JSON `{selection_id, candidate_ids}` |
| `POST /sessions/{sid}/retry/stream` | turn(`rid`=실패한 요청 ID) | 없음(저장된 원문·첨부 사용) |

- 스트림을 열기 전 오류는 JSON입니다: 인증·세션, 입력 형식, 첨부(`attachment_unavailable` 422·`attachment_resolve_failed` 503), 같은 요청 ID의 다른 입력(`idempotency_key_reused` 409), 선택 제출의 없는 요청(404).
- 첨부는 티켓 `aids` 순서대로 메인 서버 resolve로 파일명·형식을 확인합니다. 하나라도 실패하면 접수하지 않습니다. 다운로드 URL은 저장하지 않습니다.
- 실행은 별도 작업으로 돌려 화면 연결이 끊겨도 끝까지 진행합니다. 화면은 상태 조회로 결과를 복구합니다. 이벤트가 없으면 15초마다 `ping`을 보냅니다.
- 실행 중 예외는 `error` → `processing_complete(failed)`로 바꿉니다. 내부 오류 내용은 내보내지 않습니다.
- 같은 세션의 다른 요청이 실행 중이면 이 요청은 접수하지 않고 `session_busy` → `processing_complete(failed)`로 끝냅니다(같은 요청이 실행 중이면 `request_in_progress` → `running`).
- 첨부는 1건당 100MB까지입니다(`ATTACHMENT_MAX_BYTES`). 넘으면 접수 전 422 `attachment_too_large`, 이전 턴의 큰 파일은 `file_lookup`에서 `file_too_large`로 읽지 않습니다.
- 선택 대기 중 중지(`cancel`)는 실행 중인 작업이 없으므로 그 자리에서 요청을 `cancelled`로 닫아 편집 제한을 풉니다.
- 첨부 조회 실패는 메인 서버 복구 지침을 따릅니다: `retry`(저장소 일시 오류)는 503 `attachment_resolve_failed`, `stop`(삭제·만료·연결 없음)은 422 `attachment_unavailable`.
- 재시도는 세션의 마지막 요청이고, 재시도 가능한 실패이며, 기간이 남았을 때만 받습니다(아니면 409 `retry_not_allowed`·410 `retry_expired` JSON). 같은 요청·대화 행을 다시 `running`으로 확보하고(동시 재시도는 하나만) 이전 오류·파일 실패·선택 기록을 지웁니다. 메인 서버 저장 기록이 있으면 재실행 없이 완료, 확인 실패면 `commit_check_failed`(다시 재시도 가능), 없으면 checkpoint를 지우고 처음부터 실행합니다.
- 실행 중 읽지 못한 첨부(다운로드·추출 실패·읽을 글자 없음, 나중에 같은 실행에서 읽으면 제외)는 실행별로 모아 이 요청의 첨부만 `input_meta.failed_attachment_ids`에 남기고, `processing_complete.failed_attachment_ids`와 대화 기록 첨부의 `failed`로 알립니다.
- `context_experience_id`는 받지만 아직 실행에 쓰지 않습니다.

서버 안내 문구는 디자인 표기("~해 주세요")를 따릅니다. 화면 고정 문구(선택 카드 제목, 실패·중지 안내, 토스트)는 프론트가 `code`로 정합니다.

기본 실행기는 메인 서버 저장(`ExperienceMapMainClient`)까지 연결합니다. Studio 조립은 저장 없이 그대로입니다.
선택 원문 접근 재확인은 하지 않습니다(서버가 이 요청 범위에서 모은 checkpoint 원문). 첨부 삭제 뒤 제출을 막으려면 `service._checkpoint_sources_available`에서 확인합니다.

## Context 구성 — FO-247

`load_recent_turns()` → `build_agent_context()` → 모델 호출 → `update_agent_context()` 순서로 연결합니다.
입력 구성 자체는 LLM을 호출하지 않습니다.

- **직전 1턴:** 선저장된 현재 메시지의 사용자·세션·활동·요청 연결을 확인한 뒤, 그 이전 종료 메시지 한 행(사용자 원문 + AI 답변들)만 조회합니다. 같은 요청 ID는 제외하며 첫 요청은 빈 목록입니다. 조회 결과에 소유 범위를 함께 보관하고 입력 구성 시에도 재검사합니다.
- **현재 입력:** 고정 지침은 SystemMessage, 활동·진행 상태는 데이터 메시지, 직전 사용자·AI와 현재 요청은 각각의 역할로 전달합니다. 첨부는 ID·파일명·형식만 전달하며 파일 본문·다운로드 URL은 넣지 않습니다. `file_lookup`이 켜져 있으면 서버가 조회한 활동 첨부 목록(최근 20개, `activity_files`)도 실행 정보에 넣습니다.
- **진행 상태:** `load_active_work()`는 소속·활동 버전·만료를 검사합니다. `load_turn_checkpoint()`가 복구한 유효한 상태를 `active_work`로 반환하며, 과거 요청의 변경안은 제외합니다. 실제 모델 입력 연결은 실행 계층에서 수행합니다.
- **도구 결과:** 호출 ID와 결과를 일대일로 연결하고, 누락·중복·이름 불일치·이전 호출 ID 재사용은 거절합니다. 과거 AI 답변은 사실 근거로 사용하지 않습니다.
- **입력량:** 실행 계층이 모델에 맞는 토큰 계산기와 모델 한도·출력 예약량·도구 스키마 예약량을 전달합니다. 원문을 자르거나 직전 대화를 몰래 생략하지 않으며 초과 시 `ContextBudgetExceededError`를 반환합니다. 범위 조정·안내는 실행 계층에서 처리합니다.

예: 직전 사용자 “처리 시간을 30% 줄였어” / AI “어디에 추가할까요?”와 현재 요청 “이 활동에 추가해줘”를 함께 전달합니다. 더 오래된 대화는 조회 도구로 가져옵니다.

## 요청·대화 저장 — FO-247

| 호출 | 처리 |
| --- | --- |
| `repository.turns.begin_turn(TurnInput)` | 소유 세션 잠금 → 요청 확보 → `running` 원문 저장·정수 메시지 ID 반환. 실패하면 모두 롤백 |
| `repository.requests.set_base_versions(...)` | 서버에서 읽은 전체 맵·활동 버전 기록. 버전 자체를 증가시키지 않음 |
| `repository.turns.complete_turn(...)` | 실제 저장 결과 또는 직접 답변을 같은 메시지 행에 기록하고 요청도 완료 |
| `repository.turns.fail_turn(...)` | 실패·중단 안내를 같은 행에 기록하고 요청도 실패 처리. 원문·첨부 유지 |

- 인증값과 첨부 연결은 서버가 확인해 `TurnInput`에 전달합니다. 원문은 길이 제한 없이 보존하고 첨부는 최대 5개·중복 ID 불가이며 입력 순서를 유지합니다.
- `CLAIMED`일 때만 실행합니다. 동일 ID·동일 원문의 실행 중 요청은 `SESSION_BUSY`, 완료 요청은 `REPLAY`, 실패 요청은 `RETRY_REQUIRED`이며 재실행하지 않습니다. 같은 ID의 다른 소속·내용·첨부 순서는 거절합니다. 새 요청 ID의 같은 문장은 새 턴입니다.
- 실행권 토큰·실제 현재 시각의 유효 기한·취소 상태를 검사합니다. 중단은 기존 요청 계약에 맞춰 `failed` + `error.code=cancelled`로 기록합니다. 활동 삭제로 기록이 사라지면 재생성하지 않습니다.
- 백엔드 성공 응답의 두 버전을 기록합니다. 다른 활동 변경에 따른 전체 맵 버전 차이만으로 완료를 거절하지 않습니다. 저장 응답 유실·실제 저장 결과 확인은 후속 복구 계층에서 처리합니다.
- 과거 요청에 메시지가 없으면 재전송 본문으로 원문을 새로 만들지 않습니다. 과거 결과 조회는 유지합니다.

**DB 적용 순서:** 두 요청 활동 버전 컬럼은 메인 서버의 `20261210120000_add_activity_version_schema.sql`에 포함되어 있으며, 2026-12-16 `folioo-dev`에서 존재를 확인했습니다. AI의 `app/db/migrations/20261216_experience_map_turn_messages.sql`은 사용자가 직접 적용합니다. 에이전트는 실제 DB를 조회만 합니다.

**요청별 단일 메시지:** 기존 `status`에 `running`을 허용하고 `(user_id, request_id)` 유일 조건만 추가합니다. 같은 요청의 원문과 답변은 한 행에서 관리합니다. 기존 중복은 사용자가 먼저 확인·정리하며, 변경 SQL과 에이전트가 기록을 삭제·병합하지 않습니다. 중복이 남아 있으면 인덱스 생성이 실패해 변경은 확정되지 않습니다. 추가 구분 컬럼은 사용하지 않습니다. 2026-12-17 사용자가 `folioo-dev`에 적용한 뒤 중복 0건·상태 제약·유일 인덱스를 조회로 확인했습니다.

**API 연결 전 확인:** 대화 조회에 `running`이 추가됩니다. 같은 요청 ID의 행이 종료 후 갱신되므로 커서 조회를 변경 알림으로 사용하지 않고 SSE 종료 또는 기록 재조회로 답변을 갱신해야 합니다. 웹 채팅의 옛 500자 입력 제한은 제거했으며 블록 500자 제한은 유지합니다. 웹 채팅은 연결했고(FO-252) 카카오 접수의 503 차단은 유지합니다.

## LangGraph 상태·checkpoint — FO-247

**state는 현재 작업 노트, checkpoint는 그 노트를 DB에 저장한 지점입니다.** 새 테이블을 만들지 않고 기존 LangGraph 테이블 4개를 사용합니다.

| 함수·형식 | 역할 |
| --- | --- |
| `create_initial_state(turn, message_id, activity)` | 선저장한 원문·메시지 ID·두 버전으로 새 요청의 `AgentState` 생성 |
| `AgentState` | 원문 출처·도구 호출/결과·변경안/검증 오류·질문/선택·저장 요청/결과·관측용 호출 횟수 보관 |
| `state.checkpoint_values()` | UUID·시간·중첩 모델을 JSON 값으로 변환. 인증 키·실행권·DB/HTTP 객체는 상태 필드에 넣지 않음 |
| `checkpoint_config(request)` | 사용자·활동·세션·요청을 포함한 전용 thread 구성. 다른 턴의 대화·변경안을 자동 누적하지 않음 |
| `load_turn_checkpoint(graph, repository, request=..., activity=..., owner_token=...)` | 현재 DB의 소속·원문/첨부·실행권·취소·기준 버전을 확인한 뒤 최신 저장 상태 조회 |

연결 순서: **요청·원문 선저장 → 같은 시점의 활동/맵 조회 → `set_base_versions()` → 초기 상태 구성 → 그래프 실행**입니다. 기본 그래프는 `StateGraph(AgentState)`에 checkpointer를 연결하고 노드에서 JSON 값의 변경분을 반환합니다. 실행기는 `durability="sync"`로 checkpoint 저장을 기다립니다. 실제 기능 핸들러·HTTP 연결은 후속 작업입니다.

| 복구 결과 | 실행 계층에서 할 일 |
| --- | --- |
| `missing` | 기존 checkpoint 없음. 접수한 요청의 초기화 상태를 확인 |
| `ready` | 기존 실행권이 유효한 실행자만 `None` 입력과 반환 config로 이어서 진행 |
| `awaiting_input` | 유효한 질문·선택을 Context/화면에 제공하고 응답 대기 |
| `finalize_required` | 그래프는 종료됨. 요청·메시지 완료 기록을 처리하고 모델을 다시 호출하지 않음 |
| `commit_check_required` | 실제 commit 결과부터 조회. 저장을 자동 재전송하거나 성공을 추정하지 않음 |
| 나머지 | 완료·취소·삭제·실행권 상실/만료·활동 변경·형식 오류에 따라 실행 차단 |

- 복구 함수는 **조회·판단만** 합니다. 실행권 재발급·만료 요청 인수·노드/commit 실행·요청 종료를 자동 수행하지 않습니다. 재시작 후 자동 인수·복구 정책은 후속 실행 계층 범위입니다.
- 정상 복구 config에는 `checkpoint_id`를 넣지 않습니다. 과거 지점 재생으로 성공한 pending write까지 다시 실행하는 것을 막습니다. 독립적인 두 DB를 잠그지 않으므로 각 도구·저장 경계에서도 최신 취소·실행권을 다시 검사해야 합니다.
- 다른 활동이 전체 맵 버전만 바꾸면 복구할 수 있습니다. 해당 활동 버전이 달라지면 기존 변경안을 재실행하지 않고 재조회·재검증합니다. 저장 요청을 확정한 상태는 실제 저장 여부부터 확인합니다.
- 고정 프롬프트·직전 1턴은 최신 규칙으로 다시 구성합니다. checkpoint를 과거 대화 전체를 LLM에 넣는 수단으로 사용하지 않습니다. 관측용 호출 횟수는 복구 후에도 누적 기록하지만 상한은 적용하지 않습니다.
- 서버 시작 시 checkpointer는 **스키마 조회만** 합니다. `folioo-dev`의 테이블과 migration `0~9`는 2026-12-17 확인했으며 신규 DDL은 필요하지 않습니다. 준비되지 않은 별도 DB는 사용자가 먼저 초기화해야 합니다.

## 다음 작업

1. 나머지 도구의 실제 핸들러를 구현하고 `ToolRegistry`에 연결합니다. 구현한 도구는 `assembly.build_tool_registry`에 추가합니다. `file_lookup`은 FO-248에서 연결했습니다.
2. 변경안 정책 검증·보정·최종 commit·실제 결과 확인 후 복구를 구현합니다.
3. 사용자 선택 응답·독립 중단 API·실행권 인수 정책·HTTP/SSE 연결을 검증합니다.

기반 이관·옛 폴더 제거와 내부 실행 흐름은 완료했습니다. 웹 채팅·선택 제출·재시도 HTTP 접수는 연결했고(FO-252) 카카오는 503입니다.

독립된 취소 기록·안전한 커밋 복구·사용자 응답 후 대기 상태의 재개는 HTTP 연결 전에 확인합니다.
필요한 DB 변경은 별도 마이그레이션 범위로 정하며 기존 테이블·기록·GCS 원본을 삭제하지 않습니다.

첨삭·첨삭용 PDF 처리와 `common/`의 DB·HTTP·LLM·checkpointer는 유지합니다.
카카오 접수는 연결 전까지 `503`으로 차단합니다.

## 메인 실행 흐름 — FO-247

```text
AgentRuntime.run(서버가 인증·첨부 연결을 확인한 TurnInput)
→ 요청·원문 선저장 → 현재 활동/내용/두 버전 조회 → 기준 버전 기록
→ 고정 지침·직전 1턴·현재 요청·사용 가능한 도구로 Context 구성
→ reserve_model → agent
     ├─ 도구 호출 → reserve_tool → tools(한 건) → 남은 도구 또는 다음 모델
     └─ 직접 답변 → finalize → 같은 대화 행·요청 완료
```

| 위치 | 연결 방식 |
| --- | --- |
| 모델 | 기존 `get_experience_map_llm()` 재사용. SDK 자동 재시도 없음. 등록된 도구 스키마만 `bind_tools()`로 전달 |
| 등록 | `assembly.build_tool_registry(pool)`가 구현된 도구(현재 `file_lookup`)만 등록. `ToolRegistry()`는 비어 있으며 미구현 기능은 SDK에 노출하지 않음 |
| 핸들러 | `async handler(검증된 입력 모델, ToolExecutionContext) -> ToolResult`. 사용자·현재 활동·원문·변경안·안정된 도구 호출 ID는 서버에서 주입 |
| 결과 | `ToolResult.data`·원문 출처를 ToolMessage로 전달. 조회 도구는 변경안 수정 불가. 편집 도구는 변경안 버전 +1 검사 |
| 원문 근거 | 정리 도구는 확보한 `source_refs`만 사용. 편집의 `explicit_request`는 현재 메시지 ID·원문 인용과 대조. 대상 소유권·맵 정책은 실제 핸들러·최종 서버 검증에서 강제 |
| 취소 | 각 모델/도구 전후·최종 저장 전 실행권과 현재 활동 버전 검사. 대기 중 lease 갱신과 기존 DB 취소 표시 감지. 독립 중단 API는 아직 미연결 |
| Context | 도구 교환만 checkpoint에서 복원. 시스템 지침·현재 요청·직전 1턴을 중복 누적하지 않음. 전용 tokenizer 미주입 시 UTF-8 바이트 기반의 보수적인 입력량 계산 |

**모델 사용 방침**

| 역할 | 모델·방식 | 연결 상태 |
| --- | --- | --- |
| 메인 에이전트 | `openai/gpt-4.1-mini` | 내부 실행기·웹 채팅 HTTP에 연결 |
| 파일 원문 추출 | py-zerox + `google/gemini-3.1-flash-lite` | FO-248 연결. 첫 조회 시 추출·저장 후 재사용 |
| 긴 파일 조각 요약 | 메인 모델(`gpt-4.1-mini`) | FO-248 연결. 한 번에 담기지 않는 파일만 사용 |
| 경험 정리 내부 LLM | 메인 모델 설정(`gpt-4.1-mini`) | FO-252 연결. 후보 추출·사실 나누기·변경안 쓰기 |

메인 모델은 전용 `EXPMAP_AGENT_MODEL`을 우선하고, 없으면 기존 `LLM_MODEL_NAME`,
둘 다 없으면 GPT-4.1 mini를 선택합니다.
파일 추출은 OpenRouter를 사용하며 py-zerox에 전달하는 LiteLLM 모델명은
`openrouter/google/gemini-3.1-flash-lite`입니다. VLM 추출은 py-zerox를 거치고,
파서로 처리하기로 한 경로는 유지합니다. 기존 첨삭용 PDF 추출 모델은 변경하지 않습니다.
파일 추출의 개별 네트워크 타임아웃·출력 예산·재시도 설정은 FO-248 구현과 실측 시 확정하며,
메인 모델의 설정을 그대로 적용하지 않습니다.

**저장 경계:** 현재 실제 맵 commit 노드는 없습니다. 도구가 변경안을 만들었다면 `commit_not_connected`로 실패 안내하며 모델이 작성한 반영 완료 문구는 저장하지 않습니다. 맵 쓰기·전체 변경안 검증을 구현할 때 이 경계를 연결합니다. 선택·보완 질문은 `awaiting_input` 상태로 보관하고 실행을 멈춥니다. 선택 제출은 내부 `submit_selection`으로 이어 실행하며 HTTP 제출 API는 후속 작업입니다.

**복구:** `AgentRuntime.resume(turn, owner_token=기존UUID)`는 소속·해시·실행권을 확인합니다. checkpoint에 완료 결과가 기록된 도구는 재실행하지 않으며, 실행 여부가 불명확한 호출을 재시도하면 횟수만 기록합니다. 외부 효과가 생긴 직후 checkpoint 전에 중단될 수 있으므로 실제 핸들러도 도구 호출 ID/파일 추출 버전 등으로 멱등성을 보장해야 합니다. 만료된 실행권을 인수하거나 서버 시작 시 자동 재실행하지 않습니다. `commit_check_required`는 실행 없이 반환합니다.

`ready` 실행 재개는 유효한 기존 키를 원자적으로 교체해 한 호출만 확보합니다. 이전 실행의 늦은 결과는 이전 키로 종료할 수 없습니다. 대기 상태로 반환되면 내부 `result.request.owner_token`이 현재 키이며, 이 값은 클라이언트에 노출하지 않습니다. 단순 checkpoint 조회는 키를 바꾸지 않습니다.

**실행 제한:** 메인 모델·도구 호출 횟수, 요청 전체 시간, 파일을 포함한 도구 실행 시간에 새 상한을 두지 않습니다. 실행기는 모델/도구 결과를 checkpoint에 기록하며 구간별로 이어 실행해 누적 그래프 step 수가 요청 횟수 제한으로 작동하지 않게 합니다. 취소·실행권 상실·작업 오류·완료/사용자 응답 대기 조건은 유지합니다. 기존 공통 LLM 클라이언트의 단일 네트워크 응답 제한은 그대로 사용합니다.

**Context 예산:** 모델·Context 값은 코드 기본값을 쓰며 `EXPMAP_AGENT_*` 환경변수로 바꿀 수 있습니다. 기본 입력/출력 합산 예산 128,000·출력 예약 4,096에서 도구 스키마 공간을 확보합니다. 기본 계산기는 UTF-8 바이트로 세므로 한국어 원문 약 4만 자 분량입니다. 원문을 임의로 잘라 저장하지 않으며 모델 입력이 예산을 넘으면 범위 조정을 요청합니다. 도구는 실행 문맥의 `fits`로 결과가 다음 입력에 들어가는지 미리 확인합니다. 사용자 선택·질문의 개별 유효기간과 요청 실행권의 갱신 기한은 전체 처리 시간 제한과 별개입니다.

그래프 구조는 `runtime.graph.get_graph().draw_mermaid()`로 확인할 수 있습니다.
Studio도 동일한 `AgentRuntime`을 사용합니다. HTTP·카카오 실행 연결과 운영 모델 응답 품질은 별도 검증 범위입니다.
서비스 실행 테스트는 모델/도구 대역과 분리된 PostgreSQL을 사용합니다.

`AgentRunResult`는 내부 DB 기록을 포함하므로 HTTP/SSE에 그대로 직렬화하지 않습니다. 공개 API를 연결할 때 기존 응답 DTO로 변환해 실행권 등 내부 값을 제외해야 합니다.

## Studio에서 흐름 확인

Studio는 서비스와 **같은 `AgentRuntime.run()`**을 실행합니다. 가짜 활동이나 실행권 검사 생략은 없습니다.
메시지를 넣으면 직전 대화 1턴 조회 → 질문 선저장 → 실제 활동 조회 → 메인 그래프 → 답변 저장까지 실제로 돌아갑니다.
Studio 조립은 맵 저장(commit) 없이 실행합니다. 웹 채팅·재시도 HTTP는 메인 서버 저장까지 연결했고, 카카오 실행 API는 계속 503입니다.
파일 조회는 메인 서버 resolve(`MAIN_BACKEND_URL`·`MAIN_BACKEND_API_KEY`)와 GCS 다운로드를 사용하며, 처음 읽는 파일은 추출 비용(VLM)이 발생합니다.

### 1. `.env` 준비

```dotenv
# 누가 돌렸는지 (영문 소문자·숫자·하이픈). LangSmith에 developer:이름 태그로 붙는다.
STUDIO_DEVELOPER=본인_이름

# 대화를 저장하고 활동을 조회할 DB, 진행 기록(checkpoint) DB
STUDIO_DATABASE_URL=개발_DB_주소
STUDIO_CHECKPOINT_DATABASE_URL=checkpoint_DB_주소

# 기본 테스트 사용자·활동 (숫자, 선택). Studio 입력에 없을 때 쓴다.
STUDIO_USER_ID=테스트_사용자_ID
STUDIO_ACTIVITY_ID=테스트_활동_ID
```

- `STUDIO_DEVELOPER`와 DB 주소 두 개는 필수입니다. `DATABASE_URL`·`CHECKPOINT_DATABASE_URL`을 대신 쓰지 않으므로 같은 주소라도 다시 적습니다.
- Supabase는 Connect → Direct → Method **Session pooler** 주소(`...pooler.supabase.com:5432`)를 씁니다. Direct 주소는 IPv6 전용이라 대부분 접속되지 않습니다.
  비밀번호에 `@`·`#`·`/`·`:`·`?`·`%`가 있으면 해당 문자를 `%40`·`%23`처럼 바꿔 적습니다.
- macOS에서 `certificate is not standards compliant` 오류가 나면 `.env`에 `DISABLE_TRUSTSTORE=true`를 넣고 재시작합니다.
  `langgraph dev`가 켜는 macOS 인증서 검사가 Supabase 인증서를 거부하기 때문이며, 끄면 서비스 서버와 같은 방식으로 접속합니다.
- 로컬 DB(`local_db.py init`)에는 메인 서버의 활동 테이블(`block` 등)이 없습니다. 보통 **개발 DB**와 그 안의 **테스트용 사용자·활동**을 씁니다.
  Studio로 보낸 질문·답변은 그 DB에 실제로 저장됩니다.
- checkpoint DB는 테이블이 준비돼 있어야 합니다. 빈 DB라면 [AI README](../../README.md#시작하기)의 초기화 명령에 `STUDIO_CHECKPOINT_DATABASE_URL`을 지정해 사용자가 직접 실행합니다. 서비스 checkpoint DB와 같은 대상이면 한 번만 초기화합니다. 서버는 테이블을 자동으로 만들지 않습니다.
- 사용자·활동은 Studio 입력에서 바로 바꿀 수 있습니다(아래 3). `.env` 값은 입력이 없을 때 쓰는 기본값입니다.

### 2. LangSmith 기록 (선택)

팀 공용 LangSmith 에이전트 `folioo-dev`의 **Local 환경**에 기록합니다.

```dotenv
LANGSMITH_API_KEY=실제_키
LANGSMITH_TRACING=true
LANGSMITH_AGENT_ID=folioo-dev
LANGSMITH_AGENT_ENVIRONMENT=local
```

- `LANGSMITH_PROJECT`·`LANGCHAIN_PROJECT`·`LANGCHAIN_SESSION`은 위 설정과 충돌하므로 지웁니다.
- 예전 이름 `LANGSMITH_TRACING_V2`·`LANGCHAIN_TRACING_V2`가 남아 있으면 `LANGSMITH_TRACING`보다 먼저 적용됩니다. 지우거나 같은 값으로 맞춥니다.
- 팀원 기록이 한곳에 모입니다. LangSmith에서 태그 `developer:본인_이름`으로 내 기록만 거릅니다.
- 켜면 직전 대화·현재 질문·답변이 LangSmith로 전송되고, 같은 워크스페이스 사람은 볼 수 있습니다. 테스트 문장만 씁니다.
- 끄려면 `LANGSMITH_TRACING=false`. 자동 테스트(pytest)는 이 설정과 관계없이 항상 끕니다.

### 3. 실행

```bash
cd apps/ai
uv sync --dev
uv run langgraph dev
```

터미널에 나온 Studio 링크 → `experience_agent` → Graph 모드에서 입력합니다.

```json
{"user_message": "나는 인턴 때 데이터 검수를 담당했어. 기억해줘."}
```

다른 사용자·활동으로 돌릴 때는 서버 재시작 없이 입력에 함께 적습니다. 하나만 적으면 나머지는 `.env` 기본값을 씁니다.

```json
{"user_message": "지금 활동 이름을 알려줘.", "user_id": "98", "activity_id": "2716"}
```

- 활동이 그 사용자 것이 아니면 대화를 저장하기 전에 거절합니다(`SessionNotFoundError`). 번호를 잘못 쳐도 다른 사람 활동에 쌓이지 않습니다.
- 내 사용자·활동 ID는 개발 DB에서 조회합니다. 로그인 이메일은 `social_user.email`에 있습니다.
- 실행한 사용자·활동은 결과의 `user_id`·`activity_id`와 LangSmith 메타데이터(`studio_user_id`·`studio_activity_id`)에 남습니다.

이어서 `내가 방금 무슨 일을 맡았다고 했지?`, `지금 활동 이름을 알려줘.`로 직전 1턴·활동 조회를 확인합니다.

| 결과 값 | 의미 |
| --- | --- |
| `status`, `final_responses` | 처리 결과와 DB에 저장된 답변. `completed`는 대화 처리 완료이며 맵 저장을 뜻하지 않습니다 |
| `context_messages` | 모델에 실제로 들어간 입력 (직전 1턴 + 현재 질문) |
| `activity` | DB에서 읽은 활동명·활동 버전·맵 버전 |
| `executed_nodes` | 실제로 거친 단계 (`reserve_model → agent → finalize`) |
| `model_calls`, `tool_calls`, `tool_messages` | 이번 요청의 모델·도구 호출 |
| `user_id`, `activity_id` | 이번에 실행한 테스트 사용자·활동 |
| `session_id`, `request_id` | 활동의 대화 세션과 이번 요청 |

### 알아둘 점

- **Studio Thread ≠ DB 세션.** 새 Thread를 열어도 같은 활동이면 이전 대화가 이어집니다. 새 대화로 보려면 입력에 다른 테스트 `activity_id`를 넣습니다.
- **실행을 멈추면** (취소 버튼, 파일 저장으로 인한 자동 재시작) 그 요청은 "실패"로 정리되고 다음 요청은 정상 실행됩니다.
- **강제 종료**(`Ctrl+C` 연타, 프로세스 kill)는 정리할 틈이 없어 요청이 "처리 중"으로 남을 수 있습니다. 이후 결과가 계속 `running`이면 입력에 다른 테스트 `activity_id`를 넣습니다.
  만료된 요청을 자동 정리하는 기능은 아직 없습니다.
- 모델 호출은 실제 API 사용량이 발생합니다. 첨부파일 질문은 `file_lookup`으로 실제 파일을 읽으며, 추출 결과는 dev DB에 저장됩니다.
- 서버 확인: `http://127.0.0.1:2024/ok`. 포트가 사용 중이면 `--port 2025`로 실행합니다. 종료는 `Ctrl+C`.

## 파일 조회 — FO-248

에이전트는 `file_lookup` 하나로 첨부 찾기·원문 읽기·검색을 합니다. 사용자·활동은 서버 실행 문맥에서만 가져옵니다.

```text
모델 → file_lookup
  ├─ search          활동 첨부 목록(파일 ID·파일명·형식·이번 요청 첨부 여부)
  ├─ read            원문 읽기
  └─ search_content  검색어 위치·주변 원문
        │ files/catalog: 파일 ID → 이 활동의 최근 첨부 요청 확인(없으면 활동 파일 목록 반환)
        │ files/flow: 저장된 추출 재사용, 없으면 resolve → 다운로드 → files/extraction 형식별 추출·저장
        │ files/reader: 저장 원문을 위치(쪽·구간)·offset 단위로 읽기·검색
        └ files/summary: 한 번에 담기지 않을 때 조각별 요약
```

| 상황 | 처리 |
| --- | --- |
| 범위 없는 read | 사용자가 범위를 말하지 않으면 파일 전체 기준. 남은 입력 한도(30% 비움)에 들어가면 원문을 한 번에 반환 |
| 한 번에 안 들어감 | 2만 자 조각으로 나눠 조각별 요약(동시 4개, 최대 20조각). `mode: summary`, 출처 위치 포함, 근거(sources)로 등록하지 않음 |
| 요약도 안 들어감·요약 실패 | 들어가는 요약까지만 + `next_cursor`, 실패 시 들어가는 만큼 원문 |
| 범위 지정 read | 원문 그대로. 넘치면 들어가는 가장 큰 양만 읽고 `next_cursor` |
| 더 담을 수 없음 | `context_full`. 읽은 범위로 답하고 다음 요청에서 이어 읽기 |
| 원문·검색 문맥 | `SourceEvidence`로 등록. ID는 `file:{첨부}:{추출}:{쪽}:{시작}-{끝}`로 같은 위치는 같은 ID |
| 다른 요청이 추출 중 | 3초 간격 최대 60초 대기 |
| 일시 다운로드 오류 | 0.5초 뒤 1회 재시도 |
| 호출 수 | 한 요청당 30회 |

- `reached_end`는 파일 끝까지 읽었을 때만 true입니다. 범위 읽기 완료와 구분합니다.
- 검색 결과는 일치한 곳 앞뒤 일부만 담으며, 답하기 전에 그 위치를 다시 읽으라는 안내를 함께 반환합니다.
- PPTX는 숨긴 슬라이드까지 변환본 쪽으로 추출하고, 발표자 노트는 그 슬라이드 글 뒤에 `발표자 노트` 제목으로 붙입니다. 깨진 노트는 건너뛰며, 규칙이 바뀌면 `PPTX_RULES`를 올려 저장된 추출본을 다시 만듭니다.
- 검색 결과가 없거나 일부 위치 추출이 실패해도 내용이 없다고 단정하지 않도록 안내를 함께 반환합니다.
- 입력 오류는 잘못된 항목·사유만 알리고 모델이 넣은 값은 되돌려 보내지 않습니다.
- HTTP 실행기 연결은 백엔드 계약 확인 후 진행합니다. 같은 파일의 조각 요약은 저장하지 않으며 요청마다 다시 만듭니다.

## 테스트 전용 대역

`tests/test_features/test_experience_agent/memory_runtime.py`는 외부 호출 없는 메모리 맵·
템플릿 38개 슬롯·객체 저장소 대역입니다. `test_memory_runtime.py`가 기존 동작을 검증합니다.
서비스 코드에서 import하지 않으며 Docker 배포 이미지에도 포함하지 않습니다.
기존 add·update 계약용이므로 새 활동 버전·이동·권한·원자적 저장 및 실제 백엔드·GCS
연동 검증을 대신하지 않습니다. 옛 테스트 화면이나 실행기를 다시 활성화하지 않습니다.

## 백엔드 저장 계약 — 반영 범위와 남은 연결

저장소의 메인 서버 DTO·서비스를 기준으로 반영했습니다. 신규 에이전트의 실행은 아직 연결하지 않습니다.

| 항목 | 현재 구현 |
| --- | --- |
| 활동 버전 | `commit(activity_id=..., base_activity_version=...)` 지원. 한쪽만 보내면 전송 전 거절. 응답·결과 조회·기존 commit_result 형식에 변경 전후 활동 버전 보존 |
| 작업 | add·update·delete·move와 placement 지원. 사용자 카테고리명은 content 사용. 새 삭제·활동명 변경·이동은 explicit_request 필수. message_id는 십진 정수 문자열 |
| 형식 검증 | 빈 작업·중복 item_id·잘못된 부모 작업 순서·배치 조합·활동명 길이 검사. 실제 소유권·깊이·보호 속성 검증은 별도 맵 검증과 메인 서버가 담당 |
| 오류 | `BackendCommitError`에 원본 error와 `CommitFailureDetails` 보존. 활동 충돌은 `ActivityVersionConflictError`로 구분. repair·refresh·ask_user·stop을 보고 다음 행동을 정하는 것은 실행 계층 담당 |
| 응답 검증 | 새 저장 결과의 요청·활동 ID, 활동 버전, 반영 작업 일치 검사. 응답 이상·전송 오류를 자동 재저장하지 않음. 실제 결과는 get_commit으로 확인 |
| 과거 결과 | 없는 활동 버전은 None으로 읽고 응답에서 생략. 기존 previous_version·revert_to_version은 전체 맵 버전 의미 유지 |

새 호출자는 두 활동 필드를 항상 제공해야 합니다. 두 필드가 없는 호출은 기존 계약 호환용이며,
새 move·배치·요청 근거 필드에는 허용하지 않습니다. 새 오류나 새 활동 버전 호출은 자동 재전송하지 않습니다.
옛 상세정보 없는 unknown_slot_id에 대한 카탈로그 갱신·1회 재전송만 기존 호출에서 유지합니다.
새 저장 결과에 can_revert가 없으면 False로 두며, 현재 되돌리기 가능 여부를 별도로 확인해야 합니다.

**남은 작업:** 메시지 소속/인용 대조·활동 버전 조회·맵 권한·깊이·보호 검증,
보정/중단 판단과 실제 결과 조회 후 복구를 새 service·도구에 연결합니다.

확인 기준: `apps/server/src/modules/block/application/dtos/experience-map-commit.dto.ts`,
`presentation/experience-map-internal.controller.ts`, `application/facades/experience-map.facade.ts`.
메인 서버의 로컬 코드 확인이며 실제 배포 상태를 검증한 것은 아닙니다.

## 카카오 이관과 실제 채널 연결

| 위치 | 이관한 역할 |
| --- | --- |
| `channels/kakao/schemas.py` | 기존 요청·응답·전달 상태 형식 |
| `channels/kakao/config.py` | 웹 이동 주소·콜백 허용 호스트·전송 제한 시간 |
| `channels/kakao/service.py` | 기존 턴 상태 조회·새 엔진 연결 전 접수 차단 |
| `channels/kakao/callback.py` | 콜백 주소 검증·답변 구성·1회 전송 및 전달 결과 판정 |
| `storage/kakao.py` | 기존 DB 행 해석·조회·중복 접수·실행권·전달 상태 기록 기반 |
| `integrations/kakao_notify.py` | 메인 서버에 턴 완료 통지. 실제 호출 연결은 후속 구현 |

설정 이름·기본값·API 경로·기존 응답을 유지합니다. 저장소 함수의 이관은 옛 실행기나
복구 루프를 되살리는 작업이 아닙니다. 실행권·취소·만료·재시도 정책은 신규 실행 연결 전에 검증합니다.
카카오의 기존 500자 입력 형식은 이번 이관에서 유지하며 신규 입력 정책 적용 여부는 연결 단계에서 확인합니다.

**추후 별도 진행:** Folioo dev 채널 생성, 챗봇 개발 채널·Test URL·테스트 인증값 설정,
개발 백엔드의 봇 ID·AI 주소·계정 연결/웹 이동 주소 확인, 실제 카카오 왕복 테스트.
현재 환경변수 값·카카오 설정·개발/운영 배포 설정은 변경하지 않습니다.
