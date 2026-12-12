import assert from 'node:assert/strict';
import test from 'node:test';
import { inboxRenderedCellFailures } from './g008-inbox-cell-oracle.mjs';

const entries = [
  { id: 21, expected_created_jalali: '۱۴۰۵/۰۱/۰۱، ۰۱:۴۵', expected_updated_jalali: '۱۴۰۵/۰۱/۰۲، ۰۲:۰۰', expected_due_jalali: '-', expected_created_native: 'native A', expected_updated_native: 'native B', expected_due_native: '-' },
  { id: 22, expected_created_jalali: '۱۴۰۴/۱۲/۲۷، ۲۳:۳۰', expected_updated_jalali: '۱۴۰۴/۱۲/۲۸، ۰۴:۳۰', expected_due_jalali: '۱۴۰۹/۰۱/۰۱، ۰۱:۴۵', expected_created_native: 'native C', expected_updated_native: 'native D', expected_due_native: 'native E' },
];
const rows = [
  [21, 'date_created', '۱۴۰۵/۰۱/۰۱، ۰۱:۴۵', 'native A'], [21, 'last_updated', '۱۴۰۵/۰۱/۰۲، ۰۲:۰۰', 'native B'], [21, 'due_date', '-', '-'],
  [22, 'date_created', '۱۴۰۴/۱۲/۲۷، ۲۳:۳۰', 'native C'], [22, 'last_updated', '۱۴۰۴/۱۲/۲۸، ۰۴:۳۰', 'native D'], [22, 'due_date', '۱۴۰۹/۰۱/۰۱، ۰۱:۴۵', 'native E'],
];
const cells = mode => rows.map(([entry_id, column_id, jalali, native]) => ({ entry_id, column_id, text: mode === 'enabled' ? jalali : native, count: 1, visible: true }));
const passes = result => result.base.length === 0 && result.due.length === 0;

test('Inbox actual cell oracle accepts both modes independently of rowData', () => {
  for (const mode of ['enabled', 'disabled']) assert.equal(passes(inboxRenderedCellFailures(entries, cells(mode), mode)), true);
});
for (const [label, mutate, group] of [
  ['wrong text despite correct rowData', c => { c[0].text = 'wrong'; c[0].rowData = entries[0]; }, 'base'],
  ['swapped entry text', c => { [c[0].text, c[3].text] = [c[3].text, c[0].text]; }, 'base'],
  ['swapped column text', c => { [c[0].text, c[1].text] = [c[1].text, c[0].text]; }, 'base'],
  ['hidden cell', c => { c[0].visible = false; }, 'base'],
  ['duplicate cell', c => { c.push({ ...c[0] }); }, 'base'],
  ['wrong row id', c => { c[0].entry_id = 99; }, 'base'],
  ['unredacted unexpected cell identity', c => { c[0].column_id = 'other'; }, 'base'],
  ['native text in Jalali mode', c => { c[0].text = 'native A'; }, 'base'],
  ['missing due cell', c => { c.splice(2, 1); }, 'due'],
  ['incorrect due sentinel', c => { c[2].text = 'native E'; }, 'due'],
  ['multiple matching due elements', c => { c[2].count = 2; }, 'due'],
]) {
  test(`Inbox oracle rejects ${label}`, () => {
    const observed = cells('enabled'); mutate(observed);
    assert.ok(inboxRenderedCellFailures(entries, observed, 'enabled')[group].length > 0);
  });
}
