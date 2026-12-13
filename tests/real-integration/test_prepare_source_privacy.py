import json, tempfile, unittest, os, stat
from pathlib import Path
from project_source_evidence import REFERENCE_KEYS,RESIDUAL_FLAGS,Rejected
from project_source_metadata import SCHEMA,PERKS_FIELDS,ENUMS
from prepare_source_privacy import (NAMES,PRODUCTS,project_available,filesystem_reader,
    save_private_receipt,read_regular)
H='1'*40;T='2'*40;P='3'*64
LOCKS={k:{'version':'1.2.3','sha256':str(i+1)*64} for i,k in enumerate(PRODUCTS)}
SECRET='SYNTHETIC_PRIVATE_UNTRANSFERABLE_XYZ'

def put(obj,path,value):
    parts=path.split('.')
    for k in parts[:-1]:obj=obj.setdefault(k,{})
    obj[parts[-1]]=value

def fixture():
    classifications={}
    for k in SCHEMA['source-discovery.json']:put(classifications,k,True)
    for k in ENUMS:put(classifications,k,'NOT_PROVEN')
    classifications['g008']['flow_inbox']['source_semantics_probe']={SECRET:SECRET}
    gv={}
    for k in SCHEMA['g008-gravityview-source-probe.json']:put(gv,k,True)
    versions=lambda ks:{k:LOCKS[k]['version'] for k in ks}
    hashes=lambda ks:{k:LOCKS[k]['sha256'] for k in ks}
    d={'schema_version':'1.7.0','evidence_class':'EXACT_INSTALLED_VENDOR_SOURCE_DISCOVERY','exact_persiangravity_commit':H,'exact_persiangravity_tree':T,'exact_persiangravity_package_sha256':P,'exact_versions':versions(REFERENCE_KEYS),'exact_package_sha256':hashes(REFERENCE_KEYS),'classifications':classifications,'references':{p:{n:[{'file':SECRET,'line':1,'operation':'apply_filters'}] for n in ns} for p,ns in REFERENCE_KEYS.items()}}
    r={'schema_version':'1.4.0','evidence_class':'G008_RESIDUAL_EXACT_SOURCE_PROBE','exact':{'version':LOCKS['gravityflow']['version'],'sha256':LOCKS['gravityflow']['sha256'],'gravityformsVersion':LOCKS['gravityforms']['version'],'gravityformsSha256':LOCKS['gravityforms']['sha256'],'pgr_sha':H},'source_contract':{p:{n:True for n in ns} for p,ns in RESIDUAL_FLAGS.items()},'method_sources':{SECRET:SECRET},'targets':{SECRET:SECRET}}
    g={'schema_version':'3.0.0','evidence_class':'G008_GRAVITYVIEW_METADATA_ONLY_SOURCE_PROBE','program':'G-008','product':'GravityView','exact_version':LOCKS['gravityview']['version'],'exact_package_sha256':LOCKS['gravityview']['sha256'],'exact_gravityforms_version':LOCKS['gravityforms']['version'],'exact_gravityforms_package_sha256':LOCKS['gravityforms']['sha256'],'exact_persiangravity_head':H,'source_contract':gv,'independent_fail_closed':{'date_created':True,'date_updated':False},'evidence_boundary':{'metadata_only':True,'raw_source_persisted':False},'provenance':{SECRET:SECRET}}
    names=('gravityperks','gpfileuploadpro','gpadvancedselect')
    p={'schema_version':'1.0.0','evidence_class':'G009_EXACT_INSTALLED_GRAVITY_PERKS_SOURCE_PROBE','exact_persiangravity_commit':H,'exact_versions':versions(names),'exact_package_sha256':hashes(names),'observations':{group:{'source_file':SECRET,**{k:1 for k in fields}} for group,fields in PERKS_FIELDS.items()},'licensed_source_exported':False}
    return {**{k:json.dumps(v).encode() for k,v in zip(NAMES,(d,r,g,p))},NAMES[-1]:f'GET /?secret={SECRET}\n'.encode()}

