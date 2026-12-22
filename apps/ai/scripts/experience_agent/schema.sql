-- 경험정리 로컬 개발용 스키마
-- 작성자: 미확인
-- 최초 작성일: 미확인
-- 최근 수정일: 2026.12.18
-- 수정 이력:
-- | 날짜 | 수정자 | 수정 내용 |
-- | --- | --- | --- |
-- | 2026.12.16 | 최진혁 | 활동 버전·선저장 상태·요청별 메시지 유일성 반영 [FO-247] |
-- | 2026.12.17 | 최진혁 | 파일 추출 저장 테이블 반영 [FO-248] |
-- | 2026.12.17 | 최진혁 | 요청별 단일 메시지·중복 선언 정리, 실제 DB(메인+AI migration) 구조와 맞춤 [FO-247] |
-- | 2026.12.18 | 최진혁 | 파일 추출 시도 횟수 반영 [FO-248] |
--
-- 출처: docs/architecture/experience-map-api-spec.md 3-1 ~ 3-4
--
-- ⚠️ 이 파일은 **로컬 개발·테스트 전용**이다. 실제 DB 구조는 메인 서버의
-- supabase/migrations 와 AI 의 app/db/migrations 가 정하며, 이 파일은 그것을 대신하지 않는다.
-- 두 migration 을 날짜순으로 적용한 구조와 같게 유지한다(맨 아래 3-7 참고).
-- 실제 개발 DB 가 migration 을 모두 적용했는지는 조회 전용 SQL 로 따로 확인한다(DB 를 바꾸지 않음).
--
-- 포함하지 않는 것: users, block, block_kind, experience_meta 등 메인 서버 테이블.
-- attachment는 FK 검증을 위한 테스트용 최소 대역만 만든다.
--   이 파일은 AI 가 쓰는 테이블만 만든다. 맵 조회 테스트는 필요한 테이블을 임시 스키마에 따로 만든다.
--
-- ai_experience_message·ai_kakao_turn 과 요청 테이블의 owner_token·fallback_message·
-- cancel_requested 는 AI 소유이며 app/db/migrations 에 운영 반영 SQL 이 있다(사용자가 직접 적용).

BEGIN;

-- ===== 3-1. experience_map =====
-- 낙관적 잠금 대상. 운영에서는 메인 서버만 쓰고 AI 서버는 SELECT 만 한다.
CREATE TABLE IF NOT EXISTS experience_map (
  user_id      bigint PRIMARY KEY,
  map_version  bigint NOT NULL DEFAULT 1,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- ===== 3-2. ai_experience_session =====
-- 세션은 활동(block_id) 단위다 — 메인 서버 변경사항(2026-09-20)으로 같은
-- 사용자라도 활동마다 세션이 따로 있다. LangGraph thread_id = session_id.
--
-- ⚠️ 메인 서버가 활동 상태 아이콘 API(folioo-server #455)에서 이 테이블과
-- ai_experience_request 를 직접 읽는다. block_id·session_id, 그리고 요청
-- 테이블의 status·lease_expires_at·error.code·created_at 의 의미를 바꾸면
-- 메인 서버에 먼저 공유한다.
CREATE TABLE IF NOT EXISTS ai_experience_session (
  user_id      bigint NOT NULL,
  block_id     bigint NOT NULL,
  session_id   uuid NOT NULL UNIQUE,
  active_gap   jsonb,
  -- 메인 서버만 쓴다 (활동 결과 "확인함" 기록). AI 서버는 읽지도 쓰지도 않는다.
  last_seen_request_id uuid,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, block_id),
  UNIQUE (user_id, session_id)
);

-- 이미 만들어진 로컬 DB 에도 반영한다 (CREATE TABLE IF NOT EXISTS 는 컬럼을 추가하지 않는다).
ALTER TABLE ai_experience_session ADD COLUMN IF NOT EXISTS last_seen_request_id uuid;

-- ===== 3-3. ai_experience_request =====
-- API 상태의 유일한 기준. checkpoint status 를 상태로 쓰지 않는다.
CREATE TABLE IF NOT EXISTS ai_experience_request (
  user_id             bigint NOT NULL,
  session_id          uuid NOT NULL,
  request_id          uuid NOT NULL,
  request_hash        char(64) NOT NULL,
  status              varchar(16) NOT NULL DEFAULT 'running',
  failed_node         varchar(64),
  retryable           boolean NOT NULL DEFAULT false,
  retry_expires_at    timestamptz,
  lease_expires_at    timestamptz,
  -- ⚠️ 명세 3-3 에 없는 컬럼이다. 운영 migration 에 반드시 함께 넣어야 한다.
  -- 실행권을 가진 worker 를 식별한다. 이 값이 맞아야 lease 갱신·완료·실패가
  -- 반영된다. 없으면 lease 를 잃은 worker 가 다른 worker 의 결과를 덮는다.
  --
  -- **nullable 이어야 한다.** NOT NULL 로 두면 안 된다 — 완료·실패·만료 정리가
  -- 실행권을 회수할 때 NULL 로 되돌린다. NULL 인 행은 어떤 token 과도 맞지 않아
  -- 상태를 바꿀 수 없고(= 검사를 우회하지 않고), 만료 정리가 풀어 준다.
  owner_token         uuid,
  base_map_version    bigint,
  committed_version   bigint,
  input_meta          jsonb,
  result              jsonb,
  suggestion          jsonb,
  error               jsonb,
  fallback_message    text,
  -- 프론트 요청(2026-09-20)으로 추가된 작업 중지 API가 세운다. lease 갱신
  -- 주기(LEASE_RENEW_INTERVAL_SECONDS)마다 실행 중인 worker가 이 값을 확인해
  -- 스스로 멈춘다 — 즉시 반영되지 않고 최대 그 주기만큼 늦게 반영된다.
  cancel_requested    boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, request_id),
  FOREIGN KEY (user_id, session_id)
    REFERENCES ai_experience_session(user_id, session_id) ON DELETE CASCADE
);

