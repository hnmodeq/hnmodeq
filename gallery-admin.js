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
    const focusedEl = document.activeElement;
    if (focusedEl && previewEl?.contains(focusedEl) && syncEditable(focusedEl.closest?.('[data-edit], [data-edit-list], [data-edit-extra], [data-edit-cert]') || (focusedEl.id === 'cv-fullurl' ? focusedEl : null))) markDirty();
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
    const tagList = Array.isArray(state.tags) ? state.tags : [];
    const effTagIds = new Set(C.effectiveTags(state, item).map(tag => tag.id));
    const tagsRow = tagList.length ? `<span class="chip-tags">${tagList.map(tag => `<button type="button" class="chip-tag${effTagIds.has(tag.id) ? ' is-on' : ''}" data-chip-tag="${esc(tag.id)}" style="--tag:${esc(tag.color)}" title="${esc(tag.title)}"><i></i>${esc(tag.title)}</button>`).join('')}</span>` : '';
    el.innerHTML = `${item.hidden ? '<span class="chip-hidden-badge">مخفی</span>' : ''}<span class="chip-thumb">${poster ? `<img src="${esc(poster)}" alt="" loading="lazy" decoding="async">` : '▶'}</span><input class="chip-title" value="${esc(item.title)}" aria-label="عنوان ویدیو" maxlength="160"><select class="move-select" aria-label="انتقال به بخش">${options}</select><span class="chip-actions">${item.blob && !item.demo ? '<button type="button" class="chip-btn" data-transcode>بهینه‌سازی</button>' : ''}<button type="button" class="chip-btn" data-hide>${item.hidden ? 'نمایش' : 'مخفی'}</button><button type="button" class="chip-btn chip-remove" title="حذف کامل فایل ویدیو">حذف</button></span>${tagsRow}`;
    el.addEventListener('mousedown', event => { if (event.target.matches('input, select, button, textarea')) el.draggable = false; });
    el.addEventListener('mouseup', () => { el.draggable = true; });
    el.addEventListener('dragstart', event => { event.dataTransfer.setData('text/plain', item.key); event.dataTransfer.effectAllowed = 'move'; el.classList.add('is-dragging'); });
    el.addEventListener('dragend', () => { el.classList.remove('is-dragging'); document.querySelectorAll('.dropzone.drop-hover').forEach(zone => zone.classList.remove('drop-hover')); persistAllZoneOrders(); updateZoneMeta(); markDirty(); });
    return el;
  }

  function sectionBlock(section, index, own) {
    const block = document.createElement('section');
    block.className = 'section-block admin-panel'; block.dataset.sectionId = section.id;
    const secTagsRow = `<div class="sec-tags"><span>تگ‌های این بخش:</span>${(section.tags || []).map(id => { const t = (state.tags || []).find(tag => tag.id === id); return t ? `<span class="sec-tag-pill" style="--tag:${esc(t.color)}"><i></i>${esc(t.title)}<button type="button" data-sec-tag-remove="${esc(id)}" data-sec-tag-remove-sec="${esc(section.id)}" aria-label="حذف تگ از بخش">×</button></span>` : ''; }).join('')}<select class="sec-tag-select" data-sec-tag-select="${esc(section.id)}" aria-label="الحاق تگ به بخش"><option value="">+ الحاق تگ به این بخش</option>${(state.tags || []).filter(tag => !(section.tags || []).includes(tag.id)).map(tag => `<option value="${esc(tag.id)}">${esc(tag.title)}</option>`).join('')}</select></div>`;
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
    ${secTagsRow}
    <div class="section-videos dropzone" data-section="${esc(section.id)}"></div>`;
    const zone = block.querySelector('.section-videos');
    if (own.length) own.forEach(item => zone.append(chip(item)));
    else zone.innerHTML = '<p class="zone-hint">ویدیوها را اینجا بکشید…</p>';
    return block;
  }

  function profileArr(key) {
    if (!state.settings.profile || typeof state.settings.profile !== 'object') state.settings.profile = {};
    if (!Array.isArray(state.settings.profile[key])) state.settings.profile[key] = [];
    return state.settings.profile[key];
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
    const gradPair = [['btnGradientFrom', 'btn-grad-from'], ['btnGradientTo', 'btn-grad-to']];
    for (const [key, id] of gradPair) {
      const color = document.getElementById(id), text = document.getElementById(id + '-text');
      const stored = String((state.settings || {})[key] || '');
      const fallback = key === 'btnGradientFrom' ? theme.accent : theme.accent2;
      const shown = HEX_COLOR.test(stored) ? stored : fallback;
      if (color && document.activeElement !== color && HEX_COLOR.test(shown)) color.value = expandHex(shown);
      if (text && document.activeElement !== text) text.value = stored;
    }
    applyAdminTheme();
  }
  function renderProfileSettings() { renderCvPreview(); }
  function renderCvPreview(force = false) {
    const preview = document.getElementById('cv-preview');
    if (!preview || (!force && preview.contains(document.activeElement))) return;
    const profile = (state.settings && state.settings.profile) || {};
    const cvSize = document.getElementById('profile-cvsize');
    if (cvSize && document.activeElement !== cvSize) cvSize.value = state.settings.cvTextSize || 'md';
    preview.className = 'profile-sidebar cv-preview ' + ({ sm: 'cv-sm', lg: 'cv-lg' }[state.settings.cvTextSize] || 'cv-md');
    preview.style.background = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(C.safe(state.settings.cvBackground)) ? C.safe(state.settings.cvBackground) : '';
    const cvbgInput = document.getElementById('profile-cvbg');
    if (cvbgInput && document.activeElement !== cvbgInput) cvbgInput.value = /^#[0-9a-fA-F]{6}$/.test(C.safe(state.settings.cvBackground)) ? state.settings.cvBackground : (/^#[0-9a-fA-F]{6}$/.test(C.safe((state.settings.theme || {}).surface)) ? state.settings.theme.surface : '#191925');
    const clampPx = (v, d, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : d; };
    const padNow = clampPx(state.settings.cvPadding, 20, 60), radNow = clampPx(state.settings.cvRadius, 16, 48);
    preview.style.setProperty('--cv-pad', `${padNow}px`);
    preview.style.setProperty('--cv-radius', `${radNow}px`);
    const cvPadInput = document.getElementById('profile-cvpad'), cvPadVal = document.getElementById('profile-cvpad-val');
    if (cvPadInput && document.activeElement !== cvPadInput) cvPadInput.value = padNow;
    if (cvPadVal) cvPadVal.textContent = `${padNow}px`;
    const cvRadInput = document.getElementById('profile-cvradius'), cvRadVal = document.getElementById('profile-cvradius-val');
    if (cvRadInput && document.activeElement !== cvRadInput) cvRadInput.value = radNow;
    if (cvRadVal) cvRadVal.textContent = `${radNow}px`;
    const ed = attrs => `contenteditable="true" ${attrs}`;
    const delBtn = (key, i) => `<button type="button" class="cv-del" data-remove-item="${key}" data-idx="${i}" title="حذف" aria-label="حذف">×</button>`;
    const addBtn = (key, label) => `<button type="button" class="cv-add-btn" data-add-item="${key}">+ ${label}</button>`;
    const hiddenSecs = new Set(Array.isArray(profile.hiddenSections) ? profile.hiddenSections : []);
    const eyeSvg = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="1.7"/></svg>';
    const eyeOffSvg = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 4l16 16M10 6.2A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17.2 17.2 0 0 1-2.6 3.2M6.4 8.2A17 17 0 0 0 2.5 12S6 18 12 18c1.2 0 2.3-.2 3.2-.7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
    const secToggle = key => { const off = hiddenSecs.has(key); return `<button type="button" class="sec-toggle${off ? ' is-off' : ''}" data-toggle-sec="${key}" title="${off ? 'نمایش این بخش در سایت' : 'مخفی کردن این بخش از سایت'}" aria-label="${off ? 'نمایش این بخش در سایت' : 'مخفی کردن این بخش از سایت'}">${off ? eyeOffSvg : eyeSvg}</button>`; };
    const secMoves = key => `<span class="sec-moves"><button type="button" data-move-sec="${key}" data-dir="-1" title="انتقال به بالا" aria-label="انتقال بخش به بالا">↑</button><button type="button" data-move-sec="${key}" data-dir="1" title="انتقال به پایین" aria-label="انتقال بخش به پایین">↓</button></span>`;
    const sec = (key, title, body) => `<div class="profile-sec${hiddenSecs.has(key) ? ' is-sec-hidden' : ''}"><h3>${title}${secToggle(key)}${secMoves(key)}</h3>${body}</div>`;
    const avatar = C.safe(state.settings.brandImage);
    const avatarHtml = `<div class="cv-avatar-wrap" title="برای تغییر عکس کلیک کنید">${avatar ? `<img class="profile-avatar" src="${C.esc(avatar)}" alt="">` : '<span class="cv-avatar-ph">افزودن عکس پروفایل</span>'}<span class="cv-avatar-hint">تغییر عکس</span>${avatar ? '<button type="button" class="cv-remove-avatar" data-cv-remove-avatar title="حذف عکس" aria-label="حذف عکس">×</button>' : ''}</div>`;
    const contactDefs = [['email', 'ایمیل'], ['instagram', 'اینستاگرام'], ['linkedin', 'لینکدین'], ['telegram', 'تلگرام'], ['website', 'وب‌سایت'], ['phone', 'موبایل'], ['location', 'مکان']];
    const hiddenContacts = new Set(Array.isArray(profile.hiddenContacts) ? profile.hiddenContacts : []);
    const extraContacts = Array.isArray(profile.extraContacts) ? profile.extraContacts : [];
    const contactsHtml = `<ul class="profile-contacts">${contactDefs.filter(([key]) => !hiddenContacts.has(key)).map(([key, label]) => `<li><button type="button" class="cv-del" data-hide-contact="${key}" title="حذف از نمایش در سایت" aria-label="حذف">×</button><span>${label}</span><span class="profile-contact-text" dir="auto" ${ed(`data-edit="${key}" data-ph="${label}"`)}>${C.esc(C.safe(profile[key]))}</span></li>`).join('')}${extraContacts.map((extra, i) => `<li><button type="button" class="cv-del" data-remove-extra="${i}" title="حذف" aria-label="حذف">×</button><span dir="auto" ${ed(`data-edit-extra="${i}" data-field="label" data-ph="عنوان"`)}>${C.esc(C.safe(extra && extra.label))}</span><span class="profile-contact-text" dir="auto" ${ed(`data-edit-extra="${i}" data-field="value" data-ph="مقدار"`)}>${C.esc(C.safe(extra && extra.value))}</span></li>`).join('')}</ul>` + `<button type="button" class="cv-add-btn" data-add-contact="1">+ افزودن اطلاعات تماس</button>`;
    const skills = Array.isArray(profile.skills) ? profile.skills : [];
    const skillPct = level => /پیشرفته|حرفه/.test(level) ? 100 : /متوسط/.test(level) ? 65 : /مقدماتی/.test(level) ? 35 : level ? 50 : 0;
    const skillsHtml = skills.map((skill, i) => {
      const level = C.safe(skill && skill.level);
      return `<div class="skill-row cv-item">${delBtn('skills', i)}<span class="cv-moves"><button type="button" data-move-skill="${i}" data-dir="-1" title="انتقال به بالا" aria-label="انتقال مهارت به بالا">↑</button><button type="button" data-move-skill="${i}" data-dir="1" title="انتقال به پایین" aria-label="انتقال مهارت به پایین">↓</button></span><div class="skill-row-head"><span class="skill-name" dir="ltr" ${ed(`data-edit-list="skills" data-idx="${i}" data-field="name" data-ph="نام نرم‌افزار"`)}>${C.esc(C.safe(skill && skill.name))}</span><span class="skill-level" ${ed(`data-edit-list="skills" data-idx="${i}" data-field="level" data-ph="سطح"`)}>${C.esc(level)}</span></div>${level ? `<div class="skill-bar"><i style="width:${skillPct(level)}%"></i></div>` : ''}</div>`;
    }).join('') + addBtn('skills', 'افزودن نرم‌افزار');
    const linesHtml = (key, label, ph) => {
      const items = Array.isArray(profile[key]) ? profile[key] : [];
      return `<ul class="cv-checks">${items.map((item, i) => `<li ${ed(`data-edit-list="${key}" data-idx="${i}" data-field="text" data-ph="${ph}"`)}>${C.esc(C.safe(item))}${delBtn(key, i)}</li>`).join('')}</ul>` + addBtn(key, label);
    };
    const languages = Array.isArray(profile.languages) ? profile.languages : [];
    const languagesHtml = `<ul class="cv-lines">${languages.map((lang, i) => `<li><span ${ed(`data-edit-list="languages" data-idx="${i}" data-field="name" data-ph="نام زبان"`)}>${C.esc(C.safe(lang && lang.name))}</span><small ${ed(`data-edit-list="languages" data-idx="${i}" data-field="level" data-ph="سطح"`)}>${C.esc(C.safe(lang && lang.level))}</small>${delBtn('languages', i)}</li>`).join('')}</ul>` + addBtn('languages', 'افزودن زبان');
    const metaPair = (key, i, org, period) => `<div class="cv-item-meta"><span ${ed(`data-edit-list="${key}" data-idx="${i}" data-field="org" data-ph="شرکت / سازمان"`)}>${C.esc(org)}</span>${org && period ? ' · ' : ''}<span ${ed(`data-edit-list="${key}" data-idx="${i}" data-field="${key === 'education' ? 'period' : 'period'}" data-ph="بازه زمانی"`)}>${C.esc(period)}</span></div>`;
    const experiences = Array.isArray(profile.experiences) ? profile.experiences : [];
    const experiencesHtml = experiences.map((exp, i) => {
      const bullets = Array.isArray(exp && exp.bullets) ? exp.bullets : [];
      return `<div class="cv-item">${delBtn('experiences', i)}<div class="cv-item-title" ${ed(`data-edit-list="experiences" data-idx="${i}" data-field="role" data-ph="عنوان شغلی"`)}>${C.esc(C.safe(exp && exp.role))}</div>${metaPair('experiences', i, C.safe(exp && exp.org), C.safe(exp && exp.period))}<ul class="cv-bullets">${bullets.map((bullet, j) => `<li ${ed(`data-edit-list="experiences" data-idx="${i}" data-field="bullets" data-bullet="${j}" data-multiline="true" data-ph="شرح وظایف…"`)}>${C.esc(C.safe(bullet))}<button type="button" class="cv-bullet-del" data-remove-bullet="1" data-idx="${i}" data-bullet="${j}" title="حذف" aria-label="حذف">×</button></li>`).join('')}</ul><button type="button" class="cv-add-btn" data-add-bullet="1" data-idx="${i}">+ افزودن مورد</button></div>`;
    }).join('') + addBtn('experiences', 'افزودن سابقه کاری');
    const rowsHtml = (key, titleField, titlePh, addLabel) => {
      const items = Array.isArray(profile[key]) ? profile[key] : [];
      return items.map((item, i) => `<div class="cv-item">${delBtn(key, i)}<div class="cv-item-title" ${ed(`data-edit-list="${key}" data-idx="${i}" data-field="${titleField}" data-ph="${titlePh}"`)}>${C.esc(C.safe(item && item[titleField]))}</div>${key === 'education' ? metaPair(key, i, C.safe(item && item.org), C.safe(item && item.period)) : `<div class="cv-item-meta" ${ed(`data-edit-list="${key}" data-idx="${i}" data-field="meta" data-ph="توضیح کوتاه"`)}>${C.esc(C.safe(item && item.meta))}</div>`}</div>`).join('') + addBtn(key, addLabel);
    };
    const certsList = Array.isArray(profile.certificates) ? profile.certificates : [];
    const blocks = {
      about: `<div class="cv-block${hiddenSecs.has('about') ? ' is-sec-hidden' : ''}">${secToggle('about')}${secMoves('about')}<p class="profile-about" ${ed('data-edit="about" data-multiline="true" data-ph="درباره من…"')}>${C.esc(C.safe(profile.about))}</p></div>`,
      skills: sec('skills', 'نرم‌افزارها', `<div class="profile-skills">${skillsHtml}</div>`),
      contacts: `<div class="cv-block${hiddenSecs.has('contacts') ? ' is-sec-hidden' : ''}">${secToggle('contacts')}${secMoves('contacts')}${contactsHtml}</div>`,
      achievements: sec('achievements', 'دستاوردها', linesHtml('achievements', 'افزودن دستاورد', 'دستاورد جدید')),
      languages: sec('languages', 'زبان‌ها', languagesHtml),
      experiences: sec('experiences', 'سوابق کاری', experiencesHtml),
      education: sec('education', 'تحصیلات', rowsHtml('education', 'degree', 'مدرک / رشته', 'افزودن تحصیل')),
      courses: sec('courses', 'دوره‌های آموزشی', rowsHtml('courses', 'title', 'عنوان دوره', 'افزودن دوره آموزشی')),
      projects: sec('projects', 'پروژه‌ها و تجربیات', rowsHtml('projects', 'title', 'عنوان پروژه', 'افزودن پروژه')),
      softSkills: sec('softSkills', 'مهارت‌های تکمیلی', linesHtml('softSkills', 'افزودن مهارت', 'مهارت جدید')),
      certificates: sec('certificates', 'گواهی‌های اخذ شده', `<div class="certs-grid">${certsList.map((cert, i) => `<span class="cert-thumb cert-thumb-admin"><img src="${C.esc(cert.url)}" alt="${C.esc(cert.title || 'گواهی')}"><button type="button" class="cv-del" data-remove-cert="${i}" title="حذف گواهی" aria-label="حذف گواهی">×</button><span class="cert-title" ${ed(`data-edit-cert="${i}" data-ph="عنوان گواهی"`)}>${C.esc(C.safe(cert.title))}</span></span>`).join('')}</div><button type="button" class="cv-add-btn" data-add-cert="1">+ افزودن گواهی (تصویر)</button>`)
    };
    const orderNow = (Array.isArray(profile.sectionOrder) && profile.sectionOrder.length ? profile.sectionOrder : Object.keys(blocks));
    preview.innerHTML = avatarHtml
      + `<h2 class="profile-name" ${ed('data-edit="name" data-ph="نام و نام خانوادگی"')}>${C.esc(C.safe(profile.name))}</h2>`
      + `<p class="profile-job" ${ed('data-edit="jobTitle" data-ph="عنوان شغلی"')}>${C.esc(C.safe(profile.jobTitle))}</p>`
      + orderNow.map(key => blocks[key] || '').join('')
      + `<a class="profile-full" href="#" ${ed('data-edit="fullResumeText" data-ph="متن دکمه"')}>${C.esc(C.safe(profile.fullResumeText) || 'مشاهده رزومه کامل')} ↗</a>`
      + `<div class="cv-url-row"><span>لینک دکمه:</span><input id="cv-fullurl" dir="ltr" value="${C.esc(C.safe(profile.fullResumeUrl))}" placeholder="https://…"></div>`;
  }
  function renderTags() {
    const list = $('#tags-list'); if (!list) return;
    const tags = Array.isArray(state.tags) ? state.tags : [];
    const countOf = id => items.filter(item => C.effectiveTags(state, item).some(tag => tag.id === id)).length;
    list.innerHTML = tags.length ? tags.map(tag => `<div class="tag-row" data-tag-row="${esc(tag.id)}">
      <input type="color" class="tag-color" value="${esc(tag.color)}" aria-label="رنگ تگ">
      <input type="text" class="tag-title" value="${esc(tag.title)}" maxlength="40" aria-label="عنوان تگ">
      <span class="tag-count">${fa(countOf(tag.id))} ویدیو</span>
      <button type="button" class="button button--danger button--small" data-tag-delete="${esc(tag.id)}">حذف تگ</button>
    </div>`).join('') : '<p class="panel-hint">هنوز تگی ساخته نشده است.</p>';
  }
  function renderPlayerSettings() {
    const settings = state.settings || {};
    const columns = $('#set-columns');
    if (document.activeElement !== columns) columns.value = String(settings.columns || 5);
    $('#set-autoplay').checked = !!settings.autoplay;
    $('#set-loop').checked = !!settings.loop;
    $('#set-muted').checked = !!settings.muted;
    $('#set-cvscrollsync').checked = settings.cvScrollSync === true;
    $('#set-showsections').checked = settings.showSections !== false;
    $('#set-shuffleflat').checked = settings.shuffleWhenFlat === true;
    $('#set-shuffleflat').disabled = settings.showSections !== false;
    $('#set-tagpillbg').checked = settings.tagPillBackground === true;
    $('#set-maintenance').checked = settings.maintenanceMode === true;
    { const mt = $('#set-maintenancetext'); if (mt) mt.value = settings.maintenanceText || ''; }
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
    if (pool) pool.replaceChildren(...poolItems.map(chip));
    const poolEmpty = $('#pool-empty'); if (poolEmpty) poolEmpty.hidden = poolItems.length > 0;
    const invStatus = $('#inventory-status'); if (invStatus) invStatus.textContent = `${fa(inventory.filter(C.isVideo).length)} ویدیو در فضای ذخیره‌سازی${demo ? ' · پیش‌نمایش محلی' : ''}`;
    const wrap = $('#sections');
    wrap.replaceChildren();
    secs.forEach((section, index) => wrap.append(sectionBlock(section, index, list.filter(item => item.sectionId === section.id))));
    renderPlayerSettings(); renderProfileSettings(); renderThemeSettings(); renderTags();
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
    const poolEmptyEl = $('#pool-empty'); if (poolEmptyEl) poolEmptyEl.hidden = document.querySelectorAll('#pool .video-chip').length > 0;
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
    const btn = $('#transcode-all'); if (btn) btn.disabled = true;
    const statusEl = $('#inventory-status'); let done = 0, skipped = 0, failedCount = 0;
    for (let i = 0; i < targets.length; i++) {
      if (statusEl) statusEl.textContent = `در حال بهینه‌سازی ${fa(i + 1)} از ${fa(targets.length)}…`;
      try { const result = await D.transcodeBlob(targets[i].key); if (result.skipped) skipped++; else done++; }
      catch { failedCount++; }
    }
    if (btn) btn.disabled = false; render();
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
    $('#login-panel').hidden = true; workspace.hidden = false;
    const [saved, result] = await Promise.allSettled([D.loadState(), D.inventory()]);
    serverState = saved.status === 'fulfilled' ? saved.value : C.normalizeState();
    if (result.status === 'fulfilled') { inventory = result.value.videos; demo = !!result.value.demo; }
    else { const invStatusEl = $('#inventory-status'); if (invStatusEl) invStatusEl.textContent = 'فهرست ویدیوها در دسترس نیست؛ دوباره وارد شوید.'; }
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
  $('#add-section').addEventListener('click', addSection);
  $('#save-btn').addEventListener('click', saveNow);
  $('#discard-btn').addEventListener('click', discardChanges);
  $('#profile-cvbg')?.addEventListener('input', event => {
    state.settings.cvBackground = event.target.value;
    const pv = document.getElementById('cv-preview'); if (pv) pv.style.background = event.target.value;
    markDirty();
  });
  $('#profile-cvbg-reset')?.addEventListener('click', () => {
    state.settings.cvBackground = '';
    renderCvPreview(true);
    markDirty();
  });
  const bindGradInput = (id, key) => {
    const color = document.getElementById(id), text = document.getElementById(id + '-text');
    color?.addEventListener('input', () => { state.settings[key] = color.value; if (text) text.value = color.value; markDirty(); });
    text?.addEventListener('change', () => { const v = text.value.trim().toLowerCase(); if (HEX_COLOR.test(v)) { state.settings[key] = v; if (color) color.value = expandHex(v); } else { state.settings[key] = ''; renderThemeSettings(); } markDirty(); });
  };
  bindGradInput('btn-grad-from', 'btnGradientFrom');
  bindGradInput('btn-grad-to', 'btnGradientTo');
  $('#btn-grad-reset')?.addEventListener('click', () => {
    state.settings.btnGradientFrom = '';
    state.settings.btnGradientTo = '';
    renderThemeSettings();
    markDirty();
    toast('گرادینت دکمه‌ها دوباره از رنگ‌های اصلی پیروی می‌کند؛ برای اعمال «ذخیره و اعمال» را بزنید.');
  });
  $('#profile-cvpad')?.addEventListener('input', event => {
    const v = Number(event.target.value);
    state.settings.cvPadding = v;
    const pv = document.getElementById('cv-preview'); if (pv) pv.style.setProperty('--cv-pad', `${v}px`);
    const lbl = document.getElementById('profile-cvpad-val'); if (lbl) lbl.textContent = `${v}px`;
    markDirty();
  });
  $('#profile-cvradius')?.addEventListener('input', event => {
    const v = Number(event.target.value);
    state.settings.cvRadius = v;
    const pv = document.getElementById('cv-preview'); if (pv) pv.style.setProperty('--cv-radius', `${v}px`);
    const lbl = document.getElementById('profile-cvradius-val'); if (lbl) lbl.textContent = `${v}px`;
    markDirty();
  });
  $('#tag-add')?.addEventListener('click', () => {
    const titleEl = $('#tag-new-title'), colorEl = $('#tag-new-color');
    const title = titleEl.value.trim(); if (!title) { titleEl.focus(); return; }
    if (!Array.isArray(state.tags)) state.tags = [];
    state.tags.push({ id: C.uniqueId(), title, color: (colorEl && colorEl.value) || '#ffcf40' });
    titleEl.value = '';
    render(); markDirty();
    toast('تگ ساخته شد؛ حالا روی ویدیوها فعالش کنید یا به یک بخش الحاق کنید.');
  });
  const previewEl = document.getElementById('cv-preview');
  previewEl?.addEventListener('click', event => {
    const tog = event.target.closest('[data-toggle-sec]');
    if (tog) {
      const list = profileArr('hiddenSections'), at = list.indexOf(tog.dataset.toggleSec);
      if (at >= 0) list.splice(at, 1); else list.push(tog.dataset.toggleSec);
      renderCvPreview(true); markDirty();
      return;
    }
    const hideC = event.target.closest('[data-hide-contact]');
    if (hideC) {
      const list = profileArr('hiddenContacts');
      if (!list.includes(hideC.dataset.hideContact)) list.push(hideC.dataset.hideContact);
      renderCvPreview(true); markDirty();
      return;
    }
    const remEx = event.target.closest('[data-remove-extra]');
    if (remEx) {
      profileArr('extraContacts').splice(Number(remEx.dataset.removeExtra), 1);
      renderCvPreview(true); markDirty();
      return;
    }
    const addC = event.target.closest('[data-add-contact]');
    if (addC) {
      const hiddenList = profileArr('hiddenContacts');
      const restore = ['email', 'instagram', 'linkedin', 'telegram', 'website', 'phone', 'location'].find(k => hiddenList.includes(k));
      if (restore) {
        hiddenList.splice(hiddenList.indexOf(restore), 1);
        renderCvPreview(true); markDirty();
        previewEl.querySelector(`[data-edit="${restore}"]`)?.focus();
      } else {
        const extras = profileArr('extraContacts');
        extras.push({ label: '', value: '' });
        renderCvPreview(true); markDirty();
        previewEl.querySelector(`[data-edit-extra="${extras.length - 1}"][data-field="label"]`)?.focus();
      }
      return;
    }
    if (event.target.closest('[data-cv-remove-avatar]')) {
      event.preventDefault();
      state.settings.brandImage = '';
      renderCvPreview(true); markDirty();
      return;
    }
    const del = event.target.closest('[data-remove-item]');
    if (del) {
      profileArr(del.dataset.removeItem).splice(Number(del.dataset.idx), 1);
      renderCvPreview(true); markDirty();
      return;
    }
    const delBullet = event.target.closest('[data-remove-bullet]');
    if (delBullet) {
      const exp = profileArr('experiences')[Number(delBullet.dataset.idx)];
      if (exp && Array.isArray(exp.bullets)) exp.bullets.splice(Number(delBullet.dataset.bullet), 1);
      renderCvPreview(true); markDirty();
      return;
    }
    const addBullet = event.target.closest('[data-add-bullet]');
    if (addBullet) {
      const idx = Number(addBullet.dataset.idx), exp = profileArr('experiences')[idx];
      if (exp) { if (!Array.isArray(exp.bullets)) exp.bullets = []; exp.bullets.push(''); }
      renderCvPreview(true); markDirty();
      previewEl.querySelector(`[data-edit-list="experiences"][data-idx="${idx}"][data-field="bullets"]`)?.focus();
      return;
    }
    const add = event.target.closest('[data-add-item]');
    if (add) {
      const blanks = { skills: { name: '', level: '' }, languages: { name: '', level: '' }, achievements: '', softSkills: '', experiences: { role: '', org: '', period: '', bullets: [''] }, education: { degree: '', org: '', period: '' }, courses: { title: '', meta: '' }, projects: { title: '', meta: '' } };
      const key = add.dataset.addItem;
      if (!(key in blanks)) return;
      const blank = blanks[key];
      profileArr(key).push(typeof blank === 'object' ? JSON.parse(JSON.stringify(blank)) : blank);
      renderCvPreview(true); markDirty();
      previewEl.querySelector(`[data-edit-list="${key}"][data-idx="${profileArr(key).length - 1}"]`)?.focus();
      return;
    }
    const moveSec = event.target.closest('[data-move-sec]');
    if (moveSec) {
      const order = profileArr('sectionOrder');
      const at = order.indexOf(moveSec.dataset.moveSec), to = at + Number(moveSec.dataset.dir || 0);
      if (at >= 0 && to >= 0 && to < order.length) { [order[at], order[to]] = [order[to], order[at]]; }
      renderCvPreview(true); markDirty();
      return;
    }
    const moveSkill = event.target.closest('[data-move-skill]');
    if (moveSkill) {
      const list = profileArr('skills');
      const at = Number(moveSkill.dataset.moveSkill), to = at + Number(moveSkill.dataset.dir || 0);
      if (to >= 0 && to < list.length) { [list[at], list[to]] = [list[to], list[at]]; }
      renderCvPreview(true); markDirty();
      return;
    }
    if (event.target.closest('[data-add-cert]')) { document.getElementById('cv-cert-file')?.click(); return; }
    const removeCert = event.target.closest('[data-remove-cert]');
    if (removeCert) { profileArr('certificates').splice(Number(removeCert.dataset.removeCert), 1); renderCvPreview(true); markDirty(); return; }
    if (event.target.closest('.cv-avatar-wrap')) { document.getElementById('profile-file')?.click(); return; }
    if (event.target.closest('a')) event.preventDefault();
  });
  previewEl?.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    const el = event.target.closest('[contenteditable]');
    if (el && !el.hasAttribute('data-multiline')) { event.preventDefault(); el.blur(); }
  });
  function syncEditable(el) {
    if (!el) return false;
    if (el.id === 'cv-fullurl') {
      state.settings.profile = { ...(state.settings.profile || {}), fullResumeUrl: el.value.trim() };
      return true;
    }
    const text = el.innerText.replace(/\u00a0/g, ' ').trim();
    const faText = C.toFaDigits(text);
    if (el.dataset.edit) {
      const latinKeys = ['email', 'instagram', 'linkedin', 'telegram', 'website'];
      state.settings.profile = { ...(state.settings.profile || {}), [el.dataset.edit]: latinKeys.includes(el.dataset.edit) ? text : faText };
      return true;
    }
    if (el.dataset.editCert !== undefined) {
      const certs = profileArr('certificates'), idx = Number(el.dataset.editCert);
      if (!(idx in certs)) return false;
      certs[idx] = { ...certs[idx], title: faText };
      return true;
    }
    if (el.dataset.editExtra) {
      const extras = profileArr('extraContacts'), idx = Number(el.dataset.editExtra);
      if (!(idx in extras)) return false;
      extras[idx][el.dataset.field] = el.dataset.field === 'value' && (/^https?:\/\//i.test(text) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) ? text : faText;
      return true;
    }
    if (el.dataset.editList) {
      const list = profileArr(el.dataset.editList), idx = Number(el.dataset.idx), field = el.dataset.field;
      if (Number.isNaN(idx) || !(idx in list)) return false;
      if (field === 'text') list[idx] = faText;
      else if (field === 'bullets') { if (!Array.isArray(list[idx].bullets)) list[idx].bullets = []; list[idx].bullets[Number(el.dataset.bullet)] = faText; }
      else list[idx][field] = faText;
      return true;
    }
    return false;
  }
  previewEl?.addEventListener('input', event => {
    const el = event.target.id === 'cv-fullurl' ? event.target : event.target.closest('[data-edit], [data-edit-list], [data-edit-extra], [data-edit-cert]');
    if (el && syncEditable(el)) markDirty();
  });
  previewEl?.addEventListener('focusout', event => {
    const el = event.target.closest?.('[data-edit], [data-edit-list], [data-edit-extra], [data-edit-cert]') || (event.target.id === 'cv-fullurl' ? event.target : null);
    if (el && syncEditable(el)) markDirty();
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
    const gradFrom = (state.settings || {}).btnGradientFrom, gradTo = (state.settings || {}).btnGradientTo;
    if (valid(gradFrom) && valid(gradTo)) root.setProperty('--gradient', `linear-gradient(105deg, ${gradFrom} 0%, ${gradTo} 57%, ${gradTo} 100%)`);
    try { localStorage.setItem('hnmodeq-theme', JSON.stringify({ accent: theme.accent, accent2: theme.accent2, background: theme.background, surface: theme.surface, text: theme.text })); } catch { /* private mode */ }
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
  $('#profile-cvsize')?.addEventListener('change', event => { state.settings.cvTextSize = event.target.value; renderCvPreview(true); markDirty(); });
  $('#set-title')?.addEventListener('input', event => { state.settings.siteTitle = event.target.value.trim().slice(0, 120); markDirty(); });
  $('#set-cvscrollsync')?.addEventListener('change', event => { state.settings.cvScrollSync = event.target.checked; markDirty(); });
  $('#set-showsections')?.addEventListener('change', event => { state.settings.showSections = event.target.checked; const sh = $('#set-shuffleflat'); if (sh) sh.disabled = event.target.checked; markDirty(); });
  $('#set-shuffleflat')?.addEventListener('change', event => { state.settings.shuffleWhenFlat = event.target.checked; markDirty(); });
  $('#set-tagpillbg')?.addEventListener('change', event => { state.settings.tagPillBackground = event.target.checked; markDirty(); });
  $('#set-maintenance')?.addEventListener('change', event => { state.settings.maintenanceMode = event.target.checked; markDirty(); });
  $('#set-maintenancetext')?.addEventListener('input', event => { state.settings.maintenanceText = event.target.value; markDirty(); });
  $('#profile-file')?.addEventListener('change', async event => {
    const file = event.target.files[0]; event.target.value = '';
    if (!file) return;
    try { const result = await uploadFile(file, true); state.settings.brandImage = result.url; renderProfileSettings(); markDirty(); toast('تصویر انتخاب شد؛ برای اعمال در سایت «ذخیره و اعمال» را بزنید.'); }
    catch (error) { toastError(error); }
  });
  $('#cv-cert-file')?.addEventListener('change', async event => {
    const file = event.target.files[0]; event.target.value = '';
    if (!file) return;
    try { const result = await uploadFile(file, true); profileArr('certificates').push({ url: result.url, title: '' }); renderCvPreview(true); markDirty(); toast('تصویر گواهی انتخاب شد؛ برای اعمال در سایت «ذخیره و اعمال» را بزنید.'); }
    catch (error) { toastError(error); }
  });

  workspace.addEventListener('input', event => {
    const target = event.target;
    if (target.classList.contains('tag-title') || target.classList.contains('tag-color')) {
      const id = target.closest('[data-tag-row]')?.dataset.tagRow;
      const tag = (state.tags || []).find(t => t.id === id);
      if (tag) { if (target.classList.contains('tag-title')) tag.title = target.value; else tag.color = target.value; markDirty(); }
      return;
    }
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
    if (target.classList.contains('sec-tag-select')) {
      const sec = sections().find(value => value.id === target.dataset.secTagSelect);
      if (sec && target.value) {
        sec.tags = [...new Set([...(sec.tags || []), target.value])];
        for (const key of Object.keys(state.items || {})) { const it = state.items[key]; if (it && it.sectionId === sec.id && Array.isArray(it.excludedTags)) it.excludedTags = it.excludedTags.filter(t => t !== target.value); }
      }
      render(); markDirty();
    } else if (target.classList.contains('chip-title')) {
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
    const chipTag = event.target.closest('[data-chip-tag]');
    if (chipTag) {
      const key = chipTag.closest('.video-chip')?.dataset.key, id = chipTag.dataset.chipTag;
      if (key) {
        const entry = state.items[key] = { ...(state.items[key] || {}) };
        const isOn = C.effectiveTags(state, entry).some(tag => tag.id === id);
        const own = new Set(Array.isArray(entry.tags) ? entry.tags : []);
        const excluded = new Set(Array.isArray(entry.excludedTags) ? entry.excludedTags : []);
        if (isOn) { own.delete(id); excluded.add(id); } else { own.add(id); excluded.delete(id); }
        entry.tags = [...own];
        entry.excludedTags = [...excluded];
        chipTag.classList.toggle('is-on', !isOn);
        markDirty();
      }
      return;
    }
    const secTagRemove = event.target.closest('[data-sec-tag-remove]');
    if (secTagRemove) {
      const sec = sections().find(value => value.id === secTagRemove.dataset.secTagRemoveSec);
      if (sec) sec.tags = (sec.tags || []).filter(t => t !== secTagRemove.dataset.secTagRemove);
      render(); markDirty();
      return;
    }
    const tagDelete = event.target.closest('[data-tag-delete]');
    if (tagDelete) {
      const id = tagDelete.dataset.tagDelete;
      if (!confirm('این تگ حذف شود؟ از همه ویدیوها و بخش‌ها برداشته می‌شود.')) return;
      state.tags = (state.tags || []).filter(t => t.id !== id);
      for (const key of Object.keys(state.items || {})) { const it = state.items[key]; if (!it) continue; if (Array.isArray(it.tags)) it.tags = it.tags.filter(t => t !== id); if (Array.isArray(it.excludedTags)) it.excludedTags = it.excludedTags.filter(t => t !== id); }
      sections().forEach(sec => { if (Array.isArray(sec.tags)) sec.tags = sec.tags.filter(t => t !== id); });
      render(); markDirty();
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
