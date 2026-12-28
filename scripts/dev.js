const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');
const { URL } = require('node:url');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 3000);
const host = '0.0.0.0';
const cache = path.join(root, '.cache', 'gallery-demo-portrait');
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.mp4':'video/mp4', '.webm':'video/webm' };
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'cv-data.js'), 'utf8'), context);
const works = context.window.CV_DATA_DEFAULTS?.works || [];
const demo = works.map((work, index) => ({ key: `demo-${index + 1}.mp4`, pathname: `demo-${index + 1}.mp4`, url: `/demo/${index + 1}.mp4`, src: `/demo/${index + 1}.mp4`, poster: `/${String(work.src || '').replace(/^\/+/, '').replace('/show/', '/grid/')}`, title: work.type || `ویدیو ${index + 1}`, description: work.client || '', uploadedAt: new Date(Date.UTC(2026, 11, 20 - index)).toISOString(), contentType: 'video/mp4', demo: true, categories: index < 4 ? ['motion'] : index < 8 ? ['editing'] : index === 10 ? ['color'] : ['social'], aspect: 'portrait', featured: [0, 3, 7].includes(index) }));
if (!demo.length) demo.push({ key: 'demo-1.mp4', pathname: 'demo-1.mp4', url: '/demo/1.mp4', poster: '/assets/work/grid/00-DSKQemBjAZJ.jpg', title: 'نمونه ویدیو', contentType: 'video/mp4', demo: true });

