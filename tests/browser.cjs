const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const binary = require('@sparticuz/chromium');
const C = require('../gallery-core.js');

(async () => {
  const base = process.env.GALLERY_TEST_URL || 'http://127.0.0.1:3000';
  fs.mkdirSync(path.join(__dirname, '..', '.cache'), { recursive: true });
  fs.rmSync(path.join(__dirname, '..', '.cache', 'gallery-state.json'), { force: true });
  const libs = await require('@sparticuz/chromium/build/lambdafs.js').default.inflate(path.join(path.dirname(require.resolve('@sparticuz/chromium/package.json')), 'bin', 'al2023.tar.br'));
  process.env.LD_LIBRARY_PATH = [path.join(libs, 'lib'), process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  const browser = await chromium.launch({ executablePath: await binary.executablePath(), args: binary.args, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, locale: 'fa-IR' });
  // Legacy Supabase state is only a read fallback now; answer fast-404 so
  // loadState falls back to clean defaults (the dev server serves Blob state).
  await context.route('https://jspgikjakrqhvkgrkdku.supabase.co/**', route => route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
  const errors = [];
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' }); // gallery IS the homepage now
  await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.gallery-card').count(), 11);
  assert.equal(await page.locator('#gallery-empty').isVisible(), false);
  // clean page: no hero/toolbar/meta/end chrome, no nav, no card overlays or in-card preview videos
  assert.equal(await page.locator('.gallery-hero, .gallery-toolbar, .gallery-meta, #gallery-end, .gallery-nav, #gallery-title').count(), 0);
  assert.equal(await page.locator('.card-preview, .card-duration, .card-badge').count(), 0);
  assert.equal(await page.locator('.card-caption, .card-shade').count(), 0); // no video names or overlays on cards
  assert.equal(await page.locator('.card-hover-video').first().evaluate(v => v.hasAttribute('disablepictureinpicture')), true); // no PiP pop-out icon on cards
  assert.ok(JSON.parse(await page.evaluate(() => localStorage.getItem('hnmodeq-theme') || 'null'))?.accent); // theme cached for flash-free reloads
  assert.ok(await page.locator('.gallery-card img').count() > 0);
  const portrait = async locator => locator.evaluateAll(elements => elements.map(el => { const rect = el.getBoundingClientRect(); return { width: rect.width, height: rect.height, ratio: rect.width / rect.height }; }));
  const assertPortrait = boxes => { assert.ok(boxes.length); for (const box of boxes) { assert.ok(box.width > 0 && box.height > 0); assert.ok(Math.abs(box.ratio - 9 / 16) < .015, `Expected 9:16, got ${box.width}x${box.height}`); } };
  assertPortrait(await portrait(page.locator('.gallery-card')));
  assert.equal(await page.locator('.gallery-card').first().evaluate(el => el.matches(':hover')), false);
  // desktop: profile column visible on the right, no hamburger
  assert.equal(await page.locator('#profile-sidebar').isVisible(), true);
  assert.equal(await page.locator('#profile-toggle').isVisible(), false);
  assert.equal(await page.locator('.gallery-header').count(), 0);
  assert.equal(await page.locator('#profile-sidebar').evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  // complete CV: structured skills with levels, languages, work history from the PDF
  assert.ok((await page.locator('#profile-sidebar').textContent()).includes('DaVinci Resolve'));
  assert.ok((await page.locator('#profile-sidebar').textContent()).includes('پیشرفته'));
  assert.equal(await page.locator('.profile-sec', { hasText: 'سوابق کاری' }).locator('.cv-item').count(), 5);
  assert.equal(await page.locator('.profile-sec', { hasText: 'تحصیلات' }).locator('.cv-item').count(), 2);
  // hover preview: muted video starts playing over the poster, stops on leave
  await page.locator('.gallery-card').first().hover();
  await page.waitForFunction(() => { const card = document.querySelector('.gallery-card'); const video = card?.querySelector('.card-hover-video'); return card?.classList.contains('is-previewing') && video && video.readyState >= 2 && video.currentTime > 0.4; }, null, { timeout: 20000 });
  assert.equal(await page.locator('.gallery-card').first().evaluate(el => getComputedStyle(el).transform), 'none'); // no push-up hover effect
  await page.mouse.move(8, 8);
  await page.waitForFunction(() => !document.querySelector('.gallery-card')?.classList.contains('is-previewing'), null, { timeout: 5000 });
  const firstCardLabel = await page.locator('.gallery-card').first().getAttribute('aria-label');
  await page.locator('.gallery-card').first().click(); await page.waitForSelector('#video-dialog[open]');
  assert.equal(await page.locator('#video-dialog').getAttribute('aria-label'), firstCardLabel);
  assert.equal(await page.locator('#video-dialog aside, #video-dialog .video-nav, #video-dialog #share-video').count(), 0);
  assert.equal(await page.locator('#video-dialog video').count(), 1);
  assert.equal(await page.locator('#gallery-video').evaluate(video => video.controls && video.playsInline), true);
  assert.equal(await page.locator('#gallery-video').evaluate(video => video.hasAttribute('disablepictureinpicture')), true); // no PiP pop-out icon in the player
  assert.equal(await page.locator('#video-dialog').evaluate(el => getComputedStyle(el).borderTopWidth), '0px'); // no accent frame around the player
  assertPortrait(await portrait(page.locator('#video-dialog'))); // dialog keeps its 9:16 frame; the bar lives in its lower strip
  { const d = (await portrait(page.locator('#video-dialog')))[0]; const v = (await portrait(page.locator('#gallery-video')))[0]; assert.ok(d.height > v.height + 30 && Math.abs(d.width - v.width) < 2); } // bar strip below the video
  /* desktop: video box is the stage minus the bar strip (no 9:16 assert here) */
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
  
  const admin = await context.newPage(); admin.on('pageerror', error => errors.push(error.message)); admin.on('dialog', d => d.accept());
  const stateJson = async () => { const r = await fetch(`${base}/api/gallery?state=1`); return r.ok ? r.json() : null; };
  await admin.goto(`${base}/admin`, { waitUntil: 'networkidle' });
  assert.equal(await admin.locator('#login-panel').isVisible(), true);
  assert.equal(await admin.locator('#login-email, #signup, [data-tab]').count(), 0);
  await admin.locator('#login-username').fill('admin'); await admin.locator('#login-password').fill('wrong-pass');
  await admin.locator('#login-form button[type=submit]').click();
  await admin.waitForSelector('#login-error:not([hidden])');
  await admin.locator('#login-password').fill('password'); // local dev credentials (admin / password)
  await admin.locator('#login-form button[type=submit]').click();
  await admin.waitForSelector('#admin-workspace:not([hidden])'); await admin.waitForSelector('.section-block');
  // seeded starter layout: 3 default sections, every video distributed, save bar clean
  assert.equal(await admin.locator('.section-block').count(), 3);
  assert.equal(await admin.locator('[data-sec-upload]').count(), 3);
  assert.equal(await admin.locator('#pool .video-chip').count(), 0);
  assert.equal(await admin.locator('.video-chip').count(), 11);
  assert.equal(await admin.locator('#save-btn').isDisabled(), true);
  assert.equal(await admin.locator('#discard-btn').isDisabled(), true);
  assert.equal(await admin.locator('#transcode-all').count(), 0); // bulk toolbar removed from the panel
  assert.equal(await admin.locator('.admin-heading, #admin-status, .gallery-nav, .admin-toolbar-bar, .gallery-header').count(), 0); // extra chrome (incl. the admin header) removed
  // drag & drop: the chip visibly lands in the target section BEFORE any save
  const draggedKey = await admin.locator('.section-block').first().locator('.video-chip').first().getAttribute('data-key');
  const dropSectionId = await admin.locator('.section-block').nth(1).getAttribute('data-section-id');
  await admin.evaluate(({ key, id }) => {
    const chip = document.querySelector(`.video-chip[data-key="${key}"]`);
    const zone = document.querySelector(`.section-videos[data-section="${id}"]`);
    const dt = new DataTransfer();
    chip.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    chip.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
  }, { key: draggedKey, id: dropSectionId });
  await admin.waitForFunction(({ key, id }) => document.querySelector(`.section-videos[data-section="${id}"] .video-chip[data-key="${key}"]`), { key: draggedKey, id: dropSectionId }, { timeout: 5000 });
  assert.equal(await admin.locator('#pool .video-chip').count(), 0);
  assert.equal(await admin.locator('.video-chip').count(), 11);
  assert.equal(await admin.locator('#save-btn').isDisabled(), false);
  assert.equal(await stateJson(), null); // nothing persisted yet
  await admin.screenshot({ path: path.join(__dirname, '..', '.cache', 'gallery-admin.png'), fullPage: true });
  // discard brings the chip back and cleans the save bar
  await admin.locator('#discard-btn').click();
  await admin.waitForFunction(key => document.querySelector(`.section-videos .video-chip[data-key="${key}"]`), draggedKey, { timeout: 5000 });
  assert.equal(await admin.locator('#pool .video-chip').count(), 0);
  assert.equal(await admin.locator('#save-btn').isDisabled(), true);
  // move via the section select (touch fallback), then save once
  const movedKey = await admin.locator('.section-block').first().locator('.video-chip').first().getAttribute('data-key');
  const targetId = await admin.locator('.section-block').nth(1).getAttribute('data-section-id');
  await admin.locator(`.video-chip[data-key="${movedKey}"] .move-select`).selectOption(targetId);
  await admin.waitForFunction(({ key, id }) => document.querySelector(`.section-videos[data-section="${id}"] .video-chip[data-key="${key}"]`), { key: movedKey, id: targetId }, { timeout: 5000 });
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(({ key, id }) => { const el = document.querySelector(`.video-chip[data-key="${key}"]`); return el && el.closest(`.section-videos[data-section="${id}"]`); }, { key: movedKey, id: targetId }, { timeout: 5000 });
  await admin.waitForFunction(() => document.querySelector('#save-btn').disabled === true, null, { timeout: 15000 });
  const savedState = await stateJson();
  assert.equal(savedState.data.items[movedKey].sectionId, targetId);
  assert.equal(savedState.data.settings.layoutVersion, 2);
  // homepage now shows the seeded sections with all 11 videos
  await page.goto(`${base}/`, { waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.gallery-card').count(), 11);
  assert.equal(await page.locator('.gallery-section').count(), 3);
  await page.screenshot({ path: path.join(__dirname, '..', '.cache', 'gallery-sections-home.png'), fullPage: true });
  // (brand panel removed: header is gone; profile image lives in the resume panel now)
  await admin.goto(`${base}/admin`, { waitUntil: 'networkidle' });
  await admin.waitForSelector('#admin-workspace:not([hidden])');
  // player settings via the same save button
  await admin.locator('#set-loop').check();
  await admin.locator('#set-columns').selectOption('6');
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.loop === true && v.data?.settings?.columns === 6; }, null, { timeout: 15000 });
  // resume sidebar: draft edit + save, then visible on the homepage right column
  await admin.locator('#cv-preview .profile-about').click();
  await admin.keyboard.press('Control+a');
  await admin.keyboard.type('درباره تست رزومه');
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.profile?.about === 'درباره تست رزومه'; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  // mobile (390px here): sidebar is an off-canvas drawer behind the hamburger
  assert.equal(await page.locator('#profile-toggle').isVisible(), true);
  assert.ok((await page.locator('#profile-toggle').innerText()).includes('مشاهده رزومه')); // text button, not a hamburger
  assert.equal(await page.locator('#profile-sidebar').evaluate(el => { const rect = el.getBoundingClientRect(); return rect.left >= innerWidth - 2; }), true);
  await page.locator('#profile-toggle').click();
  await page.waitForFunction(() => document.querySelector('#profile-sidebar')?.classList.contains('is-open'), null, { timeout: 5000 });
  assert.ok((await page.locator('#profile-sidebar').textContent()).includes('درباره تست رزومه'));
  assert.equal(await page.locator('#profile-sidebar .profile-close').isVisible(), true); // explicit close button inside the drawer
  await page.locator('#profile-sidebar .profile-close').click();
  await page.waitForFunction(() => !document.querySelector('#profile-sidebar')?.classList.contains('is-open'), null, { timeout: 5000 });
  await page.locator('#profile-toggle').click();
  await page.waitForFunction(() => document.querySelector('#profile-sidebar')?.classList.contains('is-open'), null, { timeout: 5000 });
  await page.waitForTimeout(600); // let the drawer slide-in finish
  await page.screenshot({ path: path.join(__dirname, '..', '.cache', 'gallery-profile.png') });
  await page.locator('#profile-backdrop').click({ position: { x: 8, y: 8 } });
  await page.waitForFunction(() => !document.querySelector('#profile-sidebar')?.classList.contains('is-open'), null, { timeout: 5000 });
  // English section subtitles are gone entirely
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.section-name-en').count(), 0);
  // structured CV editors + site color panel
  assert.ok(await admin.locator('#cv-preview .skill-row').count() >= 5);
  assert.equal(await admin.locator('#cv-preview [data-edit-list="experiences"][data-field="role"]').count(), 5);
  assert.equal(await admin.locator('#theme-panel').isVisible(), true);
  // settings panels sit above the sections management
  assert.equal(await admin.locator('#pool-panel').count(), 0); // pool panel removed: videos always live in sections
  assert.equal(await admin.evaluate(() => { const p = document.querySelector('#profile-panel'), pl = document.querySelector('#player-panel'); return !!(p && pl && (p.compareDocumentPosition(pl) & Node.DOCUMENT_POSITION_FOLLOWING)); }), true);
  assert.equal(await admin.locator('#cv-preview .profile-name').getAttribute('contenteditable'), 'true');
  // the CV editor column sits on the RIGHT of the workspace (like the homepage CV column);
  // the left side belongs to theme/videos/sections, with no resume form over it
  assert.equal(await admin.evaluate(() => { const p = document.querySelector('#profile-panel').getBoundingClientRect(), m = document.querySelector('.workspace-main').getBoundingClientRect(); return p.left > m.left; }), true);
  assert.equal(await admin.locator('.workspace-side #profile-about, .workspace-side .profile-edit').count(), 0);
  // homepage CV sidebar scrollbar reserves its gutter (never overlaps the text)
  assert.ok((await page.locator('#profile-sidebar').evaluate(el => getComputedStyle(el).scrollbarGutter)).includes('stable'));
  // display settings live inside the videos area (after the pool, before the sections)
  assert.equal(await admin.evaluate(() => { const pl = document.querySelector('#player-panel'), bar = document.querySelector('.sections-bar'); return !!(pl && bar && (pl.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING)); }), true); // display settings inside the videos area, before sections
  assert.equal(await admin.locator('html').evaluate(el => el.style.getPropertyValue('--admin-cols')), '6'); // chips mirror homepage columns
  assert.equal(await admin.locator('.admin-main').evaluate(el => getComputedStyle(el).maxWidth), 'none'); // panel uses the full width
  assert.ok(await admin.evaluate(() => [...document.querySelectorAll('.video-chip')].every(c => c.scrollWidth <= c.clientWidth + 1))); // no chip control overflow
  assert.ok(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); // no page-level horizontal overflow
  // inline-edit directly inside the CV column: name, full-resume button text, first skill
  await admin.locator('#cv-preview .profile-name').click();
  await admin.keyboard.press('Control+a');
  await admin.keyboard.type('نام پریویو');
  await admin.locator('#cv-preview .profile-full').click();
  await admin.keyboard.press('Control+a');
  await admin.keyboard.type('رزومهٔ کامل من');
  await admin.locator('#cv-fullurl').fill('/cv-test.pdf'); // button renders only when a link is set
  await admin.locator('#cv-preview .skill-name').first().click();
  await admin.keyboard.press('Control+a');
  await admin.keyboard.type('TestSkillXYZ');
  // add/remove inside the CV column must reflect instantly (force-render regression)
  const coursesBefore = await admin.locator('#cv-preview [data-edit-list="courses"][data-field="title"]').count();
  await admin.locator('#cv-preview [data-add-item="courses"]').click();
  assert.equal(await admin.locator('#cv-preview [data-edit-list="courses"][data-field="title"]').count(), coursesBefore + 1);
  await admin.locator(`#cv-preview [data-remove-item="courses"][data-idx="${coursesBefore}"]`).click();
  assert.equal(await admin.locator('#cv-preview [data-edit-list="courses"][data-field="title"]').count(), coursesBefore);
  // course meta edit (persistence regression: must survive save + reload)
  await admin.locator('#cv-preview [data-edit-list="courses"][data-field="meta"]').first().click();
  await admin.keyboard.press('Control+a');
  await admin.keyboard.type('متای تست دوره');
  await admin.evaluate(() => { const el = document.querySelector('#theme-accent'); el.value = '#2563eb'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await admin.locator('html').evaluate(el => getComputedStyle(el).getPropertyValue('--purple').trim()), '#2563eb'); // admin panel recolors live
  assert.equal(await admin.locator('#save-btn').isDisabled(), false);
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.theme?.accent === '#2563eb' && (v.data?.settings?.profile?.skills || []).some(skill => skill.name === 'TestSkillXYZ'); }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).getPropertyValue('--purple').trim()), '#2563eb');
  assert.ok((await page.locator('#profile-sidebar').textContent()).includes('TestSkillXYZ'));
  const barFill = await page.locator('.skill-bar i').first().evaluate(el => getComputedStyle(el).backgroundImage);
  assert.ok(barFill.includes('37, 99, 235'), barFill); // skill bars follow the chosen accent (#2563eb)
  assert.equal(await page.locator('.profile-name').textContent(), 'نام پریویو'); // edited inline in the admin preview
  assert.ok((await page.locator('.profile-full').textContent()).includes('رزومهٔ کامل من'));
  assert.ok((await page.locator('.profile-sidebar').innerText()).includes('متای تست دوره')); // course meta edit persisted
  // typed numbers are forced to Persian digits (education period edited with Latin digits)
  const eduPeriod = admin.locator('[data-edit-list="education"][data-field="period"]').first();
  await eduPeriod.click();
  await eduPeriod.fill('1399 تا 1401');
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.profile?.education?.[0]?.period === '۱۳۹۹ تا ۱۴۰۱'; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.ok((await page.locator('#profile-sidebar').innerText()).includes('۱۳۹۹ تا ۱۴۰۱')); // Persian digits on the homepage
  // CV section reorder: move «درباره» below skills, persists, homepage follows; then move it back
  const firstSkillNow = (await admin.locator('#cv-preview .skill-name').first().textContent()).trim();
  const aboutSnippet = (await admin.locator('#cv-preview .profile-about').first().textContent()).trim().slice(0, 20);
  await admin.locator('[data-move-sec="about"][data-dir="1"]').click();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); const o = v.data?.settings?.profile?.sectionOrder; return o && o[0] === 'skills' && o[1] === 'about'; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  const reorderedText = await page.locator('#profile-sidebar').innerText();
  assert.ok(reorderedText.indexOf(firstSkillNow) >= 0 && reorderedText.indexOf(firstSkillNow) < reorderedText.indexOf(aboutSnippet)); // skills block now precedes about
  await admin.locator('[data-move-sec="about"][data-dir="-1"]').click();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); const o = v.data?.settings?.profile?.sectionOrder; return o && o[0] === 'about'; }, null, { timeout: 15000 });
  // skill reorder: move first skill down, persists to homepage; then back up
  const firstSkillName = await admin.locator('#cv-preview .skill-name').first().textContent();
  await admin.locator('[data-move-skill="0"][data-dir="1"]').click();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async before => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.profile?.skills?.[0]?.name && v.data.settings.profile.skills[0].name !== before; }, firstSkillName, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.notEqual(await page.locator('#profile-sidebar .skill-name').first().textContent(), firstSkillName); // homepage skill order changed
  await admin.locator('[data-move-skill="1"][data-dir="-1"]').click();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async ({ name }) => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.profile?.skills?.[0]?.name === name; }, { name: firstSkillName }, { timeout: 15000 });
  // CV background color: picker applies live in the preview, persists, and recolors the homepage sidebar
  await admin.evaluate(() => { const el = document.querySelector('#profile-cvbg'); el.value = '#112233'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await admin.locator('#cv-preview').evaluate(el => el.style.background), 'rgb(17, 34, 51)');
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.cvBackground === '#112233'; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('#profile-sidebar').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(17, 34, 51)');
  await admin.locator('#profile-cvbg-reset').click();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return !v.data?.settings?.cvBackground; }, null, { timeout: 15000 });
  // CV padding + corner radius sliders: live in preview, persist, apply on homepage; contacts follow accent
  await admin.evaluate(() => {
    const pad = document.querySelector('#profile-cvpad'); pad.value = '34'; pad.dispatchEvent(new Event('input', { bubbles: true }));
    const rad = document.querySelector('#profile-cvradius'); rad.value = '26'; rad.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await admin.locator('#cv-preview').evaluate(el => getComputedStyle(el).paddingLeft), '34px');
  assert.equal(await admin.locator('#cv-preview').evaluate(el => getComputedStyle(el).borderTopLeftRadius), '26px');
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.cvPadding === 34 && v.data?.settings?.cvRadius === 26; }, null, { timeout: 15000 });
  await page.setViewportSize({ width: 1440, height: 1050 }); // corner radius applies to the desktop card (the mobile drawer stays square)
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('#profile-sidebar').evaluate(el => getComputedStyle(el).paddingLeft), '34px');
  assert.equal(await page.locator('#profile-sidebar').evaluate(el => getComputedStyle(el).borderTopLeftRadius), '26px');
  assert.equal(await page.locator('.profile-contacts a').first().evaluate(el => getComputedStyle(el).color), 'rgb(37, 99, 235)'); // contact links follow the chosen accent (#2563eb)
  if (await page.locator('.profile-contact-text').count()) assert.equal(await page.locator('.profile-contact-text').first().evaluate(el => getComputedStyle(el).color), 'rgb(37, 99, 235)');
  await page.setViewportSize({ width: 390, height: 844 }); // back to the mobile viewport the flows below expect
  // tags: create two, tag a video, attach one to a whole section; homepage single-select filtering; dialog copy/prev-next
  await admin.fill('#tag-new-title', 'بازیگری');
  await admin.evaluate(() => { const el = document.querySelector('#tag-new-color'); el.value = '#ff0000'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await admin.locator('#tag-add').click();
  await admin.fill('#tag-new-title', 'ادیت');
  await admin.evaluate(() => { const el = document.querySelector('#tag-new-color'); el.value = '#0066ff'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await admin.locator('#tag-add').click();
  assert.equal(await admin.locator('.tag-row').count(), 2);
  const firstChip = admin.locator('.section-block .video-chip').first();
  await firstChip.locator('[data-chip-tag]').first().click();
  assert.equal(await firstChip.locator('[data-chip-tag].is-on').count(), 1); // بازیگری active on the video
  const secSelect = admin.locator('.section-block .sec-tag-select').first();
  const editTagId = await secSelect.locator('option', { hasText: 'ادیت' }).getAttribute('value');
  await secSelect.selectOption(editTagId); // attach ادیت to the whole section
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); const d = v.data; const acting = d.tags?.find(t => t.title === 'بازیگری'); const editing = d.tags?.find(t => t.title === 'ادیت'); return d.tags?.length === 2 && editing && d.sections?.[0]?.tags?.includes(editing.id) && Object.values(d.items || {}).some(it => Array.isArray(it.tags) && acting && it.tags.includes(acting.id)); }, null, { timeout: 15000 });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('#tag-filters .tag-filter').count(), 3); // همه + دو تگ
  const allCards = await page.locator('.gallery-card').count();
  assert.ok(await page.locator('.gallery-card .card-tag').count() >= 1); // tag pills on cards
  assert.equal(await page.locator('.gallery-card .card-tag').first().evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)'); // tag pills are background-less by default
  assert.equal(await page.locator('#tag-filters .tag-filter').first().evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)'); // filter chips are background-less too
  assert.equal(await page.locator('#tag-filters .tag-filter').first().evaluate(el => getComputedStyle(el).borderTopWidth), '0px'); // and borderless
  assert.match(await page.locator('.gallery-card').first().evaluate(el => getComputedStyle(el, '::before').backgroundImage), /linear-gradient/); // black gradient under cards keeps tags readable
  assert.ok((await page.locator('.profile-sec h3').allInnerTexts()).some(t => t.trim() === 'نرم‌افزارها')); // skills block is headed نرم‌افزارها like the other CV sections
  await page.locator('#tag-filters .tag-filter', { hasText: 'بازیگری' }).click();
  await page.waitForFunction(n => document.querySelectorAll('.gallery-card').length < n, allCards, { timeout: 10000 });
  const actingCards = await page.locator('.gallery-card').count();
  assert.ok(actingCards >= 1 && actingCards < allCards);
  await page.locator('#tag-filters .tag-filter', { hasText: 'ادیت' }).click(); // single-select: switching tag replaces the previous one
  await page.waitForTimeout(600);
  assert.equal(await page.locator('#tag-filters .tag-filter.is-on', { hasText: 'بازیگری' }).count(), 0); // بازیگری deselected
  assert.equal(await page.locator('#tag-filters .tag-filter.is-on', { hasText: 'ادیت' }).count(), 1);
  const editOnlyCards = await page.locator('.gallery-card').count();
  assert.ok(editOnlyCards >= 1 && editOnlyCards !== actingCards); // filtered by ادیت alone now
  await page.locator('#tag-filters .tag-filter', { hasText: 'ادیت' }).click(); // clicking the active chip again clears the filter
  await page.waitForFunction(n => document.querySelectorAll('.gallery-card').length === n, allCards, { timeout: 10000 });
  await page.locator('#tag-filters .tag-filter-all').click();
  await page.waitForFunction(n => document.querySelectorAll('.gallery-card').length === n, allCards, { timeout: 10000 });
  // per-video exclusion: a section tag can be turned off for a single video
  const firstChipAfter = admin.locator('.section-block .video-chip').first();
  await firstChipAfter.locator('[data-chip-tag]', { hasText: 'ادیت' }).click(); // ادیت came from the section; turn it off for this video only
  assert.equal(await firstChipAfter.locator('[data-chip-tag].is-on').count(), 1); // only بازیگری remains on for this video
  const siblingChip = admin.locator('.section-block .video-chip').nth(1);
  assert.match((await siblingChip.locator('[data-chip-tag]', { hasText: 'ادیت' }).getAttribute('class')) || '', /is-on/); // sibling video still has the section tag on
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); const d = v.data; const editing = d.tags?.find(t => t.title === 'ادیت'); return editing && Object.values(d.items || {}).some(it => Array.isArray(it.excludedTags) && it.excludedTags.includes(editing.id)); }, null, { timeout: 15000 }); // exclusion persisted
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  await page.locator('#tag-filters .tag-filter', { hasText: 'ادیت' }).click();
  await page.waitForTimeout(600);
  const editCards = await page.locator('.gallery-card').count();
  assert.ok(editCards >= 1 && editCards < allCards); // excluded video filtered out, siblings still match
  await page.locator('#tag-filters .tag-filter-all').click();
  await page.waitForFunction(n => document.querySelectorAll('.gallery-card').length === n, allCards, { timeout: 10000 });
  // dialog: tags visible, copy link toast, next button switches video
  await page.locator('.gallery-card').first().click();
  await page.waitForSelector('#video-dialog[open]');
  assert.equal(await page.evaluate(() => document.getElementById('dialog-prev').parentElement === document.getElementById('dialog-next').parentElement && document.getElementById('dialog-copy').parentElement !== document.getElementById('dialog-prev').parentElement), true); // share button sits outside the prev/next group
  assert.equal(await page.evaluate(() => { const c = document.getElementById('dialog-copy').getBoundingClientRect(); const n = document.getElementById('dialog-next').getBoundingClientRect(); return Math.abs(c.top - n.top) < 40 && c.left > n.right; }), true); // share and prev/next share one row: share right, prev/next left
  assert.ok(await page.evaluate(() => document.querySelector('.dialog-bar').getBoundingClientRect().top >= document.querySelector('.video-stage').getBoundingClientRect().bottom - 2)); // desktop: controls sit below the video, not overlaid on it
  await page.mouse.move(720, 500);
  await page.waitForFunction(() => document.querySelector('#close-video')?.classList.contains('is-hidden'), null, { timeout: 6000 }); // close button fades away while the mouse is idle
  await page.mouse.move(760, 540);
  await page.waitForFunction(() => !document.querySelector('#close-video')?.classList.contains('is-hidden'), null, { timeout: 6000 }); // and returns on mouse move
  assert.equal((await page.locator('#dialog-prev').innerText()).trim(), 'ویدیوی قبلی');
  assert.equal((await page.locator('#dialog-copy').innerText()).trim(), 'اشتراک گذاری');
  assert.ok((await page.locator('#dialog-tags').innerText()).includes('بازیگری')); // video tags shown in player
  const labelBefore = await page.locator('#video-dialog').getAttribute('aria-label');
  await page.locator('#dialog-copy').click();
  await page.waitForFunction(() => document.querySelector('#gallery-toast')?.classList.contains('is-visible') && document.querySelector('#gallery-toast')?.textContent.includes('کپی شد'), null, { timeout: 10000 });
  assert.equal((await page.locator('#dialog-copy').innerText()).trim(), 'کپی شد!'); // the button itself shows the confirmation
  await page.locator('#dialog-next').click();
  await page.waitForFunction(before => document.querySelector('#video-dialog')?.getAttribute('aria-label') !== before, labelBefore, { timeout: 10000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 390, height: 844 }); // mobile: gradient starts at the very bottom of the player
  await page.locator('.gallery-card').first().click();
  await page.waitForSelector('#video-dialog[open]');
  assert.match(await page.locator('.video-stage').evaluate(el => getComputedStyle(el, '::after').backgroundImage), /linear-gradient/);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 1440, height: 1050 });
  // cleanup tags then restore mobile viewport
  await admin.locator('[data-tag-delete]').first().click();
  await admin.waitForTimeout(300);
  await admin.locator('[data-tag-delete]').first().click();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return !(v.data?.tags || []).length; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  await page.setViewportSize({ width: 390, height: 844 });
  // certificates: upload (stubbed Blob in dev), save, homepage thumbnail + lightbox; then remove
  await admin.evaluate(() => { window.GalleryBlobUpload = async () => ({ url: '/assets/favicon.png' }); });
  await admin.locator('#cv-cert-file').setInputFiles({ name: 'cert.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') });
  await admin.waitForSelector('#cv-preview .cert-thumb-admin');
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.profile?.certificates?.length === 1; }, null, { timeout: 15000 });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('#profile-sidebar .cert-thumb').count(), 1);
  await page.locator('#profile-sidebar .cert-thumb').click();
  await page.waitForSelector('#cert-lightbox[open]');
  assert.ok(((await page.locator('#cert-lightbox img').getAttribute('src')) || '').includes('favicon.png')); // enlarged view
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await admin.locator('[data-remove-cert="0"]').click();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return !(v.data?.settings?.profile?.certificates || []).length; }, null, { timeout: 15000 });
  await page.setViewportSize({ width: 390, height: 844 });
  // dedicated video page /v/<stem>: player, tags row, prev/next, random others, back-to-gallery button
  const vp = await context.newPage();
  await vp.goto('http://127.0.0.1:3000/v/demo-1', { waitUntil: 'networkidle' });
  await vp.waitForFunction(() => (document.querySelector('#video-player')?.getAttribute('src') || '').includes('demo'), null, { timeout: 15000 });
  assert.equal(await vp.locator('#video-title').count(), 0); // no visible video title heading
  assert.equal(await vp.locator('#video-copy').count(), 0); // no copy-link button on the dedicated page
  assert.ok((await vp.locator('#video-random .video-random-card').count()) >= 1); // suggested other videos
  assert.equal(await vp.evaluate(async () => {
    const r = await fetch('/api/gallery?state=1'); const d = (await r.json()).data;
    const items = Object.entries(d.items || {}).map(([key, it]) => ({ key, ...it }));
    const eff = it => { const sec = (d.sections || []).find(s => s.id === it.sectionId); const ids = new Set([...(it.tags || []), ...((sec && sec.tags) || [])]); (it.excludedTags || []).forEach(id => ids.delete(id)); return ids; };
    const target = items.find(it => it.key.includes('demo-1'));
    if (!target) return false;
    const tTags = eff(target);
    if (document.querySelectorAll('#video-tags .card-tag').length !== tTags.size) return false; // tags row under the player shows exactly the effective tags
    if (tTags.size && !document.querySelector('#video-tags .video-tag-pills')) return false; // in-flow pills container, not the absolute card one
    const cards = [...document.querySelectorAll('#video-random .video-random-card')];
    const overlaps = cards.map(a => { const slug = decodeURIComponent((a.getAttribute('href') || '').split('/').pop()); const it = items.find(x => x.key.replace(/\.[^.]+$/, '').split('/').pop() === slug) || items.find(x => x.key.includes(slug)); return it ? [...eff(it)].filter(id => tTags.has(id)).length : -1; });
    return overlaps.every((n, i) => i === 0 || overlaps[i - 1] >= n); // suggestions ranked by shared tags, descending
  }), true); // tags under player + tag-ranked suggestions
  assert.equal(await vp.evaluate(() => { const t = document.querySelector('#video-tags').getBoundingClientRect(); const a = document.querySelector('.video-page-actions').getBoundingClientRect(); return Math.abs(t.top - a.top) < 40 && a.right <= t.left + 4; }), true); // tags and prev/next share one row: tags right, buttons left
  assert.equal(await vp.locator('a[href="/"]').textContent().then(t => t.includes('نمونه کارهای بیشتر')), true);
  assert.equal(await vp.evaluate(() => { const m = document.querySelector('.video-more-link'); const g = document.querySelector('#video-random-wrap'); return !!(m && g && (g.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING)); }), true); // back-to-gallery link below the suggestions
  assert.ok(await vp.locator('#video-next').isVisible());
  await vp.locator('#video-next').click();
  await vp.waitForFunction(() => location.pathname !== '/v/demo-1' && (document.querySelector('#video-player')?.getAttribute('src') || '').length > 0, null, { timeout: 15000 });
  await vp.close();
  // flat homepage mode: sections toggle off (no headings, same cards), optional shuffle; sections data untouched
  await page.setViewportSize({ width: 1440, height: 1050 });
  const flatCardCount = await page.evaluate(async () => { const r = await fetch('/api/gallery?state=1'); const d = (await r.json()).data; return Object.values(d.items || {}).filter(it => !it.hidden).length; });
  await admin.locator('#set-showsections').uncheck();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); const d = (await r.json()).data; return d.settings?.showSections === false; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.section-head').count(), 0); // no section headings in flat mode
  assert.equal(await page.locator('.gallery-card').count(), flatCardCount); // every visible video still shown, one flow
  await admin.locator('#set-shuffleflat').check();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); const d = (await r.json()).data; return d.settings?.shuffleWhenFlat === true; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.gallery-card').count(), flatCardCount); // shuffled flat grid keeps every video
  await admin.locator('#set-showsections').check();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); const d = (await r.json()).data; return d.settings?.showSections === true; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.ok(await page.locator('.section-head').count() >= 1); // headings back when grouping is on
  // bare-domain resume links get https:// instead of resolving under our own domain
  await admin.locator('#cv-fullurl').fill('jobvision.ir/cv/47050951-140900');
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.profile?.fullResumeUrl === 'jobvision.ir/cv/47050951-140900'; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.profile-full').getAttribute('href'), 'https://jobvision.ir/cv/47050951-140900');
  // drag-reorder inside the first section: first chip moves below the second, order persists
  const reorder = await admin.evaluate(() => {
    const zone = document.querySelector('.section-block .section-videos');
    const chips = [...zone.querySelectorAll('.video-chip')];
    const first = chips[0], second = chips[1];
    const dt = new DataTransfer();
    const r2 = second.getBoundingClientRect();
    first.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: 4, clientY: r2.bottom + 4 }));
    first.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
    return { firstKey: first.dataset.key, secondKey: second.dataset.key, secondTitle: second.querySelector('.chip-title').value };
  });
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async ({ firstKey, secondKey }) => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); const a = v.data?.items?.[firstKey], b = v.data?.items?.[secondKey]; return a && b && typeof a.order === 'number' && typeof b.order === 'number' && a.order > b.order; }, reorder, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.gallery-section .gallery-card').first().getAttribute('aria-label'), `پخش ویدیو: ${reorder.secondTitle}`); // reorder applied (card titles are aria-only now)
  // hide the education section from the CV column, save: homepage drops it; show again after
  await admin.locator('#cv-preview [data-toggle-sec="education"]').click();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return (v.data?.settings?.profile?.hiddenSections || []).includes('education'); }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.profile-sidebar .profile-sec h3', { hasText: 'تحصیلات' }).count(), 0);
  await admin.locator('#cv-preview [data-toggle-sec="education"]').click();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return !(v.data?.settings?.profile?.hiddenSections || []).includes('education'); }, null, { timeout: 15000 });
  // contacts: hide instagram, add-to-restore it, then append a custom contact
  await admin.locator('#cv-preview [data-hide-contact="instagram"]').click();
  assert.equal(await admin.locator('#cv-preview [data-edit="instagram"]').count(), 0);
  await admin.locator('#cv-preview [data-add-contact]').click();
  assert.equal(await admin.locator('#cv-preview [data-edit="instagram"]').count(), 1); // add restores the hidden fixed contact first
  await admin.locator('#cv-preview [data-add-contact]').click();
  const extraLabel = admin.locator('#cv-preview [data-edit-extra="0"][data-field="label"]');
  assert.equal(await extraLabel.count(), 1); // otherwise a custom row is appended
  await extraLabel.click(); await admin.keyboard.press('Control+a'); await admin.keyboard.type('واتساپ');
  const extraValue = admin.locator('#cv-preview [data-edit-extra="0"][data-field="value"]');
  await extraValue.click(); await admin.keyboard.press('Control+a'); await admin.keyboard.type('09120000000');
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return (v.data?.settings?.profile?.extraContacts || []).some(c => c.value === '۰۹۱۲۰۰۰۰۰۰۰'); }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.ok((await page.locator('.profile-sidebar').innerText()).includes('۰۹۱۲۰۰۰۰۰۰۰')); // custom contact shows on the homepage (Persian digits)
  await admin.locator('#cv-preview [data-remove-extra="0"]').click();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return !(v.data?.settings?.profile?.extraContacts || []).length; }, null, { timeout: 15000 });
  // browser-tab title is owner-editable from the settings panel
  await admin.locator('#set-title').fill('عنوان تست مرورگر');
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.siteTitle === 'عنوان تست مرورگر'; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.title(), 'عنوان تست مرورگر');
  // add a section (draft) and save
  await admin.locator('#add-section').click();
  await admin.waitForFunction(() => document.querySelectorAll('.section-block').length === 4, null, { timeout: 5000 });
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.sections?.length === 4; }, null, { timeout: 15000 });
  // reorder sections with the down button (draft), then save
  const firstSectionId = await admin.locator('.section-block').first().getAttribute('data-section-id');
  const secondSectionId = await admin.locator('.section-block').nth(1).getAttribute('data-section-id');
  await admin.locator('[data-sec-down]').first().click();
  await admin.waitForFunction(id => document.querySelector('.section-block')?.dataset.sectionId === id, secondSectionId, { timeout: 5000 });
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async id => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.sections?.[1]?.id === id; }, firstSectionId, { timeout: 15000 });
  // delete the first section: its videos return to the pool (draft), then save
  await admin.locator('[data-sec-delete]').first().click();
  await admin.waitForFunction(() => document.querySelectorAll('.section-block').length === 3, null, { timeout: 5000 });
  assert.equal(await admin.locator('#pool .video-chip').count(), 0); // its videos were redistributed, never section-less
  assert.equal(await admin.locator('.video-chip').count(), 11);
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.sections?.length === 3; }, null, { timeout: 15000 });
  // hide a video: draft flag, save, gone from the public gallery
  const hiddenKey = await admin.locator('.section-block').first().locator('.video-chip').first().getAttribute('data-key');
  await admin.locator(`.video-chip[data-key="${hiddenKey}"] [data-hide]`).click();
  await admin.waitForFunction(key => document.querySelector(`.video-chip[data-key="${key}"]`)?.classList.contains('is-hidden'), hiddenKey, { timeout: 5000 });
  assert.equal(await admin.locator('#save-btn').isDisabled(), false);
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async key => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.items?.[key]?.hidden === true; }, hiddenKey, { timeout: 15000 });
  // homepage still plays
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  assert.equal(await page.locator('.gallery-card').count(), 10); // the hidden video is not public
  assert.equal(await page.locator('.gallery-card .card-preview').count(), 0);
  await page.locator('.gallery-card').first().click(); await page.waitForSelector('#video-dialog[open]');
  await page.waitForFunction(() => { const video = document.querySelector('#gallery-video'); return video.readyState >= 2 && !video.paused && video.currentTime > 0; }, null, { timeout: 20000 });
  await page.keyboard.press('Escape');
  // desktop: sidebar scroll sync is OFF by default; back-to-top appears after scrolling and works
  await page.setViewportSize({ width: 1440, height: 600 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  const readRatios = () => page.evaluate(() => {
    const aside = document.querySelector('#profile-sidebar');
    const pageMax = document.documentElement.scrollHeight - innerHeight;
    const sideMax = aside.scrollHeight - aside.clientHeight;
    return { page: pageMax > 0 ? scrollY / pageMax : 0, side: sideMax > 0 ? aside.scrollTop / sideMax : 0 };
  });
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(700);
  const offRatios = await readRatios();
  assert.ok(offRatios.page > 0.9, `page scrolled to bottom (${offRatios.page})`);
  assert.equal(offRatios.side, 0); // sync disabled: the sidebar stays put
  assert.equal(await page.locator('#to-top.is-visible').count(), 1);
  await page.locator('#to-top').click();
  await page.waitForFunction(() => scrollY < 50, null, { timeout: 8000 });
  // enabling the toggle in the admin display settings turns proportional sync on
  await admin.locator('#set-cvscrollsync').check();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.cvScrollSync === true; }, null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('.gallery-card');
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(700);
  const onRatios = await readRatios();
  assert.ok(Math.abs(onRatios.page - onRatios.side) < 0.05, `sidebar mirrors page scroll progress (${onRatios.side} vs ${onRatios.page})`);
  await admin.locator('#set-cvscrollsync').uncheck();
  await admin.locator('#save-btn').click();
  await admin.waitForFunction(async () => { const r = await fetch('/api/gallery?state=1'); if (!r.ok) return false; const v = await r.json(); return v.data?.settings?.cvScrollSync !== true; }, null, { timeout: 15000 });
  // REGRESSION (stale-fallback overwrite): when the Blob GET fails and
  // loadState falls back (legacy Supabase / local cache), the session's
  // draft is based on that stale snapshot. A later save must NOT blindly
  // overwrite a diverged server state with it — the 409 guard (PR #30)
  // only works when lastKnownJson is pinned on the fallback path. The
  // context routes Supabase to a fast 404, so the fallback here is the
  // local cache seeded below.
  await admin.evaluate(async () => {
    const marker = window.GalleryCore.normalizeState({ settings: { siteTitle: '__SERVER_MARKER__' }, sections: [] });
    await window.GalleryData.saveState(marker);
  });
  await admin.evaluate(() => {
    const old = window.GalleryCore.normalizeState({ settings: { siteTitle: '__OLD_SNAPSHOT__' }, sections: [] });
    localStorage.setItem('hnmodeq-gallery-state-v1', JSON.stringify({ data: old, revision: 0 }));
  });
  let stateGets = 0;
  await admin.route('**/api/gallery**', route => {
    const req = route.request();
    if (req.method() === 'GET' && req.url().includes('state=1')) {
      stateGets += 1;
      if (stateGets === 1) return route.abort('failed');
    }
    return route.continue();
  });
  await admin.reload({ waitUntil: 'networkidle' });
  await admin.evaluate(async () => {
    window.__guardOut = null;
    try {
      await window.GalleryData.saveState(window.GalleryCore.normalizeState({ settings: { siteTitle: '__FALLBACK_WRITE__' }, sections: [] }));
      window.__guardOut = { saved: true };
    } catch (error) { window.__guardOut = { saved: false, status: error.status || 0, message: error.message }; }
  });
  await admin.waitForFunction(() => window.__guardOut !== null, null, { timeout: 15000 });
  const guardOut = await admin.evaluate(() => window.__guardOut);
  assert.ok(guardOut.saved === false && guardOut.status === 409, `stale fallback draft must NOT overwrite diverged server state: ${JSON.stringify(guardOut)}`);
  const serverTitle = await admin.evaluate(async () => {
    const r = await fetch('/api/gallery?state=1');
    return r.ok ? (await r.json()).data?.settings?.siteTitle || null : null;
  });
  assert.equal(serverTitle, '__SERVER_MARKER__');
  await admin.unrouteAll();
  assert.deepEqual(errors, []);
  await browser.close(); console.log('Browser tests passed: clean gallery home, sections, player, mobile and lean admin.');
})().catch(error => { console.error(error); process.exit(1); });
