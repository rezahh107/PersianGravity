import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

// Source-level guard tests; not a substitute for an observed WU008 run.
const names = {
  stage: 'Stage privacy-checked bounded evidence for upload',
  upload: 'Upload bounded runtime evidence only',
  readiness: 'Start disposable WordPress HTTP server',
};
function step(source, name) {
  const marker = `      - name: ${name}\n`;
  assert.equal(source.split(marker).length, 2, 'missing or duplicate step');
  return source.split(marker)[1].split(/\n(?:      - (?:name:|uses:)|  \w[^\n]*:\n)/, 1)[0];
}
function verify(source) {
  const stage = step(source, names.stage);
  const upload = step(source, names.upload);
  const readiness = step(source, names.readiness);
  assert.match(stage, /^        id: stage_evidence$/m);
  assert.match(stage, /^        if: always\(\)$/m, 'failure-evidence staging must still run');
  assert.match(upload, /^        if: \$\{\{ always\(\) && steps\.stage_evidence\.outcome == 'success' \}\}$/m, 'upload must depend on actual stage outcome');
  assert.doesNotMatch(stage, /^        continue-on-error:/m);
  assert.match(stage, /upload_dir=\/tmp\/wu008-upload\s*$/m);
  assert.match(upload, /^          path: \/tmp\/wu008-upload$/m);
  assert.match(readiness, /echo WU008_HTTP_READINESS_FAILED >&2\n          exit 1/);
  assert.doesNotMatch(readiness, /(?:cat|tail|head|sed|grep)\s+[^\n]*wu008-wp-server\.log/);
}
const workflow = readFileSync(process.env.WU008_TRANSFER_TEST_WORKFLOW || new URL('../../.github/workflows/wu008-real-integration.yml', import.meta.url), 'utf8');
test('current workflow preserves failure evidence but gates upload on staging success', () => verify(workflow));
for (const [label, from, to] of [
  ['old unconditional upload', "        if: ${{ always() && steps.stage_evidence.outcome == 'success' }}", '        if: always()'],
  ['conclusion rather than actual outcome', 'steps.stage_evidence.outcome', 'steps.stage_evidence.conclusion'],
  ['stage skipped after failure', '        id: stage_evidence\n        if: always()', '        id: stage_evidence\n        if: success()'],
  ['stage id missing', '        id: stage_evidence\n', ''],
  ['masked stage failure', '        id: stage_evidence\n', '        id: stage_evidence\n        continue-on-error: true\n'],
  ['unbound upload path', '          path: /tmp/wu008-upload', '          path: /tmp/other'],
  ['raw HTTP log on failure', 'echo WU008_HTTP_READINESS_FAILED >&2', 'cat /tmp/wu008-wp-server.log >&2'],
]) {
  test(`reject ${label}`, () => {
    assert.equal(workflow.split(from).length, 2, 'negative control mutation is not unique');
    assert.throws(() => verify(workflow.replace(from, to)));
  });
}
