const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const core = require(path.join(root, 'src', 'logic.js'));
const storeDays = (a, b) => (core.validISODate(a) && core.validISODate(b)) ? Math.round((core.parseISO(b) - core.parseISO(a)) / 86400000) : NaN;

/* ============ 1) سلامة الملفات: تفضل زي ما هي، بس مش هي بيت الاختبار ============ */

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

test('الصفحة بتحمّل منطق الحسابات من ملف logic.js', () => {
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  assert.ok(fs.existsSync(path.join(root, 'src', 'logic.js')));
  assert.ok(html.includes('<script src="logic.js"></script>'));
  /* الملف لازم يتعدّد في build عشان يتشحن مع البرنامج */
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.build.files.includes('src/**/*'));
});

/* ============ 2) بيانات اختبار صغيرة ============ */

function mkState() {
  return {
    v: 2,
    store: 'ثلاجة التبريد',
    types: [
      { name: 'هارنج نرويجي', kg: '12.25' },
      { name: 'ماكريل نرويجي', kg: '10' }
    ],
    grades: ['درجة أولى', 'درجة ثانية'],
    companies: [{ id: 'c1', name: 'شركة الاختبار' }],
    cons: [
      { id: 'x1', company: 'c1', date: '2026-01-15', seq: 1, type: 'هارنج نرويجي', grade: 'درجة أولى', kg: '12.25', cartons: 255, prodDate: '' },
      { id: 'x2', company: 'c1', date: '2026-01-20', seq: 2, type: 'ماكريل نرويجي', grade: 'درجة أولى', kg: '10', cartons: 100, prodDate: '' }
    ],
    issues: [
      { id: 'x3', company: 'c1', date: '2026-01-25', seq: 3, lines: [{ type: 'هارنج نرويجي', grade: 'درجة أولى', cartons: 5 }] }
    ],
    price: { 'c1|2026-01': 300 },
    linePrice: {},
    issued: {},
    seq: 10,
    lastBackup: '',
    auth: null
  };
}

/* ============ 3) الوزن بالطن ============ */

test('الوزن بالطن: كراتين × وزن الكرتونة ÷ 1000', () => {
  assert.equal(core.lineAmount(100, 12.5, 1000), 1250); // 1.25 طن × 1000
  assert.equal(core.lineAmount(255, 12.25, 1000), 3123.75); // 3.12375 طن
  assert.equal(core.lineAmount(0, 12.5, 1000), 0);
  assert.equal(core.lineAmount(1000, 1000, 1), 1000); // 1000 طن × جنيه
});

test('الوزن بالطن: كرتونة وزنها صفر = صفر طن، مش NaN ولا رقم وهمي', () => {
  assert.equal(core.lineAmount(100, 0, 1000), 0);
  assert.equal(core.lineAmount(100, 0, 300), 0); // 100 كرتونة × 0 كجم × 300 = صفر جنيه
  assert.equal(core.sumMoney([core.lineAmount(100, 0, 300)]), 0);
});

/* ============ 4) التعتيق: أيام التخزين ودورات الشهر ============ */

test('أيام التخزين: نفس اليوم صفر، وبين تاريخين بالفرق التقويمي', () => {
  assert.equal(storeDays('2026-01-15', '2026-01-15'), 0); // رسالة دخلت النهاردة
  assert.equal(storeDays('2026-01-15', '2026-02-14'), 30);
  assert.equal(storeDays('2026-01-01', '2026-12-31'), 364);
  assert.equal(storeDays('2026-05-20', '2026-04-20'), -30); // تاريخ قبل الدخول = سالب، مش صفر
});

test('أيام التخزين: سنة كبيسة (29 فبراير) وفبراير العادي', () => {
  assert.equal(storeDays('2024-02-28', '2024-03-01'), 2); // 2024 كبيسة: فيه 29 فبراير
  assert.equal(storeDays('2025-02-28', '2025-03-01'), 1); // 2025 عادية: مفيش 29
  assert.equal(storeDays('2024-01-31', '2024-02-29'), 29);
  assert.equal(storeDays('2025-01-31', '2025-02-28'), 28);
});

test('أيام التخزين: التوقيت الصيفي مبيزوّدش ولا بينقص يوم', () => {
  // مصر بترجع التوقيت الصيفي آخر جمعة في أبريل: 2026-04-24
  assert.equal(storeDays('2026-04-20', '2026-05-20'), 30);
  assert.equal(storeDays('2026-04-23', '2026-04-27'), 4);
});

