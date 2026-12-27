/* ═══════════════════════════════════════════════════════════
   پنل مدیریت رزومه — edits CV data (cv-data.js defaults +
   localStorage override). Export cv-data.js to make it permanent.
   ═══════════════════════════════════════════════════════════ */
(() => {
'use strict';

const $  = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = (n, pad = 0) => {
  let s = String(Math.round(n));
  while (s.length < pad) s = '0' + s;
  return s.replace(/\d/g, d => FA[+d]);
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const clone = o => JSON.parse(JSON.stringify(o));

/* ─── data load (same merge as the public site) ─── */
const CV_KEY = 'hnmodeq-cv-v1';
function loadData() {
  const base = clone(window.CV_DATA_DEFAULTS || {});
  // private defaults live in cv-private.js (panel-only file)
  base.private = { ...(window.CV_PRIVATE_DEFAULTS || {}), ...(base.private || {}) };
  try {
    const raw = localStorage.getItem(CV_KEY);
    if (!raw) return base;
    const over = JSON.parse(raw);
    return {
      ...base, ...over,
      name:     { ...(base.name     || {}), ...(over.name     || {}) },
      contact:  { ...(base.contact  || {}), ...(over.contact  || {}) },
      private:  { ...(base.private  || {}), ...(over.private  || {}) },
      texts:    { ...(base.texts    || {}), ...(over.texts    || {}) },
      profile:  { ...(base.profile  || {}), ...(over.profile  || {}) },
      supabase: { ...(base.supabase || {}), ...(over.supabase || {}) },
    };
  } catch { return base; }
}
let data = loadData();
const save = () => {
  localStorage.setItem(CV_KEY, JSON.stringify(data));
  syncToSupabase();
  toast('ذخیره شد ✓');
};

/* ─── Supabase auth + sync (REST, no SDK needed) ─── */
const SB_SESSION_KEY = 'hnmodeq-sb-session';
const sbCfg = () => data.supabase || {};
const sbReady = () => !!(sbCfg().url && sbCfg().anonKey);
const getSession = () => { try { return JSON.parse(localStorage.getItem(SB_SESSION_KEY)); } catch { return null; } };
const setSession = sess => sess ? localStorage.setItem(SB_SESSION_KEY, JSON.stringify(sess)) : localStorage.removeItem(SB_SESSION_KEY);
const sbHeaders = (token) => ({
  apikey: sbCfg().anonKey,
  Authorization: `Bearer ${token || sbCfg().anonKey}`,
  'Content-Type': 'application/json',
  Prefer: 'resolution=merge-duplicates',
});
async function sbFetch(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${sbCfg().url.replace(/\/$/, '')}${path}`, {
    method, headers: sbHeaders(token), body: body ? JSON.stringify(body) : undefined,
  });
  return res;
}
async function sbRefreshToken() {
  const sess = getSession();
  if (!sess?.refresh_token) return null;
  const res = await sbFetch('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: sess.refresh_token } });
  if (!res.ok) { setSession(null); return null; }
  const j = await res.json();
  const next = { access_token: j.access_token, refresh_token: j.refresh_token, email: j.user?.email || sess.email, expires_at: Date.now() + (j.expires_in || 3600) * 1000 };
  setSession(next);
  return next;
}
async function sbAuthedFetch(path, opts = {}) {
  let sess = getSession();
  if (sess && sess.expires_at && Date.now() > sess.expires_at - 60000) sess = await sbRefreshToken();
  let res = await sbFetch(path, { ...opts, token: sess?.access_token });
  if (res.status === 401 && sess) {
    const fresh = await sbRefreshToken();
    if (fresh) res = await sbFetch(path, { ...opts, token: fresh.access_token });
    else { setSession(null); renderAuth(); }
  }
  return res;
}
const cloudPayload = () => { const c = JSON.parse(JSON.stringify(data)); delete c.private; return c; };
async function syncToSupabase() {
  if (!sbReady() || !getSession()) return;
  try {
    const res = await sbAuthedFetch('/rest/v1/cv_data', {
      method: 'POST',
      body: { id: 1, data: cloudPayload(), updated_at: new Date().toISOString() },
    });
    if (res.status === 409 || res.status === 400) {
      await sbAuthedFetch('/rest/v1/cv_data?id=eq.1', { method: 'PATCH', body: { data: cloudPayload(), updated_at: new Date().toISOString() } });
    }
  } catch { /* offline — localStorage copy is safe */ }
}
async function pullFromSupabase() {
  if (!sbReady() || !getSession()) return;
  try {
    const res = await sbAuthedFetch('/rest/v1/cv_data?id=eq.1&select=data');
    if (!res.ok) return;
    const rows = await res.json();
    const remote = rows?.[0]?.data;
    if (remote && typeof remote === 'object') {
      delete remote.private;
      data = { ...clone(window.CV_DATA_DEFAULTS || {}), ...remote, private: data.private };
      localStorage.setItem(CV_KEY, JSON.stringify(data));
      render();
    }
  } catch { /* keep local */ }
}

/* ─── toast ─── */
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), 2200);
}

/* ─── field schema helpers ─── */
const F = {
  text:     (key, label, hint = '') => ({ key, label, type: 'text', hint }),
  area:     (key, label, hint = '') => ({ key, label, type: 'textarea', hint }),
  num:      (key, label, hint = '') => ({ key, label, type: 'number', hint }),
  check:    (key, label) => ({ key, label, type: 'checkbox' }),
  lines:    (key, label, hint = '') => ({ key, label, type: 'lines', hint }),
};

/* ─── section definitions ─── */
const SECTIONS = [
  {
    id: 'profile', title: 'مشخصات فردی', single: true,
    fields: [
      F.text('name.fa', 'نام (فارسی)'),
      F.text('name.en', 'نام (انگلیسی)'),
      F.text('title', 'عنوان شغلی'),
      F.text('location', 'محل سکونت'),
      F.text('tagline', 'جمله‌ی معرفی (زیر تیتر هیرو)'),
      F.area('about', 'درباره‌ی من'),
    ],
    get: () => data, set: v => { data = v; },
    kv: () => [
      ['نام', `${data.name?.fa || ''} / ${data.name?.en || ''}`],
      ['عنوان شغلی', data.title],
      ['محل سکونت', data.location],
      ['جمله‌ی معرفی', data.tagline],
      ['درباره‌ی من', data.about],
    ],
    filled: () => !!(data.name?.fa && data.title),
  },
  {
    id: 'contact', title: 'اطلاعات تماس', single: true,
    fields: [
      F.text('contact.email', 'ایمیل'),
      F.text('contact.instagram', 'لینک اینستاگرام'),
      F.text('contact.resume', 'لینک رزومه (جاب‌ویژن)'),
      F.text('contact.linkedin', 'لینک لینکدین (خالی = نمایش داده نمی‌شود)'),
    ],
    get: () => data, set: v => { data = v; },
    kv: () => [
      ['ایمیل', data.contact?.email],
      ['اینستاگرام', data.contact?.instagram],
      ['رزومه', data.contact?.resume],
      ['لینکدین', data.contact?.linkedin],
    ],
    filled: () => !!(data.contact?.email && data.contact?.instagram),
  },
  {
    id: 'private', title: 'حقوق و سابقه کاری', single: true, locked: true,
    note: '🔒 این بخش خصوصی است و در سایت عمومی نمایش داده نمی‌شود.',
    fields: [
      F.text('private.phone', 'شماره موبایل'),
      F.text('private.salary', 'حقوق درخواستی'),
      F.text('private.experienceYears', 'میزان سابقه کاری'),
      F.text('private.age', 'سن'),
      F.text('private.marital', 'وضعیت تأهل'),
      F.text('private.military', 'وضعیت خدمت سربازی'),
    ],
    get: () => data, set: v => { data = v; },
    kv: () => [
      ['شماره موبایل', data.private?.phone],
      ['حقوق درخواستی', data.private?.salary],
      ['سابقه کاری', data.private?.experienceYears],
      ['سن', data.private?.age],
      ['وضعیت تأهل', data.private?.marital],
      ['خدمت سربازی', data.private?.military],
    ],
    filled: () => !!(data.private?.phone || data.private?.salary),
  },
  {
    id: 'stats', title: 'آمار و دستاوردها',
    fields: [
      F.num('value', 'عدد', 'مثلاً ۱۶۵'),
      F.text('suffix', 'پسوند', 'مثلاً + یا هزار'),
      F.text('label1', 'برچسب — خط اول'),
      F.text('label2', 'برچسب — خط دوم'),
      F.check('marked', 'برجسته (قرمز)'),
    ],
    get: () => data.stats || [], set: v => { data.stats = v; },
    itemTitle: it => `${fa(it.value || 0)}${it.suffix || ''}`,
    itemSub: it => (it.label || []).join(' / '),
    toForm: it => ({ value: it.value, suffix: it.suffix || '', label1: (it.label || [])[0] || '', label2: (it.label || [])[1] || '', marked: !!it.marked }),
    fromForm: f => ({ value: +f.value || 0, suffix: f.suffix || '', label: [f.label1, f.label2].filter(Boolean), marked: !!f.marked }),
    filled: () => (data.stats || []).length > 0,
  },
  {
    id: 'skills', title: 'مهارت‌ها',
    fields: [
      F.text('title', 'عنوان دسته'),
      F.lines('tags', 'برچسب‌ها', 'هر برچسب در یک خط'),
    ],
    get: () => data.skills || [], set: v => { data.skills = v; },
    itemTitle: it => it.title || '',
    itemSub: it => (it.tags || []).join('، '),
    toForm: it => ({ title: it.title || '', tags: (it.tags || []).join('\n') }),
    fromForm: f => ({ title: f.title || '', tags: String(f.tags || '').split('\n').map(s => s.trim()).filter(Boolean) }),
    filled: () => (data.skills || []).length > 0,
  },
  {
    id: 'tools', title: 'ابزارها', single: true,
    fields: [F.lines('tools', 'ابزارها', 'هر ابزار در یک خط')],
    get: () => data, set: v => { data = v; },
    kv: () => [['ابزارها', (data.tools || []).join(' ○ ')]],
    toForm: () => ({ tools: (data.tools || []).join('\n') }),
    fromForm: f => ({ tools: String(f.tools || '').split('\n').map(s => s.trim()).filter(Boolean) }),
    filled: () => (data.tools || []).length > 0,
  },
  {
    id: 'credits', title: 'گواهی‌ها و دوره‌ها',
    fields: [
      F.text('pre', 'متن قبل از بخش برجسته'),
      F.text('bold', 'بخش برجسته (قرمز)'),
      F.text('post', 'متن بعد از بخش برجسته'),
    ],
    get: () => data.credits || [], set: v => { data.credits = v; },
    itemTitle: it => `${it.pre || ''} ${it.bold || ''}`.trim(),
    itemSub: it => it.post || '',
    toForm: it => ({ pre: it.pre || '', bold: it.bold || '', post: it.post || '' }),
    fromForm: f => ({ pre: f.pre || '', bold: f.bold || '', post: f.post || '' }),
    filled: () => (data.credits || []).length > 0,
  },
  {
    id: 'education', title: 'سوابق تحصیلی',
    fields: [
      F.text('title', 'مدرک'),
      F.text('school', 'دانشگاه / موسسه'),
      F.text('years', 'سال‌ها', 'مثلاً ۱۳۹۲–۱۳۹۵'),
    ],
    get: () => data.education || [], set: v => { data.education = v; },
    itemTitle: it => it.title || '',
    itemSub: it => `${it.school || ''} (${it.years || ''})`,
    toForm: it => ({ title: it.title || '', school: it.school || '', years: it.years || '' }),
    fromForm: f => ({ title: f.title || '', school: f.school || '', years: f.years || '' }),
    filled: () => (data.education || []).length > 0,
  },
  {
    id: 'languages', title: 'زبان‌های خارجی',
    fields: [
      F.text('lang', 'زبان'),
      F.text('level', 'سطح', 'مثلاً بالاتر از متوسط'),
    ],
    get: () => data.languages || [], set: v => { data.languages = v; },
    itemTitle: it => it.lang || '',
    itemSub: it => it.level || '',
    toForm: it => ({ lang: it.lang || '', level: it.level || '' }),
    fromForm: f => ({ lang: f.lang || '', level: f.level || '' }),
    filled: () => (data.languages || []).length > 0,
  },
  {
    id: 'projects', title: 'پروژه‌ها و تجربیات',
    fields: [
      F.text('pre', 'متن قبل از بخش برجسته'),
      F.text('bold', 'بخش برجسته (قرمز)'),
      F.text('post', 'متن بعد از بخش برجسته'),
    ],
    get: () => data.projects || [], set: v => { data.projects = v; },
    itemTitle: it => `${it.pre || ''} ${it.bold || ''}`.trim(),
    itemSub: it => it.post || '',
    toForm: it => ({ pre: it.pre || '', bold: it.bold || '', post: it.post || '' }),
    fromForm: f => ({ pre: f.pre || '', bold: f.bold || '', post: f.post || '' }),
    filled: () => (data.projects || []).length > 0,
  },
  {
    id: 'jobs', title: 'سوابق شغلی',
    fields: [
      F.text('when', 'بازه‌ی زمانی', 'مثلاً ۱۴۰۲ مهر ← الان'),
      F.text('role', 'عنوان شغلی'),
      F.text('where', 'شرکت — شهر'),
      F.area('desc', 'توضیحات'),
    ],
    get: () => data.jobs || [], set: v => { data.jobs = v; },
    itemTitle: it => it.role || '',
    itemSub: it => `${it.when || ''} — ${it.where || ''}`,
    toForm: it => ({ when: it.when || '', role: it.role || '', where: it.where || '', desc: it.desc || '' }),
    fromForm: f => ({ when: f.when || '', role: f.role || '', where: f.where || '', desc: f.desc || '' }),
    filled: () => (data.jobs || []).length > 0,
  },
  {
    id: 'photo', title: 'عکس پروفایل', single: true,
    fields: [
      F.text('profile.image', 'آدرس عکس', 'مسیر فایل (assets/profile.jpg) یا لینک کامل https://…'),
      F.text('profile.caption', 'زیرنویس عکس'),
    ],
    get: () => data, set: v => { data = v; },
    kv: () => [
      ['آدرس عکس', data.profile?.image],
      ['زیرنویس', data.profile?.caption],
    ],
    filled: () => !!(data.profile?.image),
  },
  {
    id: 'works', title: 'نمونه‌کارها',
    fields: [
      F.text('src', 'آدرس عکس', 'مسیر فایل یا لینک کامل https://…'),
      F.text('type', 'نوع کار', 'مثلاً موشن دوبعدی'),
      F.text('client', 'مشتری / پروژه'),
      F.num('views', 'بازدید'),
      F.text('url', 'لینک ریل / ویدیو'),
    ],
    get: () => data.works || [], set: v => { data.works = v; },
    itemTitle: it => it.type || '',
    itemSub: it => `${it.client || ''} — ${fa(it.views || 0)} بازدید`,
    toForm: it => ({ src: it.src || '', type: it.type || '', client: it.client || '', views: it.views || 0, url: it.url || '' }),
    fromForm: f => ({ src: f.src || '', type: f.type || '', client: f.client || '', views: +f.views || 0, url: f.url || '' }),
    filled: () => (data.works || []).length > 0,
  },
  {
    id: 'texts', title: 'متن‌های سایت', single: true,
    fields: [
      F.text('texts.preloaderRole', 'نقش در پرلودر (بعد از نام)'),
      F.text('texts.taglinePrefix', 'پیشوند تگ‌لاین (ادیت / موشن / …)'),
      F.lines('texts.swapWords', 'کلمات چرخان تگ‌لاین', 'هر کلمه در یک خط'),
      F.text('texts.sidebarStack', 'متن زیر تگ‌لاین سایدبار'),
      F.text('texts.badge1Accent', 'نشان — عدد'),
      F.text('texts.badge1Suffix', 'نشان — ادامه‌ی خط اول'),
      F.text('texts.badge2Pre', 'نشان — ابتدای خط دوم'),
      F.text('texts.badge2Accent', 'نشان — کلمه‌ی قرمز خط دوم'),
      F.text('texts.heroHeadingLight', 'تیتر هیرو — خط روشن'),
      F.text('texts.heroHeadingAccent', 'تیتر هیرو — خط قرمز'),
      F.text('texts.portraitTag', 'برچسب کنار عکس'),
      F.text('texts.scrollHint', 'راهنمای اسکرول'),
      F.text('texts.displayCaption', 'زیرنویس پرتره‌ی بزرگ'),
      F.text('texts.skillsNote', 'یادداشت کنار وایب‌کدینگ'),
      F.text('texts.portfolioHeadingLight', 'تیتر نمونه‌کار — خط روشن'),
      F.text('texts.portfolioHeadingAccent', 'تیتر نمونه‌کار — خط قرمز'),
      F.text('texts.portfolioClaim', 'جمله‌ی پایانی نمونه‌کار'),
      F.text('texts.graffiti', 'گرافیتی'),
      F.text('texts.worksKicker', 'کیکر نمونه‌کارها'),
      F.text('texts.worksTitleLight', 'تیتر نوار کارها — خط روشن'),
      F.text('texts.worksTitleAccent', 'تیتر نوار کارها — خط قرمز'),
      F.text('texts.worksVisit', 'دکمه‌ی «کل کارها»'),
      F.text('texts.worksScroll', 'راهنمای اسکرول نوار کارها'),
      F.text('texts.journeyHeadingLight', 'تیتر مسیر — خط روشن'),
      F.text('texts.journeyHeadingAccent', 'تیتر مسیر — خط قرمز'),
      F.text('texts.journeySub', 'زیرتیتر مسیر'),
      F.text('texts.transition1', 'متن گذار — خط ۱'),
      F.text('texts.transition2', 'متن گذار — خط ۲'),
      F.text('texts.transition3', 'متن گذار — خط ۳'),
      F.text('texts.contactHeadingLight', 'تیتر تماس — خط روشن'),
      F.text('texts.contactHeadingAccent', 'تیتر تماس — خط قرمز'),
      F.text('texts.contactAvailability', 'متن در دسترس بودن'),
      F.text('texts.contactDrag', 'راهنمای درگ تماس'),
      F.text('texts.contactTop', 'دکمه‌ی برگشت بالا'),
      F.text('texts.footer', 'فوتر (از {name} برای نام استفاده کن)'),
      F.lines('texts.nav', 'منوی اصلی', '۵ مورد، هر کدام در یک خط'),
      F.text('texts.menuOpen', 'دکمه‌ی منو (باز)'),
      F.text('texts.menuClose', 'دکمه‌ی منو (بسته)'),
      F.text('texts.copied', 'پیام کپی ایمیل (سایدبار)'),
      F.text('texts.copiedBang', 'پیام کپی ایمیل (تماس)'),
      F.text('texts.linkInstagram', 'برچسب لینک اینستاگرام'),
      F.text('texts.linkResume', 'برچسب لینک رزومه'),
      F.text('texts.linkEmail', 'برچسب لینک ایمیل'),
      F.text('texts.linkResumeFull', 'برچسب «رزومه‌ی کامل»'),
      F.text('texts.linkDm', 'برچسب «دایرکت اینستاگرام»'),
    ],
    get: () => data, set: v => { data = v; },
    kv: () => [
      ['تیتر هیرو', `${data.texts?.heroHeadingLight || ''} ${data.texts?.heroHeadingAccent || ''}`],
      ['تیتر نمونه‌کار', `${data.texts?.portfolioHeadingLight || ''} ${data.texts?.portfolioHeadingAccent || ''}`],
      ['تیتر مسیر', `${data.texts?.journeyHeadingLight || ''} ${data.texts?.journeyHeadingAccent || ''}`],
      ['تیتر تماس', `${data.texts?.contactHeadingLight || ''} ${data.texts?.contactHeadingAccent || ''}`],
      ['فوتر', data.texts?.footer],
      ['منو', (data.texts?.nav || []).join(' / ')],
    ],
    filled: () => !!(data.texts?.heroHeadingLight),
  },
  {
    id: 'cloud', title: 'اتصال ابری (Supabase)', single: true,
    fields: [
      F.text('supabase.url', 'آدرس پروژه (Project URL)', 'مثلاً https://xxxx.supabase.co'),
      F.text('supabase.anonKey', 'کلید Publishable / Anon', 'از داشبورد Supabase ← Settings ← API'),
    ],
    get: () => data, set: v => { data = v; },
    kv: () => [
      ['Project URL', data.supabase?.url],
      ['Anon Key', data.supabase?.anonKey ? data.supabase.anonKey.slice(0, 18) + '…' : ''],
    ],
    filled: () => !!(data.supabase?.url && data.supabase?.anonKey),
  },
];

/* ─── path get/set for single-object forms ─── */
const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
const setPath = (obj, path, val) => {
  const keys = path.split('.');
  let cur = obj;
  keys.slice(0, -1).forEach(k => { cur[k] = cur[k] || {}; cur = cur[k]; });
  cur[keys[keys.length - 1]] = val;
};

/* ─── modal ─── */
const modal = $('#modal'), form = $('#modal-form');
let modalState = null; // { onSubmit(values), onDelete? }

function openModal(title, fields, values, { onSubmit, onDelete, showDelete = false }) {
  $('#modal-title').textContent = title;
  form.innerHTML = '';
  fields.forEach(f => {
    const wrap = document.createElement('div');
    wrap.className = 'field' + (f.type === 'checkbox' ? ' field-check' : '');
    const id = 'f-' + f.key.replace(/\./g, '-');
    const val = values[f.key];
    if (f.type === 'checkbox') {
      wrap.innerHTML = `<input type="checkbox" id="${id}" ${val ? 'checked' : ''}><label for="${id}">${esc(f.label)}</label>`;
    } else if (f.type === 'textarea' || f.type === 'lines') {
      wrap.innerHTML = `<label for="${id}">${esc(f.label)}</label><textarea id="${id}">${esc(val ?? '')}</textarea>` +
        (f.hint ? `<span class="hint">${esc(f.hint)}</span>` : '');
    } else {
      wrap.innerHTML = `<label for="${id}">${esc(f.label)}</label><input type="${f.type}" id="${id}" value="${esc(val ?? '')}">` +
        (f.hint ? `<span class="hint">${esc(f.hint)}</span>` : '');
    }
    form.appendChild(wrap);
  });
  modalState = { fields, onSubmit, onDelete };
  $('#modal-delete').style.display = showDelete ? '' : 'none';
  modal.hidden = false;
  form.querySelector('input,textarea')?.focus();
}
function closeModal() { modal.hidden = true; modalState = null; }
form.addEventListener('submit', e => {
  e.preventDefault();
  if (!modalState) return;
  const values = {};
  modalState.fields.forEach(f => {
    const el = $('#f-' + f.key.replace(/\./g, '-'));
    values[f.key] = f.type === 'checkbox' ? el.checked : el.value;
  });
  modalState.onSubmit(values);
  closeModal();
});
$('#modal-delete').addEventListener('click', () => {
  if (modalState?.onDelete) { modalState.onDelete(); closeModal(); }
});
$$('[data-close]').forEach(el => el.addEventListener('click', closeModal));
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

/* ─── render sections ─── */
function render() {
  $('#admin-subtitle').textContent = `${data.name?.fa || ''} — ویرایش مستقیم محتوای سایت`;
  const nav = $('#admin-nav-list'), main = $('#admin-main');
  nav.innerHTML = ''; main.innerHTML = '';

  SECTIONS.forEach(sec => {
    // nav
    const a = document.createElement('a');
    a.href = '#' + sec.id;
    a.innerHTML = `<span>${esc(sec.title)}</span>` +
      (sec.locked ? '<span class="nav-lock">🔒</span>' : (sec.filled() ? '<span class="nav-check">✓</span>' : ''));
    nav.appendChild(a);

    // card
    const card = document.createElement('section');
    card.className = 'section-card'; card.id = sec.id;
    const head = document.createElement('div');
    head.className = 'section-head';
    head.innerHTML = `<h2 class="section-title">${esc(sec.title)}</h2>` +
      (sec.locked ? '<span class="section-lock">خصوصی</span>' : '') +
      (sec.filled() ? '<span class="section-done">✓ تکمیل</span>' : '') +
      (sec.note ? `<span class="section-note">${esc(sec.note)}</span>` : '');
    const editBtn = document.createElement('button');
    editBtn.type = 'button'; editBtn.className = 'btn btn--sm';
    editBtn.textContent = sec.single ? 'ویرایش' : '＋ افزودن';
    editBtn.addEventListener('click', () => editSection(sec, sec.single ? null : -1));
    head.appendChild(editBtn);
    card.appendChild(head);

    if (sec.single) {
      const grid = document.createElement('div');
      grid.className = 'kv-grid';
      sec.kv().forEach(([label, value]) => {
        const kv = document.createElement('div');
        kv.className = 'kv';
        kv.innerHTML = `<p class="kv-label">${esc(label)}</p><p class="kv-value">${esc(value || '')}</p>`;
        grid.appendChild(kv);
      });
      card.appendChild(grid);
    } else {
      const list = document.createElement('div');
      list.className = 'item-list';
      const items = sec.get();
      if (!items.length) {
        list.innerHTML = '<p class="item-empty">هنوز چیزی ثبت نشده — «افزودن» را بزن.</p>';
      } else {
        items.forEach((it, i) => {
          const row = document.createElement('div');
          row.className = 'item';
          row.innerHTML = `<div class="item-main"><p class="item-title">${esc(sec.itemTitle(it))}</p><p class="item-sub">${esc(sec.itemSub(it))}</p></div>`;
          const acts = document.createElement('div');
          acts.className = 'item-actions';
          const eb = document.createElement('button');
          eb.type = 'button'; eb.className = 'btn btn--sm'; eb.textContent = 'ویرایش';
          eb.addEventListener('click', () => editSection(sec, i));
          const db = document.createElement('button');
          db.type = 'button'; db.className = 'btn btn--sm btn--danger'; db.textContent = 'حذف';
          db.addEventListener('click', () => {
            if (!confirm('این مورد حذف شود؟')) return;
            const arr = sec.get().slice(); arr.splice(i, 1); sec.set(arr);
            save(); render();
          });
          acts.append(eb, db);
          row.appendChild(acts);
          list.appendChild(row);
        });
      }
      card.appendChild(list);
    }
    main.appendChild(card);
  });

  // completion %
  const done = SECTIONS.filter(s => s.filled()).length;
  const pct = Math.round(done / SECTIONS.length * 100);
  $('#progress-pct').textContent = fa(pct) + '٪';
  $('#progress-ring').style.setProperty('--p', pct + '%');
}

function editSection(sec, index) {
  if (sec.single) {
    const values = {};
    sec.fields.forEach(f => {
      let v = getPath(data, f.key) ?? '';
      if (f.type === 'lines' && Array.isArray(v)) v = v.join('\n');
      values[f.key] = v;
    });
    // tools section stores lines as array — convert for the form
    if (sec.toForm) Object.assign(values, sec.toForm());
    openModal(sec.title, sec.fields, values, {
      onSubmit: vals => {
        if (sec.fromForm) {
          const patch = sec.fromForm(vals);
          Object.entries(patch).forEach(([k, v]) => setPath(data, k, v));
        } else {
          sec.fields.forEach(f => {
            let v = vals[f.key];
            if (f.type === 'lines') v = String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
            setPath(data, f.key, v);
          });
        }
        save(); render();
      },
    });
    return;
  }
  const isNew = index === -1;
  const item = isNew ? {} : sec.get()[index];
  openModal(isNew ? `افزودن — ${sec.title}` : `ویرایش — ${sec.title}`, sec.fields, sec.toForm(item), {
    showDelete: !isNew,
    onSubmit: vals => {
      const arr = sec.get().slice();
      const next = sec.fromForm(vals);
      if (isNew) arr.push(next); else arr[index] = next;
      sec.set(arr); save(); render();
    },
    onDelete: () => {
      const arr = sec.get().slice(); arr.splice(index, 1); sec.set(arr);
      save(); render();
    },
  });
}

/* ─── top actions ─── */
$('#btn-save').addEventListener('click', save);

function download(filename, content, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('#btn-export-json').addEventListener('click', () =>
  download('cv-data.json', JSON.stringify(data, null, 2), 'application/json'));
$('#btn-export-js').addEventListener('click', () => {
  const js = `/* ═══════════════════════════════════════════════════════════
   ${data.name?.fa || 'حسین مدق'} — CV data (single source of truth)
   Generated from admin panel. Edit via resume-admin.html or directly here.
   NOTE: \`private\` fields are NEVER shown on the public site.
   ═══════════════════════════════════════════════════════════ */
window.CV_DATA_DEFAULTS = ${JSON.stringify(data, null, 2)};
`;
  download('cv-data.js', js, 'text/javascript');
  toast('cv-data.js دانلود شد — آن را در ریپو کامیت کن ✓');
});
$('#btn-import').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  file.text().then(text => {
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !('name' in parsed)) throw new Error('bad');
      data = { ...clone(window.CV_DATA_DEFAULTS || {}), ...parsed };
      save(); render();
      toast('JSON وارد شد ✓');
    } catch { toast('فایل نامعتبر است ✗'); }
  });
  e.target.value = '';
});
$('#btn-reset').addEventListener('click', () => {
  if (!confirm('تغییرات ذخیره‌شده در مرورگر پاک شود و به نسخه‌ی cv-data.js برگردد؟')) return;
  localStorage.removeItem(CV_KEY);
  data = loadData();
  render();
  toast('بازنشانی شد ✓');
});

/* ─── auth card ─── */
const SQL_GUIDE = `create table if not exists public.cv_data (
  id int primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.cv_data enable row level security;
create policy "cv public read" on public.cv_data for select using (true);
create policy "cv owner write" on public.cv_data for all
  using (auth.jwt() ->> 'email' = 'hnmodeq@gmail.com')
  with check (auth.jwt() ->> 'email' = 'hnmodeq@gmail.com');`;

function renderAuth() {
  const slot = $('#auth-slot');
  const pill = $('#auth-pill');
  const sess = getSession();
  slot.innerHTML = '';

  if (!sbReady()) {
    pill.textContent = 'حالت محلی';
    pill.classList.remove('is-on');
    slot.innerHTML = `
      <div class="auth-card">
        <h2>🔐 ورود و همگام‌سازی ابری</h2>
        <p>برای ورود با ایمیل و ذخیره‌ی ابری (مثل جاب‌ویژن)، اول پروژه‌ی Supabase را وصل کن:</p>
        <p>۱. در داشبورد Supabase یک جدول <b>cv_data</b> بساز (SQL Editor):</p>
        <div class="auth-sql">${esc(SQL_GUIDE)}</div>
        <p>۲. از Settings ← API آدرس پروژه و کلید Publishable را کپی کن و اینجا وارد کن:</p>
        <form class="auth-form" id="auth-setup-form">
          <div class="field"><label>Project URL</label><input id="auth-url" dir="ltr" placeholder="https://xxxx.supabase.co" value="${esc(sbCfg().url || '')}"></div>
          <div class="field"><label>Publishable / Anon Key</label><input id="auth-key" dir="ltr" placeholder="sb_publishable_…" value="${esc(sbCfg().anonKey || '')}"></div>
          <button type="submit" class="btn btn--primary">اتصال</button>
        </form>
        <p>بدون اتصال هم پنل کار می‌کند (حالت محلی + خروجی cv-data.js).</p>
      </div>`;
    $('#auth-setup-form').addEventListener('submit', e => {
      e.preventDefault();
      data.supabase = { url: $('#auth-url').value.trim(), anonKey: $('#auth-key').value.trim() };
      save(); renderAuth(); render();
      toast('اتصال ذخیره شد — حالا وارد شو ✓');
    });
    return;
  }

  if (!sess) {
    pill.textContent = 'وارد نشده';
    pill.classList.remove('is-on');
    slot.innerHTML = `
      <div class="auth-card">
        <h2>🔐 ورود به پنل</h2>
        <p>با ایمیل و رمز عبور وارد شو — تغییرات روی همه‌ی دستگاه‌ها همگام می‌شود.</p>
        <form class="auth-form" id="auth-login-form">
          <div class="field"><label>ایمیل</label><input id="auth-email" type="email" dir="ltr" required placeholder="hnmodeq@gmail.com"></div>
          <div class="field"><label>رمز عبور</label><input id="auth-pass" type="password" dir="ltr" required placeholder="••••••••"></div>
          <button type="submit" class="btn btn--primary">ورود</button>
          <button type="button" class="btn" id="auth-signup">ثبت‌نام</button>
        </form>
        <p id="auth-msg" style="color:#ff8a7a"></p>
      </div>`;
    const doAuth = async (mode) => {
      const email = $('#auth-email').value.trim(), password = $('#auth-pass').value;
      const msg = $('#auth-msg');
      msg.textContent = 'در حال اتصال…';
      try {
        const path = mode === 'signup' ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password';
        const res = await sbFetch(path, { method: 'POST', body: { email, password } });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) { msg.textContent = j.msg || j.message || j.error_description || 'خطا در ورود'; return; }
        if (!j.access_token) { msg.textContent = 'حساب ساخته شد — ایمیل تأیید را چک کن، بعد وارد شو.'; return; }
        setSession({ access_token: j.access_token, refresh_token: j.refresh_token, email: j.user?.email || email, expires_at: Date.now() + (j.expires_in || 3600) * 1000 });
        await pullFromSupabase();
        renderAuth();
        toast('وارد شدی ✓');
      } catch { msg.textContent = 'اتصال برقرار نشد — اینترنت را چک کن.'; }
    };
    $('#auth-login-form').addEventListener('submit', e => { e.preventDefault(); doAuth('login'); });
    $('#auth-signup').addEventListener('click', () => doAuth('signup'));
    return;
  }

  pill.textContent = 'وارد شده: ' + sess.email;
  pill.classList.add('is-on');
  slot.innerHTML = `
    <div class="auth-card">
      <h2>☁️ همگام‌سازی ابری فعال است</h2>
      <p>وارد شده با: <span class="auth-email">${esc(sess.email)}</span> — هر «ذخیره» مستقیم روی ابر نوشته می‌شود و سایت هم همان نسخه را می‌خواند.</p>
      <div class="auth-row">
        <button type="button" class="btn" id="auth-sync-now">همگام‌سازی فوری</button>
        <button type="button" class="btn btn--danger" id="auth-logout">خروج</button>
      </div>
    </div>`;
  $('#auth-sync-now').addEventListener('click', async () => { await syncToSupabase(); toast('همگام شد ✓'); });
  $('#auth-logout').addEventListener('click', () => { setSession(null); renderAuth(); toast('خارج شدی'); });
}

render();
renderAuth();
if (getSession()) pullFromSupabase();
})();
