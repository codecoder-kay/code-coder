# CODE CODER — Customer Review System

Supabase-backed customer reviews for the CODE CODER site: an animated public
review wall, a "Write a Review" submission flow, and a secure moderation desk.

---

## 1. What was built

| Area | File | Notes |
|---|---|---|
| Database + RLS | `supabase/migrations/001_create_customer_reviews.sql` | Table, constraints, triggers, policies, realtime |
| Admin grant | `supabase/migrations/002_grant_admin_role.sql` | One-time owner-run script |
| Public wall | `assets/reviews.js`, `assets/reviews.css`, `index.html` | Dual-direction marquee, stats, submission modal |
| Moderation | `admin.html`, `assets/admin.js`, `assets/admin.css` | Sign-in, filters, approve/reject/delete |
| Config | `assets/supabase-config.js`, `.env.example` | URL + publishable key |

The rest of the site (hero, catalog, estimator, FAQ, order modal, art direction)
was **not** modified. Only the review section was replaced, and the dead CSS
for the old static review cards was removed.

---

## 2. Setup status

**Project:** `https://ksadkauaqexlwbzkvlaq.supabase.co`
**Admin account:** `codecoder@gmail.com`

Two owner actions are left. Everything else is done and verified.

### Step 1 — Create the database objects ✅ *(done, verified 2026-12-08)*

`supabase/migrations/RUN-ALL-IN-SQL-EDITOR.sql` has been run in the Supabase
SQL Editor. The schema, the triggers, the RLS policies and the realtime
publication are all live, and the admin grant for `codecoder@gmail.com` was
inserted. The file is idempotent, so it can be re-run at any time.

### Step 2 — Confirm the admin account *(owner — 1 minute)* ← **the last blocker**

The account `codecoder@gmail.com` exists but the project requires e-mail
confirmation, and it has not been confirmed. Sign-in fails with
`Email not confirmed` until it is.

**Do it from the SQL Editor, not the Dashboard.** The Dashboard's "Confirm
user" button sends a confirmation e-mail, and Supabase's built-in SMTP is
rate limited (a couple of mails per hour), so it fails with
`email rate limit exceeded`. The project does not need that mail.

Supabase Dashboard → **SQL Editor** → **New query** → open
`supabase/fix-admin-access.sql`, replace `GANTI_DENGAN_PASSWORD_ANDA` with
your own password → paste → **Run**. It does three things at once:

1. forces the password back to the value you put in the file (GoTrue stores
   passwords as bcrypt, so this writes the same kind of hash),
2. makes sure the account is confirmed,
3. re-grants the moderation role — the `admin_users` row is bound to the user
   id, so it is lost if the auth user was ever deleted and re-created.

The placeholder is deliberate: this repository never contains a live
credential.

`supabase/confirm-admin-account.sql` is the lighter variant that only
confirms the account and leaves the password alone. Both files contain
verification queries and a fallback for the case where the statements report
an error.

Supabase checks the password first, so a wrong password reports
`Invalid login credentials` and a correct one reports `Email not confirmed`.
The admin desk tells the two apart in Indonesian.

### Step 3 — Client credentials ✅ *(done)*

`assets/supabase-config.js` now holds the real project URL and the
publishable (`anon`) key:

```js
window.CODECODER_SUPABASE = {
  url: 'https://ksadkauaqexlwbzkvlaq.supabase.co',
  anonKey: 'sb_publishable_…'
};
```

**Never** put the service_role key here — this file is shipped to the browser.

### Step 4 — Deploy

`admin.html` has to be published alongside `index.html` (it is a standalone
page, not linked from the public navigation).

### Step 5 — Clean up test rows

`supabase/cleanup-test-data.sql` removes the rows that were created while the
security model was being verified. Run it once in the SQL Editor when the
moderation queue shows anything left over from testing.

---

## 3. Security model

Everything is enforced **in the database**, not in the browser.

| Actor | Can read | Can write |
|---|---|---|
| Anonymous visitor | `status = 'approved'` rows only | Insert **only** `status = 'pending'` rows |
| Signed-in non-admin | Same as visitor | Same as visitor |
| Admin (`admin_users` row) | All rows | Update status, delete rows |

How it holds:

- **RLS is enabled** on `customer_reviews` and `admin_users`.
- The `public submit review` policy has `WITH CHECK (status = 'pending')`.
- A `BEFORE INSERT` trigger additionally **overwrites** `NEW.status` to
  `'pending'` for every non-admin session — a status sent by the browser is
  ignored entirely.
- There is **no UPDATE or DELETE policy** for the public roles, so a visitor
  cannot flip a review to `approved`, edit someone else's review, or delete it.
- `public.is_admin()` is a `SECURITY DEFINER` function with a pinned
  `search_path`; it is the only thing that grants moderation rights, and the
  roster table itself has no client insert/update/delete policy.
- `revoke all ... from anon, authenticated` then explicit grants — Supabase
  grants ALL on `public` tables by default, so this is re-tightened.
- The service_role key appears **nowhere** in the front end. Admin access is
  granted by a row, not by a secret in JavaScript.
- All customer text is inserted with `textContent`, never `innerHTML`, so a
  review cannot inject markup.

### Moderation actions

`admin.html` signs in with Supabase Auth (email + password), then verifies the
account against `admin_users`. Only then does it list or change anything — and
even if someone bypassed the UI, the RLS policies would still refuse the write.

