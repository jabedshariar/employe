-- Vision Trade International (VTI) Employee Management System
-- Run this complete file once in Supabase -> SQL Editor -> New query.
-- Default company timezone is Asia/Dhaka. HR/Admin can change it later in company_settings.

create extension if not exists pgcrypto;

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text not null,
  address text not null,
  department_id uuid references public.departments(id) on delete set null,
  role text not null default 'employee' check (role in ('super_admin', 'hr', 'manager', 'employee')),
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- NID is kept in a separate table so department managers cannot read it.
create table if not exists public.employee_private (
  employee_id uuid primary key references public.profiles(id) on delete cascade,
  nid_number text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.company_settings (
  id boolean primary key default true check (id = true),
  company_name text not null default 'Vision Trade International',
  timezone text not null default 'Asia/Dhaka',
  updated_at timestamptz not null default now()
);

insert into public.company_settings (id, company_name, timezone)
values (true, 'Vision Trade International', 'Asia/Dhaka')
on conflict (id) do nothing;

-- One row per weekday: 0 = Sunday, 1 = Monday, ... 6 = Saturday.
create table if not exists public.work_schedules (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null unique check (weekday between 0 and 6),
  is_working_day boolean not null default false,
  start_time time,
  end_time time,
  grace_period_minutes integer not null default 0 check (grace_period_minutes between 0 and 240),
  updated_at timestamptz not null default now(),
  constraint valid_work_schedule check (
    (is_working_day = false) or
    (start_time is not null and end_time is not null and end_time > start_time)
  )
);

insert into public.work_schedules (weekday, is_working_day)
select day_number, false
from generate_series(0, 6) as day_number
on conflict (weekday) do nothing;

create table if not exists public.employee_holidays (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  holiday_date date not null,
  reason text not null default 'HR-assigned holiday',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (employee_id, holiday_date)
);

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  attendance_date date not null,
  check_in timestamptz,
  check_out timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, attendance_date),
  constraint checkout_after_checkin check (
    check_out is null or (check_in is not null and check_out >= check_in)
  )
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Helper functions use SECURITY DEFINER to avoid recursive RLS policy evaluation.
create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin_or_hr()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('super_admin', 'hr') and status = 'active'
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin' and status = 'active'
  );
$$;

create or replace function public.is_manager_of(target_employee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles manager_profile
    join public.profiles employee_profile
      on employee_profile.department_id = manager_profile.department_id
    where manager_profile.id = auth.uid()
      and manager_profile.role = 'manager'
      and manager_profile.status = 'active'
      and employee_profile.id = target_employee_id
  );
$$;

