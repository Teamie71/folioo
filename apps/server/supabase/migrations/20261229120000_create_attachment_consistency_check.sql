-- ============================================================
-- 첨부 GCS·DB 불일치 점검 작업 상태 (FO-192)
--
-- 하루 한 번 GCS attachments/와 attachment 테이블을 비교하는 작업의 실행 상태를 한 행에 둔다.
--
-- lease_until·lease_token
--   서버가 여러 대(blue-green 전환 중 포함)여도 한 서버만 점검하도록 이 행을 UPDATE로 선점한다.
--   세션 advisory lock은 transaction pooler에서 믿을 수 없어 쓰지 않는다.
--   점검이 실패하면 lease_until을 재시도 시각으로 두어 바로 다시 돌지 않게 한다.
-- last_succeeded_at
--   마지막 성공 시각. 이 값이 오래되면 점검이 멈췄다고 알린다.
-- last_summary·last_fingerprint
--   마지막 점검 결과(유형별 건수와 첨부 id 샘플)와 결과 지문.
--   같은 불일치가 이어지면 지문이 같아 다시 알리지 않는다.
-- failure_alerted_at·stall_alerted_at
--   실패·지연 알림을 하루 한 번만 보내기 위한 마지막 알림 시각.
--
-- 파일명·서명 URL·버킷 이름은 저장하지 않는다.
-- ============================================================
CREATE TABLE IF NOT EXISTS attachment_consistency_check (
    id SMALLINT PRIMARY KEY,
    lease_until TIMESTAMPTZ NULL,
    lease_token UUID NULL,
    last_started_at TIMESTAMPTZ NULL,
    last_succeeded_at TIMESTAMPTZ NULL,
    last_failed_at TIMESTAMPTZ NULL,
    last_error TEXT NULL,
    last_summary JSONB NULL,
    last_fingerprint TEXT NULL,
    last_alerted_at TIMESTAMPTZ NULL,
    failure_alerted_at TIMESTAMPTZ NULL,
    stall_alerted_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- 작업 상태는 한 행만 둔다.
    CONSTRAINT chk_attachment_consistency_check_single_row CHECK (id = 1)
);

INSERT INTO attachment_consistency_check (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Supabase 공개 API 역할이 작업 상태를 읽거나 조작하지 못하도록 한다.
ALTER TABLE attachment_consistency_check ENABLE ROW LEVEL SECURITY;
