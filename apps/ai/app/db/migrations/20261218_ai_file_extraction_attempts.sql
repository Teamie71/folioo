-- 프로그램 설명: 파일 추출 시도 횟수 기록
-- 작성자: 최진혁
-- 최초 작성일: 2026.12.18
-- 최근 수정일: 2026.12.18
--
-- 수정 이력:
-- | 날짜 | 수정자 | 수정 내용 |
-- | --- | --- | --- |
-- | 2026.12.18 | 최진혁 | 실패·부분 실패 자동 재시도 한도를 위한 시도 횟수 추가 [FO-248] |
-- 20261217_ai_file_extraction.sql 적용 후 사용자가 직접 적용한다. 기존 기록은 0회로 시작한다.

BEGIN;

ALTER TABLE ai_file_extraction ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0;
ALTER TABLE ai_file_extraction DROP CONSTRAINT IF EXISTS ck_ai_file_extraction_attempts;
ALTER TABLE ai_file_extraction ADD CONSTRAINT ck_ai_file_extraction_attempts CHECK (attempt_count >= 0);

COMMIT;