-- New registrations are always created as pending employees. Role/status cannot be supplied by the browser.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  metadata jsonb;
begin
  metadata := coalesce(new.raw_user_meta_data, '{}'::jsonb);

  insert into public.profiles (id, full_name, email, phone, address, role, status)
  values (
    new.id,
    coalesce(nullif(metadata ->> 'full_name', ''), 'New employee'),
    new.email,
    coalesce(metadata ->> 'phone', ''),
    coalesce(metadata ->> 'address', ''),
    'employee',
    'pending'
  )
  on conflict (id) do nothing;

  insert into public.employee_private (employee_id, nid_number)
  values (new.id, coalesce(metadata ->> 'nid_number', 'NOT_PROVIDED'))
  on conflict (employee_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_vti on auth.users;
create trigger on_auth_user_created_vti
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Prevent HR and ordinary users from changing privileged roles.
create or replace function public.protect_profile_privileged_fields()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  actor_role text;
begin
  if current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  select role into actor_role from public.profiles where id = auth.uid();

  if new.id is distinct from old.id then
    raise exception 'An employee profile ID cannot be changed';
  end if;

  if new.role is distinct from old.role and actor_role is distinct from 'super_admin' then
    raise exception 'Only a super admin can change employee roles';
  end if;

  if new.status is distinct from old.status and actor_role not in ('super_admin', 'hr') then
    raise exception 'Only HR or a super admin can change employee status';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profile_privileged_fields_vti on public.profiles;
create trigger protect_profile_privileged_fields_vti
before update on public.profiles
for each row execute procedure public.protect_profile_privileged_fields();

-- Server-timestamped attendance actions. The client cannot choose the attendance time or date.
create or replace function public.record_check_in()
returns public.attendance_records
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_id uuid := auth.uid();
  company_timezone text;
  company_date date;
  result_row public.attendance_records;
begin
  if actor_id is null then
    raise exception 'You must be logged in';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = actor_id and status = 'active'
  ) then
    raise exception 'Your account is not active. Contact HR';
  end if;

  select timezone into company_timezone from public.company_settings where id = true;
  company_timezone := coalesce(company_timezone, 'Asia/Dhaka');
  company_date := (now() at time zone company_timezone)::date;

  if exists (
    select 1 from public.attendance_records
    where employee_id = actor_id and attendance_date = company_date and check_in is not null
  ) then
    raise exception 'You have already checked in today';
  end if;

  insert into public.attendance_records (employee_id, attendance_date, check_in)
  values (actor_id, company_date, now())
  returning * into result_row;

  insert into public.audit_logs (actor_id, action, target_id, details)
  values (actor_id, 'attendance.check_in', result_row.id, jsonb_build_object('attendance_date', company_date));

  return result_row;
end;
$$;

create or replace function public.record_check_out()
returns public.attendance_records
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_id uuid := auth.uid();
  company_timezone text;
  company_date date;
  result_row public.attendance_records;
begin
  if actor_id is null then
    raise exception 'You must be logged in';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = actor_id and status = 'active'
  ) then
    raise exception 'Your account is not active. Contact HR';
  end if;

  select timezone into company_timezone from public.company_settings where id = true;
  company_timezone := coalesce(company_timezone, 'Asia/Dhaka');
  company_date := (now() at time zone company_timezone)::date;

  select * into result_row
  from public.attendance_records
  where employee_id = actor_id and attendance_date = company_date
  for update;

  if result_row.id is null or result_row.check_in is null then
    raise exception 'You must check in before checking out';
  end if;

  if result_row.check_out is not null then
    raise exception 'You have already checked out today';
  end if;

  update public.attendance_records
  set check_out = now(), updated_at = now()
  where id = result_row.id
  returning * into result_row;

  insert into public.audit_logs (actor_id, action, target_id, details)
  values (actor_id, 'attendance.check_out', result_row.id, jsonb_build_object('attendance_date', company_date));

  return result_row;
end;
$$;

-- Enable row-level security on all application tables.
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.employee_private enable row level security;
alter table public.company_settings enable row level security;
alter table public.work_schedules enable row level security;
alter table public.employee_holidays enable row level security;
alter table public.attendance_records enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: employees can read their own record; HR/Admin can read all; managers can read their department.
drop policy if exists profiles_select_vti on public.profiles;
create policy profiles_select_vti on public.profiles
for select to authenticated
using (id = auth.uid() or public.is_admin_or_hr() or public.is_manager_of(id));

drop policy if exists profiles_update_vti on public.profiles;
create policy profiles_update_vti on public.profiles
for update to authenticated
using (public.is_admin_or_hr())
with check (public.is_admin_or_hr());

-- NID is visible only to the employee concerned and HR/Admin.
drop policy if exists employee_private_select_vti on public.employee_private;
create policy employee_private_select_vti on public.employee_private
for select to authenticated
using (employee_id = auth.uid() or public.is_admin_or_hr());

-- Departments are visible to authenticated users; HR/Admin manage them.
drop policy if exists departments_select_vti on public.departments;
create policy departments_select_vti on public.departments
for select to authenticated using (true);

drop policy if exists departments_insert_vti on public.departments;
create policy departments_insert_vti on public.departments
for insert to authenticated with check (public.is_admin_or_hr());

