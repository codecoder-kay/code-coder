/* ==========================================================================
   CODE CODER — Review moderation dashboard
   Signs in with Supabase Auth, verifies the admin role through the database
   (RLS only lets rows in admin_users read the roster), then moderates.
   No service-role key, no hard-coded credentials, no client-side trust.
   ========================================================================== */
(function () {
  'use strict';

  const CFG = window.CODECODER_SUPABASE || {};

  function readOverride(key) {
    try { return localStorage.getItem(key) || ''; } catch (e) { return ''; }
  }

  const URL_ = readOverride('cc_supabase_url') || CFG.url || '';
  const KEY_ = readOverride('cc_supabase_anon_key') || CFG.anonKey || '';

  const A = {
    id: {
      title: 'MODERASI ULASAN',
      subtitle: 'CODE CODER // REVIEW DESK',
      login_title: 'MASUK SEBAGAI ADMIN',
      login_desc: 'Gunakan akun admin CODE CODER untuk mengelola ulasan pelanggan.',
      email: 'Email',
      password: 'Kata Sandi',
      sign_in: 'Masuk',
      signing_in: 'Memproses…',
      sign_out: 'Keluar',
      refresh: 'Muat Ulang',
      total: 'Total Ulasan',
      pending: 'Menunggu',
      approved: 'Disetujui',
      rejected: 'Ditolak',
      filter_all: 'Semua',
      filter_pending: 'Menunggu',
      filter_approved: 'Disetujui',
      filter_rejected: 'Ditolak',
      approve: 'Setujui',
      reject: 'Tolak',
      del: 'Hapus',
      confirm_delete: 'Hapus ulasan ini? Tindakan ini tidak dapat dibatalkan.',
      package: 'Paket',
      date: 'Tanggal',
      empty: 'Tidak ada ulasan pada filter ini.',
      loading: 'MEMUAT…',
      unauthorized: 'Akun ini tidak memiliki hak moderasi. Silakan hubungi pemilik proyek.',
      err_bad_credentials: 'E-mail atau kata sandi salah.',
      err_unconfirmed: 'Akun ini belum dikonfirmasi. Konfirmasi dulu di Supabase → Authentication → Users.',
      signed_in_as: 'Masuk sebagai',
      saved_ok: 'Ulasan diperbarui.',
      deleted_ok: 'Ulasan dihapus.',
      action_failed: 'Aksi gagal. Silakan coba lagi.',
      lang: 'Bahasa'
    },
    en: {
      title: 'REVIEW MODERATION',
      subtitle: 'CODE CODER // REVIEW DESK',
      login_title: 'SIGN IN AS ADMIN',
      login_desc: 'Use your CODE CODER admin account to manage customer reviews.',
      email: 'Email',
      password: 'Password',
      sign_in: 'Sign in',
      signing_in: 'Working…',
      sign_out: 'Sign out',
      refresh: 'Refresh',
      total: 'Total Reviews',
      pending: 'Pending',
      approved: 'Approved',
      rejected: 'Rejected',
      filter_all: 'All',
      filter_pending: 'Pending',
      filter_approved: 'Approved',
      filter_rejected: 'Rejected',
      approve: 'Approve',
      reject: 'Reject',
      del: 'Delete',
      confirm_delete: 'Delete this review? This cannot be undone.',
      package: 'Package',
      date: 'Date',
      empty: 'No reviews for this filter.',
      loading: 'LOADING…',
      unauthorized: 'This account has no moderation rights. Please contact the project owner.',
      err_bad_credentials: 'Wrong e-mail or password.',
      err_unconfirmed: 'This account has not been confirmed yet. Confirm it first in Supabase → Authentication → Users.',
      signed_in_as: 'Signed in as',
      saved_ok: 'Review updated.',
      deleted_ok: 'Review deleted.',
      action_failed: 'Action failed. Please try again.',
      lang: 'Language'
    }
  };

  let lang = localStorage.getItem('codecoder_lang') || 'id';
  let client = null;
  let session = null;
  let rows = [];
  let filter = 'all';
  let busy = false;

  const $ = (id) => document.getElementById(id);

  function t(key) {
    const table = (lang === 'en') ? A.en : A.id;
    return table[key] || key;
  }

  function applyLang() {
    document.querySelectorAll('[data-a]').forEach(function (el) {
      const key = el.getAttribute('data-a');
      const value = t(key);
      if (!value) return;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        el.setAttribute('placeholder', value);
      } else {
        el.textContent = value;
      }
    });
    const langBtn = $('adm-lang-btn');
    if (langBtn) langBtn.textContent = lang === 'en' ? '🇬🇧 EN' : '🇮🇩 ID';
    const emailPh = $('adm-email');
    if (emailPh && !emailPh.value) emailPh.setAttribute('placeholder', 'admin@studio.id');
  }

  function getClient() {
    if (client) return client;
    if (!window.supabase || !URL_ || !KEY_) return null;
    if (/YOUR_|YOUR-PROJECT-REF/i.test(URL_ + KEY_)) return null;
    try {
      client = window.supabase.createClient(URL_, KEY_);
    } catch (e) {
      client = null;
    }
    return client;
  }

  function setAlert(message, ok) {
    const el = $('adm-alert');
    if (!el) return;
    el.textContent = message || '';
    el.classList.toggle('show', !!message);
    el.classList.toggle('adm-alert--ok', !!ok);
  }

  /* Supabase reports two very different problems with the same-looking
     login form, so they get two different messages:
       invalid_credentials  → the e-mail or password is wrong
       email_not_confirmed  → the account exists but was never confirmed */
  function loginErrorMessage(err) {
    const code = err && err.code ? String(err.code) : '';
    const msg = err && err.message ? String(err.message) : '';
    if (code === 'email_not_confirmed' || /not confirmed/i.test(msg)) {
      return t('err_unconfirmed');
    }
    if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) {
      return t('err_bad_credentials');
    }
    return msg || t('action_failed');
  }

  function showLogin(message) {
    $('adm-login')?.classList.remove('adm-hidden');
    $('adm-dashboard')?.classList.add('adm-hidden');
    if (message) setAlert(message);
  }

  function showDashboard() {
    $('adm-login')?.classList.add('adm-hidden');
    $('adm-dashboard')?.classList.remove('adm-hidden');
  }

  /* ---------------------------------------------------------------------
     Sign in
     --------------------------------------------------------------------- */
  async function signIn(event) {
    event.preventDefault();
    if (busy) return;
    const supa = getClient();
    if (!supa) {
      setAlert(t('action_failed'));
      return;
    }

    const email = ($('adm-email')?.value || '').trim();
    const password = $('adm-password')?.value || '';
    if (!email || !password) {
      setAlert(t('action_failed'));
      return;
    }

    busy = true;
    const btn = $('adm-signin');
    const btnLabel = btn ? btn.querySelector('[data-a="sign_in"]') : null;
    if (btn) btn.disabled = true;
    if (btnLabel) btnLabel.textContent = t('signing_in');
    setAlert('');

    try {
      const { data, error } = await supa.auth.signInWithPassword({ email: email, password: password });
      if (error) throw error;
      const user = (data && data.user) || (data && data.session && data.session.user);
      if (!user) throw new Error(t('action_failed'));
      session = data.session || null;
      const allowed = await verifyAdmin(user.id);
      if (!allowed) {
        await supa.auth.signOut();
        session = null;
        showLogin(t('unauthorized'));
        return;
      }
      showDashboard();
      $('adm-who') && ($('adm-who').textContent = user.email || email);
      await loadRows();
    } catch (err) {
      console.warn('[CODE CODER ADMIN] sign in failed:', err && err.message);
      setAlert(loginErrorMessage(err));
    } finally {
      busy = false;
      if (btn) btn.disabled = false;
      if (btnLabel) btnLabel.textContent = t('sign_in');
    }
  }

  // The roster is protected by RLS: only rows inside admin_users can read it,
  // so a non-admin simply gets nothing back.
  async function verifyAdmin(userId) {
    const supa = getClient();
    if (!supa) return false;
    const { data, error } = await supa
      .from('admin_users')
      .select('user_id, role')
      .eq('user_id', userId)
      .limit(1);
    if (error) {
      console.warn('[CODE CODER ADMIN] role check failed:', error.message);
      return false;
    }
    return Array.isArray(data) && data.length > 0;
  }

  /* ---------------------------------------------------------------------
     Data
     --------------------------------------------------------------------- */
  async function loadRows() {
    const supa = getClient();
    const list = $('adm-list');
    if (!supa || !list) return;
    list.innerHTML = '<div class="adm-loading">' + t('loading') + '</div>';

    const { data, error } = await supa
      .from('customer_reviews')
      .select('id, customer_name, package_name, rating, review_message, status, created_at')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      list.innerHTML = '<div class="adm-empty">' + t('action_failed') + '</div>';
      return;
    }
    rows = Array.isArray(data) ? data : [];
    renderStats();
    renderList();
  }

  function renderStats() {
    const counts = { total: rows.length, pending: 0, approved: 0, rejected: 0 };
    rows.forEach(function (r) {
      if (counts[r.status] !== undefined) counts[r.status]++;
    });
    const map = {
      'adm-stat-total': counts.total,
      'adm-stat-pending': counts.pending,
      'adm-stat-approved': counts.approved,
      'adm-stat-rejected': counts.rejected
    };
    Object.keys(map).forEach(function (id) {
      const el = $(id);
      if (el) el.textContent = String(map[id]);
    });
  }

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', {
        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
      }).format(d);
    } catch (e) {
      return d.toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function starNodes(rating) {
    const wrap = document.createElement('span');
    wrap.className = 'adm-stars';
    wrap.setAttribute('aria-label', rating + ' / 5');
    for (let i = 1; i <= 5; i++) {
      const s = document.createElement('span');
      if (i <= rating) {
        s.textContent = '★';
      } else {
        s.textContent = '★';
        s.className = 'empty';
      }
      wrap.appendChild(s);
    }
    return wrap;
  }

  function renderList() {
    const list = $('adm-list');
    if (!list) return;
    list.innerHTML = '';

    const filtered = filter === 'all' ? rows : rows.filter(function (r) { return r.status === filter; });

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'adm-empty';
      empty.textContent = t('empty');
      list.appendChild(empty);
      return;
    }

    filtered.forEach(function (r) {
      const item = document.createElement('div');
      item.className = 'adm-item';

      const top = document.createElement('div');
      top.className = 'adm-item-top';

      const name = document.createElement('span');
      name.className = 'adm-item-name';
      name.textContent = r.customer_name || '—';
      top.appendChild(name);

      top.appendChild(starNodes(Number(r.rating) || 0));

      const badge = document.createElement('span');
      badge.className = 'adm-badge adm-badge--' + r.status;
      badge.textContent = r.status;
      top.appendChild(badge);
      item.appendChild(top);

      const meta = document.createElement('div');
      meta.className = 'adm-item-meta';
      meta.textContent = t('package') + ': ' + (r.package_name || '—') + '  ·  ' + t('date') + ': ' + formatDate(r.created_at);
      item.appendChild(meta);

      const msg = document.createElement('p');
      msg.className = 'adm-item-msg';
      msg.textContent = '“' + (r.review_message || '') + '”';
      item.appendChild(msg);

      const actions = document.createElement('div');
      actions.className = 'adm-item-actions';

      const approve = document.createElement('button');
      approve.className = 'adm-btn adm-btn--approve';
      approve.textContent = t('approve');
      approve.addEventListener('click', function () { setStatus(r.id, 'approved', approve); });

      const reject = document.createElement('button');
      reject.className = 'adm-btn adm-btn--reject';
      reject.textContent = t('reject');
      reject.addEventListener('click', function () { setStatus(r.id, 'rejected', reject); });

      const del = document.createElement('button');
      del.className = 'adm-btn adm-btn--delete';
      del.textContent = t('del');
      del.addEventListener('click', function () { removeRow(r.id, del); });

      actions.appendChild(approve);
      actions.appendChild(reject);
      actions.appendChild(del);
      item.appendChild(actions);

      list.appendChild(item);
    });
  }

  async function setStatus(id, status, btn) {
    if (busy) return;
    const supa = getClient();
    if (!supa) return;
    busy = true;
    if (btn) btn.disabled = true;

    const { error } = await supa
      .from('customer_reviews')
      .update({ status: status })
      .eq('id', id);

    busy = false;
    if (btn) btn.disabled = false;

    if (error) {
      console.warn('[CODE CODER ADMIN] status update failed:', error.message);
      setAlert(t('action_failed'));
      return;
    }
    setAlert(t('saved_ok'), true);
    await loadRows();
  }

  async function removeRow(id, btn) {
    if (busy) return;
    if (!window.confirm(t('confirm_delete'))) return;
    const supa = getClient();
    if (!supa) return;
    busy = true;
    if (btn) btn.disabled = true;

    const { error } = await supa.from('customer_reviews').delete().eq('id', id);

    busy = false;
    if (btn) btn.disabled = false;

    if (error) {
      console.warn('[CODE CODER ADMIN] delete failed:', error.message);
      setAlert(t('action_failed'));
      return;
    }
    setAlert(t('deleted_ok'), true);
    await loadRows();
  }

  /* ---------------------------------------------------------------------
     Wiring
     --------------------------------------------------------------------- */
  function bindFilters() {
    document.querySelectorAll('.adm-chip[data-filter]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        filter = chip.getAttribute('data-filter');
        document.querySelectorAll('.adm-chip[data-filter]').forEach(function (c) {
          c.classList.toggle('active', c === chip);
        });
        renderList();
      });
    });
  }

  function bind() {
    const form = $('adm-login-form');
    if (form) form.addEventListener('submit', signIn);

    const signout = $('adm-signout');
    if (signout) {
      signout.addEventListener('click', async function () {
        const supa = getClient();
        if (supa) await supa.auth.signOut();
        session = null;
        rows = [];
        showLogin('');
      });
    }

    const refresh = $('adm-refresh');
    if (refresh) refresh.addEventListener('click', function () { loadRows(); });

    const langBtn = $('adm-lang-btn');
    if (langBtn) {
      langBtn.addEventListener('click', function () {
        lang = (lang === 'id') ? 'en' : 'id';
        localStorage.setItem('codecoder_lang', lang);
        applyLang();
        renderList();
        renderStats();
      });
    }

    bindFilters();
  }

  async function init() {
    applyLang();
    bind();

    const supa = getClient();
    if (!supa) {
      showLogin(t('action_failed'));
      return;
    }

    const { data } = await supa.auth.getSession();
    if (data && data.session) {
      session = data.session;
      const allowed = await verifyAdmin(session.user.id);
      if (allowed) {
        showDashboard();
        $('adm-who') && ($('adm-who').textContent = session.user.email || '');
        await loadRows();
      } else {
        showLogin(t('unauthorized'));
      }
    } else {
      showLogin('');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
