const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const binary = require('@sparticuz/chromium');
const C = require('../gallery-core.js');

(async () => {
  const base = process.env.GALLERY_TEST_URL || 'http://127.0.0.1:3000';
  fs.mkdirSync(path.join(__dirname, '..', '.cache'), { recursive: true });
  const libs = await require('@sparticuz/chromium/build/lambdafs.js').default.inflate(path.join(path.dirname(require.resolve('@sparticuz/chromium/package.json')), 'bin', 'al2023.tar.br'));
  process.env.LD_LIBRARY_PATH = [path.join(libs, 'lib'), process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  const browser = await chromium.launch({ executablePath: await binary.executablePath(), args: binary.args, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, locale: 'fa-IR' });
  let remote = { categories: C.DEFAULT_CATEGORIES, items: {}, settings: {} }, revision = 0;
  const errors = [];
  await context.route('https://jspgikjakrqhvkgrkdku.supabase.co/**', async route => {
    const request = route.request(); const url = new URL(request.url());
    if (url.pathname.startsWith('/auth/v1/token')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'test-token', refresh_token: 'test-refresh', expires_in: 3600, user: { email: 'hnmodeq@gmail.com' } }) });
    if (url.pathname.startsWith('/rest/v1/gallery_data')) {
      if (request.method() === 'PATCH') { const data = request.postDataJSON(); remote = data.data; revision = data.revision; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 1, data: remote, revision }]) }); }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 1, data: remote, revision }]) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' }); // gallery IS the homepage now
  await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.gallery-card').count(), 11);
  assert.equal(await page.locator('#gallery-empty').isVisible(), false);
  // clean page: no hero/toolbar/meta/end chrome, no nav, no card overlays or in-card preview videos
  assert.equal(await page.locator('.gallery-hero, .gallery-toolbar, .gallery-meta, #gallery-end, .gallery-nav, #gallery-title').count(), 0);
  assert.equal(await page.locator('.card-preview, .card-duration, .card-badge').count(), 0);
  assert.equal(await page.locator('.card-caption small, .card-caption > svg').count(), 0);
  assert.ok(await page.locator('.gallery-card img').count() > 0);
  const portrait = async locator => locator.evaluateAll(elements => elements.map(el => { const rect = el.getBoundingClientRect(); return { width: rect.width, height: rect.height, ratio: rect.width / rect.height }; }));
  const assertPortrait = boxes => { assert.ok(boxes.length); for (const box of boxes) { assert.ok(box.width > 0 && box.height > 0); assert.ok(Math.abs(box.ratio - 9 / 16) < .015, `Expected 9:16, got ${box.width}x${box.height}`); } };
  assertPortrait(await portrait(page.locator('.gallery-card')));
  assert.equal(await page.locator('.gallery-card').first().evaluate(el => el.matches(':hover')), false);
  await page.locator('.gallery-card').first().click(); await page.waitForSelector('#video-dialog[open]');
  assert.equal(await page.locator('#video-dialog').getAttribute('aria-label'), 'پخش ویدیو: پارالاکس ۲.۵بعدی');
  assert.equal(await page.locator('#video-dialog aside, #video-dialog .video-nav, #video-dialog #share-video').count(), 0);
  assert.equal(await page.locator('#video-dialog video').count(), 1);
  assert.equal(await page.locator('#gallery-video').evaluate(video => video.controls && video.playsInline), true);
  assertPortrait(await portrait(page.locator('#video-dialog')));
  assertPortrait(await portrait(page.locator('#gallery-video')));
  await page.waitForFunction(() => { const video = document.querySelector('#gallery-video'); return video.readyState >= 2 && !video.paused && video.currentTime > 0; }, null, { timeout: 20000 });
  const beforePlayer = await page.locator('#gallery-video').evaluate(video => video.currentTime); await page.waitForTimeout(350); assert.ok(await page.locator('#gallery-video').evaluate(video => video.currentTime) > beforePlayer);
  await page.screenshot({ path: path.join(__dirname, '..', '.cache', 'gallery-player.png') });
  await page.keyboard.press('Escape'); assert.equal(await page.locator('#video-dialog').isVisible(), false);
    await page.screenshot({ path: path.join(__dirname, '..', '.cache', 'gallery-desktop.png'), fullPage: true });
  await page.goto(`${base}/?video=demo-1.mp4`, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('#video-dialog[open]');
  await page.waitForFunction(() => { const video = document.querySelector('#gallery-video'); return video.readyState >= 2 && !video.paused && video.currentTime > 0; }, null, { timeout: 20000 });
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('#video-dialog').open && !new URLSearchParams(location.search).has('video'));
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await page.locator('.gallery-card').count(), 11);
  assertPortrait(await portrait(page.locator('.gallery-card')));
  await page.locator('.gallery-card').first().click(); await page.waitForSelector('#video-dialog[open]');
  assertPortrait(await portrait(page.locator('#video-dialog')));
  assertPortrait(await portrait(page.locator('#gallery-video')));
  await page.waitForFunction(() => { const video = document.querySelector('#gallery-video'); return video.readyState >= 2 && !video.paused && video.currentTime > 0; }, null, { timeout: 20000 });
  await page.locator('#close-video').click(); await page.waitForFunction(() => !document.querySelector('#video-dialog').open);
  await page.screenshot({ path: path.join(__dirname, '..', '.cache', 'gallery-mobile.png'), fullPage: true });
  await page.locator('.gallery-card').last().scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  
  const admin = await context.newPage(); admin.on('pageerror', error => errors.push(error.message));
  await admin.goto(`${base}/gallery-admin`, { waitUntil: 'networkidle' });
  assert.equal(await admin.locator('#login-panel').isVisible(), true);
  await admin.locator('#login-email').fill('hnmodeq@gmail.com'); await admin.locator('#login-password').fill('test-password'); await admin.locator('#login-form button[type=submit]').click();
  await admin.waitForSelector('#admin-workspace:not([hidden])'); await admin.waitForSelector('.admin-video');
  assert.equal(await admin.locator('#transcode-all').count(), 1);
  assert.equal(await admin.locator('.admin-video').count(), 11);
  assert.equal(await admin.locator('[data-tab=categories]').count(), 0);
  await admin.locator('[data-tab=videos]').click(); await admin.locator('.admin-video').first().locator('[data-toggle]').click(); await admin.waitForFunction(() => document.querySelector('.admin-video .status').textContent === 'مخفی');
  assert.equal(remote.items['demo-1.mp4'].hidden, true);
  await admin.locator('.admin-video').first().locator('[data-toggle]').click(); await admin.waitForFunction(() => document.querySelector('.admin-video .status').textContent === 'نمایش');
  assert.equal(remote.items['demo-1.mp4'].hidden, false);
  await admin.locator('.admin-video').first().locator('[data-edit]').click();
  assert.equal(await admin.locator('#video-form [name=aspect]').count(), 0);
  assert.equal(await admin.locator('#video-form [name=categories], #video-form [name=description]').count(), 0);
  await admin.locator('#video-form button[type=submit]').click(); await admin.waitForFunction(() => !document.querySelector('#admin-dialog').open);
  assert.equal(remote.items['demo-1.mp4'].aspect, 'portrait');
  await admin.locator('[data-tab=settings]').click(); await admin.locator('[name=loop]').check(); await admin.locator('[name=autoplay]').uncheck(); await admin.locator('#settings-form button[type=submit]').click(); await admin.waitForFunction(() => !document.querySelector('#settings-form button').disabled); assert.equal(remote.settings.loop, true); assert.equal(remote.settings.autoplay, false);
  assert.equal(await admin.locator('#settings-form [name=showSearch], #settings-form [name=showTitles], #settings-form [name=title], #settings-form [name=subtitle], #settings-form [name=autoPreview]').count(), 0);
  await admin.screenshot({ path: path.join(__dirname, '..', '.cache', 'gallery-admin.png'), fullPage: true });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.gallery-card .card-preview').count(), 0);
  await page.locator('.gallery-card').first().click(); await page.waitForSelector('#video-dialog[open]');
  await page.waitForFunction(() => { const video = document.querySelector('#gallery-video'); return video.readyState >= 2 && !video.paused && video.currentTime > 0; }, null, { timeout: 20000 });
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  await browser.close(); console.log('Browser tests passed: clean gallery home, player, mobile and admin CRUD.');
})().catch(error => { console.error(error); process.exit(1); });
