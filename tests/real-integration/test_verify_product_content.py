import hashlib,json,stat,subprocess,tempfile,unittest,zipfile,warnings
from pathlib import Path
from verify_product_content import ROOT,verify,Rejected

def git(repo,*args):return subprocess.check_output(['git','-C',str(repo),*args],stderr=subprocess.DEVNULL).decode().strip()

class ProductContentTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        d=Path(self.tmp.name);self.repo=d/'repo';self.repo.mkdir();git(self.repo,'init','-q')
        self.source={'persian-gravityforms.php':b'<?php // synthetic\n','uninstall.php':b'<?php\n','readme.txt':b'Stable tag: 4.10.0\n','admin/view.php':b'<?php // admin\n','assets/example.js':b'// synthetic\n','includes/core.php':b'<?php // core\n','languages/translation.mo':b'\x00\x01\xff','languages/providers/vendor/translation.mo':b'\x02\x00'}
        for p,data in (self.source|{'languages/providers/vendor/source/private.txt':b'SYNTHETIC_UNPACKAGED','tests/dev.txt':b'dev only'}).items():
            f=self.repo/p;f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(data)
        git(self.repo,'add','.');git(self.repo,'-c','user.name=Synthetic','-c','user.email=test@example.invalid','commit','-qm','fixture')
        self.head=git(self.repo,'rev-parse','HEAD');self.tree=git(self.repo,'rev-parse','HEAD^{tree}')
        self.files=self.source|{'release-manifest.json':json.dumps({'schema_version':1,'plugin':ROOT,'version':'4.10.0','source_commit':self.head,'source_tree':self.tree}).encode()}
        self.zip=d/'package.zip';self.installed=d/'installed';self.installed.mkdir()
        self.pack();self.install()
    def pack(self):
        with zipfile.ZipFile(self.zip,'w') as z:
            for k,v in self.files.items():z.writestr(ROOT+'/'+k,v)
    def install(self):
        for k,v in self.files.items():
            f=self.installed/k;f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(v)
    def run_verify(self,**kwargs):
        args=dict(repo=self.repo,zip_path=self.zip,installed=self.installed,head=self.head,tree=self.tree,version='4.10.0',expected_zip_sha=hashlib.sha256(self.zip.read_bytes()).hexdigest());args.update(kwargs);return verify(**args)
    def test_exact_package_and_install(self):
        r=self.run_verify();self.assertEqual(r['source_file_count'],8);self.assertEqual(len(r['files']),9);self.assertNotIn('private.txt',json.dumps(r));self.assertEqual(r['runtime_qualification'],'NOT_CLAIMED')
    def test_modified_product_valid_manifest_and_new_digest(self):
        self.files['includes/core.php']=b'<?php // changed\n';self.pack();self.install()
        with self.assertRaisesRegex(Rejected,'ZIP_SOURCE_CONTENT'):self.run_verify()
    def test_untracked_packaged_file(self):
        self.files['admin/untracked.php']=b'<?php\n';self.pack();self.install()
        with self.assertRaisesRegex(Rejected,'ZIP_FILE_SET'):self.run_verify()
    def test_missing_product_file(self):
        del self.files['includes/core.php'];self.pack()
        with self.assertRaisesRegex(Rejected,'ZIP_FILE_SET'):self.run_verify()
    def test_excluded_source_file(self):
        self.files['languages/providers/vendor/source/private.txt']=b'SYNTHETIC';self.pack()
        with self.assertRaisesRegex(Rejected,'ZIP_FILE_SET'):self.run_verify()
    def test_manifest_wrong_tree(self):
        m=json.loads(self.files['release-manifest.json']);m['source_tree']='0'*40;self.files['release-manifest.json']=json.dumps(m).encode();self.pack()
        with self.assertRaisesRegex(Rejected,'GENERATED_MANIFEST'):self.run_verify()
    def test_manifest_wrong_schema_type(self):
        m=json.loads(self.files['release-manifest.json']);m['schema_version']=True;self.files['release-manifest.json']=json.dumps(m).encode();self.pack()
        with self.assertRaisesRegex(Rejected,'GENERATED_MANIFEST'):self.run_verify()
    def test_manifest_not_object(self):
        self.files['release-manifest.json']=b'[]';self.pack()
        with self.assertRaisesRegex(Rejected,'GENERATED_MANIFEST'):self.run_verify()
    def test_nonregular_zip_member(self):
        entry=zipfile.ZipInfo(ROOT+'/assets/nonregular');entry.create_system=3;entry.external_attr=(stat.S_IFIFO|0o644)<<16
        with zipfile.ZipFile(self.zip,'a') as z:z.writestr(entry,b'')
        with self.assertRaisesRegex(Rejected,'ZIP_PATH_KIND'):self.run_verify()
    def test_wrong_checkout_head(self):
        with self.assertRaisesRegex(Rejected,'CHECKOUT_HEAD'):self.run_verify(head='0'*40)
    def test_wrong_checkout_tree(self):
        with self.assertRaisesRegex(Rejected,'CHECKOUT_TREE'):self.run_verify(tree='0'*40)
    def test_wrong_zip_digest(self):
        with self.assertRaisesRegex(Rejected,'ZIP_DIGEST'):self.run_verify(expected_zip_sha='0'*64)
    def test_changed_install(self):
        (self.installed/'assets/example.js').write_bytes(b'// different\n')
        with self.assertRaisesRegex(Rejected,'INSTALL_CONTENT'):self.run_verify()
    def test_missing_install_file(self):
        (self.installed/'assets/example.js').unlink()
        with self.assertRaisesRegex(Rejected,'INSTALL_FILE_SET'):self.run_verify()
    def test_extra_install_file(self):
        (self.installed/'assets/extra.js').write_bytes(b'// extra\n')
        with self.assertRaisesRegex(Rejected,'INSTALL_FILE_SET'):self.run_verify()
    def test_installed_symlink(self):
        (self.installed/'assets/example.js').unlink();(self.installed/'assets/example.js').symlink_to(self.repo/'assets/example.js')
        with self.assertRaisesRegex(Rejected,'INSTALL_SYMLINK'):self.run_verify()
    def test_duplicate_zip_member(self):
        with warnings.catch_warnings():
            warnings.simplefilter('ignore');
            with zipfile.ZipFile(self.zip,'a') as z:z.writestr(ROOT+'/assets/example.js',self.files['assets/example.js'])
        with self.assertRaisesRegex(Rejected,'ZIP_DUPLICATE'):self.run_verify()
    def test_wrong_zip_path(self):
        with zipfile.ZipFile(self.zip,'a') as z:z.writestr(ROOT+'/../elsewhere.txt',b'synthetic')
        with self.assertRaisesRegex(Rejected,'ZIP_PATH_KIND'):self.run_verify()
    def test_dirty_worktree_does_not_change_immutable_oracle(self):
        (self.repo/'includes/core.php').write_bytes(b'<?php // dirty\n');self.assertEqual(self.run_verify()['status'],'PASS')

if __name__=='__main__':unittest.main()
