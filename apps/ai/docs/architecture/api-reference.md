# 현재 AI API와 기능

작성자: 최진혁

최초 작성일: 2026-10-30

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
|---|---|---|
| 2026-12-21 | 최진혁 | 웹 채팅 스트림 실행·경험 선택 제출 스트림 반영, 프론트 변경 요청 문서 연결 [FO-252] |
| 2026-12-21 | 최진혁 | 처리 실패 첨부 표시 [FO-252] |
| 2026-12-21 | 최진혁 | 재시도 스트림 실행 연결(24시간·마지막 요청) [FO-252] |
| 2026-12-16 | 최진혁 | 테스트 대역 이관 경로 반영 [FO-246] |
| 2026-12-15 | 최진혁 | FO-245: 옛 데모·엔진·업로드·사용량 복구 제거 및 유지 계약 정리 |
| 2026-10-30 | 최진혁 | 최초 작성 |

> 기준일: 2026-12-21 · 현재 브랜치의 라우터·미들웨어·클라이언트 구현 기준입니다. 실제 배포 환경의 등록 여부는 설정에 따라 다릅니다.

**새 에이전트 연결 중:** 웹 경험맵 채팅·경험 선택 제출·재시도는 새 에이전트로 실행합니다(SSE). 카카오 턴은 `202`로 접수한 뒤 뒤에서 실행하고, 45초가 넘으면 안내 콜백을 먼저 보낸 뒤 완료 결과를 메인 서버에 알립니다.
기존 기록은 조회할 수 있으며, 새 요청의 원문과 첨부 참조를 저장합니다. 과거 실행의 자동 복구와 파일 원본 저장은 별개입니다. 첨삭은 기존대로 제공합니다.

## 범위와 인증

AI가 제공하는 서비스 API는 **14개 경로**입니다. 같은 세션 생성 기능의 호환 별칭도 경로 수에 포함합니다.
별도로 문서 경로 4개가 있습니다. 기존 개발·데모 전용 경로 5개는 제거했습니다.
아래 목록은 코드를 기준으로 하며, 현재 서버의 Swagger는 활성화된 API만 보여줍니다.

| 구분 | 인증 | 용도 |
|---|---|---|
| 메인 백엔드 → AI | `X-API-Key: AI_SERVICE_API_KEY` | 첨삭·세션 생성·카카오 |
| 프론트 → AI | `Authorization: Bearer <경험맵 전용 티켓>` | 경험맵 대화·조회·취소·재시도 |
| AI → 메인 백엔드 | `X-API-Key: MAIN_BACKEND_API_KEY` | 입력 조회·결과 저장·커밋·보고 |

사용자 로그인 access token은 위 경험맵 티켓이나 서비스 인증 키를 대신하지 않습니다.
일반 사용자용 첨삭 조회·수정·삭제 API는 메인 백엔드에서 제공합니다.

## 1. 첨삭·기업 분석·PDF: 3개

공통 경로: `/api/v1/corrections/{correction_id}`. 인증은 AI 서비스 API 키입니다.

| HTTP | 경로 | 기능 | 입력·결과 |
|---|---|---|---|
| POST | `/rag` | 기업·직무 정보를 검색하고 기업 분석 생성 | 첨삭 ID로 백엔드 입력 조회 → 검색 자료·분석 저장 |
| POST | `/pdf-extraction` | PDF를 경험·활동별 원문으로 구조화 | multipart `file` → 완료·실패 콜백으로 백엔드에 전달 |
| POST | `/generate` | 원문별 첨삭과 전체 총평 생성 | 선택 원문 1~4개와 기업·직무 정보 → 결과 저장 |

모두 `202`로 작업을 접수하고 백그라운드에서 처리합니다. 응답 body에 생성 결과를 반환하지 않습니다.
PDF의 활동 설명·담당 업무·문제 해결·배운 점 정리와, 기업·직무에 맞춘 첨삭은 별도 단계입니다.
백엔드 상태·저장 항목 준비와 자세한 입력 조건은 [첨삭 계약](correction-api.md)을 참고하세요.