function json(res, status, data) { res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' }); res.end(JSON.stringify(data)); }
function safe(file) { const resolved = path.resolve(root, `.${file}`); return resolved.startsWith(root + path.sep) || resolved === root ? resolved : null; }
async function body(req) { if (req.method !== 'POST') return null; let text = ''; for await (const chunk of req) { text += chunk; if (text.length > 2 * 1024 * 1024) throw new Error('Request too large'); } try { return JSON.parse(text || '{}'); } catch { return {}; } }
function serve(file, req, res) {
  let resolved = safe(file); if (!resolved) return json(res, 403, { error:'Forbidden' });
  fs.stat(resolved, (error, stat) => { if (!error && stat.isDirectory()) { const indexFile = path.join(resolved, 'index.html'); if (!indexFile.startsWith(root + path.sep)) return json(res, 403, { error:'Forbidden' }); resolved = indexFile; return fs.stat(resolved, (e2, s2) => { if (e2 || !s2.isFile()) return json(res, 404, { error:'Not found' }); serveFile(resolved, s2, req, res); }); } if (error || !stat.isFile()) return json(res, 404, { error:'Not found' }); serveFile(resolved, stat, req, res); });
}
function serveFile(resolved, stat, req, res) { const ext = path.extname(resolved); const headers = { 'Content-Type':mime[ext] || 'application/octet-stream', 'Accept-Ranges':'bytes', 'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=300' }; const range = req.headers.range; if (range) { const match = /^bytes=(\d+)-(\d*)$/.exec(range); if (match) { const start = Number(match[1]), end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1; if (start > end || start >= stat.size) { res.writeHead(416, { 'Content-Range':`bytes */${stat.size}` }); return res.end(); } headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`; headers['Content-Length'] = end - start + 1; res.writeHead(206, headers); return fs.createReadStream(resolved, { start, end }).pipe(res); } } headers['Content-Length'] = stat.size; res.writeHead(200, headers); if (req.method === 'HEAD') return res.end(); fs.createReadStream(resolved).pipe(res);
}
const demoGenerating = new Map(); // serialize demo generation per index
function demoVideo(index, req, res) {
  const work = works[index - 1]; if (!work) return json(res, 404, { error:'Not found' });
  fs.mkdirSync(cache, { recursive: true }); const file = path.join(cache, `${index}.mp4`);
  const send = () => serve(file.replace(root, ''), req, res);
  const fail = () => json(res, 502, { error:'Demo video could not be generated' });
  if (fs.existsSync(file)) return send();
  const pending = demoGenerating.get(index);
  if (pending) { pending.then(() => send(), fail); return; }
  const input = path.join(root, String(work.src || '').replace(/^\/+/, '').replace('/show/', '/grid/'));
  const binary = path.join(path.dirname(require.resolve('@ffmpeg-installer/linux-x64/package.json')), 'ffmpeg');
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp.mp4`;
  const generation = new Promise((resolve, reject) => {
    const child = spawn(binary, ['-hide_banner','-loglevel','error','-nostdin','-loop','1','-i',input,'-t','3','-vf','scale=450:800:force_original_aspect_ratio=increase,crop=450:800','-r','24','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','-y',temporary], { stdio:'ignore' });
    child.on('exit', code => { if (code === 0 && fs.existsSync(temporary)) { try { fs.renameSync(temporary, file); resolve(); return; } catch (error) { reject(error); return; } } reject(new Error('ffmpeg failed')); });
    child.on('error', reject);
  });
  demoGenerating.set(index, generation);
  generation.then(() => send(), fail);
  generation.catch(() => {}).finally(() => { if (demoGenerating.get(index) === generation) demoGenerating.delete(index); });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`); const pathname = decodeURIComponent(url.pathname);
  if (pathname === '/api/gallery') {
    { // local-dev admin login + file-backed state (never used in production)
      const devStateFile = path.join(root, '.cache', 'gallery-state.json');
      const devToken = 'dev-admin-token';
      const readDevState = () => { try { return JSON.parse(fs.readFileSync(devStateFile, 'utf8')); } catch { return null; } };
      const payload = req.method === 'POST' ? await body(req) : null;
      if (req.method === 'GET' && url.searchParams.has('state')) { const cur = readDevState(); if (!cur) return json(res, 404, { error:'نشست ذخیره‌شده‌ای نیست.', code:'STATE_NOT_FOUND' }); return json(res, 200, cur); }
      if (payload?.action === 'login') { const u = process.env.GALLERY_ADMIN_USERNAME || 'admin'; const pw = process.env.GALLERY_ADMIN_PASSWORD || 'password'; if (payload.username === u && payload.password === pw) return json(res, 200, { ok:true, token:devToken, username:u }); return json(res, 401, { error:'نام کاربری یا رمز عبور اشتباه است.' }); }
      if (payload?.action === 'state' || payload?.action === 'transcode' || payload?.action === 'delete') {
        if ((req.headers.authorization || '') !== `Bearer ${devToken}`) return json(res, 401, { error:'برای این کار ابتدا وارد حساب مالک شوید.' });
        if (payload.action === 'state') { const cur = readDevState(); const curRev = cur ? Number(cur.revision) || 0 : 0; if ((Number(payload.baseRevision) || 0) !== curRev) return json(res, 409, { error:'نسخه قدیمی است.', code:'STATE_CONFLICT', revision:curRev }); const next = { revision:curRev + 1, data:payload.data, updatedAt:new Date().toISOString() }; fs.mkdirSync(path.dirname(devStateFile), { recursive:true }); fs.writeFileSync(devStateFile, JSON.stringify(next)); return json(res, 200, { ok:true, revision:next.revision, data:next.data }); }
        if (payload.action === 'transcode') return json(res, 200, { ok:true, skipped:true });
        return json(res, 200, { ok:true });
      }
      if (process.env.HNMODEQ_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN) { const handler = require('../api/gallery.js'); req.query = Object.fromEntries(url.searchParams); req.body = payload; res.status = code => { res.statusCode = code; return res; }; res.json = data => json(res, res.statusCode || 200, data); return handler(req, res); }
    }
    if (req.method === 'GET') { if (url.searchParams.has('poster')) { const item = demo.find(value => value.key === url.searchParams.get('poster')); if (item) { res.writeHead(302, { Location:item.poster }); return res.end(); } return json(res, 404, { error:'Not found' }); } return json(res, 200, { videos:demo, total:demo.length, source:'demo', demo:true }); }
    return json(res, 503, { error:'برای آپلود یا حذف از Blob در محیط محلی، توکن Vercel Blob لازم است.', code:'BLOB_NOT_CONFIGURED' });
  }
  if (/^\/demo\/\d+\.mp4$/.test(pathname)) return demoVideo(Number(pathname.match(/\d+/)[0]), req, res);
  if (pathname === '/gallery' || pathname === '/gallery/') return serve('/index.html', req, res); // gallery IS the homepage now (same file as /)
  if (pathname === '/home' || pathname === '/home/') return serve('/home.html', req, res); // previous homepage, preserved
  if (pathname === '/gallery-admin' || pathname === '/gallery-admin/') return serve('/gallery-admin.html', req, res);
  if (pathname === '/admin' || pathname === '/admin/') return serve('/gallery-admin.html', req, res);
  if (pathname.startsWith('/v/')) return serve('/video.html', req, res); // dedicated shareable video page
  if (pathname === '/resume-admin' || pathname === '/resume-admin/') return serve('/resume-admin.html', req, res); // previous portfolio panel
  if (pathname === '/' || pathname === '/index') return serve('/index.html', req, res);
  if (pathname.startsWith('/.')) return json(res, 404, { error:'Not found' });
  return serve(pathname, req, res);
});
server.listen(port, host, () => console.log(`Gallery available at http://${host}:${port}/gallery`));
