/* ═══════════════════════════════════════════════════════════
   حسین مدق — portfolio interactions (vanilla, no deps)
   ═══════════════════════════════════════════════════════════ */
(() => {
'use strict';

const $  = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const IS_COARSE = matchMedia('(hover: none), (pointer: coarse)').matches;
const isDesktop = () => matchMedia('(min-aspect-ratio: 4/3)').matches;

const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = (n, pad = 0) => {
  let s = String(Math.round(n));
  while (s.length < pad) s = '0' + s;
  return s.replace(/\d/g, d => FA[+d]);
};
const escHtml = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));

/* ─── CV DATA (cv-data.js + localStorage override from admin panel + Supabase) ─── */
const CV_KEY = 'hnmodeq-cv-v1';
function loadCV() {
  const base = window.CV_DATA_DEFAULTS || {};
  try {
    const raw = localStorage.getItem(CV_KEY);
    if (!raw) return base;
    const over = JSON.parse(raw);
    return {
      ...base, ...over,
      name:     { ...(base.name     || {}), ...(over.name     || {}) },
      contact:  { ...(base.contact  || {}), ...(over.contact  || {}) },
      private:  { ...(base.private  || {}), ...(over.private  || {}) },
      texts:    { ...(base.texts    || {}), ...(over.texts    || {}) },
      profile:  { ...(base.profile  || {}), ...(over.profile  || {}) },
      supabase: { ...(base.supabase || {}), ...(over.supabase || {}) },
    };
  } catch { return base; }
}
let CV = loadCV();
window.CV = CV;

/* ─── work manifest (from CV data; fallback = built-in list) ─── */
const WORKS_FALLBACK = [
  { src: 'assets/work/show/00-DSKQemBjAZJ.jpg', type: 'پارالاکس ۲.۵بعدی', client: 'رسانه تک‌باکس',  views: 68,  url: 'https://www.instagram.com/reel/DSKQemBjAZJ/' },
  { src: 'assets/work/show/01-DSHzE7SjEzI.jpg', type: 'موشن ۲.۵بعدی',    client: 'رسانه تک‌باکس',  views: 20,  url: 'https://www.instagram.com/reel/DSHzE7SjEzI/' },
  { src: 'assets/work/show/02-DSFvR45DEcD.jpg', type: 'موشن دوبعدی',     client: 'رسانه تک‌باکس',  views: 10,  url: 'https://www.instagram.com/reel/DSFvR45DEcD/' },
  { src: 'assets/work/show/03-DSDbOo5DCIX.jpg', type: 'موشن دوبعدی',     client: 'رسانه تک‌باکس',  views: 69,  url: 'https://www.instagram.com/reel/DSDbOo5DCIX/' },
  { src: 'assets/work/show/04-DRkT0s_jHM2.jpg', type: 'موشن ۲ در ۳بعدی', client: 'آکادمی کندو',    views: 91,  url: 'https://www.instagram.com/reel/DRkT0s_jHM2/' },
  { src: 'assets/work/show/05-DRba0ctDObA.jpg', type: 'موشن ۲ در ۳بعدی', client: 'آکادمی کندو',    views: 108, url: 'https://www.instagram.com/reel/DRba0ctDObA/' },
  { src: 'assets/work/show/06-DOc5kDajChd.jpg', type: 'ادیت توهّم‌ساز',  client: 'ابرکلاس',        views: 139, url: 'https://www.instagram.com/reel/DOc5kDajChd/' },
  { src: 'assets/work/show/07-DOavtZADHJ1.jpg', type: 'ادیت ۳بعدی وب',   client: 'لینوکس آکادمی',  views: 445, url: 'https://www.instagram.com/reel/DOavtZADHJ1/' },
  { src: 'assets/work/show/08-DOanS3MDHtR.jpg', type: 'ادیت انرژیک',     client: 'ابرکلاس',        views: 644, url: 'https://www.instagram.com/reel/DOanS3MDHtR/' },
  { src: 'assets/work/show/09-DOVCe-kjGZa.jpg', type: 'موشن ۲ در ۳بعدی', client: 'پروژه آزاد',     views: 187, url: 'https://www.instagram.com/reel/DOVCe-kjGZa/' },
  { src: 'assets/work/show/10-DNhr_o8MeH0.jpg', type: 'کالر گریدینگ',    client: 'قبل / بعد',      views: 174, url: 'https://www.instagram.com/reel/DNhr_o8MeH0/' },
];
let WORKS = (CV.works && CV.works.length) ? CV.works : WORKS_FALLBACK;
const toGrid = src => src.includes('/show/') ? src.replace('/show/', '/grid/') : src;
const toWall = src => src.includes('/grid/') ? src.replace('/grid/', '/wall/') : src;
let GRID_SRC = WORKS.map(w => toGrid(w.src)).concat(['assets/work/grid/11-DNP3eAmser-.jpg']);

