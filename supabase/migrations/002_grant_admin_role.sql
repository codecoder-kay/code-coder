-- ============================================================================
-- CODE CODER — Customer Review System
-- Migration 002: grant admin (moderator) rights to the project owner
--
-- IMPORTANT: this migration contains TEMPLATE statements with a placeholder
-- e-mail. It is intentionally NOT auto-applied — run it once, by hand, from
-- the Supabase SQL Editor, after replacing OWNER_EMAIL with the real address.
--
-- Step 1 — create the account in Supabase:
--   Dashboard → Authentication → Users → "Add user"
--   - Email: your address
--   - Auto Confirm User: ON
--   - Password: a strong password
--   (or invite the user and confirm the e-mail from the inbox)
--
-- Step 2 — run the statement below with your e-mail substituted.
-- ============================================================================

-- Grants admin rights to every auth user matching the e-mail.
-- Safe to re-run: it updates the existing row instead of failing.
insert into public.admin_users (user_id, email, role)
select u.id, u.email, 'admin'
from auth.users u
where lower(u.email) = lower('OWNER_EMAIL@example.com')
on conflict (user_id) do update
  set role = excluded.role,
      email = excluded.email;

-- Optional: a second moderator who may approve/reject but cannot be removed
-- accidentally by this script.
-- insert into public.admin_users (user_id, email, role)
-- select u.id, u.email, 'moderator' from auth.users u
-- where lower(u.email) = lower('MODERATOR_EMAIL@example.com')
-- on conflict (user_id) do update set role = excluded.role;

-- ---------------------------------------------------------------------------
-- Optional test data (owner-run only)
-- ---------------------------------------------------------------------------
-- There is intentionally NO seed data in the migrations: the public wall must
-- never display fabricated reviews. To test the flow by hand, insert one row
-- as the owner and approve it from admin.html:
--
-- insert into public.customer_reviews
--   (customer_name, package_name, rating, review_message, status)
-- values
--   ('Uji Coba', 'Cinematic', 5,
--    'Ini baris uji coba. Hapus sebelum rilis.', 'pending');
--
-- Note: the BEFORE INSERT trigger forces status to 'pending' unless the
-- inserting session is an admin, so use the SQL editor for direct inserts.

-- ---------------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------------
-- Expected: one row per granted administrator
-- select user_id, email, role from public.admin_users order by created_at;
