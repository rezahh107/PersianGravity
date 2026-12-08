#!/usr/bin/env python3
"""Offline diagnostics for an authorized WU008 Actions ZIP, never qualification.

Use this script from a trusted source checkout. Supply the artifact's original
Head and SHA-256 from trusted run metadata, not values derived from the ZIP.
Replays only the existing 67-file admin publisher gate and independently decodes
its JPEGs. Does not run WordPress, publish, expose raw evidence, or replay private
G013 captures. A PASS is not a browser/CI/acceptance result for any candidate.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import stat
import subprocess
import tempfile
import time
import zipfile
import zlib

WORKFLOW = Path(__file__).resolve().parents[2] / '.github/workflows/wu008-real-integration.yml'
PREFIX = 'admin-ui-evidence/'
FILE_LIMIT = 4 * 1024 * 1024  # Same per-file bound as the native publisher.
ARCHIVE_LIMIT = 256 * 1024 * 1024  # Local diagnostic resource bound, not an acceptance criterion.
MAX_ENTRIES = 4096


class Rejected(Exception):
    pass


class Setup(Exception):
    pass


class Unproven(Exception):
    pass


class Diagnostic:
    """Only fixed reason codes and validated identities reach the CLI output."""

    def __init__(self):
        self.stage = 'input'
        self.identity = {}
        self.cancelled = False

    def cancel(self, *_):
        # Do not raise from a signal handler while acquiring/cleaning resources.
        self.cancelled = True

    def check(self):
        if self.cancelled:
            raise Unproven('INTERRUPTED')

    def run(self, command, env, timeout, data=None):
        self.check()
        # POSIX children (including their ordinary descendants) are isolated
        # from the caller and other invocations. Never kill by executable name.
        posix = os.name == 'posix'
        with subprocess.Popen(command, stdin=subprocess.PIPE if data is not None else subprocess.DEVNULL,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env,
                              start_new_session=posix) as child:
            deadline = time.monotonic() + timeout
            try:
                while True:
                    self.check()
                    remaining = deadline - time.monotonic()
                    if remaining <= 0:
                        raise Unproven('DEPENDENCY_TIMEOUT')
                    try:
                        stdout, stderr = child.communicate(data, timeout=min(0.1, remaining))
                        break
                    except subprocess.TimeoutExpired:
                        # communicate retains pending input/output across a timeout.
                        data = None
            except BaseException:
                # The process group was created by this invocation. On other
                # hosts only the direct child is owned/proven by this mechanism.
                try:
                    if posix:
                        os.killpg(child.pid, signal.SIGKILL)
                    else:
                        child.kill()
                except ProcessLookupError:
                    pass
                child.wait()
                raise
            self.check()
            if len(stdout) + len(stderr) > 65536:
                raise Unproven('DEPENDENCY_OUTPUT_LIMIT')
            return subprocess.CompletedProcess(command, child.returncode, stdout, stderr)

    def summary(self, omit=()):
        return ' '.join([f'stage={self.stage}', *(f'{key}={value}' for key, value in self.identity.items()
                                                  if key not in omit)])


def need(condition, reason):
    if not condition:
        raise Rejected(reason)


def native_gate():
    try:
        source = WORKFLOW.read_text(encoding='utf8')
    except OSError:
        raise Setup('TRUSTED_WORKFLOW_UNAVAILABLE') from None
    blocks = re.findall(r'^          // WU008_EVIDENCE_GATE_BEGIN\n([\s\S]*?)^          // WU008_EVIDENCE_GATE_END$', source, re.M)
    if len(blocks) != 1:
        raise Setup('TRUSTED_GATE_UNAVAILABLE')
    return '\n'.join(line.removeprefix('          ') if line.strip() else line for line in blocks[0].split('\n'))


def read_bounded(z, item):
    mode = stat.S_IFMT(item.external_attr >> 16)
    need(not item.is_dir() and mode in (0, stat.S_IFREG) and not item.flag_bits & 1,
         'NONREGULAR_OR_ENCRYPTED_ENTRY')
    need(0 < item.file_size <= FILE_LIMIT, 'ENTRY_SIZE')
    with z.open(item) as stream:
        data = stream.read(FILE_LIMIT + 1)
    need(len(data) == item.file_size and len(data) <= FILE_LIMIT, 'ENTRY_SIZE')
    return data


def stage(archive, head, digest, target, diagnostic):
    if not archive.is_file() or archive.stat().st_size > ARCHIVE_LIMIT:
        raise Setup('ARCHIVE_UNAVAILABLE_OR_OUTSIDE_DIAGNOSTIC_LIMIT')
    with archive.open('rb') as source:
        h = hashlib.sha256()
        size = 0
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            diagnostic.check()
            size += len(chunk)
            if size > ARCHIVE_LIMIT:
                raise Setup('ARCHIVE_UNAVAILABLE_OR_OUTSIDE_DIAGNOSTIC_LIMIT')
            h.update(chunk)
        need(h.hexdigest() == digest, 'ARTIFACT_DIGEST')
        diagnostic.identity['digest_verified'] = 'true'
        source.seek(0)
        with zipfile.ZipFile(source) as z:
            entries = z.infolist()
            if len(entries) > MAX_ENTRIES:
                raise Setup('ARCHIVE_ENTRY_LIMIT')
            names = [item.filename for item in entries]
            need(len(names) == len(set(names)), 'DUPLICATE_ZIP_ENTRY')
            need('runtime-manifest.json' in names, 'RUNTIME_MANIFEST_MISSING')
            manifest = json.loads(read_bounded(z, z.getinfo('runtime-manifest.json')))
            need(isinstance(manifest, dict) and manifest.get('persiangravity_source_commit') == head,
                 'RUNTIME_HEAD')
            diagnostic.identity['head_verified'] = 'true'
            selected = [item for item in entries if item.filename.startswith(PREFIX)]
            need(len(selected) == 67, 'BASELINE_FILE_COUNT')
            for item in selected:
                diagnostic.check()
                name = item.filename[len(PREFIX):]
                need(re.fullmatch(r'[A-Za-z0-9_-]+\.(?:jpg|json|md)', name), 'UNSAFE_BASELINE_NAME')
                # No extractall, symlinks, archive-provided paths, or code execution.
                with (target / name).open('xb') as dest:
                    dest.write(read_bounded(z, item))


# Exact, observed IMv7 convert-alias notice. Remove it once and only from
# the convert path on a detected IMv7; any remaining diagnostic is non-PASS.
CONVERT_NOTICE = (b'WARNING: The convert command is deprecated in IMv7, use "magick" '
                  b'instead of "convert" or "magick convert"\n\n')


def decoder_diagnostics(stderr, diagnostic):
    if (diagnostic.identity.get('decoder') == 'convert' and
            diagnostic.identity.get('imagemagick', '').startswith('7.')):
        return stderr.removeprefix(CONVERT_NOTICE)
    return stderr


def identify_dependencies(node, decoder, env, diagnostic):
    result = diagnostic.run([node, '--version'], env, 10)
    version = re.fullmatch(rb'v[0-9]+\.[0-9]+\.[0-9]+\r?\n', result.stdout)
    if result.returncode or result.stderr or not version:
        raise Setup('NODE_VERSION_UNAVAILABLE')
    diagnostic.identity['node'] = version.group().strip().decode('ascii')
    diagnostic.identity['decoder'] = Path(decoder).stem.lower()
    result = diagnostic.run([decoder, '-version'], env, 10)
    version = re.match(rb'Version: ImageMagick ([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9]+)?) ', result.stdout)
    if result.returncode or not version:
        raise Setup('IMAGEMAGICK_VERSION_UNAVAILABLE')
    diagnostic.identity['imagemagick'] = version.group(1).decode('ascii')
    if decoder_diagnostics(result.stderr, diagnostic):
        raise Setup('IMAGEMAGICK_VERSION_DIAGNOSTIC')


def run_native_gate(node, gate, directory, head, env, diagnostic):
    result = diagnostic.run([node, '--input-type=module'],
                            {**env, 'WU008_EVIDENCE_SOURCE_DIR': str(directory),
                             'WU008_EVIDENCE_EXPECTED_HEAD': head}, 30, gate.encode('utf8'))
    expected = (f'WU008_EVIDENCE_GATE PASS: Head={head}, manifests=4, product_jpegs=60, '
                'negative_controls=2, files=67\n').encode('ascii')
    if result.returncode == 0:
        if result.stdout != expected or result.stderr:
            raise Unproven('NATIVE_GATE_PROTOCOL')
        return
    # A real guard assertion is distinguishable from a local execution error.
    # The gate's JSON read/parse catch can conflate I/O and bad evidence, so
    # leave that case unresolved rather than blaming the ZIP.
    guard = re.search(rb'^Error: WU008_EVIDENCE_GATE: ([^\r\n]*)', result.stderr, re.M)
    if result.returncode == 1 and guard and not guard.group(1).startswith((
            b'missing evidence source', b'missing/invalid exact PR Head', b'evidence root',
            b'duplicate expected filename', b'incorrect source-defined', b'invalid manifest JSON')):
        raise Rejected('NATIVE_GATE_CHECK')
    raise Unproven('NATIVE_GATE_EXECUTION')


def strict_decode(decoder, directory, env, diagnostic):
    images = sorted(directory.glob('*.jpg'))
    need(len(images) == 62, 'JPEG_COUNT')
    for index, image in enumerate(images, 1):
        diagnostic.identity['jpeg_index'] = index
        # Real decoding, not merely identify/marker inspection. Keep limits.
        result = diagnostic.run([decoder, '-regard-warnings', '-limit', 'thread', '2',
                                 '-limit', 'memory', '128MiB', '-limit', 'map', '128MiB',
                                 '-limit', 'disk', '256MiB', '-limit', 'width', '20000',
                                 '-limit', 'height', '20000', 'JPEG:' + str(image), 'null:'], env, 20)
        stderr = decoder_diagnostics(result.stderr, diagnostic).lower()
        if not result.returncode and not stderr and not result.stdout:
            continue
        # Classify only recognized categories; never echo dependency output.
        if b'not allowed by the security policy' in stderr:
            raise Unproven('DECODER_LOCAL_POLICY')
        if any(message in stderr for message in (b'cache resources exhausted',
                b'width or height exceeds limit', b'memory allocation failed',
                b'unable to extend cache', b'time limit exceeded', b'disk limit exceeded')):
            raise Unproven('DECODER_RESOURCE_LIMIT')
        if any(message in stderr for message in (b'corrupt jpeg data:', b'premature end of jpeg file',
                b'not a jpeg file', b'insufficient image data')):
            raise Rejected('JPEG_CORRUPTION_DIAGNOSTIC')
        raise Unproven('DECODER_UNCLASSIFIED_DIAGNOSTIC')
    diagnostic.identity.pop('jpeg_index', None)


def replay(archive, head, digest, diagnostic):
    if re.fullmatch(r'[a-f0-9]{40}', head):
        diagnostic.identity.update(evidence_head=head, head_verified='false')
    if re.fullmatch(r'[a-f0-9]{64}', digest):
        diagnostic.identity.update(artifact_sha256=digest, digest_verified='false')
    need('evidence_head' in diagnostic.identity, 'HEAD_FORMAT')
    need('artifact_sha256' in diagnostic.identity, 'DIGEST_FORMAT')
    diagnostic.stage = 'prerequisites'
    diagnostic.check()
    node = shutil.which('node')
    decoder = shutil.which('magick') or shutil.which('convert')
    if not node:
        raise Setup('NODE_UNAVAILABLE')
    if not decoder:
        raise Setup('IMAGEMAGICK_UNAVAILABLE')
    gate = native_gate()
    diagnostic.identity['gate_sha256'] = hashlib.sha256(gate.encode('utf8')).hexdigest()
    # Do not inherit CI tokens, WP credentials or arbitrary Node options.
    env = {'PATH': os.environ.get('PATH', os.defpath), 'LC_ALL': 'C'}
    identify_dependencies(node, decoder, env, diagnostic)
    with tempfile.TemporaryDirectory(prefix='wu008-replay-') as tmp:
        diagnostic.stage = 'archive'
        diagnostic.check()
        directory = Path(tmp) / 'admin-ui-evidence'
        directory.mkdir()
        stage(archive, head, digest, directory, diagnostic)
        diagnostic.stage = 'native_gate'
        run_native_gate(node, gate, directory, head, env, diagnostic)
        diagnostic.stage = 'jpeg_decode'
        strict_decode(decoder, directory, {**env, 'MAGICK_TEMPORARY_PATH': tmp}, diagnostic)
    diagnostic.check()
    diagnostic.stage = 'complete'


class Parser(argparse.ArgumentParser):
    def error(self, message):
        # argparse's normal error can echo arbitrary user-provided arguments.
        self.exit(2, 'WU008_REPLAY_ONLY NOT_RUN reason=INVALID_ARGUMENTS stage=input\n')


def main():
    parser = Parser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--head', required=True, help='Original evidence Head (40 lowercase hex)')
    parser.add_argument('--sha256', required=True, help='Trusted original archive digest (64 lowercase hex)')
    args = parser.parse_args()
    diagnostic = Diagnostic()
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, diagnostic.cancel)
    try:
        replay(args.archive, args.head, args.sha256, diagnostic)
    except Rejected as exc:
        status, reason, code = 'REJECTED', str(exc), 1
    except (zipfile.BadZipFile, json.JSONDecodeError, UnicodeError, zlib.error, EOFError):
        if diagnostic.stage == 'archive':
            status, reason, code = 'REJECTED', 'INVALID_ARCHIVE_OR_MANIFEST', 1
        else:
            status, reason, code = 'NOT_PROVEN', 'LOCAL_FORMAT_ERROR', 2
    except Setup as exc:
        status, reason, code = 'NOT_RUN', str(exc), 2
    except Unproven as exc:
        status, reason, code = 'NOT_PROVEN', str(exc), 2
    except (RuntimeError, NotImplementedError, OSError, ValueError):
        status, reason, code = 'NOT_PROVEN', 'LOCAL_IO_OR_UNRESOLVED_FAILURE', 2
    else:
        status, reason, code = 'PASS', None, 0
    if diagnostic.cancelled:
        status, reason, code = 'NOT_PROVEN', 'INTERRUPTED', 2
    if code == 0:
        print(f'WU008_REPLAY_ONLY PASS evidence_head={args.head} files=67 manifests=4 jpeg_decoded=62 '
              f'gate_sha256={diagnostic.identity["gate_sha256"]} '
              f'{diagnostic.summary(omit=("evidence_head", "gate_sha256"))}')
    else:
        print(f'WU008_REPLAY_ONLY {status} reason={reason} {diagnostic.summary()}')
    return code


if __name__ == '__main__':
    raise SystemExit(main())
