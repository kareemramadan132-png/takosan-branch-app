-- نواقص الطلبية: كمية اتطلبت وماوصلتش، وبتتخصم من إجمالي العجز.
-- المفروض = الجرد اليومي + الطلبية - نواقص الطلبية - الويست - المباع.
-- شغّل الملف ده مرة واحدة في Supabase SQL Editor (آمن لإعادة التشغيل).
alter table public.stock_entries
  add column if not exists order_shortage numeric default 0;
update public.stock_entries set order_shortage=0 where order_shortage is null or order_shortage<0;
alter table public.stock_entries alter column order_shortage set default 0;
do $$ begin
  alter table public.stock_entries add constraint stock_entries_order_shortage_nonnegative check(order_shortage>=0);
exception when duplicate_object then null; end $$;

create or replace view public.stock_analysis
with (security_invoker = true) as
select s.business_date, s.product_id, p.category, p.name, p.unit,
  coalesce(s.opening,0) as opening, coalesce(s.incoming,0) as incoming,
  coalesce(s.waste,0) as waste, coalesce(s.consumed,0) as consumed,
  coalesce(s.order_shortage,0) as order_shortage,
  (coalesce(s.opening,0)+coalesce(s.incoming,0)-coalesce(s.order_shortage,0)-coalesce(s.waste,0)-coalesce(s.consumed,0)) as expected,
  s.counted,
  case when s.counted is null then null
       else s.counted-(coalesce(s.opening,0)+coalesce(s.incoming,0)-coalesce(s.order_shortage,0)-coalesce(s.waste,0)-coalesce(s.consumed,0)) end as diff,
  case when s.counted is null then ''
       when s.counted-(coalesce(s.opening,0)+coalesce(s.incoming,0)-coalesce(s.order_shortage,0)-coalesce(s.waste,0)-coalesce(s.consumed,0))<0 then 'عجز'
       when s.counted-(coalesce(s.opening,0)+coalesce(s.incoming,0)-coalesce(s.order_shortage,0)-coalesce(s.waste,0)-coalesce(s.consumed,0))>0 then 'زيادة'
       else 'مظبوط' end as status
from public.stock_entries s join public.products p on p.id=s.product_id;
revoke all on public.stock_analysis from anon;
grant select on public.stock_analysis to authenticated;
