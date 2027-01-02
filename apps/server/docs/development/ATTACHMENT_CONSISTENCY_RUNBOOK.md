# 첨부 GCS·DB 불일치 대응 절차 (FO-192)

첨부 원본은 GCS `attachments/{id}`에, 상태는 DB `attachment`에 있습니다. 정상 흐름에서는 정리 작업(FO-190)이
둘을 맞춥니다. 이 문서는 그 흐름으로 해결되지 않은 불일치를 알림으로 받았을 때 확인하고 대응하는 순서입니다.

## 점검 작업

- 코드: `src/modules/attachment/application/services/attachment-consistency.service.ts`
- 켜기: `ATTACHMENT_CONSISTENCY_CHECK_ENABLED=true`이고 `ATTACHMENT_BUCKET`이 있을 때만 돕니다. 기본은 꺼짐입니다.
- 주기: 서버마다 10분마다 확인하고, 마지막 성공 뒤 23시간이 지났을 때 한 서버만 점검합니다(하루 한 번).
- 중복 방지: `attachment_consistency_check` 한 행을 선점(lease)한 서버만 점검합니다. blue-green 전환 중에도 한 번만 돕니다.
- 방식: GCS 목록을 1,000개씩 이름 순서로 읽고, 같은 id 범위의 DB 행과 맞대어 비교합니다. 객체마다 메타데이터를 조회하지 않습니다.
- **파일을 지우지 않습니다.** 알림만 보냅니다.

### 판정

| 유형                               | 판정                                                                                                                        | 잘못 알리지 않기 위한 조건                                          |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| GCS에만 있는 파일(DB 행 없음)      | 객체가 있는데 DB 행이 없음                                                                                                  | 객체 생성 후 24시간이 지난 것만                                     |
| DELETED인데 GCS에 남은 파일        | DB는 `DELETED`인데 객체가 있음                                                                                              | 객체 생성 후 24시간이 지난 것만                                     |
| GCS에 없는 READY 파일              | DB는 `READY`인데 객체가 없음                                                                                                | 점검 시작 뒤에 바뀐 행은 건너뛰고, 후보는 DB와 GCS를 다시 읽어 확인 |
| generation이 다른 READY 파일       | DB `generation`과 객체 generation이 다름                                                                                    | 위와 같음                                                           |
| attachments/ 아래 형식이 다른 객체 | 이름이 `attachments/{uuid}`가 아님                                                                                          | 건수만 셉니다. 이름은 파일명일 수 있어 남기지 않습니다              |
| 정체(정리 작업 지연)               | 기한이 1시간 넘게 지난 `PENDING`, 삭제 차례가 1시간 넘게 지난 `DELETE_PENDING`, GCS 삭제가 5회 이상 실패한 `DELETE_PENDING` | DB만 봅니다                                                         |

`PENDING`(업로드 중)과 기한 안의 `DELETE_PENDING`(삭제 대기)은 객체가 있든 없든 정상입니다.
READY 후보가 200개를 넘으면 넘는 만큼은 "다시 확인하지 못한 READY 불일치 후보"로만 셉니다.

### 알림

| 알림 (Sentry `alert.key`)                                       | 언제                                                                 |
| --------------------------------------------------------------- | -------------------------------------------------------------------- |
| 첨부 GCS·DB 불일치 발견 (`attachment-consistency.mismatch`)     | 불일치가 있고 결과 지문(유형별 건수 + id 집합)이 직전 점검과 다를 때 |
| 첨부 GCS·DB 불일치 점검 실패 (`attachment-consistency.failed`)  | 점검이 실패했을 때. 하루 한 번. 1시간 뒤 다시 시도                   |
| 첨부 GCS·DB 불일치 점검 지연 (`attachment-consistency.stalled`) | 마지막 성공 뒤 26시간이 지났을 때. 하루 한 번                        |

- 같은 불일치가 이어지면 다시 알리지 않고 info 로그만 남깁니다. 해소된 뒤 다시 생기거나 건수·id가 바뀌면 다시 알립니다.
- 알림에는 유형별 건수와 첨부 id 샘플(최대 5개)만 넣습니다. 파일명·서명 URL·버킷 이름·사용자 ID는 넣지 않습니다.
- 지금은 error 로그와 Sentry warning 이벤트(`component: operational-alert`)로 남습니다. 디스코드 연결은 아래 "후속 과제"를 봅니다.

## 확인 순서

1. 결과 확인 (DB)

    ```sql
    SELECT last_started_at, last_succeeded_at, last_failed_at, last_error,
           last_summary, last_alerted_at, lease_until
      FROM attachment_consistency_check;
    ```

    `last_summary.issues.<유형>.sampleIds`에 첨부 id 샘플이 있습니다.

2. 샘플 id의 DB 상태 확인

    ```sql
    SELECT id, user_id, status, generation, expires_at, next_delete_at, delete_attempts,
           created_at, updated_at
      FROM attachment
     WHERE id = ANY('{<id>,<id>}'::uuid[]);
    ```

3. GCS 객체 확인 (읽기만)

    ```bash
    gcloud storage objects describe "gs://<버킷>/attachments/<id>" --format="value(generation,timeCreated,size)"
    ```

4. 원인 판단

    | 유형                         | 흔한 원인                                                                                  |
    | ---------------------------- | ------------------------------------------------------------------------------------------ |
    | GCS에만 있는 파일            | dev DB 초기화, 로컬 서버가 dev 버킷에 올린 파일(로컬 DB에만 행이 있음), DB를 백업에서 복구 |
    | DELETED인데 남은 파일        | 콘솔·CLI로 다시 올림, 정리 작업 버그                                                       |
    | GCS에 없는 READY 파일        | 콘솔·CLI에서 직접 삭제, lifecycle 규칙 설정 실수, 버킷 이관 누락                           |
    | generation이 다른 READY 파일 | 콘솔·CLI로 같은 이름에 덮어씀, 버킷 이관 때 복사로 generation이 바뀜                       |
    | 정체                         | 정리 작업 멈춤(서버 로그의 `첨부 만료 처리 실패`·`첨부 GCS 삭제 작업 실패`), GCS 권한 문제 |

