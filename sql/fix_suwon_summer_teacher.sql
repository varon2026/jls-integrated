-- 수원분원 2026 여름학기 인원마감표 '현재' 검산 오류 (줄 합 325 ↔ 맨 밑 335, CHESS 188 ↔ 198) 복구 (2026-12-07)
--
-- 원인: 담임이 중간에 바뀐 반(LSD·DSD)에 '담임 변경' 이력이 없고, 학생 기록의 담임 이름이 둘로 갈려 있었다.
--   · [LSD] SU1/TTH/LSD2/C : Joyce홍지수(퇴원 2) + Lloyd김원빈(재원 9·퇴원 1) → 반 전체가 Joyce 줄로 들어가
--       '현재'가 Lloyd 재원 9명을 못 셌다.
--   · [DSD] SU2/MWF/DSD2(1)/G : Joyce홍지수(퇴원 2) + Mareen유마린(재원 12)
--   · [DSB] SU2/MWF/DSB2/F : 윤세연(U003031849) 한 명만 담임이 Leon이종수로 남음(재원) → '현재'에서 빠짐.
--   9 + 1 = 10 이 어긋난 값과 같다.
--
-- 고치는 방법: 앱의 '담임 변경 등록'(changeTeacher)과 똑같이 한다 —
--   ① 변경 이력(teacher_changes) 한 줄  ② 그 반 모든 기록(재원·퇴원)의 담임을 새 담임으로.
--   인계일은 8/1 로 잡았다(모르는 날짜 — Joyce 담임으로 남은 학생 퇴원이 7/14·7/30, Lloyd 학생 퇴원 8/31 이라
--   7월 말~8월 사이 어디든 8/1 이 맞다). 틀리면 teacher_changes.date 만 고치면 된다.
--
-- 순서: 1.조회 → 2.백업 → 3.수정 → 4.검증 (+ 맨 아래 되돌리기)
-- ⚠️ 반 이름·교사 이름은 위 조회 결과(2026-12-07) 그대로다. 이름이 다르면 0줄이 수정되니 4번 검증으로 꼭 확인.

-- ── 1. 조회 (바꾸지 않음) ─────────────────────────────────────────
select b.id as branch_id, b.name from public.branches b
where b.name like '%수원%' and b.name not like '%서수원%';          -- 정확히 1줄이어야 한다

select r.class_name, r.teacher, r.status, count(*) as 명
from public.semester_records r
join public.branches b on b.id = r.branch_id
where r.semester_id = 'sem_2026_summer'
  and b.name like '%수원%' and b.name not like '%서수원%'
  and r.class_name in ('[LSD] SU1/TTH/LSD2/C','[DSD] SU2/MWF/DSD2(1)/G','[DSB] SU2/MWF/DSB2/F')
group by r.class_name, r.teacher, r.status
order by r.class_name, r.teacher, r.status;

select * from public.teacher_changes c
join public.branches b on b.id = c.branch_id
where c.semester_id = 'sem_2026_summer' and b.name like '%수원%' and b.name not like '%서수원%';   -- 0줄이어야 한다

-- ── 2. 백업 (이 세 반의 학기 기록 전부) ──────────────────────────────
create table if not exists public.backup_sr_suwon_summer_teacher_20261207 as
select r.* from public.semester_records r
join public.branches b on b.id = r.branch_id
where r.semester_id = 'sem_2026_summer'
  and b.name like '%수원%' and b.name not like '%서수원%'
  and r.class_name in ('[LSD] SU1/TTH/LSD2/C','[DSD] SU2/MWF/DSD2(1)/G','[DSB] SU2/MWF/DSB2/F');

select count(*) as 백업_줄수 from public.backup_sr_suwon_summer_teacher_20261207;   -- 42 이어야 한다 (LSD 12 + DSD 14 + DSB 16)

-- ── 3. 수정 ──────────────────────────────────────────────────────
-- 3-1 담임 변경 이력 (LSD: Joyce → Lloyd, DSD: Joyce → Mareen, 둘 다 8/1)
insert into public.teacher_changes (id, branch_id, semester_id, class_name, from_teacher, to_teacher, date)
select 'tc_fix1207a', b.id, 'sem_2026_summer', '[LSD] SU1/TTH/LSD2/C', 'Joyce홍지수', 'Lloyd김원빈', '2026-08-01'
from public.branches b where b.name like '%수원%' and b.name not like '%서수원%';

insert into public.teacher_changes (id, branch_id, semester_id, class_name, from_teacher, to_teacher, date)
select 'tc_fix1207b', b.id, 'sem_2026_summer', '[DSD] SU2/MWF/DSD2(1)/G', 'Joyce홍지수', 'Mareen유마린', '2026-08-01'
from public.branches b where b.name like '%수원%' and b.name not like '%서수원%';

-- 3-2 그 반 모든 기록(재원·퇴원)의 담임을 새 담임으로 — 앱의 '담임 변경 등록'과 같다
update public.semester_records r set teacher = 'Lloyd김원빈'
from public.branches b
where b.id = r.branch_id and b.name like '%수원%' and b.name not like '%서수원%'
  and r.semester_id = 'sem_2026_summer' and r.class_name = '[LSD] SU1/TTH/LSD2/C';

update public.semester_records r set teacher = 'Mareen유마린'
from public.branches b
where b.id = r.branch_id and b.name like '%수원%' and b.name not like '%서수원%'
  and r.semester_id = 'sem_2026_summer' and r.class_name = '[DSD] SU2/MWF/DSD2(1)/G';

-- 3-3 DSB 윤세연 한 명만 남은 Leon → Lucy
update public.semester_records r set teacher = 'Lucy김주연'
from public.branches b, public.students s
where b.id = r.branch_id and b.name like '%수원%' and b.name not like '%서수원%'
  and s.id = r.student_id and s.code = 'U003031849'
  and r.semester_id = 'sem_2026_summer' and r.class_name = '[DSB] SU2/MWF/DSB2/F';

-- ── 4. 검증 (아래 둘 다 기대값이어야 한다) ───────────────────────────
-- 반마다 담임 이름이 하나만 나와야 한다 (LSD=Lloyd김원빈 · DSD=Mareen유마린 · DSB=Lucy김주연)
select r.class_name, r.teacher, count(*) as 명
from public.semester_records r
join public.branches b on b.id = r.branch_id
where r.semester_id = 'sem_2026_summer'
  and b.name like '%수원%' and b.name not like '%서수원%'
  and r.class_name in ('[LSD] SU1/TTH/LSD2/C','[DSD] SU2/MWF/DSD2(1)/G','[DSB] SU2/MWF/DSB2/F')
group by r.class_name, r.teacher order by r.class_name;

-- 담임 변경 이력 2줄이어야 한다
select c.id, c.class_name, c.from_teacher, c.to_teacher, c.date
from public.teacher_changes c where c.id in ('tc_fix1207a','tc_fix1207b');

-- ── 되돌리기 (문제가 생겼을 때만) ─────────────────────────────────
-- delete from public.teacher_changes where id in ('tc_fix1207a','tc_fix1207b');
-- update public.semester_records r set teacher = bak.teacher
-- from public.backup_sr_suwon_summer_teacher_20261207 bak where bak.id = r.id;
