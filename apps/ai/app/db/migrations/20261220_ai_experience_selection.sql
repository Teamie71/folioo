-- 프로그램 설명: 경험 후보 선택 대기 정보 저장
-- 작성자: 최진혁
-- 최초 작성일: 2026.12.20
-- 최근 수정일: 2026.12.21
-- 수정 이력:
-- | 날짜 | 수정자 | 수정 내용 |
-- | --- | --- | --- |
-- | 2026.12.20 | 최진혁 | 선택 대기 상태·원문 근거 저장 [FO-252] |
-- | 2026.12.21 | 최진혁 | 테이블 이름 오타(공백) 수정 [FO-252] |
-- 개발·운영 DB에는 사용자가 직접 적용한다.
BEGIN;
CREATE TABLE IF NOT EXISTS ai_experience_selection (
    selection_id uuid PRIMARY KEY,
    user_id bigint NOT NULL,
    session_id uuid NOT NULL,
    activity_id bigint NOT NULL,
    request_id uuid NOT NULL,
    activity_version bigint NOT NULL CHECK (activity_version >= 0),
    expires_at timestamptz NOT NULL,
    work jsonb NOT NULL,
    sources jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, request_id),
    FOREIGN KEY (user_id, session_id) REFERENCES ai_experience_session(user_id, session_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id, request_id) REFERENCES ai_experience_request(user_id, request_id) ON DELETE CASCADE
);
ALTER TABLE ai_experience_selection ENABLE ROW LEVEL SECURITY;
COMMIT;
