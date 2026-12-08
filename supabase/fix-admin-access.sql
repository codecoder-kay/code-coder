-- ============================================================================
-- CODE CODER — Review System: restore admin access (no e-mail required)
--
-- Use this when the admin account cannot sign in any more, e.g. after a
-- password reset from the Supabase Dashboard, or after the account was
-- deleted and re-created by hand.
--
-- It does three things, all in the database:
--   1. forces the password back to a known value
--   2. makes sure the account is confirmed
--   3. re-grants the moderation role (the roster row is bound to the user id,
--      so it is lost if the auth user was ever re-created)
--
-- Run it in the Supabase SQL Editor. It is safe to run more than once.
-- ============================================================================

-- pgcrypto lives in the "extensions" schema on Supabase, but the project's
-- own migration may have created it in "public". Both are searched.
set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- 1. Password
--    GoTrue stores passwords as bcrypt. This writes the same kind of hash
--    for the password below.
--
--    >>> EDIT THE LINE BELOW FIRST: put YOUR OWN password in place of
--    >>> GANTI_DENGAN_PASSWORD_ANDA, then run this file.
--    >>> The placeholder is deliberate — no live credential is kept in this
--    >>> repository.
-- ---------------------------------------------------------------------------
update auth.users
set encrypted_password = crypt('GANTI_DENGAN_PASSWORD_ANDA', gen_salt('bf', 10))
where email = 'codecoder@gmail.com';

-- ---------------------------------------------------------------------------
-- 2. Confirmation
-- ---------------------------------------------------------------------------
update auth.users
set email_confirmed_at = coalesce(email_confirmed_at, now())
where email = 'codecoder@gmail.com';

-- ---------------------------------------------------------------------------
-- 3. Moderation role
--    Resolves the current user id from the e-mail, so this also repairs the
--    grant after the auth user was deleted and re-created.
-- ---------------------------------------------------------------------------
insert into public.admin_users (user_id, email, role)
select u.id, u.email, 'admin'
from auth.users u
where lower(u.email) = lower('codecoder@gmail.com')
on conflict (user_id) do update
  set role = excluded.role,
      email = excluded.email;

-- ---------------------------------------------------------------------------
-- 4. Verification
-- ---------------------------------------------------------------------------

-- Expected: one row, email_confirmed_at is filled in
select email, email_confirmed_at, encrypted_password is not null as has_password
from auth.users
where email = 'codecoder@gmail.com';

-- Expected: one row, role = 'admin', user_id = the id above
select user_id, email, role
from public.admin_users
where email = 'codecoder@gmail.com';

-- ============================================================================
-- FALLBACK — if the statements above report an error
--
-- a) "function crypt(...) does not exist"
--    pgcrypto is not where we expect it. Run this first:
--      create extension if not exists pgcrypto with schema extensions;
--      select extschema from pg_extension where extname = 'pgcrypto';
--    and use the schema it returns as the first entry of the search_path.
--
-- b) The password is still rejected
--    Auth -> Sign In / Providers -> Email -> uncheck "Confirm email", then
--    delete the account and let it be created again:
--      delete from auth.users where email = 'codecoder@gmail.com';
--    and re-run this file afterwards.
-- ============================================================================
