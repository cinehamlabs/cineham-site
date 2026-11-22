/* Cineham website — shared behaviour: nav, sign-up (beta + waitlist), counter, toast. */
(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Backend config. Fill these in assets/config.js (see README). With no config the
  // site runs in DEMO mode and stores sign-ups in this browser only.
  // ---------------------------------------------------------------------------
  const CFG = Object.assign({ supabaseUrl: '', supabaseAnonKey: '' }, window.CINEHAM_CONFIG || {});
  const LIVE = Boolean(CFG.supabaseUrl && CFG.supabaseAnonKey);
  const LS_KEY = 'cineham_signups_demo';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  // Mobile nav
  const menuBtn = $('.menu-btn');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => {
      const links = $('.links');
      const open = links.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    $$('.links a').forEach(a => a.addEventListener('click', () => $('.links').classList.remove('open')));
  }

  // Toast
  function toast(msg) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('show'), 3200);
  }

  // Storage helpers (demo mode)
  function lsGet() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || []; } catch (e) { return []; } }
  function lsSet(v) { try { localStorage.setItem(LS_KEY, JSON.stringify(v)); } catch (e) { /* private mode */ } }

  function refCode() {
    const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    const r = (window.crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(7)) : Array.from({ length: 7 }, () => Math.random() * 255);
    for (const n of r) s += a[n % a.length];
    return s;
  }

  async function submitSignup(row) {
    if (!LIVE) {
      const all = lsGet();
      if (all.some(r => r.email === row.email && r.kind === row.kind)) return { duplicate: true };
      all.push(Object.assign({ id: Date.now(), created_at: new Date().toISOString(), status: 'pending' }, row));
      lsSet(all);
      return { ok: true };
    }
    const res = await fetch(CFG.supabaseUrl.replace(/\/$/, '') + '/rest/v1/signups', {
      method: 'POST',
      headers: {
        'apikey': CFG.supabaseAnonKey,
        'Authorization': 'Bearer ' + CFG.supabaseAnonKey,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify(row)
    });
    if (res.status === 409) return { duplicate: true };
    if (!res.ok) throw new Error('Sign-up failed (' + res.status + ')');
    return { ok: true };
  }

  async function fetchCount() {
    if (!LIVE) return lsGet().length;
    try {
      const res = await fetch(CFG.supabaseUrl.replace(/\/$/, '') + '/rest/v1/rpc/signup_count', {
        method: 'POST',
        headers: { 'apikey': CFG.supabaseAnonKey, 'Authorization': 'Bearer ' + CFG.supabaseAnonKey, 'Content-Type': 'application/json' },
        body: '{}'
      });
      return res.ok ? await res.json() : null;
    } catch (e) { return null; }
  }

  // Sign-up forms: <form data-signup="beta|waitlist">
  const params = new URLSearchParams(location.search);
  const referredBy = params.get('ref') || '';

  $$('form[data-signup]').forEach(form => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('.form-msg', form);
      msg.className = 'form-msg';
      const fd = new FormData(form);
      const email = String(fd.get('email') || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { msg.textContent = 'Please enter a valid email address.'; msg.classList.add('err'); return; }
      if (form.dataset.signup === 'beta' && !fd.get('platform')) { msg.textContent = 'Please choose your phone platform.'; msg.classList.add('err'); return; }
      if (!fd.get('consent')) { msg.textContent = 'Please agree to be contacted about Cineham.'; msg.classList.add('err'); return; }

      const code = refCode();
      const row = {
        kind: form.dataset.signup,
        email,
        name: String(fd.get('name') || '').trim() || null,
        platform: fd.get('platform') || null,
        device: String(fd.get('device') || '').trim() || null,
        country: fd.get('country') || null,
        level: fd.get('level') || null,
        interests: fd.getAll('interests'),
        note: String(fd.get('note') || '').trim() || null,
        consent: true,
        ref_code: code,
        referred_by: referredBy || null,
        source: document.referrer ? new URL(document.referrer).hostname : 'direct'
      };

      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        const r = await submitSignup(row);
        const done = $('.done', form.parentElement);
        if (r.duplicate) {
          msg.textContent = "You're already on the list with this email. We'll be in touch.";
          return;
        }
        form.hidden = true;
        if (done) {
          done.hidden = false;
          const link = location.origin + location.pathname + '?ref=' + code;
          const out = $('.ref-link', done);
          if (out) out.value = link;
        }
        updateCount();
        toast(row.kind === 'beta' ? 'Beta application received.' : "You're on the waitlist.");
      } catch (err) {
        msg.textContent = 'Something went wrong. Please try again in a moment.';
        msg.classList.add('err');
      } finally {
        btn.disabled = false;
      }
    });
  });

  // Copy referral link
  $$('[data-copy]').forEach(b => b.addEventListener('click', () => {
    const input = $(b.dataset.copy);
    input.select();
    (navigator.clipboard ? navigator.clipboard.writeText(input.value) : Promise.reject()).then(
      () => toast('Link copied'),
      () => { try { document.execCommand('copy'); toast('Link copied'); } catch (e) { /* ignore */ } }
    );
  }));

  // Live counter
  async function updateCount() {
    const el = $$('[data-count]');
    if (!el.length) return;
    const n = await fetchCount();
    el.forEach(x => { x.hidden = !(n && n > 25); if (n) x.querySelector('b').textContent = n.toLocaleString(); });
  }
  updateCount();

  // Year
  $$('[data-year]').forEach(x => (x.textContent = new Date().getFullYear()));

  // ---------------------------------------------------------------------------
  // Motion. Everything degrades to a static page: with no JS (or reduced motion)
  // the .js class never gates visibility, and nothing below is required to read.
  // ---------------------------------------------------------------------------
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
  const raf = window.requestAnimationFrame.bind(window);

  // 1. Split headlines into words that rise in one by one: <h1 class="split">
  $$('.split').forEach(el => {
    let i = 0;
    const wrap = (node) => {
      Array.from(node.childNodes).forEach(n => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span'); w.className = 'w';
            const s = document.createElement('span'); s.textContent = part; s.style.setProperty('--i', i++);
            w.appendChild(s); frag.appendChild(w);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') wrap(n);
      });
    };
    wrap(el);
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
  });

  // 2. Scroll reveal with stagger. Pages can mark elements by hand with data-reveal;
  //    these selectors cover the rest so inner pages animate with no markup changes.
  const AUTO = '.card, .h2, .page-head .lead, .page-head .kicker, .lead, .table-wrap, details, .stat, .phase, .layer, .gate, .perks li, .panel, .tabs, .apps span, .marquee, .feature, .stat-tile';
  $$(AUTO).forEach(el => { if (!el.hasAttribute('data-reveal') && !el.closest('.nav') && !el.closest('[data-no-reveal]')) el.setAttribute('data-reveal', ''); });
  const groups = new Map();
  $$('[data-reveal]').forEach(el => {
    const p = el.parentElement; const n = groups.get(p) || 0; groups.set(p, n + 1);
    if (!el.style.getPropertyValue('--d')) el.style.setProperty('--d', Math.min(n, 7) * 0.07 + 's');
  });
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    $$('[data-reveal]').forEach(el => io.observe(el));
  } else {
    $$('[data-reveal]').forEach(el => el.classList.add('is-in'));
  }

  // 3. Count-up numbers: <b data-to="15">0</b>
  const counters = $$('[data-to]');
  if (counters.length && 'IntersectionObserver' in window && !reduce) {
    const co = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        co.unobserve(e.target);
        const el = e.target, to = parseFloat(el.dataset.to), t0 = performance.now(), dur = 1400;
        const fmt = el.dataset.fmt;
        const tick = (t) => {
          const k = Math.min(1, (t - t0) / dur), v = to * (1 - Math.pow(1 - k, 4));
          el.textContent = fmt === 'time' ? Math.round(v) + ':00' : Math.round(v).toLocaleString();
          if (k < 1) raf(tick);
        };
        raf(tick);
      });
    }, { threshold: 0.6 });
    counters.forEach(c => co.observe(c));
  } else {
    counters.forEach(el => { el.textContent = el.dataset.fmt === 'time' ? el.dataset.to + ':00' : Number(el.dataset.to).toLocaleString(); });
  }

  // 4. Scroll-linked effects in one rAF loop: progress bar, nav state, parallax, film strip.
  const progress = document.createElement('div'); progress.className = 'progress'; progress.setAttribute('aria-hidden', 'true'); document.body.appendChild(progress);
  const nav = $('.nav');
  const par = $$('[data-parallax]');
  const strips = $$('[data-scrollx]');
  let lastY = window.scrollY, ticking = false;
  function onScroll() {
    const y = window.scrollY, max = document.documentElement.scrollHeight - innerHeight;
    progress.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);
    if (nav) {
      nav.classList.toggle('scrolled', y > 24);
      nav.classList.toggle('hide', y > 480 && y > lastY + 4 && !$('.links.open'));
      if (y < lastY - 4) nav.classList.remove('hide');
    }
    lastY = y;
    if (!reduce) {
      par.forEach(el => {
        const r = el.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 200) return;
        const k = parseFloat(el.dataset.parallax) || 0.1;
        el.style.transform = 'translate3d(0,' + ((r.top + r.height / 2 - innerHeight / 2) * -k).toFixed(1) + 'px,0)';
      });
      strips.forEach(el => {
        const r = el.parentElement.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 200) return;
        const p = (innerHeight - r.top) / (innerHeight + r.height), dir = parseFloat(el.dataset.scrollx) || -1;
        el.style.transform = 'translate3d(' + ((p - 0.5) * dir * 420).toFixed(1) + 'px,0,0)';
      });
    }
    ticking = false;
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; raf(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  // 5. Pointer effects (mouse only): cursor glow, card spotlight, magnetic buttons.
  if (finePointer && !reduce) {
    const glow = document.createElement('div'); glow.className = 'cursor-glow'; glow.setAttribute('aria-hidden', 'true'); document.body.appendChild(glow);
    addEventListener('pointermove', (e) => {
      glow.style.setProperty('--cx', e.clientX + 'px'); glow.style.setProperty('--cy', e.clientY + 'px');
      const card = e.target.closest && e.target.closest('.card');
      if (card) { const r = card.getBoundingClientRect(); card.style.setProperty('--mx', (e.clientX - r.left) + 'px'); card.style.setProperty('--my', (e.clientY - r.top) + 'px'); }
    }, { passive: true });
    $$('.btn-primary, .btn-ghost').forEach(b => {
      b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * 0.16).toFixed(1) + 'px,' + ((e.clientY - r.top - r.height / 2) * 0.28).toFixed(1) + 'px)'; });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }


  // Limits table: the "i" button (or hovering the cell with a mouse) shows the details in the same cell; click pins it open; "Show less" closes it.
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('.info, .lim-less');
    if (!t) return;
    const cell = t.closest('td.lim'); if (!cell) return;
    const open = !cell.classList.contains('open');
    cell.classList.toggle('open', open);
    const d = cell.querySelector('.lim-detail'); if (d) d.hidden = !open;
    const b = cell.querySelector('.info');
    if (b) { b.setAttribute('aria-expanded', open ? 'true' : 'false'); b.title = b.title.replace(open ? 'show more' : 'show less', open ? 'show less' : 'show more'); }
    cell.classList.toggle('shut', !open);
    if (!open && b) b.focus();
  });
  document.addEventListener('mouseout', (e) => { const c = e.target.closest && e.target.closest('td.lim.shut'); if (c && !c.contains(e.relatedTarget)) c.classList.remove('shut'); });

  window.Cineham = { LIVE, CFG, lsGet, lsSet, toast, LS_KEY };
})();
