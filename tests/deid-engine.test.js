'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Deid = require('../src/engine.js');

test('render replaces a selected span and preserves surrounding text', () => {
  const source = '姓名：虛構測試者；電話：0912345678';
  const spans = [{ s: 3, e: 8, rep: '【已遮蔽】', id: 'fixture-name' }];
  assert.equal(Deid.render(source, spans, () => true), '姓名：【已遮蔽】；電話：0912345678');
});

test('render leaves disabled spans unchanged', () => {
  const source = '機構：虛構測試機構';
  const spans = [{ s: 3, e: 9, rep: '【已遮蔽】', id: 'fixture-org' }];
  assert.equal(Deid.render(source, spans, () => false), source);
});

test('render can redact multiple independent spans', () => {
  const source = '姓名虛構甲電話0912345678';
  const spans = [
    { s: 2, e: 5, rep: '【已遮蔽】', id: 'name' },
    { s: 7, e: 17, rep: '【已遮蔽】', id: 'phone' }
  ];
  const output = Deid.render(source, spans, () => true);
  assert.equal(output, '姓名【已遮蔽】電話【已遮蔽】');
  assert.equal(output.includes('虛構甲'), false);
  assert.equal(output.includes('0912345678'), false);
});

test('date parser recognizes a Taiwan-style date', () => {
  assert.ok(Deid.parseDate('2026/12/28'));
  assert.ok(Deid.parseDate('民國115年12月28日'));
});

test('age band helper returns a band for a valid birth date and reference date', () => {
  const birth = new Date(Date.UTC(1959, 5, 1));
  const reference = new Date(Date.UTC(2026, 11, 28));
  assert.equal(Deid.ageBand(birth, reference, 5), '【65–69歲】');
});

test('resolve overrides legacy aliases, date bands, and custom replacement text', () => {
  const source = '姓名：虛構測試者；日期：2026/12/28';
  const spans = [
    { s: 3, e: 8, rep: '個案A', id: 'legacy-name' },
    { s: 12, e: 22, rep: '2026年12月', id: 'legacy-date' }
  ];
  const resolved = Deid.resolve(source, spans, () => true);
  assert.deepEqual(resolved.map(x => x.rep), ['【已遮蔽】', '【已遮蔽】']);
  assert.equal(Deid.render(source, spans, () => true), '姓名：【已遮蔽】；日期：【已遮蔽】');
});

test('resolve leaves a disabled entity untouched', () => {
  const source = '姓名：虛構測試者';
  const spans = [{ s: 3, e: 8, rep: '個案A', id: 'legacy-name' }];
  assert.equal(Deid.render(source, spans, () => false), source);
});

test('organization names across health, education, government and corporate sectors are detected and masked', () => {
  const fixtures = [
    '轉介至虛構安心醫院。',
    '就讀虛構明德大學。',
    '服務單位為虛構市政府。',
    '任職於虛構照護股份有限公司。',
    '由虛構仁愛基金會協助。'
  ];
  for (const source of fixtures) {
    const result = Deid.analyze([source], { refDate: new Date(2026, 11, 28) });
    const orgSpans = result.spans[0].filter(sp => sp.id.startsWith('org:'));
    assert.ok(orgSpans.length > 0, 'organization should be detected in: ' + source);
    assert.equal(Deid.render(source, orgSpans, () => true).includes('虛構'), false);
    assert.ok(orgSpans.every(sp => sp.rep === '【已遮蔽】'));
  }
});

test('English organization names are detected and directly masked', () => {
  const fixtures = [
    'Referred to Evergreen Hospital.',
    'Support provided by Kind Hands Foundation.',
    'The client visited Bright Future Clinic.'
  ];
  for (const source of fixtures) {
    const result = Deid.analyze([source], { refDate: new Date(2026, 11, 28) });
    const orgSpans = result.spans[0].filter(sp => sp.id.startsWith('org:'));
    assert.ok(orgSpans.length > 0, 'English organization should be detected in: ' + source);
    const output = Deid.render(source, orgSpans, () => true);
    assert.equal(output.includes('Evergreen Hospital') || output.includes('Kind Hands Foundation') || output.includes('Bright Future Clinic'), false);
    assert.ok(orgSpans.every(sp => sp.rep === '【已遮蔽】'));
  }
});

