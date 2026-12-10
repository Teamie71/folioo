-- FO-233: 경험정리 한 턴에 첨부 여러 개(최대 5개)와 첨부 순서
--
-- 사용자가 "첫 번째 문서를 보고 ..."처럼 순서로 파일을 가리킬 수 있도록, 첨부한 순서를 position(0부터)으로
-- 저장하고 티켓·resolve에서 같은 순서로 돌려준다. 개수 상한(5개)은 애플리케이션 정책으로 검사한다.
--
-- position DEFAULT 0: 마이그레이션 적용 뒤 서버 배포 전까지 구버전 서버가 position 없이 1개씩 넣으므로 둔다.
-- 활동 삭제 시 연결만 CASCADE로 지우는 정책은 그대로다(attachment와 GCS 원본은 유지).
--
-- 다시 적용해도 실패하지 않게 썼다. PK는 이름이 아니라 실제 PK 제약을 찾아 바꾼다.
ALTER TABLE experience_request_attachment
    ADD COLUMN IF NOT EXISTS position SMALLINT NOT NULL DEFAULT 0
        CONSTRAINT chk_experience_request_attachment_position CHECK (position >= 0);

DO $$
DECLARE
    pk_name TEXT;
    pk_columns TEXT[];
BEGIN
    SELECT c.conname,
           ARRAY(
               SELECT a.attname::TEXT
                 FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
                 JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
                ORDER BY k.ord
           )
      INTO pk_name, pk_columns
      FROM pg_constraint c
     WHERE c.conrelid = 'experience_request_attachment'::regclass
       AND c.contype = 'p';

    IF pk_columns IS DISTINCT FROM ARRAY['user_id', 'request_id', 'attachment_id'] THEN
        IF pk_name IS NOT NULL THEN
            EXECUTE format('ALTER TABLE experience_request_attachment DROP CONSTRAINT %I', pk_name);
        END IF;
        ALTER TABLE experience_request_attachment
            ADD CONSTRAINT experience_request_attachment_pkey
                PRIMARY KEY (user_id, request_id, attachment_id);
    END IF;

    -- 한 요청 안에서 같은 순서 번호를 두 번 쓰지 않는다. resolve는 이 인덱스로 순서대로 읽는다.
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint
         WHERE conrelid = 'experience_request_attachment'::regclass
           AND conname = 'uq_experience_request_attachment_position'
    ) THEN
        ALTER TABLE experience_request_attachment
            ADD CONSTRAINT uq_experience_request_attachment_position
                UNIQUE (user_id, request_id, position);
    END IF;
END $$;
