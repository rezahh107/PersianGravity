import { isDeepStrictEqual } from 'node:util';

// Read-back evidence for the owned disposable v2 Registry, not a count of save calls.
function requireState(ok, code) {
  if (!ok) throw Error(`SCANNER_SAVE_STATE_${code}`);
}
const validIncarnation = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const validDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
function profiles(snapshot) {
  requireState(snapshot && isDeepStrictEqual(Object.keys(snapshot).sort(), ['profiles', 'schema_version']) &&
    snapshot.schema_version === 2 && Array.isArray(snapshot.profiles), 'REGISTRY_SCHEMA');
  const rows = snapshot.profiles;
  requireState(rows.every(p => p && typeof p.id === 'string' && /^[a-z][a-z0-9_]*$/.test(p.id) &&
    typeof p.label === 'string' && p.kind === 'custom' && p.read_only === false &&
    validIncarnation(p.incarnation_id) && Number.isSafeInteger(p.revision) && p.revision >= 1 &&
    Array.isArray(p.outputs) && p.outputs.length > 0), 'PROFILE_SHAPE');
  requireState(new Set(rows.map(p => p.id)).size === rows.length, 'DUPLICATE_ID');
  return rows;
}
function mapping(before, after) {
  requireState(validDigest(before) && before === after, 'GF_MAPPING');
}
export function correctedCreateState(before, after, expected, gfBefore, gfAfter) {
  const old = profiles(before), next = profiles(after);
  mapping(gfBefore, gfAfter);
  requireState(!old.some(p => p.id === expected.id) && next.length === old.length + 1, 'CREATE_COUNT');
  requireState(isDeepStrictEqual(next.slice(0, -1), old), 'CREATE_SIBLINGS');
  const p = next.at(-1);
  requireState(p.id === expected.id && p.label === expected.label && p.revision === 1 &&
    !old.some(sibling => sibling.incarnation_id === p.incarnation_id), 'CREATE_IDENTITY');
  // Fixed defaults of the untouched native Create fixture, not derived from stored state.
  const desired = { id: expected.id, label: expected.label, enabled: true, kind: 'custom', read_only: false,
    parser: { type: 'segments_v1', separator: 'newline', trim: true, normalize_digits: true },
    outputs: [{ key: expected.outputKey, label: expected.outputLabel, required: true }],
    incarnation_id: p.incarnation_id, revision: 1 };
  requireState(isDeepStrictEqual(p, desired), 'CREATE_CONTENT');
  return { before_count: old.length, after_count: next.length, revision: p.revision,
    target_id: p.id, new_incarnation: true, unchanged_siblings: true, gf_mapping_unchanged: true };
}
export function correctedEditState(before, after, expected, gfBefore, gfAfter) {
  const old = profiles(before), next = profiles(after);
  mapping(gfBefore, gfAfter);
  const index = old.findIndex(p => p.id === expected.id);
  requireState(index >= 0 && next.length === old.length && next[index]?.id === expected.id, 'EDIT_COUNT_ID');
  const p = old[index];
  requireState(p.outputs[0]?.key === expected.outputKey && Number.isSafeInteger(p.revision + 1), 'EDIT_BASELINE');
  const desired = { ...p, label: expected.label, revision: p.revision + 1,
    outputs: p.outputs.map((output, i) => i === 0 ? { ...output, label: expected.outputLabel } : output) };
  requireState(isDeepStrictEqual(next[index], desired), 'EDIT_TARGET');
  requireState(next.every((row, i) => i === index || isDeepStrictEqual(row, old[i])), 'EDIT_SIBLINGS');
  return { before_count: old.length, after_count: next.length, revision_before: p.revision,
    revision: next[index].revision, target_id: p.id, incarnation_preserved: true,
    unchanged_siblings: true, gf_mapping_unchanged: true };
}