drop policy if exists departments_update_vti on public.departments;
create policy departments_update_vti on public.departments
for update to authenticated using (public.is_admin_or_hr()) with check (public.is_admin_or_hr());

drop policy if exists departments_delete_vti on public.departments;
create policy departments_delete_vti on public.departments
for delete to authenticated using (public.is_admin_or_hr());

-- Schedules are readable by all active signed-in users; only HR/Admin can change them.
drop policy if exists schedules_select_vti on public.work_schedules;
create policy schedules_select_vti on public.work_schedules
for select to authenticated using (true);

drop policy if exists schedules_insert_vti on public.work_schedules;
create policy schedules_insert_vti on public.work_schedules
for insert to authenticated with check (public.is_admin_or_hr());

drop policy if exists schedules_update_vti on public.work_schedules;
create policy schedules_update_vti on public.work_schedules
for update to authenticated using (public.is_admin_or_hr()) with check (public.is_admin_or_hr());

drop policy if exists schedules_delete_vti on public.work_schedules;
create policy schedules_delete_vti on public.work_schedules
for delete to authenticated using (public.is_admin_or_hr());

-- Holidays are assigned by HR/Admin only. Employees can see their own; managers can see their department.
drop policy if exists holidays_select_vti on public.employee_holidays;
create policy holidays_select_vti on public.employee_holidays
for select to authenticated
using (employee_id = auth.uid() or public.is_admin_or_hr() or public.is_manager_of(employee_id));

drop policy if exists holidays_insert_vti on public.employee_holidays;
create policy holidays_insert_vti on public.employee_holidays
for insert to authenticated with check (public.is_admin_or_hr() and created_by = auth.uid());

drop policy if exists holidays_delete_vti on public.employee_holidays;
create policy holidays_delete_vti on public.employee_holidays
for delete to authenticated using (public.is_admin_or_hr());

-- Attendance can only be changed through the two secure RPC functions above.
drop policy if exists attendance_select_vti on public.attendance_records;
create policy attendance_select_vti on public.attendance_records
for select to authenticated
using (employee_id = auth.uid() or public.is_admin_or_hr() or public.is_manager_of(employee_id));

-- Company settings are readable by signed-in users and editable by HR/Admin.
drop policy if exists company_settings_select_vti on public.company_settings;
create policy company_settings_select_vti on public.company_settings
for select to authenticated using (true);

drop policy if exists company_settings_update_vti on public.company_settings;
create policy company_settings_update_vti on public.company_settings
for update to authenticated using (public.is_admin_or_hr()) with check (public.is_admin_or_hr());

-- Audit logs are visible to HR/Admin only. Writes are performed by trusted database functions.
drop policy if exists audit_logs_select_vti on public.audit_logs;
create policy audit_logs_select_vti on public.audit_logs
for select to authenticated using (public.is_admin_or_hr());

-- RPC permissions. Revoke the default PUBLIC execute grant, then allow authenticated users only.
revoke all on function public.record_check_in() from public, anon;
revoke all on function public.record_check_out() from public, anon;
revoke all on function public.current_app_role() from public, anon;
revoke all on function public.is_admin_or_hr() from public, anon;
revoke all on function public.is_super_admin() from public, anon;
revoke all on function public.is_manager_of(uuid) from public, anon;

grant execute on function public.record_check_in() to authenticated;
grant execute on function public.record_check_out() to authenticated;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_admin_or_hr() to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_manager_of(uuid) to authenticated;

grant select on public.profiles, public.employee_private, public.departments,
  public.company_settings, public.work_schedules, public.employee_holidays,
  public.attendance_records, public.audit_logs to authenticated;
grant update on public.profiles, public.departments, public.work_schedules,
  public.company_settings to authenticated;
grant insert, delete on public.departments, public.work_schedules,
  public.employee_holidays to authenticated;

-- IMPORTANT: create your first account through /register, then promote it using the bootstrap SQL
-- in README.md. Never expose a Supabase service-role key in the browser or GitHub repository.
