"""Project PGR-12 display diagnostics to a bounded, non-qualification record.

Input files are private working evidence; never copy them to the destination.
The output has fixed fields, enums, bounded integers and validated identities.
The historical trace format lacks per-request correlation on early denial.
Do not infer case-level correlation from log order or treat this as WU008 PASS.
"""
from collections import Counter
from hashlib import sha256
import json
import re

KINDS = ('default', 'conditional')
VARIANTS = ('native', 'jalali')
MODES = ('actual', 'manual')
SCENARIOS = frozenset((k, v, m) for k in KINDS for v in VARIANTS for m in MODES)
STAGES = frozenset('TOKEN HOST_VERSION METHOD PAGE USER CAPABILITY QUERY FORM_OWNERSHIP PAGE_OWNERSHIP ENTRY_IDENTITY ENTRY_STATUS ENTRY_SELECTOR ENTRY_DATE THEME LOCALE MODULE ADMITTED'.split())
COUNTERS = frozenset('filter_calls matched_calls emitted footer_calls global_before scoped_before global_after scoped_after'.split())
TRACE_KEYS = frozenset({'stage', 'kind', 'which', 'mode', *COUNTERS})
AUTH_KEYS = frozenset({'kind', 'which', 'mode', 'wp_permission', 'native_permission', 'admin_context'})
RESPONSE_COUNTS = frozenset({'marker', 'root', 'wrapper', 'native_form'})
CLEANUP_CHECKS = frozenset({'browser-close', 'observer-absent', 'owned-resources-and-state', 'fresh-state-readback'})


def require(ok):
    if not ok:
        raise ValueError('DISPLAY_DIAGNOSTIC_INPUT_REJECTED')


def unique_pairs(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result)
        result[key] = value
    return result


def decode(data):
    try:
        return json.loads(data, object_pairs_hook=unique_pairs,
                          parse_constant=lambda _: require(False))
    except (ValueError, UnicodeError, TypeError, RecursionError):
        raise ValueError('DISPLAY_DIAGNOSTIC_INPUT_REJECTED') from None


def count(value):
    require(type(value) is int and 0 <= value <= 1000)
    return value


def identity(value, pattern):
    require(type(value) is str and re.fullmatch(pattern, value) is not None)
    return value


def scenario(row):
    key = tuple(row.get(k) for k in ('kind', 'which', 'mode'))
    require(all(type(v) is str for v in key) and key in SCENARIOS)
    return key


def log_records(log, label):
    prefix = label.encode('ascii') + b' '
    rows = []
    for line in log.splitlines():
        if prefix not in line:
            continue
        # A trace must be one bounded JSON object. No raw prefix/suffix survives.
        suffix = line.split(prefix, 1)[1]
        require(len(suffix) <= 4096)
        obj = decode(suffix)
        require(type(obj) is dict)
        rows.append(obj)
        require(len(rows) <= 64)
    return rows


