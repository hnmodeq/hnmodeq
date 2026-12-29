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
  // header removed entirely; no brand/English chrome on the homepage
  assert.equal(js.includes('applyBrand'), false);
  assert.equal(home.includes('gallery-header'), false);
  assert.equal(home.includes('brand-en'), false);
  assert.equal(js.includes('section-name-en'), false);
  const apiSrc = fs.readFileSync(path.join(root, 'api/gallery.js'), 'utf8');
  assert.match(apiSrc, /action === 'login'/);
  assert.match(apiSrc, /gallery\/state\.json/);
  // /gallery permanently redirects to / ; /home keeps the old portfolio
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.ok(vercel.redirects.some(r => r.source === '/gallery' && r.destination === '/' && r.permanent === true));
  // admin panel lives at /admin
  assert.ok((vercel.rewrites || []).some(r => r.source === '/admin' && r.destination === '/gallery-admin'));
  // the old resume panel moved aside so the filesystem cannot shadow the /admin rewrite
  assert.equal(fs.existsSync(path.join(root, 'admin.html')), false);
  assert.equal(fs.existsSync(path.join(root, 'resume-admin.html')), true);
  const adminHtml = fs.readFileSync(path.join(root, 'gallery-admin.html'), 'utf8');
  assert.match(adminHtml, /id="save-btn"/);
  assert.match(adminHtml, /id="discard-btn"/);
  assert.match(adminHtml, /id="save-status"/);
  assert.equal(adminHtml.includes('id="brand-save"'), false);
  assert.equal(adminHtml.includes('id="player-save"'), false);
  // mobile profile drawer + hover previews + per-section English toggle
  assert.match(home, /id="profile-toggle"/);
  assert.match(home, /id="profile-backdrop"/);
  assert.match(js, /card-hover-video/);
  assert.match(js, /card-hover-video/);
  const adminJs = fs.readFileSync(path.join(root, 'gallery-admin.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'gallery.css'), 'utf8');
  // scrollbar + skill tags must follow the owner theme color (no hardcoded purples)
  assert.equal(css.includes('#6b548f'), false);
  assert.equal(css.includes('#4b365f'), false);
  assert.match(css, /::-webkit-scrollbar-thumb[^{]*\{background:var\(--purple\)/);
  assert.match(css, /\.skill-bar i\{[^}]*linear-gradient\(90deg,var\(--purple\),var\(--pink\)\)/);
  assert.equal(js.includes('skill-chip'), false); // professional skill rows, no pill chips
  assert.equal(adminJs.includes('sec-hide-en'), false);
  assert.equal(adminJs.includes('sec-name-en'), false);
  assert.match(adminJs, /data-sec-upload/);
  assert.equal(adminHtml.includes('id="brand-panel"'), false);
  assert.match(adminHtml, /id="profile-file"/);
  assert.equal(adminHtml.includes('id="prof-skills"'), false); // no separate CV form: editing lives in the CV column
  assert.equal(adminHtml.includes('id="profile-about"'), false);
  assert.match(adminHtml, /id="cv-preview"/);
  assert.match(adminHtml, /workspace-grid/);
  assert.match(adminHtml, /id="profile-cvsize"/);
  assert.ok(adminHtml.indexOf('id="profile-panel"') < adminHtml.indexOf('id="player-panel"')); // settings above sections
  assert.ok(adminHtml.indexOf('id="player-panel"') < adminHtml.indexOf('class="sections-bar"')); // display settings sit inside the videos area
  for (const gone of ['id="pool-panel"', 'id="admin-search"', 'id="transcode-all"', 'id="add-video"', 'id="admin-status"', 'id="logout"', 'admin-heading', 'gallery-nav', 'gallery-header']) assert.equal(adminHtml.includes(gone), false, `admin must not contain ${gone}`);
  assert.match(adminJs, /renderCvPreview/);
  assert.match(adminJs, /persistZoneOrder/);
  assert.match(adminJs, /applyAdminTheme/);
  assert.match(adminHtml, /id="theme-accent"/);
  const adminCss = fs.readFileSync(path.join(root, 'gallery-admin.css'), 'utf8');
  assert.match(adminCss, /\.admin-main\{max-width:none/); // admin uses the full screen width
  assert.match(adminCss, /\.chip-title\{[^}]*min-width:0/); // chip title input shrinks with the chip
  assert.match(adminCss, /\.chip-actions\{[^}]*flex-wrap:wrap/); // chip buttons wrap instead of overflowing
  assert.match(adminJs, /data-add-item/);
  assert.match(adminJs, /data-remove-item/);
  assert.match(adminJs, /renderThemeSettings/);
  assert.match(adminJs, /profileVersion: 2/);
  assert.match(js, /applyTheme/);
  assert.match(home, /مشاهده رزومه/); // mobile CV toggle is a text button, not a hamburger
  assert.match(home, /id="to-top"/); // desktop back-to-top button
  assert.match(js, /profile-close/); // mobile sidebar close button
  assert.match(js, /syncScrollFx/); // proportional sidebar scroll sync
  assert.match(js, /cvScrollSync/); // scroll sync behind the admin toggle
  assert.match(js, /cvBackground/); // owner-set CV background color
  assert.match(js, /cvPadding/); // owner-set CV padding
  assert.match(js, /cvRadius/); // owner-set CV corner radius
  assert.match(home, /id="tag-filters"/); // tag filter row on the homepage
  assert.match(home, /id="dialog-copy"/); // copy-link button in the player dialog
  assert.match(home, /id="cert-lightbox"/); // certificate lightbox
  assert.match(adminHtml, /id="tags-panel"/); // tags manager in admin
  assert.match(adminHtml, /id="cv-cert-file"/); // certificate upload input
  assert.match(js, /effectiveTags/); // video effective tags (own + section)
  assert.match(adminJs, /renderTags/);
  assert.match(adminJs, /data-move-sec/); // CV section reorder controls
  assert.match(adminJs, /data-move-skill/); // skill reorder controls
  assert.equal(fs.existsSync(path.join(root, 'video.html')), true); // dedicated shareable video page
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.ok(vercelCfg.rewrites.some(r => r.source === '/v/:video' && r.destination === '/video')) // clean path: /video.html would 308 under cleanUrls and break the slug; // /v/:video route
  assert.match(css, /\.profile-contacts a\{color:var\(--purple\)/); // contact links follow the chosen accent
  assert.equal(css.includes('#e9d5ff'), false); // no hardcoded lavender contact color
  assert.equal(css.includes('#e879f9'), false); // no hardcoded magenta contact hover
  assert.match(js, /hiddenSections/); // section visibility respected on the homepage
  assert.match(css, /--purple:#ffcf40/); // production theme baked in: no purple flash before JS loads
  assert.match(home, /hnmodeq-theme/); // pre-paint theme restore from the localStorage cache
  assert.match(home, /disablepictureinpicture/); // no PiP pop-out icon in the player
  assert.equal(js.includes('card-caption'), false); // no video names on cards
  assert.equal(css.includes('color-mix(in srgb,var(--purple) 35%'), false); // no accent frame around the player
  assert.match(adminJs, /saveNow/);
  assert.match(adminJs, /discardChanges/);
  assert.match(adminJs, /moveChipDom/);
});

test('seedInitialSections orders items by the owner-set order field', () => {
  const seeded = C.seedInitialSections([{ key: 'a', order: 30 }, { key: 'b', order: 10 }, { key: 'c' }], [{ id: 's1', nameFa: 'بخش' }], { sectionsSeeded: true, layoutVersion: 2 });
  assert.deepEqual(seeded.items.map(item => item.key), ['b', 'a', 'c']);
});

test('seeding creates three default sections on a fresh start and distributes deterministically', () => {
  const items = Array.from({ length: 20 }, (_, i) => ({ key: `video-${i}.mp4` }));
  const a = C.seedInitialSections(items, [], {});
  assert.equal(a.sections.length, 3);
  assert.ok(a.items.every(item => a.sections.some(section => section.id === item.sectionId)));
  const b = C.seedInitialSections(items, [], {});
  assert.deepEqual(a.items.map(item => item.sectionId), b.items.map(item => item.sectionId));
  // existing sections are respected (never topped up); valid assignments preserved
  const c = C.seedInitialSections([{ key: 'x.mp4', sectionId: 'mine' }, { key: 'y.mp4' }], [{ id: 'mine', nameFa: 'بخش من' }], {});
  assert.equal(c.sections.length, 1);
  assert.equal(c.items[0].sectionId, 'mine');
  assert.equal(c.items[1].sectionId, 'mine');
  // orphan sectionId (section deleted) gets redistributed into an existing section
  const orphan = C.seedInitialSections([{ key: 'x.mp4', sectionId: 'gone' }], [{ id: 'mine', nameFa: 'بخش من' }], { sectionsSeeded: true });
  assert.equal(orphan.items[0].sectionId, 'mine');
  // distribution is roughly even for numbered keys
  const many = C.seedInitialSections(Array.from({ length: 106 }, (_, i) => ({ key: `${i + 1}.mp4` })), [], {});
  const counts = {};
  for (const item of many.items) counts[item.sectionId] = (counts[item.sectionId] || 0) + 1;
  assert.ok(Object.values(counts).every(count => count >= 10), JSON.stringify(counts));
});

test('every non-hidden video always belongs to a section; hidden videos are left alone', () => {
  const sections = [{ id: 's1', nameFa: 'یک' }, { id: 's2', nameFa: 'دو' }];
  const items = [{ key: 'a.mp4' }, { key: 'b.mp4', sectionId: 's2' }, { key: 'c.mp4', hidden: true }, { key: 'd.mp4', sectionId: 'gone' }];
  const out = C.seedInitialSections(items, sections, { sectionsSeeded: true, layoutVersion: 2 });
  assert.ok(['s1', 's2'].includes(out.items[0].sectionId));
  assert.equal(out.items[1].sectionId, 's2');
  assert.equal(out.items[2].sectionId, undefined); // hidden: not force-assigned
  assert.ok(['s1', 's2'].includes(out.items[3].sectionId));
  // seeded + no sections (owner deleted them all): nothing is recreated
  const d = C.seedInitialSections([{ key: 'a.mp4' }], [], { sectionsSeeded: true });
  assert.equal(d.sections.length, 0);
  assert.equal(d.items[0].sectionId, undefined);
  // no videos -> untouched
  assert.equal(C.seedInitialSections([], [], {}).sections.length, 0);
});

test('migration v2 removes the default fourth section and moves its videos to the third', () => {
  const sections = [
    { id: 'u1', nameFa: 'تولید محتوا' },
    { id: 'default-section-2', nameFa: 'موشن گرافیک' },
    { id: 'default-section-3', nameFa: 'بخش سوم' },
    { id: 'default-section-4', nameFa: 'بخش چهارم' }
  ];
  const items = [{ key: 'a.mp4', sectionId: 'default-section-4' }, { key: 'b.mp4', sectionId: 'u1' }];
  const out = C.seedInitialSections(items, sections, { sectionsSeeded: true });
  assert.deepEqual(out.sections.map(section => section.id), ['u1', 'default-section-2', 'default-section-3']);
  assert.equal(out.items[0].sectionId, 'default-section-3');
  assert.equal(out.items[1].sectionId, 'u1');
  // once layoutVersion=2 is persisted the migration never reapplies
  const again = C.seedInitialSections(items, sections, { sectionsSeeded: true, layoutVersion: 2 });
  assert.equal(again.sections.length, 4);
  assert.equal(again.items[0].sectionId, 'default-section-4');
});

test('profile defaults merge under saved profile values', () => {
  const fresh = C.normalizeState({});
  assert.equal(fresh.settings.profile.name, 'حسین مدق');
  assert.ok(fresh.settings.profile.about.length > 0);
  const saved = C.normalizeState({ settings: { profile: { about: 'درباره من', instagram: '@me' } } });
  assert.equal(saved.settings.profile.about, 'درباره من');
  assert.equal(saved.settings.profile.instagram, '@me');
  assert.equal(saved.settings.profile.email, 'hnmodeq@gmail.com'); // default kept
  // PDF-filled defaults (public fields only)
  assert.equal(fresh.settings.profile.phone, '۰۹۳۶۵۸۵۸۰۸۹'); // phone display digits are Persian
  assert.equal(fresh.settings.profile.location, 'کرج، گوهردشت');
  assert.ok(fresh.settings.profile.skills.some(skill => skill.name.includes('Premiere')));
  assert.equal(fresh.settings.profile.experiences.length, 5);
  assert.equal(fresh.settings.profile.education.length, 2);
  assert.ok(fresh.settings.profile.courses.length >= 5);
  assert.equal(fresh.settings.profile.languages[0].name, 'انگلیسی');
  assert.equal(fresh.settings.theme.accent, '#a54cff');
  assert.equal(fresh.settings.profile.fullResumeUrl, '');
  const legacyProfile = C.normalizeState({ settings: { profileVersion: 2, profile: { fullResumeUrl: '/home', hiddenSections: ['education', 'bogus', 'education'], hiddenContacts: ['email', 'nope'], extraContacts: [{ label: ' واتساپ ', value: ' 0912 ' }, { label: '', value: '' }] } } }).settings.profile;
  assert.equal(legacyProfile.fullResumeUrl, ''); // retired legacy preset: owner sets the button link
  assert.deepEqual(legacyProfile.hiddenSections, ['education']);
  assert.deepEqual(legacyProfile.hiddenContacts, ['email']);
  assert.deepEqual(legacyProfile.extraContacts, [{ label: 'واتساپ', value: '۰۹۱۲' }]); // plain contact values also get Persian digits
  assert.equal(C.normalizeState({}).settings.cvScrollSync, false); // scroll sync off by default
  assert.equal(C.normalizeState({ settings: { cvScrollSync: true } }).settings.cvScrollSync, true);
  assert.equal(C.normalizeState({ settings: { cvScrollSync: 'yes' } }).settings.cvScrollSync, false);
  assert.equal(C.normalizeState({ settings: { cvBackground: '#AABBCC' } }).settings.cvBackground, '#aabbcc');
  assert.equal(C.normalizeState({ settings: { cvBackground: 'red' } }).settings.cvBackground, '');
  assert.equal(C.normalizeState({}).settings.cvPadding, 20); // CV padding default
  assert.equal(C.normalizeState({}).settings.cvRadius, 16); // CV corner radius default
  assert.equal(C.normalizeState({ settings: { cvPadding: 33, cvRadius: 0 } }).settings.cvPadding, 33);
  assert.equal(C.normalizeState({ settings: { cvPadding: 33, cvRadius: 0 } }).settings.cvRadius, 0); // zero radius respected
  assert.equal(C.normalizeState({ settings: { cvPadding: 500, cvRadius: -5 } }).settings.cvPadding, 60); // clamped to slider max
  assert.equal(C.normalizeState({ settings: { cvPadding: 500, cvRadius: -5 } }).settings.cvRadius, 0);
  assert.equal(C.normalizeState({ settings: { cvPadding: 'x', cvRadius: 'y' } }).settings.cvPadding, 20); // invalid falls back to default
  assert.equal(C.normalizeState({ settings: { profileVersion: 2, profile: { projects: [{ title: 'x 1000', meta: '1401 - 1405' }] } } }).settings.profile.projects[0].meta, '۱۴۰۱ - ۱۴۰۵'); // numbers forced to Persian digits
  assert.equal(C.normalizeState({ settings: { profileVersion: 2, profile: { phone: '09365858089', email: 'a@b.com', instagram: 'user123' } } }).settings.profile.phone, '۰۹۳۶۵۸۵۸۰۸۹');
  assert.equal(C.normalizeState({ settings: { profileVersion: 2, profile: { email: 'a@b.com', instagram: 'user123' } } }).settings.profile.instagram, 'user123'); // link fields stay Latin
  assert.equal(C.toFaDigits('a 12 ب ٣٤'), 'a ۱۲ ب ۳۴'); // Latin + Arabic-Indic digits become Persian
  assert.equal(C.toLatinDigits('۱۲۳٤'), '1234');
  assert.deepEqual(C.normalizeState({ settings: { profileVersion: 2, profile: { sectionOrder: ['projects', 'about', 'bogus'] } } }).settings.profile.sectionOrder.slice(0, 3), ['projects', 'about', 'skills']); // order kept, unknown dropped, missing filled
  assert.deepEqual(C.normalizeState({ settings: { profileVersion: 2, profile: { certificates: [{ url: 'https://x/y.jpg', title: 'c1' }, { url: 'bad', title: '' }] } } }).settings.profile.certificates, [{ url: 'https://x/y.jpg', title: 'c۱' }]); // invalid cert dropped
  const tagState = C.normalizeState({ tags: [{ id: 't1', title: 'بازیگری', color: '#FF0000' }, { id: 't2', title: '', color: 'red' }], items: { '1.mp4': { tags: ['t1', 'ghost'] } }, sections: [{ id: 's1', tags: ['t1'] }] });
  assert.deepEqual(tagState.tags, [{ id: 't1', title: 'بازیگری', color: '#ff0000' }]); // empty-title tag dropped, color normalized
  assert.deepEqual(tagState.items['1.mp4'].tags, ['t1']); // unknown tag ids filtered
  assert.deepEqual(C.effectiveTags(tagState, { sectionId: 's1', tags: [] }).map(tag => tag.id), ['t1']); // section-level tag inherited
  const exclState = C.normalizeState({ tags: [{ id: 't1', title: 'بازیگری', color: '#ff0000' }], items: { '1.mp4': { sectionId: 's1', tags: [], excludedTags: ['t1', 'ghost'] }, '2.mp4': { sectionId: 's1', tags: ['t1'], excludedTags: ['t1'] } }, sections: [{ id: 's1', tags: ['t1'] }] });
  assert.deepEqual(exclState.items['1.mp4'].excludedTags, ['t1']); // excludedTags kept, unknown ids filtered
  assert.deepEqual(C.effectiveTags(exclState, exclState.items['1.mp4']).map(tag => tag.id), []); // section tag turned off for this one video
  assert.deepEqual(C.effectiveTags(exclState, exclState.items['2.mp4']).map(tag => tag.id), []); // exclusion also suppresses an own tag
  assert.deepEqual(C.effectiveTags(exclState, { sectionId: 's1', tags: [] }).map(tag => tag.id), ['t1']); // sibling videos still inherit the section tag
  assert.equal(C.normalizeState({ settings: { profile: { fullResumeUrl: 'jobvision.ir/cv/47050951-140900' } } }).settings.profile.fullResumeUrl, 'https://jobvision.ir/cv/47050951-140900'); // bare domain gets https://
  assert.equal(C.normalizeState({ settings: { profile: { fullResumeUrl: '/cv.pdf' } } }).settings.profile.fullResumeUrl, '/cv.pdf'); // internal paths untouched
  assert.equal(fresh.settings.cvTextSize, 'md');
  assert.equal(fresh.settings.showSections, true); // sectioned homepage by default
  assert.equal(fresh.settings.shuffleWhenFlat, false);
  assert.equal(fresh.settings.tagPillBackground, false);
  assert.equal(fresh.settings.btnGradientFrom, '');
  assert.equal(C.normalizeState({ settings: { showSections: false, shuffleWhenFlat: true, tagPillBackground: true } }).settings.showSections, false); // explicit off preserved
  assert.equal(C.normalizeState({ settings: { btnGradientFrom: '#ABCDEF', btnGradientTo: 'red' } }).settings.btnGradientFrom, '#abcdef'); // button gradient colors validated + lowercased
  assert.equal(C.normalizeState({ settings: { btnGradientFrom: '#ABCDEF', btnGradientTo: 'red' } }).settings.btnGradientTo, ''); // invalid gradient color dropped
  assert.equal(C.normalizeState({ settings: { cvTextSize: 'huge' } }).settings.cvTextSize, 'md');
  assert.equal(C.normalizeState({ settings: { cvTextSize: 'lg' } }).settings.cvTextSize, 'lg');
  assert.equal(fresh.settings.siteTitle, 'گالری ویدیوها | حسین مدق');
  assert.equal(C.normalizeState({ settings: { siteTitle: '  عنوان من  ' } }).settings.siteTitle, 'عنوان من');
  assert.equal(C.normalizeState({ settings: { siteTitle: '   ' } }).settings.siteTitle, 'گالری ویدیوها | حسین مدق');
  assert.ok(fresh.settings.profile.about.includes('۱۶۵'));
  // empty stored fields fall back to the PDF defaults only before profileVersion=1;
  // afterwards an explicitly cleared field stays cleared
  const cleared = C.normalizeState({ settings: { profileVersion: 1, profile: { phone: '' } } });
  assert.equal(cleared.settings.profile.phone, '');
  // pre-v2 saves: comma skills string converts to structured v2 and
  // list fields fill from the PDF defaults
  const v1 = C.normalizeState({ settings: { profileVersion: 1, profile: { skills: 'Premiere Pro, After Effects' } } });
  assert.deepEqual(v1.settings.profile.skills, [{ name: 'Premiere Pro', level: '' }, { name: 'After Effects', level: '' }]);
  assert.equal(v1.settings.profile.experiences.length, 5);
  // v2 saves keep intentionally cleared lists; invalid theme colors fall back
  const v2 = C.normalizeState({ settings: { profileVersion: 2, profile: { languages: [] }, theme: { accent: 'red', background: '#ABCDEF' } } });
  assert.equal(v2.settings.profile.languages.length, 0);
  assert.equal(v2.settings.theme.accent, '#a54cff');
  assert.equal(v2.settings.theme.background, '#abcdef');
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

test('maintenance mode defaults off and round-trips through normalizeState', () => {
  const d = C.normalizeState({});
  assert.equal(d.settings.maintenanceMode, false);
  assert.ok(typeof d.settings.maintenanceText === 'string' && d.settings.maintenanceText.length > 0);
  const on = C.normalizeState({ settings: { maintenanceMode: true, maintenanceText: 'به‌زودی برمی‌گردیم' } });
  assert.equal(on.settings.maintenanceMode, true);
  assert.equal(on.settings.maintenanceText, 'به‌زودی برمی‌گردیم');
});
