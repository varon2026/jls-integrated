-- ============================================================================
--  몰입 시간표 (학사관리 › 실라버스 › 몰입시간표) — 표 하나  (처음 한 번만 실행)
--
--  imm_settings  분원 × 학기 한 줄. data(jsonb)에 사람이 정한 것만 통째로 들어간다:
--     sec  = 부별 시작 시간·몰입 분·정규 분   cls = 반별 몰입 선생님·먼저 하는 수업·몰입교재·미수강 학생(회원코드)·선생님 교재 수
--     books·vols = 분원이 고친 몰입교재 목록
--  반·인원·담임은 전체명단에서 읽으므로 여기엔 없다.
--
--  Supabase → SQL Editor 에 붙여넣고 Run.
-- ============================================================================
create table if not exists public.imm_settings (
  branch_id   text not null,
  semester_id text not null,
  data        jsonb not null default '{}'::jsonb,
  updated_by  text,
  updated_at  timestamptz not null default now(),
  primary key (branch_id, semester_id)
);
alter table public.imm_settings enable row level security;
drop policy if exists imm_settings_all on public.imm_settings;
create policy imm_settings_all on public.imm_settings for all using (true) with check (true);

-- 되돌리기(표 삭제):  drop table public.imm_settings;
