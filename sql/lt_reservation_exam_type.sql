-- 레벨테스트 예약에 응시구분(CHESS/ACE)과 입학 희망 학기 칸 추가 (2026-12-11, 적용 완료)
-- 기존 예약은 비어 있고(NULL) 화면에서는 '-' 로 보인다. 칸만 더하는 변경이라 되돌리기는 drop column.
alter table level_test_reservations add column if not exists exam_type text;      -- 'CHESS' | 'ACE'
alter table level_test_reservations add column if not exists wish_semester text;  -- 'sem_2026_winter' 꼴
-- 되돌리기: alter table level_test_reservations drop column exam_type, drop column wish_semester;
