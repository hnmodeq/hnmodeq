(() => {
  'use strict';
  const C = window.GalleryCore, D = window.GalleryData;
  const $ = selector => document.querySelector(selector);
  let state = C.normalizeState(), toastTimer = 0;

  const slugOf = key => String(key).split('?')[0].replace(/^.*\//, '').replace(/\.[^.]+$/, '');
  function segmentKey() {
    const match = location.pathname.match(/^\/v\/(.+?)\/?$/);
    if (match) { try { return decodeURIComponent(match[1]); } catch { return match[1]; } }
    return new URLSearchParams(location.search).get('video') || '';
  }
  function showToast(message) {
    const el = $('#gallery-toast'); if (!el) return;
    el.textContent = message; el.classList.add('is-visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2200);
  }
  function tagPills(item, wrapClass = 'card-tags') {
    const tags = C.effectiveTags(state, item);
    return tags.length ? `<span class="${wrapClass}">${tags.map(tag => `<span class="card-tag" style="--tag:${C.esc(tag.color)}"><i></i>${C.esc(tag.title)}</span>`).join('')}</span>` : '';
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
    const settingsNow = state.settings || {};
    if (valid(settingsNow.btnGradientFrom) && valid(settingsNow.btnGradientTo)) root.setProperty('--gradient', `linear-gradient(105deg, ${settingsNow.btnGradientFrom} 0%, ${settingsNow.btnGradientTo} 57%, ${settingsNow.btnGradientTo} 100%)`);
    document.body.classList.toggle('tags-bg', settingsNow.tagPillBackground === true);
    try { localStorage.setItem('hnmodeq-theme', JSON.stringify({ accent: theme.accent, accent2: theme.accent2, background: theme.background, surface: theme.surface, text: theme.text })); } catch { /* private mode */ }
  }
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
  function renderSidebar() {
    const aside = $('#video-profile');
    if (!aside) return;
    const settings = state.settings || {};
    const profile = settings.profile || {};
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
    if (phone && !hiddenContacts.has('phone')) contacts.push({ label: 'موبایل', href: `tel:${C.toLatinDigits(phone).replace(/[\s-]/g, '')}`, text: phone, ltr: true, external: false });
    const locationText = C.safe(profile.location);
    if (locationText && !hiddenContacts.has('location')) contacts.push({ label: 'مکان', href: '', text: locationText });
    for (const extra of (Array.isArray(profile.extraContacts) ? profile.extraContacts : [])) {
      const label = C.safe(extra && extra.label), value = C.safe(extra && extra.value);
      if (!value) continue;
      if (/^https?:\/\//i.test(value)) contacts.push({ label: label || 'لینک', href: value, text: value, ltr: true, external: true });
      else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) contacts.push({ label: label || 'ایمیل', href: `mailto:${value}`, text: value, ltr: false, external: false });
      else contacts.push({ label: label || 'تماس', href: '', text: value });
    }
    const skills = (Array.isArray(profile.skills) ? profile.skills : []).filter(skill => skill && C.safe(typeof skill === 'string' ? skill : skill.name));
    const languages = (Array.isArray(profile.languages) ? profile.languages : []).filter(lang => lang && C.safe(lang.name));
    const softSkills = (Array.isArray(profile.softSkills) ? profile.softSkills : []).map(C.safe).filter(Boolean);
    const achievements = (Array.isArray(profile.achievements) ? profile.achievements : []).map(C.safe).filter(Boolean);
    const experiences = (Array.isArray(profile.experiences) ? profile.experiences : []).filter(exp => exp && (C.safe(exp.role) || C.safe(exp.org)));
    const education = (Array.isArray(profile.education) ? profile.education : []).filter(edu => edu && (C.safe(edu.degree) || C.safe(edu.org)));
    const courses = (Array.isArray(profile.courses) ? profile.courses : []).filter(course => course && C.safe(course.title));
    const projects = (Array.isArray(profile.projects) ? profile.projects : []).filter(project => project && C.safe(project.title));
    const certs = (Array.isArray(profile.certificates) ? profile.certificates : []).filter(cert => cert && C.safe(cert.url));
    const toggle = $('#video-profile-toggle');
    if (!name && !job && !about && !locationText && !skills.length && !languages.length && !softSkills.length && !achievements.length && !experiences.length && !education.length && !courses.length && !projects.length && !contacts.length && !certs.length) {
      aside.hidden = true; aside.innerHTML = '';
      if (toggle) toggle.hidden = true;
      return;
    }
    if (toggle) toggle.hidden = false;
    aside.classList.remove('cv-sm', 'cv-md', 'cv-lg');
    aside.classList.add({ sm: 'cv-sm', lg: 'cv-lg' }[settings.cvTextSize] || 'cv-md');
    const cvBg = C.safe(settings.cvBackground);
    aside.style.background = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cvBg) ? cvBg : '';
    const clampPx = (v, d, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : d; };
    aside.style.setProperty('--cv-pad', `${clampPx(settings.cvPadding, 20, 60)}px`);
    aside.style.setProperty('--cv-radius', `${clampPx(settings.cvRadius, 16, 48)}px`);
    const avatar = C.safe(settings.brandImage);
    const sec = (key, title, body) => !hidden.has(key) && body ? `<div class="profile-sec"><h3>${title}</h3>${body}</div>` : '';
    const skillRow = skill => {
      const skillName = C.safe(typeof skill === 'string' ? skill : skill.name);
      const level = C.safe(typeof skill === 'string' ? '' : skill.level);
      const pct = /پیشرفته|حرفه/.test(level) ? 100 : /متوسط/.test(level) ? 65 : /مقدماتی/.test(level) ? 35 : level ? 50 : 0;
      return `<div class="skill-row"><div class="skill-row-head"><span class="skill-name" dir="ltr">${C.esc(skillName)}</span>${level ? `<span class="skill-level">${C.esc(level)}</span>` : ''}</div>${level ? `<div class="skill-bar"><i style="width:${pct}%"></i></div>` : ''}</div>`;
    };
    const metaLine = (title, meta) => `${title ? `<div class="cv-item-title">${C.esc(title)}</div>` : ''}${meta ? `<div class="cv-item-meta">${C.esc(meta)}</div>` : ''}`;
    const blocks = {
      about: about && !hidden.has('about') ? `<p class="profile-about">${C.esc(about)}</p>` : '',
      skills: sec('skills', 'نرم‌افزارها', skills.length ? `<div class="profile-skills">${skills.map(skillRow).join('')}</div>` : ''),
      contacts: contacts.length && !hidden.has('contacts') ? `<ul class="profile-contacts">${contacts.map(contact => `<li><span>${C.esc(contact.label)}</span>${contact.href ? `<a href="${C.esc(contact.href)}"${contact.external ? ' target="_blank" rel="noopener"' : ''}${contact.ltr ? ' dir="ltr"' : ''}>${C.esc(contact.text)}</a>` : `<span class="profile-contact-text">${C.esc(contact.text)}</span>`}</li>`).join('')}</ul>` : '',
      achievements: sec('achievements', 'دستاوردها', achievements.length ? `<ul class="cv-checks">${achievements.map(item => `<li>${C.esc(item)}</li>`).join('')}</ul>` : ''),
      languages: sec('languages', 'زبان‌ها', languages.length ? `<ul class="cv-lines">${languages.map(lang => `<li><span>${C.esc(lang.name)}</span>${C.safe(lang.level) ? `<small>${C.esc(lang.level)}</small>` : ''}</li>`).join('')}</ul>` : ''),
      experiences: sec('experiences', 'سوابق کاری', experiences.map(exp => `<div class="cv-item">${metaLine(C.safe(exp.role), [C.safe(exp.org), C.safe(exp.period)].filter(Boolean).join(' · '))}${Array.isArray(exp.bullets) && exp.bullets.map(C.safe).filter(Boolean).length ? `<ul class="cv-bullets">${exp.bullets.map(C.safe).filter(Boolean).map(bullet => `<li>${C.esc(bullet)}</li>`).join('')}</ul>` : ''}</div>`).join('')),
      education: sec('education', 'تحصیلات', education.map(edu => `<div class="cv-item">${metaLine(C.safe(edu.degree), [C.safe(edu.org), C.safe(edu.period)].filter(Boolean).join(' · '))}</div>`).join('')),
      courses: sec('courses', 'دوره‌های آموزشی', courses.map(course => `<div class="cv-item">${metaLine(C.safe(course.title), C.safe(course.meta))}</div>`).join('')),
      projects: sec('projects', 'پروژه‌ها و تجربیات', projects.map(project => `<div class="cv-item">${metaLine(C.safe(project.title), C.safe(project.meta))}</div>`).join('')),
      softSkills: sec('softSkills', 'مهارت‌های تکمیلی', softSkills.length ? `<ul class="cv-checks">${softSkills.map(item => `<li>${C.esc(item)}</li>`).join('')}</ul>` : ''),
      certificates: sec('certificates', 'گواهی‌های اخذ شده', certs.length ? `<div class="certs-grid">${certs.map(cert => `<a class="cert-thumb" href="${C.esc(cert.url)}" target="_blank" rel="noopener" aria-label="مشاهده گواهی: ${C.esc(cert.title || 'گواهی')}"><img src="${C.esc(cert.url)}" alt="${C.esc(cert.title || 'گواهی')}" loading="lazy"></a>`).join('')}</div>` : '')
    };
    const orderNow = (Array.isArray(profile.sectionOrder) && profile.sectionOrder.length ? profile.sectionOrder : Object.keys(blocks));
    aside.innerHTML = `<button type="button" class="profile-close" aria-label="بستن رزومه"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>`
      + `${avatar ? `<img class="profile-avatar" src="${C.esc(avatar)}" alt="">` : ''}`
      + `${name ? `<h2 class="profile-name">${C.esc(name)}</h2>` : ''}`
      + `${job ? `<p class="profile-job">${C.esc(job)}</p>` : ''}`
      + orderNow.map(key => blocks[key] || '').join('')
      + (C.safe(profile.fullResumeUrl) ? `<a class="profile-full" href="${C.esc(profile.fullResumeUrl)}"${/^https?:\/\//i.test(C.safe(profile.fullResumeUrl)) ? ' target="_blank" rel="noopener"' : ''}>${C.esc(C.safe(profile.fullResumeText) || 'مشاهده رزومه کامل')} ↗</a>` : '');
    aside.hidden = false;
  }
  function setProfileOpen(open) {
    const aside = $('#video-profile'), toggle = $('#video-profile-toggle'), backdrop = $('#video-profile-backdrop');
    if (!aside) return;
    aside.classList.toggle('is-open', open);
    if (backdrop) backdrop.hidden = !open;
    if (toggle) toggle.setAttribute('aria-expanded', String(open));
  }
  $('#video-profile-toggle')?.addEventListener('click', () => setProfileOpen(!$('#video-profile')?.classList.contains('is-open')));
  $('#video-profile-backdrop')?.addEventListener('click', () => setProfileOpen(false));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') setProfileOpen(false); });
  $('#video-profile')?.addEventListener('click', event => { if (event.target.closest('.profile-close') || event.target.closest('a')) setProfileOpen(false); });

  async function load() {
    const [stateResult, inventoryResult] = await Promise.allSettled([D.loadState(), D.inventory()]);
    state = stateResult.status === 'fulfilled' ? stateResult.value : C.normalizeState();
    const inventory = inventoryResult.status === 'fulfilled' ? inventoryResult.value.videos : [];
    let items = C.mergeVideos(inventory, state);
    const seeded = C.seedInitialSections(items, state.sections, state.settings);
    items = seeded.items;
    const flat = [];
    if (seeded.sections.length) {
      for (const section of seeded.sections) {
        C.filterVideos(items.filter(item => item.sectionId === section.id), { sort: 'manual' }).forEach(item => flat.push(item));
      }
    } else {
      C.filterVideos(items, { sort: 'manual' }).forEach(item => flat.push(item));
    }
    applyTheme();
    renderSidebar();
    if (state.settings.maintenanceMode) {
      document.body.classList.add('maintenance');
      const box = $('#video-maintenance');
      if (box) { box.hidden = false; const t = $('#video-maintenance-text'); if (t) t.textContent = state.settings.maintenanceText || ''; }
      return;
    }
    const seg = segmentKey();
    const segLower = seg.toLowerCase();
    const target = flat.find(item => item.key === seg || slugOf(item.key) === seg || slugOf(item.key).toLowerCase() === segLower) || items.find(item => item.key === seg || slugOf(item.key) === seg || slugOf(item.key).toLowerCase() === segLower);
    const player = $('#video-player');
    if (!target) { document.title = 'ویدیو پیدا نشد | حسین مدق'; const nf = $('#video-notfound'); if (nf) nf.hidden = false; return; }
    // In-place prev/next: swap the player content without navigating,
    // so the resume sidebar/layout never reloads (URL still updates
    // via pushState, and back/forward works through popstate).
    let currentKey = target.key;
    const tagsEl = $('#video-tags');
    const randomGrid = $('#video-random');
    const randomWrap = $('#video-random-wrap');
    const renderSuggestions = item => {
      const ids = new Set(C.effectiveTags(state, item).map(tag => tag.id));
      const others = flat.filter(other => other.key !== item.key)
        .map(other => ({ item: other, score: C.effectiveTags(state, other).reduce((n, tag) => n + (ids.has(tag.id) ? 1 : 0), 0), rnd: Math.random() }))
        .sort((a, b) => b.score - a.score || b.rnd - a.rnd)
        .map(entry => entry.item);
      randomGrid.replaceChildren();
      others.slice(0, 6).forEach(other => {
        const a = document.createElement('a');
        a.className = 'video-random-card';
        a.href = `/v/${encodeURIComponent(slugOf(other.key))}`;
        a.setAttribute('aria-label', `پخش ویدیو: ${other.title}`);
        const poster = C.posterFor(other);
        a.innerHTML = `${poster ? `<img src="${C.esc(poster)}" alt="" loading="lazy">` : ''}${tagPills(other)}`;
        randomGrid.append(a);
      });
      if (randomWrap) randomWrap.hidden = !others.length;
    };
    const showItem = (item, push) => {
      if (!item) return;
      currentKey = item.key;
      document.title = `${item.title} | حسین مدق`;
      player.loop = !!state.settings.loop;
      player.muted = !!state.settings.muted;
      player.poster = C.posterFor(item);
      player.src = item.src;
      const attempt = player.play();
      if (attempt) attempt.catch(() => { player.muted = true; const retry = player.play(); if (retry) retry.catch(() => {}); });
      tagsEl.innerHTML = tagPills(item, 'video-tag-pills');
      renderSuggestions(item);
      if (push) history.pushState({}, '', `/v/${encodeURIComponent(slugOf(item.key))}`);
    };
    const go = dir => {
      const at = flat.findIndex(item => item.key === currentKey);
      if (at < 0 || !flat.length) return;
      const next = flat[(at + dir + flat.length) % flat.length];
      if (next) showItem(next, true);
    };
    $('#video-next')?.addEventListener('click', () => go(1));
    $('#video-prev')?.addEventListener('click', () => go(-1));
    window.addEventListener('popstate', () => {
      const segNow = segmentKey();
      const item = flat.find(entry => entry.key === segNow || slugOf(entry.key) === segNow) || items.find(entry => entry.key === segNow || slugOf(entry.key) === segNow);
      if (item && item.key !== currentKey) showItem(item, false);
    });
    showItem(target, false);
  }
  load();
})();