function renderCV() {
  const nameFa = (CV.name && CV.name.fa) || 'حسین مدق';
  const nameEn = (CV.name && CV.name.en) || 'Hossein Modeq';
  const parts = nameFa.trim().split(/\s+/);
  const first = parts[0] || nameFa, last = parts.slice(1).join(' ') || '';

  // document title + meta
  document.title = `${nameFa} — ${CV.title || ''}`;
  const setMeta = (sel, attr, val) => { const el = $(sel); if (el && val) el.setAttribute(attr, val); };
  setMeta('meta[name="description"]', 'content', `${nameFa}؛ ${CV.title || ''}. ${CV.tagline || ''} نمونه‌کارها روی اینستاگرام @bumimreal.`);
  setMeta('meta[property="og:title"]', 'content', `${nameFa} — ${CV.title || ''}`);
  setMeta('meta[property="og:description"]', 'content', CV.tagline || '');
  // JSON-LD
  const ld = $('script[type="application/ld+json"]');
  if (ld) {
    try {
      const data = JSON.parse(ld.textContent);
      data.name = nameEn; data.alternateName = nameFa;
      data.jobTitle = 'Content Production Lead | Video Editor & Motion Designer';
      ld.textContent = JSON.stringify(data, null, 2);
    } catch {}
  }

  // name blocks (sidebar / hero portrait / hero display)
  [['.sidebar-name-word', '.sidebar-name-word--accent'],
   ['.hero-portrait-word', '.hero-portrait-word--accent'],
   ['.hero-display-word', '.hero-display-word--accent']].forEach(([a, b]) => {
    const w1 = $(a), w2 = $(b);
    if (w1) w1.textContent = first;
    if (w2) w2.textContent = last;
  });
  const pre = $('.preloader-title-text');
  if (pre) pre.textContent = `${nameFa} — تدوین / موشن / هوش مصنوعی`;
  const h1 = $('h1.visually-hidden');
  if (h1) h1.textContent = `${nameFa} — ${CV.title || ''}`;
  const foot = $('.contact-foot');
  if (foot) foot.textContent = `© ۲۰۲۶ ${nameFa} — با عشق و وایب کد، تک‌فایل هم می‌شدم.`;
  const photoAlt = $('.sidebar-photo');
  if (photoAlt) photoAlt.setAttribute('alt', `${nameFa} — بومیم`);

  // location (first sidebar locale item — replace only the text node)
  const loc = $('.sidebar-locale-item');
  if (loc && CV.location) {
    [...loc.childNodes].forEach(n => { if (n.nodeType === 3 && n.textContent.trim()) n.textContent = ' ' + CV.location; });
  }

  // tagline + about
  const sub = $('.skills-subheading');
  if (sub && CV.tagline) sub.textContent = CV.tagline;
  const about = $('#cv-about');
  if (about && CV.about) about.textContent = CV.about;

  /* ── site texts (data-cv-text) ── */
  const T = CV.texts || {};
  const setText = (el, val) => {
    if (!el || val == null) return;
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.textContent.trim()) { n.textContent = val; return; }
    }
    el.insertBefore(document.createTextNode(val), el.firstChild);
  };
  $$('[data-cv-text]').forEach(el => {
    const key = el.dataset.cvText;
    if (T[key] != null) setText(el, T[key]);
  });
  // preloader role + footer template
  const pre2 = $('.preloader-title-text');
  if (pre2 && T.preloaderRole) pre2.textContent = `${nameFa} — ${T.preloaderRole}`;
  const foot2 = $('.contact-foot');
  if (foot2 && T.footer) foot2.textContent = T.footer.replace('{name}', nameFa);
  // tagline swap words
  if (Array.isArray(T.swapWords) && T.swapWords.length) {
    $$('.tagline-swap').forEach(sw => {
      sw.innerHTML = '';
      T.swapWords.forEach((w, i) => {
        const sp = document.createElement('span');
        sp.className = 'tagline-word' + (i === 0 ? ' is-on' : '');
        sp.textContent = w;
        sw.appendChild(sp);
      });
    });
  }
  // nav labels
  if (Array.isArray(T.nav)) {
    [$$('.sidebar-nav a'), $$('.topbar-nav a')].forEach(links => {
      links.forEach((a, i) => { if (T.nav[i]) setText(a.querySelector('.nav-inner') || a, T.nav[i]); });
    });
  }
  // link labels
  const setLink = (sel, i, val) => { const el = $$(sel)[i]; if (el && val) setText(el, val); };
  setLink('.sidebar-word-link', 0, T.linkInstagram);
  setLink('.sidebar-word-link', 1, T.linkResumeFull);
  setLink('.hero-portrait-social a', 0, T.linkInstagram);
  setLink('.hero-portrait-social a', 1, T.linkResume);
  setLink('.hero-portrait-social a', 2, T.linkEmail);
  setLink('.contact-mini-links a', 0, T.linkDm);
  setLink('.contact-mini-links a', 1, T.linkResume);
  setLink('.sidebar-social .social-text', 1, T.linkResume);
  setLink('.sidebar-social .social-text', 2, T.linkEmail);
  // profile image + caption
  if (CV.profile?.image) {
    ['.sidebar-photo', '.sidebar-photo-glitch', '.hero-display-portrait img'].forEach(sel => {
      const img = $(sel); if (img) img.src = CV.profile.image;
    });
  }
  if (CV.profile?.caption) {
    const cap = $('.sidebar-photo-caption');
    if (cap) cap.textContent = CV.profile.caption;
  }

  // stats
  const statsBox = $('#cv-stats');
  if (statsBox && Array.isArray(CV.stats)) {
    statsBox.innerHTML = '';
    CV.stats.forEach(st => {
      const d = document.createElement('div');
      d.className = 'skills-stat' + (st.marked ? ' skills-stat--marked' : '');
      const num = document.createElement('span');
      num.className = 'skills-stat-number';
      num.dataset.count = st.value; num.dataset.suffix = st.suffix || '';
      num.textContent = '۰' + (st.suffix || '');
      const lab = document.createElement('span');
      lab.className = 'skills-stat-label';
      (st.label || []).forEach(line => {
        const l = document.createElement('span');
        l.className = 'skills-stat-label-line'; l.textContent = line;
        lab.appendChild(l);
      });
      d.append(num, lab);
      statsBox.appendChild(d);
    });
  }

  // skills categories
  const skillsBox = $('#cv-skills');
  if (skillsBox && Array.isArray(CV.skills)) {
    skillsBox.innerHTML = '';
    CV.skills.forEach((cat, i) => {
      const d = document.createElement('div');
      d.className = `skills-category skills-category--${i + 1}`;
      if (cat.title === 'وایب کدینگ') {
        const note = document.createElement('p');
        note.className = 'skills-category-note'; note.setAttribute('aria-hidden', 'true');
        note.innerHTML = `<span class="skills-category-note-text">${escHtml((CV.texts && CV.texts.skillsNote) || 'همین سایت هم نمونه‌کاره!')}</span><img src="assets/arrow.png" class="skills-category-note-arrow" alt="" width="250" height="250" decoding="async"/>`;
        d.appendChild(note);
      }
      const head = document.createElement('div');
      head.className = 'skills-category-heading';
      const idx = document.createElement('span');
      idx.className = 'skills-category-index'; idx.textContent = fa(i + 1, 2);
      const title = document.createElement('h3');
      title.className = 'skills-category-title'; title.textContent = cat.title || '';
      head.append(idx, title);
      const tags = document.createElement('div');
      tags.className = 'skills-category-tags';
      (cat.tags || []).forEach(t => {
        const tag = document.createElement('span');
        tag.className = 'skills-category-tag'; tag.textContent = t;
        tags.appendChild(tag);
      });
      d.append(head, tags);
      skillsBox.appendChild(d);
    });
  }

  // tools strip
  const tools = $('#cv-tools');
  if (tools && Array.isArray(CV.tools)) {
    tools.innerHTML = '';
    CV.tools.forEach((t, i) => {
      if (i) tools.appendChild(Object.assign(document.createElement('i'), { textContent: '○' }));
      tools.appendChild(document.createTextNode(t));
    });
  }

  // credits (certs/courses + education + languages)
  const line = (pre, bold, post) => {
    const li = document.createElement('li');
    if (pre) li.appendChild(document.createTextNode(pre));
    if (bold) { const b = document.createElement('b'); b.textContent = bold; li.appendChild(b); }
    if (post) li.appendChild(document.createTextNode(post));
    return li;
  };
  const creditsBox = $('#cv-credits');
  if (creditsBox) {
    creditsBox.innerHTML = '';
    (CV.credits || []).forEach(c => creditsBox.appendChild(line(c.pre || '', c.bold || '', c.post || '')));
    (CV.education || []).forEach(e => creditsBox.appendChild(line(`${e.title || ''} — ${e.school || ''} (${e.years || ''})`, '', '')));
    (CV.languages || []).forEach(l => creditsBox.appendChild(line(`زبان ${l.lang || ''} — ${l.level || ''}`, '', '')));
  }

  // projects
  const projBox = $('#cv-projects');
  if (projBox) {
    projBox.innerHTML = '';
    (CV.projects || []).forEach(c => projBox.appendChild(line(c.pre || '', c.bold || '', c.post || '')));
  }

  // jobs timeline
  const jobsBox = $('#cv-jobs');
  if (jobsBox && Array.isArray(CV.jobs)) {
    jobsBox.innerHTML = '';
    CV.jobs.forEach(j => {
      const li = document.createElement('li');
      li.className = 'journey-timeline-item';
      const when = document.createElement('span');
      when.className = 'journey-timeline-when'; when.textContent = j.when || '';
      const role = document.createElement('h4');
      role.className = 'journey-timeline-role'; role.textContent = j.role || '';
      const where = document.createElement('p');
      where.className = 'journey-timeline-where'; where.textContent = j.where || '';
      const desc = document.createElement('p');
      desc.className = 'journey-timeline-desc'; desc.textContent = j.desc || '';
      li.append(when, role, where, desc);
      jobsBox.appendChild(li);
    });
  }

  // portfolio closing line from last stat
  const closing = $('#cv-closing');
  if (closing && Array.isArray(CV.stats) && CV.stats.length) {
    const st = CV.stats[CV.stats.length - 1];
    const lab = (st.label && st.label[0]) || '';
    closing.textContent = `+${fa(st.value)}${st.suffix || ''} ${lab}`.trim();
  }

  // contact links
  const c = CV.contact || {};
  if (c.instagram) $$('a[href*="instagram.com/bumimreal"]').forEach(a => a.href = c.instagram);
  if (c.resume) $$('a[href*="jobvision.ir/cv/"]').forEach(a => a.href = c.resume);
  if (c.email) {
    $$('a[href^="mailto:"]').forEach(a => a.href = 'mailto:' + c.email);
    $$('[data-email]').forEach(b => b.dataset.email = c.email);
    $$('.contact-email-text, .sidebar-email-text').forEach(el => el.textContent = c.email);
  }
}
renderCV();

