// Independent expected values are the baseline fixture values, never rowData.
const columns = { date_created: 'created', last_updated: 'updated', due_date: 'due' };

export function inboxRenderedCellFailures(entries, cells, mode) {
  const base = [], due = [];
  const reject = (column, reason) => (column === 'due_date' ? due : base).push(reason);
  if (!Array.isArray(entries) || !entries.length || !Array.isArray(cells) || !['enabled', 'disabled'].includes(mode)) {
    return { base: ['Missing rendered Inbox observation contract'], due: ['Missing rendered Inbox observation contract'] };
  }
  const suffix = mode === 'enabled' ? 'jalali' : 'native';
  const expected = new Map();
  for (const entry of entries) {
    for (const [column, field] of Object.entries(columns)) {
      const id = Number(entry?.id), value = entry?.[`expected_${field}_${suffix}`];
      const key = `${id}:${column}`;
      if (!Number.isSafeInteger(id) || id <= 0 || typeof value !== 'string' || !value || expected.has(key)) {
        reject(column, 'Invalid or duplicate baseline Inbox cell identity');
        continue;
      }
      expected.set(key, { column, value });
    }
  }
  const observed = new Map();
  for (const cell of cells) {
    const key = `${cell?.entry_id}:${cell?.column_id}`;
    if (!expected.has(key) || !Number.isSafeInteger(cell?.entry_id)) {
      base.push('Unexpected rendered Inbox cell identity');
      due.push('Unexpected rendered Inbox cell identity');
      continue;
    }
    if (!observed.has(key)) observed.set(key, []);
    observed.get(key).push(cell);
  }
  for (const [key, { column, value }] of expected) {
    const matches = observed.get(key) ?? [];
    if (matches.length !== 1 || matches[0].count !== 1 || matches[0].visible !== true || matches[0].text !== value) {
      reject(column, `${mode} rendered Inbox cell ${key} missing, duplicated, hidden or text mismatch`);
    }
  }
  return { base, due };
}
