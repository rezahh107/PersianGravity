"""Exercise the actual wait script with owned, synthetic loopback servers.
No WordPress, network outside loopback, or external mutations.
"""
import os
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

HERE = Path(__file__).parent
SERVER = r'''
from http.server import BaseHTTPRequestHandler, HTTPServer
import sys, time
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        mode = sys.argv[1]
        if mode == 'slow': time.sleep(20)
        status = 200 if mode in ('ok', 'slow') else (503 if mode == 'fail' else (503 if time.monotonic() - started < 1.1 else 200))
        self.send_response(status); self.end_headers()
        try: self.wfile.write(b'synthetic')
        except (BrokenPipeError, ConnectionResetError): pass
    def log_message(self, *args): pass
server = HTTPServer(('127.0.0.1', 0), Handler)
started = time.monotonic()
print(server.server_address[1], flush=True)
server.serve_forever()
'''

class ReadinessTests(unittest.TestCase):
    def start_server(self, mode):
        p = subprocess.Popen([sys.executable, '-u', '-c', SERVER, mode], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        def stop():
            if p.poll() is None:
                p.terminate()
                try: p.wait(timeout=2)
                except subprocess.TimeoutExpired: p.kill(); p.wait()
            p.stdout.close()
        self.addCleanup(stop)
        port = int(p.stdout.readline())
        return p, f'http://127.0.0.1:{port}'
    def wait(self, pid, url, seconds):
        start = time.monotonic()
        result = subprocess.run(['bash', str(HERE/'wait-wu008-http.sh'), str(pid), url, str(seconds)], capture_output=True, text=True, timeout=seconds+3)
        self.assertEqual(result.stdout+result.stderr, '')
        return result, time.monotonic()-start
    def test_ready(self):
        p, url = self.start_server('ok')
        r, _ = self.wait(p.pid, url, 3)
        self.assertEqual(r.returncode, 0); self.assertIsNone(p.poll())
    def test_transient_failure_then_ready(self):
        p, url = self.start_server('delayed')
        r, elapsed = self.wait(p.pid, url, 5)
        self.assertEqual(r.returncode, 0); self.assertGreater(elapsed, 1)
    def test_persistent_failure(self):
        p, url = self.start_server('fail')
        r, elapsed = self.wait(p.pid, url, 2)
        self.assertNotEqual(r.returncode, 0); self.assertLess(elapsed, 4); self.assertIsNone(p.poll())
    def test_slow_http_does_not_exceed_budget(self):
        p, url = self.start_server('slow')
        r, elapsed = self.wait(p.pid, url, 2)
        self.assertNotEqual(r.returncode, 0); self.assertLess(elapsed, 4); self.assertIsNone(p.poll())
    def test_dead_process_cannot_pass_even_if_other_server_responds(self):
        p, url = self.start_server('ok')
        dead = subprocess.Popen([sys.executable, '-c', 'pass']); dead.wait()
        r, elapsed = self.wait(dead.pid, url, 3)
        self.assertNotEqual(r.returncode, 0); self.assertLess(elapsed, 2); self.assertIsNone(p.poll())
    def test_wrong_target_refused(self):
        r, _ = self.wait(os.getpid(), 'http://example.invalid:80', 2)
        self.assertEqual(r.returncode, 2)
    def test_original_first_request_can_outlast_budget(self):
        # The old request had no transfer timeout. Demonstrate using an
        # external test-only limit; no need to wait 30 seconds or hit a host.
        p, url = self.start_server('slow')
        with self.assertRaises(subprocess.TimeoutExpired):
            subprocess.run(['curl', '-fsS', url+'/'], capture_output=True, timeout=2)
        self.assertIsNone(p.poll())

if __name__ == '__main__': unittest.main()
