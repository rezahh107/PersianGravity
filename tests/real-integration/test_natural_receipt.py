"""Execute actual PHP observer with controlled host callbacks, never a site."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
import hashlib
import os
import socket
import time
import http.client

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
class StageObserverTests(unittest.TestCase):
    """Real loopback POST into controlled callbacks; no WordPress/GF runtime claim."""
    def run_stage(self, scenario, requests=1):
        with tempfile.TemporaryDirectory(prefix='pgr12-natural-receipt-') as name:
            d=Path(name)
            with socket.socket() as sock:
                sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
            env=dict(os.environ,PGR12_TEST_SCENARIO=scenario,PGR12_TEST_DIRECTORY=str(d))
            server=subprocess.Popen(['php','-S',f'127.0.0.1:{port}',str(HERE/'test_natural_receipt.php')],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
            try:
                for _ in range(100):
                    if server.poll() is not None: self.fail('local PHP server stopped')
                    try:
                        with socket.create_connection(('127.0.0.1',port),timeout=.1):pass
                        break
                    except OSError:time.sleep(.02)
                else:self.fail('local PHP server not ready')
                submitted=b'input_1=ordinary&input_2=03%2F20%2F2026&input_4=03%2F23%2F2026'
                for _ in range(requests):
                    connection=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
                    try:
                        connection.request('POST','/',body=submitted,headers={'Content-Type':'application/x-www-form-urlencoded'})
                        response=connection.getresponse();self.assertEqual(response.status,200)
                        body=response.read().decode('utf-8')
                    finally:connection.close()
                expected="<div id='gform_confirmation_wrapper_21'><div id='gform_confirmation_message_21'>synthetic</div></div>"
                if scenario in ('shortcode_changed','content_changed','http_changed'):expected=expected.replace('synthetic','different')
                self.assertEqual(body,expected,'observer must preserve actual returned bytes')
                def read(n):
                    f=d/n
                    if not f.exists():return []
                    self.assertEqual(f.stat().st_mode&0o077,0)
                    return [json.loads(l) for l in f.read_text().splitlines()]
                rows=read('stages.jsonl');receipts=read('receipt.jsonl');mail=read('mail.jsonl')
                self.assertEqual(len(receipts),requests);self.assertEqual(len(mail),requests)
                self.assertTrue(all(r['status']=='OBSERVED' for r in receipts))
                self.assertTrue(all(m=={'mail_attempts':0} for m in mail))
                digest=hashlib.sha256(submitted).hexdigest()
                self.assertTrue(all(r['request_sha256']==digest for r in rows))
                self.assertTrue(all('output' not in r and 'body' not in r for r in rows))
                data={'stageRows':rows,'receipt':receipts[0],'body':body,'requestHash':digest,'requestCount':requests,'requestMatched':True,'stageBaseline':True,'checks':dict.fromkeys(['receipt','identity','state','mail','http'],True)}
                script="""import fs from 'node:fs'; import {localizeNaturalStages} from './g011-natural-receipt.mjs';const data=JSON.parse(fs.readFileSync(0,'utf8'));data.body=Buffer.from(data.body);console.log(JSON.stringify(localizeNaturalStages(data)));"""
                result=subprocess.run(['node','--input-type=module','-e',script],cwd=HERE,input=json.dumps(data),text=True,capture_output=True,timeout=10)
                self.assertEqual(result.returncode,0,result.stderr)
                return json.loads(result.stdout),rows
            finally:
                server.terminate()
                try:server.communicate(timeout=5)
                except subprocess.TimeoutExpired:server.kill();server.communicate()
    def test_exact_callbacks_and_request_identity(self):
        d,r=self.run_stage('positive');self.assertEqual(d['status'],'ALL_OBSERVED_EXACT');self.assertEqual(d['attribution'],'VERIFIED');self.assertEqual([x['sequence'] for x in r],[1,2,3]);self.assertEqual(len({x['request_token'] for x in r}),1)
    def test_real_differences_and_recovery(self):
        for scenario,first,final in [('shortcode_changed','SHORTCODE_RETURN','HASH_MISMATCH'),('content_changed','CONTENT_RETURN','HASH_MISMATCH'),('http_changed','HTTP_RESPONSE','HASH_MISMATCH'),('restored','SHORTCODE_RETURN','EXACT_MATCH')]:
            with self.subTest(scenario=scenario):
                d,_=self.run_stage(scenario);self.assertEqual(d['status'],'FIRST_OBSERVED_NONEXACT');self.assertEqual(d['first'],first);self.assertEqual(d['final'],final)
    def test_wrong_context_order_duplicate_and_missing(self):
        for scenario,gap in [('wrong_form','STAGE_ATTRIBUTION_INVALID'),('nested_content','STAGE_ATTRIBUTION_INVALID'),('wrong_order','STAGE_ORDER_INVALID'),('duplicate_stage','STAGE_COUNT_INVALID'),('missing_stage','STAGE_COUNT_INVALID')]:
            with self.subTest(scenario=scenario):
                d,_=self.run_stage(scenario);self.assertEqual(d['status'],'NOT_PROVEN');self.assertEqual(d['gap'],gap)
    def test_two_identical_requests_are_not_one_observation(self):
        d,r=self.run_stage('positive',requests=2);self.assertEqual(d['status'],'NOT_PROVEN');self.assertEqual(d['gap'],'REQUEST_NOT_PROVEN');self.assertEqual(len(r),6);self.assertEqual(len({x['request_token'] for x in r}),2)

if __name__=='__main__':unittest.main()
