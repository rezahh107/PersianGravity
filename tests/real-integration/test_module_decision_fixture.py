import json, os, subprocess, tempfile, unittest
from pathlib import Path

HERE=Path(__file__).parent
TOKEN='a'*32
TITLE='WU008 synthetic module decision '+TOKEN

class FixtureTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.dir=Path(tmp.name);self.wp=self.dir/'wp';self.wp.mkdir();self.private=self.dir/'private';self.private.mkdir(mode=0o700)
        self.state=self.dir/'state.json'
        self.base={'forms':[{'id':1,'title':'Unrelated synthetic form','fields':[{'type':'text'}],'active':True,'trash':False}], 'entries':[], 'next_id':2, 'options':{'WPLANG':'fa_IR'}, 'modules':{'iranian_currency':True,'national_id':True}, 'faults':{}}
        self.write(self.base)
    def write(self,x):self.state.write_text(json.dumps(x))
    def read(self):return json.loads(self.state.read_text())
    def run_phase(self,phase,token=TOKEN):
        env=dict(os.environ,WU008_WP_PATH=str(self.wp),WU008_ARTIFACT_DIR=str(self.private),PGR_DECISION_PRIVATE_DIR=str(self.private),PGR_DECISION_FIXTURE_TOKEN=token,PGR_DECISION_FIXTURE_PHASE=phase,TEST_STATE_FILE=str(self.state))
        return subprocess.run(['php',str(HERE/'module-decision-fixture-stub.php'),str(HERE/'module-disable-decision-fixture.php')],env=env,capture_output=True,text=True,timeout=10)
    def fault(self,**f):s=self.read();s['faults']=f;self.write(s)
    def assert_ok(self,phase):self.assertEqual(self.run_phase(phase).returncode,0,phase)
    def assert_rejected(self,phase):self.assertNotEqual(self.run_phase(phase).returncode,0,phase)
    def assert_no_owned(self):self.assertEqual(self.read()['forms'],self.base['forms'])
    def test_normal_setup_release_cleanup_fresh_verify(self):
        self.assert_ok('setup');self.assertEqual(len(self.read()['forms']),2);self.assertEqual((self.private/'ownership.json').stat().st_mode&0o777,0o600)
        self.assert_ok('release');self.assert_no_owned();s=self.read();s['modules']['national_id']=False;s['options']['WPLANG']='en_US';self.write(s)
        self.assert_ok('cleanup');self.assert_ok('verify');self.assertEqual(self.read()['modules'],self.base['modules']);self.assertEqual(self.read()['options'],self.base['options'])
    def test_lost_response_recovered(self):
        self.fault(lost_response=True);self.assert_rejected('setup');self.assertTrue((self.private/'ownership.json').exists());self.assertEqual(len(self.read()['forms']),2);self.fault();self.assert_ok('cleanup');self.assert_ok('verify');self.assert_no_owned()
    def test_failed_add_without_creation(self):
        self.fault(before_add=True);self.assert_rejected('setup');self.assert_ok('cleanup');self.assert_ok('verify');self.assert_no_owned()
    def test_failed_inspection_after_creation(self):
        self.fault(inspect=True);self.assert_rejected('setup');self.assert_ok('cleanup');self.assert_ok('verify');self.assert_no_owned()
    def test_preexisting_matching_title_is_not_owned(self):
        s=self.read();s['forms'].append({'id':7,'title':TITLE,'fields':[],'active':True,'trash':False});self.write(s);self.assert_rejected('setup');self.assert_rejected('cleanup');self.assertEqual(self.read(),s)
    def test_wrong_token_retains_form(self):
        self.assert_ok('setup');s=self.read();self.assertNotEqual(self.run_phase('cleanup',token='b'*32).returncode,0);self.assertEqual(self.read(),s)
    def test_ambiguous_owned_identity_is_not_deleted(self):
        self.assert_ok('setup');s=self.read();s['forms'].append({'id':7,'title':TITLE,'fields':[],'active':False,'trash':True});self.write(s);self.assert_rejected('cleanup');self.assertEqual(self.read()['forms'],s['forms'])
    def test_unexpected_entry_is_not_deleted(self):
        self.assert_ok('setup');s=self.read();s['entries']=[{'form_id':2,'status':'trash'}];self.write(s);self.assert_rejected('cleanup');self.assertEqual(self.read()['forms'],s['forms']);self.assertEqual(self.read()['entries'],s['entries'])
    def test_unknown_entry_state_retains_form(self):
        self.assert_ok('setup');self.fault(entries_read=True);self.assert_rejected('cleanup');self.assertEqual(len(self.read()['forms']),2)
    def test_delete_failure_not_promoted_and_independent_state_restored(self):
        self.assert_ok('setup');s=self.read();s['modules']['national_id']=False;s['options']['WPLANG']='en_US';self.write(s);self.fault(delete=True);self.assert_rejected('cleanup');self.assertEqual(len(self.read()['forms']),2);self.assertEqual(self.read()['options'],self.base['options']);self.assertEqual(self.read()['modules'],self.base['modules']);self.assert_rejected('verify')
    def test_module_restore_failure_not_promoted(self):
        self.assert_ok('setup');s=self.read();s['modules']['national_id']=False;self.write(s);self.fault(restore_module=True);self.assert_rejected('cleanup');self.assert_rejected('verify');self.assert_no_owned()
    def test_absent_locale_restored(self):
        s=self.read();s['options']={};self.write(s);self.assert_ok('setup');s=self.read();s['options']['WPLANG']='en_US';self.write(s);self.assert_ok('cleanup');self.assert_ok('verify');self.assertEqual(self.read()['options'],{})
    def test_missing_journal_with_no_owned_write(self):self.assert_ok('cleanup');self.assert_ok('verify');self.assert_no_owned()
    def test_fresh_verify_does_not_restore_state(self):
        self.assert_ok('setup');self.assert_ok('cleanup');s=self.read();s['options']['WPLANG']='en_US';self.write(s);self.assert_rejected('verify');self.assertEqual(self.read(),s)
    def test_preexisting_journal_not_overwritten(self):
        p=self.private/'ownership.json';p.write_text('synthetic sentinel');self.assert_rejected('setup');self.assertEqual(p.read_text(),'synthetic sentinel');self.assert_no_owned()

if __name__=='__main__':unittest.main()
