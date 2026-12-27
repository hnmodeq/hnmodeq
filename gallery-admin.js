(() => {
  'use strict';
  const C = window.GalleryCore, D = window.GalleryData;
  const $ = selector => document.querySelector(selector);
  let state = C.normalizeState(), inventory = [], items = [], query = '', demo = false, loaded = false, toastTimer = null;
  const dialog = $('#admin-dialog'), dialogBody = $('#admin-dialog-body'), workspace = $('#admin-workspace');
  const fa = C.fa, esc = C.esc;
  const clone = value => JSON.parse(JSON.stringify(value));

  function toast(message) { const el = $('#admin-toast'); el.textContent = message; el.classList.add('is-visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3400); }
  function toastError(error) { toast(error?.message || String(error)); }
  function modal(title, html) { $('#admin-dialog-title').textContent = title; dialogBody.innerHTML = html; if (!dialog.open) dialog.showModal(); }
  function close() { if (dialog.open) dialog.close(); }
  function setError(el, error) { el.hidden = false; el.textContent = error?.message || String(error); }
  let saveChain = Promise.resolve();
  function save(mutator, success) {
    // Serialize saves: each queued save clones the latest state and uses
    // the fresh revision, so rapid successive edits never collide (409).
    const run = async () => {
      const next = clone(state); mutator(next);
      try { state = await D.saveState(next); render(); if (success) toast(success); return state; }
      catch (error) { render(); toastError(error); throw error; }
    };
    const result = saveChain.then(run, run);
    saveChain = result.catch(() => {});
    result.catch(() => {}); // fire-and-forget callers must not surface unhandled rejections
    return result;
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
    const poster = C.posterFor(item);
    const options = [`<option value="">بدون بخش</option>`, ...sections().map(section => `<option value="${esc(section.id)}"${item.sectionId === section.id ? ' selected' : ''}>${esc(section.nameFa || 'بخش بدون نام')}</option>`)].join('');
    el.innerHTML = `<span class="chip-thumb">${poster ? `<img src="${esc(poster)}" alt="" loading="lazy" decoding="async">` : '▶'}</span><input class="chip-title" value="${esc(item.title)}" aria-label="عنوان ویدیو" maxlength="160"><span class="chip-row"><select class="move-select" aria-label="انتقال به بخش">${options}</select>${item.blob && !item.demo ? '<button type="button" class="chip-btn" data-transcode>بهینه‌سازی</button>' : ''}<button type="button" class="chip-btn chip-remove" title="حذف کامل فایل ویدیو">حذف</button></span>`;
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
      <div class="section-actions">
        <button type="button" class="button button--secondary button--small" data-sec-up aria-label="بالا بردن بخش" ${index === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="button button--secondary button--small" data-sec-down aria-label="پایین بردن بخش" ${index === sections().length - 1 ? 'disabled' : ''}>↓</button>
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
    renderBrand(); renderPlayerSettings();
  }

  function moveTo(key, sectionId) {
    const item = items.find(value => value.key === key);
    if (!item) return;
    if ((item.sectionId || null) === (sectionId || null) && !item.hidden) return;
    save(next => { next.items[key] = { ...(next.items[key] || {}), sectionId: sectionId || null, hidden: false, removed: false }; }, sectionId ? 'ویدیو به بخش منتقل شد.' : 'ویدیو بدون بخش شد.');
  }
  function addSection() {
    const id = C.uniqueId();
    save(next => { next.sections = [...(next.sections || []), { id, nameFa: 'بخش جدید', nameEn: '', description: '' }]; }, 'بخش جدید ساخته شد.').then(() => {
      const input = document.querySelector(`.section-block[data-section-id="${id}"] .sec-name-fa`);
      if (input) { input.focus(); input.select(); }
    }).catch(() => {});
  }
  function moveSection(id, direction) {
    save(next => {
      const index = next.sections.findIndex(section => section.id === id), target = index + direction;
      if (index < 0 || target < 0 || target >= next.sections.length) return;
      [next.sections[index], next.sections[target]] = [next.sections[target], next.sections[index]];
    });
  }
  function deleteSection(id) {
    const section = sections().find(value => value.id === id);
    if (!section || !confirm(`بخش «${section.nameFa || ''}» حذف شود؟ ویدیوهای داخل آن حذف نمی‌شوند و بدون بخش می‌شوند.`)) return;
    save(next => {
      next.sections = next.sections.filter(value => value.id !== id);
      for (const key of Object.keys(next.items || {})) if (next.items[key]?.sectionId === id) next.items[key] = { ...next.items[key], sectionId: null };
    }, 'بخش حذف شد.');
  }
  async function deleteVideo(key) {
    const item = items.find(value => value.key === key);
    if (!item || !confirm(`«${item.title}» برای همیشه حذف شود؟ این کار قابل بازگشت نیست.`)) return;
    try {
      if (item.blob && !item.demo) await D.deleteBlob(key);
      inventory = inventory.filter(value => C.keyOf(value) !== key);
      await save(next => { delete next.items[key]; }, 'ویدیو حذف شد.');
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
    modal('آپلود ویدیو', `<form id="upload-form" class="editor-form"><label>فایل ویدیو<input name="video" type="file" accept="video/*,.mp4,.mov,.webm,.m4v,.mkv" required></label><label>عنوان (اختیاری)<input name="title" maxlength="160" placeholder="عنوان دلخواه"></label><p class="editor-hint">ویدیو بعد از آپلود در بخش «همه ویدیوها» قرار می‌گیرد؛ با کشیدن آن را داخل یک بخش بیندازید.</p><progress id="upload-progress" class="upload-progress" value="0" max="100" hidden></progress><p id="editor-error" class="form-error" hidden></p><div class="editor-actions"><button type="button" class="button button--secondary" data-cancel>انصراف</button><button type="submit" class="button button--primary">آپلود</button></div></form>`);
    $('#upload-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget, file = form.elements.video.files[0];
      if (!file) return;
      const submit = form.querySelector('[type=submit]'); submit.disabled = true;
      try {
        const result = await uploadFile(file, false, progress => { const bar = $('#upload-progress'); if (bar) { bar.hidden = false; bar.value = progress; } });
        const key = result.pathname || result.url;
        await save(next => { next.items[key] = { title: form.elements.title.value.trim() || C.titleFromPath(file.name), src: result.url, pathname: key, manual: true, blob: true, uploadedAt: new Date().toISOString(), hidden: false, removed: false, sectionId: null }; }, 'ویدیو آپلود شد.');
        inventory = [{ key, pathname: key, url: result.url, contentType: file.type, uploadedAt: new Date().toISOString(), size: file.size }, ...inventory.filter(value => C.keyOf(value) !== key)];
        render(); close();
        D.transcodeBlob(key).then(result2 => toast(result2.skipped ? 'ویدیو آپلود شد (از قبل سازگار بود).' : 'ویدیو آپلود و بهینه‌سازی شد.')).catch(() => toast('ویدیو آپلود شد اما بهینه‌سازی خودکار ناموفق بود؛ از دکمه بهینه‌سازی استفاده کنید.'));
      } catch (error) { setError($('#editor-error'), error); }
      finally { submit.disabled = false; }
    });
  }

  async function load() {
    if (!D.isOwner()) return;
    $('#login-panel').hidden = true; workspace.hidden = false; $('#logout').hidden = false; $('#admin-status').hidden = false;
    const [saved, result] = await Promise.allSettled([D.loadState(), D.inventory()]);
    state = saved.status === 'fulfilled' ? saved.value : C.normalizeState();
    if (result.status === 'fulfilled') { inventory = result.value.videos; demo = !!result.value.demo; }
    else $('#inventory-status').textContent = 'فهرست ویدیوها در دسترس نیست؛ دوباره وارد شوید.';
    loaded = true; render();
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
  $('#brand-save').addEventListener('click', () => save(next => { next.settings = { ...next.settings, brandFa: $('#brand-fa').value.trim(), brandEn: $('#brand-en').value.trim() }; }, 'عنوان‌ها ذخیره شدند.'));
  $('#brand-remove-img').addEventListener('click', () => save(next => { next.settings = { ...next.settings, brandImage: '' }; }, 'عکس پروفایل حذف شد.'));
  $('#brand-file').addEventListener('change', async event => {
    const file = event.target.files[0]; event.target.value = '';
    if (!file) return;
    try { const result = await uploadFile(file, true); await save(next => { next.settings = { ...next.settings, brandImage: result.url }; }, 'تصویر جدید ذخیره شد.'); }
    catch (error) { toastError(error); }
  });
  $('#player-save').addEventListener('click', () => save(next => { next.settings = { ...next.settings, columns: Math.max(3, Math.min(6, Number($('#set-columns').value) || 5)), autoplay: $('#set-autoplay').checked, loop: $('#set-loop').checked, muted: $('#set-muted').checked }; }, 'تنظیمات ذخیره شدند.'));

  workspace.addEventListener('change', event => {
    const target = event.target;
    if (target.classList.contains('chip-title')) {
      const key = target.closest('.video-chip')?.dataset.key, value = target.value.trim();
      if (key && value) save(next => { next.items[key] = { ...(next.items[key] || {}), title: value }; });
      else if (key) render();
    } else if (target.classList.contains('move-select')) {
      const key = target.closest('.video-chip')?.dataset.key;
      if (key) moveTo(key, target.value || null);
    } else if (target.classList.contains('sec-name-fa') || target.classList.contains('sec-name-en') || target.classList.contains('sec-desc')) {
      const block = target.closest('.section-block'), id = block?.dataset.sectionId;
      if (!id) return;
      const nameFa = block.querySelector('.sec-name-fa').value.trim(), nameEn = block.querySelector('.sec-name-en').value.trim(), description = block.querySelector('.sec-desc').value.trim();
      save(next => { next.sections = next.sections.map(section => section.id === id ? { ...section, nameFa, nameEn, description } : section); });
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
    if (key) moveTo(key, zone.dataset.section || null);
  });
  $('#dialog-close').addEventListener('click', close);
  dialog.addEventListener('click', event => { if (event.target === dialog || event.target.closest('[data-cancel]')) close(); });
  if (D.isOwner()) load();
})();
