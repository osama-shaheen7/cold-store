'use strict';
/* اختبارات سيرفر عرض المدير: قراءة بس، كلمة سر عرض منفصلة،
   مفيش بصمات كلمات سر في البيانات، والبورت المشغول بيبان مش بيكذب. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const path = require('path');
const { createManagerServer, verifyViewPassword } = require('../src/manager-server');

const indexPath = path.join(__dirname, '..', 'src', 'index.html');
const salt = crypto.randomBytes(16);
const viewAuth = {
  algo: 'pbkdf2-sha256',
  salt: salt.toString('hex'),
  iter: 1000,
  hash: crypto.pbkdf2Sync('view-pass', salt, 1000, 32, 'sha256').toString('hex')
};
const snapshot = () => ({
  raw: JSON.stringify({ v: 2, store: 'ثلاجة التبريد', companies: [{ id: 'c1', name: 'شركة' }], auth: { hash: 'x' }, viewAuth }),
  viewAuth
});

async function withServer(getSnapshot, fn) {
  const srv = createManagerServer({ indexPath, getSnapshot, port: 0 });
  await new Promise((resolve) => srv.server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + srv.server.address().port;
  try { await fn(base); } finally { await srv.close(); }
}

test('عرض المدير: الصفحة بتتقدم في وضع العرض و logic.js معاها', async () => {
  await withServer(snapshot, async (base) => {
    const page = await fetch(base + '/');
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes('__MANAGER_VIEW__'));
    assert.ok(html.includes("connect-src 'self'"));
    const logic = await fetch(base + '/logic.js');
    assert.equal(logic.status, 200);
    assert.ok((await logic.text()).includes('cycleRange'));
  });
});

test('عرض المدير: أي كتابة مرفوضة 405', async () => {
  await withServer(snapshot, async (base) => {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const r = await fetch(base + '/api/data', { method, headers: { 'x-view-password': 'view-pass' } });
      assert.equal(r.status, 405, method);
    }
  });
});

test('عرض المدير: من غير تفعيل 403، وكلمة غلط 401، والصح بيرجع بيانات من غير بصمات', async () => {
  await withServer(() => null, async (base) => {
    assert.equal((await fetch(base + '/api/data')).status, 403);
  });
  await withServer(snapshot, async (base) => {
    assert.equal((await fetch(base + '/api/data', { headers: { 'x-view-password': 'wrong' } })).status, 401);
    const ok = await fetch(base + '/api/data', { headers: { 'x-view-password': 'view-pass' } });
    assert.equal(ok.status, 200);
    const data = await ok.json();
    assert.equal(data.companies[0].name, 'شركة');
    assert.equal(data.auth, undefined);
    assert.equal(data.viewAuth, undefined);
  });
});

test('عرض المدير: التحقق من كلمة السر بيقبل الصح ويرفض الغلط والفاضي', () => {
  assert.equal(verifyViewPassword(viewAuth, 'view-pass'), true);
  assert.equal(verifyViewPassword(viewAuth, 'view-pass2'), false);
  assert.equal(verifyViewPassword(viewAuth, ''), false);
  assert.equal(verifyViewPassword(null, 'view-pass'), false);
});

test('عرض المدير: البورت المشغول بيخلي listening كاذبة بدل عنوان ميت', async () => {
  const first = createManagerServer({ indexPath, getSnapshot: snapshot, port: 0 });
  await new Promise((resolve) => first.server.listen(0, '127.0.0.1', resolve));
  const port = first.server.address().port;
  const second = createManagerServer({ indexPath, getSnapshot: snapshot, port });
  const ok = await second.listen();
  assert.equal(ok, false);
  assert.equal(second.listening(), false);
  assert.equal(second.listenError(), 'EADDRINUSE');
  await first.close();
});
