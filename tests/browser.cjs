const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const binary = require('@sparticuz/chromium');
const C = require('../gallery-core.js');

(async () => {
  const base = process.env.GALLERY_TEST_URL || 'http://127.0.0.1:3000';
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
  await page.goto(`${base}/gallery`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.gallery-card').count(), 11);
  assert.equal(await page.locator('#gallery-empty').isVisible(), false);
  assert.equal(await page.locator('.filter-chip').count(), 7);
  assert.equal(await page.locator('#gallery-demo').isVisible(), true);
  await page.locator('[data-category="motion"]').click(); assert.equal(await page.locator('.gallery-card').count(), 4);
  await page.locator('[data-category="all"]').click();
  await page.locator('#gallery-search').fill('کالر'); assert.equal(await page.locator('.gallery-card').count(), 1);
  await page.locator('#clear-search').click(); assert.equal(await page.locator('.gallery-card').count(), 11);
  await page.locator('.gallery-card').first().click(); await page.waitForSelector('#video-dialog[open]');
  await page.waitForFunction(() => document.querySelector('#gallery-video').readyState >= 2, { timeout: 15000 });
  assert.equal(await page.locator('#video-title').textContent(), 'پارالاکس ۲.۵بعدی');
  await page.keyboard.press('ArrowLeft'); assert.equal(await page.locator('#video-title').textContent(), 'موشن دوبعدی');
  await page.keyboard.press('Escape'); assert.equal(await page.locator('#video-dialog').isVisible(), false);
  fs.mkdirSync(path.join(__dirname, '..', '.cache'), { recursive: true });
  await page.screenshot({ path: path.join(__dirname, '..', '.cache', 'gallery-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await page.locator('.gallery-card').count(), 11);
  await page.screenshot({ path: path.join(__dirname, '..', '.cache', 'gallery-mobile.png'), fullPage: true });

  const admin = await context.newPage(); admin.on('pageerror', error => errors.push(error.message));
  await admin.goto(`${base}/gallery-admin`, { waitUntil: 'networkidle' });
  assert.equal(await admin.locator('#login-panel').isVisible(), true);
  await admin.locator('#login-email').fill('hnmodeq@gmail.com'); await admin.locator('#login-password').fill('test-password'); await admin.locator('#login-form button[type=submit]').click();
  await admin.waitForSelector('#admin-workspace:not([hidden])'); await admin.waitForSelector('.admin-video');
  assert.equal(await admin.locator('.admin-video').count(), 11);
  await admin.locator('[data-tab=categories]').click(); await admin.locator('#add-category').click(); await admin.locator('#category-form [name=name]').fill('نمونه تست'); await admin.locator('#category-form [name=slug]').fill('test'); await admin.locator('#category-form button[type=submit]').click(); await admin.waitForFunction(() => document.querySelectorAll('.admin-category').length === 6);
  assert.equal(remote.categories.at(-1).name, 'نمونه تست');
  await admin.locator('[data-tab=videos]').click(); await admin.locator('.admin-video').first().locator('[data-toggle]').click(); await admin.waitForFunction(() => document.querySelector('.admin-video .status').textContent === 'مخفی');
  assert.equal(remote.items['demo-1.mp4'].hidden, true);
  await admin.locator('[data-tab=settings]').click(); await admin.locator('[name=hoverPreview]').uncheck(); await admin.locator('#settings-form button[type=submit]').click(); await admin.waitForFunction(() => !document.querySelector('#settings-form button').disabled); assert.equal(remote.settings.hoverPreview, false);
  await admin.screenshot({ path: path.join(__dirname, '..', '.cache', 'gallery-admin.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await browser.close(); console.log('Browser tests passed: gallery, filters, search, player, mobile and admin CRUD.');
})().catch(error => { console.error(error); process.exit(1); });
