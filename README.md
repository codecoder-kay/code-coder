# CODE CODER

An interactive web studio portfolio — the CODE CODER site, plus a Supabase-backed
customer review system and a cinematic motion layer.

**Static.** No build step, no bundler, no dependencies to install. Open
`index.html` and it runs.

---

## What's here

| Path | What it is |
|---|---|
| `index.html` | The whole public site — hero, catalogue, estimator, reviews, FAQ, footer |
| `admin.html` | The review moderation desk (standalone page, not linked from the nav) |
| `assets/supabase-config.js` | Supabase project URL + publishable key |
| `assets/reviews.js` / `reviews.css` | The public review wall, statistics and submission form |
| `assets/admin.js` / `admin.css` | Sign-in, filters and moderation actions |
| `assets/motion.js` / `motion.css` | GSAP + ScrollTrigger + Lenis motion layer |
| `supabase/migrations/` | The database schema, RLS policies and triggers |

## Documentation

- **[README-REVIEWS.md](README-REVIEWS.md)** — the review system: the security
  model, the setup steps, how the moderation flow works.
- **[README-MOTION.md](README-MOTION.md)** — the motion layer: architecture,
  the scroll-reveal system, accessibility and performance.

## Running it locally

```bash
# any static server works, e.g.
npx serve .
# or
python -m http.server 8000
```

Then open `http://localhost:8000`. The site loads the three animation
libraries from a CDN, so the first load needs a connection; without it the
page still renders in full and simply does not animate.

## Security model

Everything that matters is enforced **in the database**, not in the browser:

- RLS on `customer_reviews` and `admin_users`.
- A `BEFORE INSERT` trigger overwrites any status sent by the client to
  `pending` — a visitor can never publish their own review.
- There is no public UPDATE or DELETE policy, so reviews cannot be edited or
  removed from the front end.
- Moderation rights come from a row in `admin_users`, granted by hand in the
  Supabase SQL editor. No secret is ever shipped to the browser.
- The `service_role` key appears nowhere in this repository.

The key in `assets/supabase-config.js` is the **publishable** (`anon`) key.
It is public by design — the browser already receives it. It is not the
`service_role` key and grants no administrative access.

## Deployment

The site is plain files, so any static host works: GitHub Pages, Netlify,
Vercel, Cloudflare Pages. Publish the repository root and make sure
`admin.html` is deployed alongside `index.html`.