/* ─── Supabase live refresh (if configured in CV data) ─── */
function rebuildWorks() {
  if (!works.track) return;
  works.track.innerHTML = '';
  const frag = document.createDocumentFragment();
  WORKS.forEach((w, i) => {
    const a = document.createElement('a');
    a.className = 'works-media';
    a.href = w.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', `${w.type} — ${w.client} (نمایش در اینستاگرام)`);
    a.innerHTML = `
      <img src="${w.src}" alt="${escHtml(w.type)} — ${escHtml(w.client)}" loading="lazy" decoding="async" draggable="false">
      <span class="works-media-tag"><span class="works-media-dot"></span>${fa(i + 1, 2)}</span>
      <span class="works-media-label"><span>${escHtml(w.type)} · ${escHtml(w.client)}</span><span class="works-media-views">▶ ${Number(w.views || 0).toLocaleString('en')}</span></span>`;
    frag.appendChild(a);
  });
  works.track.appendChild(frag);
  if ($('.works-counter-total')) $('.works-counter-total').textContent = fa(WORKS.length, 2);
  $$('.works-media-dot', works.track).forEach((d, i) => d.style.animation = `dot-blink 1.1s ${i * 137}ms step-end infinite`);
}
async function refreshFromSupabase() {
  const sb = CV.supabase || {};
  if (!sb.url || !sb.anonKey || typeof fetch !== 'function') return;
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(`${sb.url.replace(/\/$/, '')}/rest/v1/cv_data?id=eq.1&select=data`, {
      headers: { apikey: sb.anonKey, Authorization: `Bearer ${sb.anonKey}` },
      signal: ctrl.signal,
    });
    clearTimeout(to);
    if (!res.ok) return;
    const rows = await res.json();
    const remote = rows && rows[0] && rows[0].data;
    if (!remote || typeof remote !== 'object') return;
    const merged = {
      ...window.CV_DATA_DEFAULTS, ...remote,
      name:     { ...(window.CV_DATA_DEFAULTS.name     || {}), ...(remote.name     || {}) },
      contact:  { ...(window.CV_DATA_DEFAULTS.contact  || {}), ...(remote.contact  || {}) },
      texts:    { ...(window.CV_DATA_DEFAULTS.texts    || {}), ...(remote.texts    || {}) },
      profile:  { ...(window.CV_DATA_DEFAULTS.profile  || {}), ...(remote.profile  || {}) },
      supabase: { ...(window.CV_DATA_DEFAULTS.supabase || {}), ...(remote.supabase || {}) },
    };
    if (JSON.stringify(merged) === JSON.stringify(CV)) return; // already in sync
    CV = merged; window.CV = CV;
    WORKS = (CV.works && CV.works.length) ? CV.works : WORKS_FALLBACK;
    GRID_SRC = WORKS.map(w => toGrid(w.src)).concat(['assets/work/grid/11-DNP3eAmser-.jpg']);
    renderCV();
    rebuildWorks();
    // stats: show final values immediately (counters already ran)
    $$('.skills-stat-number').forEach((el, i) => {
      const st = (CV.stats || [])[i];
      if (st) el.textContent = fa(st.value) + (st.suffix || '');
    });
    // re-reveal dynamically rendered blocks
    $$('[data-reveal]').forEach(el => el.classList.add('is-in'));
  } catch { /* offline / not configured — keep local data */ }
}
refreshFromSupabase();

