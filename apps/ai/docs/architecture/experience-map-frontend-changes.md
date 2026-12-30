# 경험정리 채팅 프론트 작업 요청

프로그램 설명: 새 경험정리 에이전트 연결로 프론트가 작업해야 할 채팅·경험 선택·재시도·첨부 변경 요청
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
| 2026-12-21 | 최진혁 | 바로 작업할 수 있게 체크리스트·화면별 정리로 다시 씀 [FO-252] |
| 2026-12-21 | 최진혁 | 재시도 여부는 상태 조회로 확인, 자동 선택 중 재조회, 누락 오류 코드 보완 [FO-252] |

> 기존 [경험맵 계약](experience-map-api-spec.md)에서 **바뀐 것만** 적었습니다.
> 티켓 발급, SSE 형식·헤더, `processing_started`·`commit_result`·`message_complete`, 대화·상태 조회, 취소, 되돌리기는 **그대로**입니다.
> 화면 번호(10-3, 12-3 등)는 화면설계서 v.3A 기준입니다.
> AI 서버 경로는 모두 `{AI}/api/v1/experience-map` 아래입니다. 본문에서 `/sessions/...`로 줄여 쓴 경로도 같습니다.

---

## 0. 체크리스트

| # | 할 일 | 종류 | 화면 |
| --- | --- | --- | --- |
| 1 | 첨부파일을 메인 서버로 올리고 티켓에 ID 넣기 | 변경 | 12 |
| 2 | 진행 문구(`node_status`) 새 이름 받기 | 변경 | 11 |
| 3 | 경험 선택 카드 띄우고 제출하기 | **새 기능** | 10-5, 10-6 |
| 4 | "선택된 경험 ⌄" 결과 보여주기 | **새 기능** | 10-6 |
| 5 | "다시 시도하기" 버튼 연결 | **새 기능** | 10-3 |
| 6 | 처리 실패 파일 카드 표시 | **새 기능** | 10-2, 9-1 |
| 7 | 새 오류 코드 처리 | 변경 | - |
| 8 | 안 쓰는 것 정리 | 정리 | - |

**가장 중요한 규칙:** 화면 상태는 스트림 마지막 `processing_complete.status` 하나로 정합니다.

| `status` | 바로 앞 이벤트 | 화면 |
| --- | --- | --- |
| `completed` | `message_complete` | 답변 표시. `commit_result`가 왔으면 맵 갱신 |
| `running` | `experience_selection_required` | 경험 선택 카드 (3번) |
| `running` | `error` | 안내 후 잠시 뒤 상태 다시 조회 |
| `failed` | `error` | 안내, 입력창 다시 활성화. `retryable`이면 재시도 버튼 (5번) |

---

## 1. 첨부파일은 메인 서버로

**전:** `chat/stream`의 multipart `files` part로 파일을 직접 보냄 (1개, 5MB)
**후:** 메인 서버에 올리고, 티켓 발급 때 **ID만** 넘김

```
① POST {메인}/attachments                         {filename, content_type, size_bytes}
② PUT  {① 응답의 upload_url}                       (① 응답의 headers 그대로)
③ POST {메인}/attachments/{attachment_id}/complete
④ POST {메인}/api/v1/experience-map/ticket        {block_id, attachment_ids: [id1, id2]}
⑤ POST {AI}/api/v1/experience-map/sessions/{sid}/chat/stream   multipart에 request part만
```

```
request = {"user_message": "이 자료로 경험 정리해줘", "view": "map"}
```

- `attachment_ids`는 **사용자가 첨부한 순서대로** 넣어 주세요. 사용자가 "첫 번째 파일"이라고 하면 이 순서를 씁니다.
- 제한: 한 메시지에 **최대 5개**, **1개당 100MB**, 형식은 PDF·PNG·JPG/JPEG·DOCX·PPTX·TXT·MD
- 100MB를 넘는 파일은 **화면에서 첨부를 막고** 크기 초과 토스트(12-3)를 보여 주세요.
- `files` part를 보내면 422입니다. `request`의 `request_id`는 필요 없습니다(티켓 값을 씁니다).

---

## 2. 진행 문구 (`node_status`)

형식은 같고 `node` 값만 바뀌었습니다. **가장 최근 `running` 이벤트의 `phrase`를 그대로** 보여주면 됩니다.

