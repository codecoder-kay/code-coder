-- ============================================================================
-- CODE CODER — Review System: confirm the admin account without e-mail
--
-- The Supabase Dashboard's "Confirm user" button sends a confirmation e-mail,
-- and the built-in SMTP is rate limited (a couple of mails per hour). This
-- project does not need that mail: confirming the row directly is enough.
--
-- Run this in the Supabase SQL Editor. It is safe to run more than once.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Mark the admin account as confirmed.
-- ---------------------------------------------------------------------------
update auth.users
set email_confirmed_at = now()
where email = 'codecoder@gmail.com'
  and email_confirmed_at is null;

-- ---------------------------------------------------------------------------
-- 2. Verification
-- Expected: one row, with a non-null email_confirmed_at
-- ---------------------------------------------------------------------------
select email, email_confirmed_at, created_at
from auth.users
where email = 'codecoder@gmail.com';

-- Expected: one row, role = 'admin'
select user_id, email, role
from public.admin_users
where email = 'codecoder@gmail.com';

-- ============================================================================
-- FALLBACK — only if step 1 above did not help
--
-- Supabase sometimes keeps the confirmation state in a column that the
-- statement above does not touch. In that case delete the unconfirmed user
-- and let it be created again with "Confirm email" switched OFF:
--
--   Dashboard -> Authentication -> Sign In / Providers -> Email
--   -> uncheck "Confirm email" -> Save
--
--   then run this in the SQL Editor:
--
-- delete from auth.users where email = 'codecoder@gmail.com';
--
-- and the account will be re-created automatically (already confirmed) the
-- next time the admin page is opened with a fresh sign-up.
-- ============================================================================