## 2. 경험맵: 정식 경로 7개 + 호환 별칭 1개

`EXPERIENCE_MAP_ENABLED=true`일 때 등록됩니다.
공통 경로: `/api/v1/experience-map`.

| HTTP | 경로 | 기능 | 인증 |
|---|---|---|---|
| POST | `/sessions` | 사용자·블록에 대응하는 경험맵 세션 생성 | AI 서비스 API 키 |
| POST | `/sessions/{session_id}/chat/stream` | 채팅 실행 SSE. multipart `request` part JSON, 첨부는 티켓 `aids`(`files` part는 422) | 경험맵 turn 티켓 |
| POST | `/sessions/{session_id}/requests/{request_id}/selection/stream` | 선택을 기다리는 요청에 고른 경험을 넘겨 정리·저장까지 이어 실행하는 SSE. JSON `{selection_id, candidate_ids}` | 경험맵 티켓(turn·read) |
| POST | `/sessions/{session_id}/retry/stream` | 티켓 `rid`의 실패 요청을 다시 실행하는 SSE(마지막 요청·재시도 가능 실패·24시간 안). 저장 기록이 있으면 재실행 없이 완료. 거절은 409 `retry_not_allowed`·410 `retry_expired` JSON | 해당 요청의 경험맵 turn 티켓 |
| GET | `/sessions/{session_id}/messages` | 저장된 대화 내역 조회, cursor·limit 지원 | 경험맵 티켓 |
| GET | `/sessions/{session_id}/state` | 재접속 시 세션 상태 조회 | 경험맵 티켓 |
| GET | `/sessions/{session_id}/requests/{request_id}` | 요청 상태·결과·대기 중 선택·선택 결과 조회. 실행권이 만료된 요청은 먼저 정리 | 경험맵 티켓 |
| POST | `/sessions/{session_id}/requests/{request_id}/cancel` | 기존 요청에 취소 플래그 기록, 성공 시 `204`. 실제 종료 확인은 아님 | 경험맵 티켓 |

`POST /sessions`는 정식 `POST /api/v1/experience-map/sessions`와 같은 핸들러를 사용하는
메인 백엔드 호환 별칭입니다. 기능이 추가된 것이 아니며 Swagger에서는 숨깁니다.

`retryable`은 재시도 가능한 실패이고 기간(실패 후 24시간)이 남았을 때만 `true`입니다.
읽지 못한 첨부는 `processing_complete.failed_attachment_ids`와 대화 기록 첨부의 `failed`로 알립니다.
기존 경험맵 파일 추출 엔진은 제거했습니다. 첨삭용 PDF 추출 기능은 별도로 유지합니다.
AI 직접 업로드·추출 후 원본 삭제·임시 파일 만료 정리도 제거했습니다. 채팅 첨부는 메인 서버에 올린 뒤 턴 티켓 `aids`로 받고 메인 서버 resolve로 확인합니다.
스트림 전 오류는 JSON, 스트림 중 오류는 `error` 이벤트입니다. 프론트가 바꿔야 할 점은 [프론트 변경 요청](experience-map-frontend-changes.md)에 정리했습니다. 현재 이벤트·오류 코드는 [에이전트 README](../../features/experience_agent/README.md)의 화면 이벤트·HTTP 스트림 절과 [경험 선택 계약](experience-selection-contract.md)을, 티켓 검증은 [경험맵 계약](experience-map-api-spec.md)을 참고하세요.

## 3. 카카오: 2개

`EXPERIENCE_MAP_ENABLED=true`일 때 등록됩니다. 두 경로 모두 AI 서비스 API 키를 사용합니다.

| HTTP | 전체 경로 | 기능 |
|---|---|---|
| POST | `/sessions/{session_id}/kakao/turns` | 접수 후 202. 실행과 답변 콜백은 뒤에서 진행 |
| GET | `/kakao/turns/{request_id}` | 턴 상태·결과 조회, `user_id` 쿼리 필요 |

