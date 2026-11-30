-- ============================================================================
--  학생 학부모 연락처 (레벨테스트 예약 ↔ 전체명단 짝짓기용)
--
--  왜 필요한가
--    레벨테스트 예약에는 회원코드가 없다(IMS 임시등록 중단). 그래서 전체명단이 올라왔을 때
--    '이 예약이 이 학생인가'를 이름·학교·학년으로만 맞췄고, 동명이인(탕정 김로아·김예린)이나
--    학교 오타(한달물빛초)가 있으면 못 찾거나 포기했다. 예약에는 학부모 연락처가 반드시 들어 있으니
--    전체명단의 '연락처' 열을 학생 표에 같이 저장해 두고 그걸로 먼저 맞춘다.
--
--    이미 들어와 있는 학생은 이 칸이 비어 있다. SQL을 돌린 뒤 전체명단을 한 번 다시 올리면 채워진다
--    (반·담임은 원래대로 최신 값으로 갱신되고 연락처만 새로 들어간다).
--
--    앱은 이 칸이 있는지 스스로 확인한다 — SQL을 안 돌렸으면 연락처 저장만 건너뛰고 나머지는 예전 그대로 동작한다.
--
--  Supabase → SQL Editor 에 붙여넣고 Run.
-- ============================================================================

alter table public.students add column if not exists parent_phone text;

notify pgrst, 'reload schema';

-- 확인: 칸이 생겼는지 (결과에 parent_phone 이 한 줄 나오면 성공)
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'students' and column_name = 'parent_phone';

-- 되돌리기 (필요할 때만)
-- alter table public.students drop column if exists parent_phone;
