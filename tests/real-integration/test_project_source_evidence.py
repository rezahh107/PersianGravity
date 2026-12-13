import json,unittest,copy
from project_source_evidence import project,Rejected,REFERENCE_KEYS,RESIDUAL_FLAGS

H='a'*40;T='b'*40;P='c'*64
LOCKS={k:{'version':'1.2.3','sha256':str(i+1)*64} for i,k in enumerate(REFERENCE_KEYS)}
SECRET='SYNTHETIC_PRIVATE_SENTINEL_XYZ'
class ProjectionTests(unittest.TestCase):
    def setUp(self):
        self.a={'schema_version':'1.7.0','evidence_class':'EXACT_INSTALLED_VENDOR_SOURCE_DISCOVERY','exact_persiangravity_commit':H,'exact_persiangravity_tree':T,'exact_persiangravity_package_sha256':P,'exact_versions':{k:v['version'] for k,v in LOCKS.items()},'exact_package_sha256':{k:v['sha256'] for k,v in LOCKS.items()},'classifications':{'sample':SECRET},'references':{p:{n:[{'file':SECRET,'line':1,'operation':'apply_filters'}] for n in ns} for p,ns in REFERENCE_KEYS.items()}}
        self.b={'schema_version':'1.4.0','evidence_class':'G008_RESIDUAL_EXACT_SOURCE_PROBE','exact':{'version':LOCKS['gravityflow']['version'],'sha256':LOCKS['gravityflow']['sha256'],'gravityformsVersion':LOCKS['gravityforms']['version'],'gravityformsSha256':LOCKS['gravityforms']['sha256'],'pgr_sha':H},'source_contract':{p:{n:True for n in ns} for p,ns in RESIDUAL_FLAGS.items()},'method_sources':{'source':SECRET},'targets':{'window':[{'line':1,'text':SECRET}]}}
        self.log=f'GET /?value={SECRET}\n'.encode()
    def run_project(self,raw=None):return project(raw if raw is not None else json.dumps(self.a).encode(),json.dumps(self.b).encode(),self.log,H,T,P,LOCKS)
    def test_allowed_projection_and_no_raw(self):
        r=self.run_project();self.assertNotIn(SECRET,json.dumps(r));self.assertEqual(r['http']['request_lines_with_query'],1);self.assertEqual(r['qualification'],'NOT_CLAIMED');self.assertEqual(r['discovery']['reference_counts']['gravityforms']['gform_admin']['operations']['apply_filters'],1)
    def test_false_contract_is_preserved(self):
        self.b['source_contract']['print']['reuses_entry_detail_grid']=False
        self.assertIs(self.run_project()['residual']['source_contract']['print']['reuses_entry_detail_grid'],False)
    def test_zero_reference_is_preserved(self):
        self.a['references']['gravityforms']['gform_admin']=[]
        self.assertEqual(self.run_project()['discovery']['reference_counts']['gravityforms']['gform_admin']['count'],0)
    def test_unexpected_report_key(self):
        self.a[SECRET]=SECRET
        with self.assertRaisesRegex(Rejected,'DISCOVERY_SCHEMA'):self.run_project()
    def test_unexpected_reference_needle(self):
        self.a['references']['gravityforms'][SECRET]=[]
        with self.assertRaisesRegex(Rejected,'REFERENCE_INVENTORY'):self.run_project()
    def test_operation_not_enum(self):
        self.a['references']['gravityforms']['gform_admin'][0]['operation']=SECRET
        with self.assertRaisesRegex(Rejected,'REFERENCE_SHAPE'):self.run_project()
    def test_wrong_head(self):
        self.a['exact_persiangravity_commit']='0'*40
        with self.assertRaisesRegex(Rejected,'DISCOVERY_IDENTITY'):self.run_project()
    def test_wrong_vendor_identity(self):
        self.b['exact']['sha256']='0'*64
        with self.assertRaisesRegex(Rejected,'RESIDUAL_IDENTITY'):self.run_project()
    def test_untyped_contract_flag(self):
        self.b['source_contract']['print']['reuses_entry_detail_grid']=1
        with self.assertRaisesRegex(Rejected,'CONTRACT_SHAPE'):self.run_project()
    def test_unexpected_contract_key(self):
        self.b['source_contract']['print'][SECRET]=True
        with self.assertRaisesRegex(Rejected,'CONTRACT_SHAPE'):self.run_project()
    def test_missing_contract_key(self):
        del self.b['source_contract']['print']['reuses_entry_detail_grid']
        with self.assertRaisesRegex(Rejected,'CONTRACT_SHAPE'):self.run_project()
    def test_duplicate_json_key(self):
        with self.assertRaisesRegex(Rejected,'DUPLICATE_KEY'):self.run_project(b'{"a":1,"a":2}')
    def test_invalid_json_does_not_echo(self):
        with self.assertRaisesRegex(Rejected,'INVALID_JSON') as cm:self.run_project(SECRET.encode())
        self.assertNotIn(SECRET,str(cm.exception))
    def test_reference_extra_payload_rejected(self):
        self.a['references']['gravityforms']['gform_admin'][0]['text']=SECRET
        with self.assertRaisesRegex(Rejected,'REFERENCE_SHAPE'):self.run_project()
    def test_deterministic(self):self.assertEqual(self.run_project(),self.run_project())
if __name__=='__main__':unittest.main()