/* shared mouse */
const mouse = { x: innerWidth / 2, y: innerHeight / 2, tx: innerWidth / 2, ty: innerHeight / 2 };
addEventListener('pointermove', e => { mouse.tx = e.clientX; mouse.ty = e.clientY; }, { passive: true });

/* ══════ PRELOADER ══════ */
const preloader = $('.preloader');
function bootAfterPreload() {
  document.body.classList.add('is-ready');
  $('.hero-rulers').classList.add('is-ready');
  $('.fixed-datas').classList.add('is-ready');
  runHeroEntrance();
}
(function runPreloader() {
  if (!preloader || REDUCED) { preloader?.remove(); bootAfterPreload(); return; }
  const digits = $$('.preloader-digit', preloader);
  const marker = $('.preloader-marker', preloader);
  const ruler = $('.preloader-ruler', preloader);
  for (let i = 0; i <= 40; i++) {
    const t = document.createElement('span');
    t.className = 'preloader-tick ' + (i % 4 === 0 ? 'preloader-tick--major' : 'preloader-tick--minor');
    t.style.left = (i / 40 * 100) + '%';
    ruler.appendChild(t);
  }
  requestAnimationFrame(() => preloader.classList.add('is-booted'));
  let p = 0;
  const t0 = performance.now();
  const DUR = 1250;
  (function tick(now) {
    const t = clamp((now - t0) / DUR, 0, 1);
    // eased with small stalls — feels like real loading
    const eased = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const stall = Math.sin(t * 22) * .012 * (1 - t);
    p = (p * .86) + (eased + stall) * 100 * .14;
    const v = clamp(p, 0, 100);
    const s = String(Math.round(v)).padStart(3, '0');
    digits[0].textContent = fa(+s[0]);
    digits[1].textContent = fa(+s[1]);
    digits[2].textContent = fa(+s[2]);
    marker.style.left = v + '%';
    if (t < 1) requestAnimationFrame(tick);
    else {
      setTimeout(() => {
        preloader.classList.add('is-done');
        bootAfterPreload();
        setTimeout(() => preloader.remove(), 900);
      }, 140);
    }
  })(t0);
})();

