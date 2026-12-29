#!/usr/bin/env python3
"""Collect and aggregate the repository's ci-result/2 GitHub Actions records."""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
import re
import subprocess
import sys
from typing import NamedTuple
import xml.etree.ElementTree as ET

SHA40 = re.compile(r"^[0-9a-f]{40}$")
SHA256 = re.compile(r"^[0-9a-f]{64}$")
ASCII_INT = re.compile(r"^[0-9]+$")
PHASES = {"setup", "build", "test"}
JOB_RESULTS = {"success", "failure", "cancelled", "skipped"}
RUNNERS = {"ubuntu": "ubuntu-24.04", "windows": "windows-2025"}
ZERO_TESTS = {"total": 0, "passed": 0, "failed": 0, "skipped": 0}
JUNIT_STATUSES = {"valid", "zero_tests", "missing", "unreadable", "malformed", "not_run"}
PACKAGE_STATUSES = {"valid", "missing", "empty", "unreadable", "build_failed", "not_run"}
VERDICTS = {"PASS", "TEST_FAILED", "INFRA_FAILED", "HOLD"}
UNIT_VARIANTS = ("8.2", "8.3", "8.4", "8.5")
SUPPORTED_EVENTS = {"push", "pull_request", "workflow_dispatch"}

PLATFORM_SETUP_KEYS = ("checkout", "restore_bytes", "setup_php", "composer_install")
SUITE_META_TAGS = {"properties", "system-out", "system-err"}
TESTCASE_CHILD_TAGS = {"failure", "error", "skipped", "system-out", "system-err", "warning", "properties"}

QUALITY_SETUP_STEPS = (
    "checkout",
    "setup_php",
    "composer_install",
    "install_gettext",
    "checkout_wp",
)
QUALITY_CHECK_STEPS = (
    "validate_composer",
    "i18n_source_check",
    "gettext_catalog",
    "php_lint",
    "wpcs",
    "php_compat",
    "js_tests",
    "ci_result_tests",
    "wp_core_i18n",
    "provider_catalog",
    "runtime_guard",
)
UNIT_SETUP_STEPS = ("checkout", "setup_php", "composer_install", "checkout_wp")
UNIT_CHECK_STEPS = ("i18n_test", "phpunit")


class JUnitParseResult(NamedTuple):
    tests: dict[str, int]
    status: str
    reason: str | None = None

    @property
    def ok(self) -> bool:
        return self.status in {"valid", "zero_tests"}


