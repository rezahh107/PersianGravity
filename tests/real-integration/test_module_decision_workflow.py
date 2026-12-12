import json,os,subprocess,tempfile,unittest
from pathlib import Path
HERE=Path(__file__).parent
TOKEN='a'*32

class WorkflowTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup);self.d=Path(tmp.name)
        self.wp=self.d/'wp';self.wp.mkdir();self.guard=self.wp/'wp-content/mu-plugins/pgr-wu008-cancel-header-flush.php';self.guard.parent.mkdir(parents=True)
        self.private=self.d/'runner';self.private.mkdir(mode=0o700);self.state=self.d/'state.json'
        self.baseline={'forms':[{'id':1,'title':'Unrelated synthetic form','fields':[{'type':'text'}],'active':True,'trash':False}],'entries':[],'next_id':2,'options':{'WPLANG':'fa_IR'},'modules':{'iranian_currency':True,'national_id':True},'faults':{}}
        self.write(self.baseline)
        self.bin=self.d/'bin';self.bin.mkdir();node=self.bin/'node';node.write_text('#!/bin/bash\nif [[ "$1" = *summary.mjs ]]; then echo SUMMARY_EXECUTED; exit 0; fi\nexit "${TEST_BROWSER_STATUS:-0}"\n');node.chmod(0o755)
        self.env=dict(os.environ,WU008_WP_PATH=str(self.wp),WU008_WP_CLI=str(HERE/'wpcli-stub.php'),RUNNER_TEMP=str(self.private),TEST_STATE_FILE=str(self.state),PATH=str(self.bin)+':'+os.environ['PATH'])
    def write(self,s):self.state.write_text(json.dumps(s))
    def read(self):return json.loads(self.state.read_text())
    def fault(self,**f):s=self.read();s['faults']=f;self.write(s)
    def flush(self,phase,token=TOKEN):return subprocess.run(['php',str(HERE/'module-decision-fixture-stub.php'),str(HERE/'module-disable-cancel-early-flush.php')],env=dict(self.env,PGR_CANCEL_FLUSH_PHASE=phase,PGR_DECISION_FIXTURE_TOKEN=token),capture_output=True,text=True,timeout=10)
    def run_block(self,**env):
        # Substitute only the hardcoded host path in the isolated synthetic test.
        original=(HERE/'module-decision-lifecycle.sh').read_text()
        guard='== /tmp/wu008-wordpress'
        self.assertEqual(original.count(guard),1)
        return subprocess.run(['bash','-c',original.replace(guard,'== "$TEST_WP"')],env=dict(self.env,TEST_WP=str(self.wp),**env),capture_output=True,text=True,timeout=20)
    def test_exact_script_rejects_non_disposable_host(self):
        r=subprocess.run(['bash',str(HERE/'module-decision-lifecycle.sh')],env=self.env,capture_output=True,text=True,timeout=5)
        self.assertNotEqual(r.returncode,0);self.assertEqual(self.read(),self.baseline);self.assertFalse(self.guard.exists())
    def assert_restored(self):self.assertEqual(self.read()['forms'],self.baseline['forms']);self.assertEqual(self.read()['modules'],self.baseline['modules']);self.assertEqual(self.read()['options'],self.baseline['options']);self.assertFalse(self.guard.exists())
    def test_guard_lifecycle_and_valid_php(self):
        self.assertEqual(self.flush('install').returncode,0);self.assertEqual(subprocess.run(['php','-l',str(self.guard)],capture_output=True).returncode,0);self.assertEqual(self.flush('remove').returncode,0);self.assertFalse(self.guard.exists());self.assertEqual(self.flush('remove').returncode,0)
    def test_wrong_owner_keeps_file(self):
        self.assertEqual(self.flush('install').returncode,0);data=self.guard.read_bytes();self.assertNotEqual(self.flush('remove','b'*32).returncode,0);self.assertEqual(self.guard.read_bytes(),data)
    def test_changed_guard_kept(self):
        self.assertEqual(self.flush('install').returncode,0);self.guard.write_text('SYNTHETIC_CHANGED');self.assertNotEqual(self.flush('remove').returncode,0);self.assertEqual(self.guard.read_text(),'SYNTHETIC_CHANGED')
    def test_preexisting_guard_not_overwritten(self):
        self.guard.write_text('SYNTHETIC_PREEXISTING');self.assertNotEqual(self.flush('install').returncode,0);self.assertNotEqual(self.flush('remove').returncode,0);self.assertEqual(self.guard.read_text(),'SYNTHETIC_PREEXISTING')
    def test_workflow_normal(self):
        r=self.run_block();self.assertEqual(r.returncode,0,r.stderr);self.assertIn('SUMMARY_EXECUTED',r.stdout);self.assertIn('FRESH_READBACK',r.stdout);self.assert_restored()
    def test_workflow_partial_setup_lost_response(self):
        self.fault(lost_response=True);r=self.run_block();self.assertNotEqual(r.returncode,0);self.assertNotIn('SUMMARY_EXECUTED',r.stdout);self.assertIn('FRESH_READBACK',r.stdout);self.assert_restored()
    def test_workflow_setup_failure_before_write(self):
        self.fault(before_add=True);r=self.run_block();self.assertNotEqual(r.returncode,0);self.assertNotIn('SUMMARY_EXECUTED',r.stdout);self.assert_restored()
    def test_workflow_guard_install_collision_keeps_foreign_file(self):
        self.guard.write_text('SYNTHETIC_PREEXISTING');r=self.run_block();self.assertNotEqual(r.returncode,0);self.assertIn('CLEANUP_INCOMPLETE',r.stderr);self.assertEqual(self.read()['forms'],self.baseline['forms']);self.assertEqual(self.guard.read_text(),'SYNTHETIC_PREEXISTING');self.assertNotIn('SUMMARY_EXECUTED',r.stdout)
    def test_workflow_browser_failure_preserves_exit_code_and_cleans(self):
        r=self.run_block(TEST_BROWSER_STATUS='7');self.assertEqual(r.returncode,7);self.assertNotIn('SUMMARY_EXECUTED',r.stdout);self.assert_restored()
    def test_workflow_cleanup_failure_is_visible(self):
        self.fault(delete=True);r=self.run_block(TEST_BROWSER_STATUS='7');self.assertNotEqual(r.returncode,0);self.assertIn('CLEANUP_INCOMPLETE',r.stderr);self.assertNotIn('SUMMARY_EXECUTED',r.stdout);self.assertFalse(self.guard.exists());self.assertEqual(len(self.read()['forms']),2)
if __name__=='__main__':unittest.main()