function runHeroEntrance() {
  let x = 0;
  const step = () => {
    x = Math.min(1, x + .06);
    document.body.style.setProperty('--name-in', x.toFixed(3));
    if (x < 1) requestAnimationFrame(step);
  };
  setTimeout(step, 120);
  $('.hero')?.classList.add('is-in');
}

/* ══════ RULERS ══════ */
(function buildRulers() {
  const top = $('.ruler-top'), left = $('.ruler-left');
  if (!top) return;
  const frag = document.createDocumentFragment();
  const rebuild = () => {
    top.innerHTML = ''; left.innerHTML = '';
    for (let x = 0; x <= innerWidth; x += 50) {
      const tick = document.createElement('span');
      tick.className = 'ruler-tick'; tick.style.left = x + 'px'; frag.appendChild(tick);
      if (x % 200 === 0 && x > 0) {
        const m = document.createElement('span');
        m.className = 'ruler-mark'; m.style.left = x + 'px'; m.textContent = x;
        frag.appendChild(m);
      }
    }
    top.appendChild(frag.cloneNode(true));
    for (let y = 0; y <= innerHeight; y += 50) {
      const tick = document.createElement('span');
      tick.className = 'ruler-tick'; tick.style.top = y + 'px'; left.appendChild(tick);
      if (y % 200 === 0 && y > 0) {
        const m = document.createElement('span');
        m.className = 'ruler-mark'; m.style.top = y + 'px'; m.textContent = y;
        left.appendChild(m);
      }
    }
  };
  rebuild();
  addEventListener('resize', () => requestAnimationFrame(rebuild), { passive: true });
})();

/* ══════ GRAIN ══════ */
(function grain() {
  const c = $('.grain-canvas'); if (!c || REDUCED) return;
  const ctx = c.getContext('2d', { alpha: true });
  const W = 220, H = 220; c.width = W; c.height = H;
  let last = 0;
  const draw = (t) => {
    if (t - last > 66 && !document.hidden) {
      last = t;
      const img = ctx.createImageData(W, H);
      const buf = new Uint32Array(img.data.buffer);
      for (let i = 0; i < buf.length; i++) buf[i] = (Math.random() * 255) << 24 | 0x808080;
      ctx.putImageData(img, 0, 0);
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
})();

/* ══════ TAGLINE WORD SWAP ══════ */
(function taglineSwap() {
  const swaps = $$('.tagline-swap'); if (!swaps.length) return;
  let i = 0;
  setInterval(() => {
    i++;
    swaps.forEach(sw => {
      const words = $$('.tagline-word', sw);
      words.forEach((w, k) => w.classList.toggle('is-on', k === i % words.length));
    });
  }, 2600);
})();

/* ══════ FIXED DATAS + SECTION SPY + REVEALS ══════ */
const secSpy = $('.fixed-datas-section');
const navLinks = $$('.sidebar-nav a, .topbar-nav a');
const sections = $$('[data-s]');
(function spy() {
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const name = en.target.dataset.s;
      if (secSpy) secSpy.textContent = 's:' + name;
      navLinks.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + en.target.id));
    });
  }, { rootMargin: '-42% 0px -42% 0px' });
  sections.forEach(s => io.observe(s));
})();
(function reveals() {
  const targets = $$('.skills-panel, .skills-category, .skills-tools-strip, .portfolio-scene-one, .works-head, .works-stage, .journey-head, .journey-credits, .journey-orbit, .transition, .contact-card, .portfolio-graffiti');
  targets.forEach(t => t.setAttribute('data-reveal', ''));
  $$('.journey-list, .journey-timeline').forEach(el => {
    el.setAttribute('data-reveal-stagger', '');
    [...el.children].forEach((ch, i) => ch.style.setProperty('--i', i));
    targets.push(el);
  });
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
  }, { rootMargin: '-12% 0px -12% 0px', threshold: 0 });
  targets.forEach(t => io.observe(t));
})();

