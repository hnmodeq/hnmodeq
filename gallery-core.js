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
  const DEFAULT_SETTINGS = {
    title: 'گالری ویدیوها', subtitle: 'از اولین فریم تا آخرین کات؛ اینجا کاری که دوستش دارم را می‌بینید.',
    columns: 5, sort: 'featured', hoverPreview: true, showTitles: true, showCategories: true,
    showDuration: true, showCounts: true, showSearch: true, showFeatured: true, autoplay: true, loop: false, muted: false
  };
  const VIDEO_EXT = /\.(mp4|m4v|mov|webm|ogv|ogg|avi|mkv|mpeg|mpg|3gp)(?:$|[?#])/i;
  const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif)(?:$|[?#])/i;
  const ASPECTS = { portrait: 0.75, tall: 0.62, square: 1, landscape: 1.35, wide: 1.65 };
  const PATTERN = [0.76, 1, 0.83, 1.22, 0.92, 0.72, 1.08, 0.82, 1.25, 0.9, 0.76, 1.04];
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
      settings: { ...DEFAULT_SETTINGS, ...(state.settings && typeof state.settings === 'object' ? state.settings : {}) }
    };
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
        description: safe(item.description), categories: Array.isArray(item.categories) ? item.categories : inferred, featured: !!item.featured, hidden: !!item.hidden, aspect: safe(item.aspect, 'auto'), order: item.order ?? null, duration: Number(item.duration) || 0, width: item.width || 0, height: item.height || 0, demo: !!item.demo,
        uploadedAt: item.uploadedAt || item.createdAt || '', size: item.size || 0, poster: safe(item.poster) || (match ? safe(match.url || match.src) : ''),
        blob: item.blob !== false && !item.demo, ...override, key
      });
      if (!map.get(key).src) map.delete(key);
    }
    for (const [key, item] of Object.entries(state.items)) {
      if (!item || typeof item !== 'object' || !item.manual || (item.removed && !includeHidden) || map.has(key)) continue;
      if (!safe(item.src)) continue;
      map.set(key, { key, title: titleFromPath(key), description: '', categories: [], featured: false, hidden: false, aspect: 'auto', order: null, duration: 0, uploadedAt: '', size: 0, poster: '', blob: false, ...item, key });
    }
    return [...map.values()].filter(item => includeHidden || !item.hidden).map(item => ({
      ...item, title: safe(item.title) || titleFromPath(item.key), categories: Array.isArray(item.categories) ? item.categories.filter(id => state.categories.some(c => c.id === id)) : []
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

  function aspectFor(item, index = 0) {
    if (ASPECTS[item.aspect]) return ASPECTS[item.aspect];
    if (Number(item.width) > 0 && Number(item.height) > 0) return Math.max(0.68, Math.min(1.6, +item.width / +item.height));
    return PATTERN[index % PATTERN.length];
  }

  function posterFor(item) {
    if (safe(item.poster)) return item.poster;
    if (item.blob && item.key && !item.demo) return `/api/gallery?poster=${encodeURIComponent(item.key)}`;
    return '';
  }

  function categoryNames(item, categories) { return (item.categories || []).map(id => categories.find(c => c.id === id)?.name).filter(Boolean); }
  function uniqueId() { return globalThis.crypto?.randomUUID?.() || `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
  function isHttpUrl(value) { try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:'; } catch { return false; } }

  return { DEFAULT_CATEGORIES, DEFAULT_SETTINGS, ASPECTS, PATTERN, safe, fa, esc, normalize, normalizeState, isVideo, isImage, stem, titleFromPath, inferCategories, keyOf, mergeVideos, filterVideos, formatDuration, aspectFor, posterFor, categoryNames, uniqueId, isHttpUrl };
});
