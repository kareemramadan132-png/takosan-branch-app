-- إدارة الدخول: المدير يشوف مين فتح التطبيق ويوافق / يحظر
-- شغّل الملف ده مرة واحدة في Supabase SQL Editor (آمن لإعادة التشغيل).
-- بعدها: أول مدير (كريم) ينشئ حسابه من التطبيق بـ kareemramadan132@gmail.com
-- (إنشاء حساب جديد)، وبعدين يتعيّن يدويًا مرة واحدة من Table Editor أو SQL:
--   update public.profiles set role='manager', status='approved'
--   where email='kareemramadan132@gmail.com';
-- أي مستخدم جديد بعد كده بيبدأ pending ومش هيشوف أي بيانات لحد موافقة المدير.

create extension if not exists pgcrypto;

-- 1) حقول الحالة وآخر ظهور والجهاز على profiles
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists status text not null default 'pending';
alter table public.profiles add column if not exists first_seen_at timestamptz default now();
alter table public.profiles add column if not exists last_seen_at timestamptz;
alter table public.profiles add column if not exists device_id text;
alter table public.profiles add column if not exists device_name text;
alter table public.profiles add column if not exists platform text;
alter table public.profiles add column if not exists user_agent text;
alter table public.profiles add column if not exists app_version text;
alter table public.profiles add column if not exists approved_at timestamptz;
alter table public.profiles add column if not exists approved_by uuid references auth.users(id);
alter table public.profiles add column if not exists blocked_at timestamptz;
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check
  check(status in ('pending','approved','blocked'));
-- المستخدمين القدام اللي كانوا شغالين قبل الميزة دي يفضلوا مسموحين
-- (اللي لسه متعملوش last_seen_at ومفيش حالة معروفة يفضلوا pending؛
--  عدّل يدويًا لو عايز توافق على الكل: update public.profiles set status='approved';)

-- 2) سجل فتح التطبيق (مين فتح وإمتى ومن أي جهاز)
create table if not exists public.access_events(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text, status_at_open text, device_id text, device_name text,
  platform text, user_agent text, app_version text,
  opened_at timestamptz not null default now());
create index if not exists access_events_user_time
  on public.access_events(user_id, opened_at desc);

-- 3) دوال الصلاحيات: المدير لازم يكون approved، والبيانات للـ approved بس
create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.profiles
   where id=auth.uid() and status='approved') $$;

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.profiles
   where id=auth.uid() and role='manager' and status='approved') $$;

-- 4) إنشاء بروفايل pending تلقائيًا مع كل حساب جديد
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,email,full_name,role,status)
  values(new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name',''),'team','pending')
  on conflict(id) do update set email=excluded.email;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5) تسجيل فتح التطبيق: ينشئ البروفايل لو مش موجود، يحدّث آخر ظهور/جهاز،
--    ويسجل حدث — حتى لو pending/blocked عشان المدير يشوف المحاولة.
--    المستخدم ميقدرش يغيّر role/status من هنا أبدًا.
create or replace function public.record_app_open(p_device jsonb default '{}'::jsonb)
returns setof public.profiles
language plpgsql security definer set search_path=public as $$
declare v_email text; v_name text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select email, coalesce(raw_user_meta_data->>'full_name','')
    into v_email, v_name from auth.users where id=auth.uid();
  insert into public.profiles(id,email,full_name,role,status,first_seen_at)
  values(auth.uid(),v_email,v_name,'team','pending',now())
  on conflict(id) do nothing;
  update public.profiles set
    email=coalesce(v_email,email),
    last_seen_at=now(),
    device_id=p_device->>'device_id',
    device_name=p_device->>'device_name',
    platform=p_device->>'platform',
    user_agent=p_device->>'user_agent',
    app_version=p_device->>'app_version'
  where id=auth.uid();
  insert into public.access_events(user_id,email,status_at_open,device_id,device_name,platform,user_agent,app_version)
  select id,email,status,device_id,device_name,platform,user_agent,app_version
  from public.profiles where id=auth.uid();
  return query select * from public.profiles where id=auth.uid();
end $$;
revoke all on function public.record_app_open(jsonb) from public, anon;
grant execute on function public.record_app_open(jsonb) to authenticated;

-- 6) منع أي حد غير مدير معتمد من تغيير role/status + ختم وقت الموافقة/الحظر
create or replace function public.guard_profile_access() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  -- auth.uid() فاضي = تعديل إداري مباشر (SQL Editor/Table Editor/service role):
  -- ده طريق تعيين أول مدير. أي مستخدم مسجل دخول غير مدير ممنوع يغيّر دوره/حالته.
  if auth.uid() is not null and not public.is_manager() then
    if new.role is distinct from old.role or new.status is distinct from old.status then
      raise exception 'only an approved manager can change role/status';
    end if;
  end if;
  if new.status='approved' and old.status is distinct from 'approved' then
    new.approved_at=now(); new.approved_by=auth.uid(); new.blocked_at=null;
  elsif new.status='blocked' and old.status is distinct from 'blocked' then
    new.blocked_at=now();
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_access on public.profiles;
create trigger profiles_guard_access before update on public.profiles
  for each row execute function public.guard_profile_access();

-- 7) RLS: pending/blocked ميشوفوش أي بيانات تشغيلية
alter table public.profiles enable row level security;
alter table public.access_events enable row level security;

drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles for select
  using(id=auth.uid() or public.is_manager());
drop policy if exists profiles_manager_write on public.profiles;
create policy profiles_manager_update on public.profiles for update
  using(public.is_manager()) with check(public.is_manager());
drop policy if exists profiles_manager_insert on public.profiles;
create policy profiles_manager_insert on public.profiles for insert
  with check(public.is_manager());
drop policy if exists profiles_manager_delete on public.profiles;
create policy profiles_manager_delete on public.profiles for delete
  using(public.is_manager());

drop policy if exists access_events_manager_read on public.access_events;
create policy access_events_manager_read on public.access_events for select
  using(public.is_manager() or user_id=auth.uid());
-- الكتابة في access_events من دالة record_app_open بس (security definer)

-- إعادة تعريف سياسات البيانات بشرط approved
drop policy if exists products_read on public.products;
create policy products_read on public.products for select using(public.is_approved());
drop policy if exists stock_read on public.stock_entries;
create policy stock_read on public.stock_entries for select using(public.is_approved());
drop policy if exists stock_insert on public.stock_entries;
create policy stock_insert on public.stock_entries for insert with check(public.is_approved());
drop policy if exists stock_update on public.stock_entries;
create policy stock_update on public.stock_entries for update
  using(public.is_approved()) with check(public.is_approved());
drop policy if exists sales_read on public.sales_days;
create policy sales_read on public.sales_days for select using(public.is_approved());
drop policy if exists sales_insert on public.sales_days;
create policy sales_insert on public.sales_days for insert with check(public.is_approved());
drop policy if exists sales_update on public.sales_days;
create policy sales_update on public.sales_days for update
  using(public.is_approved()) with check(public.is_approved());
drop policy if exists alerts_read on public.alerts;
create policy alerts_read on public.alerts for select using(
  public.is_approved() and (audience='both'
    or (audience='manager' and public.is_manager())
    or (audience='team' and not public.is_manager())));
drop policy if exists alerts_update on public.alerts;
create policy alerts_update on public.alerts for update
  using(public.is_approved()) with check(public.is_approved());
-- employees/attendance/products-write/stock-delete/sales-delete/alerts-insert:
-- لسه مدير بس، وis_manager() بقت تشترط approved كمان.
