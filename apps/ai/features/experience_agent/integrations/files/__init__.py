"""프로그램 설명: 첨부파일 처리 패키지

작성자: 최진혁
최초 작성일: 2026.12.18
최근 수정일: 2026.12.18

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.18 | 최진혁 | 첨부 resolve·다운로드·활동 첨부 목록·추출 재사용 흐름·읽기/검색·조각 요약 모듈을 한 패키지로 묶음 [FO-248] |

## 구성

attachments(백엔드 resolve 계약)·download(원본 받기)·catalog(활동 첨부 목록)
→ flow(저장 추출본 재사용, 없으면 받아서 추출·저장) → reader(위치·offset 읽기·검색)·summary(조각 요약).
형식별 추출은 extraction 하위 패키지에 둔다. DB 저장은 storage/file_extraction, 도구는 tools/file_lookup이다.
"""