class StageTests(unittest.TestCase):
    def setUp(self):self.data=fixture()
    def project(self,reader=None,**kw):
        def read(k):
            if k not in self.data:raise FileNotFoundError(k)
            return self.data[k]
        return project_available(reader or read,**({'head':H,'tree':T,'pgr_sha':P,'locks':LOCKS,'run':'1234','attempt':'1'}|kw))
    def test_complete_source_is_not_transfer_admission(self):
        r=self.project();self.assertEqual(r['source_projection'],'COMPLETE');self.assertEqual(r['transfer_status'],'NOT_ADMITTED');self.assertEqual(r['qualification'],'NOT_CLAIMED');self.assertNotIn(SECRET,json.dumps(r));self.assertEqual(r['inputs'][NAMES[-1]]['metadata']['request_lines_with_query'],1)
    def test_each_missing_input_preserves_all_other_valid_projections(self):
        for name in NAMES:
            with self.subTest(name=name):
                original=self.data.pop(name);r=self.project();self.assertEqual(r['source_projection'],'INCOMPLETE');self.assertEqual(r['inputs'][name],{'status':'MISSING'});self.assertEqual(sum(v['status']=='PROJECTED' for v in r['inputs'].values()),4);self.data[name]=original
    def test_empty_input_set_not_success(self):
        self.data.clear();r=self.project();self.assertEqual(r['source_projection'],'INCOMPLETE');self.assertTrue(all(v['status']=='MISSING' for v in r['inputs'].values()))
    def test_invalid_source_retains_hash_and_independent_witnesses(self):
        self.data[NAMES[0]]=SECRET.encode();r=self.project();self.assertEqual(r['inputs'][NAMES[0]]['status'],'SCHEMA_REJECTED');self.assertIn('sha256',r['inputs'][NAMES[0]]);self.assertNotIn(SECRET,json.dumps(r));self.assertEqual(r['inputs'][NAMES[1]]['status'],'PROJECTED')
    def test_identity_mismatch_rejected(self):
        d=json.loads(self.data[NAMES[1]]);d['exact']['pgr_sha']='0'*40;self.data[NAMES[1]]=json.dumps(d).encode();self.assertEqual(self.project()['inputs'][NAMES[1]]['status'],'SCHEMA_REJECTED')
    def test_invalid_run_identity_rejects_before_any_reads(self):
        def read(_):self.fail('reader called before identity check')
        with self.assertRaises(Rejected):self.project(read,run=SECRET)
    def test_wrong_package_lock_rejects_before_reads(self):
        locks=dict(LOCKS);locks['gravityperks']={'version':SECRET,'sha256':'a'*64}
        with self.assertRaises(Rejected):self.project(lambda _:self.fail('unexpected read'),locks=locks)
    def test_false_observation_remains_false(self):
        r=self.project();self.assertIs(r['inputs'][NAMES[2]]['metadata']['independent_fail_closed']['date_updated'],False)
    def test_unrelated_file_never_read(self):
        seen=[]
        def read(k):seen.append(k);return self.data[k]
        self.data[SECRET]=SECRET.encode();self.project(read);self.assertEqual(tuple(seen),NAMES)
    def test_read_error_no_raw_details(self):
        def read(k):
            if k==NAMES[2]:raise OSError(SECRET)
            return self.data[k]
        r=self.project(read);self.assertEqual(r['inputs'][NAMES[2]],{'status':'READ_REJECTED'});self.assertNotIn(SECRET,json.dumps(r))
    def test_private_receipt_is_atomic_and_only_projection(self):
        with tempfile.TemporaryDirectory() as d:
            path=save_private_receipt(Path(d),self.project());self.assertEqual(path.parent.stat().st_mode&0o777,0o700);self.assertEqual(path.stat().st_mode&0o777,0o600);self.assertEqual(list(path.parent.iterdir()),[path]);self.assertEqual(json.loads(path.read_text()),self.project());self.assertNotIn(SECRET,path.read_text())
    def test_symlink_is_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);target=root/'target';target.write_bytes(self.data[NAMES[0]]);(root/NAMES[0]).symlink_to(target);r=self.project(filesystem_reader(root,root/'absent.log'));self.assertEqual(r['inputs'][NAMES[0]]['status'],'READ_REJECTED');self.assertEqual(target.read_bytes(),self.data[NAMES[0]])
    def test_fifo_rejected_without_blocking(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'fifo';os.mkfifo(path)
            with self.assertRaises(Rejected):read_regular(path)
    def test_fixed_filesystem_reader_keeps_originals(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            for k,v in self.data.items():(root/k).write_bytes(v)
            (root/'unknown').write_text(SECRET)
            r=self.project(filesystem_reader(root,root/NAMES[-1]));self.assertEqual(r,self.project());self.assertEqual({k:(root/k).read_bytes() for k in NAMES},self.data);self.assertEqual((root/'unknown').read_text(),SECRET)
if __name__=='__main__':unittest.main()
