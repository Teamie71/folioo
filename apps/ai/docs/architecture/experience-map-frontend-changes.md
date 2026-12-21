# 경험정리 채팅 프론트 변경 요청

프로그램 설명: 새 경험정리 에이전트 연결로 프론트가 바꿔야 하는 채팅 SSE·경험 선택 연동 요청
작성자: 최진혁
최초 작성일: 2026-12-21
최근 수정일: 2026-12-21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026-12-21 | 최진혁 | 최초 작성: 기존 계약 대비 변경점과 경험 선택 연동 요청 [FO-252] |
| 2026-12-21 | 최진혁 | 화면설계서 반영: 첨부 100MB, 선택 대기 5분, 선택 중 중지 [FO-252] |
| 2026-12-21 | 최진혁 | 처리 실패 파일 표시 [FO-252] |
| 2026-12-21 | 최진혁 | 재시도 버튼 연결(24시간·마지막 요청) [FO-252] |

> 기존 [경험맵 계약](experience-map-api-spec.md)과 **달라진 것만** 적었습니다. 적지 않은 부분(티켓 발급, SSE 형식·헤더, `processing_started`·`commit_result`, 대화·상태 조회, 취소, 되돌리기)은 그대로입니다.

---

## 요약: 프론트에서 할 일

| # | 할 일 | 크기 |
| --- | --- | --- |
| 1 | 첨부파일을 AI 서버가 아니라 메인 서버로 올리기 | 변경 |
| 2 | 진행 문구(`node_status`)의 단계 이름 바꾸기 | 변경 |
| 3 | 경험 선택 카드 띄우고 제출하기 | **새 기능** |
| 4 | 선택 결과("선택된 경험 ⌄") 보여주기 | **새 기능** |
| 5 | 새 오류 코드 처리, 재시도 버튼 연결 | 변경 |
| 6 | 처리 실패 파일 카드 표시 | **새 기능** |
| 7 | 안 쓰는 것 정리 (`suggestion_ready`, 500자 제한) | 정리 |

---

## 1. 첨부파일은 메인 서버로

**전:** `chat/stream`의 multipart `files` part로 파일을 보냄 (1개, 5MB)
**후:** 메인 서버에 올리고, 티켓 발급 때 ID만 넘김

```
① POST {메인}/attachments                        {filename, content_type, size_bytes}
② PUT  upload_url                                 (응답의 headers 그대로)
③ POST {메인}/attachments/{attachment_id}/complete
④ POST {메인}/api/v1/experience-map/ticket       {block_id, attachment_ids: [id1, id2]}
⑤ POST {AI}/sessions/{sid}/chat/stream           request part만 전송
```

- `attachment_ids`는 **사용자가 첨부한 순서대로** 넣어 주세요. 사용자가 "첫 번째 파일"이라고 하면 이 순서를 씁니다.
- 한 메시지에 최대 5개, **1건당 최대 100MB**. 형식: PDF, PNG, JPG/JPEG, DOCX, PPTX, TXT, MD
- 100MB를 넘는 파일은 화면에서 첨부를 막고 크기 초과 토스트(12-3)를 보여 주세요. 서버로 넘어오면 `chat/stream`이 422 `attachment_too_large`로 거절합니다.
- `chat/stream`에 `files` part를 보내면 **422**입니다.
- `request` JSON의 `request_id`는 이제 필요 없습니다(보내도 무시하고 티켓 값을 씁니다).

```
request = {"user_message": "이 자료로 경험 정리해줘", "view": "map"}
```

---

## 2. `node_status` 단계 이름

형식은 같고 `node` 값과 문구만 바뀌었습니다. `running`일 때 온 `phrase`를 그대로 보여주면 됩니다.

| `node` | `phrase` |
| --- | --- |
| `agent` | 요청 내용을 살펴보고 있어요. |
| `conversation_lookup` | 이전 대화를 확인하고 있어요. |
| `experience_lookup` | 경험 맵을 확인하고 있어요. |
| `file_lookup` | 첨부파일을 읽고 있어요. |
| `experience_organize` | 경험을 정리하고 있어요. |
| `commit` | 경험 맵에 저장하고 있어요. |

- 옛 이름(`router`, `structure`, `validate` 등)은 더 이상 오지 않습니다.
- 어떤 단계가 몇 번 나올지는 AI가 정합니다. 순서를 가정하지 말고 **가장 최근 `running`의 `phrase`** 를 보여주세요.

---

## 3. 경험 선택 (새 기능)

한 자료에 경험이 2개 이상 있으면 AI가 바로 저장하지 않고 사용자에게 고르게 합니다.
경험이 1개면 이 과정 없이 바로 저장합니다(지금과 같음).

### 3-1. 선택 카드 받기

채팅 스트림 마지막에 이렇게 옵니다.

