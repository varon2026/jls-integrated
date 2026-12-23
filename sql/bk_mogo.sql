-- 모의고사비(2026-12-23, 이미 적용함): 응시 안 함 학생 표 + 공통 교재 '모의고사비'
-- 모의고사비 청구 = bk_sales_history 출고(barcode MOGO-8500, 8,500원), 본사 송금 = 같은 바코드 입고(8,000원 × 인원).
create table if not exists bk_mogo_skip(
  branch text not null, semester text not null, student_id text not null,
  student_name text, created_at timestamptz default now(),
  primary key(branch,semester,student_id));
alter table bk_mogo_skip enable row level security;
create policy bk_mogo_skip_read on bk_mogo_skip for select using (true);
create policy bk_mogo_skip_ins on bk_mogo_skip for insert with check (true);
create policy bk_mogo_skip_del on bk_mogo_skip for delete using (true);
grant select,insert,delete on bk_mogo_skip to anon, authenticated;
insert into bk_books(barcode,name,price,purchase_price,branch,vendor,note)
values('MOGO-8500','모의고사비',8500,8000,'','정상본사','모의고사비 — 학생 8,500원 / 본사 8,000원')
on conflict (barcode) do nothing;
-- 되돌리기: drop table bk_mogo_skip; delete from bk_sales_history where barcode='MOGO-8500'; delete from bk_books where barcode='MOGO-8500';
