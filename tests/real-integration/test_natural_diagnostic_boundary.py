"""Static preflight of the isolated natural-receipt diagnostic lane.
Does not claim GitHub dispatch, licensed runtime, or full qualification.
"""
import os
import re
import shutil
import tempfile
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = '.github/workflows/wu008-real-integration.yml'
PARENT = 'd9dcb770724a8ef86b9f26b6547562c5c57dab06'
PARENT_WORKFLOW = '25f4e64f54adb3a281e46b375d6230909402ee5b'
BRANCH = 'test/pgr12-natural-equivalence-20261213'
TERMINAL = 'Retain diagnostic-only qualification boundary'
PROJECTION = 'Emit fixed-schema natural receipt diagnosis only'
PICKER = 'Diagnose natural G011 default Jalali Rich confirmation in Chromium'

PICKER_FILE = 'tests/real-integration/g011-native-picker.mjs'
SCOPE = frozenset((
    '.github/workflows/ci.yml', WORKFLOW, PICKER_FILE,
    'tests/real-integration/g011-natural-diagnostic-projection.mjs',
    'tests/real-integration/g011-natural-receipt.mjs',
    'tests/real-integration/g011-natural-request.mjs',
    'tests/real-integration/g011-natural-equivalence.mjs',
    'tests/real-integration/g011-natural-receipt.php',
    'tests/real-integration/g011-natural-receipt.test.mjs',
    'tests/real-integration/test_natural_diagnostic_boundary.py',
    'tests/real-integration/test_natural_receipt.php',
    'tests/real-integration/test_natural_receipt.py',
))
EARLY_PREFLIGHT = "umask 077\nprivate_log=\"$(mktemp \"$RUNNER_TEMP/pgr12-natural-preflight.XXXXXX\")\"\nif ! PGR12_NATURAL_DIAGNOSTIC=1 python3 -m unittest discover -s tests/real-integration -p test_natural_diagnostic_boundary.py -v >\"$private_log\" 2>&1; then\n  echo PGR12_NATURAL_PREFLIGHT_FAILED >&2\n  exit 1\nfi\necho PGR12_NATURAL_PREFLIGHT_PASS\n"

def identity(parents, workflow_blob, paths):
    if parents != [PARENT] or workflow_blob != PARENT_WORKFLOW:
        raise AssertionError('baseline identity')
    if set(paths) != SCOPE:
        raise AssertionError('diagnostic scope drift')


def picker_admission(file, event, ref, mode):
    env = {'PATH': os.environ['PATH'], 'GITHUB_EVENT_NAME': event,
           'GITHUB_REF': ref, 'PGR12_NATURAL_DIAGNOSTIC': mode}
    result = subprocess.run(
        ['node', str(file), '--natural-guard-preflight'], cwd=ROOT,
        env=env, text=True, capture_output=True, timeout=15)
    return (result.returncode, result.stdout.strip(), result.stderr.strip())


ADMITTED = (0, 'PGR12_NATURAL_GUARD_PASS', '')
REJECTED = (1, '', 'PGR12_NATURAL_EVENT')


def check_picker_contract(file, event, ref):
    if picker_admission(file, event, ref, '1') != ADMITTED:
        raise AssertionError('picker admission mismatch')


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True).rstrip('\n')


def split_steps(source):
    parts = re.split(r'^      - name: (.+)\n', source, flags=re.M)
    return parts[0], list(zip(parts[1::2], parts[2::2]))


def shell(block):
    marker = '        run: |\n'
    if marker not in block:
        return None
    lines = block.split(marker, 1)[1].splitlines()
    result = []
    tail = False
    for line in lines:
        if line.strip() and not line.startswith('          '):
            tail = True
        if tail:
            if line.strip() and not line.startswith('      #'):
                raise AssertionError('unexpected content after run block')
        else:
            result.append(line[10:] if line.startswith('          ') else '')
    return '\n'.join(result).strip('\n')+'\n'