/* ══════ STATS COUNTERS ══════ */
(function counters() {
  const nums = $$('.skills-stat-number'); if (!nums.length) return;
  const run = el => {
    const target = +el.dataset.count, suf = el.dataset.suffix || '';
    if (REDUCED) { el.textContent = fa(target) + suf; return; }
    const t0 = performance.now();
    const D = 1100;
    (function step(now) {
      const t = clamp((now - t0) / D, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      el.textContent = fa(target * e) + suf;
      if (t < 1) requestAnimationFrame(step);
    })(t0);
  };
  const io = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) { run(en.target); io.unobserve(en.target); }
  }), { threshold: .6 });
  nums.forEach(n => io.observe(n));
})();

/* ══════ MENU (mobile drawer + desktop collapse) ══════ */
(function menu() {
  const btn = $('.topbar-toggle'), menuEl = $('.site-sidebar');
  if (!btn) return;
  const label = $('.topbar-toggle-label', btn);
  const desktop = () => window.matchMedia('(min-aspect-ratio: 4/3)').matches;
  const sync = () => {
    if (desktop()) {
      const collapsed = document.body.classList.contains('sidebar-collapsed');
      btn.setAttribute('aria-expanded', !collapsed);
      btn.setAttribute('aria-label', collapsed ? 'باز کردن منو' : 'بستن منو');
      label.textContent = collapsed ? (CV.texts?.menuOpen || 'منو') : (CV.texts?.menuClose || 'بستن');
    } else {
      const open = menuEl.classList.contains('is-open');
      btn.setAttribute('aria-expanded', open);
      btn.setAttribute('aria-label', open ? 'بستن منو' : 'باز کردن منو');
      label.textContent = open ? (CV.texts?.menuClose || 'بستن') : (CV.texts?.menuOpen || 'منو');
    }
  };
  btn.addEventListener('click', () => {
    if (desktop()) document.body.classList.toggle('sidebar-collapsed');
    else menuEl.classList.toggle('is-open');
    sync();
  });
  navLinks.forEach(a => a.addEventListener('click', () => { menuEl.classList.remove('is-open'); sync(); }));
  document.addEventListener('pointerdown', e => {
    if (!desktop() && menuEl.classList.contains('is-open') && !menuEl.contains(e.target) && !btn.contains(e.target)) {
      menuEl.classList.remove('is-open'); sync();
    }
  });
  window.addEventListener('resize', sync);
  sync();
})();

/* ══════ PORTFOLIO WALL ══════ */
const wallCols = [];
(function wall() {
  const wrap = $('.portfolio-wall'); if (!wrap) return;
  const NCOL = 4, PER = 4;
  const srcs = GRID_SRC.map(toWall);
  for (let c = 0; c < NCOL; c++) {
    const col = document.createElement('div');
    col.className = 'portfolio-wall-col';
    for (let r = 0; r < PER; r++) {
      const src = srcs[(c * PER + r * 3) % srcs.length];
      const d = document.createElement('div');
      d.className = 'portfolio-wall-tile';
      d.innerHTML = `<img src="${src}" alt="" loading="lazy" decoding="async">`;
      col.appendChild(d);
    }
    wrap.appendChild(col);
    wallCols.push({ el: col, speed: [0.55, -0.85, 0.7, -0.5][c] });
  }
})();