| `node` | `phrase` |
| --- | --- |
| `agent` | 요청 내용을 살펴보고 있어요. |
| `conversation_lookup` | 이전 대화를 확인하고 있어요. |
| `experience_lookup` | 경험 맵을 확인하고 있어요. |
| `file_lookup` | 첨부파일을 읽고 있어요. |
| `experience_organize` | 경험을 정리하고 있어요. |
| `commit` | 경험 맵에 저장하고 있어요. |

- 옛 이름(`router`, `structure`, `validate` 등)은 오지 않습니다.
- 어떤 단계가 몇 번, 어떤 순서로 나올지는 AI가 정합니다. 순서를 가정하지 마세요.

---

## 3. 경험 선택 카드 (새 기능)

자료 하나에 경험이 **2개 이상**이면 AI가 바로 저장하지 않고 사용자에게 고르게 합니다.
1개면 이 과정 없이 바로 저장합니다(지금과 같음).

### 3-1. 카드 받기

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

- `candidates[].summary`를 체크박스로 보여주세요. **1개 이상** 골라야 완료 버튼이 켜집니다.
- 이때 `status: "running"`은 실패가 아니라 **"사용자 선택을 기다리는 중"** 입니다. 입력창은 계속 잠가 두세요.
- 카드는 `expires_at`(**5분 뒤**)까지만 유효합니다. 그때까지 안 고르면 서버가 **전부 골라서** 정리를 계속합니다. 화면을 닫아도 15초 안팎으로 시작합니다.
  → 화면은 `expires_at`이 지나면 `GET /sessions/{sid}/state`를 다시 조회해 주세요. 자동 선택 뒤 정리·저장이 아직 진행 중이면 `status: "running"`이 오니, 잠시 뒤 다시 조회하면 결과가 나옵니다.

### 3-2. 제출하기 (새 API)

```
POST {AI}/api/v1/experience-map/sessions/{session_id}/requests/{request_id}/selection/stream
Authorization: Bearer {티켓}
Content-Type: application/json

{"selection_id": "s1", "candidate_ids": ["c1"]}
```

- **티켓:** 처음 받은 턴 티켓은 5분이면 만료됩니다. **제출 직전에 조회 티켓**(`POST {메인}/api/v1/experience-map/ticket/read`)을 새로 받아 주세요. 사용 횟수가 늘지 않습니다.
- **`request_id`:** 카드에 있던 값입니다. 새 요청이 아니라 원래 요청을 이어갑니다.
- **응답:** 채팅과 같은 SSE입니다. 보통 `node_status` → `commit_result` → `message_complete` → `processing_complete(completed)`.

| 응답 | 의미 | 화면 |
| --- | --- | --- |
| `error` `selection_overlap` + `running` | 고른 경험이 안 고른 경험과 같은 문장을 씀 | 카드 유지. `error.details.candidate_ids`의 후보도 함께 고르도록 안내 |
| `error` `selection_unavailable` | 기한이 지났거나 이미 처리됨 | 상태 다시 조회 |
| 404 JSON `request_not_found` | 없는 요청 | 상태 다시 조회 |
| 422 JSON `invalid_request` | 빈 목록·중복 ID 등 | 입력 확인 |

### 3-3. 새로고침했을 때

`GET /sessions/{sid}/state`(또는 `GET /sessions/{sid}/requests/{rid}`)에 `selection` 필드가 있으면 3-1과 **같은 카드**를 다시 띄우면 됩니다.

### 3-4. 카드가 떠 있을 때 중지 (13-2)

기존 취소 API `POST /sessions/{sid}/requests/{rid}/cancel`를 그대로 씁니다.

- 서버가 그 자리에서 요청을 끝냅니다(`failed`, `error.code = "cancelled"`). 바로 중지 화면(10-7)으로 바꾸고 입력창을 풀어 주세요.
- 이미 제출한 선택이 저장까지 끝난 뒤라면 중지되지 않습니다. 상태를 다시 조회해 반영 완료로 보여 주세요.

---

## 4. "선택된 경험 ⌄" 보여주기 (새 기능)

선택이 끝난 메시지 아래에 고른 결과를 그리는 데이터입니다.

