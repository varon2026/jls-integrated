-- 수원분원 노연서 가을학기 '반 이동' 기록 삭제 (2026-12-07 분원 회신)
-- 분원 회신: 정규반은 가을 MA1 김주은(Anna) → 겨울 MA2 김주은(Anna). 백혜진(Hailey)은 '내신'만 했다.
-- 그런데 가을 9/1 반 이동 기록은 'MA1 Anna → MA2 Hailey' 로 남아 있어 인원마감표 월초가 두 줄에 겹쳤다(검산 +1).
-- 이동 자체가 없었으니(정규는 계속 Anna) 이동 기록만 지운다. 학생 기록(MA1·Anna)은 이미 맞아서 안 건드린다.
-- ⚠️ sql/fix_noyeonseo_classmove.sql(노연서를 Hailey 반으로 옮기는 옛 SQL)은 절대 실행하지 마세요 — 사실과 반대입니다.
-- 1.조회 → 2.백업 → 3.수정 → 4.검증 (+ 되돌리기)

-- 1. 조회 (노연서 이동 기록 전부 — 가을 classChange 1줄이 지울 대상. memo 에 Hailey 가 있어야 한다)
select m.id, m.type, m.date, m.semester_id, m.memo
from public.student_movements m where m.student_id = 'st_7r3ooib' order by m.date;

select id, class_name, teacher, semester_id, kind, status
from public.semester_records where student_id = 'st_7r3ooib' order by semester_id, kind;   -- 가을 regular 은 MA1·Anna 여야 한다

-- 2. 백업
create table if not exists public.backup_mv_noyeonseo_20261207 as
select * from public.student_movements
where student_id = 'st_7r3ooib' and semester_id = 'sem_2026_fall' and type = 'classChange';
select count(*) as 백업_줄수 from public.backup_mv_noyeonseo_20261207;   -- 1 이어야 한다

-- 3. 수정
delete from public.student_movements
where student_id = 'st_7r3ooib' and semester_id = 'sem_2026_fall' and type = 'classChange' and memo like '%Hailey%';

-- 4. 검증 (0이어야 한다)
select count(*) as 남은_가을_반이동 from public.student_movements
where student_id = 'st_7r3ooib' and semester_id = 'sem_2026_fall' and type = 'classChange';

-- 되돌리기: insert into public.student_movements select * from public.backup_mv_noyeonseo_20261207;
