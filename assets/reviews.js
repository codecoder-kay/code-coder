/* ==========================================================================
   CODE CODER — Customer Review System (public side)
   - Loads APPROVED reviews from Supabase
   - Renders the animated dual-direction marquee
   - Handles the "Write a Review" submission modal
   - Bilingual (ID / EN) via the same switcher as the rest of the site
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------------
     1. Configuration + client
     --------------------------------------------------------------------- */
  const CFG = window.CODECODER_SUPABASE || {};

  // Same language key the site uses, so both UIs always agree.
  if (!window.CODECODER_LANG) {
    try { window.CODECODER_LANG = localStorage.getItem('codecoder_lang') || 'id'; }
    catch (e) { window.CODECODER_LANG = 'id'; }
  }

  function readOverride(key) {
    try { return localStorage.getItem(key) || ''; } catch (e) { return ''; }
  }

  const SUPABASE_URL = readOverride('cc_supabase_url') || CFG.url || '';
  const SUPABASE_KEY = readOverride('cc_supabase_anon_key') || CFG.anonKey || '';

  function isConfigured() {
    if (!SUPABASE_URL || !SUPABASE_KEY) return false;
    return !/YOUR_|YOUR-PROJECT-REF/i.test(SUPABASE_URL + SUPABASE_KEY);
  }

  let client = null;

  function getClient() {
    if (client) return client;
    if (!window.supabase || !isConfigured()) return null;
    try {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false }
      });
    } catch (e) {
      client = null;
    }
    return client;
  }

  /* Distinguishes "the review system is not live yet" (table missing, schema
     cache stale, backend unreachable) from "your submission was rejected".
     The first is not the visitor's fault and retrying will not help. */
  function isBackendUnavailable(err) {
    if (!err) return false;
    const msg = String(err.message || err.code || err || '');
    return /PGRST205|Could not find the table|does not exist|schema cache|404|not found|failed to fetch|network/i.test(msg);
  }

  /* ---------------------------------------------------------------------
     2. Bilingual strings
     --------------------------------------------------------------------- */
  const T = {
    id: {
      head_tag: 'TESTIMONIALS & FEEDBACK',
      head_title: 'APA KATA MEREKA',
      head_sub: 'Ulasan asli dari pelanggan yang telah diverifikasi.',
      btn_write: 'Tulis Ulasan',
      stat_total: 'Ulasan Terverifikasi',
      stat_avg: 'Rata-rata Bintang',
      stat_dist: 'Sebaran Rating',
      dist_empty: 'Belum ada ulasan yang dipublikasikan.',
      marquee_empty: 'Belum ada ulasan yang disetujui.',
      marquee_empty_hint: 'Jadilah yang pertama! Tulis ulasan Anda dan akan tayang setelah diverifikasi.',
      loading: 'MEMUAT ULASAN…',
      error_title: 'ULASAN SEDANG TIDAK TERSEDIA',
      error_hint: 'Halaman tetap berfungsi normal. Silakan muat ulang sebentar lagi.',
      modal_title: 'TULIS ULASAN ANDA',
      modal_sub: 'CODE CODER // SECURE FORM',
      lbl_name: 'Nama Anda',
      ph_name: 'Contoh: Sarah / Kevin',
      lbl_pkg: 'Paket yang Dipesan',
      lbl_rating: 'Rating Bintang',
      lbl_message: 'Ceritakan Pengalaman Anda',
      ph_message: 'Ceritakan pengalaman Anda...',
      hint_modal: 'Ulasan Anda akan dikirim sebagai "menunggu persetujuan" dan baru tampil publik setelah diverifikasi oleh tim CODE CODER.',
      rating_none: 'Pilih rating 1 sampai 5 bintang.',
      rating_labels: ['Sangat buruk', 'Buruk', 'Cukup', 'Bagus', 'Sangat bagus'],
      err_name: 'Mohon isi nama Anda (maksimal 80 karakter).',
      err_pkg: 'Mohon pilih paket yang Anda pesan.',
      err_rating: 'Mohon pilih rating bintang Anda.',
      err_message: 'Ulasan minimal 10 karakter (maksimal 1000 karakter).',
      err_generic: 'Ups, ulasan gagal terkirim. Silakan coba lagi.',
      err_unavailable: 'Ulasan sedang tidak bisa diterima karena sistem sedang disiapkan. Silakan coba lagi beberapa saat lagi.',
      btn_submit: 'Kirim Ulasan',
      btn_sending: 'Mengirim…',
      success: 'Terima kasih sudah berbagi pengalaman! Ulasan kamu berhasil dikirim dan sedang menunggu persetujuan.',
      success_short: 'Ulasan terkirim dan menunggu persetujuan.',
      cancel: 'Batal',
      close: 'Tutup'
    },
    en: {
      head_tag: 'TESTIMONIALS & FEEDBACK',
      head_title: 'WHAT CLIENTS SAY',
      head_sub: 'Real stories from customers whose orders were verified.',
      btn_write: 'Write a Review',
      stat_total: 'Verified Reviews',
      stat_avg: 'Average Rating',
      stat_dist: 'Rating Spread',
      dist_empty: 'No published reviews yet.',
      marquee_empty: 'No approved reviews yet.',
      marquee_empty_hint: 'Be the first! Write your review and it goes live once verified.',
      loading: 'LOADING REVIEWS…',
      error_title: 'REVIEWS ARE CURRENTLY UNAVAILABLE',
      error_hint: 'The rest of the site works normally. Please reload in a moment.',
      modal_title: 'WRITE YOUR REVIEW',
      modal_sub: 'CODE CODER // SECURE FORM',
      lbl_name: 'Your Name',
      ph_name: 'e.g. Sarah / Kevin',
      lbl_pkg: 'Package Purchased',
      lbl_rating: 'Star Rating',
      lbl_message: 'Tell Us About Your Experience',
      ph_message: 'Tell us about your experience...',
      hint_modal: 'Your review is submitted as "awaiting approval" and only appears publicly after a CODE CODER moderator verifies it.',
      rating_none: 'Pick a rating from 1 to 5 stars.',
      rating_labels: ['Very poor', 'Poor', 'Okay', 'Good', 'Excellent'],
      err_name: 'Please enter your name (max 80 characters).',
      err_pkg: 'Please choose the package you ordered.',
      err_rating: 'Please pick your star rating.',
      err_message: 'Your review needs at least 10 characters (max 1000).',
      err_generic: 'Oops, the review could not be sent. Please try again.',
      err_unavailable: 'Reviews cannot be accepted right now because the system is being prepared. Please try again in a little while.',
      btn_submit: 'Submit Review',
      btn_sending: 'Sending…',
      success: 'Thank you for sharing your experience! Your review has been submitted and is awaiting approval.',
      success_short: 'Review submitted and awaiting approval.',
      cancel: 'Cancel',
      close: 'Close'
    }
  };

  const PACKAGE_NAMES = [
    'Full Games', 'Ultimate Adventure', 'Pixel', 'Cinematic', 'Countdown',
    'GF Day', 'Sweet', 'Flower Basic', 'Simple', 'Love Wall'
  ];

  const MAX_MESSAGE = 1000;
  const MIN_MESSAGE = 10;

  /* ---------------------------------------------------------------------
     3. State
     --------------------------------------------------------------------- */
  let reviews = [];
  let status = 'loading'; // loading | ready | empty | error
  let selectedRating = 0;
  let submitting = false;
  let lastFetchAt = 0;
  let refreshTimer = null;
  let realtimeChannel = null;
  let pollTimer = null;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  function t(key) {
    const table = (window.CODECODER_LANG === 'en') ? T.en : T.id;
    return table[key] || key;
  }

  /* ---------------------------------------------------------------------
     4. Helpers
     --------------------------------------------------------------------- */
  function escapeText(value) {
    return String(value == null ? '' : value);
  }

  function formatDate(iso, lang) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', {
        day: '2-digit', month: 'short', year: 'numeric'
      }).format(d);
    } catch (e) {
      return d.toISOString().slice(0, 10);
    }
  }

  function starString(rating) {
    const out = document.createElement('span');
    out.className = 'rv-stars';
    out.setAttribute('aria-label', rating + ' / 5');
    for (let i = 1; i <= 5; i++) {
      const s = document.createElement('span');
      if (i <= rating) {
        s.textContent = '★';
      } else {
        s.textContent = '☆';
        s.className = 'rv-star-empty';
      }
      out.appendChild(s);
    }
    return out;
  }

  function buildCard(review, index) {
    const lang = window.CODECODER_LANG === 'en' ? 'en' : 'id';
    const rating = Math.max(1, Math.min(5, Number(review.rating) || 5));

    const card = document.createElement('article');
    card.className = 'rv-card';
    if (index % 3 === 1) card.classList.add('rv-card--sm');
    if (index % 3 === 2) card.classList.add('rv-card--lg');
    if (index % 4 === 1) card.classList.add('rv-card--accent-red');
    if (index % 4 === 2) card.classList.add('rv-card--accent-cobalt');

    const top = document.createElement('div');
    top.className = 'rv-card-top';
    top.appendChild(starString(rating));
    const idx = document.createElement('span');
    idx.className = 'rv-index';
    idx.textContent = '#' + String(index + 1).padStart(2, '0');
    top.appendChild(idx);
    card.appendChild(top);

    const quote = document.createElement('p');
    quote.className = 'rv-quote';
    quote.textContent = '“' + escapeText(review.review_message) + '”';
    card.appendChild(quote);

    const foot = document.createElement('div');
    foot.className = 'rv-card-foot';

    const author = document.createElement('span');
    author.className = 'rv-author';
    author.textContent = escapeText(review.customer_name);
    foot.appendChild(author);

    const pkg = document.createElement('span');
    pkg.className = 'rv-pkg';
    pkg.textContent = escapeText(review.package_name);
    foot.appendChild(pkg);

    const date = document.createElement('span');
    date.className = 'rv-date';
    date.textContent = formatDate(review.created_at, lang);
    foot.appendChild(date);

    card.appendChild(foot);
    return card;
  }

  function buildCopy(list, offset) {
    const copy = document.createElement('div');
    copy.className = 'rv-copy';
    list.forEach(function (r, i) {
      copy.appendChild(buildCard(r, offset + i));
    });
    return copy;
  }

  /* ---------------------------------------------------------------------
     5. Rendering
     --------------------------------------------------------------------- */
  function renderMarquee() {
    const trackA = $('rv-track-a-inner');
    const trackB = $('rv-track-b-inner');
    if (!trackA || !trackB) return;

    trackA.innerHTML = '';
    trackB.innerHTML = '';

    // Split the feed between the two tracks so both directions stay varied.
    const a = reviews.filter(function (_, i) { return i % 2 === 0; });
    const b = reviews.filter(function (_, i) { return i % 2 === 1; });

    if (a.length === 0 && b.length === 0) return;
    if (a.length === 0) a.push(b[0]);
    if (b.length === 0) b.push(a[0]);

    [trackA, trackB].forEach(function (track) {
      const original = track === trackA ? a : b;
      const offset = track === trackA ? 0 : 1;
      track.appendChild(buildCopy(original, offset));
      // Visual clone for a seamless loop — it is NOT a database record.
      const clone = buildCopy(original, offset);
      clone.classList.add('rv-copy--clone');
      clone.setAttribute('aria-hidden', 'true');
      track.appendChild(clone);
    });
  }

  function renderStats() {
    const totalEl = $('rv-stat-total');
    const avgEl = $('rv-stat-avg');
    const distEl = $('rv-stat-dist');
    if (!totalEl || !avgEl || !distEl) return;

    const count = reviews.length;
    const total = count ? reviews.reduce(function (s, r) { return s + (Number(r.rating) || 0); }, 0) : 0;
    const average = count ? (total / count) : 0;

    totalEl.textContent = String(count);
    avgEl.textContent = count ? average.toFixed(1) : '—';

    distEl.innerHTML = '';
    if (!count) {
      const empty = document.createElement('p');
      empty.className = 'rv-dist-empty';
      empty.style.cssText = 'font-family:var(--font-mono);font-size:0.68rem;color:#6f6f6f;margin:0;';
      empty.textContent = t('dist_empty');
      distEl.appendChild(empty);
      return;
    }

    for (let star = 5; star >= 1; star--) {
      const n = reviews.filter(function (r) { return Number(r.rating) === star; }).length;
      const row = document.createElement('div');
      row.className = 'rv-dist-row';

      const label = document.createElement('span');
      label.textContent = star + '★';

      const barWrap = document.createElement('div');
      barWrap.className = 'rv-dist-bar';
      const bar = document.createElement('span');
      bar.style.width = Math.round((n / count) * 100) + '%';
      barWrap.appendChild(bar);

      const cnt = document.createElement('span');
      cnt.className = 'rv-dist-count';
      cnt.textContent = String(n);

      row.appendChild(label);
      row.appendChild(barWrap);
      row.appendChild(cnt);
      distEl.appendChild(row);
    }
  }

  function renderStates() {
    const wrap = $('rv-wall');
    if (!wrap) return;

    const marquee = $('rv-marquee');
    const skeleton = $('rv-skeleton');
    const empty = $('rv-empty');
    const error = $('rv-error');
    const stats = $('rv-stats');

    const show = function (el, on) { if (el) el.style.display = on ? '' : 'none'; };

    show(skeleton, status === 'loading');
    show(marquee, status === 'ready');
    show(empty, status === 'empty');
    show(error, status === 'error');
    show(stats, status === 'ready' || status === 'empty');
    if (wrap) wrap.classList.toggle('is-error', status === 'error');
  }

  function renderAll() {
    renderMarquee();
    renderStats();
    renderStates();
    applyTranslations();
    document.dispatchEvent(new CustomEvent('cc:reviews-stats'));
  }

  function applyTranslations() {
    document.querySelectorAll('[data-rv-i18n]').forEach(function (el) {
      const key = el.getAttribute('data-rv-i18n');
      const value = t(key);
      if (value) el.textContent = value;
    });
    document.querySelectorAll('[data-rv-i18n-placeholder]').forEach(function (el) {
      const key = el.getAttribute('data-rv-i18n-placeholder');
      const value = t(key);
      if (value) el.setAttribute('placeholder', value);
    });
    const starHint = $('rv-rating-hint');
    if (starHint) {
      starHint.textContent = selectedRating
        ? t('rating_labels')[selectedRating - 1]
        : t('rating_none');
    }
    const closeBtn = $('rv-modal-close');
    if (closeBtn) closeBtn.setAttribute('aria-label', t('close'));
  }

  /* ---------------------------------------------------------------------
     6. Data loading
     --------------------------------------------------------------------- */
  function loadApprovedReviews() {
    const supa = getClient();
    if (!supa) {
      status = 'error';
      renderAll();
      return Promise.resolve();
    }

    return supa
      .from('customer_reviews')
      .select('id, customer_name, package_name, rating, review_message, status, created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(60)
      .then(function (res) {
        if (res.error) throw res.error;
        reviews = Array.isArray(res.data) ? res.data : [];
        status = reviews.length ? 'ready' : 'empty';
        renderAll();
      })
      .catch(function (err) {
        console.warn('[CODE CODER] review load failed:', err && err.message);
        status = 'error';
        renderAll();
      });
  }

  function scheduleRefresh(delay) {
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function () {
      lastFetchAt = Date.now();
      loadApprovedReviews();
    }, typeof delay === 'number' ? delay : 600);
  }

  function setupRealtime() {
    const supa = getClient();
    if (!supa) return;
    try {
      realtimeChannel = supa
        .channel('cc-public-reviews')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_reviews' }, function (payload) {
          const row = payload && payload.new;
          if (row && row.status === 'approved') scheduleRefresh(800);
          if (row && row.status && row.status !== 'approved' && payload.eventType === 'UPDATE') scheduleRefresh(800);
        })
        .subscribe();
    } catch (e) {
      realtimeChannel = null;
    }
  }

  /* Realtime evaluates the subscriber's RLS against the OLD row for updates.
     A pending row is invisible to the public, so a pending -> approved change
     may not be pushed. This visibility-gated poll is the safety net: it only
     runs while the review section is actually on screen. */
  function setupVisibilityRefresh() {
    const section = document.getElementById('reviews');
    if (!section) return;

    let onScreen = false;
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(function (entries) {
        onScreen = entries.some(function (e) { return e.isIntersecting; });
      }, { threshold: 0.05 });
      observer.observe(section);
    } else {
      onScreen = true;
    }

    pollTimer = setInterval(function () {
      if (!onScreen) return;
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastFetchAt < 60000) return;
      lastFetchAt = Date.now();
      loadApprovedReviews();
    }, 60000);
  }

  /* ---------------------------------------------------------------------
     7. Submission modal
     --------------------------------------------------------------------- */
  function openReviewModal() {
    const modal = $('rv-modal');
    if (!modal) return;
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
    clearFormErrors();
    setTimeout(function () {
      const first = $('rv-name');
      if (first) first.focus();
    }, 60);
  }

  function closeReviewModal() {
    const modal = $('rv-modal');
    if (!modal) return;
    modal.classList.remove('active');
    document.body.style.overflow = '';
  }

  function clearFormErrors() {
    document.querySelectorAll('.rv-field').forEach(function (f) { f.classList.remove('invalid'); });
    const alert = $('rv-alert');
    if (alert) {
      alert.classList.remove('show');
      alert.textContent = '';
    }
  }

  function markInvalid(id, message) {
    const field = $(id);
    if (!field) return;
    field.classList.add('invalid');
    const err = field.querySelector('.rv-field-error');
    if (err) err.textContent = message;
  }

  function showAlert(message, kind) {
    const alert = $('rv-alert');
    if (!alert) return;
    alert.textContent = message;
    alert.classList.toggle('rv-alert--success', kind === 'success');
    alert.classList.add('show');
  }

  function showToast(message) {
    const toast = $('rv-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 6000);
  }

  function setRating(value) {
    selectedRating = value;
    document.querySelectorAll('.rv-star-btn').forEach(function (btn, i) {
      const on = i < value;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
      btn.setAttribute('tabindex', (i + 1) === value ? '0' : '-1');
    });
    const hint = $('rv-rating-hint');
    if (hint) {
      hint.textContent = value ? t('rating_labels')[value - 1] : t('rating_none');
    }
    const field = $('rv-field-rating');
    if (field) field.classList.remove('invalid');
  }

  function buildStars() {
    const holder = $('rv-stars-input');
    if (!holder) return;
    holder.innerHTML = '';
    for (let i = 1; i <= 5; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rv-star-btn';
      btn.textContent = '★';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', i + ' / 5');
      btn.setAttribute('aria-checked', 'false');
      btn.setAttribute('tabindex', i === 1 ? '0' : '-1');
      btn.addEventListener('click', function () { setRating(i); });
      btn.addEventListener('keydown', function (e) {
        let next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(5, i + 1);
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(1, i - 1);
        if (next !== null) {
          e.preventDefault();
          setRating(next);
          const btns = holder.querySelectorAll('.rv-star-btn');
          if (btns[next - 1]) btns[next - 1].focus();
        }
      });
      holder.appendChild(btn);
    }
  }

  function updateCounter() {
    const textarea = $('rv-message');
    const counter = $('rv-char-count');
    if (!textarea || !counter) return;
    const len = textarea.value.length;
    counter.textContent = len + '/' + MAX_MESSAGE;
    counter.classList.toggle('over', len > MAX_MESSAGE);
  }

  function validate() {
    let ok = true;
    const name = ($('rv-name') && $('rv-name').value.trim()) || '';
    const pkg = ($('rv-package') && $('rv-package').value) || '';
    const message = ($('rv-message') && $('rv-message').value.trim()) || '';

    if (!name || name.length > 80) { markInvalid('rv-field-name', t('err_name')); ok = false; }
    if (!pkg) { markInvalid('rv-field-package', t('err_pkg')); ok = false; }
    if (!selectedRating) { markInvalid('rv-field-rating', t('err_rating')); ok = false; }
    if (message.length < MIN_MESSAGE || message.length > MAX_MESSAGE) {
      markInvalid('rv-field-message', t('err_message'));
      ok = false;
    }
    return ok;
  }

  function setSubmitting(on) {
    const btn = $('rv-submit');
    if (!btn) return;
    btn.disabled = on;
    btn.classList.toggle('loading', on);
    const label = btn.querySelector('.rv-btn-label');
    if (label) label.textContent = on ? t('btn_sending') : t('btn_submit');
  }

  async function submitReview(event) {
    event.preventDefault();
    if (submitting) return; // guard against double submits
    clearFormErrors();
    if (!validate()) return;

    const supa = getClient();
    if (!supa) {
      showAlert(t('err_generic'));
      return;
    }

    submitting = true;
    setSubmitting(true);

    const payload = {
      customer_name: ($('rv-name') && $('rv-name').value.trim()) || '',
      package_name: ($('rv-package') && $('rv-package').value) || '',
      rating: selectedRating,
      review_message: ($('rv-message') && $('rv-message').value.trim()) || ''
      // status is intentionally omitted: the server forces 'pending'.
    };

    try {
      const { error } = await supa.from('customer_reviews').insert(payload);
      if (error) throw error;

      const form = $('rv-review-form');
      if (form) form.reset();
      setRating(0);
      updateCounter();
      showToast(t('success'));
      closeReviewModal();
      // The review is pending — it must NOT appear in the public marquee yet.
    } catch (err) {
      console.warn('[CODE CODER] review submit failed:', err && err.message);
      showAlert(isBackendUnavailable(err) ? t('err_unavailable') : t('err_generic'));
    } finally {
      submitting = false;
      setSubmitting(false);
    }
  }

  /* ---------------------------------------------------------------------
     8. Wiring
     --------------------------------------------------------------------- */
  function fillPackageOptions() {
    const select = $('rv-package');
    if (!select || select.options.length > 0) return;

    // Placeholder first, so a package is never pre-selected by accident.
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '—';
    select.appendChild(placeholder);

    PACKAGE_NAMES.forEach(function (name) {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      select.appendChild(opt);
    });
  }

  function bind() {
    const openBtn = $('rv-open-form');
    if (openBtn) openBtn.addEventListener('click', openReviewModal);

    const closeBtn = $('rv-modal-close');
    if (closeBtn) closeBtn.addEventListener('click', closeReviewModal);

    const overlay = $('rv-modal');
    if (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeReviewModal();
      });
    }

    const form = $('rv-review-form');
    if (form) form.addEventListener('submit', submitReview);

    const textarea = $('rv-message');
    if (textarea) {
      textarea.addEventListener('input', updateCounter);
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        const modal = $('rv-modal');
        if (modal && modal.classList.contains('active')) closeReviewModal();
      }
    });

    // Lightweight refresh when the visitor comes back to the tab.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastFetchAt > 60000) scheduleRefresh(200);
    });
  }

  function init() {
    fillPackageOptions();
    buildStars();
    bind();
    renderAll();
    loadApprovedReviews();
    setupRealtime();
    setupVisibilityRefresh();
  }

  window.CCReviews = {
    init: init,
    refresh: loadApprovedReviews,
    applyLanguage: function () {
      if (reviews.length) renderMarquee();
      renderStats();
      renderStates();
      applyTranslations();
      document.dispatchEvent(new CustomEvent('cc:reviews-stats'));
    },
    getReviews: function () { return reviews.slice(); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
