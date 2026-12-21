-- سيستم إدارة الفرع — Supabase schema + RLS
-- شغّل الملف ده في Supabase SQL Editor، وبعده seed.sql
create extension if not exists pgcrypto;

create table if not exists public.profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text, email text,
  role text not null default 'team' check(role in ('manager','team')),
  -- إدارة الدخول: أي مستخدم جديد pending لحد موافقة المدير، وblocked ميقدرش يستخدم التطبيق
  status text not null default 'pending' check(status in ('pending','approved','blocked')),
  first_seen_at timestamptz default now(), last_seen_at timestamptz,
  device_id text, device_name text, platform text, user_agent text, app_version text,
  approved_at timestamptz, approved_by uuid references auth.users(id), blocked_at timestamptz,
  fcm_token text, created_at timestamptz default now());

-- سجل فتح التطبيق (مين فتح وإمتى ومن أي جهاز) — المدير بس يقراه
create table if not exists public.access_events(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text, status_at_open text, device_id text, device_name text,
  platform text, user_agent text, app_version text,
  opened_at timestamptz not null default now());

create table if not exists public.products(
  id bigint generated always as identity primary key,
  name text unique not null,
  category text not null check(category in ('خضار','بروتين','صوصات','دراي','باكينج','بار')),
  unit text not null default 'جرام', par_level numeric default 0,
  active boolean default true, created_at timestamptz default now());

create table if not exists public.employees(
  id bigint generated always as identity primary key,
  name text not null, role text, shift text, phone text, active boolean default true);

create table if not exists public.stock_entries(
  id bigint generated always as identity primary key,
  business_date date not null, product_id bigint not null references public.products(id),
  opening numeric default 0, incoming numeric default 0, waste numeric default 0,
  consumed numeric default 0, order_shortage numeric default 0 check(order_shortage>=0), counted numeric,
  entered_by uuid references auth.users(id), updated_at timestamptz default now(),
  unique(business_date,product_id));

create table if not exists public.sales_days(
  business_date date primary key, net numeric, takeaway numeric, dine_in numeric,
  delivery numeric, transactions int, sushi_pop int, sushi_burger int, app_orders int,
  entered_by uuid references auth.users(id), updated_at timestamptz default now());

-- الحضور: مدير بس (RLS تحت)
create table if not exists public.attendance(
  id bigint generated always as identity primary key,
  business_date date not null, employee_id bigint not null references public.employees(id),
  status text check(status in ('حاضر','غائب','إجازة','تأخير')),
  check_in time, check_out time, notes text, unique(business_date,employee_id));

create table if not exists public.alerts(
  id bigint generated always as identity primary key,
  audience text check(audience in ('manager','team','both')),
  type text, title text, body text, business_date date,
  is_read boolean default false, created_at timestamptz default now());

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.profiles where id=auth.uid() and status='approved') $$;

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.profiles
   where id=auth.uid() and role='manager' and status='approved') $$;

-- بروفايل pending تلقائيًا مع كل حساب جديد + تسجيل فتح التطبيق/الجهاز/آخر ظهور
-- (التفاصيل الكاملة والتريجرات في migration_access_control.sql — شغّله بعد الملف ده
--  أو لو المشروع شغال أصلًا شغّله لوحده). أول مدير: عدّل صفه يدويًا
--  role='manager', status='approved' من Table Editor.

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.employees enable row level security;
alter table public.stock_entries enable row level security;
alter table public.sales_days enable row level security;
alter table public.attendance enable row level security;
alter table public.alerts enable row level security;
alter table public.access_events enable row level security;

-- profiles: كل واحد يشوف نفسه، المدير يشوف الكل ويدير الأدوار
create policy profiles_self on public.profiles for select using(id=auth.uid() or public.is_manager());
create policy profiles_manager_update on public.profiles for update using(public.is_manager()) with check(public.is_manager());
create policy profiles_manager_insert on public.profiles for insert with check(public.is_manager());
create policy profiles_manager_delete on public.profiles for delete using(public.is_manager());
create policy access_events_manager_read on public.access_events for select
  using(public.is_manager() or user_id=auth.uid());

-- products: الكل يقرأ، المدير بس يعدل
create policy products_read on public.products for select using(public.is_approved());
create policy products_manager on public.products for insert with check(public.is_manager());
create policy products_manager_upd on public.products for update using(public.is_manager()) with check(public.is_manager());
create policy products_manager_del on public.products for delete using(public.is_manager());

-- employees + attendance: مدير بس قراءة وكتابة
create policy employees_manager on public.employees for all using(public.is_manager()) with check(public.is_manager());
create policy attendance_manager on public.attendance for all using(public.is_manager()) with check(public.is_manager());

-- stock + sales: الفريق يدخل أرقام (insert/update)، المدير كل حاجة
create policy stock_read on public.stock_entries for select using(public.is_approved());
create policy stock_insert on public.stock_entries for insert with check(public.is_approved());
create policy stock_update on public.stock_entries for update using(public.is_approved()) with check(public.is_approved());
create policy stock_delete_manager on public.stock_entries for delete using(public.is_manager());
create policy sales_read on public.sales_days for select using(public.is_approved());
create policy sales_insert on public.sales_days for insert with check(public.is_approved());
create policy sales_update on public.sales_days for update using(public.is_approved()) with check(public.is_approved());
create policy sales_delete_manager on public.sales_days for delete using(public.is_manager());

-- alerts: حسب الجمهور
create policy alerts_read on public.alerts for select using(
  public.is_approved() and (audience='both'
    or (audience='manager' and public.is_manager())
    or (audience='team' and not public.is_manager())));
create policy alerts_manager_write on public.alerts for insert with check(public.is_manager());
create policy alerts_update on public.alerts for update using(public.is_approved()) with check(public.is_approved());

-- View تحليل العجز/الزيادة بالعدد بس (من غير فلوس)
-- security_invoker: RLS على الجداول الأصلية يفضل شغال على اللي بيقرأ الـ view
create or replace view public.stock_analysis
with (security_invoker = true) as
select s.business_date, s.product_id, p.category, p.name, p.unit,
  coalesce(s.opening,0) as opening, coalesce(s.incoming,0) as incoming,
  coalesce(s.waste,0) as waste, coalesce(s.consumed,0) as consumed, coalesce(s.order_shortage,0) as order_shortage,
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
-- صلاحيات الوصول للجداول: RLS بيحكم مين يشوف إيه، بس من غير GRANT
-- الـ API بيرفض أصلًا (permission denied). anon ملوش أي حاجة.
grant select, insert, update, delete on
  public.profiles, public.access_events, public.products, public.employees,
  public.stock_entries, public.sales_days, public.attendance, public.alerts
  to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on public.profiles, public.access_events, public.products, public.employees,
  public.stock_entries, public.sales_days, public.attendance, public.alerts from anon;
