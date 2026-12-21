"""프로그램 설명: experience_organize 도구 패키지

작성자: 최진혁
최초 작성일: 2026.12.21
최근 수정일: 2026.12.21

## 수정 이력

| 날짜 | 수정자 | 수정 내용 |
| --- | --- | --- |
| 2026.12.21 | 최진혁 | 도구별 폴더 정리로 패키지 생성 [FO-252] |
| 2026.12.21 | 최진혁 | 경험별 원문 묶음·2단계 계획·맵 구조 검사·숫자 검사·변경안 합치기 파일 추가 [FO-252] |
| 2026.12.21 | 최진혁 | 후보 추출→선택 대기·바로 정리를 묶은 handler 추가 [FO-252] |
| 2026.12.21 | 최진혁 | 선택 제출 뒤 상태 변경 selection_resume 추가 [FO-252] |

## 역할

경험 정리 도구와 내부 단계. tool(입력)·handler(도구 핸들러: 후보 추출→선택 대기 또는 바로 정리)·contracts(후보·선택·변경안 형식)·candidates(후보 추출)·
selection·selection_public(선택 요청)·selection_waiting·selection_resume(선택 뒤 이어가기)·evidence·context·file_context·bundle(선택 재개·원문 확보)·
planning(변경안 핸들러)·planner(나누기→쓰기 계획 모델)·map_policy(맵 구조 검사)·fact_guard(숫자·영문 이름 검사)·
reconcile(변경안 합치기)으로 나눈다.
"""
