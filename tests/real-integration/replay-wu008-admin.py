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
import stat
import subprocess
import tempfile
import zipfile

WORKFLOW = Path(__file__).resolve().parents[2] / '.github/workflows/wu008-real-integration.yml'
PREFIX = 'admin-ui-evidence/'
FILE_LIMIT = 4 * 1024 * 1024  # Same per-file bound as the native publisher.
ARCHIVE_LIMIT = 256 * 1024 * 1024  # Local diagnostic resource bound, not an acceptance criterion.
MAX_ENTRIES = 4096


class Rejected(Exception):
    pass


class Setup(Exception):
    pass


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


def stage(archive, head, digest, target):
    if not archive.is_file() or archive.stat().st_size > ARCHIVE_LIMIT:
        raise Setup('ARCHIVE_UNAVAILABLE_OR_OUTSIDE_DIAGNOSTIC_LIMIT')
    with archive.open('rb') as source:
        h = hashlib.sha256()
        size = 0
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            size += len(chunk)
            if size > ARCHIVE_LIMIT:
                raise Setup('ARCHIVE_UNAVAILABLE_OR_OUTSIDE_DIAGNOSTIC_LIMIT')
            h.update(chunk)
        need(h.hexdigest() == digest, 'ARTIFACT_DIGEST')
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
            selected = [item for item in entries if item.filename.startswith(PREFIX)]
            need(len(selected) == 67, 'BASELINE_FILE_COUNT')
            for item in selected:
                name = item.filename[len(PREFIX):]
                need(re.fullmatch(r'[A-Za-z0-9_-]+\.(?:jpg|json|md)', name), 'UNSAFE_BASELINE_NAME')
                # No extractall, symlinks, archive-provided paths, or code execution.
                with (target / name).open('xb') as dest:
                    dest.write(read_bounded(z, item))


def run_native_gate(node, gate, directory, head, env):
    result = subprocess.run([node, '--input-type=module'], input=gate.encode('utf8'),
                            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=30,
                            env={**env, 'WU008_EVIDENCE_SOURCE_DIR': str(directory),
                                 'WU008_EVIDENCE_EXPECTED_HEAD': head})
    expected = (f'WU008_EVIDENCE_GATE PASS: Head={head}, manifests=4, product_jpegs=60, '
                'negative_controls=2, files=67\n').encode('ascii')
    need(result.returncode == 0 and result.stdout == expected, 'NATIVE_GATE')


def strict_decode(decoder, directory, env):
    images = sorted(directory.glob('*.jpg'))
    need(len(images) == 62, 'JPEG_COUNT')
    for image in images:
        # Force JPEG decoding, not merely identify/marker inspection. Warnings
        # (e.g. premature end of scan) are failures; limits bound local work.
        result = subprocess.run([decoder, '-regard-warnings', '-limit', 'thread', '2',
                                 '-limit', 'memory', '128MiB', '-limit', 'map', '128MiB',
                                 '-limit', 'disk', '256MiB', '-limit', 'width', '20000',
                                 '-limit', 'height', '20000', 'JPEG:' + str(image), 'null:'],
                                stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                                timeout=20, env=env)
        # Some decoders emit a corruption warning yet return zero even with
        # -regard-warnings. Never equate the exit code alone with a clean decode.
        need(result.returncode == 0 and not result.stderr, 'STRICT_JPEG_DECODE')


def replay(archive, head, digest):
    need(re.fullmatch(r'[a-f0-9]{40}', head), 'HEAD_FORMAT')
    need(re.fullmatch(r'[a-f0-9]{64}', digest), 'DIGEST_FORMAT')
    node = shutil.which('node')
    decoder = shutil.which('magick') or shutil.which('convert')
    if not node or not decoder:
        raise Setup('NODE_OR_IMAGEMAGICK_UNAVAILABLE')
    gate = native_gate()
    # Do not inherit CI tokens, WP credentials or arbitrary Node options.
    env = {'PATH': os.environ.get('PATH', os.defpath), 'LC_ALL': 'C'}
    with tempfile.TemporaryDirectory(prefix='wu008-replay-') as tmp:
        directory = Path(tmp) / 'admin-ui-evidence'
        directory.mkdir()
        stage(archive, head, digest, directory)
        run_native_gate(node, gate, directory, head, env)
        strict_decode(decoder, directory, {**env, 'MAGICK_TEMPORARY_PATH': tmp})
    return hashlib.sha256(gate.encode('utf8')).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--head', required=True, help='Original evidence Head (40 lowercase hex)')
    parser.add_argument('--sha256', required=True, help='Trusted original archive digest (64 lowercase hex)')
    args = parser.parse_args()
    try:
        gate_digest = replay(args.archive, args.head, args.sha256)
    except Rejected as exc:
        print(f'WU008_REPLAY_ONLY REJECTED reason={exc}')
        return 1
    except (zipfile.BadZipFile, json.JSONDecodeError, UnicodeError, RuntimeError, NotImplementedError):
        print('WU008_REPLAY_ONLY REJECTED reason=INVALID_ARCHIVE_OR_MANIFEST')
        return 1
    except Setup as exc:
        print(f'WU008_REPLAY_ONLY NOT_RUN reason={exc}')
        return 2
    except (OSError, subprocess.TimeoutExpired):
        print('WU008_REPLAY_ONLY NOT_PROVEN reason=LOCAL_IO_OR_TIMEOUT')
        return 2
    print(f'WU008_REPLAY_ONLY PASS evidence_head={args.head} files=67 manifests=4 jpeg_decoded=62 gate_sha256={gate_digest}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
