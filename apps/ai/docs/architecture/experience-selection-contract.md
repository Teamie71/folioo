# 경험 복수 선택 공개 계약 초안

작성자: 최진혁  
최초 작성일: 2026.12.20  
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.20 | 최진혁 | 경험 후보 선택 이벤트와 제출 데이터 초안 [FO-252] |
| 2026.12.21 | 최진혁 | 선택 시간 만료 시 모든 경험 자동 선택, 선택 결과 기록 형식 [FO-252] |
| 2026.12.21 | 최진혁 | 선택 제출 스트림 경로·재조회·오류 형식 확정 [FO-252] |
| 2026.12.21 | 최진혁 | 선택 대기 5분, 대기 중 중지 시 바로 종료 [FO-252] |

이 문서는 구현 중인 계약이다. 채팅 스트림은 선택이 필요하면 `experience_selection_required` 뒤 `processing_complete(running)`으로 끝난다.
선택 제출은 `POST /sessions/{session_id}/requests/{request_id}/selection/stream`(턴·조회 티켓 모두 가능)이며 SSE로 정리·저장 결과를 보낸다.
새로고침 시 `GET /state`·`GET /requests/{request_id}`의 `selection`으로 대기 중 선택을 다시 받는다.
없는 요청은 404, 본문 형식 오류는 422 JSON이다. 겹침·만료·이미 처리된 선택은 `error` 이벤트(`selection_overlap`·`selection_unavailable`)로 알린다.

## 선택 요청 이벤트

SSE 이벤트 이름과 JSON `type` 후보는 `experience_selection_required`다. 서버가 사용자·세션·활동·활동 버전·만료를 확인한 선택만 제공한다.

```json
{
  "type": "experience_selection_required",
  "request_id": "550e8400-e29b-41d4-a716-446655440000",
  "activity_id": "20",
  "activity_name": "인턴",
  "selection_id": "155e8400-e29b-41d4-a716-446655440000",
  "expires_at": "2026-12-20T12:00:00Z",
  "candidates": [
    {"candidate_id": "candidate-1", "summary": "결제 오류를 분석했습니다"},
    {"candidate_id": "candidate-2", "summary": "검수 업무를 자동화했습니다"}
  ]
}
```

`request_id`는 후보를 만든 원래 요청이다. 후보 ID는 해당 선택 안에서만 유효하다. 원문·인용 위치·사용자 ID는 공개 이벤트에 포함하지 않는다. 화면은 후보 순서대로 표시하고 하나 이상 복수 선택할 수 있다. 만료(`expires_at`, 5분, 화면설계서 10-5) 이후에는 제출할 수 없다. 서버는 상태 조회 때 만료된 선택을 모든 후보를 고른 것으로 보고 정리·저장까지 이어 실행한다. 화면은 `expires_at`이 지나면 상태를 다시 조회하고, 진행 중이면 완료될 때까지 다시 조회한다. 만료 전에 사용자가 중지하면 요청을 바로 닫고(`cancelled`), 새 채팅을 보내면 선택은 닫힌다(`selection_abandoned`).

한 `selection_id`는 표시한 후보·출처 내용에 고정된다. 내용이 바뀌면 서버는 새 `selection_id`로 선택지를 만들고, 기존 ID의 제출은 거절한다. 프론트가 별도 버전 값을 만들거나 전달하지 않는다.

## 선택 제출 본문

```json
{
  "selection_id": "155e8400-e29b-41d4-a716-446655440000",
  "candidate_ids": ["candidate-1", "candidate-2"]
}
```

하나 이상 선택해야 하며 중복 ID와 추가 필드는 허용하지 않는다. 인증 사용자·세션·활동은 클라이언트 본문을 신뢰하지 않고 서버의 인증 문맥에서 확인한다. 제출은 새 요청이 아니라 원래 요청을 이어 실행한다. 잘못된 후보·만료·활동 변경을 거절하고, 동시 제출은 한 번만 실행한다. 고른 경험이 고르지 않은 경험과 같은 문장을 쓰면 `selection_overlap`(`details.candidate_ids`에 함께 골라야 할 후보)으로 거절하고 선택 대기를 유지한다.

## 선택 결과

선택이 끝나면(직접 고름·시간 만료) 서버가 아래 기록을 남긴다. 요청 상태 조회의 `selection_result`, 대화 기록의 `messages[].selection`으로 제공하며 없으면 필드를 생략한다. 원문은 포함하지 않는다.

```json
{
  "selection_id": "155e8400-e29b-41d4-a716-446655440000",
  "candidates": [
    {"candidate_id": "candidate-1", "summary": "결제 오류를 분석했습니다"},
    {"candidate_id": "candidate-2", "summary": "검수 업무를 자동화했습니다"}
  ],
  "selected_candidate_ids": ["candidate-1", "candidate-2"],
  "auto_selected": true
}
```

화면은 이 값으로 "선택된 경험" 목록(고른 후보 ⊙, 고르지 않은 후보 −)을 그리고, `auto_selected`가 true이면 "대기 시간이 만료되어 파일 내의 모든 경험이 선택되었어요." 안내를 표시한다.

## 프론트 연동 시 확인할 항목

- 후보를 여러 개 체크하고 하나 이상 선택해야 완료 버튼을 활성화한다.
- 만료·활동 변경·이미 처리된 선택에 대한 오류 화면과 갱신 동작을 협의한다.
- 스트림 단절·새로고침 시 서버에서 대기 중인 선택을 복구하는 방법을 협의한다. SSE 이벤트 수신 자체가 선택이 영구 저장됐다는 보장은 아니다.
- 후보가 없거나 사용자가 선택을 취소할 때의 화면과 제출 동작은 별도 계약으로 정한다.
