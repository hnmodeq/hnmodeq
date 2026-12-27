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
    payload.settings = { ...(payload.settings || {}), sectionsSeeded: true, layoutVersion: 2, profileVersion: 1 };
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
    return list.sort((a, b) => (Date.parse(b.uploadedAt || '') || 0) - (Date.parse(a.uploadedAt || '') || 0));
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
    el.innerHTML = `${item.hidden ? '<span class="chip-hidden-badge">مخفی</span>' : ''}<span class="chip-thumb">${poster ? `<img src="${esc(poster)}" alt="" loading="lazy" decoding="async">` : '▶'}</span><input class="chip-title" value="${esc(item.title)}" aria-label="عنوان ویدیو" maxlength="160"><span class="chip-row"><select class="move-select" aria-label="انتقال به بخش">${options}</select>${item.blob && !item.demo ? '<button type="button" class="chip-btn" data-transcode>بهینه‌سازی</button>' : ''}<button type="button" class="chip-btn" data-hide>${item.hidden ? 'نمایش' : 'مخفی'}</button><button type="button" class="chip-btn chip-remove" title="حذف کامل فایل ویدیو">حذف</button></span>`;
    el.addEventListener('mousedown', event => { if (event.target.matches('input, select, button, textarea')) el.draggable = false; });
    el.addEventListener('mouseup', () => { el.draggable = true; });
    el.addEventListener('dragstart', event => { event.dataTransfer.setData('text/plain', item.key); event.dataTransfer.effectAllowed = 'move'; el.classList.add('is-dragging'); });
    el.addEventListener('dragend', () => { el.classList.remove('is-dragging'); document.querySelectorAll('.dropzone.drop-hover').forEach(zone => zone.classList.remove('drop-hover')); });
    return el;
  }

  function sectionBlock(section, index, own) {
    const block = document.createElement('section');
    block.className = 'section-block admin-panel'; block.dataset.sectionId = section.id;
    block.innerHTML = `<div class="section-edit">
      <label>نام بخش (فارسی)<input class="sec-name-fa" value="${esc(section.nameFa || '')}" placeholder="مثلاً موشن گرافیک" maxlength="80"></label>
      <label>نام بخش (انگلیسی)<input class="sec-name-en" value="${esc(section.nameEn || '')}" placeholder="MOTION GRAPHICS" dir="ltr" maxlength="80"></label>
      <label class="sec-desc-label">توضیحات بخش<textarea class="sec-desc" rows="2" maxlength="400" placeholder="توضیح کوتاه این بخش…">${esc(section.description || '')}</textarea></label>
      <label class="sec-en-label"><input type="checkbox" class="sec-hide-en" ${section.hideEn ? '' : 'checked'}> نمایش عنوان انگلیسی در سایت</label>
      <div class="section-actions">
        <button type="button" class="button button--secondary button--small" data-sec-up aria-label="انتقال بخش به بالا" ${index === 0 ? 'disabled' : ''}>↑ انتقال به بالا</button>
        <button type="button" class="button button--secondary button--small" data-sec-down aria-label="انتقال بخش به پایین" ${index === sections().length - 1 ? 'disabled' : ''}>↓ انتقال به پایین</button>
        <button type="button" class="button button--danger button--small" data-sec-delete>حذف بخش</button>
        <span class="sec-count">${fa(own.length)} ویدیو</span>
      </div>
    </div>
    <div class="section-videos dropzone" data-section="${esc(section.id)}"></div>`;
    const zone = block.querySelector('.section-videos');
    if (own.length) own.forEach(item => zone.append(chip(item)));
    else zone.innerHTML = '<p class="zone-hint">ویدیوها را اینجا بکشید…</p>';
    return block;
  }

  function renderBrand() {
    const settings = state.settings || {};
    const faInput = $('#brand-fa'), enInput = $('#brand-en');
    if (document.activeElement !== faInput) faInput.value = settings.brandFa || '';
    if (document.activeElement !== enInput) enInput.value = settings.brandEn || '';
    const img = $('#brand-preview'), mark = $('#brand-preview-mark'), remove = $('#brand-remove-img');
    if (settings.brandImage) { img.src = settings.brandImage; img.hidden = false; mark.hidden = true; remove.hidden = false; }
    else { img.hidden = true; mark.hidden = false; remove.hidden = true; }
  }
  const PROFILE_FIELDS = [['profile-name', 'name'], ['profile-job', 'jobTitle'], ['profile-about', 'about'], ['profile-location', 'location'], ['profile-skills', 'skills'], ['profile-email', 'email'], ['profile-phone', 'phone'], ['profile-instagram', 'instagram'], ['profile-linkedin', 'linkedin'], ['profile-telegram', 'telegram'], ['profile-website', 'website']];
  function renderProfileSettings() {
    const profile = (state.settings && state.settings.profile) || {};
    for (const [id, key] of PROFILE_FIELDS) {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = profile[key] || '';
    }
  }
  function renderPlayerSettings() {
    const settings = state.settings || {};
    const columns = $('#set-columns');
    if (document.activeElement !== columns) columns.value = String(settings.columns || 5);
    $('#set-autoplay').checked = !!settings.autoplay;
    $('#set-loop').checked = !!settings.loop;
    $('#set-muted').checked = !!settings.muted;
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
    renderBrand(); renderPlayerSettings(); renderProfileSettings();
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
    const item = items.find(value => value.key === key);
    if (!item) return;
    let target = sectionId || null;
    if (!target) {
      // No video may stay section-less: dropping on the pool places
      // it into a section automatically (use «مخفی» to hide instead).
      target = autoAssignSectionId(key);
      if (target) toast('ویدیو داخل یک بخش قرار گرفت.');
    }
    if ((state.items[key]?.sectionId || null) === target && !item.hidden) return;
    state.items[key] = { ...(state.items[key] || {}), sectionId: target, hidden: false };
    if (moveChipDom(key, target)) updateZoneMeta();
    else render();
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
  function openUpload() {
    modal('آپلود ویدیو', `<form id="upload-form" class="editor-form"><label>فایل ویدیو<input name="video" type="file" accept="video/*,.mp4,.mov,.webm,.m4v,.mkv" required></label><label>عنوان (اختیاری)<input name="title" maxlength="160" placeholder="عنوان دلخواه"></label><p class="editor-hint">ویدیو بعد از آپلود خودکار داخل یک بخش قرار می‌گیرد؛ می‌توانید آن را با کشیدن به بخش دیگری منتقل کنید و در پایان «ذخیره و اعمال» را بزنید.</p><progress id="upload-progress" class="upload-progress" value="0" max="100" hidden></progress><p id="editor-error" class="form-error" hidden></p><div class="editor-actions"><button type="button" class="button button--secondary" data-cancel>انصراف</button><button type="submit" class="button button--primary">آپلود</button></div></form>`);
    $('#upload-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget, file = form.elements.video.files[0];
      if (!file) return;
      const submit = form.querySelector('[type=submit]'); submit.disabled = true;
      try {
        const result = await uploadFile(file, false, progress => { const bar = $('#upload-progress'); if (bar) { bar.hidden = false; bar.value = progress; } });
        const key = result.pathname || result.url;
        inventory = [{ key, pathname: key, url: result.url, contentType: file.type, uploadedAt: new Date().toISOString(), size: file.size }, ...inventory.filter(value => C.keyOf(value) !== key)];
        state.items[key] = { title: form.elements.title.value.trim() || C.titleFromPath(file.name), src: result.url, pathname: key, manual: true, blob: true, uploadedAt: new Date().toISOString(), hidden: false, removed: false, sectionId: null };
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
  $('#add-video').addEventListener('click', openUpload);
  $('#transcode-all').addEventListener('click', transcodeAll);
  $('#save-btn').addEventListener('click', saveNow);
  $('#discard-btn').addEventListener('click', discardChanges);
  $('#brand-fa').addEventListener('input', event => { state.settings.brandFa = event.target.value; markDirty(); });
  $('#brand-en').addEventListener('input', event => { state.settings.brandEn = event.target.value; markDirty(); });
  for (const [id, key] of PROFILE_FIELDS) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => { state.settings.profile = { ...(state.settings.profile || {}), [key]: el.value }; markDirty(); });
  }
  $('#brand-remove-img').addEventListener('click', () => { state.settings.brandImage = ''; renderBrand(); markDirty(); });
  $('#brand-file').addEventListener('change', async event => {
    const file = event.target.files[0]; event.target.value = '';
    if (!file) return;
    try { const result = await uploadFile(file, true); state.settings.brandImage = result.url; renderBrand(); markDirty(); toast('تصویر انتخاب شد؛ برای اعمال در سایت «ذخیره و اعمال» را بزنید.'); }
    catch (error) { toastError(error); }
  });

  workspace.addEventListener('input', event => {
    const target = event.target;
    if (!(target.classList.contains('sec-name-fa') || target.classList.contains('sec-name-en') || target.classList.contains('sec-desc'))) return;
    const block = target.closest('.section-block'), id = block?.dataset.sectionId;
    const section = sections().find(value => value.id === id);
    if (!section) return;
    section.nameFa = block.querySelector('.sec-name-fa').value;
    section.nameEn = block.querySelector('.sec-name-en').value;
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
    } else if (target.classList.contains('sec-hide-en')) {
      const block = target.closest('.section-block'), id = block?.dataset.sectionId;
      const section = sections().find(value => value.id === id);
      if (section) { section.hideEn = !target.checked; markDirty(); }
    } else if (['set-columns', 'set-autoplay', 'set-loop', 'set-muted'].includes(target.id)) {
      state.settings = {
        ...state.settings,
        columns: Math.max(3, Math.min(6, Number($('#set-columns').value) || 5)),
        autoplay: $('#set-autoplay').checked,
        loop: $('#set-loop').checked,
        muted: $('#set-muted').checked
      };
      markDirty();
    }
  });
  workspace.addEventListener('click', event => {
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
    if (key) moveToDraft(key, zone.dataset.section || null);
  });
  $('#dialog-close').addEventListener('click', close);
  dialog.addEventListener('click', event => { if (event.target === dialog || event.target.closest('[data-cancel]')) close(); });
  window.addEventListener('beforeunload', event => {
    if (loaded && isDirty) { event.preventDefault(); event.returnValue = ''; }
  });
  if (D.isOwner()) load();
})();