-- 세션당 running 요청은 1건뿐이다. 동시 실행을 DB 가 막는다.
CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_experience_request_running
  ON ai_experience_request(session_id)
  WHERE status = 'running';

-- CREATE TABLE IF NOT EXISTS는 테이블이 이미 있으면(로컬 개발 DB가 이전
-- 스키마로 이미 만들어져 있으면) 새 컬럼을 반영하지 않는다. fallback_message는
-- 이 파일에 나중에 추가됐으므로 별도로 보강한다.
ALTER TABLE ai_experience_request ADD COLUMN IF NOT EXISTS fallback_message text;
ALTER TABLE ai_experience_request ADD COLUMN IF NOT EXISTS cancel_requested boolean NOT NULL DEFAULT false;
-- Supabase에 이미 있는 두 컬럼을 빈 로컬·테스트 DB에도 준비한다.
ALTER TABLE ai_experience_request ADD COLUMN IF NOT EXISTS base_activity_version bigint;
ALTER TABLE ai_experience_request ADD COLUMN IF NOT EXISTS committed_activity_version bigint;

-- ===== 3-4. ai_commit_log =====
-- 되돌리기용 역연산 기록. **메인 서버 단독 소유**이며 AI 서버 계정은 권한이 없다.
-- 로컬에서는 커밋 API mock 이 쓸 수 있게 만들어 둔다.
CREATE TABLE IF NOT EXISTS ai_commit_log (
  user_id           bigint PRIMARY KEY,
  request_id        uuid NOT NULL,
  previous_version  bigint NOT NULL,
  committed_version bigint NOT NULL,
  created_block_ids bigint[] NOT NULL DEFAULT '{}',
  updated_blocks    jsonb,
  deleted_blocks    jsonb,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- ===== 3-5. ai_experience_message =====
-- 대화 히스토리. 다른 테이블과 달리 메인 서버 migration 과 대조할 필요가
-- 없다 — AI 가 처음부터 끝까지 소유하는 테이블이다(2026-09-03 결정, 대화
-- 원문을 실제로 다루는 유일한 쪽이 AI 라서). `id`는 PK·커서이고,
-- 사용자·요청 ID 조합은 아래 유일 인덱스로 한 행만 허용한다.
CREATE TABLE IF NOT EXISTS ai_experience_message (
  id            bigserial PRIMARY KEY,
  user_id       bigint NOT NULL,
  session_id    uuid NOT NULL,
  request_id    uuid NOT NULL,
  user_message  text,
  ai_responses  jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- 첨부 ID·파일명·형식만 남기며 원본은 메인 서버·GCS에서 별도로 관리한다.
  attachments   jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- 선저장 중 running, 종료 후 completed 또는 failed. 허용값 제약은 아래에서 정의한다.
  status        varchar(16) NOT NULL DEFAULT 'completed',
  -- 커밋 당시(그 뒤 실제로 되돌렸는지가 아니라) 되돌리기가 가능했는지.
  -- 실제 되돌림 여부는 메인 서버(POST /revert)만 알고 있어 AI 서버에
  -- 알려주지 않는 한 추적할 수 없다 — 커밋 시점 값만 남긴다.
  can_revert    boolean,
  created_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, session_id)
    REFERENCES ai_experience_session(user_id, session_id) ON DELETE CASCADE
);

