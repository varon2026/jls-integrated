-- ============================================================================
--  몰입 보강 일정 (학사관리 › 실라버스 › 몰입보강일정) — 표 하나  (처음 한 번만 실행, 2026-12-29 적용함)
--
--  imm_makeups  보강 한 건 = 한 줄.
--     teacher   보강해 주는 선생님 (예: James강현수 — 화목 공강이라 체스 몰입 보강)
--     homeroom  보강을 신청한 담임, class_name 그 반 이름(전체명단 반 이름 그대로)
--     students  [{code,name}] 보강 받는 학생 (회원코드로 — 학생 id 는 합치기로 바뀔 수 있음)
--     day       'YYYY-MM-DD', start_min/end_min 하루 시작부터 몇 분 (30분 단위, 600 = 10:00)
--     book/prog_from/prog_to  교재 · 진도
--     status    wait(확정 전) · ok(확정) · done(보강 완료)
--  담임 계정은 읽기 전용이라 saveDB 를 안 쓰고 앱이 이 표에 직접 쓴다(미통과 관리와 같은 이유).
-- ============================================================================
create table if not exists public.imm_makeups (
  id          uuid primary key default gen_random_uuid(),
  branch_id   text not null,
  semester_id text not null,
  teacher     text not null,
  homeroom    text,
  class_name  text,
  students    jsonb not null default '[]'::jsonb,
  day         text not null,
  start_min   int  not null,
  end_min     int  not null,
  book        text,
  prog_from   text,
  prog_to     text,
  memo        text,
  status      text not null default 'wait',
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_by  text,
  updated_at  timestamptz not null default now()
);
create index if not exists imm_makeups_bs on public.imm_makeups(branch_id, semester_id);
alter table public.imm_makeups enable row level security;
drop policy if exists imm_makeups_all on public.imm_makeups;
create policy imm_makeups_all on public.imm_makeups for all using (true) with check (true);

-- 되돌리기(표 삭제):  drop table public.imm_makeups;
