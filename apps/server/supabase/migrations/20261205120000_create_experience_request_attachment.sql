-- FO-188: 경험정리 AI 요청(턴)과 첨부파일 원본의 연결
--
-- 티켓을 발급할 때 첨부를 요청에 연결하고, AI 서버는 이 연결이 있는 첨부만 읽을 수 있다(resolve).
-- ai_experience_request는 티켓 발급 뒤 AI 서버가 만들므로 이 테이블을 참조하는 FK는 걸지 않는다.
--
-- - 턴당 첨부 1개: (user_id, request_id)가 PK다. 개수를 늘리려면 PK와 첨부 순서를 바꿔야 한다.
-- - 활동(EXPERIENCE 블록)이 삭제되면 연결만 지운다. attachment의 상태와 expires_at은 바꾸지 않는다.
--   AI가 이미 읽은 파일(expires_at = NULL)은 보관하고, 읽지 않은 파일은 expires_at에 따라 정리한다(FO-190).
-- - attachment는 물리 삭제하지 않으므로(DELETED로 남긴다) cascade하지 않는다.
-- - ticket_expires_at: 이 연결로 발급한 마지막 티켓의 만료 시각. 정리 작업은 유효한 티켓이 있는
--   첨부를 만료 처리하지 않는다(FO-190).
CREATE TABLE IF NOT EXISTS experience_request_attachment (
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id UUID NOT NULL,
    attachment_id UUID NOT NULL REFERENCES attachment(id),
    block_id BIGINT NOT NULL,
    block_kind block_kind_enum NOT NULL DEFAULT 'EXPERIENCE' CHECK (block_kind = 'EXPERIENCE'),
    ticket_expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, request_id),
    FOREIGN KEY (block_id, block_kind) REFERENCES block(id, kind) ON DELETE CASCADE
);

-- 첨부 삭제·정리 작업에서 사용 중인 연결을 찾는다.
CREATE INDEX IF NOT EXISTS idx_experience_request_attachment_attachment
    ON experience_request_attachment(attachment_id, ticket_expires_at);

-- 활동 삭제 시 cascade 대상을 찾는다.
CREATE INDEX IF NOT EXISTS idx_experience_request_attachment_block
    ON experience_request_attachment(block_id);

ALTER TABLE experience_request_attachment ENABLE ROW LEVEL SECURITY;
