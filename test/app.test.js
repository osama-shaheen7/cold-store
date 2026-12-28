const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

test('ملف البرنامج والأيقونة موجودين', () => {
  assert.ok(fs.existsSync(path.join(root, 'src', 'index.html')));
  assert.ok(fs.existsSync(path.join(root, 'build', 'icon.png')));
  assert.ok(fs.existsSync(path.join(root, 'build', 'icon.ico')));
});

test('البرنامج فيه كلمة المرور والعملاء ومصاريف التعتيق والتنزيل', () => {
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  assert.ok(html.includes('حدد كلمة المرور'));
  assert.ok(html.includes('قايمة العملاء') || html.includes('العملاء'));
  assert.ok(html.includes('مصاريف تعتيق وتنزيل'));
  assert.ok(html.includes('جدول الصرف بالتفصيل'));
  assert.ok(html.includes('طباعة الموجود'));
});

test('الأمان: CSP وحوار حفظ النسخة ومنع التنقل والصلاحيات', () => {
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  assert.ok(html.includes('Content-Security-Policy'));
  assert.ok(html.includes('pbkdf2-sha256'));
  assert.ok(fs.existsSync(path.join(root, 'src', 'preload.js')));
  assert.ok(main.includes('will-download'));
  assert.ok(main.includes('showSaveDialog'));
  assert.ok(main.includes('will-navigate'));
  assert.ok(main.includes('setPermissionRequestHandler'));
  const bat = fs.readFileSync(path.join(root, 'BUILD-WINDOWS.bat'), 'utf8');
  assert.ok(bat.includes('npm ci'));
});