-- CREATE TABLE IF NOT EXISTS는 이미 있는 테이블에 새 컬럼을 반영하지 않는다.
ALTER TABLE ai_experience_message ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE ai_experience_message ADD COLUMN IF NOT EXISTS status varchar(16) NOT NULL DEFAULT 'completed';
ALTER TABLE ai_experience_message ADD COLUMN IF NOT EXISTS can_revert boolean;
-- 원문 선저장 상태와 사용자·요청별 한 행을 강제한다.
ALTER TABLE ai_experience_message DROP CONSTRAINT IF EXISTS ai_experience_message_status_check;
ALTER TABLE ai_experience_message ADD CONSTRAINT ai_experience_message_status_check
  CHECK (status IN ('running', 'completed', 'failed'));
CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_experience_message_request
  ON ai_experience_message(user_id, request_id);

-- 세션 안에서 id 순으로 훑는 조회(커서 페이징)의 인덱스.
CREATE INDEX IF NOT EXISTS idx_ai_experience_message_session
  ON ai_experience_message(session_id, id);

-- 기존 로컬 클러스터에 이미 있던(활동 이전 방식, PK가 user_id 단독인)
-- ai_experience_session을 활동 단위 구조로 옮긴다. CREATE TABLE IF NOT EXISTS는
-- 이미 있는 테이블을 바꾸지 않으므로 필요하다. 로컬 개발 데이터는 폐기해도
-- 되는 대상이라, 이 컬럼이 없던(활동 이전 방식) 세션과 그 하위 요청·대화
-- 기록을 함께 지운다 — 의존 테이블이 이 시점에는 이미 만들어져 있어야
-- FOREIGN KEY 위반 없이 지울 수 있다.
ALTER TABLE ai_experience_session
  ADD COLUMN IF NOT EXISTS block_id bigint;

-- 운영 DB의 block_id는 메인 서버가 만든 정수 컬럼이다. 예전 로컬 스키마가
-- text로 만들어 뒀다면 맞춘다.
ALTER TABLE ai_experience_session
  ALTER COLUMN block_id TYPE bigint USING block_id::bigint;

DELETE FROM ai_experience_message
 WHERE session_id IN (SELECT session_id FROM ai_experience_session WHERE block_id IS NULL);

DELETE FROM ai_experience_request
 WHERE session_id IN (SELECT session_id FROM ai_experience_session WHERE block_id IS NULL);

DELETE FROM ai_experience_session WHERE block_id IS NULL;

ALTER TABLE ai_experience_session
  ALTER COLUMN block_id SET NOT NULL;

ALTER TABLE ai_experience_session
  DROP CONSTRAINT IF EXISTS ai_experience_session_pkey;

ALTER TABLE ai_experience_session
  ADD CONSTRAINT ai_experience_session_pkey PRIMARY KEY (user_id, block_id);

-- ===== 3-6. 카카오톡 턴 =====
-- 운영 반영 SQL 은 app/db/migrations/20261002_kakao_turn.sql 과 같다. 테스트 DB 를 맞춘다.
ALTER TABLE ai_experience_message
  ADD COLUMN IF NOT EXISTS channel varchar(8) NOT NULL DEFAULT 'WEB';

ALTER TABLE ai_experience_message
  DROP CONSTRAINT IF EXISTS ai_experience_message_channel_check;

ALTER TABLE ai_experience_message
  ADD CONSTRAINT ai_experience_message_channel_check CHECK (channel IN ('WEB', 'KAKAO'));

