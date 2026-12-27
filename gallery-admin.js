(() => {
  'use strict';
  // Draft-based admin: every edit (drag & drop, section names, brand,
  // settings) applies instantly to the local draft — chips visibly move
  // into their new section with no network round-trip — and is only
  // persisted when the owner clicks «ذخیره و اعمال تغییرات». Discard
  // restores the last saved server state.
  const C = window.GalleryCore, D = window.GalleryData;
  const $ = selector => document.querySelector(selector);
  let state = C.normalizeState();       // draft being edited
  let serverState = C.normalizeState(); // last saved state
  let savedJson = '';                   // JSON of state as loaded/saved (dirty baseline)
  let inventory = [], items = [], query = '', demo = false, loaded = false, toastTimer = null;
  let isDirty = false, saving = false;
  const dialog = $('#admin-dialog'), dialogBody = $('#admin-dialog-body'), workspace = $('#admin-workspace');
  const fa = C.fa, esc = C.esc;
  const clone = value => JSON.parse(JSON.stringify(value));

  function toast(message) { const el = $('#admin-toast'); el.textContent = message; el.classList.add('is-visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3400); }
  function toastError(error) { toast(error?.message || String(error)); }
  function modal(title, html) { $('#admin-dialog-title').textContent = title; dialogBody.innerHTML = html; if (!dialog.open) dialog.showModal(); }
  function close() { if (dialog.open) dialog.close(); }
  function setError(el, error) { el.hidden = false; el.textContent = error?.message || String(error); }

  function updateSaveBar() {
    const status = $('#save-status'), btn = $('#save-btn'), discard = $('#discard-btn');
    if (!status || !btn || !discard) return;
    status.classList.toggle('is-dirty', isDirty);
    const label = status.querySelector('span');
    if (label) label.textContent = saving ? 'در حال ذخیره…' : isDirty ? 'تغییرات ذخیره نشده است' : 'همه تغییرات ذخیره شده است';
    btn.disabled = discard.disabled = !isDirty || saving;
  }
  function markDirty() { isDirty = JSON.stringify(state) !== savedJson; updateSaveBar(); }

  // Apply the one-time starter layout (4 default sections, videos
  // distributed) to the draft so the owner sees a populated panel.
  function applySeedToDraft() {
    const merged = C.mergeVideos(inventory, state, true);
    const seeded = C.seedInitialSections(merged, state.sections, state.settings);
    state.sections = seeded.sections;
    for (const item of seeded.items) {
      if ((item.sectionId || null) !== (state.items[item.key]?.sectionId || null)) {
        state.items[item.key] = { ...(state.items[item.key] || {}), sectionId: item.sectionId || null };
      }
    }
  }

  async function saveNow() {
    if (saving || !isDirty) return;
    saving = true; updateSaveBar();
    const payload = clone(state);
    payload.settings = { ...(payload.settings || {}), sectionsSeeded: true, layoutVersion: 2, profileVersion: 2 };
    try {
      const saved = await D.saveState(payload);
      serverState = saved; state = clone(saved); savedJson = JSON.stringify(state);
      render();
      toast('تغییرات ذخیره شد و در سایت اعمال شد.');
    } catch (error) { toastError(error); } // draft is kept; owner can retry
    finally { saving = false; markDirty(); }
  }
  function discardChanges() {
    if (!isDirty || saving) return;
    if (!confirm('تغییرات ذخیره‌نشده حذف شود و پنل به حالت قبلی برگردد؟')) return;
    state = clone(serverState);
    applySeedToDraft();
    savedJson = JSON.stringify(state);
    render(); markDirty();
    toast('تغییرات بازگردانی شد.');
  }

  const sections = () => state.sections || [];
  function refreshItems() { items = C.mergeVideos(inventory, state, true); }
  function visibleItems() {
    let list = items.filter(item => !item.removed);
    if (query) list = list.filter(item => C.normalize(item.title).includes(C.normalize(query)));
    return list.sort((a, b) => {
      const orderOf = item => (typeof item.order === 'number' && Number.isFinite(item.order)) ? item.order : null;
      const oa = orderOf(a), ob = orderOf(b);
      if (oa !== null || ob !== null) { if (oa === null) return 1; if (ob === null) return -1; if (oa !== ob) return oa - ob; }
      return (Date.parse(b.uploadedAt || '') || 0) - (Date.parse(a.uploadedAt || '') || 0);
    });
  }

  function chip(item) {
    const el = document.createElement('div');
    el.className = 'video-chip'; el.draggable = true; el.dataset.key = item.key;
    if (item.hidden) el.classList.add('is-hidden');
    const poster = C.posterFor(item);
    const secs = sections();
    const options = secs.length
      ? secs.map(section => `<option value="${esc(section.id)}"${item.sectionId === section.id ? ' selected' : ''}>${esc(section.nameFa || 'بخش بدون نام')}</option>`).join('')
      : '<option value="">بدون بخش</option>';
    el.innerHTML = `${item.hidden ? '<span class="chip-hidden-badge">مخفی</span>' : ''}<span class="chip-thumb">${poster ? `<img src="${esc(poster)}" alt="" loading="lazy" decoding="async">` : '▶'}</span><input class="chip-title" value="${esc(item.title)}" aria-label="عنوان ویدیو" maxlength="160"><select class="move-select" aria-label="انتقال به بخش">${options}</select><span class="chip-actions">${item.blob && !item.demo ? '<button type="button" class="chip-btn" data-transcode>بهینه‌سازی</button>' : ''}<button type="button" class="chip-btn" data-hide>${item.hidden ? 'نمایش' : 'مخفی'}</button><button type="button" class="chip-btn chip-remove" title="حذف کامل فایل ویدیو">حذف</button></span>`;
    el.addEventListener('mousedown', event => { if (event.target.matches('input, select, button, textarea')) el.draggable = false; });
    el.addEventListener('mouseup', () => { el.draggable = true; });
    el.addEventListener('dragstart', event => { event.dataTransfer.setData('text/plain', item.key); event.dataTransfer.effectAllowed = 'move'; el.classList.add('is-dragging'); });
    el.addEventListener('dragend', () => { el.classList.remove('is-dragging'); document.querySelectorAll('.dropzone.drop-hover').forEach(zone => zone.classList.remove('drop-hover')); persistAllZoneOrders(); updateZoneMeta(); markDirty(); });
    return el;
  }

  function sectionBlock(section, index, own) {
    const block = document.createElement('section');
    block.className = 'section-block admin-panel'; block.dataset.sectionId = section.id;
    block.innerHTML = `<div class="section-edit">
      <label>نام بخش (فارسی)<input class="sec-name-fa" value="${esc(section.nameFa || '')}" placeholder="مثلاً موشن گرافیک" maxlength="80"></label>
      <label class="sec-desc-label">توضیحات بخش<textarea class="sec-desc" rows="2" maxlength="400" placeholder="توضیح کوتاه این بخش…">${esc(section.description || '')}</textarea></label>
      <div class="section-actions">
        <button type="button" class="button button--secondary button--small" data-sec-up aria-label="انتقال بخش به بالا" ${index === 0 ? 'disabled' : ''}>↑ انتقال به بالا</button>
        <button type="button" class="button button--secondary button--small" data-sec-down aria-label="انتقال بخش به پایین" ${index === sections().length - 1 ? 'disabled' : ''}>↓ انتقال به پایین</button>
        <button type="button" class="button button--danger button--small" data-sec-delete>حذف بخش</button>
        <button type="button" class="button button--secondary button--small" data-sec-upload>آپلود در این بخش</button>
        <span class="sec-count">${fa(own.length)} ویدیو</span>
      </div>
    </div>
    <div class="section-videos dropzone" data-section="${esc(section.id)}"></div>`;
    const zone = block.querySelector('.section-videos');
    if (own.length) own.forEach(item => zone.append(chip(item)));
    else zone.innerHTML = '<p class="zone-hint">ویدیوها را اینجا بکشید…</p>';
    return block;
  }

  // Structured CV list editors (skills/languages pairs, generic
  // title rows, experience cards). Typing updates state in place;
  // editors only re-render on add/remove/load (never while typing).
  const PROF_EDITORS = {
    'prof-skills': { key: 'skills', type: 'pair', levelSelect: true },
    'prof-languages': { key: 'languages', type: 'pair' },
    'prof-education': { key: 'education', type: 'rows', fields: ['degree', 'org', 'period'] },
    'prof-courses': { key: 'courses', type: 'rows', fields: ['title', 'meta'] },
    'prof-projects': { key: 'projects', type: 'rows', fields: ['title', 'meta'] },
    'prof-experiences': { key: 'experiences', type: 'experience' }
  };
  const PROF_PLACEHOLDERS = { degree: 'مدرک / رشته', org: 'مرکز / سازمان', period: 'بازه زمانی', title: 'عنوان', meta: 'توضیح کوتاه', name: 'نام' };
  const SKILL_LEVELS = ['', 'مقدماتی', 'متوسط', 'پیشرفته', 'حرفه‌ای'];
  function profileArr(key) {
    if (!state.settings.profile || typeof state.settings.profile !== 'object') state.settings.profile = {};
    if (!Array.isArray(state.settings.profile[key])) state.settings.profile[key] = [];
    return state.settings.profile[key];
  }
  function renderProfEditor(id) {
    const cfg = PROF_EDITORS[id], box = document.getElementById(id);
    if (!cfg || !box) return;
    const items = profileArr(cfg.key);
    if (!items.length) { box.innerHTML = '<p class="prof-empty">هنوز موردی ثبت نشده است؛ با دکمهٔ زیر اضافه کنید.</p>'; return; }
    if (cfg.type === 'pair') {
      box.innerHTML = items.map((item, i) => {
        const level = cfg.levelSelect
          ? `<select class="pair-level" data-idx="${i}" data-field="level" aria-label="سطح">${SKILL_LEVELS.concat(SKILL_LEVELS.includes(item.level || '') ? [] : [item.level || '']).map(level => `<option value="${esc(level)}" ${(item.level || '') === level ? 'selected' : ''}>${level || 'بدون سطح'}</option>`).join('')}</select>`
          : `<input class="pair-level" data-idx="${i}" data-field="level" value="${esc(item.level || '')}" placeholder="سطح (مثلاً بالاتر از متوسط)" maxlength="60">`;
        return `<div class="pair-row"><input class="pair-name" data-idx="${i}" data-field="name" value="${esc(item.name || '')}" placeholder="نام" maxlength="80" dir="auto">${level}<button type="button" class="button button--danger button--small prof-remove" data-idx="${i}">حذف</button></div>`;
      }).join('');
    } else if (cfg.type === 'rows') {
      box.innerHTML = items.map((item, i) => `<div class="pair-row">${cfg.fields.map(field => `<input class="row-input" data-idx="${i}" data-field="${field}" value="${esc(item[field] || '')}" placeholder="${PROF_PLACEHOLDERS[field] || field}" maxlength="160">`).join('')}<button type="button" class="button button--danger button--small prof-remove" data-idx="${i}">حذف</button></div>`).join('');
    } else {
      box.innerHTML = items.map((item, i) => `<div class="exp-card"><div class="pair-row exp-head"><input class="row-input" data-idx="${i}" data-field="role" value="${esc(item.role || '')}" placeholder="عنوان شغلی" maxlength="160"><button type="button" class="button button--danger button--small prof-remove" data-idx="${i}">حذف</button></div><div class="pair-row"><input class="row-input" data-idx="${i}" data-field="org" value="${esc(item.org || '')}" placeholder="شرکت / سازمان" maxlength="160"><input class="row-input" data-idx="${i}" data-field="period" value="${esc(item.period || '')}" placeholder="بازه زمانی" maxlength="80"></div><textarea class="exp-bullets" data-idx="${i}" data-field="bullets" rows="3" placeholder="شرح وظایف و دستاوردها — هر مورد در یک خط">${esc((item.bullets || []).join('\n'))}</textarea></div>`).join('');
    }
  }
  function renderProfileEditors() {
    for (const id of Object.keys(PROF_EDITORS)) {
      const box = document.getElementById(id);
      if (!box || box.contains(document.activeElement)) continue; // never steal focus while typing
      renderProfEditor(id);
    }
  }
  const THEME_FIELDS = [['accent', 'theme-accent'], ['accent2', 'theme-accent2'], ['background', 'theme-background'], ['surface', 'theme-surface'], ['text', 'theme-text']];
  const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  const expandHex = value => value.length === 4 ? '#' + value.slice(1).split('').map(ch => ch + ch).join('') : value;
  function renderThemeSettings() {
    const theme = { ...(C.DEFAULT_THEME || {}), ...((state.settings || {}).theme || {}) };
    for (const [key, id] of THEME_FIELDS) {
      const color = document.getElementById(id), text = document.getElementById(id + '-text');
      const value = String(theme[key] || '');
      if (color && document.activeElement !== color && HEX_COLOR.test(value)) color.value = expandHex(value);
      if (text && document.activeElement !== text) text.value = value;
    }
    applyAdminTheme();
  }
  const PROFILE_FIELDS = [['profile-name', 'name'], ['profile-job', 'jobTitle'], ['profile-about', 'about'], ['profile-location', 'location'], ['profile-email', 'email'], ['profile-phone', 'phone'], ['profile-instagram', 'instagram'], ['profile-linkedin', 'linkedin'], ['profile-telegram', 'telegram'], ['profile-website', 'website'], ['profile-fulltext', 'fullResumeText'], ['profile-fullurl', 'fullResumeUrl']];
  function renderProfileSettings() {
    const profile = (state.settings && state.settings.profile) || {};
    for (const [id, key] of PROFILE_FIELDS) {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = profile[key] || '';
    }
    for (const [id, key] of [['profile-softskills', 'softSkills'], ['profile-achievements', 'achievements']]) {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = (Array.isArray(profile[key]) ? profile[key] : []).join('\n');
    }
    renderProfileEditors();
    const preview = $('#profile-preview'), removeImg = $('#profile-remove-img');
    const image = state.settings.brandImage || '';
    if (preview) { preview.src = image; preview.hidden = !image; }
    if (removeImg) removeImg.hidden = !image;
    const cvSize = document.getElementById('profile-cvsize');
    if (cvSize && document.activeElement !== cvSize) cvSize.value = state.settings.cvTextSize || 'md';
    renderCvPreview();
  }
  function renderCvPreview() {
    const preview = document.getElementById('cv-preview');
    if (!preview || preview.contains(document.activeElement)) return;
    const profile = (state.settings && state.settings.profile) || {};
    preview.className = 'profile-sidebar cv-preview ' + ({ sm: 'cv-sm', lg: 'cv-lg' }[state.settings.cvTextSize] || 'cv-md');
    const profileHref = (kind, value) => {
      const text = C.safe(value);
      if (!text) return '';
      if (/^https?:\/\//i.test(text)) return text;
      if (kind === 'instagram') return `https://instagram.com/${text.replace(/^@/, '')}`;
      if (kind === 'linkedin') return `https://www.linkedin.com/in/${text.replace(/^\//, '')}`;
      if (kind === 'telegram') return `https://t.me/${text.replace(/^@/, '')}`;
      if (kind === 'website') return `https://${text}`;
      return '';
    };
    const name = C.safe(profile.name), job = C.safe(profile.jobTitle), about = C.safe(profile.about);
    const contacts = [];
    const email = C.safe(profile.email);
    if (email) contacts.push({ key: 'email', label: 'ایمیل', href: `mailto:${email}`, text: email, ltr: true, external: false });
    for (const [kind, label] of [['instagram', 'اینستاگرام'], ['linkedin', 'لینکدین'], ['telegram', 'تلگرام'], ['website', 'وب‌سایت']]) {
      const href = profileHref(kind, profile[kind]);
      if (href) contacts.push({ key: kind, label, href, text: C.safe(profile[kind]), ltr: true, external: true });
    }
    const phone = C.safe(profile.phone);
    if (phone) contacts.push({ key: 'phone', label: 'موبایل', href: `tel:${phone.replace(/[\s-]/g, '')}`, text: phone, ltr: true, external: false });
    const location = C.safe(profile.location);
    if (location) contacts.push({ key: 'location', label: 'مکان', href: '', text: location });
    const skills = (Array.isArray(profile.skills) ? profile.skills : []).filter(skill => skill && C.safe(skill.name));
    const languages = (Array.isArray(profile.languages) ? profile.languages : []).filter(lang => lang && C.safe(lang.name));
    const softSkills = (Array.isArray(profile.softSkills) ? profile.softSkills : []).map(C.safe).filter(Boolean);
    const achievements = (Array.isArray(profile.achievements) ? profile.achievements : []).map(C.safe).filter(Boolean);
    const experiences = (Array.isArray(profile.experiences) ? profile.experiences : []).filter(exp => exp && (C.safe(exp.role) || C.safe(exp.org)));
    const education = (Array.isArray(profile.education) ? profile.education : []).filter(edu => edu && (C.safe(edu.degree) || C.safe(edu.org)));
    const courses = (Array.isArray(profile.courses) ? profile.courses : []).filter(course => course && C.safe(course.title));
    const projects = (Array.isArray(profile.projects) ? profile.projects : []).filter(project => project && C.safe(project.title));
    const avatar = C.safe(state.settings.brandImage);
    const ed = (attrs) => `contenteditable="true" ${attrs}`;
    const sec = (title, body) => body ? `<div class="profile-sec"><h3>${title}</h3>${body}</div>` : '';
    const lines = (items, key) => `<ul class="cv-checks">${items.map((item, i) => `<li ${ed(`data-edit-list="${key}" data-idx="${i}" data-field="text"`)}>${C.esc(item)}</li>`).join('')}</ul>`;
    preview.innerHTML = `${avatar ? `<img class="profile-avatar" src="${C.esc(avatar)}" alt="">` : ''}`
      + `<h2 class="profile-name" ${ed('data-edit="name"')}>${C.esc(name)}</h2>`
      + `${job ? `<p class="profile-job" ${ed('data-edit="jobTitle"')}>${C.esc(job)}</p>` : ''}`
      + `${about ? `<p class="profile-about" ${ed('data-edit="about" data-multiline="true"')}>${C.esc(about)}</p>` : ''}`
      + `${skills.length ? `<div class="profile-skills">${skills.map((skill, i) => { const level = C.safe(skill.level); const pct = /پیشرفته|حرفه/.test(level) ? 100 : /متوسط/.test(level) ? 65 : /مقدماتی/.test(level) ? 35 : level ? 50 : 0; return `<div class="skill-row"><div class="skill-row-head"><span class="skill-name" dir="ltr" ${ed(`data-edit-list="skills" data-idx="${i}" data-field="name"`)}>${C.esc(skill.name)}</span><span class="skill-level" ${ed(`data-edit-list="skills" data-idx="${i}" data-field="level"`)}>${C.esc(level)}</span></div>${level ? `<div class="skill-bar"><i style="width:${pct}%"></i></div>` : ''}</div>`; }).join('')}</div>` : ''}`
      + `${contacts.length ? `<ul class="profile-contacts">${contacts.map(contact => `<li><span>${C.esc(contact.label)}</span>${contact.href ? `<a href="${C.esc(contact.href)}"${contact.external ? ' target="_blank" rel="noopener"' : ''}${contact.ltr ? ' dir="ltr"' : ''} ${ed(`data-edit="${contact.key}"`)}>${C.esc(contact.text)}</a>` : `<span class="profile-contact-text" ${ed(`data-edit="${contact.key}"`)}>${C.esc(contact.text)}</span>`}</li>`).join('')}</ul>` : ''}`
      + sec('دستاوردها', achievements.length ? lines(achievements, 'achievements') : '')
      + sec('زبان‌ها', languages.length ? `<ul class="cv-lines">${languages.map((lang, i) => `<li><span ${ed(`data-edit-list="languages" data-idx="${i}" data-field="name"`)}>${C.esc(lang.name)}</span><small ${ed(`data-edit-list="languages" data-idx="${i}" data-field="level"`)}>${C.esc(lang.level || '')}</small></li>`).join('')}</ul>` : '')
      + sec('سوابق کاری', experiences.map((exp, i) => `<div class="cv-item"><div class="cv-item-title" ${ed(`data-edit-list="experiences" data-idx="${i}" data-field="role"`)}>${C.esc(exp.role || '')}</div>${[C.safe(exp.org), C.safe(exp.period)].filter(Boolean).length ? `<div class="cv-item-meta">${C.esc([C.safe(exp.org), C.safe(exp.period)].filter(Boolean).join(' · '))}</div>` : ''}${Array.isArray(exp.bullets) && exp.bullets.map(C.safe).filter(Boolean).length ? `<ul class="cv-bullets">${exp.bullets.map(C.safe).filter(Boolean).map((bullet, j) => `<li ${ed(`data-edit-list="experiences" data-idx="${i}" data-field="bullets" data-bullet="${j}" data-multiline="true"`)}>${C.esc(bullet)}</li>`).join('')}</ul>` : ''}</div>`).join(''))
      + sec('تحصیلات', education.map((edu, i) => `<div class="cv-item"><div class="cv-item-title" ${ed(`data-edit-list="education" data-idx="${i}" data-field="degree"`)}>${C.esc(edu.degree || '')}</div>${[C.safe(edu.org), C.safe(edu.period)].filter(Boolean).length ? `<div class="cv-item-meta">${C.esc([C.safe(edu.org), C.safe(edu.period)].filter(Boolean).join(' · '))}</div>` : ''}</div>`).join(''))
      + sec('دوره‌های آموزشی', courses.map((course, i) => `<div class="cv-item"><div class="cv-item-title" ${ed(`data-edit-list="courses" data-idx="${i}" data-field="title"`)}>${C.esc(course.title || '')}</div>${C.safe(course.meta) ? `<div class="cv-item-meta">${C.esc(course.meta)}</div>` : ''}</div>`).join(''))
      + sec('پروژه‌ها و تجربیات', projects.map((project, i) => `<div class="cv-item"><div class="cv-item-title" ${ed(`data-edit-list="projects" data-idx="${i}" data-field="title"`)}>${C.esc(project.title || '')}</div>${C.safe(project.meta) ? `<div class="cv-item-meta">${C.esc(project.meta)}</div>` : ''}</div>`).join(''))
      + sec('مهارت‌های تکمیلی', softSkills.length ? lines(softSkills, 'softSkills') : '')
      + (C.safe(profile.fullResumeUrl) ? `<a class="profile-full" href="${C.esc(profile.fullResumeUrl)}" ${ed('data-edit="fullResumeText"')}>${C.esc(C.safe(profile.fullResumeText) || 'مشاهده رزومه کامل')} ↗</a>` : '');
  }
  function renderPlayerSettings() {
    const settings = state.settings || {};
    const columns = $('#set-columns');
    if (document.activeElement !== columns) columns.value = String(settings.columns || 5);
    $('#set-autoplay').checked = !!settings.autoplay;
    $('#set-loop').checked = !!settings.loop;
    $('#set-muted').checked = !!settings.muted;
    document.documentElement.style.setProperty('--admin-cols', String(settings.columns || 5));
    const titleInput = $('#set-title');
    if (titleInput && document.activeElement !== titleInput) titleInput.value = settings.siteTitle || '';
  }
  function render() {
    refreshItems();
    const list = visibleItems();
    const secs = sections();
    const poolItems = list.filter(item => !secs.some(section => section.id === item.sectionId));
    const pool = $('#pool');
    pool.replaceChildren(...poolItems.map(chip));
    $('#pool-empty').hidden = poolItems.length > 0;
    $('#inventory-status').textContent = `${fa(inventory.filter(C.isVideo).length)} ویدیو در فضای ذخیره‌سازی${demo ? ' · پیش‌نمایش محلی' : ''}`;
    const wrap = $('#sections');
    wrap.replaceChildren();
    secs.forEach((section, index) => wrap.append(sectionBlock(section, index, list.filter(item => item.sectionId === section.id))));
    renderPlayerSettings(); renderProfileSettings(); renderThemeSettings();
  }

  // Move a chip visually into its new zone right away (no re-render,
  // no network): the dragged element itself lands in the section.
  function updateZoneMeta() {
    document.querySelectorAll('.section-block').forEach(block => {
      const zone = block.querySelector('.section-videos');
      const count = zone ? zone.querySelectorAll('.video-chip').length : 0;
      const countEl = block.querySelector('.sec-count');
      if (countEl) countEl.textContent = `${fa(count)} ویدیو`;
      if (zone && !count && !zone.querySelector('.zone-hint')) zone.innerHTML = '<p class="zone-hint">ویدیوها را اینجا بکشید…</p>';
    });
    $('#pool-empty').hidden = document.querySelectorAll('#pool .video-chip').length > 0;
  }
  // Persist section assignment + manual sequence from the live DOM
  // order of every dropzone (filled by drag&drop reordering).
  function persistZoneOrder(zone) {
    if (!zone) return;
    const sectionId = zone.dataset.section || null;
    zone.querySelectorAll('.video-chip').forEach((chipEl, index) => {
      const key = chipEl.dataset.key;
      if (!key) return;
      state.items[key] = { ...(state.items[key] || {}), sectionId, order: (index + 1) * 10 };
    });
  }
  function persistAllZoneOrders() { document.querySelectorAll('.dropzone').forEach(persistZoneOrder); }
  function chipAfterInZone(zone, x, y, dragging) {
    for (const chipEl of zone.querySelectorAll('.video-chip')) {
      if (chipEl === dragging) continue;
      const rect = chipEl.getBoundingClientRect();
      if (y > rect.bottom) continue;
      if (y < rect.top) return chipEl;
      if (x > rect.left + rect.width / 2) return chipEl;
    }
    return null;
  }
  function moveChipDom(key, sectionId) {
    const chipEl = document.querySelector(`#admin-workspace .video-chip[data-key="${CSS.escape(key)}"]`);
    const zone = sectionId
      ? document.querySelector(`.section-videos[data-section="${CSS.escape(sectionId)}"]`)
      : $('#pool');
    if (!chipEl || !zone) return false;
    zone.querySelector('.zone-hint')?.remove();
    zone.append(chipEl);
    const select = chipEl.querySelector('.move-select');
    if (select) select.value = sectionId || '';
    chipEl.classList.remove('chip-arrived'); void chipEl.offsetWidth; chipEl.classList.add('chip-arrived');
    return true;
  }
  function autoAssignSectionId(key) {
    if (!sections().length) return null;
    const item = items.find(value => value.key === key);
    if (!item) return null;
    const seeded = C.seedInitialSections([{ ...item, sectionId: null, hidden: false }], sections(), { ...state.settings, layoutVersion: 2 });
    return seeded.items[0]?.sectionId || null;
  }
  function moveToDraft(key, sectionId) {
    const chipEl = document.querySelector(`.video-chip[data-key="${CSS.escape(key)}"]`);
    let target = sectionId || null;
    if (!target) {
      // No video may stay section-less: dropping on the pool places
      // it into a section automatically (use «مخفی» to hide instead).
      target = autoAssignSectionId(key);
      if (target) toast('ویدیو داخل یک بخش قرار گرفت.');
    }
    const sourceZone = chipEl?.closest('.dropzone') || null;
    state.items[key] = { ...(state.items[key] || {}), sectionId: target, hidden: false };
    const zone = target ? document.querySelector(`.section-videos[data-section="${CSS.escape(target)}"]`) : $('#pool');
    if (chipEl && zone) {
      zone.querySelector('.zone-hint')?.remove();
      zone.append(chipEl);
      chipEl.classList.remove('is-hidden');
      chipEl.querySelector('.chip-hidden-badge')?.remove();
      const select = chipEl.querySelector('.move-select');
      if (select) select.value = target || '';
    } else render();
    if (zone) persistZoneOrder(zone);
    if (sourceZone && sourceZone !== zone) persistZoneOrder(sourceZone);
    updateZoneMeta();
    markDirty();
  }

  function addSection() {
    const id = C.uniqueId();
    state.sections = [...sections(), { id, nameFa: 'بخش جدید', nameEn: '', description: '' }];
    render(); markDirty();
    const input = document.querySelector(`.section-block[data-section-id="${id}"] .sec-name-fa`);
    if (input) { input.focus(); input.select(); }
  }
  function moveSection(id, direction) {
    const index = state.sections.findIndex(section => section.id === id), target = index + direction;
    if (index < 0 || target < 0 || target >= state.sections.length) return;
    [state.sections[index], state.sections[target]] = [state.sections[target], state.sections[index]];
    render(); markDirty();
  }
  function deleteSection(id) {
    const section = sections().find(value => value.id === id);
    if (!section || !confirm(`بخش «${section.nameFa || ''}» حذف شود؟ ویدیوهای داخل آن حذف نمی‌شوند و بدون بخش می‌شوند.`)) return;
    state.sections = state.sections.filter(value => value.id !== id);
    for (const key of Object.keys(state.items || {})) if (state.items[key]?.sectionId === id) state.items[key] = { ...state.items[key], sectionId: null };
    applySeedToDraft();
    render(); markDirty();
    toast('بخش حذف شد؛ برای اعمال روی سایت ذخیره کنید.');
  }
  function toggleHide(key) {
    const item = items.find(value => value.key === key);
    if (!item) return;
    state.items[key] = { ...(state.items[key] || {}), hidden: !item.hidden };
    render(); markDirty();
    toast(item.hidden ? 'ویدیو دوباره نمایش داده می‌شود؛ برای اعمال ذخیره کنید.' : 'ویدیو از صفحهٔ اصلی مخفی شد؛ برای اعمال ذخیره کنید.');
  }
  async function deleteVideo(key) {
    const item = items.find(value => value.key === key);
    if (!item || !confirm(`«${item.title}» برای همیشه حذف شود؟ این کار قابل بازگشت نیست.`)) return;
    try {
      if (item.blob && !item.demo) await D.deleteBlob(key);
      inventory = inventory.filter(value => C.keyOf(value) !== key);
      delete state.items[key];
      render(); markDirty();
      toast('ویدیو حذف شد؛ برای نهایی شدن روی دکمه ذخیره بزنید.');
    } catch (error) { toastError(error); }
  }
  async function transcodeOne(key, button) {
    if (button) { button.disabled = true; button.textContent = 'در حال بهینه‌سازی…'; }
    try { const result = await D.transcodeBlob(key); toast(result.skipped ? 'این ویدیو از قبل سازگار بود.' : 'ویدیو بهینه‌سازی شد؛ حالا در همه مرورگرها پخش می‌شود.'); }
    catch (error) { toastError(error); }
    finally { if (button) { button.disabled = false; button.textContent = 'بهینه‌سازی'; } }
  }
  async function transcodeAll() {
    const targets = items.filter(item => item.blob && !item.demo && !item.removed);
    if (!targets.length) return toast('ویدیویی برای بهینه‌سازی پیدا نشد.');
    const btn = $('#transcode-all'); btn.disabled = true;
    const statusEl = $('#inventory-status'); let done = 0, skipped = 0, failedCount = 0;
    for (let i = 0; i < targets.length; i++) {
      statusEl.textContent = `در حال بهینه‌سازی ${fa(i + 1)} از ${fa(targets.length)}…`;
      try { const result = await D.transcodeBlob(targets[i].key); if (result.skipped) skipped++; else done++; }
      catch { failedCount++; }
    }
    btn.disabled = false; render();
    toast(`بهینه‌سازی تمام شد: ${fa(done)} تبدیل، ${fa(skipped)} از قبل سازگار${failedCount ? `، ${fa(failedCount)} ناموفق` : ''}.`);
  }

  async function uploadFile(file, poster = false, progress) {
    if (!window.GalleryBlobUpload) throw new Error('ماژول آپلود آماده نیست؛ صفحه را تازه کنید.');
    if (file.size > (poster ? 10 : 1024) * 1024 * 1024) throw new Error(poster ? 'حجم تصویر نباید بیشتر از ۱۰ مگابایت باشد.' : 'حجم ویدیو نباید بیشتر از یک گیگابایت باشد.');
    const current = D.session();
    if (!D.isOwner(current)) throw new Error('ابتدا وارد حساب مدیریت شوید.');
    const clean = file.name.normalize('NFKC').replace(/[^\p{L}\p{N}._-]/gu, '-').replace(/-+/g, '-').slice(0, 120) || (poster ? 'poster.jpg' : 'video.mp4');
    const pathname = `gallery/${poster ? 'posters' : 'videos'}/${clean}`;
    return window.GalleryBlobUpload(pathname, file, { access: 'public', handleUploadUrl: '/api/gallery', multipart: !poster && file.size > 20 * 1024 * 1024, headers: { Authorization: `Bearer ${current.token}` }, contentType: file.type || undefined, onUploadProgress: value => { if (progress) progress(value.percentage || 0); } });
  }
  function openUpload(sectionId = null) {
    const targetSection = sectionId ? sections().find(section => section.id === sectionId) : null;
    const hint = targetSection
      ? `ویدیو مستقیم داخل بخش «${esc(targetSection.nameFa || 'بدون نام')}» قرار می‌گیرد. در پایان «ذخیره و اعمال» را بزنید تا در سایت نمایش داده شود.`
      : 'ویدیو بعد از آپلود خودکار داخل یک بخش قرار می‌گیرد؛ می‌توانید آن را با کشیدن به بخش دیگری منتقل کنید و در پایان «ذخیره و اعمال» را بزنید.';
    modal(targetSection ? 'آپلود ویدیو در بخش' : 'آپلود ویدیو', `<form id="upload-form" class="editor-form"><label>فایل ویدیو<input name="video" type="file" accept="video/*,.mp4,.mov,.webm,.m4v,.mkv" required></label><label>عنوان (اختیاری)<input name="title" maxlength="160" placeholder="عنوان دلخواه"></label><p class="editor-hint">${hint}</p><progress id="upload-progress" class="upload-progress" value="0" max="100" hidden></progress><p id="editor-error" class="form-error" hidden></p><div class="editor-actions"><button type="button" class="button button--secondary" data-cancel>انصراف</button><button type="submit" class="button button--primary">آپلود</button></div></form>`);
    $('#upload-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget, file = form.elements.video.files[0];
      if (!file) return;
      const submit = form.querySelector('[type=submit]'); submit.disabled = true;
      try {
        const result = await uploadFile(file, false, progress => { const bar = $('#upload-progress'); if (bar) { bar.hidden = false; bar.value = progress; } });
        const key = result.pathname || result.url;
        inventory = [{ key, pathname: key, url: result.url, contentType: file.type, uploadedAt: new Date().toISOString(), size: file.size }, ...inventory.filter(value => C.keyOf(value) !== key)];
        state.items[key] = { title: form.elements.title.value.trim() || C.titleFromPath(file.name), src: result.url, pathname: key, manual: true, blob: true, uploadedAt: new Date().toISOString(), hidden: false, removed: false, sectionId: targetSection ? targetSection.id : null };
        applySeedToDraft();
        render(); markDirty(); close();
        toast('ویدیو آپلود شد؛ آن را به یک بخش بکشید و ذخیره کنید.');
        D.transcodeBlob(key).then(result2 => toast(result2.skipped ? 'ویدیو آپلود شد (از قبل سازگار بود).' : 'ویدیو آپلود و بهینه‌سازی شد.')).catch(() => toast('ویدیو آپلود شد اما بهینه‌سازی خودکار ناموفق بود؛ از دکمه بهینه‌سازی استفاده کنید.'));
      } catch (error) { setError($('#editor-error'), error); }
      finally { submit.disabled = false; }
    });
  }

  async function load() {
    if (!D.isOwner()) return;
    $('#login-panel').hidden = true; workspace.hidden = false; $('#logout').hidden = false; $('#admin-status').hidden = false;
    const [saved, result] = await Promise.allSettled([D.loadState(), D.inventory()]);
    serverState = saved.status === 'fulfilled' ? saved.value : C.normalizeState();
    if (result.status === 'fulfilled') { inventory = result.value.videos; demo = !!result.value.demo; }
    else $('#inventory-status').textContent = 'فهرست ویدیوها در دسترس نیست؛ دوباره وارد شوید.';
    state = clone(serverState);
    applySeedToDraft();
    savedJson = JSON.stringify(state);
    loaded = true; render(); markDirty();
  }

  $('#login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('[type=submit]'); button.disabled = true; $('#login-error').hidden = true;
    try { await D.login($('#login-username').value.trim(), $('#login-password').value); await load(); }
    catch (error) { setError($('#login-error'), error); }
    finally { button.disabled = false; }
  });
  $('#logout').addEventListener('click', () => { D.logout(); $('#login-panel').hidden = false; workspace.hidden = true; $('#logout').hidden = true; $('#admin-status').hidden = true; $('#login-password').value = ''; loaded = false; });
  $('#admin-search').addEventListener('input', event => { query = event.target.value.trim(); render(); });
  $('#add-section').addEventListener('click', addSection);
  $('#add-video').addEventListener('click', () => openUpload());
  $('#transcode-all').addEventListener('click', transcodeAll);
  $('#save-btn').addEventListener('click', saveNow);
  $('#discard-btn').addEventListener('click', discardChanges);
  for (const [id, key] of PROFILE_FIELDS) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => { state.settings.profile = { ...(state.settings.profile || {}), [key]: el.value }; markDirty(); renderCvPreview(); });
  }
  for (const [id, key] of [['profile-softskills', 'softSkills'], ['profile-achievements', 'achievements']]) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => { state.settings.profile = { ...(state.settings.profile || {}), [key]: el.value.split('\n').map(value => value.trim()).filter(Boolean) }; markDirty(); renderCvPreview(); });
  }
  for (const [id, cfg] of Object.entries(PROF_EDITORS)) {
    const box = document.getElementById(id);
    if (!box) continue;
    box.addEventListener('input', event => {
      const field = event.target.dataset.field, idx = Number(event.target.dataset.idx);
      if (!field || Number.isNaN(idx)) return;
      const item = profileArr(cfg.key)[idx];
      if (!item) return;
      if (field === 'bullets') item.bullets = event.target.value.split('\n').map(value => value.trim()).filter(Boolean);
      else item[field] = event.target.value;
      markDirty(); renderCvPreview();
    });
    box.addEventListener('click', event => {
      const btn = event.target.closest('.prof-remove');
      if (!btn) return;
      profileArr(cfg.key).splice(Number(btn.dataset.idx), 1);
      renderProfEditor(id); markDirty(); renderCvPreview();
    });
  }
  $('#profile-panel')?.addEventListener('click', event => {
    const btn = event.target.closest('[data-prof-add]');
    if (!btn) return;
    const blanks = { skills: { name: '', level: '' }, languages: { name: '', level: '' }, experience: { role: '', org: '', period: '', bullets: [] }, education: { degree: '', org: '', period: '' }, courses: { title: '', meta: '' }, projects: { title: '', meta: '' } };
    const keyOfKind = { skills: 'skills', languages: 'languages', experience: 'experiences', education: 'education', courses: 'courses', projects: 'projects' };
    const idOfKind = { skills: 'prof-skills', languages: 'prof-languages', experience: 'prof-experiences', education: 'prof-education', courses: 'prof-courses', projects: 'prof-projects' };
    const kind = btn.dataset.profAdd, key = keyOfKind[kind];
    if (!key || !blanks[kind]) return;
    profileArr(key).push({ ...blanks[kind] });
    renderProfEditor(idOfKind[kind]); markDirty(); renderCvPreview();
    const box = document.getElementById(idOfKind[kind]);
    box?.querySelectorAll(`[data-idx="${profileArr(key).length - 1}"]`)[0]?.focus();
  });
  const previewEl = document.getElementById('cv-preview');
  previewEl?.addEventListener('click', event => { if (event.target.closest('a')) event.preventDefault(); });
  previewEl?.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    const el = event.target.closest('[contenteditable]');
    if (el && !el.hasAttribute('data-multiline')) { event.preventDefault(); el.blur(); }
  });
  previewEl?.addEventListener('input', event => {
    const el = event.target.closest('[data-edit], [data-edit-list]');
    if (!el) return;
    const text = el.innerText.replace(/\u00a0/g, ' ').trim();
    if (el.dataset.edit) {
      const key = el.dataset.edit;
      state.settings.profile = { ...(state.settings.profile || {}), [key]: text };
      const idByKey = { name: 'profile-name', jobTitle: 'profile-job', about: 'profile-about', email: 'profile-email', phone: 'profile-phone', location: 'profile-location', instagram: 'profile-instagram', linkedin: 'profile-linkedin', telegram: 'profile-telegram', website: 'profile-website', fullResumeText: 'profile-fulltext' };
      const input = idByKey[key] ? document.getElementById(idByKey[key]) : null;
      if (input && document.activeElement !== input) input.value = text;
    } else {
      const list = profileArr(el.dataset.editList), idx = Number(el.dataset.idx), field = el.dataset.field;
      if (Number.isNaN(idx) || !list[idx]) return;
      if (field === 'text') list[idx] = text;
      else if (field === 'bullets') { if (!Array.isArray(list[idx].bullets)) list[idx].bullets = []; list[idx].bullets[Number(el.dataset.bullet)] = text; }
      else list[idx][field] = text;
      const taId = { achievements: 'profile-achievements', softSkills: 'profile-softskills' }[el.dataset.editList];
      const textarea = taId ? document.getElementById(taId) : null;
      if (textarea && document.activeElement !== textarea) textarea.value = list.map(C.safe).filter(Boolean).join('\n');
    }
    markDirty();
  });
  function applyAdminTheme() {
    const theme = { ...(C.DEFAULT_THEME || {}), ...((state.settings || {}).theme || {}) };
    const valid = value => HEX_COLOR.test(String(value || ''));
    const root = document.documentElement.style;
    if (valid(theme.background)) root.setProperty('--bg', theme.background);
    if (valid(theme.surface)) root.setProperty('--panel', theme.surface);
    if (valid(theme.text)) root.setProperty('--text', theme.text);
    if (valid(theme.accent)) root.setProperty('--purple', theme.accent);
    if (valid(theme.accent2)) root.setProperty('--pink', theme.accent2);
    if (valid(theme.accent) && valid(theme.accent2)) root.setProperty('--gradient', `linear-gradient(105deg, ${theme.accent} 0%, ${theme.accent2} 57%, ${theme.accent2} 100%)`);
  }
  function setTheme(key, value) {
    if (!HEX_COLOR.test(value)) return;
    state.settings.theme = { ...((state.settings || {}).theme || {}), [key]: value.toLowerCase() };
    applyAdminTheme();
    markDirty();
  }
  for (const [key, id] of THEME_FIELDS) {
    const color = document.getElementById(id), text = document.getElementById(id + '-text');
    color?.addEventListener('input', () => { if (text && document.activeElement !== text) text.value = color.value; setTheme(key, color.value); });
    text?.addEventListener('input', () => { const value = text.value.trim(); if (HEX_COLOR.test(value)) { if (color) color.value = expandHex(value); setTheme(key, value); } });
  }
  $('#theme-reset')?.addEventListener('click', () => { state.settings.theme = { ...(C.DEFAULT_THEME || {}) }; renderThemeSettings(); markDirty(); toast('رنگ‌های پیش‌فرض انتخاب شدند؛ برای اعمال «ذخیره و اعمال» را بزنید.'); });
  $('#profile-cvsize')?.addEventListener('change', event => { state.settings.cvTextSize = event.target.value; renderCvPreview(); markDirty(); });
  $('#set-title')?.addEventListener('input', event => { state.settings.siteTitle = event.target.value.trim().slice(0, 120); markDirty(); });
  $('#profile-remove-img')?.addEventListener('click', () => { state.settings.brandImage = ''; renderProfileSettings(); markDirty(); });
  $('#profile-file')?.addEventListener('change', async event => {
    const file = event.target.files[0]; event.target.value = '';
    if (!file) return;
    try { const result = await uploadFile(file, true); state.settings.brandImage = result.url; renderProfileSettings(); markDirty(); toast('تصویر انتخاب شد؛ برای اعمال در سایت «ذخیره و اعمال» را بزنید.'); }
    catch (error) { toastError(error); }
  });

  workspace.addEventListener('input', event => {
    const target = event.target;
    if (!(target.classList.contains('sec-name-fa') || target.classList.contains('sec-desc'))) return;
    const block = target.closest('.section-block'), id = block?.dataset.sectionId;
    const section = sections().find(value => value.id === id);
    if (!section) return;
    section.nameFa = block.querySelector('.sec-name-fa').value;
    section.description = block.querySelector('.sec-desc').value;
    markDirty();
  });
  workspace.addEventListener('change', event => {
    const target = event.target;
    if (target.classList.contains('chip-title')) {
      const key = target.closest('.video-chip')?.dataset.key, value = target.value.trim();
      if (key && value) { state.items[key] = { ...(state.items[key] || {}), title: value }; markDirty(); }
      else if (key) render();
    } else if (target.classList.contains('move-select')) {
      const key = target.closest('.video-chip')?.dataset.key;
      if (key) moveToDraft(key, target.value || null);
    } else if (['set-columns', 'set-autoplay', 'set-loop', 'set-muted'].includes(target.id)) {
      state.settings = {
        ...state.settings,
        columns: Math.max(3, Math.min(6, Number($('#set-columns').value) || 5)),
        autoplay: $('#set-autoplay').checked,
        loop: $('#set-loop').checked,
        muted: $('#set-muted').checked
      };
      document.documentElement.style.setProperty('--admin-cols', String(state.settings.columns));
      markDirty();
    }
  });
  workspace.addEventListener('click', event => {
    const uploadButton = event.target.closest('[data-sec-upload]');
    if (uploadButton) { openUpload(uploadButton.closest('.section-block')?.dataset.sectionId || null); return; }
    const sectionButton = event.target.closest('[data-sec-up], [data-sec-down], [data-sec-delete]');
    if (sectionButton) {
      const id = sectionButton.closest('.section-block')?.dataset.sectionId;
      if (!id) return;
      if (sectionButton.hasAttribute('data-sec-delete')) deleteSection(id);
      else moveSection(id, sectionButton.hasAttribute('data-sec-up') ? -1 : 1);
      return;
    }
    const hideButton = event.target.closest('[data-hide]');
    if (hideButton) { const key = hideButton.closest('.video-chip')?.dataset.key; if (key) toggleHide(key); return; }
    const transcodeButton = event.target.closest('[data-transcode]');
    if (transcodeButton) { const key = transcodeButton.closest('.video-chip')?.dataset.key; if (key) transcodeOne(key, transcodeButton); return; }
    const removeButton = event.target.closest('.chip-remove');
    if (removeButton) { const key = removeButton.closest('.video-chip')?.dataset.key; if (key) deleteVideo(key); }
  });
  workspace.addEventListener('dragover', event => {
    const zone = event.target.closest('.dropzone');
    if (!zone) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    zone.classList.add('drop-hover');
    const dragging = document.querySelector('.video-chip.is-dragging');
    if (!dragging) return;
    zone.querySelector('.zone-hint')?.remove();
    const after = chipAfterInZone(zone, event.clientX, event.clientY, dragging);
    if (after) { if (dragging.nextElementSibling !== after) zone.insertBefore(dragging, after); }
    else if (zone.lastElementChild !== dragging) zone.append(dragging);
  });
  workspace.addEventListener('dragleave', event => {
    const zone = event.target.closest('.dropzone');
    if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove('drop-hover');
  });
  workspace.addEventListener('drop', event => {
    const zone = event.target.closest('.dropzone');
    if (!zone) return;
    event.preventDefault();
    zone.classList.remove('drop-hover');
    const key = event.dataTransfer?.getData('text/plain');
    if (!key) return;
    const chipEl = document.querySelector(`.video-chip[data-key="${CSS.escape(key)}"]`);
    const targetZone = (chipEl && chipEl.closest('.dropzone')) || zone;
    if (!targetZone.dataset.section) { moveToDraft(key, null); return; }
    if (chipEl && chipEl.parentElement !== targetZone) targetZone.append(chipEl);
    state.items[key] = { ...(state.items[key] || {}), sectionId: targetZone.dataset.section, hidden: false };
    chipEl?.classList.remove('is-hidden');
    chipEl?.querySelector('.chip-hidden-badge')?.remove();
    persistAllZoneOrders();
    updateZoneMeta();
    markDirty();
  });
  $('#dialog-close').addEventListener('click', close);
  dialog.addEventListener('click', event => { if (event.target === dialog || event.target.closest('[data-cancel]')) close(); });
  window.addEventListener('beforeunload', event => {
    if (loaded && isDirty) { event.preventDefault(); event.returnValue = ''; }
  });
  if (D.isOwner()) load();
})();
