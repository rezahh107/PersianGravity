#!/usr/bin/env python3
"""Offline CLI regression using an authorized original archive, never committed.

Run in the trusted checkout:
  python3 tests/real-integration/test-replay-wu008-admin.py ARCHIVE --head HEAD --sha256 DIGEST
Linux /proc supplies the process-liveness oracle. Controlled dependencies test
classification/lifecycle, not authentic decoder compatibility or runtime.
"""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import unittest
import zipfile

REPLAY = Path(__file__).with_name('replay-wu008-admin.py')
NODE = shutil.which('node')
DECODERS = {name: shutil.which(name) for name in ('magick', 'convert')}
SENTINEL = 'SYNTHETIC_PRIVATE_DIAGNOSTIC_SENTINEL'
NOTICE = ('WARNING: The convert command is deprecated in IMv7, use "magick" '
          'instead of "convert" or "magick convert"\n\n')


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def live(pid):
    try:
        return Path(f'/proc/{pid}/stat').read_text().rsplit(')', 1)[1].split()[0] != 'Z'
    except FileNotFoundError:
        return False


class ReplayCLI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not NODE or not any(DECODERS.values()) or os.name != 'posix':
            raise unittest.SkipTest('real Node, ImageMagick and POSIX PATH fixture required')
        cls.initial_digest = digest(ARGS.archive)
        if cls.initial_digest != ARGS.sha256:
            raise AssertionError('original does not match supplied provider digest')
        cls.primary = 'magick' if DECODERS['magick'] else 'convert'

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='wu008-replay-test-')
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.bin = self.root / 'bin'
        self.bin.mkdir()
        self.scratch = self.root / 'scratch'
        self.scratch.mkdir()
        self.unrelated = self.scratch / 'unrelated.txt'
        self.unrelated.write_text('preserve')
        self.paths(self.primary)

    def tearDown(self):
        self.assertEqual(digest(ARGS.archive), self.initial_digest)
        self.assertEqual(list(self.scratch.iterdir()), [self.unrelated])
        self.assertEqual(self.unrelated.read_text(), 'preserve')

    def paths(self, decoder):
        for p in self.bin.iterdir():
            p.unlink()
        (self.bin / 'node').symlink_to(NODE)
        if DECODERS[decoder]:
            (self.bin / decoder).symlink_to(DECODERS[decoder])
        else:
            self.skipTest(f'real {decoder} unavailable')

    def command(self, archive=None, head=None, sha=None):
        return [sys.executable, str(REPLAY), str(archive or ARGS.archive), '--head', head or ARGS.head,
                '--sha256', sha or ARGS.sha256]

    def env(self):
        return {**os.environ, 'PATH': str(self.bin), 'TMPDIR': str(self.scratch)}

    def assert_result(self, result, status, reason=None, stage=None):
        code = {'PASS': 0, 'REJECTED': 1, 'NOT_RUN': 2, 'NOT_PROVEN': 2}[status]
        self.assertEqual(result.returncode, code, result.stdout)
        self.assertTrue(result.stdout.startswith(f'WU008_REPLAY_ONLY {status} '), result.stdout)
        self.assertEqual(result.stderr, '')
        self.assertNotIn(SENTINEL, result.stdout)
        self.assertNotIn(str(self.root), result.stdout)
        if reason:
            self.assertIn(f'reason={reason} ', result.stdout)
        if stage:
            self.assertIn(f'stage={stage}', result.stdout)
        print(result.stdout.strip(), flush=True)
        return result.stdout.strip()

    def invoke(self, status, reason=None, stage=None, **kwargs):
        result = subprocess.run(self.command(**kwargs), env=self.env(), text=True,
                                capture_output=True, timeout=45)
        return self.assert_result(result, status, reason, stage)

    def wrapper(self, name, code):
        path = self.bin / name
        path.unlink()
        path.write_text(f'#!{sys.executable}\nimport os, sys, subprocess, time\n' + code)
        path.chmod(0o700)

    def controlled(self, name, code):
        real = NODE if name == 'node' else DECODERS[name]
        flag = '--version' if name == 'node' else '-version'
        self.wrapper(name, f'if sys.argv[1:] == [{flag!r}]:\n'
                     f'    os.execv({real!r}, [{name!r}, {flag!r}])\n' + code)

    def variant(self, transform):
        """Disposable baseline-only negative control, not an authentic run."""
        path = self.root / 'variant.zip'
        with zipfile.ZipFile(ARGS.archive) as source, zipfile.ZipFile(path, 'w') as target:
            for name in source.namelist():
                if name == 'runtime-manifest.json' or name.startswith('admin-ui-evidence/'):
                    value = transform(name, source.read(name))
                    if value is not None:
                        target.writestr(name, value)
        return {'archive': path, 'sha': digest(path)}

    def test_real_positive_both_paths(self):
        for name in DECODERS:
            with self.subTest(decoder=name):
                self.paths(name)
                output = self.invoke('PASS', stage='complete')
                self.assertIn('files=67 manifests=4 jpeg_decoded=62', output)
                self.assertIn(f'decoder={name}', output)
                self.assertIn('digest_verified=true', output)
                self.assertIn('head_verified=true', output)
                self.assertRegex(output, r'gate_sha256=[a-f0-9]{64}')

    def test_real_corrupt_jpeg_both_paths_and_retry(self):
        with zipfile.ZipFile(ARGS.archive) as source:
            name = sorted(n for n in source.namelist()
                          if n.startswith('admin-ui-evidence/') and n.endswith('.jpg'))[0]
        # Keep EOI: the real decoder, not just the gate, should detect corruption.
        bad = self.variant(lambda n, data: data[:len(data)//2] + b'\xff\xd9' if n == name else data)
        for decoder in DECODERS:
            with self.subTest(decoder=decoder):
                self.paths(decoder)
                self.invoke('REJECTED', 'JPEG_CORRUPTION_DIAGNOSTIC', 'jpeg_decode', **bad)
        self.paths(self.primary)
        self.invoke('PASS', stage='complete')

    def test_input_and_archive_rejection(self):
        wrong_head = '0' * 40 if ARGS.head != '0' * 40 else '1' * 40
        wrong_sha = '0' * 64 if ARGS.sha256 != '0' * 64 else '1' * 64
        self.invoke('REJECTED', 'RUNTIME_HEAD', 'archive', head=wrong_head)
        self.invoke('REJECTED', 'ARTIFACT_DIGEST', 'archive', sha=wrong_sha)
        self.invoke('REJECTED', 'RUNTIME_MANIFEST_MISSING', 'archive',
                    **self.variant(lambda n, d: None if n == 'runtime-manifest.json' else d))
        self.invoke('REJECTED', 'BASELINE_FILE_COUNT', 'archive',
                    **self.variant(lambda n, d: None if n.endswith('/CONTACT_SHEET.md') else d))
        self.invoke('REJECTED', 'NATIVE_GATE_CHECK', 'native_gate',
                    **self.variant(lambda n, d: d.replace(ARGS.head.encode(), wrong_head.encode())
                                   if n.endswith('/manifest-normal-fa_IR.json') else d))

    def test_missing_prerequisite(self):
        (self.bin / self.primary).unlink()
        self.invoke('NOT_RUN', 'IMAGEMAGICK_UNAVAILABLE', 'prerequisites')
        (self.bin / 'node').unlink()
        self.invoke('NOT_RUN', 'NODE_UNAVAILABLE', 'prerequisites')

    def test_controlled_decoder_diagnostics(self):
        for message, status, reason in [
            (f'not allowed by the security policy {SENTINEL}', 'NOT_PROVEN', 'DECODER_LOCAL_POLICY'),
            (f'cache resources exhausted {SENTINEL}', 'NOT_PROVEN', 'DECODER_RESOURCE_LIMIT'),
            (f'unknown warning {SENTINEL}', 'NOT_PROVEN', 'DECODER_UNCLASSIFIED_DIAGNOSTIC'),
            (f'Corrupt JPEG data: {SENTINEL}', 'REJECTED', 'JPEG_CORRUPTION_DIAGNOSTIC'),
        ]:
            with self.subTest(reason=reason):
                self.paths(self.primary)
                self.controlled(self.primary, f'sys.stderr.write({message!r})\nsys.exit(0)\n')
                self.invoke(status, reason, 'jpeg_decode')
        self.paths('convert')
        self.controlled('convert', f'sys.stderr.write({(NOTICE + "Corrupt JPEG data: " + SENTINEL)!r})\nsys.exit(0)\n')
        self.invoke('REJECTED', 'JPEG_CORRUPTION_DIAGNOSTIC', 'jpeg_decode')
        self.paths('convert')
        self.controlled('convert', f'sys.stderr.write({(NOTICE + "unknown warning " + SENTINEL)!r})\nsys.exit(0)\n')
        self.invoke('NOT_PROVEN', 'DECODER_UNCLASSIFIED_DIAGNOSTIC', 'jpeg_decode')

    def test_real_decoder_policy(self):
        # An isolated policy denying JPEG, not a modification of host policy.
        policy = self.root / 'policy.xml'
        policy.write_text('<policymap><policy domain="coder" rights="none" pattern="JPEG"/></policymap>')
        real = DECODERS[self.primary]
        self.controlled(self.primary, f'os.environ["MAGICK_CONFIGURE_PATH"] = {str(self.root)!r}\n'
                        f'os.execv({real!r}, [{self.primary!r}, *sys.argv[1:]])\n')
        self.invoke('NOT_PROVEN', 'DECODER_LOCAL_POLICY', 'jpeg_decode')

    def test_controlled_native_gate_protocol_and_exit(self):
        self.controlled('node', f'r = subprocess.run([{NODE!r}, *sys.argv[1:]])\n'
                        f'print({SENTINEL!r})\nsys.exit(r.returncode)\n')
        self.invoke('NOT_PROVEN', 'NATIVE_GATE_PROTOCOL', 'native_gate')
        self.paths(self.primary)
        self.controlled('node', f'sys.stderr.write({SENTINEL!r})\nsys.exit(9)\n')
        self.invoke('NOT_PROVEN', 'NATIVE_GATE_EXECUTION', 'native_gate')

    def blocking(self, name):
        marker = self.root / 'children'
        marker.unlink(missing_ok=True)
        self.controlled(name, 'from pathlib import Path\n'
                        'grandchild = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(90)"])\n'
                        f'Path({str(marker)!r}).write_text(f"{{os.getpid()}} {{grandchild.pid}}")\n'
                        'time.sleep(90)\n')
        return marker

    def wait_marker(self, marker, process):
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline and process.poll() is None:
            if marker.exists() and len(marker.read_text().split()) == 2:
                return [int(p) for p in marker.read_text().split()]
            time.sleep(0.01)
        self.fail('controlled dependency did not reach active state')

    def run_blocked(self, name, stage, interrupt):
        marker = self.blocking(name)
        with subprocess.Popen(self.command(), env=self.env(), text=True,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE) as process:
            try:
                pids = self.wait_marker(marker, process)
                self.assertTrue(all(live(p) for p in pids))
                self.assertTrue(any(self.scratch.glob('wu008-replay-*')))
                if interrupt:
                    process.send_signal(interrupt)
                out, err = process.communicate(timeout=30)
                self.assert_result(subprocess.CompletedProcess([], process.returncode, out, err),
                                   'NOT_PROVEN', 'INTERRUPTED' if interrupt else 'DEPENDENCY_TIMEOUT', stage)
                self.assertFalse(any(live(p) for p in pids))
                self.assertEqual(list(self.scratch.iterdir()), [self.unrelated])
            finally:
                if process.poll() is None:
                    process.terminate()
                    process.wait(timeout=5)

    def test_interrupt_during_staging(self):
        with subprocess.Popen(self.command(), env=self.env(), text=True,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE) as process:
            try:
                deadline = time.monotonic() + 8
                while time.monotonic() < deadline and process.poll() is None:
                    staged = list(self.scratch.glob('wu008-replay-*/admin-ui-evidence'))
                    if staged and len(list(staged[0].iterdir())) < 67:
                        process.send_signal(signal.SIGTERM)
                        break
                    time.sleep(0.001)
                else:
                    self.fail('staging interval not observed')
                out, err = process.communicate(timeout=5)
                self.assert_result(subprocess.CompletedProcess([], process.returncode, out, err),
                                   'NOT_PROVEN', 'INTERRUPTED', 'archive')
            finally:
                if process.poll() is None:
                    process.terminate()
                    process.wait(timeout=5)

    @unittest.skipUnless(sys.platform.startswith('linux'), 'Linux process-liveness oracle')
    def test_catchable_interrupt_active_children_and_retry(self):
        for name, stage in [('node', 'native_gate'), (self.primary, 'jpeg_decode')]:
            with self.subTest(stage=stage):
                self.paths(self.primary)
                self.run_blocked(name, stage, signal.SIGTERM)
        self.paths(self.primary)
        self.run_blocked(self.primary, 'jpeg_decode', signal.SIGINT)
        self.paths(self.primary)
        self.invoke('PASS', stage='complete')

    @unittest.skipUnless(sys.platform.startswith('linux'), 'Linux process-liveness oracle')
    def test_managed_timeout(self):
        self.run_blocked(self.primary, 'jpeg_decode', False)

    def test_overlapping_invocations(self):
        with subprocess.Popen(self.command(), env=self.env(), text=True,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE) as first:
            with subprocess.Popen(self.command(), env=self.env(), text=True,
                                  stdout=subprocess.PIPE, stderr=subprocess.PIPE) as second:
                try:
                    for process in (first, second):
                        out, err = process.communicate(timeout=40)
                        self.assert_result(subprocess.CompletedProcess([], process.returncode, out, err), 'PASS')
                finally:
                    for process in (first, second):
                        if process.poll() is None:
                            process.terminate()
                            process.wait(timeout=5)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--head', required=True)
    parser.add_argument('--sha256', required=True)
    ARGS, test_args = parser.parse_known_args()
    unittest.main(argv=[sys.argv[0], *test_args], verbosity=2)
