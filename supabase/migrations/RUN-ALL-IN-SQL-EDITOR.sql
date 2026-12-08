-- ============================================================================
-- CODE CODER — Customer Review System
-- Migration 001: customer_reviews table, admin roles, RLS policies, realtime
--
-- Run this in the Supabase SQL Editor, or with the Supabase CLI:
--   supabase db push
--
-- Safe to run more than once (idempotent).
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Reviews table
-- ---------------------------------------------------------------------------
create table if not exists public.customer_reviews (
  id             uuid        primary key default gen_random_uuid(),
  customer_name  text        not null,
  package_name   text        not null,
  rating         integer     not null,
  review_message text        not null,
  status         text        not null default 'pending',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  -- Length limits + integrity guards
  constraint customer_reviews_customer_name_len
    check (char_length(btrim(customer_name)) between 1 and 80),

  constraint customer_reviews_package_name_allowed
    check (package_name in (
      'Full Games', 'Ultimate Adventure', 'Pixel', 'Cinematic', 'Countdown',
      'GF Day', 'Sweet', 'Flower Basic', 'Simple', 'Love Wall'
    )),

  constraint customer_reviews_rating_range
    check (rating between 1 and 5),

  constraint customer_reviews_message_len
    check (char_length(btrim(review_message)) between 10 and 1000),

  constraint customer_reviews_status_allowed
    check (status in ('pending', 'approved', 'rejected'))
);

comment on table public.customer_reviews is
  'Customer testimonials for CODE CODER. Public visitors may insert (always pending) and read approved rows only.';

-- Frequently queried columns: approved feed (newest first) + moderation queues
create index if not exists customer_reviews_status_created_idx
  on public.customer_reviews (status, created_at desc);

create index if not exists customer_reviews_created_at_idx
  on public.customer_reviews (created_at desc);

create index if not exists customer_reviews_package_name_idx
  on public.customer_reviews (package_name);

-- ---------------------------------------------------------------------------
-- 2. Admin roster (role-based authorization, enforced by the database)
-- ---------------------------------------------------------------------------
create table if not exists public.admin_users (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null unique references auth.users (id) on delete cascade,
  email      text        not null,
  role       text        not null default 'admin',
  created_at timestamptz not null default now(),

  constraint admin_users_role_allowed
    check (role in ('admin', 'moderator'))
);

comment on table public.admin_users is
  'Authorized CODE CODER moderators. Rows are granted manually by the project owner via the SQL editor.';

-- ---------------------------------------------------------------------------
-- 3. Helper functions
-- ---------------------------------------------------------------------------
-- Authorization helper: true only for users listed in admin_users.
-- SECURITY DEFINER lets the RLS policies read the roster without exposing it.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
      and role in ('admin', 'moderator')
  );
$$;

-- Keeps updated_at fresh on every write.
create or replace function public.set_customer_reviews_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- New submissions are ALWAYS pending. A value sent by the browser is ignored,
-- so a visitor can never publish (or pre-approve) their own review.
create or replace function public.enforce_customer_reviews_submission_status()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and not public.is_admin() then
    new.status := 'pending';
  end if;
  return new;
end;
$$;

-- Keep the triggers idempotent.
drop trigger if exists trg_customer_reviews_updated_at on public.customer_reviews;
create trigger trg_customer_reviews_updated_at
  before update on public.customer_reviews
  for each row execute function public.set_customer_reviews_updated_at();

drop trigger if exists trg_customer_reviews_submission_status on public.customer_reviews;
create trigger trg_customer_reviews_submission_status
  before insert on public.customer_reviews
  for each row execute function public.enforce_customer_reviews_submission_status();

-- ---------------------------------------------------------------------------
-- 4. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.customer_reviews enable row level security;
alter table public.admin_users   enable row level security;

-- Public: read approved reviews only (pending/rejected stay invisible).
drop policy if exists "public read approved reviews" on public.customer_reviews;
create policy "public read approved reviews"
  on public.customer_reviews
  for select
  to anon, authenticated
  using (status = 'approved');

-- Public: submit a review. Status is forced to 'pending' by the trigger above,
-- and the WITH CHECK additionally rejects any non-pending insert.
drop policy if exists "public submit review" on public.customer_reviews;
create policy "public submit review"
  on public.customer_reviews
  for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and rating between 1 and 5
  );

-- Admins: full moderation (view all, approve, reject, delete).
drop policy if exists "admin manage reviews" on public.customer_reviews;
create policy "admin manage reviews"
  on public.customer_reviews
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Admins: read the roster. No client-side insert/update/delete policy exists,
-- so only the SQL editor (service role) can grant or remove admin rights.
drop policy if exists "admin read admin roster" on public.admin_users;
create policy "admin read admin roster"
  on public.admin_users
  for select
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 5. Explicit grants (Supabase grants ALL on public tables by default)
-- ---------------------------------------------------------------------------
revoke all on public.customer_reviews from anon, authenticated;
grant select, insert on public.customer_reviews to anon, authenticated;
grant select, insert, update, delete on public.customer_reviews to authenticated;

revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;

-- The policy helper must be callable by the roles whose policies reference it.
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Realtime — lets the public wall refresh the moment a review is approved
-- ---------------------------------------------------------------------------
alter table public.customer_reviews replica identity full;

do $$
begin
  -- Supabase may already ship the realtime publication as FOR ALL TABLES, in
  -- which case adding the table again raises "already member of publication".
  -- Both cases are handled so the migration always completes.
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.customer_reviews;
    exception when duplicate_object then
      null;
    end;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Verification queries (run after this migration to confirm the setup)
-- ---------------------------------------------------------------------------
-- Expected: rls_enabled = true
-- select relname, relrowsecurity from pg_class where relname = 'customer_reviews';
--
-- Expected: three rows — public read, public submit, admin manage
-- select policyname, cmd, roles from pg_policies where tablename = 'customer_reviews';

-- ============================================================================
-- PART 2 — grant moderator rights to the project owner
-- Owner account: codecoder@gmail.com  (already created in Authentication -> Users).
-- The account must already exist in Dashboard -> Authentication -> Users.
-- ============================================================================

insert into public.admin_users (user_id, email, role)
select u.id, u.email, 'admin'
from auth.users u
where lower(u.email) = lower('codecoder@gmail.com')
on conflict (user_id) do update
  set role = excluded.role,
      email = excluded.email;

-- Optional: a second moderator who may approve/reject but cannot be removed
-- accidentally by this script.
-- insert into public.admin_users (user_id, email, role)
-- select u.id, u.email, 'moderator' from auth.users u
-- where lower(u.email) = lower('MODERATOR_EMAIL@example.com')
-- on conflict (user_id) do update set role = excluded.role;
