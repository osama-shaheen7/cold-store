'use strict';
/* البيانات التجريبية لازم تفضل صالحة مع منطق النسخة الحالية:
   تدقيق سليم، مفيش رصيد سالب، وفواتيرها بتتحسب. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const core = require('../src/logic.js');

const state = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'demo', 'coldstore-demo-state.json'), 'utf8'));

test('البيانات التجريبية سليمة البنية ومفيهاش رصيد سالب', () => {
  assert.equal(core.auditState(state), null);
  assert.equal(core.validate(state), null);
  assert.equal(state.companies.length, 12);
  assert.equal(state.cons.length, 20);
});

test('فواتير البيانات التجريبية بتتحسب وحتى تاريخ = تاريخ الفاتورة', () => {
  let total = 0;
  for (const c of state.companies) {
    const inv = core.invoiceData(state, c.id, 2026, 12);
    assert.equal(inv.until, inv.date);
    assert.ok(inv.amount >= inv.due); /* الإجمالي = المستحق + تعتيق، فمبيقلش عنه */
    total += inv.amount;
  }
  assert.ok(total > 0);
});
