/* ==========================================================================
   CODE CODER — Motion layer (GSAP + ScrollTrigger + Lenis)

   Motion only. No colour, type, layout or content is changed here.
   Everything lives in one file on purpose: one Lenis instance, one GSAP
   ticker, one place where every animation is created and reverted.
   ========================================================================== */
(function () {
  'use strict';

  var doc = document.documentElement;
  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  var Lenis = window.Lenis;

  var reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var MOBILE_MAX = 900;

  var lenis = null;
  var heroCtx = null;
  var scrollCtx = null;
  var statsCtx = null;
  var motionTargets = [];
  var built = false;
  var failed = false;
  var statsSeen = false;
  var statsRevealed = false;
  var lastTotal = null;
  var lastAvg = null;
  var playedGroups = {};

  var EASE = {
    out: 'power3.out',
    strong: 'power4.out',
    soft: 'power2.out'
  };

  function expoOut(t) {
    return Math.min(1, 1.001 - Math.pow(2, -10 * t));
  }

  /* ---------------------------------------------------------------------
     Safety net — the page must stay readable even if this file breaks.
     --------------------------------------------------------------------- */
  function revealAll() {
    if (!gsap || !motionTargets.length) return;
    try {
      gsap.killTweensOf(motionTargets);
      gsap.set(motionTargets, { clearProps: 'all' });
    } catch (err) { /* nothing else to try */ }
  }

  function failSafe() {
    if (failed) return;
    failed = true;
    doc.classList.add('motion-fallback');
    revealAll();
  }

  if (!gsap || !ScrollTrigger || !Lenis) {
    failSafe();
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  window.addEventListener('error', failSafe);

  function track(el) {
    if (!el || motionTargets.indexOf(el) !== -1) return;
    motionTargets.push(el);
    el.setAttribute('data-motion', '');
  }

  /* ---------------------------------------------------------------------
     Lenis — smooth desktop scrolling, native touch scrolling on phones.
     --------------------------------------------------------------------- */
  function initLenis() {
    lenis = new Lenis({
      duration: 1.05,
      easing: expoOut,
      smoothWheel: true,
      syncTouch: false,
      touchMultiplier: 1.4,
      wheelMultiplier: 1,
      autoRaf: false,
      anchors: false,
      respectReducedMotion: true
    });

    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
  }

  function lockScroll(locked) {
    if (!lenis) return;
    if (locked) lenis.stop(); else lenis.start();
  }

  function navOffset() {
    if (window.innerWidth <= MOBILE_MAX) return 0;
    var nav = document.querySelector('.site-nav');
    return nav ? -Math.round(nav.getBoundingClientRect().height) : 0;
  }

  function scrollToEl(target, offset) {
    var off = offset !== undefined ? offset : navOffset();
    if (lenis) {
      lenis.scrollTo(target, { offset: off, duration: 1.15, easing: expoOut });
    } else if (target && target.scrollIntoView) {
      target.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }

  /* Anchor navigation: the nav is fixed, so every target needs an offset. */
  function onDocumentClick(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var link = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!link) return;
    var hash = link.getAttribute('href');
    if (!hash || hash === '#' || hash.length < 2) return;
    var target = null;
    try { target = document.querySelector(hash); } catch (err) { return; }
    if (!target) return;
    e.preventDefault();
    scrollToEl(target);
    if (window.history && window.history.replaceState) {
      try { window.history.replaceState(null, '', hash); } catch (err) { /* ignore */ }
    }
  }

  /* ---------------------------------------------------------------------
     Reveal helpers
     --------------------------------------------------------------------- */
  function reveal(selector, opts) {
    opts = opts || {};
    var group = opts.group;
    var all = gsap.utils.toArray(selector);
    if (!all.length) return;

    /* A section that has already been revealed once stays revealed. The
       catalogue is rebuilt on every language switch; re-running the entrance
       there would make the content blink out and back in. */
    var groupDone = group ? playedGroups[group] === true : false;

    var fresh = [];
    all.forEach(function (el) {
      track(el);
      if (el.getAttribute('data-motion-played') === '1') return;
      if (groupDone) { el.setAttribute('data-motion-played', '1'); return; }
      fresh.push(el);
    });
    if (!fresh.length) return;

    /* The cards already carry a CSS transition for their hover. That
       transition would fight GSAP's per-frame transform writes and damp the
       entrance, so it is switched off for the duration of the animation only
       and handed back to the stylesheet afterwards. */
    gsap.set(fresh, { transition: 'none' });

    gsap.from(fresh, {
      opacity: 0,
      y: opts.y !== undefined ? opts.y : 40,
      scale: opts.scale !== undefined ? opts.scale : 0.98,
      duration: opts.duration || 0.85,
      ease: opts.ease || EASE.out,
      stagger: opts.stagger !== undefined ? opts.stagger : 0.1,
      clearProps: 'opacity,transform',
      onStart: function () {
        fresh.forEach(function (el) { el.setAttribute('data-motion-played', '1'); });
        if (group) playedGroups[group] = true;
      },
      onComplete: function () {
        gsap.set(fresh, { clearProps: 'transition' });
      },
      scrollTrigger: {
        trigger: opts.trigger || fresh[0],
        start: opts.start || 'top 84%',
        once: true
      }
    });
  }

  /* Scroll-linked depth. yPercent only, so it never touches layout. */
  function parallax(selector, opts) {
    var el = document.querySelector(selector);
    if (!el) return;
    track(el);
    gsap.fromTo(el, { yPercent: opts.from || 0 }, {
      yPercent: opts.to || 0,
      ease: 'none',
      scrollTrigger: {
        trigger: opts.trigger || el,
        start: opts.start || 'top bottom',
        end: opts.end || 'bottom top',
        scrub: opts.scrub === undefined ? 0.6 : opts.scrub
      }
    });
  }

  /* ---------------------------------------------------------------------
     Hero — plays once on arrival, never again.
     --------------------------------------------------------------------- */
  function buildHero() {
    heroCtx = gsap.context(function () {
      var tl = gsap.timeline({ defaults: { ease: EASE.strong } });
      tl.from('.hero-edition-tag', { opacity: 0, y: 18, duration: 0.6, clearProps: 'opacity,transform' })
        .from('.hero-headline > span', { opacity: 0, y: 46, duration: 0.95, stagger: 0.11, clearProps: 'opacity,transform' }, '-=0.35')
        .from('.hero-intro-text', { opacity: 0, y: 26, duration: 0.75, clearProps: 'opacity,transform' }, '-=0.6')
        .from('.hero-cta-group > *', { opacity: 0, y: 22, duration: 0.6, stagger: 0.1, clearProps: 'opacity,transform' }, '-=0.5')
        .from('.hero-stage', { opacity: 0, y: 34, scale: 0.95, duration: 1 }, '-=0.95')
        .to('.hero-stage', { y: -8, duration: 3.6, yoyo: true, repeat: -1, ease: 'sine.inOut' }, '+=0.2');
    });
  }

  /* ---------------------------------------------------------------------
     Section reveals — one identity per section, shared rhythm underneath.
     --------------------------------------------------------------------- */
  function buildScroll() {
    scrollCtx = gsap.context(function () {
      /* Brand story -------------------------------------------------- */
      reveal('.comic-narrative .section-tag-gold', { group: 'story-tag', trigger: '#narrative', y: 24, duration: 0.7 });
      reveal('.story-panel-box', { group: 'story', trigger: '#narrative', y: 44, scale: 0.97, stagger: 0.12, duration: 0.9, start: 'top 76%' });

      /* Catalogue ---------------------------------------------------- */
      reveal('.catalog-header > *', { group: 'catalog-head', trigger: '.catalog-header', y: 30, stagger: 0.1, duration: 0.8 });
      reveal('.product-card', { group: 'catalog', trigger: '.catalog-grid', y: 52, scale: 0.97, stagger: 0.08, duration: 0.85, start: 'top 82%' });
      reveal('.custom-order-box', { group: 'custom', trigger: '.custom-order-box', y: 40, scale: 0.98, duration: 0.9 });

      /* Estimator ---------------------------------------------------- */
      reveal('.calc-box', { group: 'estimator', trigger: '.calc-box', y: 38, duration: 0.9 });
      reveal('.speed-card', { group: 'speed', trigger: '.speed-list', y: 32, scale: 0.98, stagger: 0.12, duration: 0.8 });

      /* Reviews — header only. The marquee keeps the motion it has. --- */
      reveal('.rv-header > *', { group: 'reviews', trigger: '.reviews-section', y: 30, stagger: 0.1, duration: 0.8 });

      /* FAQ ---------------------------------------------------------- */
      reveal('#faq .container > div', { group: 'faq-head', trigger: '#faq', y: 26, duration: 0.75 });
      reveal('.faq-item', { group: 'faq', trigger: '.faq-accordion', y: 30, scale: 0.99, stagger: 0.09, duration: 0.75 });

      /* Footer ------------------------------------------------------- */
      reveal('.footer-grid > div', { group: 'footer', trigger: '.site-footer', y: 26, scale: 0.99, stagger: 0.1, duration: 0.8, start: 'top 92%' });
      reveal('.footer-bottom', { group: 'footer-bottom', trigger: '.site-footer', y: 16, duration: 0.7, start: 'top 92%' });

      /* Depth -------------------------------------------------------- */
      parallax('.hero-stage', { to: 12, trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 0.6 });
      parallax('.story-panel-box:nth-child(odd)', { to: 5, trigger: '#narrative', start: 'top bottom', end: 'bottom top', scrub: 0.8 });
      parallax('.story-panel-box:nth-child(even)', { to: -5, trigger: '#narrative', start: 'top bottom', end: 'bottom top', scrub: 0.8 });
    });
  }

  /* ---------------------------------------------------------------------
     Review statistics — real numbers only, counted up when they arrive.
     --------------------------------------------------------------------- */
  function animateStats() {
    if (reduceQuery.matches) return;
    var statsEl = document.getElementById('rv-stats');
    if (!statsEl) return;

    var counted = false;

    function countUp() {
      if (counted) return;
      counted = true;

      var totalEl = document.getElementById('rv-stat-total');
      var avgEl = document.getElementById('rv-stat-avg');
      var total = totalEl ? parseFloat(totalEl.textContent) : NaN;
      var avg = avgEl ? parseFloat(avgEl.textContent) : NaN;

      /* Only count up when the numbers actually changed. A language switch
         re-renders the section; the figures must not fall back to zero. */
      if (total === lastTotal && avg === lastAvg) return;
      lastTotal = total;
      lastAvg = avg;

      if (totalEl && !isNaN(total) && total > 0) {
        var p = { v: 0 };
        gsap.to(p, {
          v: total, duration: 1.1, ease: EASE.soft,
          onUpdate: function () { totalEl.textContent = String(Math.round(p.v)); }
        });
      }
      if (avgEl && !isNaN(avg) && avg > 0) {
        var p2 = { v: 0 };
        gsap.to(p2, {
          v: avg, duration: 1.1, ease: EASE.soft,
          onUpdate: function () { avgEl.textContent = p2.v.toFixed(1); }
        });
      }

      gsap.utils.toArray('.rv-dist-bar span').forEach(function (bar, i) {
        gsap.fromTo(bar, { scaleX: 0 }, {
          scaleX: 1, duration: 0.9, ease: EASE.out,
          delay: 0.12 + i * 0.08, transformOrigin: 'left center'
        });
      });
    }

    var tiles = gsap.utils.toArray('.rv-stat');
    if (!statsRevealed && tiles.length) {
      statsRevealed = true;
      gsap.set(tiles, { transition: 'none' });
      gsap.from(tiles, {
        opacity: 0, y: 26, scale: 0.98, duration: 0.8, stagger: 0.1, ease: EASE.out,
        clearProps: 'opacity,transform',
        onComplete: function () { gsap.set(tiles, { clearProps: 'transition' }); },
        scrollTrigger: { trigger: statsEl, start: 'top 88%', once: true, onEnter: countUp }
      });
    }

    var rect = statsEl.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) countUp();
  }

  function buildStats() {
    if (statsCtx) { statsCtx.revert(); statsCtx = null; }
    if (!statsSeen || reduceQuery.matches) return;
    statsCtx = gsap.context(animateStats);
  }

  /* ---------------------------------------------------------------------
     Overlays — modals and the mobile drawer get a short entrance.
     --------------------------------------------------------------------- */
  function initObservers() {
    var targets = [
      { sel: '#order-modal-overlay', win: '.order-modal-window' },
      { sel: '#rv-modal', win: '.rv-modal-window' },
      { sel: '#mobile-drawer', win: null }
    ];

    targets.forEach(function (t) {
      var el = document.querySelector(t.sel);
      if (!el) return;
      var isOpen = el.classList.contains('active');

      var obs = new MutationObserver(function () {
        var open = el.classList.contains('active');
        if (open === isOpen) return;
        isOpen = open;

        if (t.sel === '#rv-modal') lockScroll(open);
        if (!open || reduceQuery.matches) return;

        if (t.win) {
          var win = el.querySelector(t.win);
          if (win) {
            gsap.fromTo(win, { opacity: 0, y: 26, scale: 0.97 }, {
              opacity: 1, y: 0, scale: 1, duration: 0.45, ease: EASE.out,
              clearProps: 'opacity,transform'
            });
          }
        } else {
          gsap.fromTo(el, { opacity: 0, y: -10 }, {
            opacity: 1, y: 0, duration: 0.32, ease: EASE.out,
            clearProps: 'opacity,transform'
          });
          var links = el.querySelectorAll('.mobile-nav-links li');
          if (links.length) {
            gsap.fromTo(links, { opacity: 0, y: -8 }, {
              opacity: 1, y: 0, duration: 0.3, stagger: 0.04, ease: EASE.out,
              clearProps: 'opacity,transform'
            });
          }
        }
      });

      obs.observe(el, { attributes: true, attributeFilter: ['class'] });
    });
  }

  /* ---------------------------------------------------------------------
     Lifecycle
     --------------------------------------------------------------------- */
  function refresh() {
    if (!built) return;
    if (scrollCtx) { scrollCtx.revert(); scrollCtx = null; }
    if (!reduceQuery.matches) {
      buildScroll();
      buildStats();
    }
    ScrollTrigger.refresh();
  }

  function onMotionPreferenceChange() {
    if (reduceQuery.matches) {
      if (heroCtx) { heroCtx.revert(); heroCtx = null; }
      if (scrollCtx) { scrollCtx.revert(); scrollCtx = null; }
      if (statsCtx) { statsCtx.revert(); statsCtx = null; }
      doc.classList.remove('motion-fallback');
      revealAll();
      return;
    }
    failed = false;
    doc.classList.remove('motion-fallback');
    buildHero();
    buildScroll();
    buildStats();
  }

  function init() {
    if (built) return;
    built = true;

    initLenis();
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('cc:reviews-stats', function () {
      statsSeen = true;
      buildStats();
      ScrollTrigger.refresh();
    });

    if (!reduceQuery.matches) {
      buildHero();
      buildScroll();
    }
    initObservers();

    if (reduceQuery.addEventListener) {
      reduceQuery.addEventListener('change', onMotionPreferenceChange);
    } else if (reduceQuery.addListener) {
      reduceQuery.addListener(onMotionPreferenceChange);
    }

    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
    }
  }

  window.CCMotion = {
    refresh: refresh,
    lockScroll: lockScroll,
    unlockScroll: function () { lockScroll(false); },
    scrollTo: scrollToEl,
    get lenis() { return lenis; },
    get reduced() { return reduceQuery.matches; }
  };

  if (document.readyState === 'complete') {
    init();
  } else {
    window.addEventListener('DOMContentLoaded', init, { once: true });
  }
})();