서버가 켜지면 끝내지 못한 턴을 이어받습니다. `KAKAO_WEB_EXPERIENCE_URL`이 없으면 400으로 접수하지 않습니다. 시간 규칙은 에이전트 README의 카카오 채널에 있습니다.

## 4. 상태 확인: 1개

| HTTP | 경로 | 인증 | 기능 |
|---|---|---|---|
| GET | `/health` | 없음 | 서버 버전·checkpointer·경험맵 DB·메인 서버 클라이언트·API 키 설정 상태 |

`main_server` 값은 클라이언트 초기화 상태이며 실제 백엔드 HTTP 요청 성공을 보장하지 않습니다.

## 5. 개발·데모 전용: 제거

FO-245에서 기존 테스트 화면·세션/티켓 발급·메모리 맵 조회와 고정 데모 실행 API를 제거했습니다.
이전 설정을 켜도 이 경로들은 등록되지 않으며, 화면용 인증 예외와 서버의 자동 메모리 대역 전환도 제거했습니다.
서비스 API 경로 14개는 유지합니다. 메모리 맵·템플릿·객체 저장소 대역은 `tests/test_features/test_experience_agent/memory_runtime.py`로 옮겼으며, 옛 기능 패키지와 그래프 실행기는 제거했습니다.

## 6. 문서 경로: 4개

| HTTP | 경로 | 기능·인증 |
|---|---|---|
| GET | `/docs` | Swagger UI. 인증 제외, API 실행 인증은 별도 |
| GET | `/openapi.json` | OpenAPI 스키마. 인증 제외 |
| GET | `/docs/oauth2-redirect` | Swagger OAuth 리다이렉트 보조 페이지. 인증 제외 |
| GET | `/redoc` | ReDoc. 현재 미들웨어에서는 AI 서비스 API 키 필요 |

## 7. AI가 호출하는 메인 백엔드 계약: 12개

아래는 **AI가 제공하는 API가 아니라 외부 백엔드로 보내는 요청**입니다.
대상 주소는 `MAIN_BACKEND_URL`, 인증은 `MAIN_BACKEND_API_KEY`입니다.

| HTTP | 백엔드 경로 | 용도 |
|---|---|---|
| GET | `/corrections/{id}` | 기업·직무·공고·기업 분석·선택 원문 ID 등 첨삭 입력 조회 |
| PATCH | `/corrections/{id}/status` | 첨삭 상태 변경 |
| PATCH | `/corrections/{id}/company-insight` | 기업 분석 저장 |
| POST | `/corrections/{id}/rag-data` | 검색 키워드·결과 저장 |
| GET | `/corrections/{id}/rag-data` | 저장 검색 자료 조회 계약. 클라이언트 유지, 정상 생성 흐름의 필수 단계는 아님 |
| PATCH | `/corrections/{id}/result` | 첨삭·총평 저장 및 완료 상태 전환 |
| POST | `/internal/corrections/{id}/pdf-extraction-result` | PDF 완료·실패 결과 전달 |
| GET | `/internal/portfolios/{id}` | 첨삭 원문 조회 |
| POST | `/api/v1/experience-map/commit` | 경험맵 변경 위임 |
| GET | `/api/v1/experience-map/commit/{request_id}` | 커밋 응답 유실 시 결과 복구 |
| GET | `/api/v1/experience-map/templates` | 경험맵 템플릿 카탈로그 조회 |
| POST | `/api/v1/kakao/turn-complete` | 카카오 턴 완료 보고 |

삭제된 API와 전용 코드 범위는 [이관 정리 내역](api-cleanup.md)을 참고하세요.

일일 요청 횟수 차감 정책을 사용하지 않으므로 옛 실패 사용량 복구 호출은 제거했습니다.
보완 질문(gap)과 사용자 답변 연결에 필요한 세션 저장 기능·기존 제안 조회 형식은 유지합니다.