def boundary(source, original):
    header, steps = split_steps(source)
    old_header, old_steps = split_steps(original)
    if '\non:\n  workflow_dispatch:\n\npermissions:\n  contents: read\n' not in header:
        raise AssertionError('manual-only read-only trigger')
    guard = "    if: ${{ github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/" + BRANCH + "' }}\n"
    if header.count(guard) != 1 or 'pull_request:' in header:
        raise AssertionError('exact diagnostic job guard')
    if any(x in source for x in ('upload-artifact', 'download-artifact', 'publish-admin-ui-evidence:', 'contents: write', 'git push ', 'continue-on-error:')):
        raise AssertionError('external transfer or masked error')
    if source.count('\n  real-integration:\n') != 1 or re.findall(r'^  [\w-]+:\s*$', source.split('\njobs:\n', 1)[1], re.M) != ['  real-integration:']:
        raise AssertionError('additional jobs')
    before = [name for name, _ in old_steps]
    cut = before.index('Qualify native G011 picker save and consumption in Chromium')
    if [name for name, _ in steps] != before[:cut]+[PICKER, PROJECTION, TERMINAL]:
        raise AssertionError('step inventory')
    if header.split('    runs-on:', 1)[1] != old_header.split('    runs-on:', 1)[1]:
        raise AssertionError('runtime/package authority drift')
    for i, ((name, block), (_, old_block)) in enumerate(zip(steps[:cut], old_steps[:cut]), 1):
        now, old = shell(block), shell(old_block)
        if i == 1:
            if 'fetch-depth: 2' not in block or 'persist-credentials: false' not in block:
                raise AssertionError('exact checkout')
        elif i == 2:
            if now != old + EARLY_PREFLIGHT:
                raise AssertionError('initial identity, mask or early preflight drift')
        elif old is None:
            if block.strip() != old_block.strip():
                raise AssertionError('action drift')
        else:
            if 'private_log="$(mktemp "$RUNNER_TEMP/pgr12-natural-step-' not in now or not now.rstrip().endswith(') >"$private_log" 2>&1'):
                raise AssertionError('private shell capture')
            core = now.split('\n(\n', 1)[1].rsplit('\n) >"$private_log" 2>&1', 1)[0].strip('\n')+'\n'
            if name == 'Validate harness and repository invariants':
                if PARENT not in core or PARENT_WORKFLOW not in core or 'node --test "$full_check/tests/real-integration/admin-ui-evidence-publish-gate.test.mjs"' not in core or 'test_natural_diagnostic_boundary.py' in core:
                    raise AssertionError('baseline checks absent or duplicated preflight')
                start = '          ' # retained only for visual alignment of YAML
                a = 'node --test tests/real-integration/admin-ui-evidence-publish-gate.test.mjs\nnode --test tests/real-integration/wu008-transfer-boundary.test.mjs\n'
                if old.count(a) != 1:
                    raise AssertionError('original test anchors')
                begin = core.index('# Run full-lane contract checks against the exact preserved parent.')
                end = core.index('node --test tests/js/flow-workflow-info-persian-digits.test.js', begin)
                if core[:begin]+a+core[end:] != old:
                    raise AssertionError('unrelated invariant drift')
            elif core != old:
                raise AssertionError('unrelated command drift: '+name)
    pick, projection, terminal = [block for _, block in steps[-3:]]
    if "PGR12_NATURAL_DIAGNOSTIC: '1'" not in pick or 'node tests/real-integration/g011-native-picker.mjs >"$private_log" 2>&1' not in pick or 'test "$picker_exit" = 1' not in pick:
        raise AssertionError('diagnostic command')
    if projection.strip() != 'if: always()\n        shell: bash\n        run: node tests/real-integration/g011-natural-diagnostic-projection.mjs':
        raise AssertionError('bounded projection')
    if '        if: always()\n' not in terminal or shell(terminal) != 'echo PGR12_NATURAL_DIAGNOSTIC_NOT_FULL_QUALIFICATION >&2\nexit 1\n':
        raise AssertionError('terminal must fail')


class DiagnosticBoundaryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        identity(git('rev-list', '--parents', '-n', '1', 'HEAD').split()[1:],
                 git('rev-parse', PARENT+':'+WORKFLOW),
                 git('diff', '--name-only', '--no-renames', PARENT, 'HEAD').splitlines())
        if git('rev-parse', 'HEAD:.github/workflows/ci.yml') != 'a5bbac3ac53f66edcf1b975f5d72b5ba331ed569':
            raise AssertionError('preserved CI parent and test contract')
        cls.source = (ROOT/WORKFLOW).read_text()
        cls.original = git('show', PARENT+':'+WORKFLOW)+'\n'

    def test_exact_workflow_boundary(self):
        boundary(self.source, self.original)


    def test_exact_picker_entrypoint_and_cross_component_contract(self):
        boundary(self.source, self.original)
        ref = 'refs/heads/' + BRANCH
        picker = ROOT/PICKER_FILE
        check_picker_contract(picker, 'workflow_dispatch', ref)
        if os.environ.get('PGR12_NATURAL_DIAGNOSTIC') == '1':
            check_picker_contract(picker, os.environ.get('GITHUB_EVENT_NAME', ''),
                                  os.environ.get('GITHUB_REF', ''))
        for event, candidate in (
            ('workflow_dispatch', 'refs/heads/main'),
            ('workflow_dispatch', 'refs/heads/test/pgr12-natural-diagnostic-20261213'),
            ('workflow_dispatch', 'refs/heads/test/pgr12-natural-diagnostic-v2-20261213'),
            ('workflow_dispatch', 'refs/heads/test/pgr12-natural-diagnostic-v3-20261213'),
            ('workflow_dispatch', 'refs/heads/test/pgr12-natural-diagnostic-v3-r2-20261213'),
            ('workflow_dispatch', 'refs/heads/test/pgr12-natural-stage-localization-20261213'),
            ('workflow_dispatch', 'refs/heads/test/pgr12-natural-attribution-20261213'),
            ('push', ref), ('pull_request', ref), ('', ref), ('workflow_dispatch', ''),
        ):
            with self.subTest(event=event, ref=candidate):
                self.assertEqual(picker_admission(picker, event, candidate, '1'), REJECTED)
        self.assertEqual(picker_admission(picker, 'push', 'refs/heads/main', '0'), ADMITTED)

    def test_reject_stale_picker_even_with_matching_workflow_and_boundary(self):
        boundary(self.source, self.original)
        ref = 'refs/heads/' + BRANCH
        original = (ROOT/PICKER_FILE).read_text()
        self.assertEqual(original.count(ref), 1)
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            for name in ('g011-picker-observations.mjs', 'g011-picker-evidence-contract.mjs',
                         'g011-natural-receipt.mjs', 'g011-natural-request.mjs', 'g011-natural-equivalence.mjs'):
                shutil.copyfile((ROOT/PICKER_FILE).parent/name, directory/name)
            picker = directory/'g011-native-picker.mjs'
            for stale in ('test/pgr12-natural-diagnostic-20261213',
                          'test/pgr12-natural-diagnostic-v2-20261213',
                          'test/pgr12-natural-diagnostic-v3-20261213',
                          'test/pgr12-natural-diagnostic-v3-r2-20261213',
                          'test/pgr12-natural-stage-localization-20261213',
                          'test/pgr12-natural-attribution-20261213'):
                with self.subTest(stale=stale):
                    picker.write_text(original.replace(ref, 'refs/heads/'+stale))
                    self.assertEqual(picker_admission(picker, 'workflow_dispatch', ref, '1'), REJECTED)
                    with self.assertRaises(AssertionError):
                        check_picker_contract(picker, 'workflow_dispatch', ref)

    def test_attribution_observer_entrypoint_wiring(self):
        picker = (ROOT/PICKER_FILE).read_text()
        self.assertIn("const naturalUrl=new URL(fixture.pages.ordinary.url);", picker)
        self.assertIn("phpLiteral(naturalUrl.pathname+naturalUrl.search)", picker)
        self.assertIn("['receipt.jsonl','mail.jsonl','stages.jsonl','requests.jsonl','representations.jsonl'].includes(n)", picker)
        receipt = (ROOT/PICKER_FILE).parent/'g011-natural-receipt.mjs'
        self.assertIn("from './g011-natural-request.mjs'", receipt.read_text())
        self.assertIn("requestRows:requestRows(),posted,contentType", receipt.read_text())

    def test_equivalence_observation_and_projection_wiring(self):
        directory = (ROOT/PICKER_FILE).parent
        receipt = (directory/'g011-natural-receipt.mjs').read_text()
        observer = (directory/'g011-natural-receipt.php').read_text()
        projection = (directory/'g011-natural-diagnostic-projection.mjs').read_text()
        self.assertIn("readRows(path.join(directory,'representations.jsonl'),100000)", receipt)
        self.assertIn("runEquivalenceBrowserControls(browser)", receipt)
        self.assertIn("page.evaluate(liveConfirmationWitness,{id,value,httpBody:body.toString('utf8')})", receipt)
        self.assertIn("evaluateEquivalence({rows:representationRows(),stageRows:stageRecords", receipt)
        self.assertIn("'content_b64' => base64_encode( $output )", observer)
        self.assertIn("projectEquivalence(n.equivalence,stage_diagnostic,stageAdmitted)", projection)
        self.assertIn("qualification:'NOT_PROVEN'", projection)
        self.assertNotIn('content_b64', projection)

    def test_reject_wrong_parent_workflow_and_scope(self):
        identity([PARENT], PARENT_WORKFLOW, SCOPE)
        for parents, blob, paths in (
            (['0'*40], PARENT_WORKFLOW, SCOPE),
            ([PARENT, '0'*40], PARENT_WORKFLOW, SCOPE),
            ([PARENT], '0'*40, SCOPE),
            ([PARENT], PARENT_WORKFLOW, SCOPE | {'unexpected.txt'}),
            ([PARENT], PARENT_WORKFLOW, SCOPE - {PICKER_FILE}),
        ):
            with self.subTest(parents=parents, blob=blob, paths=len(paths)):
                with self.assertRaises(AssertionError):
                    identity(parents, blob, paths)

    def test_reject_missing_early_preflight(self):
        with self.assertRaises(AssertionError):
            boundary(self.source.replace('echo PGR12_NATURAL_PREFLIGHT_PASS',
                                         'echo unexpected'), self.original)

    def test_all_multiline_shell_syntax(self):
        _, steps = split_steps(self.source)
        count = 0
        for name, block in steps:
            script = shell(block)
            if script is None:
                continue
            script = re.sub(r'\$\{\{[^\n]*?\}\}', 'TEST_EXPRESSION', script)
            result = subprocess.run(['bash','-n'], input=script, text=True, capture_output=True)
            self.assertEqual(result.returncode, 0, name+': '+result.stderr)
            count += 1
        self.assertEqual(count, 24)

    def test_reject_transfer(self):
        with self.assertRaises(AssertionError):
            boundary(self.source+'\n      # upload-artifact\n', self.original)

    def test_reject_other_branch(self):
        with self.assertRaises(AssertionError):
            boundary(self.source.replace('refs/heads/'+BRANCH, 'refs/heads/main'), self.original)

    def test_reject_full_green(self):
        with self.assertRaises(AssertionError):
            boundary(self.source.replace('echo PGR12_NATURAL_DIAGNOSTIC_NOT_FULL_QUALIFICATION >&2\n          exit 1','echo unexpected\n          exit 0'), self.original)

    def test_reject_raw_log(self):
        with self.assertRaises(AssertionError):
            boundary(self.source.replace(') >"$private_log" 2>&1', ')'), self.original)

if __name__ == '__main__':
    unittest.main()