def project(report_bytes, log_bytes, *, head, run_id, attempt, require_correlated=False):
    identity(head, r'[0-9a-f]{40}')
    identity(run_id, r'[1-9][0-9]{0,19}')
    identity(attempt, r'[1-9][0-9]{0,4}')
    require(len(report_bytes) <= 8 * 1024**2 and len(log_bytes) <= 64 * 1024**2)
    report = decode(report_bytes)
    require(type(report) is dict and report.get('head') == head and report.get('run_id') == run_id
            and report.get('run_attempt') == attempt and report.get('gf') == '3.1.1.1')
    require(report.get('status') in ('PASS', 'NOT_PROVEN', 'FAIL'))
    checks = report.get('cleanup_checks')
    require(type(checks) is list and len(checks) == len(CLEANUP_CHECKS))
    require(all(type(c) is dict and c.get('name') in CLEANUP_CHECKS and c.get('status') == 'PASS' for c in checks))
    require({c['name'] for c in checks} == CLEANUP_CHECKS and report.get('cleanup') == 'PASS')
    display = []
    seen = set()
    roundtrips = report.get('visual_roundtrips')
    require(type(roundtrips) is list and len(roundtrips) == 6)
    for tr in roundtrips:
        require(type(tr) is dict)
        kind, variant = tr.get('editor'), tr.get('which')
        require(type(kind) is str and kind in ('notification', *KINDS) and type(variant) is str and variant in VARIANTS)
        require((kind, variant) not in seen)
        seen.add((kind, variant))
        if kind == 'notification':
            continue
        render = tr.get('render')
        require(type(render) is dict and type(render.get('display')) is dict and set(render['display']) == set(MODES))
        for mode, d in render['display'].items():
            require(type(d) is dict and d.get('status') in ('OBSERVED', 'NOT_PROVEN'))
            require(type(d.get('http_status')) is int and 100 <= d['http_status'] <= 599)
            row = {'kind': kind, 'which': variant, 'mode': mode, 'status': d['status'], 'http_status': d['http_status']}
            for k in ('marker_count', 'root_count', 'wrapper_count', 'diagnostic_count'):
                row[k] = count(d.get(k))
            response = d.get('response_counts')
            require(type(response) is dict and set(response) == RESPONSE_COUNTS)
            row['response_counts'] = {k: count(response[k]) for k in sorted(RESPONSE_COUNTS)}
            display.append(row)
    require(len(display) == 8 and {scenario(d) for d in display} == SCENARIOS)
    final = log_records(log_bytes, 'PGR12_DISPLAY_TRACE')
    require(len(final) == 8)
    final_by_case = {}
    for row in final:
        require(set(row) == TRACE_KEYS and type(row['stage']) is str and row['stage'] in STAGES)
        for k in COUNTERS:
            count(row[k])
        key = tuple(row[k] for k in ('kind', 'which', 'mode'))
        if key == (None, None, None):
            continue
        key = scenario(row)
        require(key not in final_by_case)
        final_by_case[key] = row
    auth = log_records(log_bytes, 'PGR12_DISPLAY_AUTH_OBSERVATION')
    auth_by_case = {}
    for row in auth:
        require(set(row) == AUTH_KEYS)
        key = scenario(row)
        require(key not in auth_by_case and type(row['wp_permission']) is bool
                and type(row['admin_context']) is bool
                and (type(row['native_permission']) is bool or row['native_permission'] is None))
        auth_by_case[key] = row
    correlated = set(auth_by_case) == SCENARIOS and set(final_by_case) == SCENARIOS
    require(not auth or correlated)
    require(not require_correlated or correlated)
    if correlated:
        for key in SCENARIOS:
            a, f = auth_by_case[key], final_by_case[key]
            # Native result is an observation only, never admission authority.
            if not a['wp_permission']:
                require(f['stage'] == 'CAPABILITY' and all(f[k] == 0 for k in ('filter_calls', 'matched_calls', 'emitted', 'footer_calls')))
            else:
                require(f['stage'] != 'CAPABILITY')
    return {
        'schema': 'PGR12_DISPLAY_DIAGNOSTIC_V1', 'scope': 'DIAGNOSTIC_ONLY_NOT_QUALIFICATION',
        'head': head, 'run_id': run_id, 'run_attempt': attempt, 'gf': '3.1.1.1',
        'report_sha256': sha256(report_bytes).hexdigest(), 'server_log_sha256': sha256(log_bytes).hexdigest(),
        'picker_report_status': report['status'], 'cleanup': 'PASS_REPORTED',
        'correlation': 'SCENARIO_CORRELATED' if correlated else 'AGGREGATE_ONLY',
        'display': sorted(display, key=scenario),
        'stage_counts': dict(sorted(Counter(t['stage'] for t in final).items())),
        'emitted_total': sum(t['emitted'] for t in final),
        'auth_observations': [auth_by_case[k] for k in sorted(auth_by_case)],
        'final_trace_observations': [final_by_case[k] for k in sorted(final_by_case)] if correlated else [],
    }


def main():
    import argparse
    import os
    from pathlib import Path
    parser = argparse.ArgumentParser(description='Bounded PGR-12 display diagnosis; not qualification')
    parser.add_argument('--report', type=Path, required=True)
    parser.add_argument('--server-log', type=Path, required=True)
    parser.add_argument('--historical', action='store_true')
    args = parser.parse_args()
    try:
        require(args.report.stat().st_size <= 8 * 1024**2)
        require(args.server_log.stat().st_size <= 64 * 1024**2)
        result = project(args.report.read_bytes(), args.server_log.read_bytes(),
                         head=os.environ['WU008_PGR_SHA'], run_id=os.environ['GITHUB_RUN_ID'],
                         attempt=os.environ['GITHUB_RUN_ATTEMPT'], require_correlated=not args.historical)
    except (OSError, KeyError, ValueError, TypeError, RecursionError):
        print('PGR12_DISPLAY_DIAGNOSTIC_NOT_PROVEN')
        return 2
    print(json.dumps(result, sort_keys=True, separators=(',', ':'), ensure_ascii=True))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
