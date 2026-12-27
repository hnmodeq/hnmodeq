(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GalleryCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_CATEGORIES = [
    { id: 'motion', name: 'موشن گرافیک', icon: 'motion', slug: 'motion-graphics' },
    { id: 'editing', name: 'ادیت ویدیو', icon: 'edit', slug: 'video-editing' },
    { id: 'color', name: 'کالر گریدینگ', icon: 'color', slug: 'color-grading' },
    { id: 'ai', name: 'هوش مصنوعی', icon: 'spark', slug: 'ai' },
    { id: 'social', name: 'محتوای اجتماعی', icon: 'social', slug: 'social-media' }
  ];
  const DEFAULT_SETTINGS = { columns: 5, autoplay: true, loop: false, muted: false, brandFa: 'حسین مدق', brandEn: 'HNMODEQ STUDIO', brandImage: '', sectionsSeeded: false };
  const VIDEO_EXT = /\.(mp4|m4v|mov|webm|ogv|ogg|avi|mkv|mpeg|mpg|3gp)(?:$|[?#])/i;
  const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif)(?:$|[?#])/i;
  const PORTRAIT_RATIO = 9 / 16;
  // Keep legacy keys compatible; all gallery cards now share the same portrait ratio.
  const ASPECTS = { portrait: PORTRAIT_RATIO, tall: PORTRAIT_RATIO, square: PORTRAIT_RATIO, landscape: PORTRAIT_RATIO, wide: PORTRAIT_RATIO };
  const PATTERN = [PORTRAIT_RATIO];
  const ALIASES = {
    motion: ['motion', 'موشن', 'animation', 'animate', '2d', '3d', 'گرافیک'],
    editing: ['edit', 'ادیت', 'تدوین', 'montage', 'video-edit', 'cut'],
    color: ['color', 'colour', 'کالر', 'grading', 'گرید', 'lut'],
    ai: ['ai', 'هوش', 'artificial', 'generative', 'vfx', 'افکت'],
    social: ['social', 'instagram', 'reel', 'short', 'اجتماعی', 'اینستاگرام', 'tiktok']
  };
  const safe = (value, fallback = '') => typeof value === 'string' ? value.trim() : fallback;
  const fa = value => String(value ?? '').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  const normalize = value => String(value ?? '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').toLocaleLowerCase('fa').trim();

  function normalizeState(raw) {
    const state = raw && typeof raw === 'object' ? raw : {};
    return {
      categories: Array.isArray(state.categories) ? state.categories.filter(c => c && typeof c === 'object' && c.id && c.name) : DEFAULT_CATEGORIES.map(c => ({ ...c })),
      items: state.items && typeof state.items === 'object' && !Array.isArray(state.items) ? state.items : {},
      sections: Array.isArray(state.sections) ? state.sections.filter(section => section && typeof section === 'object' && section.id) : [],
      settings: { ...DEFAULT_SETTINGS, ...(state.settings && typeof state.settings === 'object' ? state.settings : {}) }
    };
  }

  const DEFAULT_SECTION_NAMES = [['بخش اول', 'SECTION 1'], ['بخش دوم', 'SECTION 2'], ['بخش سوم', 'SECTION 3'], ['بخش چهارم', 'SECTION 4']];
  function hashKey(value) {
    const text = String(value || '');
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
    // Finalizer mix so similar keys (demo-1.mp4, demo-2.mp4, ...) spread evenly.
    hash ^= hash >>> 16; hash = Math.imul(hash, 0x7feb352d); hash ^= hash >>> 15; hash = Math.imul(hash, 0x846ca68b); hash ^= hash >>> 16;
    return hash >>> 0;
  }
  // One-time starter layout: until the owner saves from the admin
  // (settings.sectionsSeeded), top the section list up to four default
  // sections and deterministically distribute every video without a
  // valid section among them, so the homepage never renders empty
  // just because videos are unassigned. Existing valid assignments
  // are preserved. This is a view-time derivation only; nothing is
  // persisted until the admin saves.
  function seedInitialSections(items, sections, settings) {
    const list = Array.isArray(items) ? items : [];
    const secs = (Array.isArray(sections) ? sections : []).map(section => ({ ...section }));
    if (!list.length || settings?.sectionsSeeded === true) return { sections: secs, items: list };
    while (secs.length < 4) {
      const index = secs.length;
      const [nameFa, nameEn] = DEFAULT_SECTION_NAMES[index] || [`بخش ${index + 1}`, `SECTION ${index + 1}`];
      let id = `default-section-${index + 1}`;
      let suffix = 1;
      while (secs.some(section => section.id === id)) id = `default-section-${index + 1}-${++suffix}`;
      secs.push({ id, nameFa, nameEn, description: '' });
    }
    const ids = new Set(secs.map(section => section.id));
    const seeded = list.map(item => {
      if (item.sectionId && ids.has(item.sectionId)) return item;
      return { ...item, sectionId: secs[hashKey(item.key) % secs.length].id };
    });
    return { sections: secs, items: seeded };
  }

  function isVideo(blob) {
    if (!blob) return false;
    const path = safe(blob.pathname || blob.url || blob.src);
    if (path.startsWith('gallery/posters/') || path.includes('/.')) return false;
    return (typeof blob.contentType === 'string' && /^video\//i.test(blob.contentType)) || VIDEO_EXT.test(path);
  }

  function isImage(blob) {
    if (!blob) return false;
    const path = safe(blob.pathname || blob.url || blob.src);
    return (typeof blob.contentType === 'string' && /^image\//i.test(blob.contentType)) || IMAGE_EXT.test(path);
  }

  function stem(path) {
    let name = safe(path).split('?')[0].replace(/^.*\//, '').replace(/\.[^.]+$/, '');
    try { name = decodeURIComponent(name); } catch { /* encoded names can stay as-is */ }
    return name.replace(/[-_](?:[A-Za-z0-9]{8,16})$/, '').replace(/[_-]+/g, ' ').toLocaleLowerCase('en').trim();
  }

  function titleFromPath(path) {
    const raw = safe(path).split('?')[0].split('/').pop() || 'ویدیو بدون عنوان';
    let title = raw.replace(/\.[^.]+$/, '');
    try { title = decodeURIComponent(title); } catch { /* use original */ }
    title = title.replace(/[-_](?:[A-Za-z0-9]{8,16})$/, '').replace(/[_-]+/g, ' ').trim();
    title = title.replace(/\b[a-f0-9]{12,}\b/gi, '').replace(/\s+/g, ' ').trim();
    if (!title) return 'ویدیو بدون عنوان';
    if (/^\d+$/.test(title)) return `ویدیو ${fa(title)}`;
    if (/^[a-z\d\s]+$/i.test(title)) return title.replace(/\b\w/g, char => char.toUpperCase());
    return title;
  }

  function inferCategories(path, categories) {
    const normalized = normalize(path);
    return categories.filter(category => {
      const aliases = ALIASES[category.id] || [];
      return [category.id, category.slug, category.name, ...aliases].filter(Boolean).some(alias => {
        const text = normalize(alias);
        if (!text) return false;
        if (text.length <= 2) return new RegExp(`(^|[^a-z])${text}([^a-z]|$)`, 'i').test(normalized);
        return normalized.includes(text);
      });
    }).map(category => category.id);
  }

  function keyOf(item) { return safe(item.key || item.pathname || item.url || item.src); }

  function mergeVideos(inventory, rawState, includeHidden = false) {
    const state = normalizeState(rawState);
    const list = Array.isArray(inventory) ? inventory : [];
    const images = list.filter(isImage);
    const map = new Map();
    for (const item of list.filter(isVideo)) {
      const key = keyOf(item);
      if (!key || map.has(key)) continue;
      const override = state.items[key] || {};
      if (override.removed && !includeHidden) continue;
      const match = images.find(image => {
        const name = stem(image.pathname || image.url || image.src);
        const videoName = stem(item.pathname || item.url || item.src);
        return name === videoName || name === `${videoName} poster` || name === `${videoName} thumbnail` || name === `${videoName} thumb`;
      });
      const inferred = inferCategories(key, state.categories);
      map.set(key, {
        key, src: safe(item.url || item.src), pathname: safe(item.pathname || key), title: safe(item.title) || titleFromPath(key),
        description: safe(item.description), categories: Array.isArray(item.categories) ? item.categories : inferred, featured: !!item.featured, hidden: !!item.hidden, aspect: 'portrait', order: item.order ?? null, duration: Number(item.duration) || 0, width: item.width || 0, height: item.height || 0, demo: !!item.demo,
        uploadedAt: item.uploadedAt || item.createdAt || '', size: item.size || 0, poster: safe(item.poster) || (match ? safe(match.url || match.src) : ''),
        blob: item.blob !== false && !item.demo, ...override, key
      });
      if (!map.get(key).src) map.delete(key);
    }
    for (const [key, item] of Object.entries(state.items)) {
      if (!item || typeof item !== 'object' || !item.manual || (item.removed && !includeHidden) || map.has(key)) continue;
      if (!safe(item.src)) continue;
      map.set(key, { key, title: titleFromPath(key), description: '', categories: [], featured: false, hidden: false, aspect: 'portrait', order: null, duration: 0, uploadedAt: '', size: 0, poster: '', blob: false, ...item, key });
    }
    return [...map.values()].filter(item => includeHidden || !item.hidden).map(item => ({
      ...item, title: safe(item.title) || titleFromPath(item.key), aspect: 'portrait', categories: Array.isArray(item.categories) ? item.categories.filter(id => state.categories.some(c => c.id === id)) : []
    }));
  }

  function filterVideos(items, options = {}) {
    const { category = 'all', query = '', sort = 'featured' } = options;
    const term = normalize(query);
    const list = items.filter(item => {
      if (category === 'featured' && !item.featured) return false;
      if (category !== 'all' && category !== 'featured' && !(item.categories || []).includes(category)) return false;
      if (!term) return true;
      return normalize([item.title, item.description, item.pathname, ...(item.categories || [])].join(' ')).includes(term);
    });
    const date = item => Date.parse(item.uploadedAt || '') || 0;
    list.sort((a, b) => {
      if (sort === 'oldest') return date(a) - date(b) || a.title.localeCompare(b.title, 'fa');
      if (sort === 'title') return a.title.localeCompare(b.title, 'fa');
      if (sort === 'manual') return (Number(a.order) || 999999) - (Number(b.order) || 999999) || date(b) - date(a);
      if (sort === 'featured' && !!a.featured !== !!b.featured) return a.featured ? -1 : 1;
      return date(b) - date(a) || a.title.localeCompare(b.title, 'fa');
    });
    return list;
  }

  function formatDuration(value) {
    if (!Number.isFinite(+value) || +value <= 0) return '';
    const seconds = Math.floor(+value);
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function aspectFor() { return PORTRAIT_RATIO; }

  function posterFor(item) {
    if (safe(item.poster)) return item.poster;
    if (item.blob && item.key && !item.demo) return `/api/gallery?poster=${encodeURIComponent(item.key)}`;
    return '';
  }

  function categoryNames(item, categories) { return (item.categories || []).map(id => categories.find(c => c.id === id)?.name).filter(Boolean); }
  function uniqueId() { return globalThis.crypto?.randomUUID?.() || `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
  function isHttpUrl(value) { try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:'; } catch { return false; } }

  return { DEFAULT_CATEGORIES, DEFAULT_SETTINGS, ASPECTS, PATTERN, PORTRAIT_RATIO, safe, fa, esc, normalize, normalizeState, seedInitialSections, DEFAULT_SECTION_NAMES, isVideo, isImage, stem, titleFromPath, inferCategories, keyOf, mergeVideos, filterVideos, formatDuration, aspectFor, posterFor, categoryNames, uniqueId, isHttpUrl };
});
