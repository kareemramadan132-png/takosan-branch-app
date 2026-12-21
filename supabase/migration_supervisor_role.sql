-- دور مشرف فريق: أغلب صلاحيات المدير (داشبورد/جرد/مبيعات/تنبيهات في التطبيق)
-- من غير حضور وانصراف، إدارة دخول، أو إعدادات (دول مدير بس في RLS أصلًا).
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('manager','supervisor','team'));
create or replace function public.is_supervisor() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles
   where id=auth.uid() and role in ('manager','supervisor') and status='approved') $$;
-- تنبيهات العجز (audience=manager) توصل للمشرف كمان
drop policy if exists alerts_read on public.alerts;
create policy alerts_read on public.alerts for select using(
  public.is_approved() and (audience='both'
    or (audience='manager' and public.is_supervisor())
    or (audience='team' and not public.is_supervisor())));
