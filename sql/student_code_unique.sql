-- ============================================================================
--  회원코드가 같은 학생이 두 줄 생기는 것을 DB 쪽에서 막는다 (2026-12-01)
--
--  왜 필요한가
--    같은 회원코드로 학생 기록이 둘 이상 생겨서(오이레·김건우·심준오·운정2 수십 명) 상담·시험 이력이 두 갈래로 갈리고
--    같은 학기에 한 학생이 두 번 세어졌다. 앱에서는 코드 대소문자·공백을 무시하고 찾게 고치고, 저장 직전에 새 중복을
--    막도록 했지만, 두 컴퓨터가 동시에 올리는 경우는 앱이 못 막는다. 그래서 DB가 마지막으로 막는다.
--
--    '임시-…' 코드는 학생마다 따로 발급하는 임시값이라 뺀다. 대소문자·앞뒤 공백이 달라도 같은 코드로 본다.
--
--  ⚠️ 이미 같은 코드의 학생이 둘 있으면 이 SQL 은 실패한다(먼저 정리 필요).
--     실행 전에 1번 조회가 0 줄이어야 한다.
--
--  Supabase → SQL Editor 에 한 덩어리씩 붙여넣고 Run.
-- ============================================================================

-- 1. 조회 — 이미 중복인 코드 (0줄이어야 한다)
select upper(btrim(code)) as 코드, count(*) as 개수
from public.students
where code not like '임시-%'
group by 1 having count(*) > 1;

-- 2. 수정 — 중복 금지 (하나만 있는 코드엔 영향 없음)
create unique index if not exists students_code_norm_uniq
  on public.students (upper(btrim(code)))
  where code not like '임시-%';

-- 3. 검증 — 한 줄(students_code_norm_uniq)이 나오면 성공
select indexname from pg_indexes where tablename = 'students' and indexname = 'students_code_norm_uniq';

-- 되돌리기 (필요할 때만)
-- drop index if exists public.students_code_norm_uniq;
