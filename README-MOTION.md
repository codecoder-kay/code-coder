# CODE CODER — Cinematic Motion & Smooth Scroll

GSAP + ScrollTrigger + Lenis layered on top of the existing site.

**This was a motion upgrade, not a redesign.** The approved UI is untouched:
same colours, type, layout, section structure, catalogue, prices, demo URLs,
WhatsApp links, order forms, review system and bilingual switcher. Nothing in
this layer changes a colour, a font size, a margin or a word of copy.

---

## 1. What was built

| Area | File | Notes |
|---|---|---|
| Motion engine | `assets/motion.js` | One file: Lenis setup, hero timeline, section reveals, parallax, stats counter, overlay observers, public API |
| Motion styles | `assets/motion.css` | Lenis requirements, two hover lifts, failure fallback |
| Page wiring | `index.html` | 4 `defer` script tags, `data-lenis-prevent` on the two overlays, one call to `CCMotion.refresh()` in `setLanguage()` |
| Data bridge | `assets/reviews.js` | One `cc:reviews-stats` event so the counter reacts to real numbers |

There is **no build step and no package manager** in this project, so the three
libraries are loaded from a CDN with `defer`. They never block first paint, and
the site still works if the CDN is unreachable.

| Library | Version | Source |
|---|---|---|
| GSAP | 3.13.0 | `cdn.jsdelivr.net/npm/gsap@3.13.0` |
| GSAP ScrollTrigger | 3.13.0 | `cdn.jsdelivr.net/npm/gsap@3.13.0` (separate UMD bundle) |
| Lenis | 1.3.30 | `cdn.jsdelivr.net/npm/lenis@1.3.30` |

No other animation library was added. The existing CSS animations (the review
marquee, the hero card float, the card hovers) were **kept, not replaced**.

---

## 2. Architecture

### One scroll owner, one animation loop

```
Lenis (wheel → eased scroll position)
  └─ lenis.on('scroll', ScrollTrigger.update)
       └─ gsap.ticker.add(time => lenis.raf(time * 1000))   ← the only RAF
```

- Lenis is created **once**, inside `init()`, which is guarded by `built`.
  `init()` runs on `DOMContentLoaded` (or immediately if the document is
  already complete) and never runs twice.
- `autoRaf: false` — Lenis does **not** start its own requestAnimationFrame.
  The GSAP ticker drives it, so the page has a single animation loop instead
  of two competing ones.
- `gsap.ticker.lagSmoothing(0)` — the ticker does not throttle time after a
  long frame, so a slow frame cannot make the scroll jump.
- ScrollTrigger is registered with `ignoreMobileResize: true`, so the
  mobile URL-bar collapsing does not force a full recalculation.

### The site's own `scroll-behavior: smooth` is disarmed

The existing stylesheet sets `html { scroll-behavior: smooth }`. With Lenis
that would mean two scroll systems fighting over every anchor jump.
`assets/motion.css` overrides it with `html.lenis { scroll-behavior: auto }` —
higher specificity, so it wins regardless of source order.

### Everything is created inside a `gsap.context()`

| Context | Contents | Reverted on |
|---|---|---|
| `heroCtx` | The one-shot hero entrance | Never (it must not replay) |
| `scrollCtx` | All section reveals + parallax | Language switch, reduced-motion change |
| `statsCtx` | The review statistics counter | Language switch, reduced-motion change |

`ctx.revert()` removes the tweens **and** the inline styles GSAP wrote, so the
stylesheet takes over cleanly. That is why the hero lives in its own context:
reverting it would replay the entrance on every language switch.

### Anchor navigation

The nav is fixed, so a naive `scrollTo` hides the section heading under it.
A single delegated `click` handler on `document` intercepts every
`a[href^="#"]`, measures the nav height at click time and offsets the target by
exactly that amount. The hash is written with `history.replaceState`, so the
URL stays shareable without pushing history entries.

---

## 3. Motion design

### Motion hierarchy

Not everything moves. The order of attention is deliberate:

1. **Hero** — the only element that animates on load, and the only one that
   plays a looping motion (a slow ±8 px float on the card stack).
2. **Section headers** — one clean reveal per section, so the eye has a
   rhythm as it moves down the page.
3. **Content blocks** — cards, panels, FAQ items, footer columns.
4. **Ambient depth** — two slow parallaxes, at ±5 % of the section height.

Paragraphs are never animated per character or per word. Headlines are
revealed **line by line** (the headline is already split into `<span>`s in the
markup, so no text is split at runtime) — that keeps the copy readable and
creates no layout shift, because the lines are already in the flow.

### Card entrances

The values from the brief are used directly as the starting point:

| Property | Value |
|---|---|
| Start opacity | 0 → 1 |
| Y offset | 40–52 px depending on the section |
| Scale | 0.97–0.98 → 1 |
| Stagger | 0.08–0.12 s |
| Duration | 0.75–0.9 s |
| Ease | `power3.out` / `power4.out` |

Each entrance uses `scrollTrigger: { once: true }`, so a card **cannot**
re-animate when the visitor scrolls slightly up and down. Sections that are
rebuilt by the language switch are additionally protected by a `playedGroups`
map: a group that has already played keeps its cards visible instead of
blinking out and back in.

### Hover

Hover is *subtle* by design — a 3–4 px lift and a gentle shadow transition.
There is **no 3D rotation** on the cards. The `.product-card` comic lift and
the `.hero-card-front` tilt that the site already had are untouched: GSAP
never leaves an inline `transform` behind (`clearProps: 'opacity,transform'`),
so the CSS cascade always owns the hover state. Only two cards that had no
hover treatment at all (`.speed-card`, `.rv-stat`) got one, inside a
`@media (prefers-reduced-motion: no-preference)` block.

### The reviews section

The existing two-track marquee keeps its original CSS keyframes
(`rv-scroll-left` / `rv-scroll-right`) and gets **no parallax and no extra
animation** — a competing motion there would make it chaotic. The section
only gains:

- a header reveal,
- a count-up on the **real** total and average,
- bars that grow from the left via `scaleX`.

The counters read the numbers the review system already computed from the
approved rows. If no value is available, nothing is counted and nothing is
invented — the number stays exactly where it was.

### Parallax

Only three elements move with scroll, all on `yPercent` (which never touches
layout): the hero card stack (+12 %) and the alternating story panels (+5 % /
−5 %), the latter scrubbed gently (`scrub: 0.8`) so they settle rather than
track the scroll pixel-for-pixel.

---

## 4. Accessibility

- **`prefers-reduced-motion: reduce` disables everything.** No tween is even
  created; the page renders in its final state. Lenis is additionally
  configured with `respectReducedMotion: true`, so the smooth scroll is
  dropped too.
- **Content is never hidden by CSS.** The "from" state (opacity 0, offset,
  scale) is applied by GSAP at runtime. If JavaScript never runs, the markup
  is already visible. There is no `opacity: 0` in any stylesheet.
- **Failure fallback.** A global `error` handler calls `failSafe()`, which
  adds `html.motion-fallback`, clears every inline style GSAP wrote and
  forces `opacity: 1 !important` on anything the motion layer touched. If the
  CDN is blocked, the library check at the top of the file does the same
  thing.
- **The live motion preference is watched.** Turning reduced motion on in the
  OS while the page is open reverts every context and reveals the content
  immediately; turning it off rebuilds the motion.
- No flashing, no rapidly alternating colours, no autoplaying video. The
  marquee still pauses on hover.

---

## 5. Overlays and scroll locking

- The order modal and the review modal carry `data-lenis-prevent`, so a
  wheel gesture over them scrolls the modal's own content natively instead
  of moving the page behind it.
- The review modal additionally calls `lenis.stop()` while it is open and
  `lenis.start()` on close, so the page behind cannot scroll at all.
- A `MutationObserver` on the `active` class gives both modals and the mobile
  drawer a short entrance (opacity + 26 px rise, 0.45 s). The observers watch
  the class, so they cost nothing until the overlay actually opens.

