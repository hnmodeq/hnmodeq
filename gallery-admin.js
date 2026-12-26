(() => {
  'use strict';
  const C = window.GalleryCore, D = window.GalleryData;
  const $ = selector => document.querySelector(selector), $$ = selector => [...document.querySelectorAll(selector)];
  let state = C.normalizeState(), inventory = [], items = [], selected = new Set(), tab = 'videos', adminQuery = '', visibility = 'all', demo = false, toastTimer, loaded = false;
  const dialog = $('#admin-dialog'), dialogBody = $('#admin-dialog-body');
  const fa = C.fa, esc = C.esc;
  function toast(message) { const el = $('#admin-toast'); el.textContent = message; el.classList.add('is-visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3200); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function modal(title, html) { $('#admin-dialog-title').textContent = title; dialogBody.innerHTML = html; if (!dialog.open) dialog.showModal(); }
  function close() { dialog.close(); }
  function status(item) { if (item.removed) return '<span class="status removed">حذف از گالری</span>'; if (item.hidden) return '<span class="status hidden">مخفی</span>'; return '<span class="status">نمایش</span>'; }
  function thumb(item) { const poster = C.posterFor(item); return `<span class="admin-thumb">${poster ? `<img src="${esc(poster)}" alt="" loading="lazy" decoding="async">` : '▶'}</span>`; }
  function refreshItems() { items = C.mergeVideos(inventory, state, true); }
  async function save(mutator, success = 'تغییرات ذخیره شد.') {
    const next = clone(state); mutator(next);
    const saved = await D.saveState(next); state = saved; refreshItems(); render(); toast(success); return saved;
  }
  function setTab(value) { tab = value; $$('.admin-tabs button').forEach(button => button.classList.toggle('is-active', button.dataset.tab === value)); $$('.admin-tab').forEach(section => section.hidden = section.id !== `tab-${value}`); if (value === 'settings') renderSettings(); }
  function renderVideos() {
    const list = C.filterVideos(items, { query: adminQuery, sort: 'newest' }).filter(item => visibility === 'all' || (visibility === 'visible' && !item.hidden && !item.removed) || (visibility === 'hidden' && item.hidden && !item.removed) || (visibility === 'removed' && item.removed));
    $('#admin-videos').innerHTML = list.map(item => `<article class="admin-video${item.hidden || item.removed ? ' is-hidden' : ''}"><input type="checkbox" data-select="${esc(item.key)}" ${selected.has(item.key) ? 'checked' : ''} aria-label="انتخاب ${esc(item.title)}">${thumb(item)}<div class="admin-video-info"><strong>${esc(item.title)}</strong><small>${item.size ? `${fa((item.size / 1048576).toFixed(1))} MB` : ''} ${item.featured ? '· منتخب' : ''}</small></div><div class="admin-video-actions">${status(item)}${item.blob && !item.demo ? `<button type="button" class="button button--secondary button--small" data-transcode="${esc(item.key)}">بهینه‌سازی</button>` : ''}<button type="button" class="button button--secondary button--small" data-edit="${esc(item.key)}">ویرایش</button><button type="button" class="button button--secondary button--small" data-toggle="${esc(item.key)}">${item.hidden || item.removed ? 'نمایش' : 'مخفی'}</button><button type="button" class="button button--danger button--small" data-remove="${esc(item.key)}">${item.removed ? 'بازگردانی' : 'حذف'}</button></div></article>`).join('');
    $('#admin-empty').hidden = list.length > 0; $('#admin-empty').textContent = adminQuery || visibility !== 'all' ? 'با این فیلتر ویدیویی پیدا نشد.' : 'هنوز ویدیویی در گالری نیست. از Blob انتخاب کنید یا ویدیو اضافه کنید.';
    $('#select-all').checked = list.length > 0 && list.every(item => selected.has(item.key)); $('#selected-count').textContent = `${fa(selected.size)} انتخاب شده`;
    $('#video-tab-count').textContent = fa(items.filter(item => !item.removed).length);
  }
  function renderSettings() { const form = $('#settings-form'); for (const [key, value] of Object.entries(state.settings)) { const field = form.elements.namedItem(key); if (!field) continue; if (field.type === 'checkbox') field.checked = !!value; else field.value = value ?? ''; } }
  function render() { refreshItems(); renderVideos(); if (tab === 'settings') renderSettings(); }
  function option(value, label, selected) { return `<option value="${esc(value)}" ${selected ? 'selected' : ''}>${esc(label)}</option>`; }
  function setError(el, error) { el.hidden = false; el.textContent = error?.message || String(error); }
  function editorUrl(value, demo) { return demo && value.startsWith('/') && !value.startsWith('//') ? new URL(value, location.origin).href : value; }

  async function load() {
    if (!D.isOwner()) return;
    $('#login-panel').hidden = true; $('#admin-workspace').hidden = false; $('#logout').hidden = false; $('#admin-status').hidden = false;
    const [saved, result] = await Promise.allSettled([D.loadState(), D.inventory()]);
    state = saved.status === 'fulfilled' ? saved.value : C.normalizeState();
    if (result.status === 'fulfilled') { inventory = result.value.videos; demo = !!result.value.demo; $('#inventory-status').textContent = `${fa(result.value.total ?? inventory.filter(C.isVideo).length)} ویدیو در Vercel Blob${demo ? ' · پیش‌نمایش محلی' : ''}`; }
    else $('#inventory-status').textContent = 'فهرست Blob در دسترس نیست؛ دکمه به‌روزرسانی را بزنید.';
    loaded = true; render();
  }

  function itemEditor(key = '') {
    const item = items.find(value => value.key === key) || {};
    modal(key ? 'ویرایش ویدیو' : 'افزودن ویدیو', `<form id="video-form" class="editor-form"><label>عنوان ویدیو<input name="title" maxlength="160" value="${esc(item.title || '')}" placeholder="عنوان دلخواه"></label><label>لینک مستقیم ویدیو<input name="src" type="${item.demo ? 'text' : 'url'}" value="${esc(item.src || '')}" placeholder="https://…" dir="ltr" ${item.blob && key ? 'readonly' : ''}></label><label>ترتیب دستی<input name="order" type="number" min="0" max="999999" value="${item.order ?? ''}" placeholder="مثلاً ۱"></label><label>لینک تصویر کاور (اختیاری)<input name="poster" type="${item.demo ? 'text' : 'url'}" value="${esc(item.poster || '')}" placeholder="https://…" dir="ltr"></label><label>یا آپلود تصویر کاور<input name="posterFile" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif"></label><div class="editor-checks"><label><input type="checkbox" name="featured" ${item.featured ? 'checked' : ''}>منتخب</label><label><input type="checkbox" name="hidden" ${item.hidden ? 'checked' : ''}>مخفی در گالری</label></div><div class="editor-actions">${item.blob && key && !item.demo ? '<button type="button" id="delete-blob" class="button button--danger">حذف دائمی از Blob</button>' : ''}<button type="button" class="button button--secondary" data-cancel>انصراف</button><button type="submit" class="button button--primary">ذخیره ویدیو</button></div><p id="editor-error" class="form-error" hidden></p></form>`);
    $('#video-form').addEventListener('submit', async event => { event.preventDefault(); const form = event.currentTarget; const submit = form.querySelector('[type=submit]'); submit.disabled = true; try { const rawSrc = form.elements.src.value.trim(), src = editorUrl(rawSrc, item.demo); if (!C.isHttpUrl(src)) throw new Error('لینک مستقیم ویدیو باید با https یا http شروع شود.'); const matching = inventory.find(value => C.isVideo(value) && editorUrl(value.url || value.src || '', item.demo) === src); const nextKey = key || (matching ? C.keyOf(matching) : `manual:${C.uniqueId()}`); let poster = form.elements.poster.value.trim(); if (poster && !C.isHttpUrl(editorUrl(poster, item.demo))) throw new Error('لینک تصویر معتبر نیست.'); const file = form.elements.posterFile.files[0]; if (file) poster = (await uploadFile(file, true)).url; await save(next => { const previous = next.items[nextKey] || {}; next.items[nextKey] = { ...previous, title: form.elements.title.value.trim() || C.titleFromPath(src), src: rawSrc, featured: form.elements.featured.checked, hidden: form.elements.hidden.checked, aspect: 'portrait', order: form.elements.order.value ? +form.elements.order.value : null, poster, removed: false, manual: previous.manual ?? !matching, blob: !!matching || !!previous.blob, uploadedAt: previous.uploadedAt || item.uploadedAt || new Date().toISOString() }; }); close(); } catch (error) { setError($('#editor-error'), error); } finally { submit.disabled = false; } });
    if ($('#delete-blob')) $('#delete-blob').addEventListener('click', async () => { if (!confirm('این فایل برای همیشه از Vercel Blob حذف می‌شود و قابل بازگشت نیست. ادامه می‌دهید؟')) return; try { await D.deleteBlob(key); inventory = inventory.filter(value => C.keyOf(value) !== key); await save(next => { delete next.items[key]; }, 'فایل از Vercel Blob حذف شد.'); close(); } catch (error) { setError($('#editor-error'), error); } });
  }

  function uploadEditor() {
    modal('آپلود ویدیو به Vercel Blob', `<form id="upload-form" class="editor-form"><label>فایل ویدیو<input name="video" type="file" accept="video/*,.mp4,.mov,.webm,.m4v,.mkv" required></label><label>عنوان (اختیاری)<input name="title" maxlength="160" placeholder="عنوان دلخواه"></label><p class="editor-hint">آپلود مستقیم به فضای Blob انجام می‌شود. برای ویدیوهای بزرگ از آپلود چندبخشی استفاده می‌شود.</p><progress id="upload-progress" class="upload-progress" value="0" max="100" hidden></progress><p id="editor-error" class="form-error" hidden></p><div class="editor-actions"><button type="button" class="button button--secondary" data-cancel>انصراف</button><button type="submit" class="button button--primary">آپلود و افزودن</button></div></form>`);
    $('#upload-form').addEventListener('submit', async event => { event.preventDefault(); const form = event.currentTarget, file = form.elements.video.files[0]; if (!file) return; const submit = form.querySelector('[type=submit]'); submit.disabled = true; try { const result = await uploadFile(file, false, progress => { const bar = $('#upload-progress'); if (bar) { bar.hidden = false; bar.value = progress; } }); const key = result.pathname || result.url; await save(next => { next.items[key] = { title: form.elements.title.value.trim() || C.titleFromPath(file.name), src: result.url, pathname: key, manual: true, blob: true, uploadedAt: new Date().toISOString(), hidden: false, removed: false, featured: false, aspect: 'portrait' }; }, 'ویدیو آپلود و به گالری اضافه شد.'); inventory = [{ key, pathname: key, url: result.url, contentType: file.type, uploadedAt: new Date().toISOString(), size: file.size }, ...inventory.filter(value => C.keyOf(value) !== key)]; refreshItems(); render(); close(); D.transcodeBlob(key).then(r => toast(r.skipped ? 'ویدیو آپلود شد (از قبل سازگار بود).' : 'ویدیو آپلود و بهینه‌سازی شد.')).catch(() => toast('ویدیو آپلود شد اما بهینه‌سازی خودکار ناموفق بود؛ از دکمه بهینه‌سازی استفاده کنید.')); } catch (error) { setError($('#editor-error'), error); } finally { submit.disabled = false; } });
  }
  async function uploadFile(file, poster = false, progress) {
    if (!window.GalleryBlobUpload) throw new Error('ماژول آپلود آماده نیست؛ صفحه را تازه کنید.');
    if (file.size > (poster ? 10 : 1024) * 1024 * 1024) throw new Error(poster ? 'حجم تصویر نباید بیشتر از ۱۰ مگابایت باشد.' : 'حجم ویدیو نباید بیشتر از یک گیگابایت باشد.');
    const current = await D.activeSession(); if (!D.isOwner(current)) throw new Error('ابتدا وارد حساب مالک شوید.');
    const clean = file.name.normalize('NFKC').replace(/[^\p{L}\p{N}._-]/gu, '-').replace(/-+/g, '-').slice(0, 120) || (poster ? 'poster.jpg' : 'video.mp4');
    const pathname = `gallery/${poster ? 'posters' : 'videos'}/${clean}`;
    return window.GalleryBlobUpload(pathname, file, { access: 'public', handleUploadUrl: '/api/gallery', multipart: !poster && file.size > 20 * 1024 * 1024, headers: { Authorization: `Bearer ${current.access_token}` }, contentType: file.type || undefined, onUploadProgress: value => { if (progress) progress(value.percentage || 0); } });
  }

  function blobPicker() {
    const list = inventory.filter(C.isVideo);
    if (!list.length) return toast('ویدیویی در فضای Blob پیدا نشد یا اتصال در دسترس نیست.');
    modal('انتخاب ویدیو از Vercel Blob', `<form id="blob-form" class="editor-form"><p class="editor-hint">ویدیوهای موجود در فضای Blob را انتخاب کنید؛ فایل‌های جدید به‌صورت خودکار هم در گالری دیده می‌شوند.</p><div class="upload-list">${list.map(item => { const key = C.keyOf(item), existing = state.items[key] || {}; return `<label class="upload-choice"><input type="checkbox" name="blob" value="${esc(key)}"><span>${esc(existing.title || C.titleFromPath(key))}</span><small>${existing.removed ? 'حذف از گالری' : existing.hidden ? 'مخفی' : 'در گالری'}</small></label>`; }).join('')}</div><p id="editor-error" class="form-error" hidden></p><div class="editor-actions"><button type="button" class="button button--secondary" data-cancel>انصراف</button><button type="submit" class="button button--primary">افزودن انتخاب‌شده‌ها</button></div></form>`);
    $('#blob-form').addEventListener('submit', async event => { event.preventDefault(); const keys = [...event.currentTarget.querySelectorAll('[name=blob]:checked')].map(el => el.value); if (!keys.length) return setError($('#editor-error'), 'حداقل یک ویدیو انتخاب کنید.'); try { await save(next => { for (const key of keys) next.items[key] = { ...(next.items[key] || {}), hidden: false, removed: false }; }, 'ویدیوهای انتخاب‌شده به گالری اضافه شدند.'); close(); } catch (error) { setError($('#editor-error'), error); } });
  }
  async function transcodeOne(key, button) {
    if (button) { button.disabled = true; button.textContent = 'در حال بهینه‌سازی…'; }
    try { const r = await D.transcodeBlob(key); toast(r.skipped ? 'این ویدیو از قبل سازگار بود.' : 'ویدیو بهینه‌سازی شد؛ حالا در همه مرورگرها پخش می‌شود.'); }
    catch (error) { toast(error.message); }
    finally { if (button) { button.disabled = false; button.textContent = 'بهینه‌سازی'; } }
  }
  async function transcodeAll() {
    const targets = items.filter(item => item.blob && !item.demo && !item.removed);
    if (!targets.length) return toast('ویدیوی Blob برای بهینه‌سازی پیدا نشد.');
    const btn = $('#transcode-all'); btn.disabled = true;
    const statusEl = $('#inventory-status'); let done = 0, skipped = 0, failedCount = 0;
    for (let i = 0; i < targets.length; i++) {
      statusEl.textContent = `در حال بهینه‌سازی ${fa(i + 1)} از ${fa(targets.length)}…`;
      try { const r = await D.transcodeBlob(targets[i].key); if (r.skipped) skipped++; else done++; }
      catch { failedCount++; }
    }
    statusEl.textContent = `${fa(targets.length)} ویدیو در Vercel Blob${demo ? ' · پیش‌نمایش محلی' : ''}`;
    btn.disabled = false;
    toast(`بهینه‌سازی تمام شد: ${fa(done)} تبدیل، ${fa(skipped)} از قبل سازگار${failedCount ? `، ${fa(failedCount)} ناموفق` : ''}.`);
  }
  function toggleItem(key) { const item = items.find(value => value.key === key); if (!item) return; const hidden = item.removed ? false : !item.hidden; save(next => { next.items[key] = { ...(next.items[key] || {}), hidden, removed: false }; }, hidden ? 'ویدیو مخفی شد.' : 'ویدیو نمایش داده می‌شود.').catch(error => toast(error.message)); }
  function removeItem(key) { const item = items.find(value => value.key === key); if (!item) return; if (item.removed) return save(next => { next.items[key] = { ...(next.items[key] || {}), removed: false, hidden: false }; }, 'ویدیو بازگردانده شد.').catch(error => toast(error.message)); if (!confirm(`«${item.title}» فقط از گالری حذف شود؟ فایل اصلی در Vercel Blob باقی می‌ماند.`)) return; save(next => { next.items[key] = { ...(next.items[key] || {}), removed: true }; }, 'ویدیو از گالری حذف شد؛ فایل اصلی باقی ماند.').catch(error => toast(error.message)); }
  function bulk(action) { if (!selected.size) return toast('ابتدا یک یا چند ویدیو انتخاب کنید.'); save(next => { for (const key of selected) { const previous = next.items[key] || {}; next.items[key] = { ...previous, hidden: action === 'hide', removed: false }; } }).catch(error => toast(error.message)); }

  $('#login-form').addEventListener('submit', async event => { event.preventDefault(); const button = event.currentTarget.querySelector('[type=submit]'); button.disabled = true; $('#login-error').hidden = true; try { await D.login($('#login-email').value.trim(), $('#login-password').value); await load(); } catch (error) { setError($('#login-error'), error); } finally { button.disabled = false; } });
  $('#signup').addEventListener('click', async () => { const email = $('#login-email').value.trim(), password = $('#login-password').value; if (email.toLowerCase() !== D.OWNER) return setError($('#login-error'), 'ثبت‌نام فقط با ایمیل مالک سایت مجاز است.'); if (!email || !password) return setError($('#login-error'), 'ایمیل و رمز را وارد کنید.'); try { await D.signup(email, password); toast('اگر ایمیل تأیید ارسال شد، آن را باز کنید و سپس وارد شوید.'); } catch (error) { setError($('#login-error'), error); } });
  $('#logout').addEventListener('click', () => { D.logout(); $('#login-panel').hidden = false; $('#admin-workspace').hidden = true; $('#logout').hidden = true; $('#admin-status').hidden = true; $('#login-password').value = ''; loaded = false; });
  $$('.admin-tabs button').forEach(button => button.addEventListener('click', () => setTab(button.dataset.tab)));
  $('#admin-search').addEventListener('input', event => { adminQuery = event.target.value.trim(); renderVideos(); }); $('#admin-visibility').addEventListener('change', event => { visibility = event.target.value; renderVideos(); });
  $('#select-all').addEventListener('change', event => { const list = C.filterVideos(items, { query: adminQuery, sort: 'newest' }).filter(item => visibility === 'all' || (visibility === 'visible' && !item.hidden && !item.removed) || (visibility === 'hidden' && item.hidden && !item.removed) || (visibility === 'removed' && item.removed)); for (const item of list) if (event.target.checked) selected.add(item.key); else selected.delete(item.key); renderVideos(); });
  $('#bulk-hide').addEventListener('click', () => bulk('hide')); $('#bulk-show').addEventListener('click', () => bulk('show'));
  $('#admin-videos').addEventListener('click', event => { const button = event.target.closest('button'); if (!button) return; if (button.dataset.transcode) transcodeOne(button.dataset.transcode, button); else if (button.dataset.edit) itemEditor(button.dataset.edit); else if (button.dataset.toggle) toggleItem(button.dataset.toggle); else if (button.dataset.remove) removeItem(button.dataset.remove); });
  $('#admin-videos').addEventListener('change', event => { if (!event.target.dataset.select) return; if (event.target.checked) selected.add(event.target.dataset.select); else selected.delete(event.target.dataset.select); $('#selected-count').textContent = `${fa(selected.size)} انتخاب شده`; });
  $('#add-video').addEventListener('click', () => { modal('افزودن ویدیو', '<div class="editor-actions"><button type="button" id="choose-upload" class="button button--primary">آپلود فایل ویدیو</button><button type="button" id="choose-url" class="button button--secondary">افزودن با لینک مستقیم</button><button type="button" id="choose-blob" class="button button--secondary">انتخاب از Blob</button></div>'); $('#choose-upload').addEventListener('click', uploadEditor); $('#choose-url').addEventListener('click', () => itemEditor()); $('#choose-blob').addEventListener('click', blobPicker); }); $('#from-blob').addEventListener('click', blobPicker);
  $('#transcode-all').addEventListener('click', transcodeAll); $('#refresh-inventory').addEventListener('click', async () => { const button = $('#refresh-inventory'); button.disabled = true; try { const value = await D.inventory(true); inventory = value.videos; demo = !!value.demo; $('#inventory-status').textContent = `${fa(value.total ?? inventory.filter(C.isVideo).length)} ویدیو در Vercel Blob${demo ? ' · پیش‌نمایش محلی' : ''}`; render(); toast('فهرست ویدیوها به‌روز شد.'); } catch (error) { toast(error.message); } finally { button.disabled = false; } });
  $('#settings-form').addEventListener('submit', async event => { event.preventDefault(); const form = event.currentTarget; try { await save(next => { for (const [key, value] of Object.entries(C.DEFAULT_SETTINGS)) { const field = form.elements.namedItem(key); if (!field) continue; if (typeof value === 'boolean') next.settings[key] = field.checked; else if (key === 'columns') next.settings[key] = Math.max(3, Math.min(6, Number(field.value) || 5)); else next.settings[key] = field.value.trim(); } }); } catch (error) { toast(error.message); } });
  $('#dialog-close').addEventListener('click', close); dialog.addEventListener('click', event => { if (event.target === dialog || event.target.closest('[data-cancel]')) close(); });
  if (D.isOwner()) load();
})();
