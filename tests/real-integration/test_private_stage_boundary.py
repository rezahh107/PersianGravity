"""Exercise the exact staged shell body on a private synthetic directory.
This tests containment while admission is incomplete, not licensed WU008.
"""
import os, subprocess, tempfile, textwrap, unittest
from pathlib import Path
HERE=Path(__file__).parent
START='      - name: Stage privacy-checked bounded evidence for upload\n'
END='      - name: Upload bounded runtime evidence only\n'


def stage_body():
    # The local unit test may use a byte-identical extracted shell block.
    if 'WU008_PRIVATE_STAGE_TEST_BLOCK' in os.environ:
        return Path(os.environ['WU008_PRIVATE_STAGE_TEST_BLOCK']).read_text()
    workflow=(HERE.parent.parent/'.github/workflows/wu008-real-integration.yml').read_text()
    if workflow.count(START)!=1 or workflow.count(END)!=1:raise AssertionError('step identity')
    step=workflow.split(START)[1].split(END)[0]
    if step.count('        run: |\n')!=1:raise AssertionError('shell body identity')
    return textwrap.dedent(step.split('        run: |\n')[1])


class StageBoundaryTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory();self.addCleanup(temp.cleanup);self.d=Path(temp.name)
        self.raw=self.d/'raw';self.raw.mkdir();self.runner=self.d/'runner';self.runner.mkdir()
        self.upload=self.d/'upload';self.bin=self.d/'bin';self.bin.mkdir()
        self.gv=self.raw/'g008-gravityview-source-probe.json';self.gv.write_text('SYNTHETIC_GV_PRIVATE')
        (self.raw/'other-private.log').write_text('SYNTHETIC_RAW_NEVER_COPY')
        for name,content in {'python3':'#!/bin/bash\necho WU008_SYNTHETIC_SOURCE\nexit "${SOURCE_STATUS:-0}"\n','node':'#!/bin/bash\necho SYNTHETIC_PRIVATE_GV_DIAGNOSTIC\nexit "${GV_STATUS:-0}"\n'}.items():
            p=self.bin/name;p.write_text(content);p.chmod(0o755)
        self.env=dict(os.environ,PATH=str(self.bin)+':'+os.environ['PATH'],WU008_ARTIFACT_DIR=str(self.raw),RUNNER_TEMP=str(self.runner),TEST_UPLOAD=str(self.upload))
        self.body=stage_body();self.assertEqual(self.body.count('upload_dir=/tmp/wu008-upload'),1)
    def run_stage(self,**kwargs):
        # Substitute only the output path; no writes to the actual WU008 root.
        return subprocess.run(['bash','-c',self.body.replace('upload_dir=/tmp/wu008-upload','upload_dir="$TEST_UPLOAD"')],env=dict(self.env,**kwargs),capture_output=True,text=True,timeout=10)
    def assert_hold(self,r):
        self.assertNotEqual(r.returncode,0);self.assertFalse(self.upload.exists());self.assertIn('WU008_TRANSFER_HOLD_INCOMPLETE_ADMISSION',r.stderr);self.assertNotIn('SYNTHETIC_PRIVATE_GV_DIAGNOSTIC',r.stdout+r.stderr);self.assertEqual((self.raw/'other-private.log').read_text(),'SYNTHETIC_RAW_NEVER_COPY')
    def test_complete_source_and_gv_still_hold_unadmitted_transfer(self):
        r=self.run_stage();self.assert_hold(r);self.assertIn('WU008_PRIVATE_SOURCE_EXIT=0',r.stdout);self.assertIn('WU008_ORIGINAL_GV_PRIVACY_PASS',r.stdout);self.assertEqual(len(list(self.runner.iterdir())),1)
    def test_source_failure_keeps_independent_gv_check(self):
        r=self.run_stage(SOURCE_STATUS='2');self.assert_hold(r);self.assertIn('WU008_PRIVATE_SOURCE_EXIT=2',r.stdout);self.assertIn('WU008_ORIGINAL_GV_PRIVACY_PASS',r.stdout)
    def test_gv_failure_is_not_promoted(self):
        r=self.run_stage(GV_STATUS='7');self.assert_hold(r);self.assertIn('WU008_ORIGINAL_GV_PRIVACY_FAIL',r.stderr);self.assertNotIn('WU008_ORIGINAL_GV_PRIVACY_PASS',r.stdout)
    def test_gv_missing_is_not_run(self):
        self.gv.unlink();r=self.run_stage();self.assert_hold(r);self.assertIn('WU008_ORIGINAL_GV_PRIVACY_NOT_RUN',r.stdout);self.assertEqual(list(self.runner.iterdir()),[])
    def test_stale_destination_is_not_reused_or_removed(self):
        self.upload.mkdir();p=self.upload/'keep';p.write_text('owned by other stage');r=self.run_stage();self.assertNotEqual(r.returncode,0);self.assertIn('WU008_TRANSFER_STALE_DESTINATION',r.stderr);self.assertNotIn('WU008_SYNTHETIC_SOURCE',r.stdout);self.assertEqual(p.read_text(),'owned by other stage')
    def test_linked_destination_is_not_touched(self):
        self.upload.symlink_to(self.raw);r=self.run_stage();self.assertNotEqual(r.returncode,0);self.assertIn('WU008_TRANSFER_STALE_DESTINATION',r.stderr);self.assertTrue(self.upload.is_symlink());self.assertEqual(self.gv.read_text(),'SYNTHETIC_GV_PRIVATE')
if __name__=='__main__':unittest.main()
