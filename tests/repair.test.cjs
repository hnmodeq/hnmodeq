const test = require('node:test');
const assert = require('node:assert/strict');

const { repairFingerprint, buildRepairState } = require('../api/gallery.js')._internals;

// The Dec-29 stale-fallback overwrite left the stored state as the
// normalized legacy snapshot: full-default theme, default title, no
// sections/tags and an empty items map. The one-time server rescue
// (maybeRepairState in api/gallery.js) detects exactly that
// fingerprint and rebuilds the owner's known-good rev-29 settings.

const broken = () => ({
  items: {},
  sections: [],
  tags: [],
  categories: [{ id: 'motion', name: 'موشن گرافیک' }],
  settings: {
    siteTitle: 'گالری ویدیوها | حسین مدق',
    columns: 5,
    theme: { accent: '#a54cff', accent2: '#f04ecb', background: '#0b0b13', surface: '#191925', text: '#f6f5fb' },
    profile: { name: 'حسین مدق' },
  },
});

test('fingerprint matches the broken ancient-normalized state', () => {
  assert.equal(repairFingerprint(broken()), true);
  // Raw legacy shape (settings never filled in) also matches.
  assert.equal(repairFingerprint({ items: {}, settings: {}, categories: [] }), true);
});

test('fingerprint does not match a healthy customized state', () => {
  const healthy = broken();
  healthy.settings.theme.accent = '#ffcf40';
  healthy.settings.siteTitle = 'حسین مدق | نمونه کار | رزومه';
  healthy.items = { '1.mp4': {} };
  healthy.sections = [{ id: 'sec-motion', nameFa: 'موشن گرافیک' }];
  assert.equal(repairFingerprint(healthy), false);
  assert.equal(buildRepairState(healthy, ['1.mp4', '2.mp4']), null);
});

test('default theme alone with real items/sections/title is left alone', () => {
  const data = broken();
  data.items = { '1.mp4': { title: 'x' } };
  data.sections = [{ id: 's1', nameFa: 'ویدیوگرافی / تولید محتوا' }];
  data.settings.siteTitle = 'عنوان سفارشی';
  assert.equal(repairFingerprint(data), false);
});

test('buildRepairState restores rev-29 settings and one entry per video', () => {
  const repaired = buildRepairState(broken(), ['1.mp4', '2.mp4', '3.mp4']);
  assert.ok(repaired);
  assert.equal(repaired.settings.theme.accent, '#ffcf40');
  assert.equal(repaired.settings.theme.background, '#000000');
  assert.equal(repaired.settings.theme.surface, '#161616');
  assert.equal(repaired.settings.siteTitle, 'حسین مدق | نمونه کار | رزومه');
  assert.equal(repaired.settings.columns, 6);
  assert.equal(repaired.settings.cvTextSize, 'sm');
  assert.equal(repaired.settings.cvBackground, '#303030');
  assert.equal(repaired.settings.cvPadding, 20);
  assert.equal(repaired.settings.cvRadius, 28);
  assert.equal(repaired.settings.profileVersion, 2);
  assert.deepEqual(repaired.settings.profile.hiddenSections, ['experiences', 'education', 'courses', 'languages', 'achievements']);
  assert.deepEqual(repaired.settings.profile.hiddenContacts, ['website', 'instagram', 'linkedin']);
  assert.equal(repaired.settings.profile.name, 'حسین مدق'); // existing profile preserved
  assert.deepEqual(Object.keys(repaired.items).sort(), ['1.mp4', '2.mp4', '3.mp4']);
  assert.equal(repaired.sections.length, 6);
  assert.equal(repaired.sections[0].nameFa, 'ویدیوگرافی / تولید محتوا');
  assert.equal(repaired.sections[5].nameFa, 'تصویر برداری');
});

test('stale source fields are stripped so inventory URLs win; manual entries kept', () => {
  const data = broken();
  data.items = {
    '1.mp4': { src: 'https://dead.example/old.mp4', url: 'https://dead.example/old.mp4', pathname: 'old.mp4', poster: 'https://dead.example/p.jpg', title: 'عنوان نگه‌داشته' },
    'm.mp4': { manual: true, src: 'https://example.com/manual.mp4' },
  };
  const repaired = buildRepairState(data, ['1.mp4', '2.mp4']);
  assert.equal(repaired.items['1.mp4'].src, undefined);
  assert.equal(repaired.items['1.mp4'].poster, undefined);
  assert.equal(repaired.items['1.mp4'].title, 'عنوان نگه‌داشته');
  assert.equal(repaired.items['m.mp4'].src, 'https://example.com/manual.mp4');
  assert.deepEqual(repaired.items['2.mp4'], {});
});

test('real sections are preserved when only items/theme are broken', () => {
  const data = broken();
  data.sections = [{ id: 'keep-me', nameFa: 'بخش سفارشی من' }];
  const repaired = buildRepairState(data, ['1.mp4']);
  assert.deepEqual(repaired.sections, [{ id: 'keep-me', nameFa: 'بخش سفارشی من' }]);
});

test('no inventory videos means no repair write', () => {
  assert.equal(buildRepairState(broken(), []), null);
  assert.equal(buildRepairState(broken(), null), null);
});

test('partially customized theme with default purple accent still repairs', () => {
  const data = broken();
  data.settings.theme.background = '#000000';
  data.settings.theme.surface = '#161616';
  assert.equal(repairFingerprint(data), true);
  const repaired = buildRepairState(data, ['1.mp4']);
  assert.equal(repaired.settings.theme.accent, '#ffcf40');
  assert.equal(repaired.settings.theme.background, '#000000');
});

const { readDbState, writeDbState } = require('../api/gallery.js')._internals;

test('readDbState is null when no secret key is configured', async () => {
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_SECRET_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    assert.equal(await readDbState(), null);
  } finally {
    if (prevSecret !== undefined) process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevService !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevService;
  }
});

test('writeDbState PATCHes conditionally on revision and maps empty result to conflict', async () => {
  const prevFetch = global.fetch;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_SECRET_KEY = 'test-secret-key';
  const calls = [];
  try {
    global.fetch = async (url, opts) => {
      calls.push({ url: String(url), opts });
      return { ok: true, status: 200, json: async () => [] };
    };
    await assert.rejects(() => writeDbState({ a: 1 }, 3), /STATE_CONFLICT/);
    assert.match(calls[0].url, /hnmodeq_state\?id=eq\.1&revision=eq\.3/);
    assert.equal(calls[0].opts.method, 'PATCH');
    global.fetch = async () => ({ ok: true, status: 200, json: async () => [{ revision: 4, data: { a: 1 }, updated_at: '2026-12-29T00:00:00Z' }] });
    const ok = await writeDbState({ a: 1 }, 3);
    assert.equal(ok.revision, 4);
    assert.deepEqual(ok.data, { a: 1 });
  } finally {
    global.fetch = prevFetch;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
  }
});