test('أيام التخزين: تاريخ غلط بيرجع NaN مش رقم مخترع', () => {
  assert.ok(Number.isNaN(storeDays('2025-02-29', '2026-01-01'))); // 2025 مفيش فيها 29 فبراير
  assert.ok(Number.isNaN(storeDays('2026-01-15', 'مش تاريخ')));
});

test('دورة الشهر: من يوم الدخول لليوم اللي قبله في الشهر اللي بعده', () => {
  assert.deepEqual(core.cycleRange('2026-01-15', 2026, 1), { from: '2026-01-15', to: '2026-02-14' });
  // نفس الدورة بتتحسب من تاريخ الدخول كل مرة، مش متسلسلة
  assert.deepEqual(core.cycleRange('2026-01-15', 2026, 2), { from: '2026-02-15', to: '2026-03-14' });
  assert.deepEqual(core.cycleRange('2026-01-15', 2026, 3), { from: '2026-03-15', to: '2026-04-14' });
});

test('دورة الشهر: شهر ديسمبر بيدخل في السنة اللي بعدها', () => {
  assert.deepEqual(core.cycleRange('2026-12-10', 2026, 12), { from: '2026-12-10', to: '2027-01-09' });
});

test('دورة الشهر: يوم 31 في شهر أقصر — الدورة اللي بعده تبدأ أول يوم مش آخر يوم', () => {
  // يناير بتنتهي 28 فبراير، وفبراير تبدأ 1 مارس (مش 28 فبراير) عشان اليوم ميتحسبش مرتين
  assert.deepEqual(core.cycleRange('2026-01-31', 2026, 1), { from: '2026-01-31', to: '2026-02-28' });
  assert.deepEqual(core.cycleRange('2026-01-31', 2026, 2), { from: '2026-03-01', to: '2026-03-30' });
  assert.deepEqual(core.cycleRange('2026-01-31', 2026, 4), { from: '2026-05-01', to: '2026-05-30' });
});

test('دورة الشهر: سنة كبيسة، دخول 29 فبراير و31 يناير', () => {
  assert.deepEqual(core.cycleRange('2024-02-29', 2024, 2), { from: '2024-02-29', to: '2024-03-28' });
  assert.deepEqual(core.cycleRange('2024-01-31', 2024, 2), { from: '2024-03-01', to: '2024-03-30' });
  // 29 فبراير في سنة مش كبيسة = تاريخ مش موجود، مش دورة
  assert.equal(core.cycleRange('2025-02-29', 2025, 2), null);
});

test('دورة الشهر: مدخلات بايظة بترجع null', () => {
  assert.equal(core.cycleRange('2026-01-15', 2026, 13), null);
  assert.equal(core.cycleRange('2026-01-15', 1999, 1), null);
  assert.equal(core.cycleRange('مش تاريخ', 2026, 1), null);
});

/* ============ 4b) حدود الدورة: كل يوم في كشف واحد بس ============ */

test('حدود الدورة: دخول 31 يناير — يناير تنتهي 28 فبراير وفبراير تبدأ 1 مارس', () => {
  const jan = core.cycleRange('2026-01-31', 2026, 1);
  const feb = core.cycleRange('2026-01-31', 2026, 2);
  const mar = core.cycleRange('2026-01-31', 2026, 3);
  assert.deepEqual(jan, { from: '2026-01-31', to: '2026-02-28' });
  assert.deepEqual(feb, { from: '2026-03-01', to: '2026-03-30' });
  assert.deepEqual(mar, { from: '2026-03-31', to: '2026-04-30' });
  // اليوم اللي بيبدأ فيه كشف جديد مش موجود في اللي قبله
  assert.equal(core.addDaysISO(jan.to, 1), feb.from);
  assert.equal(core.addDaysISO(feb.to, 1), mar.from);
  assert.notEqual(feb.from, jan.to); // الباج القديم: 28 فبراير كانت في الكشفين
});

test('حدود الدورة: دخول 30 يناير', () => {
  const jan = core.cycleRange('2026-01-30', 2026, 1);
  const feb = core.cycleRange('2026-01-30', 2026, 2);
  const mar = core.cycleRange('2026-01-30', 2026, 3);
  assert.deepEqual(jan, { from: '2026-01-30', to: '2026-02-28' });
  assert.deepEqual(feb, { from: '2026-03-01', to: '2026-03-29' });
  assert.deepEqual(mar, { from: '2026-03-30', to: '2026-04-29' });
  assert.equal(core.addDaysISO(jan.to, 1), feb.from);
  assert.equal(core.addDaysISO(feb.to, 1), mar.from);
});

