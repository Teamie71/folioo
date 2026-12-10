-- FO-219: 경험정리 AI 개편(스펙 1~5번)용 활동 단위 스키마
--
-- 버전과 되돌리기를 전체 맵이 아니라 활동(EXPERIENCE 블록) 단위로 다루고,
-- 활동 삭제 뒤에도 AI 요청 중단 통지와 늦게 도착한 commit 차단의 근거를 남긴다.
-- 마이그레이션은 서버 배포보다 먼저 적용되므로, 구버전 서버가 그대로 동작하도록 추가만 한다.

-- ============================================================
-- 1. experience_meta.activity_version
--    활동명·내용·블록 구조·순서가 바뀔 때마다 +1. 그룹 편집과 활동의 그룹 이동은 올리지 않는다.
-- ============================================================
ALTER TABLE experience_meta
    ADD COLUMN IF NOT EXISTS activity_version BIGINT NOT NULL DEFAULT 1
        CONSTRAINT chk_experience_meta_activity_version CHECK (activity_version >= 1);

-- 버전은 meta 행에 저장하므로, meta 행이 없는 활동(이관 데이터 등)을 채운다.
INSERT INTO experience_meta (block_id, block_kind)
SELECT b.id, b.kind
  FROM block b
 WHERE b.kind = 'EXPERIENCE'
   AND NOT EXISTS (SELECT 1 FROM experience_meta m WHERE m.block_id = b.id);

-- ============================================================
-- 2. ai_activity_commit_log: 활동별 최신 AI 반영 1건의 되돌리기 기록
--    기존 ai_commit_log(사용자당 1건)는 구버전 서버가 배포 사이에 쓰므로 남겨 두고 FO-237에서 지운다.
--    block_id 단독 PK라 활동 삭제 CASCADE에도 이 인덱스를 쓴다.
-- ============================================================
CREATE TABLE IF NOT EXISTS ai_activity_commit_log (
    block_id BIGINT PRIMARY KEY,
    block_kind block_kind_enum NOT NULL DEFAULT 'EXPERIENCE'
        CONSTRAINT chk_ai_activity_commit_log_block_kind CHECK (block_kind = 'EXPERIENCE'),
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id UUID NOT NULL,
    previous_version BIGINT NOT NULL,
    committed_version BIGINT NOT NULL,
    previous_activity_version BIGINT NOT NULL,
    committed_activity_version BIGINT NOT NULL,
    created_block_ids BIGINT[] NOT NULL DEFAULT '{}',
    updated_blocks JSONB NULL,
    deleted_blocks JSONB NULL,
    moved_blocks JSONB NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (block_id, block_kind) REFERENCES block(id, kind) ON DELETE CASCADE
);

-- 맵 조회에서 사용자의 되돌리기 가능 요청을 찾는다.
CREATE INDEX IF NOT EXISTS idx_ai_activity_commit_log_user_id
    ON ai_activity_commit_log(user_id);
-- 24시간이 지난 기록을 정리한다.
CREATE INDEX IF NOT EXISTS idx_ai_activity_commit_log_created_at
    ON ai_activity_commit_log(created_at);

ALTER TABLE ai_activity_commit_log ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 3. ai_experience_request: 활동 버전 (AI 서버가 기록)
--    기존 base_map_version·committed_version과 대칭. 배포 전 요청은 NULL이다.
-- ============================================================
ALTER TABLE ai_experience_request
    ADD COLUMN IF NOT EXISTS base_activity_version BIGINT NULL,
    ADD COLUMN IF NOT EXISTS committed_activity_version BIGINT NULL;

-- ============================================================
-- 4. ai_commit_request.block_id
--    같은 request_id 재전송이 같은 활동인지 대조한다. 활동 삭제 뒤에도 결과를 조회할 수 있게 FK는 두지 않는다.
-- ============================================================
ALTER TABLE ai_commit_request
    ADD COLUMN IF NOT EXISTS block_id BIGINT NULL;

-- ============================================================
-- 5. ai_experience_session(block_id) 인덱스
--    PK가 (user_id, block_id)라 block_id만으로 찾는 활동 삭제 CASCADE가 테이블 전체를 훑는다.
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_ai_experience_session_block_id
    ON ai_experience_session(block_id);

-- ============================================================
-- 6. ai_request_cancel_event: 활동 삭제 시 AI 요청 중단 통지 outbox
--    활동을 지우면 block → session → request가 CASCADE로 사라지므로, 삭제 트랜잭션에서 진행 중인 요청을
--    여기 먼저 기록한다. 삭제 뒤에도 남아야 하므로 block·session·request에는 FK를 두지 않는다.
--    (1) 커밋 뒤 AI 서버 중단 API 호출과 재전송, (2) 늦게 도착한 commit 차단의 근거로 쓴다.
--    AI 서버는 202 accepted만 돌려주므로 응답 상태 컬럼은 두지 않는다.
-- ============================================================
CREATE TABLE IF NOT EXISTS ai_request_cancel_event (
    event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id UUID NOT NULL,
    session_id UUID NOT NULL,
    block_id BIGINT NOT NULL,
    reason VARCHAR(30) NOT NULL DEFAULT 'activity_deleted',
    delivery_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    attempts INT NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_error TEXT NULL,
    delivered_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ai_request_cancel_event_request UNIQUE (user_id, request_id),
    CONSTRAINT chk_ai_request_cancel_event_reason CHECK (reason IN ('activity_deleted')),
    CONSTRAINT chk_ai_request_cancel_event_delivery_status
        CHECK (delivery_status IN ('PENDING', 'DELIVERED', 'GAVE_UP')),
    CONSTRAINT chk_ai_request_cancel_event_attempts CHECK (attempts >= 0),
    CONSTRAINT chk_ai_request_cancel_event_delivered_at
        CHECK ((delivery_status = 'DELIVERED') = (delivered_at IS NOT NULL))
);

-- 재전송 작업이 보낼 차례인 통지를 찾는다.
CREATE INDEX IF NOT EXISTS idx_ai_request_cancel_event_pending
    ON ai_request_cancel_event(next_attempt_at)
    WHERE delivery_status = 'PENDING';
-- 보관 기간(7일)이 지난 행을 정리한다.
CREATE INDEX IF NOT EXISTS idx_ai_request_cancel_event_created_at
    ON ai_request_cancel_event(created_at);

ALTER TABLE ai_request_cancel_event ENABLE ROW LEVEL SECURITY;
