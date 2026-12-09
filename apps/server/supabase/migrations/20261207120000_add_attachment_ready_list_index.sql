-- FO-190: 첨부 목록 조회용 인덱스
--
-- GET /attachments는 사용자의 READY 파일만 최신순(created_at DESC, id DESC)으로 cursor 페이지네이션한다.
-- 기존 idx_attachment_user_id_created_at은 PENDING·DELETED 행까지 포함해, 삭제한 파일이 쌓이면
-- READY만 고르기 위해 읽는 행이 늘어난다. READY 행만 담은 부분 인덱스를 따로 둔다.
-- (기존 인덱스는 최근 1시간 발급 횟수 집계에 계속 쓴다.)
CREATE INDEX IF NOT EXISTS idx_attachment_ready_user_id_created_at
    ON attachment (user_id, created_at DESC, id DESC)
    WHERE status = 'READY';
