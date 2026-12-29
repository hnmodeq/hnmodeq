(function (root) {
  'use strict';
  // Admin auth + gallery state.
  // - Login: POST /api/gallery {action:'login'} with username/password;
  //   the server (env GALLERY_ADMIN_*) returns a stateless admin token.
  // - State: stored in the hnmodeq_state Supabase table, accessed
  //   server-side via GET/POST /api/gallery with optimistic revision
  //   checks (Blob state.json is a mirror/fallback). If the API is
  //   unreachable, loadState() falls back to reading the same table
  //   with the public key (read-only emergency path).
  const SUPABASE_URL = 'https://izwisihqqrlbuosfxphw.supabase.co';
  const SUPABASE_ANON = 'sb_publishable_4-siZJ_2jeiVEGLNRcrqOQ_H8LwR6rg';
  const SESSION_KEY = 'hnmodeq-admin-session';
  const CACHE_KEY = 'hnmodeq-gallery-state-v1';
  let revision = 0; // Blob-state revision last known (0 = not created yet)
  let stateCache = null;
  let lastKnownJson = null; // normalized JSON of the last snapshot known to match the server (null = never loaded from server this session)
  const core = () => root.GalleryCore;

  function session() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } }
  function setSession(value) { try { if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value)); else localStorage.removeItem(SESSION_KEY); } catch { /* storage may be unavailable */ } }
  function isOwner(current = session()) { return !!current?.token; }
  function logout() { setSession(null); }

  async function apiRequest(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeout || 16000);
    try {
      const response = await fetch(path, { method: options.method || 'GET', headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}) }, body: options.body ? JSON.stringify(options.body) : undefined, signal: controller.signal, cache: options.cache });
      const value = await response.json().catch(() => ({}));
      if (!response.ok) { const error = new Error(value.error || `HTTP_${response.status}`); error.status = response.status; error.code = value.code || ''; throw error; }
      return value;
    } finally { clearTimeout(timer); }
  }

  async function login(username, password) {
    const value = await apiRequest('/api/gallery', { method: 'POST', body: { action: 'login', username, password } });
    if (!value.token) throw new Error('پاسخ ورود معتبر نبود. دوباره تلاش کنید.');
    setSession({ token: value.token, username: value.username || username });
    return value;
  }

  function cachedState() {
    if (stateCache) return stateCache;
    try { const value = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); if (value) stateCache = core().normalizeState(value.data || value); } catch { /* unavailable */ }
    return stateCache;
  }
  function cacheLocal(value) {
    stateCache = value;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data: value, revision })); } catch { /* unavailable */ }
  }

  async function loadState() {
    try {
      const value = await apiRequest('/api/gallery?state=1', { cache: 'no-store', timeout: 12000 });
      if (value && value.data) { revision = Number(value.revision) || 0; const normalized = core().normalizeState(value.data); cacheLocal(normalized); lastKnownJson = JSON.stringify(normalized); return normalized; }
    } catch { /* fall through to the legacy migration source */ }
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/hnmodeq_state?id=eq.1&select=data,revision`, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}`, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
      if (response.ok) {
        const rows = await response.json();
        if (Array.isArray(rows) && rows.length && rows[0].data) {
          revision = 0; // Blob state not created yet; first save creates it at revision 1
          const normalized = core().normalizeState(rows[0].data);
          // Record what we know about the server so saveState's 409 guard
          // can tell a drifted-but-identical server snapshot from one that
          // holds NEWER edits (PR #30 guard). The legacy row is NOT the
          // server's current state — it is a pre-Blob snapshot — but it is
          // the snapshot this session based its draft on, so pinning it
          // here means a later save that meets a diverged Blob state
          // surfaces the conflict instead of silently overwriting it with
          // the old snapshot (the stale-fallback overwrite bug).
          lastKnownJson = JSON.stringify(normalized);
          cacheLocal(normalized);
          return normalized;
        }
      }
    } catch { /* unavailable */ }
    const normalized = core().normalizeState(cachedState());
    // Same pin as the Supabase fallback above: this draft is based on the
    // local snapshot, so record it — a save that meets a diverged server
    // state must surface the 409 conflict instead of overwriting it with
    // this (possibly stale) snapshot. Even pure defaults get pinned: if
    // the server holds real edits, overwriting them with defaults is the
    // worst outcome, and a page refresh resolves it.
    lastKnownJson = JSON.stringify(normalized);
    return normalized;
  }

  async function saveState(data) {
    const current = session();
    if (!isOwner(current)) throw new Error('برای ادامه ابتدا وارد حساب مالک شوید.');
    const post = baseRevision => apiRequest('/api/gallery', { method: 'POST', token: current.token, timeout: 20000, body: { action: 'state', data, baseRevision } });
    const finish = value => {
      revision = Number(value.revision) || revision + 1;
      const normalized = core().normalizeState(value.data || data);
      cacheLocal(normalized);
      lastKnownJson = JSON.stringify(normalized);
      return normalized;
    };
    try {
      return finish(await post(revision));
    } catch (error) {
      if (error.status !== 409) throw error;
      // Stale revision. Retry only when the server snapshot is still
      // exactly the one this session loaded/last saved (lastKnownJson):
      // the revision drifted without a real divergence (e.g. the first
      // load fell back before Blob state existed). If it differs,
      // someone saved in between — blindly retrying would silently
      // revert their edits, so surface a conflict and keep the draft.
      try {
        const latest = await apiRequest('/api/gallery?state=1', { cache: 'no-store', timeout: 12000 });
        if (latest && latest.data) {
          revision = Number(latest.revision) || revision;
          if (lastKnownJson && JSON.stringify(core().normalizeState(latest.data)) !== lastKnownJson) {
            const conflict = new Error('تغییرات در پنجره یا دستگاه دیگری ذخیره شده است. صفحه را تازه کنید تا آخرین نسخه را ببینید؛ ویرایش فعلی شما در همین صفحه باقی می‌ماند.');
            conflict.status = 409;
            throw conflict;
          }
        }
      } catch (error) {
        if (error.status === 409) throw error;
        /* keep the old revision; the retry below decides */
      }
      try {
        return finish(await post(revision));
      } catch (retryError) {
        if (retryError.status === 409) throw new Error('تغییرات در پنجره‌ای دیگر ذخیره شده است. صفحه را تازه کنید و دوباره تلاش کنید.');
        throw retryError;
      }
    }
  }

  async function inventory(refresh = false) {
    const value = await apiRequest(`/api/gallery${refresh ? '?refresh=1' : ''}`, { cache: refresh ? 'no-store' : 'default' });
    if (!Array.isArray(value.videos)) throw new Error('پاسخ فضای ویدیوها معتبر نبود.');
    if (value.posters && typeof value.posters === 'object') value.videos = value.videos.map(item => ({ ...item, ...(value.posters[item.key || item.pathname] ? { poster: value.posters[item.key || item.pathname] } : {}) }));
    return value;
  }

  async function adminPost(body) {
    const current = session();
    if (!isOwner(current)) throw new Error('برای ادامه ابتدا وارد حساب مالک شوید.');
    return apiRequest('/api/gallery', { method: 'POST', token: current.token, body });
  }
  function deleteBlob(key) { return adminPost({ action: 'delete', key }); }
  function transcodeBlob(key) { return adminPost({ action: 'transcode', key }); }

  root.GalleryData = { SUPABASE_URL, SUPABASE_ANON, session, setSession, login, logout, isOwner, loadState, saveState, inventory, deleteBlob, transcodeBlob, cachedState };
})(typeof globalThis !== 'undefined' ? globalThis : this);
