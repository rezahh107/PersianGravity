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
import xml.etree.ElementTree as ET

SHA40 = re.compile(r"^[0-9a-f]{40}$")
SHA256 = re.compile(r"^[0-9a-f]{64}$")
PHASES = {"setup", "build", "test"}
JOB_RESULTS = {"success", "failure", "cancelled", "skipped"}
RUNNERS = {"ubuntu": "ubuntu-24.04", "windows": "windows-2025"}
ZERO_TESTS = {"total": 0, "passed": 0, "failed": 0, "skipped": 0}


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


def file_sha256(path: str) -> str | None:
    if not path or not os.path.isfile(path):
        return None
    digest = hashlib.sha256()
    size = 0
    try:
        with open(path, "rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                size += len(chunk)
                digest.update(chunk)
    except OSError:
        return None
    return digest.hexdigest() if size else None


def xml_int(node: ET.Element, key: str, required: bool = False) -> int | None:
    raw = node.attrib.get(key)
    if raw is None:
        return None if required else 0
    return int(raw) if re.fullmatch(r"\d+", raw.strip()) else None


def parse_junit(path: str) -> tuple[dict[str, int], bool]:
    """Sum only direct root suites; nested PHPUnit suites are included in their parent."""
    if not path or not os.path.isfile(path):
        return dict(ZERO_TESTS), False
    try:
        root = ET.parse(path).getroot()
    except (OSError, ET.ParseError):
        return dict(ZERO_TESTS), False

    if root.tag == "testsuites":
        suites = [node for node in root if node.tag == "testsuite"]
    elif root.tag == "testsuite":
        suites = [root]
    else:
        return dict(ZERO_TESTS), False

    total = failed = skipped = 0
    for suite in suites:
        tests = xml_int(suite, "tests", required=True)
        failures = xml_int(suite, "failures")
        errors = xml_int(suite, "errors")
        omitted = xml_int(suite, "skipped")
        if None in (tests, failures, errors, omitted):
            return dict(ZERO_TESTS), False
        total += tests
        failed += failures + errors
        skipped += omitted

    passed = total - failed - skipped
    if passed < 0:
        return dict(ZERO_TESTS), False
    return {"total": total, "passed": passed, "failed": failed, "skipped": skipped}, True


def step_state(outcomes: dict[str, str]) -> tuple[str, str | None]:
    setup = ("checkout", "setup_php", "composer_install")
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
    outcomes = {
        "checkout": os.getenv("CI_CHECKOUT_OUTCOME", "").strip().lower(),
        "setup_php": os.getenv("CI_SETUP_PHP_OUTCOME", "").strip().lower(),
        "composer_install": os.getenv("CI_COMPOSER_OUTCOME", "").strip().lower(),
        "phpunit": os.getenv("CI_PHPUNIT_OUTCOME", "").strip().lower(),
        "build_package": os.getenv("CI_BUILD_OUTCOME", "").strip().lower(),
    }
    result, phase = step_state(outcomes)
    checkout = git_head()
    tests, junit_ok = parse_junit(args.junit)

    if outcomes["phpunit"] in {"success", "failure"} and not junit_ok:
        result, phase = "failure", "test"

    package_name = package_hash = None
    if outcomes["build_package"] == "success" and checkout:
        expected = f"persian-gravity-{checkout[:7]}.zip"
        package_hash = file_sha256(os.path.join(args.package_dir, expected))
        if package_hash:
            package_name = expected
        else:
            result, phase = "failure", "build"

    record = {
        "job_result": result,
        "checkout_sha": checkout,
        "failed_phase": phase,
        "environment": {
            "runner": args.runner or RUNNERS[platform],
            "php": args.php_version,
        },
        "tests": tests,
        "package": {"name": package_name, "sha256": package_hash},
    }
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


def load_platform(
    platform: str, path: str, workflow_result: str, head: str | None
) -> tuple[dict[str, object], str, bool]:
    workflow_result = (workflow_result or "").strip().lower()
    empty = fallback(platform, workflow_result)

    if not path or not os.path.isfile(path):
        return empty, "INFRA_FAILED" if workflow_result == "failure" else "INCOMPLETE", True
    try:
        with open(path, encoding="utf-8") as stream:
            raw = json.load(stream)
    except (OSError, ValueError):
        return empty, "INFRA_FAILED" if workflow_result == "failure" else "INCOMPLETE", True
    if not isinstance(raw, dict):
        return empty, "INFRA_FAILED" if workflow_result == "failure" else "INCOMPLETE", True

    job = raw.get("job_result")
    if not isinstance(job, str) or job.strip().lower() not in JOB_RESULTS:
        return empty, "INCOMPLETE", True
    job = job.strip().lower()
    effective = workflow_result if workflow_result in JOB_RESULTS else job
    if workflow_result == "success":
        effective = job

    checkout = sha40(raw.get("checkout_sha"))
    phase = raw.get("failed_phase")
    phase_ok = phase is None or (isinstance(phase, str) and phase in PHASES)
    env = raw.get("environment")
    runner = env.get("runner") if isinstance(env, dict) else None
    php = env.get("php") if isinstance(env, dict) else None
    env_ok = runner == RUNNERS[platform] and php == "8.2"
    if not env_ok:
        runner, php = RUNNERS[platform], "8.2"

    tests, tests_ok = valid_tests(raw.get("tests"))
    package, package_ok = valid_package(raw.get("package"), head)
    normalized = {
        "job_result": effective,
        "checkout_sha": checkout,
        "failed_phase": phase if phase_ok else None,
        "environment": {"runner": runner, "php": php},
        "tests": tests,
        "package": package,
    }

    if tests_ok and tests["failed"] > 0:
        return normalized, "TEST_FAILED", False

    if effective == "failure":
        if phase == "setup":
            return normalized, "INFRA_FAILED", False
        if phase in {"build", "test"}:
            return normalized, "TEST_FAILED", False
        if job == "success":
            return normalized, "INFRA_FAILED", False
        return normalized, "INCOMPLETE", True

    if effective != "success":
        if job == "failure" and phase == "setup":
            return normalized, "INFRA_FAILED", False
        if job == "failure" and phase in {"build", "test"}:
            return normalized, "TEST_FAILED", False
        return normalized, "INCOMPLETE", True

    if not phase_ok or phase is not None or not env_ok:
        return normalized, "INCOMPLETE", True
    if not head or checkout != head:
        return normalized, "INCOMPLETE", True
    if not tests_ok:
        return normalized, "TEST_FAILED", False
    if tests["total"] <= 0 or tests["passed"] + tests["failed"] <= 0 or tests["failed"] > 0:
        return normalized, "TEST_FAILED", False
    if not package_ok:
        return normalized, "TEST_FAILED", False
    return normalized, "PASS", False


def auxiliary(result: str) -> str:
    result = (result or "").strip().lower()
    if result == "success":
        return "PASS"
    if result == "failure":
        return "TEST_FAILED"
    return "INCOMPLETE"


def aggregate(args: argparse.Namespace) -> int:
    head = sha40(os.getenv("CI_HEAD_SHA", ""))
    attempt_raw = os.getenv("CI_RUN_ATTEMPT", "1")
    try:
        attempt = int(attempt_raw)
        if attempt < 1:
            raise ValueError
    except (ValueError, TypeError):
        attempt = 1

    ubuntu, uv, ubuntu_incomplete = load_platform(
        "ubuntu", args.ubuntu_json, os.getenv("CI_UBUNTU_JOB_RESULT", ""), head
    )
    windows, wv, windows_incomplete = load_platform(
        "windows", args.windows_json, os.getenv("CI_WINDOWS_JOB_RESULT", ""), head
    )
    verdicts = (
        uv, wv,
        auxiliary(os.getenv("CI_QUALITY_RESULT", "")),
        auxiliary(os.getenv("CI_UNIT_RESULT", "")),
    )

    if "TEST_FAILED" in verdicts:
        outcome = "TEST_FAILED"
    elif "INFRA_FAILED" in verdicts:
        outcome = "INFRA_FAILED"
    elif "INCOMPLETE" in verdicts:
        outcome = None
    else:
        outcome = "PASS"

    execution_state = (
        "incomplete"
        if "INCOMPLETE" in verdicts or ubuntu_incomplete or windows_incomplete
        else "complete"
    )
    root_checkout = head if (
        head and uv == "PASS" and wv == "PASS"
        and ubuntu["checkout_sha"] == head and windows["checkout_sha"] == head
    ) else None
    finished = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")

    document = {
        "schema": "ci-result/2",
        "execution_state": execution_state,
        "outcome": outcome,
        "head_sha": head or os.getenv("CI_HEAD_SHA", ""),
        "checkout_sha": root_checkout,
        "branch": os.getenv("CI_BRANCH", ""),
        "event": os.getenv("CI_EVENT", ""),
        "run_id": str(os.getenv("CI_RUN_ID", "")),
        "run_attempt": attempt,
        "finished_at": finished,
        "platforms": {"ubuntu": ubuntu, "windows": windows},
    }
    artifact = f"ci-result_{head[:7] if head else '0000000'}_a{attempt}"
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
    aggregate_parser = sub.add_parser("aggregate")
    aggregate_parser.add_argument("--ubuntu-json", required=True)
    aggregate_parser.add_argument("--windows-json", required=True)
    aggregate_parser.add_argument("--output-dir", required=True)
    aggregate_parser.set_defaults(func=aggregate)
    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