def valid_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def sha40(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    value = value.strip().lower()
    return value if SHA40.fullmatch(value) else None


def sha256(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    value = value.strip().lower()
    return value if SHA256.fullmatch(value) else None


def git_head() -> str | None:
    try:
        result = subprocess.run(
            ["git", "rev-parse", "HEAD"], capture_output=True, text=True, check=True
        )
    except (OSError, subprocess.SubprocessError):
        return None
    return sha40(result.stdout)


def inspect_package(path: str) -> tuple[str | None, str]:
    """Return (sha256, status) where status is valid, missing, empty, or unreadable."""
    if not path or not os.path.exists(path):
        return None, "missing"
    if not os.path.isfile(path):
        return None, "unreadable"
    digest = hashlib.sha256()
    size = 0
    try:
        with open(path, "rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                size += len(chunk)
                digest.update(chunk)
    except OSError:
        return None, "unreadable"
    if size == 0:
        return None, "empty"
    return digest.hexdigest(), "valid"


def file_sha256(path: str) -> str | None:
    return inspect_package(path)[0]


def xml_int(node: ET.Element, key: str, required: bool = False) -> int | None:
    raw = node.attrib.get(key)
    if raw is None:
        return None if required else 0
    stripped = raw.strip()
    return int(stripped) if ASCII_INT.fullmatch(stripped) else None


def _parse_positive_int(raw: object) -> int | None:
    if isinstance(raw, bool):
        return None
    if isinstance(raw, int):
        return raw if raw >= 1 else None
    if isinstance(raw, str):
        stripped = raw.strip()
        if ASCII_INT.fullmatch(stripped):
            value = int(stripped)
            return value if value >= 1 else None
    return None


def _current_run_meta() -> tuple[str, int | None]:
    run_id = (os.getenv("CI_RUN_ID") or os.getenv("GITHUB_RUN_ID") or "").strip()
    attempt_raw = (os.getenv("CI_RUN_ATTEMPT") or os.getenv("GITHUB_RUN_ATTEMPT") or "").strip()
    return run_id, _parse_positive_int(attempt_raw)


def _validate_run_binding(
    raw: dict[str, object],
    expected_run_id: str = "",
    expected_attempt: int | None = None,
    expected_dir_attempt: int | None = None,
    run_identity_known: bool = True,
) -> tuple[bool, bool]:
    """Validate optional/required run_id, run_attempt, and directory-attempt binding (fail-closed).

    Returns (binding_ok, is_prior_attempt).
    """
    if not run_identity_known:
        return False, False

    expected_run_id = (expected_run_id or "").strip()
    if expected_run_id:
        if any(ch.isspace() for ch in expected_run_id):
            return False, False
        if "run_id" not in raw:
            return False, False
        rec_run_id = raw.get("run_id")
        if (
            not isinstance(rec_run_id, str)
            or not rec_run_id.strip()
            or any(ch.isspace() for ch in rec_run_id.strip())
            or rec_run_id.strip() != expected_run_id
        ):
            return False, False
    elif "run_id" in raw:
        rec_run_id = raw.get("run_id")
        if (
            not isinstance(rec_run_id, str)
            or not rec_run_id.strip()
            or any(ch.isspace() for ch in rec_run_id.strip())
        ):
            return False, False

    is_prior_attempt = False
    if expected_attempt is not None:
        if "run_attempt" not in raw:
            return False, False
        raw_attempt = raw.get("run_attempt")
        if not valid_int(raw_attempt) or raw_attempt < 1:
            return False, False
        assert isinstance(raw_attempt, int)
        if raw_attempt > expected_attempt:
            return False, False
        if expected_dir_attempt is not None and raw_attempt != expected_dir_attempt:
            return False, False
        is_prior_attempt = raw_attempt < expected_attempt
    elif "run_attempt" in raw:
        raw_attempt = raw.get("run_attempt")
        if not valid_int(raw_attempt) or raw_attempt < 1:
            return False, False
        if expected_dir_attempt is not None and raw_attempt != expected_dir_attempt:
            return False, False
    elif expected_dir_attempt is not None:
        return False, False

    return True, is_prior_attempt


def resolve_record_entry(
    path_or_dir: str,
    prefix: str,
    filename: str,
    current_attempt: int | None = None,
) -> tuple[str, int | None]:
    """Resolve a direct file path or unambiguous highest attempt-scoped artifact.

    Returns (resolved_path, dir_attempt). Fails closed ("", None) when:
    - a matching future-attempt directory (> current_attempt) is present;
    - both a flat record file and attempt-scoped directories coexist; or
    - the highest matching attempt-scoped directory lacks the expected file.
    """
    if not path_or_dir:
        return "", None
    if os.path.isfile(path_or_dir):
        return path_or_dir, None
    if os.path.isdir(path_or_dir):
        pattern = re.compile(rf"^{re.escape(prefix)}-a([1-9][0-9]*)$")
        try:
            entries = os.listdir(path_or_dir)
        except OSError:
            return "", None
        flat = os.path.join(path_or_dir, filename)
        has_flat = os.path.isfile(flat)
        matching_dirs: list[tuple[int, str]] = []
        for entry in entries:
            match = pattern.fullmatch(entry)
            if not match:
                continue
            attempt_num = int(match.group(1))
            if current_attempt is not None and attempt_num > current_attempt:
                return "", None
            matching_dirs.append((attempt_num, os.path.join(path_or_dir, entry, filename)))
        if has_flat and matching_dirs:
            return "", None
        if matching_dirs:
            best_attempt, best_path = max(matching_dirs, key=lambda item: item[0])
            if not os.path.isfile(best_path):
                return "", None
            return best_path, best_attempt
        if has_flat:
            return flat, None
    return "", None


def resolve_record_path(
    path_or_dir: str,
    prefix: str,
    filename: str,
    current_attempt: int | None = None,
) -> str:
    """Resolve a direct record file path or highest eligible attempt-scoped artifact."""
    return resolve_record_entry(path_or_dir, prefix, filename, current_attempt)[0]


def _parse_testsuite(suite: ET.Element) -> tuple[dict[str, int], int, int] | None:
    """Validate one <testsuite> node recursively using direct children only.

    Returns (counts, declared_failures, declared_errors), or None if the suite
    structure, attributes, or counter reconciliation are invalid.
    """
    tests = xml_int(suite, "tests", required=True)
    failures = xml_int(suite, "failures")
    errors = xml_int(suite, "errors")
    omitted = xml_int(suite, "skipped")
    if None in (tests, failures, errors, omitted):
        return None
    assert tests is not None and failures is not None and errors is not None and omitted is not None
    if tests < failures + errors + omitted:
        return None

    actual_total = actual_passed = actual_failed = actual_skipped = 0
    min_failures = min_errors = 0
    for child in suite:
        if child.tag == "testsuite":
            parsed = _parse_testsuite(child)
            if parsed is None:
                return None
            child_counts, child_failures, child_errors = parsed
            actual_total += child_counts["total"]
            actual_passed += child_counts["passed"]
            actual_failed += child_counts["failed"]
            actual_skipped += child_counts["skipped"]
            min_failures += child_failures
            min_errors += child_errors
        elif child.tag == "testcase":
            child_tags: set[str] = set()
            for sub in child:
                if sub.tag not in TESTCASE_CHILD_TAGS:
                    return None
                child_tags.add(sub.tag)
            # Classify each testcase exactly once: failure/error > skipped > passed.
            has_failure = "failure" in child_tags
            has_error = "error" in child_tags
            if has_failure and not has_error:
                min_failures += 1
                actual_failed += 1
            elif has_error and not has_failure:
                min_errors += 1
                actual_failed += 1
            elif has_failure and has_error:
                actual_failed += 1
            elif "skipped" in child_tags:
                actual_skipped += 1
            else:
                actual_passed += 1
            actual_total += 1
        elif child.tag in SUITE_META_TAGS:
            continue
        else:
            return None

    if (
        tests != actual_total
        or (failures + errors) != actual_failed
        or failures < min_failures
        or errors < min_errors
        or omitted != actual_skipped
    ):
        return None

    counts = {
        "total": actual_total,
        "passed": actual_passed,
        "failed": actual_failed,
        "skipped": actual_skipped,
    }
    return counts, failures, errors


def parse_junit(path: str) -> JUnitParseResult:
    """Parse and validate supported PHPUnit JUnit XML without double-counting.

    Supported tree semantics:
    - Root element must be un-namespaced <testsuite> or <testsuites>.
    - Under <testsuites>, only direct <testsuite> children are allowed. Optional
      root attributes (tests, failures, errors, skipped), when present, must be
      non-negative ASCII integers reconciling independently with the sum of
      direct suites' declared counters (`failures` vs `sum(failures)`, `errors`
      vs `sum(errors)`, `tests` vs `total`, `skipped` vs `skipped`).
    - Each <testsuite> requires a non-negative ASCII integer `tests` attribute;
      `failures`, `errors`, and `skipped` are optional (default 0) and must be
      non-negative ASCII integers when present.
    - Direct children of <testsuite> may be nested <testsuite>, <testcase>, or
      metadata (<properties>, <system-out>, <system-err>). Counts are accumulated
      from direct children only, so nested suites are never double-counted.
    - Each <testcase> is classified exactly once:
      failure or error -> failed; otherwise skipped -> skipped; otherwise passed.
    - Every suite's declared counters must reconcile with its child-derived
      counts (`tests == total`, `failures + errors == failed`, `failures >=
      min_failures`, `errors >= min_errors`, `skipped == skipped`).
    - A structurally valid report with zero testcases returns status="zero_tests",
      distinct from "missing", "unreadable", and "malformed".
    """
    if not path or not os.path.exists(path):
        return JUnitParseResult(dict(ZERO_TESTS), "missing", "junit file does not exist")
    if not os.path.isfile(path):
        return JUnitParseResult(dict(ZERO_TESTS), "unreadable", "junit path is not a regular file")
    try:
        with open(path, "rb") as stream:
            data = stream.read()
    except OSError as exc:
        return JUnitParseResult(dict(ZERO_TESTS), "unreadable", str(exc))
    try:
        root = ET.fromstring(data)
    except ET.ParseError as exc:
        return JUnitParseResult(dict(ZERO_TESTS), "malformed", str(exc))

    if root.tag == "testsuite":
        parsed = _parse_testsuite(root)
        if parsed is None:
            return JUnitParseResult(dict(ZERO_TESTS), "malformed", "invalid testsuite structure or counters")
        counts, _, _ = parsed
    elif root.tag == "testsuites":
        sum_total = sum_passed = sum_failed = sum_skipped = 0
        sum_decl_failures = sum_decl_errors = 0
        for child in root:
            if child.tag != "testsuite":
                return JUnitParseResult(dict(ZERO_TESTS), "malformed", "unsupported child under testsuites")
            parsed = _parse_testsuite(child)
            if parsed is None:
                return JUnitParseResult(dict(ZERO_TESTS), "malformed", "invalid testsuite structure or counters")
            child_counts, decl_failures, decl_errors = parsed
            sum_total += child_counts["total"]
            sum_passed += child_counts["passed"]
            sum_failed += child_counts["failed"]
            sum_skipped += child_counts["skipped"]
            sum_decl_failures += decl_failures
            sum_decl_errors += decl_errors

        root_attrs: dict[str, int | None] = {}
        for key in ("tests", "failures", "errors", "skipped"):
            if key in root.attrib:
                value = xml_int(root, key, required=True)
                if value is None:
                    return JUnitParseResult(dict(ZERO_TESTS), "malformed", f"invalid root {key} attribute")
                root_attrs[key] = value
            else:
                root_attrs[key] = None

        if root_attrs["tests"] is not None and root_attrs["tests"] != sum_total:
            return JUnitParseResult(dict(ZERO_TESTS), "malformed", "root tests counter mismatch")
        if root_attrs["skipped"] is not None and root_attrs["skipped"] != sum_skipped:
            return JUnitParseResult(dict(ZERO_TESTS), "malformed", "root skipped counter mismatch")
        root_failures = root_attrs["failures"]
        root_errors = root_attrs["errors"]
        if root_failures is not None and root_failures != sum_decl_failures:
            return JUnitParseResult(dict(ZERO_TESTS), "malformed", "root failures counter mismatch")
        if root_errors is not None and root_errors != sum_decl_errors:
            return JUnitParseResult(dict(ZERO_TESTS), "malformed", "root errors counter mismatch")

        counts = {
            "total": sum_total,
            "passed": sum_passed,
            "failed": sum_failed,
            "skipped": sum_skipped,
        }
    else:
        return JUnitParseResult(dict(ZERO_TESTS), "malformed", f"unsupported root tag: {root.tag}")

    if counts["total"] == 0:
        return JUnitParseResult(dict(ZERO_TESTS), "zero_tests")
    return JUnitParseResult(counts, "valid")


def step_state(outcomes: dict[str, str]) -> tuple[str, str | None]:
    setup = ("checkout",)
    if "restore_bytes" in outcomes:
        setup += ("restore_bytes",)
    setup += ("setup_php", "composer_install")
    for step in setup:
        if outcomes.get(step) == "failure":
            return "failure", "setup"
    if outcomes.get("phpunit") == "failure":
        return "failure", "test"
    if outcomes.get("build_package") == "failure":
        return "failure", "build"
    steps = setup + ("phpunit", "build_package")
    if any(outcomes.get(step) == "cancelled" for step in steps):
        return "cancelled", None
    if all(outcomes.get(step) == "success" for step in steps):
        return "success", None
    return "skipped", None


def collect(args: argparse.Namespace) -> int:
    platform = args.platform
    outcomes: dict[str, str] = {
        "checkout": os.getenv("CI_CHECKOUT_OUTCOME", "").strip().lower(),
    }
    restore_bytes = os.getenv("CI_RESTORE_BYTES_OUTCOME", "").strip().lower()
    if platform == "windows" or restore_bytes:
        outcomes["restore_bytes"] = restore_bytes
    outcomes["setup_php"] = os.getenv("CI_SETUP_PHP_OUTCOME", "").strip().lower()
    outcomes["composer_install"] = os.getenv("CI_COMPOSER_OUTCOME", "").strip().lower()
    outcomes["phpunit"] = os.getenv("CI_PHPUNIT_OUTCOME", "").strip().lower()
    outcomes["build_package"] = os.getenv("CI_BUILD_OUTCOME", "").strip().lower()

    result, phase = step_state(outcomes)
    checkout = git_head()

    if outcomes["phpunit"] in {"success", "failure"}:
        junit = parse_junit(args.junit)
        tests, junit_status = junit.tests, junit.status
        # Preserve an independently valid testcase failure; never manufacture one
        # when JUnit is missing, unreadable, malformed, or zero-test.
        if junit_status == "valid" and tests["failed"] > 0:
            result, phase = "failure", "test"
    else:
        tests, junit_status = dict(ZERO_TESTS), "not_run"

    package_name = package_hash = None
    if outcomes["build_package"] == "failure":
        package_status = "build_failed"
    elif outcomes["build_package"] == "success":
        if checkout:
            expected = f"persian-gravity-{checkout[:7]}.zip"
            package_hash, package_status = inspect_package(os.path.join(args.package_dir, expected))
            if package_status == "valid":
                package_name = expected
        else:
            package_status = "missing"
    else:
        package_status = "not_run"

    record: dict[str, object] = {
        "job_result": result,
        "checkout_sha": checkout,
        "failed_phase": phase,
        "environment": {
            "runner": args.runner or RUNNERS[platform],
            "php": args.php_version,
        },
        "tests": tests,
        "package": {"name": package_name, "sha256": package_hash},
        "junit_status": junit_status,
        "package_status": package_status,
        "step_outcomes": outcomes,
    }
    run_id, run_attempt = _current_run_meta()
    if run_id:
        record["run_id"] = run_id
    if run_attempt is not None:
        record["run_attempt"] = run_attempt
    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    with open(args.output, "w", encoding="utf-8", newline="\n") as stream:
        json.dump(record, stream, indent=2)
        stream.write("\n")
    return 0


def _classify_aux_steps(
    job: str,
    steps: dict[str, str],
    junit_status: str,
    tests: dict[str, int],
) -> tuple[str, str | None, str | None]:
    """Return (classification, failed_category, failed_step) for quality/unit jobs."""
    if job == "quality":
        for step in QUALITY_CHECK_STEPS:
            if steps.get(step) == "failure":
                return "TEST_FAILED", "check", step
        for step in QUALITY_SETUP_STEPS:
            if steps.get(step) == "failure":
                return "INFRA_FAILED", "setup", step
        all_steps = QUALITY_SETUP_STEPS + QUALITY_CHECK_STEPS
        if any(steps.get(step) == "cancelled" for step in all_steps):
            return "HOLD", None, None
        if all(steps.get(step) == "success" for step in all_steps) and all(
            value == "success" for value in steps.values()
        ):
            return "PASS", None, None
        return "HOLD", None, None

    if steps.get("i18n_test") == "failure":
        return "TEST_FAILED", "check", "i18n_test"
    phpunit_outcome = steps.get("phpunit")
    if phpunit_outcome in {"success", "failure"} and junit_status == "valid" and (
        tests["failed"] > 0 or (tests["total"] > 0 and tests["passed"] == 0)
    ):
        return "TEST_FAILED", "test", "phpunit"
    for step in UNIT_SETUP_STEPS:
        if steps.get(step) == "failure":
            return "INFRA_FAILED", "setup", step
    if phpunit_outcome in {"success", "failure"}:
        if phpunit_outcome == "failure":
            return "INFRA_FAILED", "process", "phpunit"
        if (
            phpunit_outcome == "success"
            and junit_status == "valid"
            and tests["passed"] > 0
            and all(steps.get(step) == "success" for step in UNIT_SETUP_STEPS + UNIT_CHECK_STEPS)
            and all(value == "success" for value in steps.values())
        ):
            return "PASS", None, None
        return "HOLD", None, None
    return "HOLD", None, None


def collect_aux(args: argparse.Namespace) -> int:
    job = args.job
    variant = args.variant if job == "unit" else None
    step_names = (
        QUALITY_SETUP_STEPS + QUALITY_CHECK_STEPS
        if job == "quality"
        else UNIT_SETUP_STEPS + UNIT_CHECK_STEPS
    )
    steps = {
        step: os.getenv(f"CI_STEP_{step.upper()}_OUTCOME", "").strip().lower()
        for step in step_names
    }
    checkout = git_head()

    tests = dict(ZERO_TESTS)
    junit_status = "not_run"
    if job == "unit" and steps.get("phpunit") in {"success", "failure"}:
        if args.junit:
            junit = parse_junit(args.junit)
            tests, junit_status = junit.tests, junit.status
        else:
            junit_status = "missing"

    classification, failed_category, failed_step = _classify_aux_steps(
        job, steps, junit_status, tests
    )
    record: dict[str, object] = {
        "job": job,
        "variant": variant,
        "checkout_sha": checkout,
        "classification": classification,
        "failed_category": failed_category,
        "failed_step": failed_step,
        "step_outcomes": steps,
    }
    if job == "unit":
        record["junit_status"] = junit_status
        record["tests"] = tests
    run_id, run_attempt = _current_run_meta()
    if run_id:
        record["run_id"] = run_id
    if run_attempt is not None:
        record["run_attempt"] = run_attempt

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    with open(args.output, "w", encoding="utf-8", newline="\n") as stream:
        json.dump(record, stream, indent=2)
        stream.write("\n")
    return 0


def valid_tests(raw: object) -> tuple[dict[str, int], bool]:
    if not isinstance(raw, dict):
        return dict(ZERO_TESTS), False
    keys = ("total", "passed", "failed", "skipped")
    if not all(valid_int(raw.get(key)) for key in keys):
        return dict(ZERO_TESTS), False
    values = {key: raw[key] for key in keys}
    valid = values["total"] == values["passed"] + values["failed"] + values["skipped"]
    return (values, True) if valid else (dict(ZERO_TESTS), False)


def valid_package(raw: object, head: str | None) -> tuple[dict[str, str | None], bool]:
    if not isinstance(raw, dict) or not head:
        return {"name": None, "sha256": None}, False
    name, digest = raw.get("name"), sha256(raw.get("sha256"))
    expected = f"persian-gravity-{head[:7]}.zip"
    ok = name == expected and digest is not None
    return {"name": name if isinstance(name, str) else None, "sha256": digest}, ok


def fallback(platform: str, job_result: str) -> dict[str, object]:
    if job_result not in JOB_RESULTS:
        job_result = "skipped"
    return {
        "job_result": job_result,
        "checkout_sha": None,
        "failed_phase": None,
        "environment": {"runner": RUNNERS[platform], "php": "8.2"},
        "tests": dict(ZERO_TESTS),
        "package": {"name": None, "sha256": None},
    }


def _junit_status_consistent(status: str, tests: dict[str, int]) -> bool:
    if status == "valid":
        return tests["total"] > 0
    return tests["total"] == 0


def load_platform(
    platform: str,
    path: str,
    workflow_result: str,
    head: str | None,
    expected_run_id: str = "",
    expected_attempt: int | None = None,
    expected_dir_attempt: int | None = None,
    run_identity_known: bool = True,
) -> tuple[dict[str, object], str, bool]:
    """Adjudicate a platform record in strict relevance-before-verdict order.

    Sequence:
    1. Validate record JSON shape.
    2. Validate job_result, failed_phase, and run_id/run_attempt binding.
    3. Validate platform identity and expected environment.
    4. Bind checkout_sha to the expected tested Subject.
    5. Validate test-count structure, arithmetic, and optional junit_status.
    6. Validate semantic test result and failure classification.
    7. Validate package identity/hash where required for PASS.
    8. Return PASS when all required evidence is valid and passing.
    """
    workflow_result = (workflow_result or "").strip().lower()
    workflow_known = workflow_result in JOB_RESULTS
    wf_incomplete = (workflow_result == "cancelled") or (not workflow_known)
    empty = fallback(platform, workflow_result)

    # 1. Record JSON shape (missing/malformed JSON is unresolved HOLD, not fabricated INFRA_FAILED).
    if not path or not os.path.isfile(path):
        return empty, "HOLD", True
    try:
        with open(path, encoding="utf-8") as stream:
            raw = json.load(stream)
    except (OSError, ValueError):
        return empty, "HOLD", True
    if not isinstance(raw, dict):
        return empty, "HOLD", True

    # 2. job_result and failed_phase.
    job = raw.get("job_result")
    if not isinstance(job, str) or job.strip().lower() not in JOB_RESULTS:
        return empty, "HOLD", True
    job = job.strip().lower()
    effective = workflow_result if workflow_known else job
    if workflow_result == "success":
        effective = job

    phase = raw.get("failed_phase")
    phase_ok = phase is None or (isinstance(phase, str) and phase in PHASES)

    has_step_outcomes = "step_outcomes" in raw
    step_outcomes: dict[str, str] | None = None
    steps_valid = True
    if has_step_outcomes:
        raw_steps = raw.get("step_outcomes")
        if isinstance(raw_steps, dict) and all(
            isinstance(k, str) and isinstance(v, str) for k, v in raw_steps.items()
        ):
            step_outcomes = {k: v.strip().lower() for k, v in raw_steps.items()}
        else:
            steps_valid = False

    junit_status: str | None = None
    junit_invalid = False
    if "junit_status" in raw:
        raw_junit_status = raw.get("junit_status")
        if isinstance(raw_junit_status, str) and raw_junit_status in JUNIT_STATUSES:
            junit_status = raw_junit_status
        else:
            junit_invalid = True

    package_status: str | None = None
    package_status_invalid = False
    if "package_status" in raw:
        raw_pkg_status = raw.get("package_status")
        if isinstance(raw_pkg_status, str) and raw_pkg_status in PACKAGE_STATUSES:
            package_status = raw_pkg_status
        else:
            package_status_invalid = True

    # 3. Platform identity and expected environment (preserve observed values).
    env = raw.get("environment")
    runner = env.get("runner") if isinstance(env, dict) else None
    php = env.get("php") if isinstance(env, dict) else None
    env_ok = runner == RUNNERS[platform] and php == "8.2"

    raw_checkout = raw.get("checkout_sha")
    checkout = sha40(raw_checkout)
    tests, tests_ok = valid_tests(raw.get("tests"))
    package, package_ok = valid_package(raw.get("package"), head)
    normalized: dict[str, object] = {
        "job_result": effective,
        "checkout_sha": checkout,
        "failed_phase": phase if phase_ok else None,
        "environment": {
            "runner": runner if isinstance(runner, str) else None,
            "php": php if isinstance(php, str) else None,
        },
        "tests": tests,
        "package": package,
    }

    if workflow_result == "skipped":
        return normalized, "HOLD", True

    binding_ok, is_prior_attempt = _validate_run_binding(
        raw,
        expected_run_id,
        expected_attempt,
        expected_dir_attempt=expected_dir_attempt,
        run_identity_known=run_identity_known,
    )
    if not binding_ok:
        return normalized, "HOLD", True

    def finalize(verdict: str, incomplete: bool) -> tuple[dict[str, object], str, bool]:
        if is_prior_attempt and (verdict != "PASS" or incomplete or workflow_result != "success"):
            return normalized, "HOLD", True
        return normalized, verdict, incomplete

    if not env_ok:
        return normalized, "HOLD", True

    # 4. Subject (checkout_sha) binding.
    if not head:
        return normalized, "HOLD", True
    if (
        raw_checkout is None
        and phase_ok
        and phase == "setup"
        and effective == "failure"
        and workflow_result != "success"
        and isinstance(step_outcomes, dict)
        and step_outcomes.get("checkout") == "failure"
    ):
        return finalize("INFRA_FAILED", wf_incomplete)
    if checkout is None or checkout != head:
        return normalized, "HOLD", True

    # 5. Test-count structure, arithmetic, and optional junit_status consistency.
    if not tests_ok:
        return normalized, "HOLD", True
    if junit_status is not None and not _junit_status_consistent(junit_status, tests):
        junit_invalid = True
    if (
        step_outcomes is not None
        and step_outcomes.get("phpunit") not in {"success", "failure"}
        and (junit_status not in {None, "not_run"} or tests["total"] > 0)
    ):
        return normalized, "HOLD", True
    junit_valid_for_counts = (not junit_invalid) and (junit_status in {None, "valid"})

    # 6. Semantic test result and failure classification.
    required_setup_steps = (
        ("checkout", "restore_bytes", "setup_php", "composer_install")
        if platform == "windows"
        else ("checkout", "setup_php", "composer_install")
    )
    setup_incomplete = (not steps_valid) or (
        step_outcomes is not None
        and any(step_outcomes.get(key) != "success" for key in required_setup_steps)
    )
    if junit_valid_for_counts and tests["failed"] > 0:
        return finalize(
            "TEST_FAILED",
            (not phase_ok) or setup_incomplete or wf_incomplete or (workflow_result == "success"),
        )
    if (
        junit_valid_for_counts
        and tests["total"] > 0
        and tests["passed"] == 0
        and tests["failed"] == 0
    ):
        return finalize("TEST_FAILED", (not phase_ok) or setup_incomplete or wf_incomplete)

    if effective == "failure" and phase_ok and phase == "setup":
        if has_step_outcomes:
            if not steps_valid or step_outcomes is None:
                return normalized, "HOLD", True
            if any(step_outcomes.get(key) == "failure" for key in PLATFORM_SETUP_KEYS):
                return finalize("INFRA_FAILED", wf_incomplete)
            return normalized, "HOLD", True
        return finalize("INFRA_FAILED", wf_incomplete)

    if (
        effective == "failure"
        and isinstance(step_outcomes, dict)
        and step_outcomes.get("phpunit") == "failure"
    ):
        if junit_valid_for_counts and tests["total"] > 0 and tests["failed"] == 0:
            return finalize("INFRA_FAILED", (not phase_ok) or (not steps_valid) or wf_incomplete)
        return finalize("INFRA_FAILED", True)

    if effective == "failure" and (
        package_status == "build_failed"
        or (isinstance(step_outcomes, dict) and step_outcomes.get("build_package") == "failure")
    ):
        if (
            step_outcomes is not None
            and package_status is not None
            and (step_outcomes.get("build_package") == "failure") != (package_status == "build_failed")
        ):
            return normalized, "HOLD", True
        tests_observed_pass = (
            junit_valid_for_counts
            and tests["total"] > 0
            and tests["passed"] > 0
            and tests["failed"] == 0
        )
        return finalize("INFRA_FAILED", (not tests_observed_pass) or (not phase_ok) or (not steps_valid) or wf_incomplete)

    if effective == "failure" and job == "success":
        if not steps_valid or (
            step_outcomes is not None and not all(value == "success" for value in step_outcomes.values())
        ):
            return normalized, "HOLD", True
        has_valid_executed_tests = (
            junit_valid_for_counts
            and tests["total"] > 0
            and (tests["passed"] + tests["failed"]) > 0
        )
        return finalize("INFRA_FAILED", (not has_valid_executed_tests) or (not phase_ok) or wf_incomplete)

    if effective != "success" or workflow_result != "success":
        return normalized, "HOLD", True

    if not phase_ok or phase is not None or not steps_valid or step_outcomes is None:
        return normalized, "HOLD", True
    core_steps = (
        ("checkout", "restore_bytes", "setup_php", "composer_install", "phpunit", "build_package")
        if platform == "windows"
        else ("checkout", "setup_php", "composer_install", "phpunit", "build_package")
    )
    if not all(step_outcomes.get(key) == "success" for key in core_steps):
        return normalized, "HOLD", True
    if not all(value == "success" for value in step_outcomes.values()):
        return normalized, "HOLD", True
    if junit_invalid or junit_status != "valid":
        return normalized, "HOLD", True
    if tests["total"] <= 0 or (tests["passed"] + tests["failed"]) <= 0:
        return normalized, "HOLD", True

    # 7. Package identity/hash required for PASS.
    if not package_ok or package_status_invalid or package_status != "valid":
        return normalized, "HOLD", True

    # 8. PASS.
    return finalize("PASS", False)


def load_aux_record(
    path: str,
    expected_job: str,
    expected_variant: str | None,
    workflow_result: str,
    head: str | None,
    expected_run_id: str = "",
    expected_attempt: int | None = None,
    require_workflow_result: bool = True,
    expected_dir_attempt: int | None = None,
    run_identity_known: bool = True,
) -> tuple[str, bool]:
    workflow_result = (workflow_result or "").strip().lower()
    if workflow_result == "skipped":
        return "HOLD", True
    wf_incomplete = (workflow_result == "cancelled") or (
        require_workflow_result and workflow_result not in JOB_RESULTS
    )
    if not path or not os.path.isfile(path):
        return "HOLD", True
    try:
        with open(path, encoding="utf-8") as stream:
            raw = json.load(stream)
    except (OSError, ValueError):
        return "HOLD", True
    if not isinstance(raw, dict):
        return "HOLD", True
    if raw.get("job") != expected_job or raw.get("variant") != expected_variant:
        return "HOLD", True

    binding_ok, is_prior_attempt = _validate_run_binding(
        raw,
        expected_run_id,
        expected_attempt,
        expected_dir_attempt=expected_dir_attempt,
        run_identity_known=run_identity_known,
    )
    if not binding_ok:
        return "HOLD", True

    raw_steps = raw.get("step_outcomes")
    if not isinstance(raw_steps, dict) or not all(
        isinstance(k, str) and isinstance(v, str) for k, v in raw_steps.items()
    ):
        return "HOLD", True
    steps = {k: v.strip().lower() for k, v in raw_steps.items()}

    if not head:
        return "HOLD", True
    raw_checkout = raw.get("checkout_sha")
    if raw_checkout is None and steps.get("checkout") == "failure":
        if is_prior_attempt or workflow_result == "success":
            return "HOLD", True
        return "INFRA_FAILED", wf_incomplete
    checkout = sha40(raw_checkout)
    if checkout is None or checkout != head:
        return "HOLD", True

    if expected_job == "quality":
        classification, _, _ = _classify_aux_steps("quality", steps, "not_run", ZERO_TESTS)
        if classification == "PASS":
            if not require_workflow_result:
                return "PASS", False
            if workflow_result == "success":
                return "PASS", False
            if workflow_result == "failure":
                return ("HOLD", True) if is_prior_attempt else ("INFRA_FAILED", False)
            return "HOLD", True
        if classification in {"TEST_FAILED", "INFRA_FAILED"}:
            if is_prior_attempt:
                return "HOLD", True
            return classification, wf_incomplete or (workflow_result == "success")
        return "HOLD", True

    tests, tests_ok = valid_tests(raw.get("tests"))
    junit_status = raw.get("junit_status")
    if not tests_ok or not isinstance(junit_status, str) or junit_status not in JUNIT_STATUSES:
        return "HOLD", True
    if not _junit_status_consistent(junit_status, tests):
        return "HOLD", True
    if steps.get("phpunit") not in {"success", "failure"} and junit_status != "not_run":
        return "HOLD", True

    classification, failed_category, failed_step = _classify_aux_steps("unit", steps, junit_status, tests)
    if classification == "PASS":
        if not require_workflow_result:
            return "PASS", False
        if workflow_result == "success":
            return "PASS", False
        if workflow_result == "failure":
            return ("HOLD", True) if is_prior_attempt else ("INFRA_FAILED", False)
        return "HOLD", True
    if classification == "TEST_FAILED":
        if is_prior_attempt:
            return "HOLD", True
        if failed_step == "phpunit":
            prior_incomplete = any(steps.get(s) != "success" for s in UNIT_SETUP_STEPS + ("i18n_test",))
        elif failed_step == "i18n_test":
            prior_incomplete = any(steps.get(s) != "success" for s in UNIT_SETUP_STEPS)
        else:
            prior_incomplete = True
        return "TEST_FAILED", prior_incomplete or wf_incomplete or (workflow_result == "success")
    if classification == "INFRA_FAILED":
        if is_prior_attempt:
            return "HOLD", True
        if failed_category == "process":
            prior_incomplete = any(steps.get(s) != "success" for s in UNIT_SETUP_STEPS + ("i18n_test",))
            incomplete = (
                not (junit_status == "valid" and tests["total"] > 0 and tests["failed"] == 0)
            ) or prior_incomplete or wf_incomplete or (workflow_result == "success")
            return "INFRA_FAILED", incomplete
        return "INFRA_FAILED", wf_incomplete or (workflow_result == "success")
    return "HOLD", True


def adjudicate_quality(
    workflow_result: str,
    quality_json: str,
    head: str | None,
    expected_run_id: str = "",
    expected_attempt: int | None = None,
    run_identity_known: bool = True,
) -> tuple[str, bool]:
    workflow_result = (workflow_result or "").strip().lower()
    if not quality_json:
        return "HOLD", True
    resolved, dir_attempt = resolve_record_entry(
        quality_json, "aux-quality", "aux-quality.json", expected_attempt
    )
    return load_aux_record(
        resolved,
        "quality",
        None,
        workflow_result,
        head,
        expected_run_id=expected_run_id,
        expected_attempt=expected_attempt,
        require_workflow_result=True,
        expected_dir_attempt=dir_attempt,
        run_identity_known=run_identity_known,
    )


def combine_verdicts(verdicts: list[str] | tuple[str, ...]) -> str:
    if "TEST_FAILED" in verdicts:
        return "TEST_FAILED"
    if "INFRA_FAILED" in verdicts:
        return "INFRA_FAILED"
    if "HOLD" in verdicts:
        return "HOLD"
    return "PASS"


def _is_prior_attempt_file(path: str, expected_attempt: int | None) -> bool:
    if expected_attempt is None or not path or not os.path.isfile(path):
        return False
    try:
        with open(path, encoding="utf-8") as stream:
            raw = json.load(stream)
    except (OSError, ValueError):
        return False
    if not isinstance(raw, dict):
        return False
    rec_attempt = raw.get("run_attempt")
    return valid_int(rec_attempt) and rec_attempt >= 1 and rec_attempt < expected_attempt


def adjudicate_unit(
    workflow_result: str,
    unit_dir: str,
    head: str | None,
    expected_run_id: str = "",
    expected_attempt: int | None = None,
    run_identity_known: bool = True,
) -> tuple[str, bool]:
    workflow_result = (workflow_result or "").strip().lower()
    if workflow_result == "skipped":
        return "HOLD", True
    if not unit_dir:
        return "HOLD", True

    verdicts: list[str] = []
    any_incomplete = False
    all_prior_attempts = expected_attempt is not None
    for variant in UNIT_VARIANTS:
        path, dir_attempt = resolve_record_entry(
            unit_dir, f"aux-unit-{variant}", f"aux-unit-{variant}.json", expected_attempt
        )
        # Evaluate each matrix leg independently; apply matrix-wide workflow_result
        # only after all 4 legs are combined so passing legs cannot fabricate INFRA_FAILED.
        verdict, inc = load_aux_record(
            path,
            "unit",
            variant,
            "",
            head,
            expected_run_id=expected_run_id,
            expected_attempt=expected_attempt,
            require_workflow_result=False,
            expected_dir_attempt=dir_attempt,
            run_identity_known=run_identity_known,
        )
        verdicts.append(verdict)
        if inc:
            any_incomplete = True
        if expected_attempt is not None and not _is_prior_attempt_file(path, expected_attempt):
            all_prior_attempts = False

    combined = combine_verdicts(verdicts)
    if workflow_result == "cancelled":
        any_incomplete = True
    if combined == "PASS" and not any_incomplete:
        if workflow_result == "success":
            return "PASS", False
        if workflow_result == "failure":
            return ("HOLD", True) if all_prior_attempts else ("INFRA_FAILED", False)
        return "HOLD", True
    if workflow_result not in JOB_RESULTS:
        any_incomplete = True
    return combined, any_incomplete


def resolve_identity(
    event: str,
    head_raw: str,
    source_head_raw: str,
    base_raw: str,
    tested_merge_raw: str,
) -> dict[str, object]:
    """Resolve distinct PR vs push/workflow_dispatch identity fields while preserving head_sha."""
    head = sha40(head_raw)
    if event not in SUPPORTED_EVENTS:
        return {
            "head_sha": head or head_raw,
            "source_head_sha": sha40(source_head_raw),
            "base_sha": sha40(base_raw),
            "tested_merge_sha": sha40(tested_merge_raw),
            "expected_subject": None,
            "identity_incomplete": True,
        }
    if event == "pull_request":
        source_head_sha = sha40(source_head_raw)
        base_sha = sha40(base_raw)
        tested_merge_sha = sha40(tested_merge_raw)
        expected_subject = (
            tested_merge_sha if (head and tested_merge_sha and tested_merge_sha == head) else None
        )
        identity_incomplete = (
            expected_subject is None or source_head_sha is None or base_sha is None
        )
    else:
        source_head_sha = sha40(source_head_raw)
        base_sha = None
        tested_merge_sha = None
        expected_subject = head
        identity_incomplete = (
            head is None
            or source_head_sha != head
            or bool(base_raw.strip())
            or bool(tested_merge_raw.strip())
        )
    return {
        "head_sha": head or head_raw,
        "source_head_sha": source_head_sha,
        "base_sha": base_sha,
        "tested_merge_sha": tested_merge_sha,
        "expected_subject": expected_subject,
        "identity_incomplete": identity_incomplete,
    }


def gate_passes(outcome: str | None, execution_state: str) -> bool:
    return outcome == "PASS" and execution_state == "complete"


def aggregate(args: argparse.Namespace) -> int:
    event = os.getenv("CI_EVENT", "").strip()
    identity = resolve_identity(
        event=event,
        head_raw=os.getenv("CI_HEAD_SHA", ""),
        source_head_raw=os.getenv("CI_SOURCE_HEAD_SHA", ""),
        base_raw=os.getenv("CI_BASE_SHA", ""),
        tested_merge_raw=os.getenv("CI_TESTED_MERGE_SHA", ""),
    )
    expected_subject = identity["expected_subject"]
    assert expected_subject is None or isinstance(expected_subject, str)
    identity_incomplete = bool(identity["identity_incomplete"])

    run_id_raw = os.getenv("CI_RUN_ID")
    run_id = run_id_raw.strip() if isinstance(run_id_raw, str) else ""
    run_id_valid = bool(run_id) and not any(ch.isspace() for ch in run_id)
    if not run_id_valid:
        identity_incomplete = True

    attempt_env = os.getenv("CI_RUN_ATTEMPT")
    parsed_attempt = (
        _parse_positive_int(attempt_env)
        if (attempt_env is not None and attempt_env.strip())
        else None
    )
    if parsed_attempt is None:
        attempt = 1
        attempt_known = False
        identity_incomplete = True
    else:
        attempt = parsed_attempt
        attempt_known = True

    run_identity_known = run_id_valid and attempt_known

    ubuntu_path, ubuntu_dir_attempt = resolve_record_entry(
        args.ubuntu_json, "platform-ubuntu", "platform-ubuntu.json", attempt
    )
    windows_path, windows_dir_attempt = resolve_record_entry(
        args.windows_json, "platform-windows", "platform-windows.json", attempt
    )
    ubuntu, uv, ubuntu_incomplete = load_platform(
        "ubuntu",
        ubuntu_path,
        os.getenv("CI_UBUNTU_JOB_RESULT", ""),
        expected_subject,
        expected_run_id=run_id,
        expected_attempt=attempt,
        expected_dir_attempt=ubuntu_dir_attempt,
        run_identity_known=run_identity_known,
    )
    windows, wv, windows_incomplete = load_platform(
        "windows",
        windows_path,
        os.getenv("CI_WINDOWS_JOB_RESULT", ""),
        expected_subject,
        expected_run_id=run_id,
        expected_attempt=attempt,
        expected_dir_attempt=windows_dir_attempt,
        run_identity_known=run_identity_known,
    )
    qv, quality_incomplete = adjudicate_quality(
        os.getenv("CI_QUALITY_RESULT", ""),
        args.quality_json,
        expected_subject,
        expected_run_id=run_id,
        expected_attempt=attempt,
        run_identity_known=run_identity_known,
    )
    unv, unit_incomplete = adjudicate_unit(
        os.getenv("CI_UNIT_RESULT", ""),
        args.unit_dir,
        expected_subject,
        expected_run_id=run_id,
        expected_attempt=attempt,
        run_identity_known=run_identity_known,
    )
    verdicts = (uv, wv, qv, unv)
    combined = combine_verdicts(verdicts)

    if combined == "TEST_FAILED":
        outcome: str | None = "TEST_FAILED"
    elif combined == "INFRA_FAILED":
        outcome = "INFRA_FAILED"
    elif combined == "HOLD" or identity_incomplete:
        outcome = None
    else:
        outcome = "PASS"

    execution_state = (
        "incomplete"
        if (
            combined == "HOLD"
            or ubuntu_incomplete
            or windows_incomplete
            or quality_incomplete
            or unit_incomplete
            or identity_incomplete
        )
        else "complete"
    )
    root_checkout = (
        expected_subject
        if (
            expected_subject
            and uv == "PASS"
            and wv == "PASS"
            and ubuntu["checkout_sha"] == expected_subject
            and windows["checkout_sha"] == expected_subject
        )
        else None
    )
    finished = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    head_for_artifact = sha40(identity["head_sha"])

    document = {
        "schema": "ci-result/2",
        "execution_state": execution_state,
        "outcome": outcome,
        "head_sha": identity["head_sha"],
        "source_head_sha": identity["source_head_sha"],
        "base_sha": identity["base_sha"],
        "tested_merge_sha": identity["tested_merge_sha"],
        "checkout_sha": root_checkout,
        "branch": os.getenv("CI_BRANCH", ""),
        "event": event,
        "run_id": run_id,
        "run_attempt": attempt,
        "finished_at": finished,
        "platforms": {"ubuntu": ubuntu, "windows": windows},
    }
    artifact = f"ci-result_{head_for_artifact[:7] if head_for_artifact else '0000000'}_a{attempt}"
    os.makedirs(args.output_dir, exist_ok=True)
    with open(os.path.join(args.output_dir, "ci-result.json"), "w", encoding="utf-8", newline="\n") as stream:
        json.dump(document, stream, indent=2)
        stream.write("\n")

    output = os.getenv("GITHUB_OUTPUT")
    if output:
        with open(output, "a", encoding="utf-8", newline="\n") as stream:
            stream.write(f"artifact_name={artifact}\n")
            stream.write(f"outcome={outcome or ''}\n")
            stream.write(f"execution_state={execution_state}\n")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="ci-result/2 collector and aggregator")
    sub = parser.add_subparsers(dest="command", required=True)

    collect_parser = sub.add_parser("collect")
    collect_parser.add_argument("--platform", choices=("ubuntu", "windows"), required=True)
    collect_parser.add_argument("--runner", default="")
    collect_parser.add_argument("--php-version", default="8.2")
    collect_parser.add_argument("--junit", default="junit.xml")
    collect_parser.add_argument("--package-dir", required=True)
    collect_parser.add_argument("--output", required=True)
    collect_parser.set_defaults(func=collect)

    collect_aux_parser = sub.add_parser("collect-aux")
    collect_aux_parser.add_argument("--job", choices=("quality", "unit"), required=True)
    collect_aux_parser.add_argument("--variant", default="")
    collect_aux_parser.add_argument("--junit", default="")
    collect_aux_parser.add_argument("--output", required=True)
    collect_aux_parser.set_defaults(func=collect_aux)

    aggregate_parser = sub.add_parser("aggregate")
    aggregate_parser.add_argument("--ubuntu-json", required=True)
    aggregate_parser.add_argument("--windows-json", required=True)
    aggregate_parser.add_argument("--quality-json", default="")
    aggregate_parser.add_argument("--unit-dir", default="")
    aggregate_parser.add_argument("--output-dir", required=True)
    aggregate_parser.set_defaults(func=aggregate)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
