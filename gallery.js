(() => {
  'use strict';
  const C = window.GalleryCore, D = window.GalleryData;
  const $ = selector => document.querySelector(selector);
  let state = C.normalizeState(), inventory = [], items = [], visible = [], failed = false, sectionsView = [];
  let activeKey = '', opener = null, resizeFrame = 0, loadToken = 0, errorRetried = false;
  const grid = $('#gallery-grid'), dialog = $('#video-dialog'), player = $('#gallery-video');
  const canHover = typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  function stopPreview(cardEl) {
    cardEl.classList.remove('is-previewing');
    const video = cardEl.querySelector('.card-hover-video');
    if (video) { video.pause(); delete video.dataset.previewStart; try { video.currentTime = 0; } catch { /* metadata not ready */ } }
  }
  function stopAllPreviews() { document.querySelectorAll('.gallery-card.is-previewing').forEach(stopPreview); }

  function columns() { const width = grid.clientWidth; const wanted = Number(state.settings.columns) || 5; if (width < 560) return 2; if (width < 780) return Math.min(wanted, 3); if (width < 1020) return Math.min(wanted, 4); return Math.max(2, Math.min(6, wanted)); }
  function layout() { if (grid.clientWidth) grid.style.setProperty('--columns', columns()); }
  function scheduleLayout() { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(layout); }
  function params() { const p = new URLSearchParams(location.search); return { video: p.get('video') || '' }; }
  function updateUrl(key, replace = false) { const url = new URL(location.href); if (key) url.searchParams.set('video', key); else url.searchParams.delete('video'); history[replace ? 'replaceState' : 'pushState']({}, '', `${url.pathname}${url.search}`); }

  function card(item, index) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'gallery-card';
    el.dataset.key = item.key; el.dataset.ratio = C.aspectFor(item);
    el.setAttribute('aria-label', `پخش ویدیو: ${item.title}`);
    const poster = C.posterFor(item);
    el.innerHTML = `<div class="card-fallback" aria-hidden="true"></div>${poster ? `<img src="${C.esc(poster)}" alt="" loading="${index < 5 ? 'eager' : 'lazy'}" decoding="async"${index < 5 && item.poster ? ' fetchpriority="high"' : ''}>` : ''}<video class="card-hover-video" muted loop playsinline preload="none" disablepictureinpicture aria-hidden="true" tabindex="-1"></video>`;
    const hoverVideo = el.querySelector('.card-hover-video');
    if (hoverVideo && canHover) {
      // Preview starts from the middle of the video (~10s in, capped
      // at 40% for short clips) and loops an 8-second segment.
      const seekToPreviewStart = () => {
        const duration = hoverVideo.duration;
        if (!Number.isFinite(duration) || duration <= 0) return;
        const start = Math.min(10, duration * 0.4);
        hoverVideo.dataset.previewStart = String(start);
        try { hoverVideo.currentTime = start; } catch { /* not seekable yet */ }
      };
      hoverVideo.addEventListener('loadedmetadata', seekToPreviewStart);
      hoverVideo.addEventListener('timeupdate', () => {
        const start = parseFloat(hoverVideo.dataset.previewStart || '');
        if (!Number.isNaN(start) && hoverVideo.currentTime >= start + 8) {
          try { hoverVideo.currentTime = start; } catch { /* ignore */ }
        }
      });
      el.addEventListener('pointerenter', () => {
        if (dialog.open) return;
        el.classList.add('is-previewing');
        if (!hoverVideo.dataset.src) { hoverVideo.dataset.src = item.src; hoverVideo.src = item.src; }
        else if (hoverVideo.readyState >= 1) seekToPreviewStart();
        const attempt = hoverVideo.play();
        if (attempt) attempt.catch(() => {});
      });
      el.addEventListener('pointerleave', () => stopPreview(el));
    }
    const image = el.querySelector('img');
    if (!item.poster) el.classList.add('no-poster');
    if (image) {
      image.addEventListener('error', () => { image.remove(); el.classList.add('no-poster'); }, { once: true });
      image.addEventListener('load', () => el.classList.remove('no-poster'));
    }
    return el;
  }

  function skeletons() { const count = innerWidth < 620 ? 6 : 15; grid.innerHTML = ''; for (let i = 0; i < count; i++) { const el = document.createElement('div'); el.className = 'gallery-skeleton'; el.dataset.ratio = C.aspectFor(); el.setAttribute('aria-hidden', 'true'); grid.append(el); } scheduleLayout(); }
  function profileHref(kind, value) {
    const text = C.safe(value);
    if (!text) return '';
    if (/^https?:\/\//i.test(text)) return text;
    if (kind === 'instagram') return `https://instagram.com/${text.replace(/^@/, '')}`;
    if (kind === 'linkedin') return `https://www.linkedin.com/in/${text.replace(/^\//, '')}`;
    if (kind === 'telegram') return `https://t.me/${text.replace(/^@/, '')}`;
    if (kind === 'website') return `https://${text}`;
    return '';
  }
  function applySiteTitle() {
    const title = C.safe(state.settings && state.settings.siteTitle);
    if (title) document.title = title;
  }
  function applyTheme() {
    const theme = (state.settings && state.settings.theme) || {};
    const valid = value => /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(value || ''));
    const root = document.documentElement.style;
    if (valid(theme.background)) root.setProperty('--bg', theme.background);
    if (valid(theme.surface)) root.setProperty('--panel', theme.surface);
    if (valid(theme.text)) root.setProperty('--text', theme.text);
    if (valid(theme.accent)) root.setProperty('--purple', theme.accent);
    if (valid(theme.accent2)) root.setProperty('--pink', theme.accent2);
    if (valid(theme.accent) && valid(theme.accent2)) root.setProperty('--gradient', `linear-gradient(105deg, ${theme.accent} 0%, ${theme.accent2} 57%, ${theme.accent2} 100%)`);
    try { localStorage.setItem('hnmodeq-theme', JSON.stringify({ accent: theme.accent, accent2: theme.accent2, background: theme.background, surface: theme.surface, text: theme.text })); } catch { /* private mode */ }
  }

  function renderProfile() {
    const aside = $('#profile-sidebar');
    if (!aside) return;
    const profile = (state.settings && state.settings.profile) || {};
    const hidden = new Set(Array.isArray(profile.hiddenSections) ? profile.hiddenSections : []);
    const name = C.safe(profile.name), job = C.safe(profile.jobTitle), about = C.safe(profile.about);
    const contacts = [];
    const hiddenContacts = new Set(Array.isArray(profile.hiddenContacts) ? profile.hiddenContacts : []);
    const email = C.safe(profile.email);
    if (email && !hiddenContacts.has('email')) contacts.push({ label: 'ایمیل', href: `mailto:${email}`, text: email, ltr: true, external: false });
    for (const [kind, label] of [['instagram', 'اینستاگرام'], ['linkedin', 'لینکدین'], ['telegram', 'تلگرام'], ['website', 'وب‌سایت']]) {
      const href = profileHref(kind, profile[kind]);
      if (href && !hiddenContacts.has(kind)) contacts.push({ label, href, text: C.safe(profile[kind]), ltr: true, external: true });
    }
    const phone = C.safe(profile.phone);
    if (phone && !hiddenContacts.has('phone')) contacts.push({ label: 'موبایل', href: `tel:${phone.replace(/[\s-]/g, '')}`, text: phone, ltr: true, external: false });
    const location = C.safe(profile.location);
    if (location && !hiddenContacts.has('location')) contacts.push({ label: 'مکان', href: '', text: location });
    for (const extra of (Array.isArray(profile.extraContacts) ? profile.extraContacts : [])) {
      const label = C.safe(extra && extra.label), value = C.safe(extra && extra.value);
      if (!value) continue;
      if (/^https?:\/\//i.test(value)) contacts.push({ label: label || 'لینک', href: value, text: value, ltr: true, external: true });
      else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) contacts.push({ label: label || 'ایمیل', href: `mailto:${value}`, text: value, ltr: true, external: false });
      else contacts.push({ label: label || 'تماس', href: '', text: value });
    }
    const skills = (Array.isArray(profile.skills) ? profile.skills : C.safe(profile.skills).split(/[,،]/).map(skill => ({ name: skill.trim(), level: '' })))
      .filter(skill => skill && C.safe(typeof skill === 'string' ? skill : skill.name));
    const languages = (Array.isArray(profile.languages) ? profile.languages : []).filter(lang => lang && C.safe(lang.name));
    const softSkills = (Array.isArray(profile.softSkills) ? profile.softSkills : []).map(C.safe).filter(Boolean);
    const achievements = (Array.isArray(profile.achievements) ? profile.achievements : []).map(C.safe).filter(Boolean);
    const experiences = (Array.isArray(profile.experiences) ? profile.experiences : []).filter(exp => exp && (C.safe(exp.role) || C.safe(exp.org)));
    const education = (Array.isArray(profile.education) ? profile.education : []).filter(edu => edu && (C.safe(edu.degree) || C.safe(edu.org)));
    const courses = (Array.isArray(profile.courses) ? profile.courses : []).filter(course => course && C.safe(course.title));
    const projects = (Array.isArray(profile.projects) ? profile.projects : []).filter(project => project && C.safe(project.title));
    const toggle = $('#profile-toggle');
    if (!name && !job && !about && !location && !skills.length && !languages.length && !softSkills.length && !achievements.length && !experiences.length && !education.length && !courses.length && !projects.length && !contacts.length) {
      aside.hidden = true; aside.innerHTML = '';
      if (toggle) toggle.hidden = true;
      setProfileOpen(false);
      return;
    }
    if (toggle) toggle.hidden = false;
    aside.classList.remove('cv-sm', 'cv-md', 'cv-lg');
    aside.classList.add({ sm: 'cv-sm', lg: 'cv-lg' }[state.settings.cvTextSize] || 'cv-md');
    const cvBg = C.safe(state.settings.cvBackground);
    aside.style.background = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cvBg) ? cvBg : '';
    const clampPx = (v, d, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : d; };
    aside.style.setProperty('--cv-pad', `${clampPx(state.settings.cvPadding, 20, 60)}px`);
    aside.style.setProperty('--cv-radius', `${clampPx(state.settings.cvRadius, 16, 48)}px`);
    const avatar = C.safe(state.settings.brandImage);
    const sec = (key, title, body) => !hidden.has(key) && body ? `<div class="profile-sec"><h3>${title}</h3>${body}</div>` : '';
    const skillRow = skill => {
      const skillName = C.safe(typeof skill === 'string' ? skill : skill.name);
      const level = C.safe(typeof skill === 'string' ? '' : skill.level);
      const pct = /پیشرفته|حرفه/.test(level) ? 100 : /متوسط/.test(level) ? 65 : /مقدماتی/.test(level) ? 35 : level ? 50 : 0;
      return `<div class="skill-row"><div class="skill-row-head"><span class="skill-name" dir="ltr">${C.esc(skillName)}</span>${level ? `<span class="skill-level">${C.esc(level)}</span>` : ''}</div>${level ? `<div class="skill-bar"><i style="width:${pct}%"></i></div>` : ''}</div>`;
    };
    const metaLine = (title, meta) => `${title ? `<div class="cv-item-title">${C.esc(title)}</div>` : ''}${meta ? `<div class="cv-item-meta">${C.esc(meta)}</div>` : ''}`;
    aside.innerHTML = `<button type="button" class="profile-close" aria-label="بستن رزومه"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>`
      + `${avatar ? `<img class="profile-avatar" src="${C.esc(avatar)}" alt="">` : ''}`
      + `${name ? `<h2 class="profile-name">${C.esc(name)}</h2>` : ''}`
      + `${job ? `<p class="profile-job">${C.esc(job)}</p>` : ''}`
      + `${about && !hidden.has('about') ? `<p class="profile-about">${C.esc(about)}</p>` : ''}`
      + `${skills.length && !hidden.has('skills') ? `<div class="profile-skills">${skills.map(skillRow).join('')}</div>` : ''}`
      + `${contacts.length && !hidden.has('contacts') ? `<ul class="profile-contacts">${contacts.map(contact => `<li><span>${C.esc(contact.label)}</span>${contact.href ? `<a href="${C.esc(contact.href)}"${contact.external ? ' target="_blank" rel="noopener"' : ''}${contact.ltr ? ' dir="ltr"' : ''}>${C.esc(contact.text)}</a>` : `<span class="profile-contact-text">${C.esc(contact.text)}</span>`}</li>`).join('')}</ul>` : ''}`
      + sec('achievements', 'دستاوردها', achievements.length ? `<ul class="cv-checks">${achievements.map(item => `<li>${C.esc(item)}</li>`).join('')}</ul>` : '')
      + sec('languages', 'زبان‌ها', languages.length ? `<ul class="cv-lines">${languages.map(lang => `<li><span>${C.esc(lang.name)}</span>${C.safe(lang.level) ? `<small>${C.esc(lang.level)}</small>` : ''}</li>`).join('')}</ul>` : '')
      + sec('experiences', 'سوابق کاری', experiences.map(exp => `<div class="cv-item">${metaLine(C.safe(exp.role), [C.safe(exp.org), C.safe(exp.period)].filter(Boolean).join(' · '))}${Array.isArray(exp.bullets) && exp.bullets.map(C.safe).filter(Boolean).length ? `<ul class="cv-bullets">${exp.bullets.map(C.safe).filter(Boolean).map(bullet => `<li>${C.esc(bullet)}</li>`).join('')}</ul>` : ''}</div>`).join(''))
      + sec('education', 'تحصیلات', education.map(edu => `<div class="cv-item">${metaLine(C.safe(edu.degree), [C.safe(edu.org), C.safe(edu.period)].filter(Boolean).join(' · '))}</div>`).join(''))
      + sec('courses', 'دوره‌های آموزشی', courses.map(course => `<div class="cv-item">${metaLine(C.safe(course.title), C.safe(course.meta))}</div>`).join(''))
      + sec('projects', 'پروژه‌ها و تجربیات', projects.map(project => `<div class="cv-item">${metaLine(C.safe(project.title), C.safe(project.meta))}</div>`).join(''))
      + sec('softSkills', 'مهارت‌های تکمیلی', softSkills.length ? `<ul class="cv-checks">${softSkills.map(item => `<li>${C.esc(item)}</li>`).join('')}</ul>` : '')
      + (C.safe(profile.fullResumeUrl) ? `<a class="profile-full" href="${C.esc(profile.fullResumeUrl)}"${/^https?:\/\//i.test(C.safe(profile.fullResumeUrl)) ? ' target="_blank" rel="noopener"' : ''}>${C.esc(C.safe(profile.fullResumeText) || 'مشاهده رزومه کامل')} ↗</a>` : '');
    aside.hidden = false;
  }

  function render() {
    const sections = sectionsView;
    grid.classList.toggle('gallery-grid', !sections.length);
    grid.replaceChildren(); grid.setAttribute('aria-busy', 'false'); grid.style.minHeight = '';
    visible = [];
    const gridFor = list => {
      const holder = document.createElement('div'); holder.className = 'gallery-grid';
      C.filterVideos(list, { sort: 'manual' }).forEach((item, index) => { visible.push(item); holder.append(card(item, index)); });
      return holder;
    };
    if (!sections.length) {
      grid.append(gridFor(items));
    } else {
      for (const section of sections) {
        const own = items.filter(item => item.sectionId === section.id);
        if (!own.length) continue;
        const block = document.createElement('section');
        block.className = 'gallery-section';
        block.innerHTML = `<div class="section-head"><h2 class="section-name">${C.esc(section.nameFa || '')}</h2>${section.description ? `<p class="section-desc">${C.esc(section.description)}</p>` : ''}</div>`;
        block.append(gridFor(own));
        grid.append(block);
      }
    }
    const empty = $('#gallery-empty'), action = $('#empty-action');
    if (failed) {
      $('#empty-title').textContent = 'ارتباط با فضای ویدیوها برقرار نشد.';
      $('#empty-text').textContent = 'لطفاً دوباره تلاش کنید؛ اگر مشکل ادامه داشت، اتصال فضای ویدیوها را بررسی کنید.';
      action.textContent = 'تلاش دوباره'; action.hidden = false;
    } else if (!items.length) {
      $('#empty-title').textContent = 'هنوز ویدیویی در گالری نیست.';
      $('#empty-text').textContent = 'وقتی ویدیویی اضافه شود، اینجا دیده می‌شود.';
      action.hidden = true;
    } else {
      $('#empty-title').textContent = 'به‌زودی ویدیوهای جدید اینجا قرار می‌گیرند.';
      $('#empty-text').textContent = 'بخش‌های گالری در حال آماده‌سازی‌اند.';
      action.hidden = true;
    }
    empty.hidden = visible.length > 0;
    scheduleLayout();
  }

  async function load() {
    const token = ++loadToken; failed = false; grid.setAttribute('aria-busy', 'true'); skeletons(); $('#gallery-empty').hidden = true;
    const [stateResult, inventoryResult] = await Promise.allSettled([D.loadState(), D.inventory()]);
    if (token !== loadToken) return;
    state = stateResult.status === 'fulfilled' ? stateResult.value : C.normalizeState();
    if (inventoryResult.status === 'fulfilled') inventory = inventoryResult.value.videos;
    else { inventory = []; failed = true; }
    items = C.mergeVideos(inventory, state);
    const seeded = C.seedInitialSections(items, state.sections, state.settings);
    items = seeded.items; sectionsView = seeded.sections;
    applyTheme();
    applySiteTitle();
    renderProfile();
    render();
    const initial = params(); if (initial.video) openVideo(initial.video, null, true);
  }

  function playPlayer() {
    const attempt = () => { const promise = player.play(); if (promise) promise.catch(error => {
      if (error.name === 'NotAllowedError' && !player.muted && dialog.open) { player.muted = true; const retry = player.play(); if (retry) retry.catch(() => {}); }
      else if (error.name === 'AbortError' && dialog.open) {
        // play() was interrupted by setting a new src: retry when ready
        const retryOnReady = () => { if (dialog.open && player.paused) { const again = player.play(); if (again) again.catch(() => {}); } };
        player.addEventListener('canplay', retryOnReady, { once: true });
        setTimeout(() => { if (dialog.open && player.paused && player.readyState >= 2) { const again = player.play(); if (again) again.catch(() => {}); } }, 900);
      }
    }); };
    attempt();
  }
  function showVideo(item, userInitiated = false) {
    if (!item) return;
    activeKey = item.key;
    dialog.setAttribute('aria-label', `پخش ویدیو: ${item.title}`); player.setAttribute('aria-label', item.title);
    $('#video-error').hidden = true; player.hidden = false;
    player.loop = !!state.settings.loop; player.muted = !!state.settings.muted;
    // play() is driven explicitly below; the autoplay attribute races
    // the src swap and surfaces as AbortError, so keep it off.
    player.autoplay = false;
    if (player.dataset.src !== item.src) {
      errorRetried = false;
      player.dataset.src = item.src;
      player.poster = C.posterFor(item); player.preload = 'auto';
      player.src = item.src; player.load();
    }
    $('#video-direct').href = item.src;
    if (userInitiated || state.settings.autoplay) playPlayer();
  }
  function openVideo(key, source = null, replace = false) {
    const item = visible.find(video => video.key === key) || items.find(video => video.key === key);
    if (!item) return;
    stopAllPreviews();
    if (dialog.open && activeKey === key) { updateUrl(key, replace); return; }
    if (source) opener = source;
    if (!dialog.open) { try { dialog.showModal(); } catch { dialog.setAttribute('open', ''); } }
    showVideo(item, !!source); updateUrl(key, replace);
  }
  function closeVideo() { if (!dialog.open) return; dialog.close(); if (params().video) updateUrl('', true); }
  dialog.addEventListener('close', () => { player.pause(); player.removeAttribute('src'); delete player.dataset.src; player.load(); activeKey = ''; errorRetried = false; if (params().video) updateUrl('', true); if (opener?.isConnected) opener.focus(); opener = null; });
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeVideo(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) closeVideo(); });
  $('#close-video').addEventListener('click', closeVideo);
  player.addEventListener('error', () => {
    if (!dialog.open || !player.error || !player.dataset.src) return;
    let matches = false;
    try { matches = new URL(player.getAttribute('src') || '', location.href).href === new URL(player.dataset.src, location.href).href; } catch { matches = player.getAttribute('src') === player.dataset.src; }
    if (!matches || player.readyState >= 2) return; // stale error, or media already flowing
    if (!errorRetried) { errorRetried = true; player.load(); playPlayer(); return; } // one reload for transient network stalls
    $('#video-error').hidden = false; player.hidden = true;
  });
  player.addEventListener('playing', () => { errorRetried = false; $('#video-error').hidden = true; player.hidden = false; });
  // Grid-level click delegation: any click landing on a card (poster,
  // gradient, caption — anywhere) resolves to that card and opens it.
  grid.addEventListener('click', event => {
    const el = event.target.closest('.gallery-card');
    if (!el || !el.dataset.key) return;
    openVideo(el.dataset.key, el);
  });
  $('#empty-action').addEventListener('click', () => { if (failed) load(); });
  window.addEventListener('popstate', () => { const value = params(); if (value.video) openVideo(value.video, null, true); else if (dialog.open) dialog.close(); });
  if ('ResizeObserver' in window) new ResizeObserver(scheduleLayout).observe(grid); else window.addEventListener('resize', scheduleLayout);
  // Live updates: when the admin saves a new state revision, reload
  // the gallery in place so changes appear without a manual refresh.
  let liveSignature = '';
  async function pollLive() {
    if (dialog.open || document.hidden) return;
    try {
      const response = await fetch('/api/gallery?state=1', { cache: 'no-store' });
      if (!response.ok) return;
      const value = await response.json();
      const signature = `${value.revision || 0}|${value.updatedAt || ''}`;
      if (!liveSignature) { liveSignature = signature; return; }
      if (signature !== liveSignature) { liveSignature = signature; load(); }
    } catch { /* offline or state not created yet; keep current gallery */ }
  }
  setInterval(pollLive, 15000);

  // Mobile: the profile column lives in a drawer opened from the
  // header hamburger button, so it takes no space on the homepage.
  function setProfileOpen(open) {
    const aside = $('#profile-sidebar');
    if (!aside) return;
    aside.classList.toggle('is-open', open);
    const backdrop = $('#profile-backdrop');
    if (backdrop) backdrop.hidden = !open;
    const toggle = $('#profile-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', String(open));
  }
  $('#profile-toggle')?.addEventListener('click', () => setProfileOpen(!$('#profile-sidebar')?.classList.contains('is-open')));
  $('#profile-backdrop')?.addEventListener('click', () => setProfileOpen(false));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') setProfileOpen(false); });
  $('#profile-sidebar')?.addEventListener('click', event => { if (event.target.closest('.profile-close') || event.target.closest('a')) setProfileOpen(false); });
  const toTopBtn = $('#to-top');
  const reducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function syncScrollFx() {
    const asideEl = $('#profile-sidebar');
    if (state.settings.cvScrollSync && asideEl && !asideEl.hidden) {
      const maxPage = document.documentElement.scrollHeight - innerHeight;
      const maxSide = asideEl.scrollHeight - asideEl.clientHeight;
      if (maxPage > 0 && maxSide > 0) asideEl.scrollTop = (scrollY / maxPage) * maxSide;
    }
    if (toTopBtn) toTopBtn.classList.toggle('is-visible', scrollY > 300);
  }
  let scrollRaf = 0;
  addEventListener('scroll', () => { if (!scrollRaf) scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; syncScrollFx(); }); }, { passive: true });
  toTopBtn?.addEventListener('click', () => scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' }));
  requestAnimationFrame(syncScrollFx);

  load();
})();
