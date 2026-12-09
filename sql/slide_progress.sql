-- ============================================================================
--  슬라이드쇼 이어하기 (학사관리 › 교재리스트 › [슬라이드]) — 표 하나  (처음 한 번만 실행)
--  선생님 계정 × 교재 한 줄: 마지막으로 본 쪽(page), 그 쪽 답까지 다 봤는지(done), 답 나오는 방식(mode).
--  표가 없어도 슬라이드는 열리고, 이어하기가 그 브라우저(localStorage)에만 기억된다.
--  Supabase → SQL Editor 에 붙여넣고 Run.
-- ============================================================================
create table if not exists public.slide_progress (
  user_key   text not null,
  book_key   text not null,
  page       int  not null default 1,
  done       boolean not null default false,
  mode       text,
  updated_at timestamptz not null default now(),
  primary key (user_key, book_key)
);
alter table public.slide_progress enable row level security;
drop policy if exists slide_progress_all on public.slide_progress;
create policy slide_progress_all on public.slide_progress for all using (true) with check (true);

-- 되돌리기(표 삭제):  drop table public.slide_progress;

-- 2026-12-09 추가: 반쪽씩 보기라 '쪽의 위/아래 절반'까지 기억한다. (이미 위 표를 만들었으면 이 줄만 실행)
alter table public.slide_progress add column if not exists part int not null default 0;
