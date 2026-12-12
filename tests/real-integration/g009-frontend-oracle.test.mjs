import assert from 'node:assert/strict';
import test from 'node:test';
import { g009FrontendState } from './g009-frontend-oracle.mjs';

// Synthetic independent observations: positive and adversarial oracle checks,
// not browser or licensed-host qualification.
function g009FrontendFixture(profile = 'rtl') {
  const viewport = { width: 390, height: 844 };
  const rect = { left: 20, right: 370, top: 100, bottom: 200, width: 350, height: 100 };
  const geometry = () => ({ rect: { ...rect }, viewport: { ...viewport } });
  return {
    viewport,
    doc: { htmlDirAttribute: profile === 'rtl' ? 'rtl' : null, htmlDirection: profile,
      bodyDirection: profile, lang: profile === 'rtl' ? 'fa-IR' : 'en-US', scrollWidth: 390, clientWidth: 390 },
    form: { ...geometry(), direction: profile },
    input: { ...geometry(), id: 'input_42_1' },
    submit: { ...geometry(), id: 'gform_submit_button_42' },
    focusBefore: { id: 'input_42_1', matches: true },
    focusAfter: { id: 'gform_submit_button_42', matches: true },
    typedValue: 'شناسه ID-1234 user@example.invalid',
  };
}

test('G009 frontend accepts complete RTL and LTR observations', () => {
  for (const profile of ['rtl', 'ltr']) assert.equal(g009FrontendState(g009FrontendFixture(profile), 42, profile), 'NATIVE_PASS');
});

for (const [name, mutate] of [
  ['missing Persian', o => { o.typedValue = 'ID-1234 user@example.invalid'; }],
  ['changed Persian', o => { o.typedValue = 'شماره ID-1234 user@example.invalid'; }],
  ['reordered tokens', o => { o.typedValue = 'شناسه user@example.invalid ID-1234'; }],
  ['extra text', o => { o.typedValue += ' extra'; }],
  ['wrong initial focus', o => { o.focusBefore.id = 'other'; }],
  ['focus unchanged', o => { o.focusAfter.id = 'input_42_1'; }],
  ['wrong focus destination', o => { o.focusAfter.id = 'other'; }],
  ['mismatched focus node', o => { o.focusAfter.matches = false; }],
  ['wrong submit identity', o => { o.submit.id = 'gform_submit_button_99'; }],
  ['zero form height', o => { o.form.rect.height = 0; o.form.rect.bottom = o.form.rect.top; }],
  ['zero input width', o => { o.input.rect.width = 0; o.input.rect.right = o.input.rect.left; }],
  ['submit below viewport', o => { o.submit.rect.top = 900; o.submit.rect.bottom = 1000; }],
  ['horizontal overflow', o => { o.form.rect.right = 401; }],
  ['missing observation', o => { delete o.submit; }],
  ['wrong document direction', o => { o.doc.bodyDirection = 'ltr'; }],
]) {
  test(`G009 frontend rejects ${name}`, () => {
    const observed = g009FrontendFixture();
    mutate(observed);
    assert.equal(g009FrontendState(observed, 42, 'rtl'), 'NOT_PROVEN');
  });
}