```
event: experience_selection_required
data: {
  "type": "experience_selection_required",
  "request_id": "r1",
  "activity_id": "12",
  "activity_name": "교내 커머스 리뉴얼",
  "selection_id": "s1",
  "expires_at": "2026-12-21T10:30:00Z",
  "candidates": [
    {"candidate_id": "c1", "summary": "결제 오류율 개선"},
    {"candidate_id": "c2", "summary": "상품 검색 속도 개선"}
  ]
}

event: processing_complete
data: {"type": "processing_complete", "request_id": "r1", "status": "running"}
```

- `candidates`의 `summary`를 체크박스로 보여주세요. 최소 1개 선택.
- 이때 `processing_complete`의 `status`는 **`running`** 입니다. 실패나 끝이 아니라 "사용자 선택을 기다리는 중"이라는 뜻입니다.
- `expires_at`(5분 뒤)까지 고르지 않으면 서버가 **전부 골라서** 정리를 계속합니다. 화면은 `expires_at`이 지나면 상태를 다시 조회해 주세요(3-3).

### 3-2. 선택 제출 (새 API)

```
POST {AI}/api/v1/experience-map/sessions/{session_id}/requests/{request_id}/selection/stream
Authorization: Bearer {티켓}
Content-Type: application/json

{"selection_id": "s1", "candidate_ids": ["c1"]}
```

- **티켓:** 처음 받은 티켓은 5분이면 만료되니 **제출 직전에 조회 티켓**(`POST /ticket/read`)을 새로 받아 주세요. 사용 횟수가 늘지 않습니다. 턴 티켓도 됩니다.
- **`request_id`:** 선택 카드에 있던 값입니다. 새 요청이 아니라 원래 요청을 이어갑니다.
- **응답:** 채팅과 같은 SSE입니다. 보통 `node_status` → `commit_result` → `message_complete` → `processing_complete(completed)`.

| 이런 응답이 오면 | 의미 | 화면 |
| --- | --- | --- |
| `error` `selection_overlap` + `processing_complete(running)` | 고른 경험이 안 고른 경험과 같은 문장을 씀 | 카드 유지, `error.details.candidate_ids`의 후보도 함께 고르도록 안내 |
| `error` `selection_unavailable` | 기한이 지났거나 이미 처리됨 | 상태를 다시 조회해 화면 맞추기 |
| 404 JSON `request_not_found` | 없는 요청 | 상태를 다시 조회 |
| 422 JSON `invalid_request` | 빈 목록·중복 ID 등 | 입력 확인 |

### 3-3. 새로고침했을 때

`GET /sessions/{sid}/state`(또는 `GET /requests/{rid}`) 응답에 `selection` 필드가 생겼습니다.
값이 있으면 3-1과 같은 카드를 다시 띄우면 됩니다.

### 3-4. 카드가 떠 있을 때 중지하면

선택 대기 중에도 기존 중지 API(`POST /sessions/{sid}/requests/{rid}/cancel`)를 그대로 쓰면 됩니다.
서버가 그 자리에서 요청을 끝내므로(`failed`, `error.code = cancelled`) 바로 중지(10-7) 화면으로 바꾸고 새 요청을 받으면 됩니다. 편집 제한도 함께 풀립니다.
이미 제출한 선택이 저장까지 끝난 뒤라면 중지되지 않으니, 상태를 다시 조회해 반영 완료로 보여 주세요.

---

## 4. 선택 결과 보여주기 (새 기능)

선택이 끝난 메시지에 "선택된 경험 ⌄"를 그리는 데이터입니다.

- `GET /sessions/{sid}/messages` 각 메시지의 `selection`
- `GET /sessions/{sid}/requests/{rid}`의 `selection_result`

```json
{
  "selection_id": "s1",
  "candidates": [
    {"candidate_id": "c1", "summary": "결제 오류율 개선"},
    {"candidate_id": "c2", "summary": "상품 검색 속도 개선"}
  ],
  "selected_candidate_ids": ["c1"],
  "auto_selected": false
}
```

- `auto_selected: true`면 시간이 지나 전부 자동으로 고른 경우입니다.
- 선택이 없던 메시지에는 이 필드가 없습니다.

---

## 5. 오류·재시도

### 새로 생긴 오류

**스트림 열기 전 (HTTP 상태 + JSON `{statusCode, code, message}`)**

| 상태 | `code` | 화면 |
| --- | --- | --- |
| 422 | `attachment_unavailable` | `message` 표시, 파일 다시 첨부 |
| 422 | `attachment_too_large` | 100MB 초과. 크기 초과 토스트 |
| 503 | `attachment_resolve_failed` | `message` 표시, 잠시 뒤 다시 전송 |
| 409 | `idempotency_key_reused` | 같은 `request_id`로 다른 내용을 보냄. 새 티켓으로 전송 |

**스트림 중 (`error` 이벤트 → `processing_complete`)**