/* ══════ WORKS TRACK ══════ */
const works = { track: null, gallery: null, counter: $('.works-counter-value'), dragX: 0, maxShift: 0 };
(function buildWorks() {
  works.track = $('.works-track'); works.gallery = $('.works-gallery');
  if (!works.track) return;
  const frag = document.createDocumentFragment();
  WORKS.forEach((w, i) => {
    const a = document.createElement('a');
    a.className = 'works-media';
    a.href = w.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', `${w.type} — ${w.client} (نمایش در اینستاگرام)`);
    a.innerHTML = `
      <img src="${w.src}" alt="${w.type} — ${w.client}" loading="lazy" decoding="async" draggable="false">
      <span class="works-media-tag"><span class="works-media-dot"></span>${fa(i + 1, 2)}</span>
      <span class="works-media-label"><span>${w.type} · ${w.client}</span><span class="works-media-views">▶ ${w.views.toLocaleString('en')}</span></span>`;
    frag.appendChild(a);
  });
  works.track.appendChild(frag);
  if ($('.works-counter-total')) $('.works-counter-total').textContent = fa(WORKS.length, 2);

  // counter sync (mobile snap-scroll + focus fallback)
  if (works.counter) {
    const medias = $$('.works-media', works.track);
    const io = new IntersectionObserver(es => {
      es.forEach(en => {
        if (en.isIntersecting) works.counter.textContent = fa(medias.indexOf(en.target) + 1, 2);
      });
    }, { root: works.gallery, threshold: .65 });
    if (!isDesktop()) medias.forEach(m => io.observe(m));
  }

  // desktop drag
  if (!IS_COARSE) {
    let down = false, sx = 0, startX = 0, moved = 0;
    works.gallery.addEventListener('pointerdown', e => { down = true; sx = e.clientX; startX = works.dragX; moved = 0; });
    addEventListener('pointermove', e => { if (down) { works.dragX = clamp(startX + (e.clientX - sx), -works.maxShift * 1.5, works.maxShift * 1.5); moved = Math.abs(e.clientX - sx); } }, { passive: true });
    addEventListener('pointerup', () => { if (down && moved > 8) { /* swallow click */ const ev = e => { e.preventDefault(); e.stopPropagation(); }; works.gallery.addEventListener('click', ev, { once: true, capture: true }); setTimeout(() => works.gallery.removeEventListener('click', ev, { capture: true }), 300); } down = false; });
  }
})();

/* ══════ JOURNEY ORBIT ══════ */
/* journey cards are a static tilted fan now — no orbit engine */

/* ══════ CONTACT FIELD ══════ */
const field = { grid: $('.contact-grid'), area: $('.contact'), x: 0, y: 0, tx: 0, ty: 0, ax: 0, ay: 0, tile: 180, cols: 0, rows: 0, on: false };
(function buildField() {
  if (!field.grid) return;
  const build = () => {
    const pattern = parseFloat(getComputedStyle(document.documentElement).fontSize);
    field.tile = Math.max(140, Math.min(230, innerWidth / 8));
    field.cols = Math.ceil(innerWidth / field.tile) + 3;
    field.rows = Math.ceil(innerHeight / field.tile) + 3;
    field.grid.style.gridTemplateColumns = `repeat(${field.cols}, ${field.tile}px)`;
    field.grid.style.gridAutoRows = `${field.tile}px`;
    field.grid.style.gap = '.5rem';
    field.grid.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < field.cols * field.rows; i++) {
      const d = document.createElement('div');
      d.className = 'contact-tile';
      d.innerHTML = `<img src="${GRID_SRC[i % GRID_SRC.length]}" alt="" loading="lazy" decoding="async" draggable="false">`;
      frag.appendChild(d);
    }
    field.grid.appendChild(frag);
    field.tx = field.x = -field.tile * 1.2; field.ty = field.y = -field.tile * 1.2;
  };
  build();
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(build, 250); }, { passive: true });

  new IntersectionObserver(es => es.forEach(en => {
    field.on = en.isIntersecting;
    $('.contact-field').classList.toggle('is-on', en.isIntersecting);
    document.body.classList.toggle('at-contact', en.isIntersecting);
  }), { threshold: .45 }).observe(field.area);

  let down = false, lx = 0, ly = 0;
  field.area.addEventListener('pointerdown', e => {
    if (e.target.closest('button, a')) return;
    down = true; lx = e.clientX; ly = e.clientY; field.area.classList.add('is-dragging');
  });
  addEventListener('pointermove', e => {
    if (!down) return;
    field.tx += e.clientX - lx; field.ty += e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
  }, { passive: true });
  addEventListener('pointerup', () => { down = false; field.area.classList.remove('is-dragging'); });
})();

/* ══════ COPY EMAIL ══════ */
$$('[data-email]').forEach(btn => btn.addEventListener('click', async () => {
  const mail = btn.dataset.email;
  try { await navigator.clipboard.writeText(mail); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = mail; ta.style.position = 'fixed'; ta.style.opacity = 0;
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch {}
    ta.remove();
  }
  btn.classList.add('is-copied');
  setTimeout(() => btn.classList.remove('is-copied'), 1600);
}));