---

## 6. Performance

- Only `transform` and `opacity` are animated. `scaleX` on the bars is a
  transform too. No width/height/top/left/box-shadow tweens.
- `clearProps` hands the element back to the stylesheet as soon as the
  entrance ends, so the browser stops tracking inline styles.
- `ScrollTrigger.config({ ignoreMobileResize: true })` avoids a full
  recalculation every time the mobile URL bar collapses.
- `document.fonts.ready` triggers one `ScrollTrigger.refresh()`, so the
  triggers are measured against the final webfont metrics.
- The library tags are `defer`, so the scripts load in parallel and never
  block the first paint.
- On phones Lenis does not take over touch scrolling (`syncTouch: false`), so
  the platform's own momentum scrolling is preserved and the page does not
  feel heavy.

---

## 7. Public API

Other scripts on the page can use the motion layer without touching it
directly:

```js
CCMotion.refresh();      // re-measure and rebuild the scroll motion
CCMotion.lockScroll();   // stop the page from scrolling (modal open)
CCMotion.unlockScroll();
CCMotion.scrollTo(el);   // eased scroll with the nav offset applied
CCMotion.lenis;          // the Lenis instance
CCMotion.reduced;        // true when the visitor asked for reduced motion
```

`index.html` calls `CCMotion.refresh()` from `setLanguage()`, after the
catalogue has been re-rendered, so the new cards get correct trigger
positions.

---

## 8. Testing results

Automated browser tests (Playwright + Chromium, Supabase client mocked) —
**62 / 62 motion checks passing**, and the original review suite still passes
**55 / 55** after the motion layer was added.

**Library setup**
- GSAP, ScrollTrigger and Lenis all load and expose their globals.
- Exactly one Lenis instance exists, even after a language switch and a
  refresh.
- The GSAP ticker has exactly two listeners — the Lenis driver and
  ScrollTrigger's own — i.e. the ticker drives Lenis only once.

**Hero**
- The entrance plays on load and the elements settle at their final values.
- `.hero-card-front` is never given an inline transform, so its CSS hover
  tilt still works.

**Cards**
- The catalogue cards rise, scale and fade in with a stagger.
- After the entrance they carry **no** inline transform and their CSS
  `transition` has been handed back — the hover lift still works.
- Scrolling up and down again does **not** re-animate the cards.

**Scroll behaviour**
- A wheel gesture produces an eased scroll, not a jump.
- An anchor link lands the section heading just under the fixed nav.
- The review marquee, the FAQ accordion and the estimator still behave
  exactly as before.

**Overlays**
- Both modals carry `data-lenis-prevent`.
- The review modal opens with an entrance and Lenis is stopped while it is
  open.

**Language switch**
- The catalogue is rebuilt and the cards stay visible (no blink).
- The review statistics keep their values and are not counted up again.

**Reduced motion**
- Detected correctly; the hero content is visible immediately and no
  entrance is created.

**Mobile (390 px)**
- Native touch scrolling is kept (`syncTouch: false`).
- No horizontal overflow; the mobile drawer opens and closes correctly.

**Errors**
- No JavaScript errors and no failed requests during the whole run. The one
  404 (`assets/logo.png`) is pre-existing and unrelated — the page already
  falls back to the "CC" monogram, and the fallback was verified.

---

## 9. Remaining items

1. **Live check on a real device.** The automation runs in Chromium on
   Windows. The scroll feel on a physical iPhone and a low-end Android has
   not been judged by hand.
2. **CDN availability.** The three libraries are loaded from jsDelivr. If the
   site is deployed somewhere with a restrictive network policy, self-hosting
   `gsap.min.js`, `ScrollTrigger.min.js` and `lenis.min.js` in `assets/` would
   remove the dependency — the code does not need to change, only the URLs in
   `index.html`.
3. **Optional depth.** The story panels and the hero card stack are the only
   parallax layers. If more depth is wanted, the sections that read as flat
   (the estimator and the FAQ) are the natural candidates — but each added
   layer costs a scroll listener, so they were left alone on purpose.
