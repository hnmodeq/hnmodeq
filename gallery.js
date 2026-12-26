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
  let activeKey = '', opener = null, hoverTimer = null, resizeFrame = 0, toastTimer = null, loadToken = 0;
  const grid = $('#gallery-grid'), filters = $('#gallery-filters'), search = $('#gallery-search'), sortSelect = $('#gallery-sort'), dialog = $('#video-dialog'), player = $('#gallery-video');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    entries.forEach(entry => { if (entry.isIntersecting) { const video = entry.target; if (video.dataset.load === '1') { video.preload = 'metadata'; video.load(); video.dataset.load = '0'; observer.unobserve(video); } } });
  }, { rootMargin: '260px' }) : null;

  function toast(message) { const el = $('#gallery-toast'); el.textContent = message; el.classList.add('is-visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600); }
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
    if (!grid.children.length) return;
    const columnCount = columns(), gap = innerWidth <= 620 ? 9 : innerWidth <= 850 ? 12 : 15;
    const width = (grid.clientWidth - gap * (columnCount - 1)) / columnCount;
    if (width <= 0) return;
    const heights = Array(columnCount).fill(0);
    grid.style.setProperty('--columns', columnCount);
    for (const card of grid.children) {
      const ratio = Number(card.dataset.ratio) || 0.8;
      const height = Math.round(width / ratio);
      let column = 0; for (let i = 1; i < columnCount; i++) if (heights[i] < heights[column]) column = i;
      const top = heights[column];
      card.style.setProperty('--column', column + 1);
      card.style.setProperty('--row', top + 1);
      card.style.setProperty('--span', height);
      card.style.setProperty('--ratio', ratio);
      heights[column] = top + height + gap;
    }
    grid.style.minHeight = `${Math.max(...heights) - gap}px`;
  }
  function scheduleLayout() { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(layout); }

  function card(item, index) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = `gallery-card${!state.settings.showTitles ? ' card--no-title' : ''}${!state.settings.showCategories ? ' card--no-category' : ''}`;
    el.dataset.key = item.key; el.dataset.ratio = C.aspectFor(item, index); el.style.setProperty('--ratio', el.dataset.ratio); el.setAttribute('aria-label', `پخش ویدیو: ${item.title}`);
    const poster = C.posterFor(item), duration = C.formatDuration(item.duration), names = C.categoryNames(item, state.categories);
    el.innerHTML = `<div class="card-fallback" aria-hidden="true">${svg('play')}</div>${poster ? `<img src="${C.esc(poster)}" alt="" loading="${index < 5 ? 'eager' : 'lazy'}" decoding="async" ${index < 5 ? 'fetchpriority="high"' : ''}>` : ''}<video class="card-preview" muted playsinline preload="none" tabindex="-1" aria-hidden="true" data-load="${poster ? '0' : '1'}"></video><div class="card-shade"></div>${item.featured ? `<span class="card-badge">${svg('featured')}منتخب</span>` : ''}${duration && state.settings.showDuration ? `<span class="card-duration">${C.esc(duration)}</span>` : ''}<span class="card-play">${svg('play')}</span><span class="card-caption"><div><strong>${C.esc(item.title)}</strong><small>${C.esc(names.join(' / ') || 'ویدیو')}</small></div>${svg('arrow')}</span>`;
    const image = el.querySelector('img'), preview = el.querySelector('video');
    if (image) {
      image.addEventListener('error', () => { image.hidden = true; el.classList.add('no-poster'); if (item.src) { preview.dataset.load = '1'; preview.src = item.src; preview.preload = 'none'; if (observer) observer.observe(preview); else { preview.preload = 'metadata'; preview.load(); } } }, { once: true });
      image.addEventListener('load', () => { if (item.aspect === 'auto' && item.width && item.height) { el.dataset.ratio = C.aspectFor(item, index); scheduleLayout(); } });
    } else if (item.src) { el.classList.add('no-poster'); preview.src = item.src; if (observer) observer.observe(preview); else { preview.preload = 'metadata'; preview.load(); } }
    preview.addEventListener('loadeddata', () => {
      if (!image || image.hidden) { el.classList.add('is-previewing'); preview.currentTime = Math.min(.15, Number.isFinite(preview.duration) ? preview.duration / 2 : .15); }
      if (Number.isFinite(preview.duration) && preview.duration > 0 && !item.duration) { item.duration = preview.duration; if (state.settings.showDuration) { let badge = el.querySelector('.card-duration'); if (!badge) { badge = document.createElement('span'); badge.className = 'card-duration'; el.append(badge); } badge.textContent = C.formatDuration(item.duration); } }
    });
    preview.addEventListener('error', () => { if (!image || image.hidden) el.classList.add('no-poster'); });
    el.addEventListener('click', () => openVideo(item.key, el));
    if (finePointer.matches && !reduceMotion.matches && state.settings.hoverPreview && item.src) {
      el.addEventListener('pointerenter', () => { clearTimeout(hoverTimer); hoverTimer = setTimeout(() => { if (!el.matches(':hover')) return; if (!preview.src) preview.src = item.src; preview.preload = 'metadata'; preview.muted = true; preview.loop = true; const promise = preview.play(); if (promise) promise.then(() => el.classList.add('is-previewing')).catch(() => {}); }, 220); });
      el.addEventListener('pointerleave', () => { clearTimeout(hoverTimer); preview.pause(); preview.currentTime = 0; el.classList.remove('is-previewing'); if (image && !image.hidden) { preview.removeAttribute('src'); preview.load(); } });
    }
    return el;
  }

  function skeletons() { const count = innerWidth < 620 ? 6 : 15; grid.innerHTML = ''; for (let i = 0; i < count; i++) { const el = document.createElement('div'); el.className = 'gallery-skeleton'; el.dataset.ratio = C.PATTERN[i % C.PATTERN.length]; el.style.setProperty('--ratio', el.dataset.ratio); el.setAttribute('aria-hidden', 'true'); grid.append(el); } scheduleLayout(); }
  function render() {
    visible = C.filterVideos(items, { category, query, sort });
    grid.replaceChildren(); grid.setAttribute('aria-busy', 'false'); grid.style.minHeight = '';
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

  function currentIndex() { return visible.findIndex(item => item.key === activeKey); }
  function showVideo(item) {
    if (!item) return;
    activeKey = item.key; player.pause(); player.removeAttribute('src'); player.load(); $('#video-error').hidden = true; player.hidden = false;
    player.poster = C.posterFor(item); player.loop = !!state.settings.loop; player.muted = !!state.settings.muted; player.src = item.src; player.preload = 'metadata';
    $('#video-title').textContent = item.title; $('#video-description').textContent = item.description || ''; $('#video-description').hidden = !item.description;
    const names = C.categoryNames(item, state.categories); $('#video-categories').innerHTML = names.map(name => `<span>${C.esc(name)}</span>`).join('');
    $('#video-index').textContent = `${C.fa(currentIndex() + 1)} / ${C.fa(visible.length)}`;
    $('#video-direct').href = item.src; $('#video-download').href = item.src;
    $('#previous-video').disabled = visible.length < 2; $('#next-video').disabled = visible.length < 2;
    if (state.settings.autoplay) { const promise = player.play(); if (promise) promise.catch(() => {}); }
  }
  function openVideo(key, source = null, replace = false) {
    const item = visible.find(video => video.key === key) || items.find(video => video.key === key);
    if (!item) return;
    if (!visible.some(video => video.key === key)) { visible = [...visible, item]; }
    if (source) opener = source;
    if (!dialog.open) dialog.showModal();
    showVideo(item); updateUrl(key, replace);
  }
  function moveVideo(direction) { const index = currentIndex(); if (index < 0 || visible.length < 2) return; const next = (index + direction + visible.length) % visible.length; showVideo(visible[next]); updateUrl(visible[next].key, true); }
  function closeVideo() { if (!dialog.open) return; dialog.close(); }
  dialog.addEventListener('close', () => { player.pause(); player.removeAttribute('src'); player.load(); activeKey = ''; if (params().video) updateUrl('', true); if (opener?.isConnected) opener.focus(); opener = null; });
  dialog.addEventListener('click', event => { if (event.target === dialog) closeVideo(); });
  $('#close-video').addEventListener('click', closeVideo); $('#previous-video').addEventListener('click', () => moveVideo(-1)); $('#next-video').addEventListener('click', () => moveVideo(1));
  document.addEventListener('keydown', event => { if (!dialog.open) return; if (event.key === 'ArrowRight') { event.preventDefault(); moveVideo(-1); } if (event.key === 'ArrowLeft') { event.preventDefault(); moveVideo(1); } });
  player.addEventListener('error', () => { if (player.getAttribute('src')) { $('#video-error').hidden = false; player.hidden = true; } });
  $('#share-video').addEventListener('click', async () => { const url = new URL(location.href); url.searchParams.set('video', activeKey); try { if (navigator.share) await navigator.share({ title: $('#video-title').textContent, url: url.href }); else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url.href); toast('لینک ویدیو کپی شد.'); } else { const field = document.createElement('textarea'); field.value = url.href; document.body.append(field); field.select(); document.execCommand('copy'); field.remove(); toast('لینک ویدیو کپی شد.'); } } catch (error) { if (error.name !== 'AbortError') toast('کپی لینک انجام نشد.'); } });
  filters.addEventListener('click', event => { const button = event.target.closest('[data-category]'); if (!button) return; category = button.dataset.category; renderFilters(); render(); updateUrl('', true); });
  search.addEventListener('input', () => { query = search.value.trim(); $('#clear-search').hidden = !query; render(); updateUrl('', true); });
  $('#clear-search').addEventListener('click', () => { search.value = ''; query = ''; $('#clear-search').hidden = true; render(); updateUrl('', true); search.focus(); });
  sortSelect.addEventListener('change', () => { sort = sortSelect.value; render(); });
  $('#empty-action').addEventListener('click', () => { if (failed) { load(); return; } category = 'all'; query = ''; search.value = ''; $('#clear-search').hidden = true; renderFilters(); render(); updateUrl('', true); });
  window.addEventListener('popstate', () => { const value = params(); category = value.category; query = value.q; search.value = query; $('#clear-search').hidden = !query; renderFilters(); render(); if (value.video) openVideo(value.video, null, true); else if (dialog.open) dialog.close(); });
  if ('ResizeObserver' in window) new ResizeObserver(scheduleLayout).observe(grid); else window.addEventListener('resize', scheduleLayout);
  const initial = params(); category = initial.category; query = initial.q; search.value = query; $('#clear-search').hidden = !query;
  load();
})();
