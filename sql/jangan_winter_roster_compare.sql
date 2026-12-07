-- 장안분원 2026 겨울 전체명단(12/7자 엑셀) 대조용 조회 — 바꾸지 않고 읽기만 한다 (2026-12-07)
-- 결과를 CSV 로 내려받아 주세요. 한 줄 = 장안분원에서 가을·겨울 학기에 정규반 기록이 있는 학생 한 명.
--   fall_* = 가을 학기 기록(재원/퇴원/전출) · winter_* = 겨울 학기에 이미 올라가 있는 기록
-- 엑셀과 맞춰 보는 것: ① 엑셀에 있는데 홈페이지에서 퇴원인 학생 ② 홈페이지 가을 재원인데 엑셀에 없는 학생(퇴원 누락?) ③ 엑셀에만 있는 학생 = 신규
with b as (select id from public.branches where name like '장안%' limit 1),
fa as (select r.* from public.semester_records r join b on r.branch_id=b.id
        where r.semester_id='sem_2026_fall' and coalesce(r.kind,'regular')<>'exam'),
wi as (select r.* from public.semester_records r join b on r.branch_id=b.id
        where r.semester_id='sem_2026_winter' and coalesce(r.kind,'regular')<>'exam')
select s.code, s.name, s.school, s.grade,
       fa.class_name as fall_class, fa.status as fall_status, fa.withdraw_date as fall_withdraw_date, fa.transfer as fall_transfer,
       wi.class_name as winter_class, wi.status as winter_status, wi.withdraw_date as winter_withdraw_date
from public.students s
left join fa on fa.student_id=s.id
left join wi on wi.student_id=s.id
where fa.id is not null or wi.id is not null
order by s.name
limit 5000;   -- Supabase 편집기는 limit 이 없으면 100줄만 돌려준다(2026-12-07 100줄만 내려와서 대조 못 함)
