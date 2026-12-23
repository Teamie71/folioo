-- FO-237: 사용자당 1건이던 되돌리기 기록 ai_commit_log 삭제
--
-- FO-234부터 서버는 활동별 기록 ai_activity_commit_log만 읽고 쓴다. 이 테이블은 배포 사이에 구버전 서버가
-- 쓰므로 남겨 두었다. FO-234 이후 서버가 dev, prod에 모두 배포된 뒤에만 적용한다.
-- 블루그린 전환 중 이전 슬롯도 FO-234 이후 버전이어야 이 테이블을 읽지 않는다.
DROP TABLE IF EXISTS ai_commit_log;