- `GET /sessions/{sid}/messages` → 각 메시지의 `selection`
- `GET /sessions/{sid}/requests/{rid}` → `selection_result`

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

- `candidates` 전체를 보여주고, `selected_candidate_ids`에 있으면 고름(⊙), 없으면 안 고름(−)으로 표시합니다.
- `auto_selected: true`면 시간이 지나 자동으로 전부 고른 경우입니다. 10-6 문구 "대기 시간이 만료되어 파일 내의 모든 경험이 선택되었어요."를 보여 주세요.
- 선택이 없던 메시지에는 이 필드가 없습니다.

---

## 5. "다시 시도하기" 버튼 (새 기능, 10-3)

### 언제 보여주나

`GET /sessions/{sid}/state`의 `retryable`(또는 `GET /requests/{rid}`의 `error.retryable`)이 **`true`일 때만** 보여 주세요.
서버는 아래가 모두 맞을 때만 `true`를 줍니다. 프론트가 따로 계산할 필요는 없습니다.

> **주의:** 스트림 중 `error` 이벤트의 `error.retryable`은 항상 `false`입니다. 버튼을 보일지는 스트림이 `failed`로 끝난 뒤 **상태 조회의 `retryable`** 로 정해 주세요.

- 그 활동의 **마지막 요청**이 실패했다
- AI 오류·시간 초과·서버 오류처럼 **다시 하면 달라질 수 있는** 실패다 (중지·활동 삭제 등은 `false`)
- 실패하고 **24시간이 안 지났다**

### 누르면

```
① POST {메인}/api/v1/experience-map/ticket   {block_id, request_id: 실패한 rid, attachment_ids: 처음과 같은 목록}
② POST {AI}/api/v1/experience-map/sessions/{sid}/retry/stream   본문 없음
```

- ①의 `request_id`는 **실패한 요청의 ID**입니다. 새 요청이 아니라 같은 요청을 다시 실행합니다.
- 첨부가 있던 요청이면 `attachment_ids`를 **처음과 같은 순서로** 넣어 주세요. 다르면 메인 서버가 거절합니다. 값은 `GET /messages`의 첨부 `attachment_id`입니다.
- 원문·첨부 내용은 서버에 저장된 것을 씁니다. ②에는 본문을 보내지 않습니다.
- 응답은 **채팅과 같은 SSE**입니다. 같은 메시지 자리의 답변이 새 결과로 바뀝니다(대화가 하나 더 생기지 않음).
- 서버가 먼저 저장 기록을 확인해서 **이미 맵에 반영됐으면** 다시 실행하지 않고 `commit_result` → `message_complete` → `completed`로 끝냅니다(반영 완료).

| 응답 | 의미 | 화면 |
| --- | --- | --- |
| 409 JSON `retry_not_allowed` | 마지막 요청이 아니거나 다시 할 수 없는 실패 | 버튼 숨기기 |
| 410 JSON `retry_expired` | 24시간 지남 | 버튼 숨기고 새 메시지로 보내도록 안내 |
| `error` `commit_check_failed` + `failed` | 저장 기록을 확인하지 못함 | 안내, 버튼 유지(다시 누를 수 있음) |
| `error` `retry_not_allowed` | 다른 탭에서 이미 다시 시도 중 | 상태 다시 조회 |

---

## 6. 처리 실패 파일 카드 (새 기능, 10-2·9-1)

AI가 **읽지 못한 첨부파일**을 알려 줍니다. 그 파일 카드만 "처리 실패"로 그리면 됩니다.
요청 전체가 성공해도 파일 하나는 실패할 수 있습니다(나머지 파일로 정리를 끝냄).

**스트림 끝에서:** `processing_complete`에 `failed_attachment_ids`가 붙습니다(첨부 순서). 실패한 파일이 없으면 필드가 없습니다.

```
event: processing_complete
data: {"type": "processing_complete", "request_id": "r1", "status": "completed",
       "failed_attachment_ids": ["a2"]}
```

**새로고침 뒤:** `GET /sessions/{sid}/messages`의 각 첨부에 `attachment_id`와 `failed`가 있습니다.

