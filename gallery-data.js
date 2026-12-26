(function (root) {
  'use strict';
  const SUPABASE_URL = 'https://jspgikjakrqhvkgrkdku.supabase.co';
  const SUPABASE_ANON = 'sb_publishable_O1ICmFwK3f47Bdd9nvhrQQ_6yo8VolE';
  const OWNER = 'hnmodeq@gmail.com';
  const SESSION_KEY = 'hnmodeq-sb-session';
  const CACHE_KEY = 'hnmodeq-gallery-state-v1';
  let revision = 0;
  let stateCache = null;
  const core = () => root.GalleryCore;

  function session() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } }
  function setSession(value) { try { if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value)); else localStorage.removeItem(SESSION_KEY); } catch { /* storage may be unavailable */ } }
  function sessionFrom(data) {
    if (!data?.access_token) return null;
    return { access_token: data.access_token, refresh_token: data.refresh_token, email: data.user?.email || '', expires_at: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  }
  function headers(token) { return { apikey: SUPABASE_ANON, Authorization: `Bearer ${token || SUPABASE_ANON}`, 'Content-Type': 'application/json' }; }
  async function request(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeout || 12000);
    try {
      return await fetch(`${SUPABASE_URL}${path}`, { method: options.method || 'GET', headers: { ...headers(options.token), ...(options.headers || {}) }, body: options.body ? JSON.stringify(options.body) : undefined, signal: controller.signal });
    } finally { clearTimeout(timer); }
  }
  async function refresh() {
    const current = session();
    if (!current?.refresh_token) return null;
    try {
      const response = await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: current.refresh_token } });
      if (!response.ok) { setSession(null); return null; }
      const value = await response.json();
      const next = sessionFrom(value);
      if (next) setSession(next);
      return next;
    } catch { return current; }
  }
  async function activeSession() {
    const current = session();
    if (!current?.access_token) return null;
    if (current.expires_at && Date.now() > current.expires_at - 60000) return refresh();
    return current;
  }
  async function authFetch(path, options = {}) {
    let current = await activeSession();
    if (!current) throw new Error('برای ادامه ابتدا وارد حساب مالک شوید.');
    let response = await request(path, { ...options, token: current.access_token });
    if (response.status === 401) {
      current = await refresh();
      if (!current) throw new Error('نشست شما منقضی شد؛ دوباره وارد شوید.');
      response = await request(path, { ...options, token: current.access_token });
    }
    return response;
  }
  async function login(email, password) {
    const response = await request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
    const value = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(value.msg || value.error_description || value.message || 'ورود انجام نشد؛ ایمیل و رمز را بررسی کنید.');
    const next = sessionFrom(value);
    if (!next) throw new Error('پاسخ ورود معتبر نبود.');
    if (next.email.toLowerCase() !== OWNER) { throw new Error('فقط حساب مالک سایت اجازه مدیریت گالری را دارد.'); }
    setSession(next);
    return next;
  }
  async function signup(email, password) {
    const response = await request('/auth/v1/signup', { method: 'POST', body: { email, password } });
    const value = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(value.msg || value.message || 'ثبت‌نام انجام نشد.');
    return value;
  }
  function logout() { setSession(null); }
  function isOwner(current = session()) { return !!current?.access_token && String(current.email || '').toLowerCase() === OWNER; }

  function cachedState() {
    if (stateCache) return stateCache;
    try { const value = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); if (value) stateCache = core().normalizeState(value.data || value); } catch { /* unavailable */ }
    return stateCache;
  }
  async function loadState() {
    try {
      const response = await request('/rest/v1/gallery_data?id=eq.1&select=data,revision');
      if (!response.ok) throw new Error(`state ${response.status}`);
      const rows = await response.json();
      if (!Array.isArray(rows) || !rows.length) return core().normalizeState(cachedState());
      revision = Number(rows[0].revision) || 0;
      const value = core().normalizeState(rows[0].data);
      stateCache = value;
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data: value, revision })); } catch { /* unavailable */ }
      return value;
    } catch { return core().normalizeState(cachedState()); }
  }
  async function saveState(data) {
    const current = await activeSession();
    if (!isOwner(current)) throw new Error('فقط حساب مالک سایت اجازه تغییر گالری را دارد.');
    const response = await authFetch(`/rest/v1/gallery_data?id=eq.1&revision=eq.${revision}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: { data, revision: revision + 1, updated_at: new Date().toISOString() } });
    if (!response.ok) throw new Error('ذخیره انجام نشد؛ اتصال و سطح دسترسی را بررسی کنید.');
    const rows = await response.json().catch(() => []);
    if (!rows.length) throw new Error('گالری در پنجره‌ای دیگر تغییر کرده است. صفحه را تازه کنید و دوباره تلاش کنید.');
    revision = Number(rows[0].revision) || revision + 1;
    stateCache = core().normalizeState(rows[0].data || data);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data: stateCache, revision })); } catch { /* unavailable */ }
    return stateCache;
  }
  async function inventory(refresh = false) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const response = await fetch(`/api/gallery${refresh ? '?refresh=1' : ''}`, { headers: { Accept: 'application/json' }, signal: controller.signal, cache: refresh ? 'no-store' : 'default' });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const error = new Error(body.error || 'ارتباط با فضای ویدیوها برقرار نشد.');
        error.code = body.code || `HTTP_${response.status}`;
        throw error;
      }
      const value = await response.json();
      if (!Array.isArray(value.videos)) throw new Error('پاسخ فضای ویدیوها معتبر نبود.');
      if (value.posters && typeof value.posters === 'object') value.videos = value.videos.map(item => ({ ...item, ...(value.posters[item.key || item.pathname] ? { poster: value.posters[item.key || item.pathname] } : {}) }));
      return value;
    } finally { clearTimeout(timer); }
  }
  async function deleteBlob(key) {
    const current = await activeSession();
    if (!isOwner(current)) throw new Error('فقط حساب مالک سایت اجازه حذف فایل از Blob را دارد.');
    const response = await fetch('/api/gallery', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${current.access_token}` }, body: JSON.stringify({ action: 'delete', key }) });
    const value = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(value.error || 'حذف فایل انجام نشد.');
    return value;
  }
  async function transcodeBlob(key) {
    const current = await activeSession();
    if (!isOwner(current)) throw new Error('فقط حساب مالک سایت اجازه بهینه‌سازی فایل را دارد.');
    const response = await fetch('/api/gallery', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${current.access_token}` }, body: JSON.stringify({ action: 'transcode', key }) });
    const value = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(value.error || 'بهینه‌سازی انجام نشد.');
    return value;
  }
  root.GalleryData = { OWNER, SUPABASE_URL, SUPABASE_ANON, session, setSession, sessionFrom, activeSession, login, signup, logout, isOwner, loadState, saveState, inventory, deleteBlob, transcodeBlob, cachedState };
})(typeof globalThis !== 'undefined' ? globalThis : this);