## 대응

모든 GCS 삭제·DB 수정은 실행 전에 담당자 확인을 받습니다. prod는 특히 사용자 원본이므로 원인을 확인하기 전에 지우지 않습니다.

- **DB 복구 중이거나 복구 직후**: 먼저 `ATTACHMENT_CONSISTENCY_CHECK_ENABLED`를 끄고 재배포합니다. 복구가 끝나 DB와 버킷이 맞는지 확인한 뒤 다시 켭니다.
- **GCS에만 있는 파일**: DB 복구로 행이 사라진 것이면 원본은 사용자 파일이므로 지우지 않고 복구 방법을 먼저 정합니다. dev DB 초기화나 로컬 테스트로 생긴 것이 확실하면 해당 객체를 지웁니다.

    ```bash
    gcloud storage rm "gs://<버킷>/attachments/<id>"
    ```

- **DELETED인데 남은 파일**: 사용자가 삭제한 파일이므로 원인을 기록하고 지웁니다(위 명령).
- **GCS에 없는 READY 파일**: 원본을 되살릴 수 없으면 사용자는 그 파일을 다시 쓸 수 없습니다(AI의 resolve에서 읽기 실패). 해당 행을 `DELETE_PENDING`으로 바꾸면 정리 작업이 `DELETED`로 정리합니다.

    ```sql
    UPDATE attachment
       SET status = 'DELETE_PENDING', expires_at = NULL, next_delete_at = now(), delete_attempts = 0
     WHERE id = '<id>' AND status = 'READY';
    ```

- **generation이 다른 READY 파일**: 덮어쓴 내용이 원래 파일인지 확인할 수 없으므로 사용자 원본으로 보지 않습니다. 위와 같이 `DELETE_PENDING`으로 바꾸는 것을 기본으로 합니다.
- **정체**: 서버 로그와 GCS 권한(`roles/storage.objectUser`)을 확인합니다. 정리 작업이 회복되면 다음 점검에서 사라집니다.
- **점검 실패·지연**: `last_error`와 서버 로그의 `첨부 불일치 점검 실패`를 확인합니다. 목록 권한(`storage.objects.list`)이나 DB 연결 문제가 흔한 원인입니다. 서버가 모두 내려가 있으면 지연 알림도 오지 않습니다.

대응한 뒤에는 다음 점검(하루 뒤)에서 해소됐는지 확인합니다. 바로 다시 점검하려면 다음을 실행합니다(10분 안에 한 서버가 점검합니다).

```sql
UPDATE attachment_consistency_check
   SET last_succeeded_at = NULL, lease_until = NULL, lease_token = NULL
 WHERE id = 1
   AND (lease_token IS NULL OR lease_until <= now());
```

- `lease_token`을 함께 비워, 선점이 만료된 이전 점검이 나중에 성공을 기록해 재점검 요청을 덮어쓰지 못하게 합니다.
- 실패 후 재시도를 기다리는 중(`lease_token`은 비고 `lease_until`만 미래)이어도 바로 재점검을 요청할 수 있습니다.
- 결과가 `UPDATE 0`이면 점검이 실행 중입니다. 점검 중에는 선점이 계속 연장되므로, 아래 쿼리로 `lease_token`이 빌 때까지 기다린 뒤 다시 실행합니다.

```sql
SELECT lease_token IS NOT NULL AS running, lease_until, last_started_at FROM attachment_consistency_check WHERE id = 1;
```

## dev 환경 주의

- dev 버킷의 30일 자동 삭제 규칙은 없앴습니다. dev도 prod처럼 삭제는 서버 정리 작업만 합니다.
- 로컬 서버가 dev 버킷을 함께 쓰면(로컬 ADC로 dev 서비스 계정 사용), 로컬에서 올린 파일은 로컬 DB에만 행이 있어 dev 점검에서 "GCS에만 있는 파일"로 잡힙니다. 로컬 테스트로 생긴 객체가 확실하면 위 절차로 지웁니다.
- 로컬 서버에서는 `ATTACHMENT_CONSISTENCY_CHECK_ENABLED`를 켜지 않습니다. 로컬 DB와 dev 버킷을 비교하면 dev 객체 전부가 불일치로 잡힙니다.
- dev DB를 초기화할 때 버킷을 비우는 절차는 `DEV_DB_RESET.md`에 있습니다.

## 후속 과제

- **디스코드 알림**: FO-102(PR #50)의 디스코드 Webhook 직접 전송이 dev에 들어오면, `AlertNotifierPort` 구현을 디스코드 전송으로 바꿉니다.
  `DISCORD_WEBHOOK_URL`을 같이 쓰고, FO-102의 Webhook 전송 함수(시간 제한, 멘션 막기, 길이 자르기)를 재사용합니다.
  Sentry 기록은 warning으로 유지합니다. FO-102는 Sentry error·fatal 이벤트를 디스코드로 보내므로 warning이면 같은 알림이 두 번 가지 않습니다.
- **자동 삭제**: 이번에는 넣지 않았습니다. 켤 때는 한 번에 지울 개수를 제한하고, DB 복구 중에는 끄는 별도 스위치를 두고,
  "GCS에만 있는 파일"은 생성 후 충분히 지난 것만, 업로드 중인 `PENDING`과 겹치지 않게 합니다.
