"""프로그램 설명: 첨부파일을 받아 글자를 뽑고 읽는 코드 모음

처리 순서: attachments(메인 서버에 파일 확인)·catalog(활동의 첨부 목록) → download(원본 받기)
→ flow(저장된 추출본이 있으면 재사용, 없으면 추출) → reader(읽기·검색)·summary(조각 요약).
파일 형식별 추출은 extraction/, DB 저장은 storage/file_extraction, 도구는 tools/file_lookup에 있다.

작성자: 최진혁
최초 작성일: 2026.12.18
"""