test('حدود الدورة: دخول 29 يناير', () => {
  const jan = core.cycleRange('2026-01-29', 2026, 1);
  const feb = core.cycleRange('2026-01-29', 2026, 2);
  assert.deepEqual(jan, { from: '2026-01-29', to: '2026-02-28' });
  assert.deepEqual(feb, { from: '2026-03-01', to: '2026-03-28' });
  assert.equal(core.addDaysISO(jan.to, 1), feb.from);
});

test('حدود الدورة: فبراير في سنة كبيسة (29 يوم)', () => {
  // 2024 كبيسة: اليوم 31 مش موجود، ففبراير بتنتهي 29
  assert.deepEqual(core.cycleRange('2024-01-31', 2024, 1), { from: '2024-01-31', to: '2024-02-29' });
  assert.deepEqual(core.cycleRange('2024-01-31', 2024, 2), { from: '2024-03-01', to: '2024-03-30' });
  // دخول 29 يناير 2024: اليوم موجود في فبراير الكبيسة، فمفيش قص
  assert.deepEqual(core.cycleRange('2024-01-29', 2024, 1), { from: '2024-01-29', to: '2024-02-28' });
  assert.deepEqual(core.cycleRange('2024-01-29', 2024, 2), { from: '2024-02-29', to: '2024-03-28' });
  // ونفس اليوم في سنة عادية: فبراير بتنتهي 28
  assert.deepEqual(core.cycleRange('2025-01-29', 2025, 1), { from: '2025-01-29', to: '2025-02-28' });
  assert.deepEqual(core.cycleRange('2025-01-29', 2025, 2), { from: '2025-03-01', to: '2025-03-28' });
});

test('حدود الدورة: شهر 30 يوم وشهر 31 يوم', () => {
  // أبريل 30 يوم: دخول 31 مارس ينتهي 30 أبريل، وأبريل يبدأ 1 مايو
  assert.deepEqual(core.cycleRange('2026-03-31', 2026, 3), { from: '2026-03-31', to: '2026-04-30' });
  assert.deepEqual(core.cycleRange('2026-03-31', 2026, 4), { from: '2026-05-01', to: '2026-05-30' });
  // دخول 30 أبريل: اليوم موجود، فالدورة تبدأ 30 أبريل وتنتهي 29 مايو
  assert.deepEqual(core.cycleRange('2026-04-30', 2026, 4), { from: '2026-04-30', to: '2026-05-29' });
  // ويونيو 30 يوم كمان
  assert.deepEqual(core.cycleRange('2026-05-31', 2026, 5), { from: '2026-05-31', to: '2026-06-30' });
  assert.deepEqual(core.cycleRange('2026-05-31', 2026, 6), { from: '2026-07-01', to: '2026-07-30' });
});

test('حدود الدورة: كشوف ورا بعض مبتتقاطعش وبتغطي كل يوم مرة واحدة', () => {
  const entries = ['2026-01-31', '2026-01-30', '2026-01-29', '2024-01-31', '2024-01-29', '2025-01-29', '2026-03-31', '2026-05-31'];
  entries.forEach(entry => {
    const startY = +entry.slice(0, 4), startM = +entry.slice(5, 7);
    let prevTo = null, days = {};
    for (let k = 0; k < 14; k++) {
      const y = startM + k > 12 ? startY + Math.floor((startM - 1 + k) / 12) : startY;
      const m = ((startM - 1 + k) % 12) + 1;
      const p = core.cycleRange(entry, y, m);
      assert.ok(p, entry + ' دورة ' + m + '/' + y);
      assert.ok(p.from <= p.to, entry + ' دورة مقلوبة ' + JSON.stringify(p));
      if (prevTo !== null) {
        assert.equal(p.from, core.addDaysISO(prevTo, 1), entry + ': في فراغ أو تداخل عند ' + p.from);
      }
      // عدّ كل يوم في الدورة
      for (let d = p.from; d <= p.to; d = core.addDaysISO(d, 1)) {
        assert.equal(days[d], undefined, entry + ': اليوم ' + d + ' في دورتين');
        days[d] = 1;
      }
      prevTo = p.to;
    }
    // مفيش يوم ضايع من تاريخ الدخول لآخر يوم في آخر دورة
    let d = entry, count = 0;
    while (d <= prevTo && count < 500) { assert.equal(days[d], 1, entry + ': اليوم ' + d + ' مش في أي دورة'); d = core.addDaysISO(d, 1); count++; }
    assert.ok(count > 300, entry + ': عدد الأيام ' + count);
  });
});