test('organization abbreviations with organization-type suffixes are detected', () => {
  const fixtures = [
    'Referral to ABC Hospital.',
    'Follow-up at NCKU Medical Center.',
    'Support from XYZ Foundation.',
    '服務轉介至ABC醫院。',
    '由XYZ基金會提供協助。'
  ];
  for (const source of fixtures) {
    const result = Deid.analyze([source], { refDate: new Date(2026, 11, 28) });
    const orgSpans = result.spans[0].filter(sp => sp.id.startsWith('org:'));
    assert.ok(orgSpans.length > 0, 'abbreviated organization should be detected in: ' + source);
    assert.ok(orgSpans.every(sp => sp.rep === '【已遮蔽】'));
  }
});

test('Chinese and English affiliated-unit names are detected and masked', () => {
  const fixtures = [
    '轉介至虛構大學附設醫院。',
    '服務由虛構醫院附設日照中心提供。',
    'Transferred to Evergreen University Hospital.',
    'Care arranged by Bright Foundation Nursing Home.'
  ];
  for (const source of fixtures) {
    const result = Deid.analyze([source], { refDate: new Date(2026, 11, 28) });
    const orgSpans = result.spans[0].filter(sp => sp.id.startsWith('org:'));
    assert.ok(orgSpans.length > 0, 'affiliated unit should be detected in: ' + source);
    const output = Deid.render(source, orgSpans, () => true);
    assert.equal(output.includes('虛構大學附設醫院') || output.includes('虛構醫院附設日照中心') || output.includes('Evergreen University Hospital') || output.includes('Bright Foundation Nursing Home'), false);
  }
});

test('organization detection works in table-cell and header/footer text segments', () => {
  const segments = [
    '機構名稱',
    '虛構安心醫院',
    '頁首：虛構明德大學',
    '頁尾：虛構仁愛基金會'
  ];
  const result = Deid.analyze(segments, { refDate: new Date(2026, 11, 28) });
  const expected = ['虛構安心醫院', '虛構明德大學', '虛構仁愛基金會'];
  for (const word of expected) {
    const found = result.spans.some((list, i) =>
      list.some(sp => segments[i].slice(sp.s, sp.e).includes(word) && sp.id.startsWith('org:'))
    );
    assert.ok(found, 'organization should be detected in independent document segment: ' + word);
  }
});

test('ordinary place names without organization suffix are not classified as organizations', () => {
  const fixtures = ['高雄市左營區', '臺南市中西區', '前往美麗島站'];
  for (const source of fixtures) {
    const result = Deid.analyze([source], { refDate: new Date(2026, 11, 28) });
    const orgSpans = result.spans[0].filter(sp => sp.id.startsWith('org:'));
    assert.equal(orgSpans.length, 0, 'ordinary place should not become an organization: ' + source);
  }
});

test('organization variants in separate segments are independently masked', () => {
  const segments = [
    '虛構安心醫院',
    '安心醫院',
    'Evergreen Hospital',
    'Evergreen Hosp.'
  ];
  const result = Deid.analyze(segments, { refDate: new Date(2026, 11, 28) });
  for (let i = 0; i < segments.length; i++) {
    const orgSpans = result.spans[i].filter(sp => sp.id.startsWith('org:'));
    if (i === 3) continue; // abbreviated suffix without a supported organization suffix must not be assumed
    assert.ok(orgSpans.length > 0, 'supported organization variant should be detected: ' + segments[i]);
    assert.ok(orgSpans.every(sp => sp.rep === '【已遮蔽】'));
  }
});

test('organization spans stay within their original segment boundaries', () => {
  const segments = ['轉介至虛構安心醫院', '下一欄：服務日期'];
  const result = Deid.analyze(segments, { refDate: new Date(2026, 11, 28) });
  for (let i = 0; i < result.spans.length; i++) {
    for (const span of result.spans[i]) {
      assert.ok(span.s >= 0 && span.e <= segments[i].length);
      assert.equal(segments[i].slice(span.s, span.e).includes('下一欄'), false);
    }
  }
});