| `code` | 끝 상태 | 화면 |
| --- | --- | --- |
| `session_busy` | `failed` | 같은 활동에서 다른 요청 처리 중. 끝난 뒤 다시 보내도록 안내 |
| `selection_overlap` | `running` | 3-2 참고 |
| `selection_unavailable` | `running`/`failed` | 상태 다시 조회 |
| `commit_check_required` | `running` | 저장 여부 확인 중. 잠시 뒤 다시 조회 |

`error.message`는 사용자에게 그대로 보여줘도 되는 문장입니다.

### 재시도 버튼 (10-3 "다시 시도하기")

**언제 보여주나:** `GET /state`의 `retryable`(또는 `GET /requests/{rid}`의 `error.retryable`)이 `true`일 때만.
서버가 이렇게 정합니다.

- 그 활동의 **마지막 요청**이 실패했고
- AI·시간 초과·서버 오류처럼 다시 하면 달라질 수 있는 실패이고 (중지·활동 삭제 등은 `false`)
- 실패 후 **24시간** 안

**누르면:**

```
① POST {메인}/api/v1/experience-map/ticket   {block_id, request_id: 실패한 rid, attachment_ids: 처음과 같은 목록}
② POST {AI}/sessions/{sid}/retry/stream      본문 없음
```

- ①에 실패한 `request_id`를 넣어 턴 티켓을 받습니다. 새 요청이 아니라 **같은 요청을 다시** 실행합니다.
- 첨부가 있던 요청이면 `attachment_ids`를 **처음과 같은 순서로** 넣어 주세요(메인 서버가 다르면 거절). 값은 `GET /messages`의 첨부 `attachment_id`입니다.
- 원문·첨부 내용은 AI 서버에 저장된 것을 그대로 씁니다. `retry/stream`에는 본문을 보내지 않습니다.
- 응답은 채팅과 같은 SSE입니다. 같은 메시지 자리의 답변이 새 결과로 바뀝니다.
- 서버가 먼저 저장 기록을 확인해서, **이미 맵에 반영됐으면** 다시 실행하지 않고 `commit_result` → `message_complete` → `completed`로 끝냅니다(반영 완료).

| 이런 응답이 오면 | 의미 | 화면 |
| --- | --- | --- |
| 409 JSON `retry_not_allowed` | 마지막 요청이 아니거나 재시도할 수 없는 실패 | 버튼 숨기기 |
| 410 JSON `retry_expired` | 24시간이 지남 | 버튼 숨기고 새 메시지로 안내 |
| `error` `commit_check_failed` + `failed` | 저장 기록을 확인하지 못함 | 안내, 버튼 그대로(다시 누를 수 있음) |
| `error` `retry_not_allowed` | 이미 다른 탭에서 다시 시도 중 | 상태 다시 조회 |

---

## 6. 처리 실패 파일 표시 (새 기능, 10-2·9-1)

AI가 읽지 못한 첨부파일의 ID를 알려 줍니다. 그 파일 카드를 "처리 실패"로 그리면 됩니다.

**스트림 끝에서:** `processing_complete`에 `failed_attachment_ids`가 붙습니다(첨부 순서). 실패한 파일이 없으면 필드가 없습니다.

```
event: processing_complete
data: {"type": "processing_complete", "request_id": "r1", "status": "completed",
       "failed_attachment_ids": ["a2"]}
```

**새로고침 뒤:** `GET /messages`의 각 첨부에 `attachment_id`와 `failed`가 생겼습니다.

```json
"attachments": [
  {"attachment_id": "a1", "filename": "포트폴리오.pdf", "content_type": "application/pdf", "failed": false},
  {"attachment_id": "a2", "filename": "회고.docx", "content_type": "application/vnd...", "failed": true}
]
```

- 요청 전체가 성공해도 파일 하나는 실패할 수 있습니다(나머지 파일로 정리).
- 파일 카드의 "다시 시도"는 그 `attachment_id`를 입력창에 다시 넣는 것입니다. 다음 메시지의 티켓 `attachment_ids`에 넣으면 됩니다(메인 서버가 파일을 아직 보관 중일 때. 지워졌으면 다시 올리기).

---

## 7. 안 쓰는 것 / 달라진 동작

| 항목 | 변경 |
| --- | --- |
| `suggestion_ready`, `message_complete(response_kind="suggestion")` | 지금은 보내지 않습니다. 답변은 `response_kind="result"`만 옵니다 |
| `user_message` 500자 제한 | 없어졌습니다 |
| 스트림 끊김 | 탭을 닫아도 서버는 정리·저장을 끝까지 합니다. 다시 열면 상태 조회로 결과를 받습니다 |

---

## 참고: 화면 상태는 `processing_complete.status` 하나로

| `status` | 바로 앞 이벤트 | 화면 |
| --- | --- | --- |
| `completed` | `message_complete` | 답변 표시, 저장됐으면 맵 갱신 |
| `running` | `experience_selection_required` | 선택 카드 |
| `running` | `error` | 안내 후 잠시 뒤 다시 조회 |
| `failed` | `error` | 안내, 입력창 다시 활성화 |