CREATE TABLE IF NOT EXISTS ai_kakao_turn (
  request_id       uuid PRIMARY KEY,
  user_id          bigint NOT NULL,
  session_id       uuid NOT NULL,
  block_id         text NOT NULL,
  request_hash     varchar(64) NOT NULL,
  utterance        text NOT NULL,
  callback_url     text,
  expires_at       timestamptz NOT NULL,
  state            varchar(16) NOT NULL DEFAULT 'ACCEPTED',
  outcome          varchar(16),
  delivery_status  varchar(16) NOT NULL DEFAULT 'NOT_ATTEMPTED',
  reply_payload    jsonb,
  delivery_claimed_at timestamptz,
  usage_reported   boolean NOT NULL DEFAULT false,
  complete_notified boolean NOT NULL DEFAULT false,
  worker_lease_expires_at timestamptz,
  worker_token     uuid,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_kakao_turn_state_check CHECK (
    state IN ('ACCEPTED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'COMMIT_UNKNOWN')
  ),
  CONSTRAINT ai_kakao_turn_delivery_check CHECK (
    delivery_status IN ('SUCCESS', 'FAIL', 'UNKNOWN', 'NOT_ATTEMPTED')
  )
);

CREATE INDEX IF NOT EXISTS idx_ai_kakao_turn_pending
  ON ai_kakao_turn(updated_at)
  WHERE state IN ('ACCEPTED', 'RUNNING', 'COMMIT_UNKNOWN') OR complete_notified = false
     OR (outcome IN ('FAILED', 'EXPIRED') AND usage_reported = false);


-- 파일 추출 FK 검증용 메인 서버 attachment 최소 대역. 실제 서버 테이블을 대체하지 않는다.
CREATE TABLE IF NOT EXISTS attachment (id uuid PRIMARY KEY);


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


-- 20261218_ai_file_extraction_attempts.sql: 자동 재시도 한도를 위한 시도 횟수.
ALTER TABLE ai_file_extraction ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0;
ALTER TABLE ai_file_extraction DROP CONSTRAINT IF EXISTS ck_ai_file_extraction_attempts;
ALTER TABLE ai_file_extraction ADD CONSTRAINT ck_ai_file_extraction_attempts CHECK (attempt_count >= 0);

-- Supabase 공개 API 역할에 원문을 노출하지 않는다.
ALTER TABLE ai_file_extraction ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_file_extraction_unit ENABLE ROW LEVEL SECURITY;

-- ===== 3-7. 실제 DB 구조와 맞춤 =====
-- 기준: 메인 서버 supabase/migrations + app/db/migrations 를 날짜순으로 적용한 구조.
-- 이미 만들어진 로컬·테스트 DB 도 위 정의와 같아지도록 보강한다 (여러 번 실행해도 같다).
-- 맞추지 않는 것: users·block 테이블이 있어야 하는 외래키, 세션의 block_kind 컬럼,
-- user_id 의 int 형(여기서는 bigint). 이 파일은 메인 서버 테이블을 만들지 않는다.
ALTER TABLE ai_experience_request ALTER COLUMN status SET DEFAULT 'running';
ALTER TABLE ai_experience_request DROP CONSTRAINT IF EXISTS ai_experience_request_status_check;
ALTER TABLE ai_experience_request ALTER COLUMN input_meta DROP NOT NULL;
ALTER TABLE ai_experience_request ALTER COLUMN input_meta DROP DEFAULT;

-- 세션(활동)을 지우면 하위 요청·대화도 함께 지운다.
ALTER TABLE ai_experience_request
  DROP CONSTRAINT IF EXISTS ai_experience_request_user_id_session_id_fkey,
  ADD CONSTRAINT ai_experience_request_user_id_session_id_fkey
    FOREIGN KEY (user_id, session_id)
    REFERENCES ai_experience_session(user_id, session_id) ON DELETE CASCADE;
ALTER TABLE ai_experience_message
  DROP CONSTRAINT IF EXISTS ai_experience_message_user_id_session_id_fkey,
  ADD CONSTRAINT ai_experience_message_user_id_session_id_fkey
    FOREIGN KEY (user_id, session_id)
    REFERENCES ai_experience_session(user_id, session_id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_ai_experience_request_session
  ON ai_experience_request(user_id, session_id);
CREATE INDEX IF NOT EXISTS idx_ai_experience_request_hash
  ON ai_experience_request(user_id, request_hash);
CREATE INDEX IF NOT EXISTS idx_ai_experience_session_block_id
  ON ai_experience_session(block_id);

ALTER TABLE ai_commit_log ALTER COLUMN created_block_ids SET DEFAULT '{}';
ALTER TABLE ai_commit_log ALTER COLUMN updated_blocks DROP NOT NULL;
ALTER TABLE ai_commit_log ADD COLUMN IF NOT EXISTS deleted_blocks jsonb;

COMMIT;
