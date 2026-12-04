-- ============================================================================
--  실라버스 (학사관리 › 실라버스) — 표 두 개  (처음 한 번만 실행)
--
--  syl_events  학사일정(개강·방학·공휴일·몰입·학기말 평가…). 관리자가 캘린더에서 직접 넣는다.
--              branch_id 가 비어 있으면 '전 분원 공통'(본사가 넣은 것), 값이 있으면 그 분원만.
--              dow = 어느 요일반에만 해당하는지(ALL · MWF · TTH). 몰입 시작일처럼 요일반마다 다른 날이 있다.
--  syl_plans   담임이 올린 실라버스(반 하나 = 한 줄). 올릴 때마다 그 반의 줄을 통째로 갈아끼운다.
--              cols = 열 이름 [{h1,h2}]  · days = [{d:'2026-12-01', v:[열마다 값]}] (값이 있는 날만)
--
--  Supabase → SQL Editor 에 붙여넣고 Run.
-- ============================================================================
create table if not exists public.syl_events (
  id          uuid primary key default gen_random_uuid(),
  branch_id   text,
  semester_id text not null,
  day         date not null,
  title       text not null,
  kind        text not null default 'info',   -- off(방학·공휴일) · exam(시험) · info(개강·몰입 등)
  dow         text not null default 'ALL',
  updated_by  text,
  updated_at  timestamptz not null default now()
);
create index if not exists syl_events_scope on public.syl_events (semester_id, branch_id);

create table if not exists public.syl_plans (
  branch_id   text not null,
  semester_id text not null,
  teacher_key text not null,
  class_name  text not null,
  track       text not null,                  -- ace · chess
  cols        jsonb not null,
  days        jsonb not null,
  updated_by  text,
  updated_at  timestamptz not null default now(),
  primary key (branch_id, semester_id, teacher_key, class_name)
);

alter table public.syl_events enable row level security;
alter table public.syl_plans  enable row level security;
drop policy if exists syl_events_all on public.syl_events;
create policy syl_events_all on public.syl_events for all using (true) with check (true);
drop policy if exists syl_plans_all on public.syl_plans;
create policy syl_plans_all on public.syl_plans for all using (true) with check (true);

-- 되돌리기(표 삭제):  drop table public.syl_plans; drop table public.syl_events;