---

## 4. Public wall behaviour

- Two horizontal tracks move in **opposite directions** (Track A right→left,
  Track B left→right) at different speeds (62s / 86s) for visual depth.
- The animation is pure `translate3d` on a `width: max-content` element — no
  layout thrash. Each track renders its cards **twice** (the second copy is
  `aria-hidden` and used only for the visual loop) so the `-50%` keyframe lands
  on an exact seam with **no jump**. Duplicated cards are *not* extra database
  records and do not affect the statistics.
- Hovering a track pauses it so a card can be read.
- Motion is CSS-transform only; the page never auto-scrolls.
- **Reduced motion**: `prefers-reduced-motion: reduce` disables the animation,
  hides the visual clone and turns the track into a manually scrollable strip.
- **Mobile**: both tracks are kept (compact cards, `min(78vw, 320px)`), no
  horizontal page overflow, touch scrolling unaffected.

### Review statistics

Total, average rating and the rating spread are computed from the **approved
rows only**, in the browser, from the same single query that feeds the wall.
With no approved reviews the section shows an empty state and the average is
`—` — never a fabricated `5.0`.

---

## 5. Submission flow

`Write a Review` opens a modal with name, package (the ten catalogue
packages), an interactive 1–5 star picker and the message with a live
character counter.

- Required-field validation, inline error messages, loading state on the
  button, and an in-flight guard that blocks double submits.
- On success: *"Terima kasih sudah berbagi pengalaman! Ulasan kamu berhasil
  dikirim dan sedang menunggu persetujuan."* / *"Thank you for sharing your
  experience! Your review has been submitted and is awaiting approval."*
- **The new review is never added to the public wall.** It is stored as
  `pending` and only appears after an admin approves it.
- The customer message is shown verbatim — it is never translated.

---

## 6. Refresh strategy

- Supabase Realtime is enabled on `customer_reviews` (the migration adds it to
  the `supabase_realtime` publication), so the wall refreshes when a moderator
  approves a review.
- Realtime evaluates the subscriber's RLS against the **old** row for updates.
  A `pending` row is invisible to the public, so a `pending → approved` change
  is not guaranteed to be pushed. A safety-net poll covers this: it refreshes
  **at most once a minute, and only while the review section is on screen and
  the tab is active**.
- The wall also refreshes when the visitor returns to the tab (throttled to
  one request per minute).
- No polling loop, no request spam — verified: the number of database
  requests stays flat while the page sits idle.

---

## 7. Bilingual support

Indonesian and English are handled by the existing switcher in the nav
(`setLanguage`). The new UI has its own dictionary (`assets/reviews.js` for the
public side, `assets/admin.js` for the moderation desk) and re-renders when the
language changes. The moderation desk has its own ID/EN toggle in the header.

---

## 8. Testing results

Automated browser tests (Playwright + Chromium, Supabase client mocked) —
**55 / 55 checks passing**.

**Public experience**
- Approved reviews load and render; pending and rejected rows never appear.
- Both tracks animate in opposite directions (`rv-scroll-left` / `rv-scroll-right`).
- Seam check: the two rendered copies have identical widths and the inner
  element is exactly `2 × copy width` → the loop has no visible jump.
- Hovering a track sets `animation-play-state: paused`.
- Mobile (390 px): `scrollWidth === clientWidth` (no horizontal overflow),
  cards fit the viewport, both tracks kept.
- `prefers-reduced-motion: reduce`: animation `none`, clone hidden, cards
  still readable.
- Indonesian ⇄ English switching updates headings, buttons, form labels and
  the moderation desk.
- Empty state appears with zero approved reviews; average shows `—`, count `0`.
- Backend failure shows the error panel while the rest of the site renders
  normally.
- Request hygiene: the database query count stays flat while the page idles.

**Submission**
- Empty submit → 4 inline validation errors, nothing written.
- Valid submit → exactly one insert, carrying name / package / rating /
  message and **no `status` field**.
- Success toast appears; the submitted review does **not** appear in the wall.

**Administration**
- Login screen shown; wrong password rejected.
- After sign-in the dashboard lists all reviews, counters are correct, and the
  All / Pending / Approved / Rejected filters work.
- Approve writes `status = 'approved'`; delete removes the row after a
  confirmation prompt.

**Security** (verified by reading the migration and exercising the client)
- RLS enabled; no public UPDATE/DELETE policy; status forced to `pending` by
  trigger *and* by the insert policy's `WITH CHECK`.
- No service_role key anywhere in the front end; admin rights come from a
  database row.
- `admin_users` is readable only by admins and writable only from the SQL
  editor.

### Still to verify against a live Supabase project

These need the owner's real credentials and cannot be automated here:

1. The migration runs cleanly in the Supabase SQL Editor.
2. Realtime delivers the approval event (check that the table is in the
   `supabase_realtime` publication).
3. The RLS policies behave as expected with the anon key (e.g. query
   `customer_reviews` from the browser console with `status = 'pending'` and
   confirm you get nothing).

---

## 9. Manual test recipe (once Supabase is configured)

1. Submit a review from the public site → it must **not** appear in the wall.
2. Open `admin.html` → sign in → the new review is under *Menunggu*.
3. Approve it → it appears in the public wall (Realtime refreshes it).
4. Reject another review → it stays hidden.
5. Sign out, sign in with a non-admin account → the dashboard refuses access.