test('حدود الدورة: الرسالة اللي خرجت 28 فبراير مبتتحسبش في كشف فبراير', () => {
  // نفس السيناريو: 1000 كرتونة × 10 كجم × 300 جنيه/طن، دخول 31 يناير، خروج 28 فبراير
  const st = {
    v: 2, store: 'ثلاجة التبريد',
    types: [{ name: 'رنجة', kg: '10' }],
    grades: ['درجة أولى'],
    companies: [{ id: 'c1', name: 'شركة الحدود' }],
    cons: [{ id: 'x1', company: 'c1', date: '2026-01-31', seq: 1, type: 'رنجة', grade: 'درجة أولى', kg: '10', cartons: 1000, prodDate: '' }],
    issues: [{ id: 'x2', company: 'c1', date: '2026-02-28', seq: 2, lines: [{ type: 'رنجة', grade: 'درجة أولى', cartons: 1000 }] }],
    price: { 'c1|2026-01': 300, 'c1|2026-02': 300 },
    linePrice: {}, issued: {}, seq: 5, lastBackup: '', auth: null
  };
  const jan = core.invoiceData(st, 'c1', 2026, 1);
  const feb = core.invoiceData(st, 'c1', 2026, 2);
  assert.equal(jan.lines.length, 1);
  assert.equal(jan.lines[0].cartons, 1000);
  assert.equal(jan.lines[0].tons, 10);
  assert.equal(jan.amount, 3000);
  assert.equal(jan.lines[0].from, '2026-01-31');
  assert.equal(jan.lines[0].to, '2026-02-28');
  // فبراير: مفيش بضاعة، فالفاتورة فاضية — قبل الإصلاح كانت هتطلع 3000 كمان
  assert.equal(feb.lines.length, 0);
  assert.equal(feb.amount, 0);
  assert.equal(jan.amount + feb.amount, 3000);
});

/* ============ 5) مبلغ الفاتورة ============ */

test('مبلغ السطر: طن × سعر الطن، والقرش النص بيتقرب لفوق', () => {
  // 255 × 12.25 كجم × 300 جنيه/طن = 937.125 → 937.13 (مش 937.12)
  assert.equal(core.lineAmount(255, 12.25, 300), 937.13);
  // 5 × 1 كجم × 1 جنيه/طن = 0.005 جنيه = نص قرش → قرش كامل
  assert.equal(core.lineAmount(5, 1, 1), 0.01);
  assert.equal(core.lineAmount(100, 10, 300), 300);
  assert.equal(core.lineAmount(0, 12.25, 300), 0);
});

test('مبلغ السطر: أسعار وأرقام بايظة بترجع NaN، مش صفر ولا Infinity', () => {
  assert.ok(Number.isNaN(core.lineAmount('مش رقم', 12.25, 300)));
  assert.ok(Number.isNaN(core.lineAmount(100, 12.25, Infinity)));
});

test('الفاتورة: بند لكل رسالة لسه في التلاجة، والمبلغ = مجموع السطور', () => {
  const inv = core.invoiceData(mkState(), 'c1', 2026, 1);
  assert.equal(inv.lines.length, 2);
  assert.deepEqual(
    inv.lines.map(l => ({ type: l.type, cartons: l.cartons, price: l.price, amount: l.amount })),
    [
      { type: 'هارنج نرويجي', cartons: 255, price: 300, amount: 937.13 },
      { type: 'ماكريل نرويجي', cartons: 100, price: 300, amount: 300 }
    ]
  );
  // فترة كل بند من تاريخ دخوله، وبتعدّي حدود الشهر
  assert.equal(inv.lines[0].from, '2026-01-15');
  assert.equal(inv.lines[0].to, '2026-02-14');
  assert.equal(inv.lines[1].from, '2026-01-20');
  assert.equal(inv.lines[1].to, '2026-02-19');
  assert.equal(Number(inv.tons.toFixed(5)), 4.12375);
  assert.equal(inv.storage, 1237.13);
  assert.equal(inv.due, 1237.13); // من غير تعتيق وتنزيل
  assert.equal(inv.amount, 1237.13);
  assert.equal(inv.nTypes, 2);
});

test('الفاتورة: الصرف بيخصم من أقدم رسالة (FIFO) والعدد أول الدورة هو المتبقي', () => {
  const st = mkState();
  st.price['c1|2026-02'] = 300;
  const feb = core.invoiceData(st, 'c1', 2026, 2); // الصرف 5 كراتين في 25 يناير قبل بداية دورة فبراير
  assert.equal(feb.lines[0].cartons, 250);
  assert.equal(feb.lines[0].amount, 918.75); // 250 × 12.25 × 300 ÷ 1000
  assert.equal(feb.storage, 1218.75);
});

