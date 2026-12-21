-- صلاحيات الوصول للجداول: RLS بيحكم مين يشوف إيه، بس من غير GRANT
-- الـ API بيرفض أصلًا (permission denied). anon ملوش أي حاجة.
grant select, insert, update, delete on
  public.profiles, public.access_events, public.products, public.employees,
  public.stock_entries, public.sales_days, public.attendance, public.alerts
  to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on public.profiles, public.access_events, public.products, public.employees,
  public.stock_entries, public.sales_days, public.attendance, public.alerts from anon;
