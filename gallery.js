(() => {
  'use strict';
  const C = window.GalleryCore, D = window.GalleryData;
  const $ = selector => document.querySelector(selector);
  const icons = {
    all: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
    featured: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
    motion: '<path d="M13 3 4 14h7l-1 7 10-11h-7l1-7Z"/>', edit: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14m10-14v14M3 9h4m-4 6h4m10-6h4m-4 6h4"/>', color: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v5m0 6v5M4 12h5m6 0h5"/>', spark: '<path d="m12 3 2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1L12 3ZM20 3v4m-2-2h4"/>', social: '<path d="M5 5h14v11H9l-4 3V5Z"/><path d="M8 9h8m-8 3h5"/>', category: '<path d="M3 7h7l2 2h9v9H3V7Z"/><path d="M3 7V5h7l2 2"/>', play: '<path d="m8 5 11 7-11 7V5Z" fill="currentColor" stroke="none"/>', arrow: '<path d="M19 12H5m0 0 6 6m-6-6 6-6"/>'
  };
  const svg = (name, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${icons[name] || icons.category}</svg>`;
  let state = C.normalizeState(), inventory = [], items = [], visible = [], category = 'all', query = '', sort = 'featured', demo = false, failed = false;
  let activeKey = '', opener = null, resizeFrame = 0, previewFrame = 0, loadToken = 0;
  const grid = $('#gallery-grid'), filters = $('#gallery-filters'), search = $('#gallery-search'), sortSelect = $('#gallery-sort'), dialog = $('#video-dialog'), player = $('#gallery-video');
  const previews = new Map();
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    entries.forEach(entry => { const record = previews.get(entry.target); if (record) updatePreview(record, entry.isIntersecting); });
  }, { rootMargin: '120px 0px', threshold: 0.01 }) : null;

  function updatePreview(record, visible) {
    if (record.visible === visible) return;
    record.visible = visible;
    if (visible) startPreview(record); else pausePreview(record);
  }
  function fallbackPoster(record) {
    const image = record.image;
    if (!image || image.getAttribute('src') || !image.dataset.poster) return;
    image.src = image.dataset.poster;
  }
  function startPreview(record) {
    if (!record.visible || dialog.open || document.hidden || !record.item.src) return;
    const video = record.video;
    if (!state.settings.autoPreview) {
      if (record.image?.dataset.poster) fallbackPoster(record);
      else if (!record.image && !video.getAttribute('src')) { video.src = record.item.src; video.preload = 'metadata'; video.load(); }
      return;
    }
    if (!video.getAttribute('src')) video.src = record.item.src;
    video.muted = true; video.loop = true; video.preload = 'auto';
    if (video.paused) { const promise = video.play(); if (promise) promise.catch(() => {}); }
    if (record.image?.dataset.poster && !record.image.getAttribute('src') && !record.timer && video.readyState < 2) record.timer = setTimeout(() => { record.timer = null; if (record.visible && !dialog.open && video.readyState < 2) fallbackPoster(record); }, 4000);
  }
  function pausePreview(record, release = false) {
    clearTimeout(record.timer); record.timer = null;
    record.video.pause();
    if (release) { if (record.video.getAttribute('src')) { record.video.removeAttribute('src'); record.video.load(); } }
    else record.video.preload = 'none';
  }
  function pausePreviews() { for (const record of previews.values()) pausePreview(record); }
  function resumePreviews() { for (const record of previews.values()) if (record.visible) startPreview(record); }
  function clearPreviews() { for (const [el, record] of previews) { if (observer) observer.unobserve(el); pausePreview(record, true); } previews.clear(); }
  function checkPreviews() {
    if (observer) return;
    for (const [el, record] of previews) { const rect = el.getBoundingClientRect(); updatePreview(record, rect.bottom > -120 && rect.top < innerHeight + 120 && rect.right > 0 && rect.left < innerWidth); }
  }
  function schedulePreviews() { if (observer) return; cancelAnimationFrame(previewFrame); previewFrame = requestAnimationFrame(checkPreviews); }
  function params() { const p = new URLSearchParams(location.search); return { category: p.get('category') || 'all', video: p.get('video') || '', q: p.get('q') || '' }; }
  function updateUrl(key, replace = false) { const url = new URL(location.href); if (key) url.searchParams.set('video', key); else url.searchParams.delete('video'); if (category !== 'all') url.searchParams.set('category', category); else url.searchParams.delete('category'); if (query) url.searchParams.set('q', query); else url.searchParams.delete('q'); history[replace ? 'replaceState' : 'pushState']({}, '', `${url.pathname}${url.search}`); }
  function setHeading() {
    const title = C.safe(state.settings.title) || C.DEFAULT_SETTINGS.title;
    const index = title.lastIndexOf(' ');
    if (title === C.DEFAULT_SETTINGS.title) $('#gallery-title').innerHTML = 'گالری <span>ویدیوها</span><i>.</i>';
    else if (index > 0) $('#gallery-title').innerHTML = `${C.esc(title.slice(0, index))} <span>${C.esc(title.slice(index + 1))}</span><i>.</i>`;
    else $('#gallery-title').innerHTML = `${C.esc(title)}<i>.</i>`;
    $('#gallery-subtitle').textContent = state.settings.subtitle || '';
    $('#gallery-subtitle').hidden = !state.settings.subtitle;
    $('#gallery-search-wrap').hidden = !state.settings.showSearch;
    $('#gallery-count').parentElement.hidden = !state.settings.showCounts;
  }

  function renderFilters() {
    const available = items;
    const all = { id: 'all', name: 'همه ویدیوها', icon: 'all', count: available.length };
    const featured = { id: 'featured', name: 'منتخب‌ها', icon: 'featured', count: available.filter(item => item.featured).length };
    const list = [all, ...(state.settings.showFeatured ? [featured] : []), ...state.categories.map(cat => ({ ...cat, count: available.filter(item => item.categories.includes(cat.id)).length }))];
    filters.innerHTML = list.map(cat => `<button type="button" class="filter-chip${cat.id === category ? ' is-active' : ''}" data-category="${C.esc(cat.id)}" aria-pressed="${cat.id === category}">${svg(cat.icon)}<span>${C.esc(cat.name)}</span>${state.settings.showCounts && cat.id === 'all' ? `<span class="chip-count">${C.fa(cat.count)}</span>` : ''}</button>`).join('');
  }

  function columns() { const width = grid.clientWidth; const wanted = Number(state.settings.columns) || 5; if (width < 620) return 2; if (width < 850) return Math.min(wanted, 3); if (width < 1120) return Math.min(wanted, 4); return Math.max(2, Math.min(6, wanted)); }
  function layout() {
    if (grid.clientWidth) grid.style.setProperty('--columns', columns());
    schedulePreviews();
  }
  function scheduleLayout() { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(layout); }

  function card(item, index) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = `gallery-card${!state.settings.showTitles ? ' card--no-title' : ''}${!state.settings.showCategories ? ' card--no-category' : ''}`;
    el.dataset.key = item.key; el.dataset.ratio = C.aspectFor(item); el.setAttribute('aria-label', `پخش ویدیو: ${item.title}`);
    const poster = C.posterFor(item), duration = C.formatDuration(item.duration), names = C.categoryNames(item, state.categories);
    const imageSource = item.poster ? `src="${C.esc(poster)}"` : poster ? `data-poster="${C.esc(poster)}"` : '';
    el.innerHTML = `<div class="card-fallback" aria-hidden="true">${svg('play')}</div>${poster ? `<img ${imageSource} alt="" loading="${index < 5 ? 'eager' : 'lazy'}" decoding="async" ${index < 5 && item.poster ? 'fetchpriority="high"' : ''}>` : ''}<video class="card-preview" muted autoplay loop playsinline preload="none" tabindex="-1" aria-hidden="true"></video><div class="card-shade"></div>${item.featured ? `<span class="card-badge">${svg('featured')}منتخب</span>` : ''}${duration && state.settings.showDuration ? `<span class="card-duration">${C.esc(duration)}</span>` : ''}<span class="card-caption"><div><strong>${C.esc(item.title)}</strong><small>${C.esc(names.join(' / ') || 'ویدیو')}</small></div>${svg('arrow')}</span>`;
    const image = el.querySelector('img'), video = el.querySelector('video');
    video.autoplay = !!state.settings.autoPreview;
    const record = { el, video, image, item, visible: false, timer: null };
    previews.set(el, record);
    if (!item.poster) el.classList.add('no-poster');
    if (image) {
      image.addEventListener('error', () => { image.hidden = true; if (!el.classList.contains('is-previewing')) el.classList.add('no-poster'); }, { once: true });
      image.addEventListener('load', () => { image.hidden = false; el.classList.remove('no-poster'); });
    }
    video.addEventListener('loadeddata', () => {
      el.classList.add('is-previewing'); el.classList.remove('no-poster'); clearTimeout(record.timer); record.timer = null;
      if (Number.isFinite(video.duration) && video.duration > 0 && !item.duration) { item.duration = video.duration; if (state.settings.showDuration) { let badge = el.querySelector('.card-duration'); if (!badge) { badge = document.createElement('span'); badge.className = 'card-duration'; el.append(badge); } badge.textContent = C.formatDuration(item.duration); } }
    });
    video.addEventListener('playing', () => el.classList.add('is-previewing'));
    video.addEventListener('error', () => { if (video.getAttribute('src')) { el.classList.remove('is-previewing'); if (!image || image.hidden) el.classList.add('no-poster'); fallbackPoster(record); } });
    if (observer) observer.observe(el);
    return el;
  }

  function skeletons() { const count = innerWidth < 620 ? 6 : 15; clearPreviews(); grid.innerHTML = ''; for (let i = 0; i < count; i++) { const el = document.createElement('div'); el.className = 'gallery-skeleton'; el.dataset.ratio = C.aspectFor(); el.setAttribute('aria-hidden', 'true'); grid.append(el); } scheduleLayout(); }
  function render() {
    visible = C.filterVideos(items, { category, query, sort });
    clearPreviews(); grid.replaceChildren(); grid.setAttribute('aria-busy', 'false'); grid.style.minHeight = '';
    $('#gallery-count').textContent = failed ? 'ارتباط با فضای ویدیوها برقرار نشد' : query ? `${C.fa(visible.length)} نتیجه برای «${query}»` : category === 'all' ? `${C.fa(visible.length)} ویدیو در گالری` : `${C.fa(visible.length)} ویدیو در این دسته`;
    $('#gallery-empty').hidden = visible.length > 0;
    $('#gallery-end').hidden = !visible.length;
    if (!visible.length) { $('#empty-title').textContent = failed ? 'ارتباط با فضای ویدیوها برقرار نشد.' : inventory.length || items.length ? 'ویدیویی پیدا نشد.' : 'هنوز ویدیویی در گالری نیست.'; $('#empty-text').textContent = failed ? 'لطفاً دوباره تلاش کنید؛ اگر مشکل ادامه داشت، اتصال Vercel Blob را بررسی کنید.' : inventory.length || items.length ? 'یک دسته یا عبارت دیگر را امتحان کنید.' : 'وقتی ویدیویی اضافه شود، اینجا دیده می‌شود.'; $('#empty-action').textContent = failed ? 'تلاش دوباره' : 'نمایش همه ویدیوها'; if (!failed && !inventory.length && !items.length) $('#empty-action').hidden = true; else $('#empty-action').hidden = false; }
    visible.forEach((item, index) => grid.append(card(item, index))); scheduleLayout();
  }

  async function load() {
    const token = ++loadToken; failed = false; grid.setAttribute('aria-busy', 'true'); skeletons(); $('#gallery-empty').hidden = true; $('#gallery-end').hidden = true;
    const [stateResult, inventoryResult] = await Promise.allSettled([D.loadState(), D.inventory()]);
    if (token !== loadToken) return;
    if (stateResult.status === 'fulfilled') state = stateResult.value; else state = C.normalizeState();
    if (inventoryResult.status === 'fulfilled') { inventory = inventoryResult.value.videos; demo = !!inventoryResult.value.demo; } else { inventory = []; failed = true; demo = false; }
    items = C.mergeVideos(inventory, state);
    if (category !== 'all' && category !== 'featured' && !state.categories.some(item => item.id === category)) category = 'all';
    sort = state.settings.sort || 'featured'; if (![...sortSelect.options].some(o => o.value === sort)) sort = 'featured'; sortSelect.value = sort;
    $('#gallery-demo').hidden = !demo; setHeading(); renderFilters(); render();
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
    if (dialog.open && activeKey === key) { updateUrl(key, replace); return; }
    if (source) opener = source;
    pausePreviews();
    if (!dialog.open) { try { dialog.showModal(); } catch { dialog.setAttribute('open', ''); } }
    showVideo(item, !!source); updateUrl(key, replace);
  }
  function closeVideo() { if (!dialog.open) return; dialog.close(); if (params().video) updateUrl('', true); }
  dialog.addEventListener('close', () => { player.pause(); player.removeAttribute('src'); delete player.dataset.src; player.load(); activeKey = ''; if (params().video) updateUrl('', true); if (opener?.isConnected) opener.focus(); opener = null; resumePreviews(); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeVideo(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) closeVideo(); });
  $('#close-video').addEventListener('click', closeVideo);
  player.addEventListener('error', () => {
    if (!dialog.open || !player.error || !player.dataset.src) return;
    let matches = false;
    try { matches = new URL(player.getAttribute('src') || '', location.href).href === new URL(player.dataset.src, location.href).href; } catch { matches = player.getAttribute('src') === player.dataset.src; }
    if (!matches || player.readyState >= 2) { $('#video-error').hidden = true; player.hidden = false; return; }
    $('#video-error').hidden = false; player.hidden = true;
  });
  player.addEventListener('playing', () => { $('#video-error').hidden = true; player.hidden = false; });
  // Grid-level click delegation: any click landing on a card (video,
  // poster, caption — anywhere) resolves to that card and opens it.
  grid.addEventListener('click', event => {
    const el = event.target.closest('.gallery-card');
    if (!el) return;
    const record = previews.get(el);
    if (record) openVideo(record.item.key, el);
    else if (el.dataset.key) openVideo(el.dataset.key, el);
  });
  filters.addEventListener('click', event => { const button = event.target.closest('[data-category]'); if (!button) return; category = button.dataset.category; renderFilters(); render(); updateUrl('', true); });
  search.addEventListener('input', () => { query = search.value.trim(); $('#clear-search').hidden = !query; render(); updateUrl('', true); });
  $('#clear-search').addEventListener('click', () => { search.value = ''; query = ''; $('#clear-search').hidden = true; render(); updateUrl('', true); search.focus(); });
  sortSelect.addEventListener('change', () => { sort = sortSelect.value; render(); });
  $('#empty-action').addEventListener('click', () => { if (failed) { load(); return; } category = 'all'; query = ''; search.value = ''; $('#clear-search').hidden = true; renderFilters(); render(); updateUrl('', true); });
  window.addEventListener('popstate', () => { const value = params(); category = value.category; query = value.q; search.value = query; $('#clear-search').hidden = !query; renderFilters(); render(); if (value.video) openVideo(value.video, null, true); else if (dialog.open) dialog.close(); });
  window.addEventListener('scroll', schedulePreviews, { passive: true }); window.addEventListener('resize', schedulePreviews);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pausePreviews(); else resumePreviews(); });
  if ('ResizeObserver' in window) new ResizeObserver(scheduleLayout).observe(grid); else window.addEventListener('resize', scheduleLayout);
  const initial = params(); category = initial.category; query = initial.q; search.value = query; $('#clear-search').hidden = !query;
  load();
})();
