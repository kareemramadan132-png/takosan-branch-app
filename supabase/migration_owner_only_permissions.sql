-- تغيير الصلاحيات (role) لكريم بس، مش أي مدير تاني.
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles
   where id=auth.uid() and role='manager' and status='approved'
     and lower(coalesce(email,''))='kareemramadan132@gmail.com')
$$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

create or replace function public.guard_profile_access() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null then
    if new.role is distinct from old.role and not public.is_owner() then
      raise exception 'only Kareem can change permissions';
    end if;
    if new.status is distinct from old.status and not public.is_manager() then
      raise exception 'only an approved manager can change status';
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