/* ══════ SCROLL TO TOP ══════ */
$('.contact-top')?.addEventListener('click', () => scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' }));

/* smooth anchor nav */
navLinks.forEach(a => a.addEventListener('click', e => {
  const t = $(a.getAttribute('href'));
  if (t) { e.preventDefault(); t.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' }); }
}));

/* ══════ MASTER RAF LOOP ══════ */
const rCursorX = $('.ruler-cursor-x'), rCursorY = $('.ruler-cursor-y');
const dataSpans = $$('.fixed-datas span');
const heroLiquidInner = $('.hero-liquid-inner');
const heroLiquid = $('.hero-liquid');
const wallWrap = $('.portfolio-wall');
const transitionCopy = $('.transition-copy');
let scrollPY = 0;

(function loop(t) {
  requestAnimationFrame(loop);
  // mouse lerp
  mouse.x = lerp(mouse.x, mouse.tx, .16);
  mouse.y = lerp(mouse.y, mouse.ty, .16);
  if (rCursorX) rCursorX.style.transform = `translateX(${mouse.x - 1}px)`;
  if (rCursorY) rCursorY.style.transform = `translateY(${mouse.y - 1}px) rotate(90deg)`;

  const y = scrollY, vh = innerHeight, docH = Math.max(1, document.documentElement.scrollHeight - vh);
  if (Math.abs(y - scrollPY) > .5 || !dataSpans?.done) {
    scrollPY = y;
    if (dataSpans && dataSpans.length >= 4) {
      dataSpans[0].textContent = 'x:' + String(Math.round(mouse.x)).padStart(4, '0');
      dataSpans[1].textContent = 'y:' + String(Math.round(mouse.y)).padStart(4, '0');
      dataSpans[2].textContent = 'p:' + fa(clamp(y / docH * 100, 0, 100), 3) + '٪';
    }
  }

  // hero liquid drift + parallax
  if (heroLiquidInner) {
    const tS = t * .001;
    const dx = (mouse.x / innerWidth - .5) * 26;
    const dy = (mouse.y / innerHeight - .5) * 20;
    heroLiquidInner.style.transform = `translate(${bx(tS, dx)}%, ${by(tS, dy)}%) scale(1.06)`;
    if (heroLiquid) heroLiquid.style.opacity = clamp(1 - y / (vh * .85), 0, 1).toFixed(3);
  }

  // portfolio wall parallax
  if (wallWrap && wallCols.length) {
    const r = wallWrap.getBoundingClientRect();
    if (r.bottom > -vh && r.top < vh * 2) {
      const prog = (r.top + r.height / 2 - vh / 2);
      wallCols.forEach(c => c.el.style.transform = `translateY(${prog * c.speed * .22}px)`);
    }
  }

  // works horizontal scrub (desktop)
  if (works.track && isDesktop()) {
    const stage = works.gallery;
    const r = stage.getBoundingClientRect();
    works.maxShift = Math.max(0, works.track.scrollWidth - stage.clientWidth);
    const prog = clamp((vh * .82 - r.top) / (vh * .82 + r.height + vh * .35), 0, 1);
    let px = prog * works.maxShift;
    px += clamp(works.dragX * (REDUCED ? 0 : 1), -works.maxShift, works.maxShift) * 0; // scrub authoritative
    px = clamp(px + works.dragX, 0, works.maxShift * 1.02);
    // ease back drag offset toward scrub position
    works.dragX = lerp(works.dragX, 0, .06);
    works.track.style.transform = `translateX(${px}px)`;
    if (works.counter && works.maxShift > 0) {
      const idx = clamp(Math.round(px / works.maxShift * (WORKS.length - 1)) + 1, 1, WORKS.length);
      const cur = works.counter.textContent;
      const next = fa(idx, 2);
      if (cur !== next) works.counter.textContent = next;
    }
  } else if (works.track && !isDesktop()) {
    works.track.style.transform = '';
  }

  // journey fan: pure CSS, no per-frame work

  // transition copy drift
  if (transitionCopy) {
    const r = transitionCopy.getBoundingClientRect();
    if (r.bottom > 0 && r.top < vh) {
      const prog = (r.top + r.height / 2 - vh / 2) / vh;
      transitionCopy.style.transform = `translateX(${(prog * -3).toFixed(2)}em)`;
    }
  }

  // contact field drift + inertia
  if (field.on && field.grid) {
    const tS = t * .001;
    if (!field.area.classList.contains('is-dragging')) {
      field.tx += Math.sin(tS * .3) * .12;
      field.ty += Math.cos(tS * .23) * .09;
    }
    const bounds = { x: [-field.tile * (field.cols - 1) + innerWidth * .5, field.tile * .6], y: [-field.tile * (field.rows - 1) + innerHeight * .5, field.tile * .6] };
    field.tx = clamp(field.tx, bounds.x[0], bounds.x[1]);
    field.ty = clamp(field.ty, bounds.y[0], bounds.y[1]);
    field.x = lerp(field.x, field.tx, .075);
    field.y = lerp(field.y, field.ty, .075);
    field.grid.style.transform = `translate(${field.x.toFixed(1)}px, ${field.y.toFixed(1)}px)`;
  }
})(0);

function bx(t, dx) { return (-3 + Math.sin(t * .17) * 1.6 + dx * -.02).toFixed(3); }
function by(t, dy) { return (-4 + Math.cos(t * .13) * 1.9 + dy * -.02).toFixed(3); }

/* dots blink */
$$('.works-media-dot').forEach((d, i) => d.style.animation = `dot-blink 1.1s ${i * 137}ms step-end infinite`);

})();
