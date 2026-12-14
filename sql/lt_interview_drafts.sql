-- ============================================================================
-- 레벨테스트 인터뷰 임시 저장 (성적 입력 화면)
--
-- 왜 필요한가:
--   인터뷰 7칸 중 3칸만 입력하고 닫아도 거기까지는 남아야 한다(운영자 요청 2026-12-11).
--   채점 결과(level_test_results)는 지필까지 다 끝나야 생기는 표라서, 그 전 단계의
--   입력은 여기에 따로 둔다. 채점이 끝나 결과가 생기면 이 줄은 쓸모가 없어진다(지우지 않음).
--
--   reservation_id : 어느 예약(응시 건)의 인터뷰인지 — 예약 하나에 한 줄
--   interview      : { speaking: { L:'B', V:'C', ... } }  — 입력한 칸만 들어 있다
--   exam_key / wtype : 목록에서 고른 시험지·Writing 유형(학생을 바꿔 보다 돌아와도 유지)
--
-- 실행: Supabase → SQL Editor 에 붙여넣고 Run (처음 한 번)
-- ============================================================================

create table if not exists public.lt_interview_drafts (
  reservation_id uuid primary key,
  branch_id      text,
  exam_key       text,
  wtype          int,
  interview      jsonb not null default '{}'::jsonb,
  updated_at     timestamptz default now()
);

alter table public.lt_interview_drafts enable row level security;

drop policy if exists lt_interview_drafts_all on public.lt_interview_drafts;
create policy lt_interview_drafts_all on public.lt_interview_drafts
  for all using (true) with check (true);
