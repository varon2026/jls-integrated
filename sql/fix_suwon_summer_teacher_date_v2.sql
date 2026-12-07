-- 수원분원 2026 여름 담임 변경일 바로잡기 (2026-12-07 분원 회신)
-- 분원 회신: 홍지수(Joyce) 6/30 퇴사 → LSD 는 김원빈(Lloyd), DSD 는 유마린(Mareen) 이 바로 7/1 부터 맡음.
-- sql/fix_suwon_summer_teacher.sql 에서 모르는 날짜라 8/1 로 넣어 뒀던 인계일을 7/1 로 고친다.
-- (8/1 이면 7월 한 달 동안 Joyce 줄에 월초·인원이 잡혀 7월 칸이 틀린다. 7/1 이면 7월 월초부터 새 담임 줄)
-- 1.조회 → 2.백업 → 3.수정 → 4.검증 (+ 되돌리기)

-- 1. 조회 (2줄, 날짜 2026-08-01 이어야 한다)
select id, class_name, from_teacher, to_teacher, date from public.teacher_changes where id in ('tc_fix1207a','tc_fix1207b');

-- 2. 백업
create table if not exists public.backup_tc_suwon_summer_20261207 as
select * from public.teacher_changes where id in ('tc_fix1207a','tc_fix1207b');

-- 3. 수정
update public.teacher_changes set date = '2026-07-01' where id in ('tc_fix1207a','tc_fix1207b');

-- 4. 검증 (2줄, 둘 다 2026-07-01)
select id, class_name, from_teacher, to_teacher, date from public.teacher_changes where id in ('tc_fix1207a','tc_fix1207b');

-- 되돌리기: update public.teacher_changes t set date=b.date from public.backup_tc_suwon_summer_20261207 b where b.id=t.id;
