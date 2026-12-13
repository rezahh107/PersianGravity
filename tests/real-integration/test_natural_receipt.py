"""Execute actual PHP observer with controlled host callbacks, never a site."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
import hashlib

HERE=Path(__file__).parent

class ObserverTests(unittest.TestCase):
    def run_case(self, scenario):
        with tempfile.TemporaryDirectory(prefix='pgr12-natural-receipt-') as name:
            d=Path(name)
            result=subprocess.run(['php',str(HERE/'test_natural_receipt.php'),scenario,str(d)],capture_output=True,timeout=10)
            self.assertEqual(result.returncode,0,result.stderr)
            self.assertEqual(result.stdout+result.stderr,b'')
            def read(n):
                f=d/n
                if not f.exists():return []
                self.assertEqual(f.stat().st_mode&0o077,0)
                return [json.loads(l) for l in f.read_text().splitlines()]
            return read('receipt.jsonl'),read('mail.jsonl')
    def test_positive(self):
        rows,mail=self.run_case('positive'); self.assertEqual(len(rows),1);r=rows[0]
        self.assertEqual(r['status'],'OBSERVED');self.assertTrue(all(r['checks'].values()))
        self.assertEqual(r['entry_id'],42);self.assertEqual(r['body_sha256'],hashlib.sha256(b'synthetic body').hexdigest());self.assertEqual(mail,[{'mail_attempts':0}])
        self.assertNotIn('output',r);self.assertNotIn('message',r)
    def test_unowned(self):self.assertEqual(self.run_case('unowned'),([],[]))
    def test_get(self):self.assertEqual(self.run_case('get'),([],[]))
    def test_record(self):
        r,m=self.run_case('record');self.assertEqual(r[0]['status'],'REJECTED');self.assertFalse(r[0]['checks']['record']);self.assertNotIn('entry_id',r[0])
    def test_wrong_entry(self):
        r,m=self.run_case('entry');self.assertEqual(r[0]['status'],'REJECTED');self.assertFalse(r[0]['checks']['entry']);self.assertNotIn('created',r[0])
    def test_page(self):
        r,m=self.run_case('page');self.assertEqual(r[0]['status'],'REJECTED');self.assertFalse(r[0]['checks']['page'])
    def test_duplicate(self):
        r,m=self.run_case('duplicate');self.assertEqual(len(r),2);self.assertEqual(len(m),1)
    def test_mail(self):
        r,m=self.run_case('mail');self.assertEqual(m,[{'mail_attempts':1}])
if __name__=='__main__':unittest.main()