```json
"attachments": [
  {"attachment_id": "a1", "filename": "포트폴리오.pdf", "content_type": "application/pdf", "failed": false},
  {"attachment_id": "a2", "filename": "회고.docx", "content_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "failed": true}
]
```

- 이 기능 전에 보낸 옛 메시지의 첨부는 `attachment_id`가 `null`이고 `failed`가 `false`입니다.
- 카드의 "다시 시도"는 그 `attachment_id`를 **입력창에 다시 넣는 것**입니다. 다음 메시지 티켓의 `attachment_ids`에 넣으면 됩니다.
- 메인 서버에서 파일이 이미 지워졌으면 티켓 발급이 거절되니, 그때는 파일을 다시 올리도록 안내해 주세요.

---

## 7. 새 오류 코드

`error.message`는 사용자에게 그대로 보여줘도 되는 문장입니다.

**스트림을 열기 전** (HTTP 상태 + JSON `{statusCode, code, message}`)

| 상태 | `code` | 화면 |
| --- | --- | --- |
| 422 | `attachment_too_large` | 100MB 초과. 크기 초과 토스트(12-3) |
| 422 | `attachment_unavailable` | 파일 다시 첨부 |
| 503 | `attachment_resolve_failed` | 잠시 뒤 다시 전송 |
| 409 | `idempotency_key_reused` | 같은 `request_id`로 다른 내용. 새 티켓으로 전송 |
| 409 | `retry_not_allowed` | 5번 참고 |
| 410 | `retry_expired` | 5번 참고 |

**스트림 중** (`error` 이벤트 → `processing_complete`)

| `code` | 끝 상태 | 화면 |
| --- | --- | --- |
| `session_busy` | `failed` | 같은 활동에서 다른 요청 처리 중. 끝난 뒤 다시 보내도록 안내 |
| `cancelled` | `failed` | 중지 화면(10-7) |
| `selection_overlap` | `running` | 3-2 참고 |
| `selection_unavailable` | `running`/`failed` | 상태 다시 조회 |
| `commit_check_required` | `running` | 저장 여부 확인 중. 잠시 뒤 다시 조회 |
| `commit_check_failed` | `failed` | 5번 참고 |
| `request_in_progress` | `running` | 같은 요청이 이미 처리 중. 잠시 뒤 상태 다시 조회 |
| `retry_required` | `failed` | 실패한 요청 ID로 채팅을 다시 보냄. 재시도는 `retry/stream`(5번)으로 |
| `activity_deleted` | `failed` | 활동이 삭제·변경됨. 맵 화면 새로고침 |
| 그 밖의 코드 | `failed` | `error.message` 그대로 표시. 재시도 버튼은 상태 조회의 `retryable`로 판단 |

**대화 기록에만 남는 실패 코드** (`GET /requests/{rid}`의 `error.code`)

| `code` | 의미 |
| --- | --- |
| `selection_abandoned` | 선택 카드가 떠 있던 요청이 새 요청으로 닫힘 |
| `selection_undelivered` | 카카오에서 시작한 요청의 선택 목록을 카카오에 보내지 못함 (재시도 가능) |
| `input_expired` / `execution_interrupted` | 기다리던 답변이 기한을 넘김 / 서버 처리 중단 (`execution_interrupted`는 재시도 가능) |

---

## 8. 안 쓰는 것 / 달라진 동작

| 항목 | 변경 |
| --- | --- |
| `suggestion_ready`, `message_complete(response_kind="suggestion")` | 보내지 않습니다. 답변은 `response_kind="result"`만 옵니다 |
| `user_message` 500자 제한 | 없어졌습니다 |
| 스트림 끊김 | 탭을 닫아도 서버는 정리·저장을 끝까지 합니다. 다시 열면 상태 조회로 결과를 받습니다 |

---

## 메인 서버 쪽 확인 필요 (참고)

프론트 작업과 함께 맞춰야 하는 메인 서버 항목입니다. 진행 상황은 메인 서버 담당자에게 확인해 주세요.

- 첨부 티켓 기능 켜기(`ATTACHMENT_TICKET_ENABLED=true`) — 꺼져 있으면 1번의 `attachment_ids`가 거절됩니다
- 업로드 단계의 100MB 제한
- 활동 상태(`activity-status`)에 "선택 대기" 추가 — 맵 화면의 선택 대기 토스트(16)용
