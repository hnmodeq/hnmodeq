const { list, del, put, get: blobGet } = require('@vercel/blob');
const { handleUpload } = require('@vercel/blob/client');
const { spawn } = require('node:child_process');
const { createHash, createHmac, timingSafeEqual } = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const OWNER = process.env.GALLERY_ADMIN_EMAIL || 'hnmodeq@gmail.com';
const SUPABASE_URL = process.env.GALLERY_SUPABASE_URL || 'https://izwisihqqrlbuosfxphw.supabase.co';
const SUPABASE_ANON = process.env.GALLERY_SUPABASE_ANON_KEY || 'sb_publishable_4-siZJ_2jeiVEGLNRcrqOQ_H8LwR6rg';
const VIDEO_EXT = /\.(mp4|m4v|mov|webm|ogv|ogg|avi|mkv|mpeg|mpg|3gp)(?:$|[?#])/i;
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif)(?:$|[?#])/i;
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v', 'video/ogg', 'video/x-matroska', 'video/avi', 'video/mpeg', 'video/3gpp', 'application/octet-stream'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
const token = () => process.env.HNMODEQ_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN || '';
let inventoryCache = null;
let cacheAt = 0;
const posterCache = new Map();
const posterPending = new Map();

function reply(res, status, data, cache = 'no-store') {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  // The gallery page can be previewed/deployed from another origin
  // (e.g. Arena preview or gallery-new), while the Blob API lives on
  // hnmodeq.ir. Public GET responses are safe to expose cross-origin;
  // mutating routes still require the owner Bearer token.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.end(JSON.stringify(data));
}
function isVideo(item) { return !!item && !String(item.pathname || '').startsWith('gallery/posters/') && (/^video\//i.test(item.contentType || '') || VIDEO_EXT.test(item.pathname || item.url || '')); }
function isImage(item) { return !!item && (/^image\//i.test(item.contentType || '') || IMAGE_EXT.test(item.pathname || item.url || '')); }
function stem(value) { let name = String(value || '').split('?')[0].split('/').pop().replace(/\.[^.]+$/, ''); try { name = decodeURIComponent(name); } catch {} return name.replace(/[-_](?:[A-Za-z0-9]{8,16})$/, '').replace(/[_-]+/g, ' ').toLowerCase().trim(); }
function samePoster(video, image) { const a = stem(video.pathname || video.url), b = stem(image.pathname || image.url); return a === b || b === `${a} poster` || b === `${a} thumbnail` || b === `${a} thumb`; }
function blobStorePath(value) { return String(value || '').replace(/^\/+/, '').replace(/\/+/g, '/'); }

async function inventory(force = false) {
  if (!token()) { const err = new Error('توکن Vercel Blob تنظیم نشده است.'); err.code = 'BLOB_NOT_CONFIGURED'; err.status = 503; throw err; }
  if (!force && inventoryCache && Date.now() - cacheAt < 30000) return inventoryCache;
  const all = [];
  let cursor;
  let pages = 0;
  do {
    const result = await list({ token: token(), limit: 1000, ...(cursor ? { cursor } : {}) });
    all.push(...result.blobs);
    cursor = result.hasMore ? result.cursor : null;
    if (++pages > 50) { const err = new Error('تعداد صفحات فضای Blob از حد مجاز گذشت.'); err.status = 502; throw err; }
  } while (cursor);
  inventoryCache = all; cacheAt = Date.now();
  return all;
}

function adminTokenExpected() {
  const secret = process.env.GALLERY_ADMIN_SECRET || '';
  if (!secret) return '';
  return createHmac('sha256', secret).update('hnmodeq-gallery-admin-v1').digest('hex');
}
function isAdminToken(req) {
  const expected = adminTokenExpected();
  if (!expected) return false;
  const match = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const got = Buffer.from(match[1]); const exp = Buffer.from(expected);
  return got.length === exp.length && timingSafeEqual(got, exp);
}
// ── One-time rescue for the stale-fallback overwrite ─────────────────
// The stored state was silently replaced with the normalized legacy
// (pre-Blob) snapshot: full-default purple theme, default site title,
// no sections, no tags and an EMPTY items map — all videos exist in
// Blob, but no (or stale-src) state entries point at them, so cards
// render from inventory while playback/sections/settings are broken.
// When that exact fingerprint is seen on read, rebuild the owner's
// known-good settings (rev-29 values) plus one items entry per
// inventory video, persist once, and serve the repaired state. The
// fingerprint disappears after the write, so this fires exactly once.
// Existing item entries are preserved; only the source fields the
// inventory owns (src/url/pathname/poster) are stripped so a stale
// saved value can never shadow the live Blob URL.
const REPAIR_DEFAULT_THEME = { accent: '#a54cff', accent2: '#f04ecb', background: '#0b0b13', surface: '#191925' };
const REPAIR_DEFAULT_TITLES = ['بخش اول', 'بخش دوم', 'بخش سوم', 'بخش چهارم'];
const REPAIR_SECTIONS = [
  ['sec-videography', 'ویدیوگرافی / تولید محتوا'],
  ['sec-motion', 'موشن گرافیک'],
  ['sec-editing', 'ادیت ویدیو'],
  ['sec-color', 'اصلاح رنگ'],
  ['sec-beforeafter', 'قبل و بعد برخی از نمونه کارها'],
  ['sec-shooting', 'تصویر برداری'],
];
function repairSectionsBroken(sections) {
  const list = Array.isArray(sections) ? sections : [];
  return !list.length || list.every(section => REPAIR_DEFAULT_TITLES.includes(section && (section.nameFa || section.title)));
}
function repairFingerprint(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const settings = (data.settings && typeof data.settings === 'object') ? data.settings : {};
  const theme = (settings.theme && typeof settings.theme === 'object') ? settings.theme : {};
  // The owner's brand accent is yellow (#ffcf40); the legacy default
  // purple means the theme was never customized (or was reverted to
  // the ancient snapshot). The other theme fields can legitimately
  // hold partial customizations carried in by a stale-cache save, so
  // the accent alone is the reliable marker. A deliberate purple
  // accent would be flipped once here and can simply be re-picked in
  // the panel afterwards.
  const accent = String(theme.accent || REPAIR_DEFAULT_THEME.accent).toLowerCase();
  if (accent !== REPAIR_DEFAULT_THEME.accent) return false;
  const items = (data.items && typeof data.items === 'object' && !Array.isArray(data.items)) ? data.items : {};
  const itemsEmpty = Object.keys(items).length === 0;
  const titleDefault = !settings.siteTitle || settings.siteTitle === 'گالری ویدیوها | حسین مدق';
  return itemsEmpty || repairSectionsBroken(data.sections) || titleDefault;
}
function buildRepairState(data, pathnames) {
  if (!repairFingerprint(data) || !Array.isArray(pathnames) || !pathnames.length) return null;
  const settings = { ...((data.settings && typeof data.settings === 'object') ? data.settings : {}) };
  const themeIn = (settings.theme && typeof settings.theme === 'object') ? settings.theme : {};
  settings.theme = { accent: '#ffcf40', accent2: '#ffcf40', background: '#000000', surface: '#161616', text: themeIn.text || '#f6f5fb' };
  settings.siteTitle = 'حسین مدق | نمونه کار | رزومه';
  settings.columns = 6;
  settings.cvTextSize = 'sm';
  settings.cvBackground = '#303030';
  settings.cvPadding = 20;
  settings.cvRadius = 28;
  settings.cvScrollSync = false;
  settings.profileVersion = 2;
  settings.layoutVersion = 2;
  settings.sectionsSeeded = true;
  const profile = { ...((settings.profile && typeof settings.profile === 'object') ? settings.profile : {}) };
  profile.hiddenSections = ['experiences', 'education', 'courses', 'languages', 'achievements'];
  profile.hiddenContacts = ['website', 'instagram', 'linkedin'];
  settings.profile = profile;
  const sections = repairSectionsBroken(data.sections)
    ? REPAIR_SECTIONS.map(([id, nameFa]) => ({ id, nameFa, nameEn: '', description: '', tags: [] }))
    : data.sections;
  const items = {};
  const itemsIn = (data.items && typeof data.items === 'object' && !Array.isArray(data.items)) ? data.items : {};
  for (const [key, entry] of Object.entries(itemsIn)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const clean = { ...entry };
    if (clean.manual !== true) { delete clean.src; delete clean.url; delete clean.pathname; delete clean.poster; }
    items[key] = clean;
  }
  for (const pathname of pathnames) if (!(pathname in items)) items[pathname] = {};
  return { ...data, settings, sections, items };
}
async function maybeRepairState(parsed) {
  const data = parsed && parsed.data;
  if (!data || !repairFingerprint(data)) return parsed;
  try {
    const pathnames = (await inventory()).filter(isVideo).map(item => item.pathname).filter(Boolean);
    const repaired = buildRepairState(data, pathnames);
    if (!repaired) return parsed;
    const next = { revision: (Number(parsed.revision) || 0) + 1, data: repaired, updatedAt: new Date().toISOString() };
    try {
      const saved = await writeDbState(repaired, Number(parsed.revision) || 0);
      if (saved) { next.revision = saved.revision; next.updatedAt = saved.updatedAt || next.updatedAt; }
    } catch { /* DB not configured/reachable: Blob mirror below still applies */ }
    await mirrorBlobState(next.revision, next.data, next.updatedAt);
    console.log('[state-repair] applied, new revision', next.revision);
    return next;
  } catch (error) { console.warn('[state-repair] failed, serving stored state as-is:', error && error.message); return parsed; }
}

// ── Primary state store: Supabase Postgres (hnmodeq_state) ───────────
// Panel state + resume live in a Postgres row (id=1: jsonb data +
// optimistic revision), accessed server-side with the secret key
// (SUPABASE_SECRET_KEY, legacy name SUPABASE_SERVICE_ROLE_KEY).
// Writes are conditional on the expected revision, so a stale draft
// can never blindly overwrite newer data. When no key is configured
// (or the DB is unreachable), reads fall back to the legacy Blob
// file and writes go to Blob only. Blob also mirrors every DB write
// best-effort, so either store can serve as the other's fallback.
const DB_TABLE = 'hnmodeq_state';
const dbKey = () => process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
async function readDbState() {
  const key = dbKey();
  if (!key) return null;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${DB_TABLE}?id=eq.1&select=data,revision,updated_at`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('DB_READ_FAILED');
  const rows = await res.json().catch(() => []);
  if (!Array.isArray(rows) || !rows.length || !rows[0].data) return null;
  return { revision: Number(rows[0].revision) || 0, data: rows[0].data, updatedAt: rows[0].updated_at || '' };
}
async function writeDbState(data, baseRevision) {
  const key = dbKey();
  if (!key) return null;
  const base = Number(baseRevision) || 0;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${DB_TABLE}?id=eq.1&revision=eq.${base}`, {
    method: 'PATCH', headers, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ data, revision: base + 1, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error('DB_WRITE_FAILED');
  const rows = await res.json().catch(() => []);
  if (Array.isArray(rows) && rows.length) return { revision: base + 1, data: rows[0].data || data, updatedAt: rows[0].updated_at || '' };
  // No row matched: the revision moved (conflict), or the row does
  // not exist yet (first DB write from a rev-0 client).
  if (base !== 0) { const error = new Error('STATE_CONFLICT'); error.stateConflict = true; throw error; }
  const ins = await fetch(`${SUPABASE_URL}/rest/v1/${DB_TABLE}`, {
    method: 'POST', headers: { ...headers, Prefer: 'return=representation,resolution=merge-duplicates' }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ id: 1, data, revision: 1, updated_at: new Date().toISOString() }),
  });
  if (!ins.ok) { const error = new Error('STATE_CONFLICT'); error.stateConflict = true; throw error; }
  return { revision: 1, data, updatedAt: new Date().toISOString() };
}
async function mirrorBlobState(revision, data, updatedAt) {
  try {
    await put('gallery/state.json', JSON.stringify({ revision, data, updatedAt: updatedAt || new Date().toISOString() }), { access: 'public', token: token(), contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 0 });
  } catch { /* mirror is best-effort; the DB is primary */ }
}

async function readState() {
  // Returns the stored state, or null when it genuinely does not exist
  // yet (first save creates it). A TRANSIENT read failure is different
  // from "not created": callers must not mistake it for revision 0 and
  // blindly overwrite the stored state, so it throws STATE_READ_FAILED
  // and the handlers refuse (503) instead of writing. A successfully
  // read state passes through maybeRepairState (one-time rescue for
  // the stale-fallback overwrite; no-op for healthy states).
  try {
    const db = await readDbState();
    if (db && db.data) return maybeRepairState({ revision: db.revision, data: db.data, updatedAt: db.updatedAt });
  } catch { /* DB unavailable: fall through to the Blob stores below */ }
  let parsed = null;
  let readFailed = false;
  try {
    const result = await blobGet('gallery/state.json', { access: 'public', token: token() });
    if (result && result.stream) { const text = await new Response(result.stream).text(); parsed = JSON.parse(text); }
  } catch { readFailed = true; /* not created yet, or a transient read error */ }
  if (!parsed) {
    const storeId = process.env.HNMODEQ_STORE_ID || '';
    if (!storeId) {
      if (readFailed) throw new Error('STATE_READ_FAILED');
      return null;
    }
    try {
      const response = await fetch(`https://${storeId.replace(/^store_/i, '').toLowerCase()}.public.blob.vercel-storage.com/gallery/state.json`);
      if (response.status === 404) {
        if (readFailed) throw new Error('STATE_READ_FAILED');
        return null;
      }
      if (!response.ok) throw new Error('STATE_READ_FAILED');
      parsed = await response.json();
    } catch (error) {
      if (error.message === 'STATE_READ_FAILED') throw error;
      if (readFailed) throw new Error('STATE_READ_FAILED');
      return null;
    }
  }
  return maybeRepairState(parsed);
}

async function owner(req) {
  if (isAdminToken(req)) return { email: process.env.GALLERY_ADMIN_USERNAME || 'admin' };
  const authorization = req.headers.authorization || '';
  if (!/^Bearer\s+\S+$/i.test(authorization)) { const error = new Error('برای این کار ابتدا وارد حساب مالک شوید.'); error.status = 401; throw error; }
  const bearer = authorization.replace(/^Bearer\s+/i, '');
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) { const error = new Error('نشست شما معتبر نیست؛ دوباره وارد شوید.'); error.status = 401; throw error; }
  const user = await response.json();
  if (String(user.email || '').toLowerCase() !== OWNER.toLowerCase()) { const error = new Error('فقط حساب مالک سایت اجازه این کار را دارد.'); error.status = 403; throw error; }
  return user;
}

function binary() {
  const candidates = [path.join(__dirname, '..', 'node_modules', '@ffmpeg-installer', 'linux-x64', 'ffmpeg'), path.join(process.cwd(), 'node_modules', '@ffmpeg-installer', 'linux-x64', 'ffmpeg')];
  try { candidates.push(path.join(path.dirname(require.resolve('@ffmpeg-installer/linux-x64/package.json')), 'ffmpeg')); } catch {}
  const source = candidates.find(candidate => fs.existsSync(candidate));
  if (!source) throw new Error('باینری پیش‌نمایش در استقرار موجود نیست.');
  try { fs.accessSync(source, fs.constants.X_OK); return source; } catch {}
  const target = path.join(os.tmpdir(), 'hnmodeq-gallery-ffmpeg');
  if (!fs.existsSync(target)) fs.copyFileSync(source, target);
  fs.chmodSync(target, 0o755);
  return target;
}
function ffmpeg(url, fallback = false) {
  return new Promise((resolve, reject) => {
    const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-threads', '1', ...(fallback ? [] : ['-ss', '0.7']), '-i', url, ...(fallback ? ['-ss', '0'] : []), '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', '-f', 'image2pipe', '-vcodec', 'mjpeg', 'pipe:1'];
    const child = spawn(binary(), args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = []; let errors = ''; let size = 0; let settled = false;
    const timeout = setTimeout(() => { if (!settled) { settled = true; child.kill('SIGKILL'); reject(new Error('ساخت پیش‌نمایش زمان‌بر شد.')); } }, 22000);
    child.stdout.on('data', chunk => { size += chunk.length; if (size <= 3 * 1024 * 1024) chunks.push(chunk); else child.kill('SIGKILL'); });
    child.stderr.on('data', chunk => { if (errors.length < 3000) errors += chunk.toString(); });
    child.on('error', error => { if (!settled) { settled = true; clearTimeout(timeout); reject(error); } });
    child.on('close', code => { if (settled) return; settled = true; clearTimeout(timeout); if (code === 0 && size) resolve(Buffer.concat(chunks)); else reject(new Error(errors || 'پیش‌نمایش قابل ساخت نبود.')); });
  });
}

function transcodeToH264(url, tmp) {
  return new Promise((resolve, reject) => {
    const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-threads', '2', '-i', url, '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', '-f', 'mp4', '-y', tmp];
    const child = spawn(binary(), args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = ''; let settled = false;
    const timer = setTimeout(() => { if (!settled) { settled = true; try { child.kill('SIGKILL'); } catch {} reject(new Error('بهینه‌سازی زمان‌بر شد (حد مجاز سرور). دوباره تلاش کنید.')); } }, 54000);
    child.stderr.on('data', chunk => { if (err.length < 3000) err += chunk.toString(); });
    child.on('error', error => { if (!settled) { settled = true; clearTimeout(timer); reject(error); } });
    child.on('close', code => { if (settled) return; settled = true; clearTimeout(timer); if (code === 0) resolve(); else reject(new Error(err || 'تبدیل ویدیو ناموفق بود.')); });
  });
}
function videoCodecOf(info) { const line = (info.streams || []).find(v => /Video:/.test(v)) || ''; const m = line.match(/Video:\s*([a-z0-9]+)/i); return m ? m[1].toLowerCase() : ''; }

async function generatedPoster(video) {
  const key = video.pathname || video.url;
  if (posterCache.has(key)) return posterCache.get(key);
  if (posterPending.has(key)) return posterPending.get(key);
  const promise = (async () => {
    const existing = (await inventory()).find(item => isImage(item) && (item.pathname === `gallery/posters/${createHash('sha256').update(key).digest('hex')}.jpg` || samePoster(video, item)));
    if (existing) { posterCache.set(key, existing.url); return existing.url; }
    let data;
    try { data = await ffmpeg(video.url); } catch { data = await ffmpeg(video.url, true); }
    if (!data || data.length < 100) throw new Error('فایل پیش‌نمایش خالی بود.');
    const pathname = `gallery/posters/${createHash('sha256').update(key).digest('hex')}.jpg`;
    const saved = await put(pathname, data, { access: 'public', token: token(), contentType: 'image/jpeg', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 31536000 });
    posterCache.set(key, saved.url); inventoryCache = null;
    return saved.url;
  })();
  posterPending.set(key, promise);
  try { return await promise; } finally { posterPending.delete(key); }
}

function probeStream(url) {
  return new Promise(resolve => {
    let err = ''; let settled = false;
    const done = () => { if (settled) return; settled = true; clearTimeout(timer); const lines = err.split('\n').map(v => v.trim()).filter(Boolean); resolve({ duration: (lines.find(v => v.startsWith('Duration:')) || '').replace(/^Duration:\s*/, '').split(',')[0], streams: lines.filter(v => /^Stream #\d+:\d+/.test(v)) }); };
    const child = spawn(binary(), ['-hide_banner', '-nostdin', '-i', url], { stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} done(); }, 18000);
    child.stderr.on('data', chunk => { if (err.length < 262144) err += chunk.toString(); });
    child.stdout.on('data', () => {});
    child.on('error', done); child.on('close', done);
  });
}

async function get(req, res) {
  if (req.query?.blobstate) {
    // TEMPORARY recovery reader (remove after use): returns the raw
    // legacy Blob state file so panel settings lost in the Blob-to-DB
    // move (gallery tags, CV section order, item overrides) can be
    // merged back into the database. Same public data class as
    // ?state=1. Always answers HTTP 200 with an ok flag (diagnostics
    // tooling treats 5xx as transport failure), races every read
    // against a deadline (the quota-limited Blob API retries
    // internally and would otherwise hang the function), and tries
    // the fast-failing public read before the token read.
    const withTimeout = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT_' + ms)), ms))]);
    const errors = [];
    try {
      const storeId = String(process.env.HNMODEQ_STORE_ID || '').replace(/^store_/i, '').toLowerCase();
      if (!storeId) throw new Error('NO_STORE_ID');
      const started = Date.now();
      const response = await withTimeout(fetch(`https://${storeId}.public.blob.vercel-storage.com/gallery/state.json`), 5000);
      if (!response.ok) throw new Error('PUBLIC_HTTP_' + response.status);
      const parsed = await response.json();
      return reply(res, 200, { ok: true, source: 'blob-raw', via: 'public-get', ms: Date.now() - started, revision: parsed.revision ?? null, updatedAt: parsed.updatedAt || '', data: parsed.data || parsed }, 'no-store');
    } catch (error) { errors.push('public-get: ' + String(error?.message || error).slice(0, 200)); }
    try {
      const started = Date.now();
      const text = await withTimeout((async () => {
        const result = await blobGet('gallery/state.json', { access: 'public', token: token() });
        if (!result || !result.stream) throw new Error('BLOB_NOT_FOUND');
        return new Response(result.stream).text();
      })(), 7000);
      const parsed = JSON.parse(text);
      return reply(res, 200, { ok: true, source: 'blob-raw', via: 'token-get', ms: Date.now() - started, revision: parsed.revision ?? null, updatedAt: parsed.updatedAt || '', data: parsed.data || parsed }, 'no-store');
    } catch (error) { errors.push('token-get: ' + String(error?.message || error).slice(0, 200)); }
    return reply(res, 200, { ok: false, code: 'BLOB_READ_FAILED', errors }, 'no-store');
  }
  if (req.query?.state) {
    let current;
    try { current = await readState(); }
    catch { return reply(res, 503, { error: 'خواندن وضعیت ذخیره‌شده ناموفق بود.', code: 'STATE_READ_FAILED' }); }
    if (!current) return reply(res, 404, { error: 'نشست ذخیره‌شده‌ای نیست.', code: 'STATE_NOT_FOUND' });
    return reply(res, 200, current, 'no-store');
  }
  if (req.query?.probe) {
    const all = await inventory();
    const key = String(req.query.probe);
    const video = all.find(item => isVideo(item) && (item.pathname === key || item.url === key));
    if (!video) return reply(res, 404, { error: 'ویدیو پیدا نشد.', code: 'NOT_FOUND' });
    const info = await probeStream(video.url);
    return reply(res, 200, { key: video.pathname, pathname: video.pathname, contentType: video.contentType || '', size: video.size, uploadedAt: video.uploadedAt, ...info }, 'no-store');
  }
  const requested = req.query?.poster;
  if (requested) {
    const all = await inventory();
    const key = String(requested);
    const video = all.find(item => isVideo(item) && (item.pathname === key || item.url === key));
    if (!video) return reply(res, 404, { error: 'ویدیو پیدا نشد.', code: 'NOT_FOUND' }, 'public, max-age=60');
    const matching = all.find(item => isImage(item) && samePoster(video, item));
    const json = req.query?.json === '1';
    if (matching) { if (json) return reply(res, 200, { ok: true, url: matching.url }, 'public, max-age=60'); res.statusCode = 302; res.setHeader('Location', matching.url); res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800'); return res.end(); }
    try {
      const url = await generatedPoster(video);
      if (json) return reply(res, 200, { ok: true, url }, 'public, max-age=60');
      res.statusCode = 302; res.setHeader('Location', url); res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800'); return res.end();
    } catch (error) { console.warn('gallery poster:', error.message); return reply(res, json ? 200 : 404, { ...(json ? { ok: false } : {}), error: 'پیش‌نمایش این ویدیو موجود نیست.', code: 'POSTER_UNAVAILABLE', ...(json ? { detail: String(error.message || '').slice(0, 500) } : {}) }, 'public, max-age=300'); }
  }
  const refresh = req.query?.refresh === '1';
  const all = await inventory(refresh);
  const videos = all.filter(isVideo).map(item => ({ key: item.pathname, pathname: item.pathname, url: item.url, size: item.size, contentType: item.contentType, uploadedAt: item.uploadedAt }));
  const images = all.filter(isImage).map(item => ({ pathname: item.pathname, url: item.url, contentType: item.contentType }));
  const posters = {};
  for (const video of videos) { const match = images.find(image => samePoster(video, image) || image.pathname === `gallery/posters/${createHash('sha256').update(video.pathname).digest('hex')}.jpg`); if (match) posters[video.pathname] = match.url; }
  const matchingImages = images.filter(image => Object.values(posters).includes(image.url));
  return reply(res, 200, { videos: [...videos, ...matchingImages], posters, total: videos.length, source: 'blob' }, refresh ? 'no-store' : 'public, s-maxage=30, stale-while-revalidate=120');
}

async function post(req, res) {
  if (req.body?.action === 'login') {
    const username = process.env.GALLERY_ADMIN_USERNAME || '';
    const password = process.env.GALLERY_ADMIN_PASSWORD || '';
    if (!username || !password || !adminTokenExpected()) return reply(res, 503, { error: 'ورود مدیریت روی سرور تنظیم نشده است.', code: 'ADMIN_NOT_CONFIGURED' });
    if (String(req.body.username || '') !== username || String(req.body.password || '') !== password) return reply(res, 401, { error: 'نام کاربری یا رمز عبور اشتباه است.' });
    return reply(res, 200, { ok: true, token: adminTokenExpected(), username });
  }
  if (req.body?.action === 'state') {
    await owner(req);
    const data = req.body.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return reply(res, 400, { error: 'داده نامعتبر است.' });
    let current;
    // Refuse to write when the current revision cannot be read: guessing
    // revision 0 here would let a stale draft silently overwrite the
    // stored state (the stale-fallback overwrite bug). 503 = try again.
    try { current = await readState(); }
    catch { return reply(res, 503, { error: 'خواندن وضعیت فعلی ناموفق بود؛ ذخیره انجام نشد. دوباره تلاش کنید.', code: 'STATE_READ_FAILED' }); }
    const currentRevision = current ? Number(current.revision) || 0 : 0;
    if ((Number(req.body.baseRevision) || 0) !== currentRevision) return reply(res, 409, { error: 'نسخه قدیمی است؛ صفحه را تازه کنید.', code: 'STATE_CONFLICT', revision: currentRevision });
    const next = { revision: currentRevision + 1, data, updatedAt: new Date().toISOString() };
    if (dbKey()) {
      // DB is primary when configured: never fake success on a failed
      // DB write (that would diverge DB and Blob mirror silently).
      try { await writeDbState(data, currentRevision); }
      catch (error) {
        if (error && error.stateConflict) return reply(res, 409, { error: 'نسخه قدیمی است؛ صفحه را تازه کنید.', code: 'STATE_CONFLICT', revision: currentRevision });
        return reply(res, 502, { error: 'ذخیره در دیتابیس ناموفق بود؛ دوباره تلاش کنید.', code: 'DB_WRITE_FAILED' });
      }
      await mirrorBlobState(next.revision, data, next.updatedAt);
    } else {
      await put('gallery/state.json', JSON.stringify(next), { access: 'public', token: token(), contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 0 });
    }
    return reply(res, 200, { ok: true, revision: next.revision, data });
  }
  if (req.body?.action === 'transcode') {
    await owner(req);
    const key = String(req.body.key || '');
    if (!key) return reply(res, 400, { error: 'شناسه ویدیو لازم است.' });
    const all = await inventory(true);
    const video = all.find(item => isVideo(item) && (item.pathname === key || item.url === key));
    if (!video) return reply(res, 404, { error: 'این ویدیو در فضای Blob پیدا نشد.' });
    const info = await probeStream(video.url);
    const codec = videoCodecOf(info);
    if (codec === 'h264') return reply(res, 200, { ok: true, skipped: true, key: video.pathname });
    const tmp = path.join(os.tmpdir(), `hnmodeq-transcode-${Date.now()}.mp4`);
    try {
      await transcodeToH264(video.url, tmp);
      const data = fs.readFileSync(tmp);
      const saved = await put(video.pathname, data, { access: 'public', token: token(), contentType: 'video/mp4', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 0 });
      inventoryCache = null; posterCache.delete(video.pathname);
      return reply(res, 200, { ok: true, key: video.pathname, url: saved.url, from: codec || 'unknown', size: data.length });
    } finally { try { fs.unlinkSync(tmp); } catch {} }
  }
  if (req.body?.action === 'delete') {
    await owner(req);
    const key = String(req.body.key || '');
    if (!key) return reply(res, 400, { error: 'شناسه ویدیو لازم است.' });
    const all = await inventory(true);
    const video = all.find(item => isVideo(item) && (item.pathname === key || item.url === key));
    if (!video) return reply(res, 404, { error: 'این ویدیو در فضای Blob پیدا نشد.' });
    await del(video.url, { token: token() });
    inventoryCache = null; posterCache.delete(key);
    return reply(res, 200, { ok: true });
  }
  if (req.body?.type === 'blob.generate-client-token') {
    await owner(req);
    if (!token()) return reply(res, 503, { error: 'توکن Vercel Blob تنظیم نشده است.', code: 'BLOB_NOT_CONFIGURED' });
    const result = await handleUpload({ token: token(), request: req, body: req.body, onBeforeGenerateToken: async pathname => {
      const clean = blobStorePath(pathname);
      const isPoster = clean.startsWith('gallery/posters/') && IMAGE_EXT.test(clean);
      const isVideoPath = clean.startsWith('gallery/videos/') && VIDEO_EXT.test(clean);
      if ((!isPoster && !isVideoPath) || clean.includes('..')) throw new Error('فقط ویدیو یا تصویر در مسیر گالری مجاز است.');
      return { allowedContentTypes: isPoster ? IMAGE_TYPES : VIDEO_TYPES, maximumSizeInBytes: isPoster ? 10 * 1024 * 1024 : 1024 * 1024 * 1024, addRandomSuffix: true, allowOverwrite: false, cacheControlMaxAge: 31536000 };
    } });
    inventoryCache = null;
    return reply(res, 200, result);
  }
  return reply(res, 400, { error: 'درخواست نامعتبر است.' });
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'OPTIONS') return reply(res, 204, {});
    if (req.method === 'GET' || req.method === 'HEAD') return await get(req, res);
    if (req.method === 'POST') return await post(req, res);
    res.setHeader('Allow', 'GET, HEAD, POST, OPTIONS'); return reply(res, 405, { error: 'این روش پشتیبانی نمی‌شود.' });
  } catch (error) {
    console.error('gallery API:', error.message || error);
    return reply(res, Number(error.status) || 502, { error: error.status === 503 ? error.message : error.status === 401 || error.status === 403 || error.status === 400 ? error.message : 'ارتباط با Vercel Blob برقرار نشد؛ دوباره تلاش کنید.', code: error.code || 'GALLERY_ERROR' });
  }
};
module.exports._internals = { inventory, isVideo, isImage, samePoster, stem, binary, ffmpeg, owner, probeStream, transcodeToH264, videoCodecOf, repairFingerprint, buildRepairState, readDbState, writeDbState };
