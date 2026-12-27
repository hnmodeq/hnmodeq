const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../gallery-core.js');
const api = require('../api/gallery.js')._internals;

const videos = [
  { pathname: 'motion-graphics/first.mp4', url: 'https://example.com/first.mp4', contentType: 'video/mp4', uploadedAt: '2026-01-02' },
  { pathname: 'editing/second.webm', url: 'https://example.com/second.webm', contentType: 'video/webm', uploadedAt: '2026-01-01' },
  { pathname: 'motion-graphics/first.jpg', url: 'https://example.com/first.jpg', contentType: 'image/jpeg' },
  { pathname: 'gallery/posters/unused.jpg', url: 'https://example.com/unused.jpg', contentType: 'image/jpeg' }
];

test('recognizes video and image files without treating posters as videos', () => {
  assert.equal(C.isVideo(videos[0]), true); assert.equal(C.isVideo(videos[1]), true); assert.equal(C.isVideo(videos[2]), false); assert.equal(C.isImage(videos[2]), true); assert.equal(api.isVideo(videos[0]), true); assert.equal(api.isVideo(videos[2]), false);
});
test('merges 100+ videos, infers categories and matches posters', () => {
  const inventory = Array.from({ length: 125 }, (_, index) => ({ pathname: `motion-graphics/video-${index}.mp4`, url: `https://example.com/${index}.mp4`, contentType: 'video/mp4' }));
  const items = C.mergeVideos(inventory, { categories: C.DEFAULT_CATEGORIES, items: {} });
  assert.equal(items.length, 125); assert.deepEqual(items[0].categories, ['motion']);
  const merged = C.mergeVideos(videos, { categories: C.DEFAULT_CATEGORIES, items: {} }); assert.equal(merged.length, 2); assert.equal(merged[0].poster, 'https://example.com/first.jpg'); assert.deepEqual(merged[1].categories, ['editing']);
});
test('hidden and removed items are separate and admin can restore them', () => {
  const state = { categories: C.DEFAULT_CATEGORIES, items: { 'motion-graphics/first.mp4': { hidden: true }, 'editing/second.webm': { removed: true } } };
  assert.equal(C.mergeVideos(videos, state).length, 0); assert.equal(C.mergeVideos(videos, state, true).length, 2); assert.equal(C.mergeVideos(videos, state, true)[1].removed, true);
});
test('explicit empty categories stay empty and manual items can be added', () => {
  const state = C.normalizeState({ categories: [], items: { manual: { manual: true, src: 'https://example.com/manual.mp4', title: 'Manual', categories: [] } } });
  assert.deepEqual(state.categories, []); assert.equal(C.mergeVideos([], state)[0].title, 'Manual');
});
test('search, featured and sort are deterministic', () => {
  const state = { categories: C.DEFAULT_CATEGORIES, items: { 'motion-graphics/first.mp4': { featured: true, title: 'آلفا' }, 'editing/second.webm': { title: 'بتا' } } };
  const items = C.mergeVideos(videos, state); assert.equal(C.filterVideos(items, { category: 'featured' })[0].title, 'آلفا'); assert.equal(C.filterVideos(items, { query: 'بتا' })[0].title, 'بتا'); assert.equal(C.filterVideos(items, { sort: 'oldest' })[0].title, 'بتا');
});
test('all card aspects stay 9:16 regardless of legacy settings or metadata', () => {
  const examples = [{}, { aspect: 'square' }, { aspect: 'landscape', width: 1920, height: 1080 }, { aspect: 'tall', width: 720, height: 1280 }];
  for (const [index, item] of examples.entries()) assert.equal(C.aspectFor(item, index), 9 / 16);
  assert.deepEqual(C.PATTERN, [9 / 16]);
  const merged = C.mergeVideos([{ ...videos[0], aspect: 'wide', width: 1920, height: 1080 }], { items: { 'motion-graphics/first.mp4': { aspect: 'square' } } });
  assert.equal(merged[0].aspect, 'portrait');
  assert.equal(C.normalizeState({}).settings.autoplay, true); assert.equal(C.normalizeState({ settings: { columns: 9 } }).settings.columns, 9);
});
test('safe URLs, titles, durations and fallback poster URLs', () => {
  assert.equal(C.isHttpUrl('https://example.com/a.mp4'), true); assert.equal(C.isHttpUrl('javascript:alert(1)'), false); assert.equal(C.titleFromPath('folder/my_video.mp4'), 'My Video'); assert.equal(C.formatDuration(65), '1:05'); assert.equal(C.posterFor({ key: 'x/y.mp4', blob: true }), '/api/gallery?poster=x%2Fy.mp4'); assert.equal(C.esc('<x>'), '&lt;x&gt;');
});

const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
test('gallery is the homepage and no hover play icon exists', () => {
  // root / serves the gallery page (index.html contains the gallery markup)
  const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(home, /id="gallery-grid"/);
  assert.match(home, /<title>[^<]*گالری/);
  // previous portfolio homepage preserved at home.html
  assert.match(fs.readFileSync(path.join(root, 'home.html'), 'utf8'), /styles\.css/);
  // no play icon markup or hover reveal anywhere in the gallery code
  for (const f of ['gallery.js', 'gallery.css']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    assert.equal(src.includes('card-play'), false, `${f} must not contain a hover play icon`);
  }
  // card clicks resolve via grid delegation (whole card is one target)
  const js = fs.readFileSync(path.join(root, 'gallery.js'), 'utf8');
  assert.match(js, /grid\.addEventListener\('click'/);
  assert.match(js, /closest\('\.gallery-card'\)/);
  // clean homepage: no hero/toolbar/meta/end chrome, no nav, no card overlays or in-card previews
  for (const gone of ['gallery-hero', 'gallery-toolbar', 'gallery-meta', 'gallery-end', 'gallery-nav']) assert.equal(home.includes(gone), false, `index.html must not contain ${gone}`);
  for (const gone of ['card-duration', 'card-badge', 'card-preview']) assert.equal(js.includes(gone), false, `gallery.js must not contain ${gone}`);
  assert.match(js, /sectionId/);
  assert.match(js, /applyBrand/);
  const apiSrc = fs.readFileSync(path.join(root, 'api/gallery.js'), 'utf8');
  assert.match(apiSrc, /action === 'login'/);
  assert.match(apiSrc, /gallery\/state\.json/);
  // /gallery permanently redirects to / ; /home keeps the old portfolio
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.ok(vercel.redirects.some(r => r.source === '/gallery' && r.destination === '/' && r.permanent === true));
});

test('api exposes codec probe and HEVC-to-H264 transcode', () => {
  assert.equal(typeof api.probeStream, 'function');
  assert.equal(typeof api.transcodeToH264, 'function');
  const src = fs.readFileSync(path.join(root, 'api/gallery.js'), 'utf8');
  assert.match(src, /action === 'transcode'/);
  assert.match(src, /libx264/);
  const data = fs.readFileSync(path.join(root, 'gallery-data.js'), 'utf8');
  assert.match(data, /transcodeBlob/);
});
