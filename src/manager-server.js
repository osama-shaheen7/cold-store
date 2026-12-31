'use strict';
/* سيرفر عرض المدير: HTTP صغير بـ Node المدمج، على الشبكة الداخلية بس.
   بيقدم نفس صفحة البرنامج و endpoint واحد للقراءة. مفيش أي كتابة:
   أي طلب غير GET بيترفض، والبيانات بتتاخد من الجهاز الأساسي بس. */
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const fs = require('fs');

const PORT = 8734;

function lanUrls(port) {
  const urls = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const net of ifaces[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push('http://' + net.address + ':' + port + '/');
      }
    }
  }
  return urls;
}

function verifyViewPassword(viewAuth, pw) {
  if (!viewAuth || !pw) return false;
  if (viewAuth.algo && viewAuth.algo !== 'pbkdf2-sha256') return false;
  try {
    const salt = /^[0-9a-fA-F]+$/.test(viewAuth.salt) && viewAuth.salt.length % 2 === 0
      ? Buffer.from(viewAuth.salt, 'hex')
      : Buffer.from(String(viewAuth.salt), 'utf8');
    const derived = crypto.pbkdf2Sync(String(pw), salt, viewAuth.iter || 600000, 32, 'sha256');
    const expected = Buffer.from(String(viewAuth.hash), 'hex');
    return expected.length === derived.length && crypto.timingSafeEqual(derived, expected);
  } catch (_e) {
    return false;
  }
}

/* getSnapshot(): بيرجع {raw, viewAuth} من ذاكرة الجهاز الأساسي، أو null.
   الصفحة بتتقرأ من القرص كل طلب عشان أحدث نسخة دايماً. */
function createManagerServer({ indexPath, getSnapshot, port = PORT }) {
  const fails = new Map(); /* محاولات كلمة سر غلط لكل جهاز: تأخير متزايد */
  const server = http.createServer((req, res) => {
    const send = (code, type, body) => {
      res.writeHead(code, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(body);
    };
    /* CORS لنسخة الموبايل بس: أصول مسموحة محددة، وكلمة سر العرض لسه مطلوبة.
       مش بنفتح * عشان أي موقع ميحاولش يقرأ بيانات التلاجة. */
    const origin = req.headers.origin || '';
    const allowedOrigin = origin === 'https://oosama7.pythonanywhere.com'
      || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'x-view-password');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    if (req.method === 'OPTIONS') {
      if (allowedOrigin) { res.writeHead(204); res.end(); }
      else send(403, 'text/plain; charset=utf-8', 'الأصل ده مش مسموح');
      return;
    }
    if (req.method !== 'GET') {
      send(405, 'text/plain; charset=utf-8', 'العرض للقراءة بس');
      return;
    }
    let pathname = '/';
    try { pathname = new URL(req.url, 'http://localhost').pathname; } catch (_e) { /* يفضل / */ }

    if (pathname === '/' || pathname === '/index.html') {
      let html;
      try { html = fs.readFileSync(indexPath, 'utf8'); }
      catch (_e) { send(500, 'text/plain; charset=utf-8', 'مش قادر أقرأ صفحة البرنامج'); return; }
      /* وضع العرض + السماح باتصال الصفحة بنفس السيرفر بس */
      html = html
        .replace("connect-src 'none'", "connect-src 'self'")
        .replace('</head>', '<script>window.__MANAGER_VIEW__=true;</script></head>');
      send(200, 'text/html; charset=utf-8', html);
      return;
    }

    if (pathname === '/logic.js') {
      /* منطق الحسابات ملف منفصل في الريبو، والصفحة بتحمّله من نفس السيرفر */
      const path = require('path');
      let js;
      try { js = fs.readFileSync(path.join(path.dirname(indexPath), 'logic.js'), 'utf8'); }
      catch (_e) { send(500, 'text/plain; charset=utf-8', 'مش قادر أقرأ منطق البرنامج'); return; }
      send(200, 'text/javascript; charset=utf-8', js);
      return;
    }

    if (pathname === '/api/data') {
      const snap = getSnapshot();
      if (!snap || !snap.viewAuth) {
        send(403, 'text/plain; charset=utf-8', 'عرض المدير مش مفعّل');
        return;
      }
      const ip = req.socket.remoteAddress || '';
      const rec = fails.get(ip);
      if (rec && rec.until > Date.now()) {
        send(429, 'text/plain; charset=utf-8', 'محاولات غلط كتير — استنى شوية وجرّب تاني');
        return;
      }
      if (!verifyViewPassword(snap.viewAuth, req.headers['x-view-password'])) {
        const n = (rec ? rec.n : 0) + 1;
        fails.set(ip, { n, until: Date.now() + (n < 3 ? 0 : Math.min(60000, 5000 * 2 ** (n - 3))) });
        send(401, 'text/plain; charset=utf-8', 'كلمة سر العرض غلط');
        return;
      }
      fails.delete(ip);
      /* البيانات من غير أي بصمات كلمات سر */
      let data;
      try { data = JSON.parse(snap.raw); } catch (_e) {
        send(500, 'text/plain; charset=utf-8', 'البيانات مش مقروءة');
        return;
      }
      delete data.auth;
      delete data.viewAuth;
      send(200, 'application/json; charset=utf-8', JSON.stringify(data));
      return;
    }

    send(404, 'text/plain; charset=utf-8', 'مش موجود');
  });
  let listening = false;
  let listenError = null;
  return {
    server,
    port,
    urls: () => lanUrls(port),
    listening: () => listening,
    listenError: () => listenError,
    listen: () => new Promise((resolve) => {
      server.once('error', (err) => { /* البورت مشغول: البرنامج يكمل من غير عرض، بس الحالة معروفة */
        listening = false;
        listenError = (err && err.code) || 'error';
        resolve(false);
      });
      server.listen(port, '0.0.0.0', () => { listening = true; listenError = null; resolve(true); });
    }),
    close: () => new Promise((resolve) => server.close(() => { listening = false; resolve(); }))
  };
}

module.exports = { createManagerServer, lanUrls, verifyViewPassword, PORT };
