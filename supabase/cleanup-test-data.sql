-- ============================================================================
-- CODE CODER — Review System: cleanup of test rows
--
-- Run this in the Supabase SQL Editor when you want to remove leftovers from
-- testing. It is safe to run more than once.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Remove the rows created while testing the security model.
--    ("Hacker" was inserted by an automated check that tried to publish a
--     review directly; the database correctly forced it to 'pending', but it
--     should not sit in the moderation queue — and it must never be
--     approved, or it shows up on the public wall as a real testimonial.)
-- ---------------------------------------------------------------------------
delete from public.customer_reviews
where lower(btrim(customer_name)) in ('hacker', 'uji coba');

-- ---------------------------------------------------------------------------
-- 2. Optional: one clearly-labelled row so you can see the moderation flow
--    working end to end. Change the name before you submit it, and delete
--    it once you have approved it once.
-- ---------------------------------------------------------------------------
-- insert into public.customer_reviews
--   (customer_name, package_name, rating, review_message, status)
-- values
--   ('Uji Coba', 'Cinematic', 5,
--    'Ini baris uji coba. Hapus sebelum rilis.', 'pending');

-- ---------------------------------------------------------------------------
-- 3. Verification
-- ---------------------------------------------------------------------------

-- Expected: every pending/rejected row listed here, nothing else.
-- select id, customer_name, package_name, rating, status, created_at
--   from public.customer_reviews order by created_at desc;

-- Expected: exactly one row, with role = 'admin'.
-- select user_id, email, role from public.admin_users order by created_at;

-- Expected: rls_enabled = true
-- select relname, relrowsecurity from pg_class
--   where relname in ('customer_reviews', 'admin_users');

-- Expected: three policies on customer_reviews
-- select policyname, cmd, roles from pg_policies
--   where tablename = 'customer_reviews';
