-- 프로그램 설명: 사용자 원문 선저장과 요청별 대화 중복 방지
-- 작성자: 최진혁
-- 최초 작성일: 2026.12.16
-- 최근 수정일: 2026.12.17
-- 수정 이력:
-- | 날짜 | 수정자 | 수정 내용 |
-- | --- | --- | --- |
-- | 2026.12.16 | 최진혁 | 원문 선저장 상태·요청별 메시지 유일성 추가 [FO-247] |
-- | 2026.12.17 | 최진혁 | 기존 컬럼과 요청별 유일 조건으로 단순화 [FO-247] |
--
-- 기존 AI 메시지 migration 및 메인 서버의 활동 버전 migration 적용 후 실행한다.
-- 기존 중복 기록의 정리는 사용자가 먼저 수행한다. 이 SQL은 기록을 삭제·병합하지 않는다.
-- 중복이 남아 있으면 유일 인덱스 생성이 실패하고 전체 변경은 확정되지 않는다.

BEGIN;

ALTER TABLE ai_experience_message
    DROP CONSTRAINT IF EXISTS ai_experience_message_status_check;
ALTER TABLE ai_experience_message
    ADD CONSTRAINT ai_experience_message_status_check
    CHECK (status IN ('running', 'completed', 'failed'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_experience_message_request
    ON ai_experience_message(user_id, request_id);

COMMIT;
