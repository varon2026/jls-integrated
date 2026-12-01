-- 교재 PDF 비공개 폴더 (학사관리 › 교재리스트의 [PDF] 버튼) — 처음 한 번만 실행
-- 공개 레포에 PDF 를 두면 로그인 없이 누구나 받을 수 있어서, Supabase Storage 비공개 폴더에 둡니다.
-- 올리는 방법: Supabase → Storage → textbook-pdf → Upload (파일이름은 교재 이름 + .pdf, 글자·숫자만 같으면 인식)

-- 1. 폴더 만들기 (비공개)
insert into storage.buckets (id, name, public)
values ('textbook-pdf', 'textbook-pdf', false)
on conflict (id) do update set public = false;

-- 2. 읽기만 허용 (목록 + 1분짜리 임시 주소 만들기). 올리기·지우기는 허용 안 함 — Supabase 화면(관리자)에서만 합니다.
drop policy if exists "textbook_pdf_read" on storage.objects;
create policy "textbook_pdf_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'textbook-pdf');

-- 3. 확인 (bucket 이 1줄, public 이 false 여야 함)
select id, public from storage.buckets where id = 'textbook-pdf';

-- ── 되돌리기 ─────────────────────────────────────────────
-- drop policy if exists "textbook_pdf_read" on storage.objects;
-- (폴더 지우기: Supabase 화면 Storage 에서 비운 뒤 삭제)
