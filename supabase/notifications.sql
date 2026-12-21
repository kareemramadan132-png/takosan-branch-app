-- تنبيهات مجدولة (اختياري): فعّل pg_cron + Edge Function للإرسال FCM
-- 1) جدول تنبيهات يوم ناقص + عجز يتعمل بـ function دي وتتنده من cron 22:30 و09:00
create or replace function public.generate_daily_alerts(d date default current_date)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from public.stock_entries where business_date=d and counted is not null) then
    insert into public.alerts(audience,type,title,body,business_date)
    values('both','missing_stock','جرد اليوم لسه متسجلش','ادخل الجرد الفعلي قبل القفل',d);
  end if;
  if not exists(select 1 from public.sales_days where business_date=d and net is not null) then
    insert into public.alerts(audience,type,title,body,business_date)
    values('both','missing_sales','مبيعات اليوم لسه متسجلتش','سجل مبيعات اليوم',d);
  end if;
  if not exists(select 1 from public.attendance where business_date=d) then
    insert into public.alerts(audience,type,title,body,business_date)
    values('manager','missing_attendance','حضور اليوم لسه متسجلش','سجل حضور وانصراف الفريق',d);
  end if;
  insert into public.alerts(audience,type,title,body,business_date)
  select 'manager','shortage','عجز: '||name,'العجز '||abs(diff)||' '||unit||' ('||category||')',d
  from public.stock_analysis where business_date=d and status='عجز';
end $$;
-- مثال جدولة بعد تفعيل pg_cron:
-- select cron.schedule('alerts-night','30 22 * * *',$$select public.generate_daily_alerts()$$);
-- select cron.schedule('alerts-morning','0 9 * * *',$$select public.generate_daily_alerts(current_date-1)$$);
-- Push: Edge Function تقرأ alerts الجديدة وتبعت FCM لتوكنات profiles.fcm_token حسب audience.
-- أسرار FCM تتحط في Supabase Edge Function secrets، مش في التطبيق.
