(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GalleryCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_CATEGORIES = [
    { id: 'motion', name: 'موشن گرافیک', icon: 'motion', slug: 'motion-graphics' },
    { id: 'editing', name: 'ادیت ویدیو', icon: 'edit', slug: 'video-editing' },
    { id: 'color', name: 'کالر گریدینگ', icon: 'color', slug: 'color-grading' },
    { id: 'ai', name: 'هوش مصنوعی', icon: 'spark', slug: 'ai' },
    { id: 'social', name: 'محتوای اجتماعی', icon: 'social', slug: 'social-media' }
  ];
  // Public resume data (from the owner's PDF): headline, summary,
  // software skills with levels, languages, achievements, work
  // history, education, courses and projects. Private items from
  // the PDF (salary expectations, marital status, national ID,
  // age, military service) are intentionally excluded.
  const DEFAULT_PROFILE = {
    name: 'حسین مدق',
    jobTitle: 'تدوین ویدیو، موشن گرافیک و تصویربرداری',
    about: 'متخصص تولید محتوای ویدیویی و خلاقانه با تجربه در تدوین، موشن گرافیک، تصویربرداری، نورپردازی، طراحی صحنه و صدا، اصلاح و درجه‌بندی رنگ و کارگردانی؛ از ایده تا خلق اثر بصری. شناخت عمیق پلتفرم‌های اجتماعی و ارتباط مؤثر با مخاطب. مشارکت در تولید بیش از ۱۶۵ ویدیوی بلند یوتیوب و ۹۶۶ محتوای اینستاگرامی و رشد صفحه اینستاگرام از ۱۶ هزار به ۱۳۷ هزار دنبال‌کننده.',
    location: 'کرج، گوهردشت', email: 'hnmodeq@gmail.com', phone: '09365858089',
    instagram: 'https://www.instagram.com/bumimreal', linkedin: '', telegram: '', website: 'https://www.hnmodeq.ir', fullResumeText: 'مشاهده رزومه کامل', fullResumeUrl: '', hiddenSections: [], hiddenContacts: [], extraContacts: [],
    skills: [
      { name: 'DaVinci Resolve', level: 'پیشرفته' }, { name: 'Adobe After Effects', level: 'پیشرفته' },
      { name: 'Adobe Premiere', level: 'پیشرفته' }, { name: 'Adobe Photoshop', level: 'متوسط' },
      { name: 'HTML & CSS', level: 'متوسط' }, { name: 'Microsoft Word', level: 'متوسط' },
      { name: 'Microsoft Excel', level: 'متوسط' }, { name: 'Microsoft PowerPoint', level: 'متوسط' },
      { name: 'Adobe Illustrator', level: 'مقدماتی' }, { name: 'JavaScript', level: 'مقدماتی' },
      { name: 'Blender', level: 'مقدماتی' }, { name: 'SketchUp', level: 'مقدماتی' }, { name: 'V-Ray', level: 'مقدماتی' }
    ],
    languages: [{ name: 'انگلیسی', level: 'بالاتر از متوسط' }],
    softSkills: ['تدوین و بازنگری استراتژی محتوا', 'کارگردانی و هدایت خلاقانه تیم تولید محتوا', 'ارزیابی عملکرد و مدیریت کیفیت تیم', 'هماهنگی عوامل و بازیگران جلوی دوربین', 'مدیریت و رشد شبکه‌های اجتماعی', 'طراحی وب و رابط بصری', 'موشن گرافیک دوبعدی و سه‌بعدی', 'توسعه نرم‌افزار با کمک ابزارهای هوش مصنوعی'],
    achievements: ['طراحی، توسعه و راه‌اندازی وب‌سایت رسمی شرکت رسا ارتباطات هونامیک (rastaak.co)', 'مشارکت در تولید بیش از ۱۶۵ ویدیوی بلند یوتیوب و ۹۶۶ محتوای اینستاگرامی', 'رشد صفحه اینستاگرام از حدود ۱۶ هزار به ۱۳۷ هزار دنبال‌کننده'],
    experiences: [
      { role: 'تدوینگر ویدیو، موشن دیزاینر و توسعه‌دهنده وب مبتنی بر هوش مصنوعی', org: 'شرکت رسا ارتباطات هونامیک — کرج', period: 'مهر ۱۴۰۲ تا کنون (۳ سال و ۳ ماه)', bullets: [
        'از اسفند ۱۴۰۴: توسعه‌دهنده نرم‌افزار مبتنی بر هوش مصنوعی عامل‌محور (Agentic) با ابزارهای هوش مصنوعی — طراحی و راه‌اندازی وب‌سایت رسمی شرکت از جمله Arena.ai',
        'هدایت طراحی بصری و توسعه فنی وب‌سایت و پشتیبانی از فرآیند استقرار (Deployment)',
        'از مهر ۱۴۰۲: تدوین محتوای ویدیویی و ساخت موشن گرافیک',
        'پشتیبانی از تولیدات ویدیویی از طریق تصویربرداری، نورپردازی و آماده‌سازی صحنه',
        'آذر تا بهمن ۱۴۰۴: سرپرست تولید محتوای خلاقانه — هدایت و هماهنگی تیم تولید محتوا و کارگردانی تولیدات ویدیویی',
        'آموزش و راهنمایی اعضای تیم در طراحی گرافیک، سناریونویسی و تولید محتوای اینستاگرام',
        'حضور جلوی دوربین در مواقع مورد نیاز'
      ] },
      { role: 'تدوینگر ویدیو و موشن دیزاینر', org: 'کندوآوران — تهران', period: 'شهریور ۱۴۰۴ تا بهمن ۱۴۰۴ (۵ ماه)', bullets: [
        'تدوین محتوای ویدیویی و ساخت موشن گرافیک‌های اختصاصی',
        'طراحی المان‌های بصری و انیمیشن‌ها برای پشتیبانی و تقویت محتوای آموزشی'
      ] },
      { role: 'تدوینگر ویدیو و موشن دیزاینر', org: 'ابرکلاس — تهران', period: 'دی ۱۴۰۳ تا بهمن ۱۴۰۴ (۱ سال و ۱ ماه)', bullets: [
        'تدوین ویدئوهای دورکاری برای دوره‌ها و محتوای آموزشی',
        'ساخت موشن گرافیک و تحویل فایل‌ها و خروجی‌های نهایی به تیم'
      ] },
      { role: 'کارشناس تولید محتوای آموزشی', org: 'مرکز آموزشی و پژوهشی رایانگان — کرج', period: 'فروردین ۱۴۰۰ تا دی ۱۴۰۲ (۳ سال و ۱ ماه)', bullets: [
        'هماهنگی جلسات ضبط با مدرسان و آماده‌سازی آن‌ها برای تولید استودیو',
        'راه‌اندازی و تنظیم نورپردازی و سیستم صوتی کلاس‌های آنلاین زنده',
        'مدیریت پخش زنده (Livestreaming) و ضبط جلسات آموزشی',
        'تدوین کلاس‌های ضبط‌شده و تبدیل آن‌ها به دوره‌های آموزشی ویدیویی',
        'بارگذاری محتوای دوره‌ها (ویدیوها، پرسش و پاسخ‌ها و آزمون‌ها) در پلتفرم آموزشی'
      ] },
      { role: 'مدیر کانال یوتیوب', org: 'آژانس دیجیتال مارکتینگ بامداد — تهران', period: 'اردیبهشت ۱۴۰۰ تا دی ۱۴۰۰ (۸ ماه)', bullets: [
        'مدیریت انتشار و زمان‌بندی ویدیوها برای تولیدکنندگان محتوای یوتیوب',
        'نگارش و بهینه‌سازی عنوان، توضیحات و تگ‌های ویدیوها',
        'نگهداری و به‌روزرسانی اطلاعات کانال‌های یوتیوب',
        'رسیدگی به مسائل مرتبط با کپی‌رایت و کلیم‌های مربوط به استفاده غیرمجاز از محتوا'
      ] }
    ],
    education: [
      { degree: 'کارشناسی مهندسی معماری', org: 'دانشگاه آزاد اسلامی', period: '۱۳۹۲ تا ۱۳۹۵' },
      { degree: 'کاردانی مهندسی معماری', org: 'سازمان سما', period: '۱۳۸۸ تا ۱۳۹۲' }
    ],
    courses: [
      { title: 'موشن گرافیک و جلوه‌های بصری با داوینچی ریزالو ۱۸ و فیوژن — کمپانی بلک مجیک', meta: '۱۸۰ ساعت · ۱۴۰۰' },
      { title: 'اصلاح رنگ با داوینچی ریزالو ۱۷ — کمپانی بلک مجیک', meta: '۱۸۰ ساعت · ۱۴۰۰' },
      { title: 'ادیت ویدیو با داوینچی ریزالو ۱۷ — کمپانی بلک مجیک', meta: '۱۸۰ ساعت · ۱۴۰۰' },
      { title: 'کارگاه آموزشی عکاسی صنعتی مقدماتی', meta: '۱ ساعت · ۱۴۰۴' },
      { title: 'کارگاه آموزشی تنظیمات مقدماتی RAW در فتوشاپ', meta: '۱ ساعت · ۱۴۰۴' },
      { title: 'کارگاه آموزشی مفاهیم مقدماتی عکاسی', meta: '۱ ساعت · ۱۴۰۴' },
      { title: 'آموزش پروژه‌محور ReactJS و Tailwind CSS — فرادرس', meta: '۱۴۰۵' },
      { title: 'آموزش جاوااسکریپت — فرادرس', meta: '۱۴۰۵' }
    ],
    projects: [
      { title: 'طراحی وب‌سایت رسا ارتباطات هونامیک', meta: '۱۴۰۵' },
      { title: 'صداگذاری و میکس فیلم کوتاه «گورلا»', meta: '۱۴۰۳' },
      { title: 'اصلاح رنگ ویدیو موزیک «من» از فردین', meta: '۱۴۰۲' }
    ],
    certificates: [],
    sectionOrder: ['about', 'skills', 'contacts', 'achievements', 'languages', 'experiences', 'education', 'courses', 'projects', 'softSkills', 'certificates']
  };
  // Owner-editable site colors (admin «رنگ‌بندی سایت» panel).
  const DEFAULT_THEME = { accent: '#a54cff', accent2: '#f04ecb', background: '#0b0b13', surface: '#191925', text: '#f6f5fb' };
  const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  const DEFAULT_SETTINGS = { siteTitle: 'گالری ویدیوها | حسین مدق', columns: 5, autoplay: true, loop: false, muted: false, brandFa: 'حسین مدق', brandEn: 'HNMODEQ STUDIO', brandImage: '', sectionsSeeded: false, layoutVersion: 0, profileVersion: 0, cvTextSize: 'md', cvScrollSync: false, cvBackground: '', cvPadding: 20, cvRadius: 16, btnGradientFrom: '', btnGradientTo: '', tagPillBackground: false, showSections: true, shuffleWhenFlat: false, maintenanceMode: false, maintenanceText: 'سایت در دست تغییرات است و به‌زودی با محتوای جدید برمی‌گردد.', profile: { ...DEFAULT_PROFILE }, theme: { ...DEFAULT_THEME } };
  const VIDEO_EXT = /\.(mp4|m4v|mov|webm|ogv|ogg|avi|mkv|mpeg|mpg|3gp)(?:$|[?#])/i;
  const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif)(?:$|[?#])/i;
  const PORTRAIT_RATIO = 9 / 16;
  // Keep legacy keys compatible; all gallery cards now share the same portrait ratio.
  const ASPECTS = { portrait: PORTRAIT_RATIO, tall: PORTRAIT_RATIO, square: PORTRAIT_RATIO, landscape: PORTRAIT_RATIO, wide: PORTRAIT_RATIO };
  const PATTERN = [PORTRAIT_RATIO];
  const ALIASES = {
    motion: ['motion', 'موشن', 'animation', 'animate', '2d', '3d', 'گرافیک'],
    editing: ['edit', 'ادیت', 'تدوین', 'montage', 'video-edit', 'cut'],
    color: ['color', 'colour', 'کالر', 'grading', 'گرید', 'lut'],
    ai: ['ai', 'هوش', 'artificial', 'generative', 'vfx', 'افکت'],
    social: ['social', 'instagram', 'reel', 'short', 'اجتماعی', 'اینستاگرام', 'tiktok']
  };
  const safe = (value, fallback = '') => typeof value === 'string' ? value.trim() : fallback;
  const pxNum = (value, fallback, max) => { const n = Number(value); return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : fallback; };
  const fa = value => String(value ?? '').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
  const toFaDigits = value => String(value ?? '').replace(/[0-9\u0660-\u0669]/g, d => { const c = d.charCodeAt(0); return '۰۱۲۳۴۵۶۷۸۹'[c >= 0x660 ? c - 0x660 : c - 48]; });
  const toLatinDigits = value => String(value ?? '').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, d => { const c = d.charCodeAt(0); return String(c >= 0x6F0 ? c - 0x6F0 : c - 0x660); });
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  const normalize = value => String(value ?? '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').toLocaleLowerCase('fa').trim();

  function normalizeState(raw) {
    const state = raw && typeof raw === 'object' ? raw : {};
    const rawSettings = state.settings && typeof state.settings === 'object' ? state.settings : {};
    const rawProfile = rawSettings.profile && typeof rawSettings.profile === 'object' ? rawSettings.profile : {};
    const profileVersion = Number(rawSettings.profileVersion) || 0;
    const mergedProfile = JSON.parse(JSON.stringify(DEFAULT_PROFILE));
    for (const [key, value] of Object.entries(rawProfile)) {
      if (profileVersion < 1) {
        if (value !== undefined && value !== null && String(value).trim() !== '') mergedProfile[key] = value;
      } else mergedProfile[key] = value;
    }
    // v2 structured profile: pre-v2 saves stored skills as one
    // comma-separated string and had no list fields. Convert/fill
    // from the PDF defaults (owner edits from v2 on are kept exact,
    // including intentionally cleared lists).
    if (typeof mergedProfile.skills === 'string') {
      mergedProfile.skills = mergedProfile.skills.split(/[,،]/).map(name => ({ name: name.trim(), level: '' })).filter(skill => skill.name);
    }
    if (!Array.isArray(mergedProfile.skills)) mergedProfile.skills = JSON.parse(JSON.stringify(DEFAULT_PROFILE.skills));
    mergedProfile.skills = mergedProfile.skills.map(skill => typeof skill === 'string'
      ? { name: skill.trim(), level: '' }
      : { name: String((skill && skill.name) || '').trim(), level: String((skill && skill.level) || '').trim() }).filter(skill => skill.name);
    if (mergedProfile.fullResumeUrl === '/home') mergedProfile.fullResumeUrl = ''; // retired legacy preset: the owner sets the button link
    { // bare domains (e.g. jobvision.ir/cv/123) must not resolve under our own domain
      const url = safe(mergedProfile.fullResumeUrl);
      mergedProfile.fullResumeUrl = url && !/^(?:https?:\/\/|\/|#|mailto:|tel:)/i.test(url) && /^[^\s/]+\.[^\s/]+/.test(url) ? `https://${url}` : url;
    }
    const KNOWN_SECTIONS = ['about', 'skills', 'contacts', 'achievements', 'languages', 'experiences', 'education', 'courses', 'projects', 'softSkills', 'certificates'];
    mergedProfile.hiddenSections = [...new Set((Array.isArray(mergedProfile.hiddenSections) ? mergedProfile.hiddenSections : []).filter(key => KNOWN_SECTIONS.includes(key)))];
    const KNOWN_CONTACTS = ['email', 'instagram', 'linkedin', 'telegram', 'website', 'phone', 'location'];
    mergedProfile.hiddenContacts = [...new Set((Array.isArray(mergedProfile.hiddenContacts) ? mergedProfile.hiddenContacts : []).filter(key => KNOWN_CONTACTS.includes(key)))];
    mergedProfile.extraContacts = (Array.isArray(mergedProfile.extraContacts) ? mergedProfile.extraContacts : [])
      .map(entry => ({ label: safe(entry && entry.label).slice(0, 40), value: safe(entry && entry.value).slice(0, 200) }))
      .filter(entry => entry.label || entry.value).slice(0, 20);
    const CV_SECTION_ORDER = ['about', 'skills', 'contacts', 'achievements', 'languages', 'experiences', 'education', 'courses', 'projects', 'softSkills', 'certificates'];
    { const wanted = (Array.isArray(mergedProfile.sectionOrder) ? mergedProfile.sectionOrder : []).filter(key => CV_SECTION_ORDER.includes(key));
      mergedProfile.sectionOrder = [...new Set(wanted), ...CV_SECTION_ORDER.filter(key => !wanted.includes(key))]; }
    mergedProfile.certificates = (Array.isArray(mergedProfile.certificates) ? mergedProfile.certificates : [])
      .map(cert => ({ url: safe(cert && cert.url), title: safe(cert && cert.title).slice(0, 80) }))
      .filter(cert => cert.url && /^(?:https?:\/\/|\/)/i.test(cert.url)).slice(0, 24);
    if (profileVersion < 2) {
      if (!mergedProfile.skills.length) mergedProfile.skills = JSON.parse(JSON.stringify(DEFAULT_PROFILE.skills));
      for (const key of ['languages', 'softSkills', 'achievements', 'experiences', 'education', 'courses', 'projects']) {
        if (!Array.isArray(mergedProfile[key]) || !mergedProfile[key].length) mergedProfile[key] = JSON.parse(JSON.stringify(DEFAULT_PROFILE[key]));
      }
    }
    const faText = value => toFaDigits(safe(value));
    mergedProfile.name = faText(mergedProfile.name);
    mergedProfile.jobTitle = faText(mergedProfile.jobTitle);
    mergedProfile.about = faText(mergedProfile.about);
    mergedProfile.location = faText(mergedProfile.location);
    mergedProfile.phone = faText(mergedProfile.phone);
    mergedProfile.fullResumeText = faText(mergedProfile.fullResumeText);
    mergedProfile.skills = mergedProfile.skills.map(skill => ({ name: faText(skill.name), level: faText(skill.level) }));
    mergedProfile.languages = (Array.isArray(mergedProfile.languages) ? mergedProfile.languages : []).map(lang => ({ name: faText(typeof lang === 'string' ? lang : lang && lang.name), level: faText(typeof lang === 'string' ? '' : lang && lang.level) }));
    mergedProfile.softSkills = (Array.isArray(mergedProfile.softSkills) ? mergedProfile.softSkills : []).map(value => faText(value));
    mergedProfile.achievements = (Array.isArray(mergedProfile.achievements) ? mergedProfile.achievements : []).map(value => faText(value));
    mergedProfile.experiences = (Array.isArray(mergedProfile.experiences) ? mergedProfile.experiences : []).map(exp => ({ role: faText(exp && exp.role), org: faText(exp && exp.org), period: faText(exp && exp.period), bullets: (Array.isArray(exp && exp.bullets) ? exp.bullets : []).map(value => faText(value)) }));
    mergedProfile.education = (Array.isArray(mergedProfile.education) ? mergedProfile.education : []).map(edu => ({ degree: faText(edu && edu.degree), org: faText(edu && edu.org), period: faText(edu && edu.period) }));
    mergedProfile.courses = (Array.isArray(mergedProfile.courses) ? mergedProfile.courses : []).map(course => ({ title: faText(course && course.title), meta: faText(course && course.meta) }));
    mergedProfile.projects = (Array.isArray(mergedProfile.projects) ? mergedProfile.projects : []).map(project => ({ title: faText(project && project.title), meta: faText(project && project.meta) }));
    mergedProfile.extraContacts = mergedProfile.extraContacts.map(extra => ({ label: faText(extra.label), value: /^https?:\/\//i.test(extra.value) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(extra.value) ? extra.value : faText(extra.value) }));
    mergedProfile.certificates = mergedProfile.certificates.map(cert => ({ url: cert.url, title: faText(cert.title) }));
    const rawTheme = rawSettings.theme && typeof rawSettings.theme === 'object' ? rawSettings.theme : {};
    const theme = { ...DEFAULT_THEME };
    for (const key of Object.keys(DEFAULT_THEME)) {
      if (HEX_COLOR.test(String(rawTheme[key] || ''))) theme[key] = String(rawTheme[key]).toLowerCase();
    }
    const tagList = (Array.isArray(state.tags) ? state.tags : []).map((tag, i) => ({
      id: safe(tag && tag.id) || `tag-${i + 1}`,
      title: safe(tag && tag.title).slice(0, 40),
      color: HEX_COLOR.test(String((tag && tag.color) || '')) ? String(tag.color).toLowerCase() : '#ffcf40'
    })).filter(tag => tag.title);
    const tagIds = new Set(tagList.map(tag => tag.id));
    const cleanTagIds = list => [...new Set((Array.isArray(list) ? list : []).filter(id => tagIds.has(id)))];
    const cleanItems = {};
    for (const [key, item] of Object.entries(state.items && typeof state.items === 'object' && !Array.isArray(state.items) ? state.items : {})) {
      cleanItems[key] = item && typeof item === 'object' ? { ...item, tags: cleanTagIds(item.tags), excludedTags: cleanTagIds(item.excludedTags) } : item;
    }
    const cleanSections = (Array.isArray(state.sections) ? state.sections.filter(section => section && typeof section === 'object' && section.id) : []).map(section => ({ ...section, tags: cleanTagIds(section.tags) }));
    return {
      categories: Array.isArray(state.categories) ? state.categories.filter(c => c && typeof c === 'object' && c.id && c.name) : DEFAULT_CATEGORIES.map(c => ({ ...c })),
      items: cleanItems,
      sections: cleanSections,
      tags: tagList,
      settings: { ...DEFAULT_SETTINGS, ...rawSettings, profile: mergedProfile, theme, cvTextSize: ['sm', 'md', 'lg'].includes(rawSettings.cvTextSize) ? rawSettings.cvTextSize : 'md', siteTitle: safe(rawSettings.siteTitle).slice(0, 120) || DEFAULT_SETTINGS.siteTitle, cvScrollSync: rawSettings.cvScrollSync === true, cvBackground: HEX_COLOR.test(String(rawSettings.cvBackground || '')) ? String(rawSettings.cvBackground).toLowerCase() : '', cvPadding: pxNum(rawSettings.cvPadding, 20, 60), cvRadius: pxNum(rawSettings.cvRadius, 16, 48), btnGradientFrom: HEX_COLOR.test(String(rawSettings.btnGradientFrom || '')) ? String(rawSettings.btnGradientFrom).toLowerCase() : '', btnGradientTo: HEX_COLOR.test(String(rawSettings.btnGradientTo || '')) ? String(rawSettings.btnGradientTo).toLowerCase() : '', tagPillBackground: rawSettings.tagPillBackground === true, showSections: rawSettings.showSections !== false, shuffleWhenFlat: rawSettings.shuffleWhenFlat === true, maintenanceMode: rawSettings.maintenanceMode === true, maintenanceText: safe(rawSettings.maintenanceText).slice(0, 300) || DEFAULT_SETTINGS.maintenanceText }
    };
  }

  const DEFAULT_SECTION_NAMES = [['بخش اول', 'SECTION 1'], ['بخش دوم', 'SECTION 2'], ['بخش سوم', 'SECTION 3'], ['بخش چهارم', 'SECTION 4']];
  function hashKey(value) {
    const text = String(value || '');
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
    // Finalizer mix so similar keys (demo-1.mp4, demo-2.mp4, ...) spread evenly.
    hash ^= hash >>> 16; hash = Math.imul(hash, 0x7feb352d); hash ^= hash >>> 15; hash = Math.imul(hash, 0x846ca68b); hash ^= hash >>> 16;
    return hash >>> 0;
  }
  // Starter layout + guarantees, applied view-time on both the
  // homepage and the admin draft (persisted only when the admin saves,
  // which stamps settings.layoutVersion = 2 and sectionsSeeded):
  // - Migration v2 (one-time): the default fourth section is removed
  //   and its videos move to the third section.
  // - Fresh start only (never organized, no sections yet): create
  //   three default sections.
  // - Every non-hidden video always belongs to a section: videos
  //   without a valid section (including fresh Blob uploads) are
  //   deterministically distributed among the existing sections, so
  //   no visible video is ever left section-less. Hidden videos keep
  //   their assignment untouched and stay out of the public gallery.
  function seedInitialSections(items, sections, settings) {
    const rawList = Array.isArray(items) ? items : [];
    let secs = (Array.isArray(sections) ? sections : []).map(section => ({ ...section }));
    let list = rawList;
    const version = Number(settings?.layoutVersion) || 0;
    if (version < 2) {
      const fourth = secs.find(section => section.id === 'default-section-4');
      if (fourth) {
        const third = secs.find(section => section.id === 'default-section-3') || secs.find(section => section.id !== fourth.id);
        secs = secs.filter(section => section.id !== fourth.id);
        if (third) list = list.map(item => item.sectionId === fourth.id ? { ...item, sectionId: third.id } : item);
      }
    }
    const seeded = settings?.sectionsSeeded === true;
    if (!seeded && !secs.length && list.length) {
      secs = DEFAULT_SECTION_NAMES.slice(0, 3).map(([nameFa, nameEn], index) => ({ id: `default-section-${index + 1}`, nameFa, nameEn, description: '' }));
    }
    if (secs.length) {
      const ids = new Set(secs.map(section => section.id));
      list = list.map(item => {
        if (item.hidden || (item.sectionId && ids.has(item.sectionId))) return item;
        return { ...item, sectionId: secs[hashKey(item.key) % secs.length].id };
      });
    }
    const orderOf = item => (typeof item.order === 'number' && Number.isFinite(item.order)) ? item.order : null;
    const ordered = list.map((item, index) => ({ item, index })).sort((a, b) => {
      const oa = orderOf(a.item), ob = orderOf(b.item);
      if (oa !== null || ob !== null) { if (oa === null) return 1; if (ob === null) return -1; if (oa !== ob) return oa - ob; }
      return a.index - b.index;
    }).map(entry => entry.item);
    return { sections: secs, items: ordered };
  }

  function isVideo(blob) {
    if (!blob) return false;
    const path = safe(blob.pathname || blob.url || blob.src);
    if (path.startsWith('gallery/posters/') || path.includes('/.')) return false;
    return (typeof blob.contentType === 'string' && /^video\//i.test(blob.contentType)) || VIDEO_EXT.test(path);
  }

  function isImage(blob) {
    if (!blob) return false;
    const path = safe(blob.pathname || blob.url || blob.src);
    return (typeof blob.contentType === 'string' && /^image\//i.test(blob.contentType)) || IMAGE_EXT.test(path);
  }

  function stem(path) {
    let name = safe(path).split('?')[0].replace(/^.*\//, '').replace(/\.[^.]+$/, '');
    try { name = decodeURIComponent(name); } catch { /* encoded names can stay as-is */ }
    return name.replace(/[-_](?:[A-Za-z0-9]{8,16})$/, '').replace(/[_-]+/g, ' ').toLocaleLowerCase('en').trim();
  }

  function titleFromPath(path) {
    const raw = safe(path).split('?')[0].split('/').pop() || 'ویدیو بدون عنوان';
    let title = raw.replace(/\.[^.]+$/, '');
    try { title = decodeURIComponent(title); } catch { /* use original */ }
    title = title.replace(/[-_](?:[A-Za-z0-9]{8,16})$/, '').replace(/[_-]+/g, ' ').trim();
    title = title.replace(/\b[a-f0-9]{12,}\b/gi, '').replace(/\s+/g, ' ').trim();
    if (!title) return 'ویدیو بدون عنوان';
    if (/^\d+$/.test(title)) return `ویدیو ${fa(title)}`;
    if (/^[a-z\d\s]+$/i.test(title)) return title.replace(/\b\w/g, char => char.toUpperCase());
    return title;
  }

  function inferCategories(path, categories) {
    const normalized = normalize(path);
    return categories.filter(category => {
      const aliases = ALIASES[category.id] || [];
      return [category.id, category.slug, category.name, ...aliases].filter(Boolean).some(alias => {
        const text = normalize(alias);
        if (!text) return false;
        if (text.length <= 2) return new RegExp(`(^|[^a-z])${text}([^a-z]|$)`, 'i').test(normalized);
        return normalized.includes(text);
      });
    }).map(category => category.id);
  }

  function keyOf(item) { return safe(item.key || item.pathname || item.url || item.src); }

  function mergeVideos(inventory, rawState, includeHidden = false) {
    const state = normalizeState(rawState);
    const list = Array.isArray(inventory) ? inventory : [];
    const images = list.filter(isImage);
    const map = new Map();
    for (const item of list.filter(isVideo)) {
      const key = keyOf(item);
      if (!key || map.has(key)) continue;
      const override = state.items[key] || {};
      if (override.removed && !includeHidden) continue;
      const match = images.find(image => {
        const name = stem(image.pathname || image.url || image.src);
        const videoName = stem(item.pathname || item.url || item.src);
        return name === videoName || name === `${videoName} poster` || name === `${videoName} thumbnail` || name === `${videoName} thumb`;
      });
      const inferred = inferCategories(key, state.categories);
      map.set(key, {
        key, src: safe(item.url || item.src), pathname: safe(item.pathname || key), title: safe(item.title) || titleFromPath(key),
        description: safe(item.description), categories: Array.isArray(item.categories) ? item.categories : inferred, featured: !!item.featured, hidden: !!item.hidden, aspect: 'portrait', order: item.order ?? null, duration: Number(item.duration) || 0, width: item.width || 0, height: item.height || 0, demo: !!item.demo,
        uploadedAt: item.uploadedAt || item.createdAt || '', size: item.size || 0, poster: safe(item.poster) || (match ? safe(match.url || match.src) : ''),
        blob: item.blob !== false && !item.demo, ...override, key
      });
      if (!map.get(key).src) map.delete(key);
    }
    for (const [key, item] of Object.entries(state.items)) {
      if (!item || typeof item !== 'object' || !item.manual || (item.removed && !includeHidden) || map.has(key)) continue;
      if (!safe(item.src)) continue;
      map.set(key, { key, title: titleFromPath(key), description: '', categories: [], featured: false, hidden: false, aspect: 'portrait', order: null, duration: 0, uploadedAt: '', size: 0, poster: '', blob: false, ...item, key });
    }
    return [...map.values()].filter(item => includeHidden || !item.hidden).map(item => ({
      ...item, title: safe(item.title) || titleFromPath(item.key), aspect: 'portrait', categories: Array.isArray(item.categories) ? item.categories.filter(id => state.categories.some(c => c.id === id)) : []
    }));
  }

  function filterVideos(items, options = {}) {
    const { category = 'all', query = '', sort = 'featured' } = options;
    const term = normalize(query);
    const list = items.filter(item => {
      if (category === 'featured' && !item.featured) return false;
      if (category !== 'all' && category !== 'featured' && !(item.categories || []).includes(category)) return false;
      if (!term) return true;
      return normalize([item.title, item.description, item.pathname, ...(item.categories || [])].join(' ')).includes(term);
    });
    const date = item => Date.parse(item.uploadedAt || '') || 0;
    list.sort((a, b) => {
      if (sort === 'oldest') return date(a) - date(b) || a.title.localeCompare(b.title, 'fa');
      if (sort === 'title') return a.title.localeCompare(b.title, 'fa');
      if (sort === 'manual') return (Number(a.order) || 999999) - (Number(b.order) || 999999) || date(b) - date(a);
      if (sort === 'featured' && !!a.featured !== !!b.featured) return a.featured ? -1 : 1;
      return date(b) - date(a) || a.title.localeCompare(b.title, 'fa');
    });
    return list;
  }

  function formatDuration(value) {
    if (!Number.isFinite(+value) || +value <= 0) return '';
    const seconds = Math.floor(+value);
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function aspectFor() { return PORTRAIT_RATIO; }

  function posterFor(item) {
    if (safe(item.poster)) return item.poster;
    if (item.blob && item.key && !item.demo) return `/api/gallery?poster=${encodeURIComponent(item.key)}`;
    return '';
  }

  function categoryNames(item, categories) { return (item.categories || []).map(id => categories.find(c => c.id === id)?.name).filter(Boolean); }
  function uniqueId() { return globalThis.crypto?.randomUUID?.() || `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
  function isHttpUrl(value) { try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:'; } catch { return false; } }

  function effectiveTags(state, item) {
    const byId = new Map(((state && state.tags) || []).map(tag => [tag.id, tag]));
    const ids = new Set(Array.isArray(item && item.tags) ? item.tags : []);
    const section = ((state && state.sections) || []).find(sec => sec.id === (item && item.sectionId));
    if (section && Array.isArray(section.tags)) section.tags.forEach(id => ids.add(id));
    (Array.isArray(item && item.excludedTags) ? item.excludedTags : []).forEach(id => ids.delete(id));
    return [...ids].map(id => byId.get(id)).filter(Boolean);
  }
  return { DEFAULT_CATEGORIES, DEFAULT_SETTINGS, ASPECTS, PATTERN, PORTRAIT_RATIO, safe, fa, toFaDigits, toLatinDigits, effectiveTags, esc, normalize, normalizeState, seedInitialSections, DEFAULT_SECTION_NAMES, DEFAULT_PROFILE, DEFAULT_THEME, hashKey, isVideo, isImage, stem, titleFromPath, inferCategories, keyOf, mergeVideos, filterVideos, formatDuration, aspectFor, posterFor, categoryNames, uniqueId, isHttpUrl };
});
