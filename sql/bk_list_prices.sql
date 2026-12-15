-- 교재 정가 이력 (2026-12-15) — 정가를 고쳐도 지난 학기 정가는 안 바뀌게 학기별로 '얼려' 둔다.
-- 배경: bk_books.price 에는 지금 정가 하나뿐이라, 포트폴리오가 26년봄 9,000원 → 여름부터 10,000원으로 바뀐 뒤
--       봄에 정가대로 받은 기록이 '싸게 받음'으로 보였다(판매가 확인 화면).
-- 동작: ① 표 bk_list_prices(교재·학기·그 학기 정가)  ② bk_books.price 가 바뀌는 순간 트리거가
--       '바뀌기 전 정가'를 그 교재의 지난 학기(가장 최근 판매 학기는 빼고)에 자동 저장
--       ③ 처음 한 번은 아래 백업·채우기로 지금까지의 기록을 채운다(그 학기 전 분원이 가장 많이 받은 금액 → 없으면 지금 정가).
-- 되돌리기: drop trigger bk_freeze_list_price on bk_books; drop function bk_freeze_list_price(); drop table bk_list_prices;
create table if not exists bk_list_prices(
  barcode text not null, semester text not null, list_price integer not null,
  source text, created_at timestamptz default now(), primary key(barcode,semester));
alter table bk_list_prices enable row level security;
drop policy if exists bk_list_prices_read on bk_list_prices;
create policy bk_list_prices_read on bk_list_prices for select to anon, authenticated using (true);

-- 처음 채우기: 교재별로 가장 최근에 판 학기는 비워 둔다(그 학기는 지금 정가를 따라감)
with r as (select barcode,semester,unit_price up,sale_date from bk_sales_history where type='출고' and unit_price>0 and semester is not null),
latest as (select distinct on (barcode) barcode,semester from r order by barcode,sale_date desc),
c as (select barcode,semester,up,count(*) n from r group by 1,2,3),
t as (select barcode,semester,sum(n) tot from c group by 1,2),
m as (select distinct on (c.barcode,c.semester) c.barcode,c.semester,c.up mode_up,c.n,t.tot from c join t using(barcode,semester) order by c.barcode,c.semester,c.n desc),
x as (select distinct barcode,semester from r)
insert into bk_list_prices(barcode,semester,list_price,source)
select x.barcode,x.semester,
  case when m.tot>=3 and m.n::float/m.tot>=0.6 then m.mode_up else b.price end,
  case when m.tot>=3 and m.n::float/m.tot>=0.6 then 'backfill_mode' else 'backfill_current' end
from x join bk_books b on b.barcode=x.barcode and b.price>0
left join m on m.barcode=x.barcode and m.semester=x.semester
where not exists (select 1 from latest l where l.barcode=x.barcode and l.semester=x.semester)
on conflict do nothing;

create or replace function bk_freeze_list_price() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.price is distinct from old.price and coalesce(old.price,0)>0 then
    insert into bk_list_prices(barcode,semester,list_price,source)
    select old.barcode,s.semester,old.price,'price_change'
    from (select distinct semester from bk_sales_history where barcode=old.barcode and type='출고' and semester is not null) s
    where s.semester <> coalesce((select semester from bk_sales_history where barcode=old.barcode and type='출고' and semester is not null order by sale_date desc limit 1),'')
    on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists bk_freeze_list_price on bk_books;
create trigger bk_freeze_list_price before update of price on bk_books for each row execute function bk_freeze_list_price();
