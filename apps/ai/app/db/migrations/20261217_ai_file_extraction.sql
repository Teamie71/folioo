-- 프로그램 설명: 파일 추출 기록과 페이지·구간별 원문 저장
-- 작성자: 최진혁
-- 최초 작성일: 2026.12.17
-- 최근 수정일: 2026.12.17
--
-- 수정 이력:
-- | 날짜 | 수정자 | 수정 내용 |
-- | --- | --- | --- |
-- | 2026.12.17 | 최진혁 | 추출 기록·구간과 실행권 제약 추가 [FO-248] |
-- 메인 서버의 attachment 테이블 생성 이후 사용자가 직접 적용한다.

BEGIN;

CREATE TABLE IF NOT EXISTS ai_file_extraction (
    id uuid PRIMARY KEY,
    user_id integer NOT NULL,
    attachment_id uuid NOT NULL REFERENCES attachment(id),
    source_version text NOT NULL CHECK (length(source_version) > 0),
    pipeline_version text NOT NULL CHECK (length(pipeline_version) > 0),
    extractor text NOT NULL CHECK (extractor IN ('parser', 'pyzerox')),
    status text NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'partial', 'failed')),
    unit_count integer CHECK (unit_count >= 0),
    owner_token uuid,
    lease_expires_at timestamptz,
    error_code text,
    error_message text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_ai_file_extraction_version UNIQUE (user_id, attachment_id, source_version, pipeline_version),
    CONSTRAINT ck_ai_file_extraction_owner CHECK (
        (status = 'running' AND owner_token IS NOT NULL AND lease_expires_at IS NOT NULL)
        OR (status <> 'running' AND owner_token IS NULL AND lease_expires_at IS NULL)
    ),
    CONSTRAINT ck_ai_file_extraction_error CHECK (
        (status = 'failed' AND error_code IS NOT NULL AND length(error_code) > 0)
        OR (status <> 'failed' AND error_code IS NULL AND error_message IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS ai_file_extraction_unit (
    id uuid PRIMARY KEY,
    extraction_id uuid NOT NULL REFERENCES ai_file_extraction(id) ON DELETE CASCADE,
    unit_no integer NOT NULL CHECK (unit_no >= 1),
    location_type text NOT NULL CHECK (location_type IN ('original_page', 'converted_page', 'segment')),
    text text NOT NULL DEFAULT '',
    status text NOT NULL CHECK (status IN ('completed', 'empty', 'failed')),
    error_code text,
    error_message text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_ai_file_extraction_unit_number UNIQUE (extraction_id, unit_no),
    CONSTRAINT ck_ai_file_extraction_unit_error CHECK (
        (status = 'failed' AND error_code IS NOT NULL AND length(error_code) > 0)
        OR (status <> 'failed' AND error_code IS NULL AND error_message IS NULL)
    ),
    CONSTRAINT ck_ai_file_extraction_unit_empty CHECK (status <> 'empty' OR text = '')
);

-- Supabase 공개 API 역할에 원문을 노출하지 않는다.
ALTER TABLE ai_file_extraction ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_file_extraction_unit ENABLE ROW LEVEL SECURITY;

COMMIT;
