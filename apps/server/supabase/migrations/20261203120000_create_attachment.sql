-- ============================================================
-- 첨부파일 원본 메타데이터 (FO-187)
-- 원본은 GCS(attachments/{id})에 두고, 상태·만료·삭제 재시도만 DB에서 관리한다.
--
-- 상태: PENDING → READY → DELETE_PENDING → DELETED
--       PENDING → DELETE_PENDING (업로드 기한 만료·검증 실패·탈퇴)
--
-- expires_at
--   PENDING: 업로드 기한(발급 후 15분)
--   READY:   전송하지 않은 파일의 자동 삭제 시각(READY 후 24시간).
--            AI 서버가 처음 읽기를 요청하면 NULL로 바꿔 보관한다(FO-188).
--
-- 파일은 사용자에게 속하며 활동(블록)을 참조하지 않는다. 활동을 삭제해도 파일은 남는다.
-- 삭제 전에 object_key를 잃지 않도록 users를 ON DELETE CASCADE로 참조하지 않는다.
-- ============================================================
CREATE TABLE IF NOT EXISTS attachment (
    id UUID PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id),
    object_key TEXT NOT NULL,
    generation BIGINT NULL,
    filename VARCHAR(255) NULL,
    content_type VARCHAR(100) NOT NULL,
    size_bytes INT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    upload_url_expires_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NULL,
    next_delete_at TIMESTAMPTZ NULL,
    delete_attempts INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_attachment_object_key UNIQUE (object_key),
    CONSTRAINT chk_attachment_status
        CHECK (status IN ('PENDING', 'READY', 'DELETE_PENDING', 'DELETED')),
    CONSTRAINT chk_attachment_size_bytes CHECK (size_bytes > 0),
    CONSTRAINT chk_attachment_delete_attempts CHECK (delete_attempts >= 0),
    -- READY 이후에는 complete에서 확인한 GCS generation이 반드시 있어야 한다.
    CONSTRAINT chk_attachment_ready_generation
        CHECK (status NOT IN ('READY') OR generation IS NOT NULL),
    -- DELETED가 아니면 파일명을 유지하고, DELETED가 되면 비운다.
    CONSTRAINT chk_attachment_filename
        CHECK ((status = 'DELETED') = (filename IS NULL))
);

-- 발급 횟수(최근 1시간)와 사용자별 목록 조회
CREATE INDEX IF NOT EXISTS idx_attachment_user_id_created_at
    ON attachment (user_id, created_at DESC, id DESC);

-- 만료 처리 작업(PENDING·READY의 expires_at)
CREATE INDEX IF NOT EXISTS idx_attachment_status_expires_at
    ON attachment (status, expires_at)
    WHERE status IN ('PENDING', 'READY') AND expires_at IS NOT NULL;

-- GCS 삭제 작업
CREATE INDEX IF NOT EXISTS idx_attachment_next_delete_at
    ON attachment (next_delete_at)
    WHERE status = 'DELETE_PENDING';

-- Supabase 공개 API 역할이 첨부 정보를 읽거나 조작하지 못하도록 한다.
ALTER TABLE attachment ENABLE ROW LEVEL SECURITY;