test('الفاتورة: من غير سعر للطن المبلغ صفر والطباعة ممنوعة', () => {
  const st = mkState();
  st.price = {};
  const inv = core.invoiceData(st, 'c1', 2026, 1);
  assert.equal(inv.price, 0);
  assert.equal(inv.amount, 0);
  assert.ok(core.invoicePrintProblem(inv)); // رسالة عربية، مش null
});

test('الفاتورة: مصاريف التعتيق والتنزيل مبلغ مقطوع في شهر الدخول بس', () => {
  const st = mkState();
  st.cons[0].handlingAmount = '5000';
  const jan = core.invoiceData(st, 'c1', 2026, 1);
  assert.equal(jan.handling, 5000);
  assert.equal(jan.amount, 6237.13); // 1237.13 تخزين + 5000 تعتيق
  assert.equal(jan.due, 1237.13); // المستحق للثلاجة من غير التعتيق
  const feb = core.invoiceData(st, 'c1', 2026, 2);
  assert.equal(feb.handling, 0); // مش شهر الدخول
});

test('الفاتورة: مبلغ تعتيق بايظ بيتمنع من الطباعة', () => {
  const st = mkState();
  st.cons[0].handlingAmount = '999999999999';
  const inv = core.invoiceData(st, 'c1', 2026, 1);
  assert.equal(inv.handlingBad, true);
  assert.ok(core.invoicePrintProblem(inv));
});

test('الفاتورة: رسالة دخلت بعد آخر الشهر مش بتتحسب في الشهر ده', () => {
  const st = mkState();
  st.cons.push({ id: 'x9', company: 'c1', date: '2026-02-05', seq: 9, type: 'هارنج نرويجي', grade: 'درجة أولى', kg: '12.25', cartons: 10, prodDate: '' });
  const jan = core.invoiceData(st, 'c1', 2026, 1);
  assert.equal(jan.lines.length, 2); // الرسالة الجديدة مش في يناير
  const feb = core.invoiceData(st, 'c1', 2026, 2);
  assert.equal(feb.lines.length, 3);
});

/* ============ 6) الرصيد والتواريخ ============ */

test('الرصيد: الكراتين والطن بعد الصرف', () => {
  const bal = core.balanceOf(mkState(), 'c1', '2026-01-31'); // بعد صرف 5 كراتين في 25 يناير
  assert.equal(bal.cartons, 350);
  assert.equal(Number(bal.tons.toFixed(5)), 4.0625);
});

test('الرصيد: صرف أكبر من الموجود بيتمسك في التحقق', () => {
  const st = mkState();
  st.issues.push({ id: 'x8', company: 'c1', date: '2026-01-26', seq: 8, lines: [{ type: 'هارنج نرويجي', grade: 'درجة أولى', cartons: 9999 }] });
  const bad = core.validate(st);
  assert.ok(bad); // بيرجع أول يوم بيبقى فيه الرصيد سالب
  assert.equal(bad.type, 'هارنج نرويجي');
});

test('التواريخ: 29 فبراير سنة كبيسة بس، وتاريخ الدخول بالعربي بيتفهم صح', () => {
  assert.equal(core.validISODate('2024-02-29'), true);
  assert.equal(core.validISODate('2025-02-29'), false);
  assert.equal(core.validISODate('2026-13-01'), false);
  assert.equal(core.parseEntryDate(29, 2, 2024), '2024-02-29');
  assert.equal(core.parseEntryDate(29, 2, 2025), '');
  assert.equal(core.parseEntryDate('٢٩', '٢', '٢٠٢٤'), '2024-02-29'); // أرقام عربية
  assert.equal(core.parseEntryDate(15, 1, 26), '2026-01-15'); // سنة من رقمين
});

test('الدورة والتاريخ بيفضلوا متسقين مع بعض في أي يوم', () => {
  // كل يوم في دورة شهرية لازم يكون جوه [from, to] بالظبط، ومفيش تداخل بين دورتين
  const entry = '2026-01-15';
  const jan = core.cycleRange(entry, 2026, 1);
  const feb = core.cycleRange(entry, 2026, 2);
  assert.equal(storeDays(jan.from, jan.to) + 1, 31); // يناير 15 → فبراير 14 = 31 يوم
  assert.equal(core.addDaysISO(jan.to, 1), feb.from);
  assert.equal(storeDays(jan.from, feb.from), 31);
});
