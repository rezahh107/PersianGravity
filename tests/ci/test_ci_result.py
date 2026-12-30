#!/usr/bin/env python3
"""Standard-library unit tests for tools/ci/ci_result.py."""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from unittest import mock
import xml.etree.ElementTree as ET

REPO_ROOT = Path(__file__).resolve().parents[2]
MODULE_PATH = REPO_ROOT / "tools" / "ci" / "ci_result.py"
SPEC = importlib.util.spec_from_file_location("ci_result", MODULE_PATH)
assert SPEC is not None and SPEC.loader is not None
ci_result = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ci_result)

MERGE_SHA = "a" * 40
SOURCE_HEAD_SHA = "b" * 40
BASE_SHA = "c" * 40
OTHER_SHA = "d" * 40
PUSH_SHA = "e" * 40
VALID_PKG_SHA256 = "1" * 64


def write_text(path: Path, content: str) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8", newline="\n")
    return path


def write_json(path: Path, payload: object) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    return path


def valid_junit_xml(passed: int = 2, failed: int = 0, skipped: int = 0) -> str:
    total = passed + failed + skipped
    cases: list[str] = []
    for idx in range(passed):
        cases.append(f'<testcase name="test_pass_{idx}" class="SampleTest"/>')
    for idx in range(failed):
        cases.append(
            f'<testcase name="test_fail_{idx}" class="SampleTest">'
            f'<failure type="AssertionError">boom</failure>'
            f"</testcase>"
        )
    for idx in range(skipped):
        cases.append(
            f'<testcase name="test_skip_{idx}" class="SampleTest">'
            f'<skipped message="skip"/>'
            f"</testcase>"
        )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<testsuite name="Sample" tests="{total}" failures="{failed}" errors="0" skipped="{skipped}">'
        + "".join(cases)
        + "</testsuite>\n"
    )


def platform_record(
    platform: str = "ubuntu",
    *,
    checkout_sha: object = MERGE_SHA,
    job_result: str = "success",
    failed_phase: object = None,
    runner: object = None,
    php: object = "8.2",
    tests: object = None,
    junit_status: object = "valid",
    package: object = None,
    package_status: object = "valid",
    step_outcomes: object = None,
    omit_junit_status: bool = False,
    omit_package_status: bool = False,
    omit_step_outcomes: bool = False,
) -> dict[str, object]:
    default_runner = "ubuntu-24.04" if platform == "ubuntu" else "windows-2025"
    sha_for_pkg = checkout_sha if isinstance(checkout_sha, str) and len(checkout_sha) >= 7 else MERGE_SHA
    record: dict[str, object] = {
        "job_result": job_result,
        "checkout_sha": checkout_sha,
        "failed_phase": failed_phase,
        "environment": {
            "runner": default_runner if runner is None else runner,
            "php": php,
        },
        "tests": {"total": 3, "passed": 3, "failed": 0, "skipped": 0} if tests is None else tests,
        "package": (
            {"name": f"persian-gravity-{sha_for_pkg[:7]}.zip", "sha256": VALID_PKG_SHA256}
            if package is None
            else package
        ),
    }
    if not omit_junit_status:
        record["junit_status"] = junit_status
    if not omit_package_status:
        record["package_status"] = package_status
    if not omit_step_outcomes:
        default_steps: dict[str, str] = {"checkout": "success"}
        if platform == "windows":
            default_steps["restore_bytes"] = "success"
        default_steps.update(
            {
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "success",
                "build_package": "success",
            }
        )
        record["step_outcomes"] = default_steps if step_outcomes is None else step_outcomes
    return record


def quality_aux_record(
    checkout_sha: object = MERGE_SHA,
    overrides: dict[str, str] | None = None,
) -> dict[str, object]:
    steps = {step: "success" for step in ci_result.QUALITY_SETUP_STEPS + ci_result.QUALITY_CHECK_STEPS}
    if overrides:
        steps.update(overrides)
    return {
        "job": "quality",
        "variant": None,
        "checkout_sha": checkout_sha,
        "classification": "PASS",
        "failed_category": None,
        "failed_step": None,
        "step_outcomes": steps,
    }


def unit_aux_record(
    variant: str,
    checkout_sha: object = MERGE_SHA,
    *,
    overrides: dict[str, str] | None = None,
    junit_status: str = "valid",
    tests: dict[str, int] | None = None,
) -> dict[str, object]:
    steps = {step: "success" for step in ci_result.UNIT_SETUP_STEPS + ci_result.UNIT_CHECK_STEPS}
    if overrides:
        steps.update(overrides)
    return {
        "job": "unit",
        "variant": variant,
        "checkout_sha": checkout_sha,
        "classification": "PASS",
        "failed_category": None,
        "failed_step": None,
        "step_outcomes": steps,
        "junit_status": junit_status,
        "tests": {"total": 2, "passed": 2, "failed": 0, "skipped": 0} if tests is None else tests,
    }


class TestParseJUnit(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="ci-result-junit-")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def test_single_testsuite_all_passed(self) -> None:
        xml = write_text(self.root / "junit.xml", valid_junit_xml(passed=3, failed=0, skipped=0))
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "valid")
        self.assertTrue(res.ok)
        self.assertEqual(res.tests, {"total": 3, "passed": 3, "failed": 0, "skipped": 0})

    def test_testsuite_with_failure_testcase(self) -> None:
        xml = write_text(
            self.root / "junit.xml",
            '<testsuite name="S" tests="2" failures="1" errors="0" skipped="0">'
            '<testcase name="a"/>'
            '<testcase name="b"><failure type="AssertionError">fail</failure></testcase>'
            "</testsuite>",
        )
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "valid")
        self.assertEqual(res.tests, {"total": 2, "passed": 1, "failed": 1, "skipped": 0})

    def test_testsuite_with_error_testcase(self) -> None:
        xml = write_text(
            self.root / "junit.xml",
            '<testsuite name="S" tests="2" failures="0" errors="1" skipped="0">'
            '<testcase name="a"/>'
            '<testcase name="b"><error type="RuntimeException">err</error></testcase>'
            "</testsuite>",
        )
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "valid")
        self.assertEqual(res.tests, {"total": 2, "passed": 1, "failed": 1, "skipped": 0})

    def test_testsuite_with_skipped_testcase(self) -> None:
        xml = write_text(
            self.root / "junit.xml",
            '<testsuite name="S" tests="2" failures="0" errors="0" skipped="1">'
            '<testcase name="a"/>'
            '<testcase name="b"><skipped/></testcase>'
            "</testsuite>",
        )
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "valid")
        self.assertEqual(res.tests, {"total": 2, "passed": 1, "failed": 0, "skipped": 1})

    def test_testcase_with_failure_and_skipped_counted_once_as_failed(self) -> None:
        xml = write_text(
            self.root / "junit.xml",
            '<testsuite name="S" tests="1" failures="1" errors="0" skipped="0">'
            '<testcase name="a"><failure>bad</failure><skipped/></testcase>'
            "</testsuite>",
        )
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "valid")
        self.assertEqual(res.tests, {"total": 1, "passed": 0, "failed": 1, "skipped": 0})

    def test_testcase_with_failure_and_error_counted_once_as_failed(self) -> None:
        xml = write_text(
            self.root / "junit.xml",
            '<testsuite name="S" tests="1" failures="1" errors="0" skipped="0">'
            '<testcase name="a"><failure>bad</failure><error>err</error></testcase>'
            "</testsuite>",
        )
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "valid")
        self.assertEqual(res.tests, {"total": 1, "passed": 0, "failed": 1, "skipped": 0})

    def test_testcase_with_failure_and_error_double_declared_is_rejected(self) -> None:
        xml = write_text(
            self.root / "junit.xml",
            '<testsuite name="S" tests="1" failures="1" errors="1" skipped="0">'
            '<testcase name="a"><failure>bad</failure><error>err</error></testcase>'
            "</testsuite>",
        )
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "malformed")
        self.assertFalse(res.ok)

    def test_multiple_direct_suites_under_testsuites_without_root_attrs(self) -> None:
        xml = write_text(
            self.root / "junit.xml",
            "<testsuites>"
            '<testsuite name="A" tests="2" failures="0" errors="0" skipped="1">'
            '<testcase name="a1"/><testcase name="a2"><skipped/></testcase>'
            "</testsuite>"
            '<testsuite name="B" tests="2" failures="1" errors="0" skipped="0">'
            '<testcase name="b1"/><testcase name="b2"><failure>x</failure></testcase>'
            "</testsuite>"
            "</testsuites>",
        )
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "valid")
        self.assertEqual(res.tests, {"total": 4, "passed": 2, "failed": 1, "skipped": 1})

    def test_multiple_direct_suites_with_matching_root_attrs(self) -> None:
        xml = write_text(
            self.root / "junit.xml",
            '<testsuites tests="3" failures="1" errors="1" skipped="0">'
            '<testsuite name="A" tests="2" failures="1" errors="0" skipped="0">'
            '<testcase name="a1"/><testcase name="a2"><failure>x</failure></testcase>'
            "</testsuite>"
            '<testsuite name="B" tests="1" failures="0" errors="1" skipped="0">'
            '<testcase name="b1"><error>y</error></testcase>'
            "</testsuite>"
            "</testsuites>",
        )
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "valid")
        self.assertEqual(res.tests, {"total": 3, "passed": 1, "failed": 2, "skipped": 0})

    def test_nested_suites_without_double_counting(self) -> None:
        xml = write_text(
            self.root / "junit.xml",
            '<testsuites tests="4" failures="1" errors="1" skipped="1">'
            '<testsuite name="Root" tests="4" failures="1" errors="1" skipped="1">'
            "<properties><property name=\"env\" value=\"ci\"/></properties>"
            '<testsuite name="ClassA" tests="3" failures="1" errors="0" skipped="1">'
            '<testcase name="direct_pass"/>'
            '<testsuite name="DataProvider" tests="2" failures="1" errors="0" skipped="1">'
            '<testcase name="dp_0"><failure>bad</failure></testcase>'
            '<testcase name="dp_1"><skipped/></testcase>'
            "</testsuite>"
            "</testsuite>"
            '<testcase name="direct_error"><error>boom</error></testcase>'
            "</testsuite>"
            "</testsuites>",
        )
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "valid")
        self.assertEqual(res.tests, {"total": 4, "passed": 1, "failed": 2, "skipped": 1})

    def test_declared_counters_disagree_with_actual_testcases(self) -> None:
        cases = {
            "counter_only_no_testcases": '<testsuite name="S" tests="2" failures="0" errors="0" skipped="0"/>',
            "tests_mismatch": (
                '<testsuite name="S" tests="3" failures="0" errors="0" skipped="0">'
                '<testcase name="a"/><testcase name="b"/></testsuite>'
            ),
            "failures_mismatch": (
                '<testsuite name="S" tests="1" failures="1" errors="0" skipped="0">'
                '<testcase name="a"/></testsuite>'
            ),
            "skipped_mismatch": (
                '<testsuite name="S" tests="1" failures="0" errors="0" skipped="1">'
                '<testcase name="a"/></testsuite>'
            ),
            "root_aggregate_mismatch": (
                '<testsuites tests="5" failures="0" errors="0" skipped="0">'
                '<testsuite name="A" tests="1"><testcase name="a"/></testsuite>'
                "</testsuites>"
            ),
            "root_failure_error_split_mismatch": (
                '<testsuites tests="1" failures="1" errors="0" skipped="0">'
                '<testsuite name="A" tests="1" failures="0" errors="1" skipped="0">'
                '<testcase name="a"><error>e</error></testcase></testsuite>'
                "</testsuites>"
            ),
        }
        for name, content in cases.items():
            with self.subTest(case=name):
                xml = write_text(self.root / f"{name}.xml", content)
                res = ci_result.parse_junit(str(xml))
                self.assertEqual(res.status, "malformed")
                self.assertFalse(res.ok)
                self.assertEqual(res.tests, {"total": 0, "passed": 0, "failed": 0, "skipped": 0})

    def test_invalid_negative_and_missing_counters(self) -> None:
        cases = {
            "alpha_counter": '<testsuite name="S" tests="abc"/>',
            "float_counter": '<testsuite name="S" tests="1.0"><testcase name="a"/></testsuite>',
            "empty_counter": '<testsuite name="S" tests=""/>',
            "non_ascii_digits": '<testsuite name="S" tests="\u0661"><testcase name="a"/></testsuite>',
            "negative_tests": '<testsuite name="S" tests="-1"/>',
            "negative_failures": '<testsuite name="S" tests="1" failures="-1"><testcase name="a"/></testsuite>',
            "missing_tests": '<testsuite name="S" failures="0"><testcase name="a"/></testsuite>',
            "invalid_root_counter": '<testsuites tests="-2"><testsuite name="A" tests="0"/></testsuites>',
        }
        for name, content in cases.items():
            with self.subTest(case=name):
                xml = write_text(self.root / f"{name}.xml", content)
                res = ci_result.parse_junit(str(xml))
                self.assertEqual(res.status, "malformed")
                self.assertFalse(res.ok)

    def test_missing_file(self) -> None:
        res = ci_result.parse_junit(str(self.root / "does-not-exist.xml"))
        self.assertEqual(res.status, "missing")
        self.assertFalse(res.ok)
        self.assertEqual(res.tests, {"total": 0, "passed": 0, "failed": 0, "skipped": 0})

    def test_unreadable_file_directory_and_permission_error(self) -> None:
        dir_res = ci_result.parse_junit(str(self.root))
        self.assertEqual(dir_res.status, "unreadable")
        self.assertFalse(dir_res.ok)

        xml = write_text(self.root / "secret.xml", valid_junit_xml(1))
        with mock.patch("builtins.open", side_effect=PermissionError("denied")):
            perm_res = ci_result.parse_junit(str(xml))
        self.assertEqual(perm_res.status, "unreadable")
        self.assertFalse(perm_res.ok)

    def test_malformed_xml_and_empty_file(self) -> None:
        bad = write_text(self.root / "bad.xml", "<testsuite tests='1'><testcase>")
        self.assertEqual(ci_result.parse_junit(str(bad)).status, "malformed")

        empty = write_text(self.root / "empty.xml", "")
        self.assertEqual(ci_result.parse_junit(str(empty)).status, "malformed")

    def test_unsupported_roots_and_child_tags(self) -> None:
        cases = {
            "report_root": "<report><testsuite tests='0'/></report>",
            "testrun_root": "<testrun/>",
            "namespaced_root": '<testsuite xmlns="http://example.com/junit" tests="0"/>',
            "orphan_testcase": '<testsuites><testcase name="x"/></testsuites>',
            "nested_testsuite_in_testcase": (
                '<testsuite tests="1"><testcase name="x"><testsuite tests="0"/></testcase></testsuite>'
            ),
            "unknown_suite_child": '<testsuite tests="0"><weird/></testsuite>',
        }
        for name, content in cases.items():
            with self.subTest(case=name):
                xml = write_text(self.root / f"{name}.xml", content)
                res = ci_result.parse_junit(str(xml))
                self.assertEqual(res.status, "malformed")
                self.assertFalse(res.ok)

    def test_valid_zero_test_reports(self) -> None:
        ts_empty = write_text(self.root / "ts.xml", '<testsuite name="Empty" tests="0"/>')
        res1 = ci_result.parse_junit(str(ts_empty))
        self.assertEqual(res1.status, "zero_tests")
        self.assertTrue(res1.ok)
        self.assertEqual(res1.tests, {"total": 0, "passed": 0, "failed": 0, "skipped": 0})

        tss_empty = write_text(self.root / "tss.xml", "<testsuites/>")
        res2 = ci_result.parse_junit(str(tss_empty))
        self.assertEqual(res2.status, "zero_tests")
        self.assertTrue(res2.ok)

    def test_root_testsuites_independent_failures_or_errors_valid(self) -> None:
        cases = {
            "root_only_failures": (
                '<testsuites tests="2" failures="1">'
                '<testsuite name="A" tests="2" failures="1" errors="1">'
                '<testcase name="a1"><failure>f</failure></testcase>'
                '<testcase name="a2"><error>e</error></testcase>'
                "</testsuite>"
                "</testsuites>"
            ),
            "root_only_errors": (
                '<testsuites tests="2" errors="1">'
                '<testsuite name="A" tests="2" failures="1" errors="1">'
                '<testcase name="a1"><failure>f</failure></testcase>'
                '<testcase name="a2"><error>e</error></testcase>'
                "</testsuite>"
                "</testsuites>"
            ),
            "root_failures_zero_errors_omitted": (
                '<testsuites tests="1" failures="0" skipped="0">'
                '<testsuite name="A" tests="1" failures="0" errors="1">'
                '<testcase name="a1"><error>e</error></testcase>'
                "</testsuite>"
                "</testsuites>"
            ),
        }
        expected = {
            "root_only_failures": {"total": 2, "passed": 0, "failed": 2, "skipped": 0},
            "root_only_errors": {"total": 2, "passed": 0, "failed": 2, "skipped": 0},
            "root_failures_zero_errors_omitted": {"total": 1, "passed": 0, "failed": 1, "skipped": 0},
        }
        for name, content in cases.items():
            with self.subTest(case=name):
                xml = write_text(self.root / f"{name}.xml", content)
                res = ci_result.parse_junit(str(xml))
                self.assertEqual(res.status, "valid")
                self.assertTrue(res.ok)
                self.assertEqual(res.tests, expected[name])

    def test_root_testsuites_independent_failures_or_errors_contradictory_rejected(self) -> None:
        cases = {
            "root_failures_matches_error_instead": (
                '<testsuites tests="1" failures="1">'
                '<testsuite name="A" tests="1" failures="0" errors="1">'
                '<testcase name="a"><error>e</error></testcase>'
                "</testsuite>"
                "</testsuites>"
            ),
            "root_errors_matches_failure_instead": (
                '<testsuites tests="1" errors="1">'
                '<testsuite name="A" tests="1" failures="1" errors="0">'
                '<testcase name="a"><failure>f</failure></testcase>'
                "</testsuite>"
                "</testsuites>"
            ),
        }
        for name, content in cases.items():
            with self.subTest(case=name):
                xml = write_text(self.root / f"{name}.xml", content)
                res = ci_result.parse_junit(str(xml))
                self.assertEqual(res.status, "malformed")
                self.assertFalse(res.ok)

    def test_suite_swapped_failure_and_error_counters_rejected(self) -> None:
        cases = {
            "declared_failure_actual_error": (
                '<testsuite name="S" tests="1" failures="1" errors="0">'
                '<testcase name="a"><error>e</error></testcase>'
                "</testsuite>"
            ),
            "declared_error_actual_failure": (
                '<testsuite name="S" tests="1" failures="0" errors="1">'
                '<testcase name="a"><failure>f</failure></testcase>'
                "</testsuite>"
            ),
        }
        for name, content in cases.items():
            with self.subTest(case=name):
                xml = write_text(self.root / f"{name}.xml", content)
                res = ci_result.parse_junit(str(xml))
                self.assertEqual(res.status, "malformed")
                self.assertFalse(res.ok)

    def test_nested_suite_swapped_failure_and_error_counters_rejected(self) -> None:
        xml = write_text(
            self.root / "nested-swap.xml",
            '<testsuite name="P" tests="1" failures="1" errors="0">'
            '<testsuite name="C" tests="1" failures="0" errors="1">'
            '<testcase name="a"><error>e</error></testcase>'
            "</testsuite>"
            "</testsuite>",
        )
        res = ci_result.parse_junit(str(xml))
        self.assertEqual(res.status, "malformed")
        self.assertFalse(res.ok)

    def test_testcase_with_multiple_failures_and_both_failure_error_counted_once(self) -> None:
        multi_fail = write_text(
            self.root / "multi-fail.xml",
            '<testsuite name="S" tests="1" failures="1" errors="0">'
            '<testcase name="a"><failure>1</failure><failure>2</failure></testcase>'
            "</testsuite>",
        )
        res1 = ci_result.parse_junit(str(multi_fail))
        self.assertEqual(res1.status, "valid")
        self.assertEqual(res1.tests, {"total": 1, "passed": 0, "failed": 1, "skipped": 0})

        both_err = write_text(
            self.root / "both-err.xml",
            '<testsuite name="S" tests="1" failures="0" errors="1">'
            '<testcase name="a"><failure>f</failure><error>e</error></testcase>'
            "</testsuite>",
        )
        res2 = ci_result.parse_junit(str(both_err))
        self.assertEqual(res2.status, "valid")
        self.assertEqual(res2.tests, {"total": 1, "passed": 0, "failed": 1, "skipped": 0})


class TestCollect(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="ci-result-collect-")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.pkg_dir = self.root / "pkgs"
        self.pkg_dir.mkdir()
        self.out_path = self.root / "platform.json"

    def _run_collect(
        self,
        *,
        platform: str = "ubuntu",
        junit_path: Path | None = None,
        env_overrides: dict[str, str] | None = None,
        checkout_sha: str | None = MERGE_SHA,
    ) -> dict[str, object]:
        env = {
            "CI_CHECKOUT_OUTCOME": "success",
            "CI_RESTORE_BYTES_OUTCOME": "",
            "CI_SETUP_PHP_OUTCOME": "success",
            "CI_COMPOSER_OUTCOME": "success",
            "CI_PHPUNIT_OUTCOME": "success",
            "CI_BUILD_OUTCOME": "success",
        }
        if env_overrides:
            env.update(env_overrides)
        args = argparse.Namespace(
            platform=platform,
            runner="",
            php_version="8.2",
            junit=str(junit_path if junit_path is not None else self.root / "missing.xml"),
            package_dir=str(self.pkg_dir),
            output=str(self.out_path),
        )
        with mock.patch.dict(os.environ, env, clear=False), mock.patch.object(
            ci_result, "git_head", return_value=checkout_sha
        ):
            rc = ci_result.collect(args)
        self.assertEqual(rc, 0)
        return json.loads(self.out_path.read_text(encoding="utf-8"))

    def _create_package(self, content: bytes = b"zipdata") -> str:
        pkg = self.pkg_dir / f"persian-gravity-{MERGE_SHA[:7]}.zip"
        pkg.write_bytes(content)
        return hashlib.sha256(content).hexdigest()

    def test_valid_pass_collect(self) -> None:
        junit = write_text(self.root / "junit.xml", valid_junit_xml(passed=3))
        digest = self._create_package(b"archive-bytes")
        rec = self._run_collect(junit_path=junit)
        self.assertEqual(rec["job_result"], "success")
        self.assertIsNone(rec["failed_phase"])
        self.assertEqual(rec["junit_status"], "valid")
        self.assertEqual(rec["package_status"], "valid")
        self.assertEqual(rec["package"], {"name": f"persian-gravity-{MERGE_SHA[:7]}.zip", "sha256": digest})
        self.assertEqual(rec["tests"], {"total": 3, "passed": 3, "failed": 0, "skipped": 0})

    def test_valid_failed_testcase_preserved_even_with_missing_package(self) -> None:
        junit = write_text(self.root / "junit.xml", valid_junit_xml(passed=1, failed=1))
        rec = self._run_collect(junit_path=junit, env_overrides={"CI_PHPUNIT_OUTCOME": "failure"})
        self.assertEqual(rec["job_result"], "failure")
        self.assertEqual(rec["failed_phase"], "test")
        self.assertEqual(rec["junit_status"], "valid")
        self.assertEqual(rec["package_status"], "missing")
        self.assertEqual(rec["tests"]["failed"], 1)

    def test_missing_junit_on_success_does_not_manufacture_test_failure(self) -> None:
        self._create_package()
        rec = self._run_collect(junit_path=self.root / "absent.xml")
        self.assertEqual(rec["job_result"], "success")
        self.assertIsNone(rec["failed_phase"])
        self.assertEqual(rec["junit_status"], "missing")

    def test_malformed_junit_on_success_does_not_manufacture_test_failure(self) -> None:
        bad = write_text(self.root / "bad.xml", "<testsuite tests='1'>")
        self._create_package()
        rec = self._run_collect(junit_path=bad)
        self.assertEqual(rec["job_result"], "success")
        self.assertIsNone(rec["failed_phase"])
        self.assertEqual(rec["junit_status"], "malformed")

    def test_nonzero_phpunit_without_valid_failed_testcase_records_raw_evidence(self) -> None:
        junit = write_text(self.root / "zero-fail.xml", valid_junit_xml(passed=2, failed=0))
        rec = self._run_collect(junit_path=junit, env_overrides={"CI_PHPUNIT_OUTCOME": "failure"})
        self.assertEqual(rec["step_outcomes"]["phpunit"], "failure")
        self.assertEqual(rec["junit_status"], "valid")
        self.assertEqual(rec["tests"]["failed"], 0)

        rec_missing = self._run_collect(
            junit_path=self.root / "missing.xml", env_overrides={"CI_PHPUNIT_OUTCOME": "failure"}
        )
        self.assertEqual(rec_missing["step_outcomes"]["phpunit"], "failure")
        self.assertEqual(rec_missing["junit_status"], "missing")
        self.assertEqual(rec_missing["tests"]["failed"], 0)

    def test_build_failure_vs_empty_and_missing_package(self) -> None:
        junit = write_text(self.root / "junit.xml", valid_junit_xml(passed=1))
        rec_build_fail = self._run_collect(
            junit_path=junit, env_overrides={"CI_BUILD_OUTCOME": "failure"}
        )
        self.assertEqual(rec_build_fail["package_status"], "build_failed")
        self.assertEqual(rec_build_fail["failed_phase"], "build")

        self._create_package(b"")
        rec_empty = self._run_collect(junit_path=junit)
        self.assertEqual(rec_empty["job_result"], "success")
        self.assertIsNone(rec_empty["failed_phase"])
        self.assertEqual(rec_empty["package_status"], "empty")

    def test_windows_restore_bytes_failure_is_setup_phase(self) -> None:
        rec = self._run_collect(
            platform="windows",
            env_overrides={
                "CI_RESTORE_BYTES_OUTCOME": "failure",
                "CI_SETUP_PHP_OUTCOME": "skipped",
                "CI_COMPOSER_OUTCOME": "skipped",
                "CI_PHPUNIT_OUTCOME": "skipped",
                "CI_BUILD_OUTCOME": "skipped",
            },
        )
        self.assertEqual(rec["job_result"], "failure")
        self.assertEqual(rec["failed_phase"], "setup")
        self.assertEqual(rec["junit_status"], "not_run")
        self.assertEqual(rec["package_status"], "not_run")

    def test_collect_emits_run_id_and_run_attempt(self) -> None:
        junit = write_text(self.root / "junit.xml", valid_junit_xml(passed=1))
        self._create_package()
        rec = self._run_collect(
            junit_path=junit,
            env_overrides={"CI_RUN_ID": "987654", "CI_RUN_ATTEMPT": "2"},
        )
        self.assertEqual(rec.get("run_id"), "987654")
        self.assertEqual(rec.get("run_attempt"), 2)

    def test_windows_collect_requires_restore_bytes_outcome(self) -> None:
        junit = write_text(self.root / "junit.xml", valid_junit_xml(passed=2))
        self._create_package()
        rec = self._run_collect(
            platform="windows",
            junit_path=junit,
            env_overrides={"CI_RESTORE_BYTES_OUTCOME": ""},
        )
        self.assertIn("restore_bytes", rec["step_outcomes"])
        self.assertEqual(rec["step_outcomes"]["restore_bytes"], "")
        self.assertNotEqual(rec["job_result"], "success")


class TestLoadPlatform(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="ci-result-platform-")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def _adjudicate(
        self,
        record: dict[str, object],
        *,
        platform: str = "ubuntu",
        workflow_result: str = "success",
        head: str | None = MERGE_SHA,
    ) -> tuple[dict[str, object], str, bool]:
        path = write_json(self.root / f"{platform}.json", record)
        return ci_result.load_platform(platform, str(path), workflow_result, head)

    def test_valid_pass_on_ubuntu_and_windows(self) -> None:
        for plat in ("ubuntu", "windows"):
            with self.subTest(platform=plat):
                _, verdict, inc = self._adjudicate(platform_record(platform=plat), platform=plat)
                self.assertEqual(verdict, "PASS")
                self.assertFalse(inc)

    def test_relevant_actual_test_failure_returns_test_failed_even_without_package(self) -> None:
        rec = platform_record(
            job_result="failure",
            failed_phase=None,
            tests={"total": 3, "passed": 2, "failed": 1, "skipped": 0},
            package={"name": None, "sha256": None},
            package_status="missing",
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "failure",
                "build_package": "skipped",
            },
        )
        _, verdict, inc = self._adjudicate(rec, workflow_result="failure")
        self.assertEqual(verdict, "TEST_FAILED")
        self.assertFalse(inc)

    def test_mismatched_checkout_sha_not_attributed_to_current_candidate(self) -> None:
        rec = platform_record(
            checkout_sha=OTHER_SHA,
            job_result="failure",
            failed_phase="test",
            tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
            package={"name": None, "sha256": None},
        )
        _, verdict, inc = self._adjudicate(rec, workflow_result="failure")
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_malformed_checkout_sha_is_unresolved(self) -> None:
        rec = platform_record(
            checkout_sha="not-a-sha",
            job_result="failure",
            failed_phase="test",
            tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
        )
        _, verdict, inc = self._adjudicate(rec, workflow_result="failure")
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_invalid_environment_not_attributed_and_preserves_observed_values(self) -> None:
        rec_runner = platform_record(
            runner="ubuntu-22.04",
            job_result="failure",
            failed_phase="test",
            tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
        )
        norm, verdict, inc = self._adjudicate(rec_runner, workflow_result="failure")
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)
        self.assertEqual(norm["environment"], {"runner": "ubuntu-22.04", "php": "8.2"})

        rec_php = platform_record(php="8.3")
        norm2, verdict2, inc2 = self._adjudicate(rec_php)
        self.assertEqual(verdict2, "HOLD")
        self.assertTrue(inc2)
        self.assertEqual(norm2["environment"], {"runner": "ubuntu-24.04", "php": "8.3"})

    def test_inconsistent_counts_return_hold_incomplete(self) -> None:
        bad_counts = [
            {"total": 5, "passed": 2, "failed": 1, "skipped": 0},
            {"total": 1, "passed": -1, "failed": 2, "skipped": 0},
            {"total": 1, "passed": True, "failed": 0, "skipped": 0},
        ]
        for counts in bad_counts:
            with self.subTest(counts=counts):
                rec = platform_record(tests=counts, omit_junit_status=True)
                _, verdict, inc = self._adjudicate(rec)
                self.assertEqual(verdict, "HOLD")
                self.assertTrue(inc)

    def test_missing_or_malformed_junit_returns_hold_incomplete(self) -> None:
        for status in ("missing", "unreadable", "malformed"):
            with self.subTest(junit_status=status):
                rec = platform_record(
                    junit_status=status,
                    tests={"total": 0, "passed": 0, "failed": 0, "skipped": 0},
                    failed_phase="test",
                )
                _, verdict, inc = self._adjudicate(rec)
                self.assertEqual(verdict, "HOLD")
                self.assertTrue(inc)

    def test_all_skipped_returns_test_failed(self) -> None:
        rec = platform_record(tests={"total": 3, "passed": 0, "failed": 0, "skipped": 3})
        _, verdict, inc = self._adjudicate(rec)
        self.assertEqual(verdict, "TEST_FAILED")
        self.assertFalse(inc)

    def test_zero_executed_tests_returns_hold_incomplete(self) -> None:
        rec = platform_record(
            junit_status="zero_tests",
            tests={"total": 0, "passed": 0, "failed": 0, "skipped": 0},
        )
        _, verdict, inc = self._adjudicate(rec)
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_missing_or_invalid_package_cannot_pass(self) -> None:
        cases = [
            {"package": {"name": None, "sha256": None}, "package_status": "missing"},
            {"package": {"name": f"persian-gravity-{MERGE_SHA[:7]}.zip", "sha256": "xyz"}, "package_status": "valid"},
            {"package": None, "package_status": "empty"},
        ]
        for kwargs in cases:
            with self.subTest(kwargs=kwargs):
                rec = platform_record(**kwargs)
                _, verdict, inc = self._adjudicate(rec)
                self.assertEqual(verdict, "HOLD")
                self.assertTrue(inc)

    def test_demonstrated_setup_and_checkout_failures_return_infra_failed(self) -> None:
        checkout_fail = platform_record(
            checkout_sha=None,
            job_result="failure",
            failed_phase="setup",
            junit_status="not_run",
            tests={"total": 0, "passed": 0, "failed": 0, "skipped": 0},
            package={"name": None, "sha256": None},
            package_status="not_run",
            step_outcomes={
                "checkout": "failure",
                "setup_php": "skipped",
                "composer_install": "skipped",
                "phpunit": "skipped",
                "build_package": "skipped",
            },
        )
        _, v1, inc1 = self._adjudicate(checkout_fail, workflow_result="failure")
        self.assertEqual(v1, "INFRA_FAILED")
        self.assertFalse(inc1)

        setup_fail = platform_record(
            job_result="failure",
            failed_phase="setup",
            junit_status="not_run",
            tests={"total": 0, "passed": 0, "failed": 0, "skipped": 0},
            package={"name": None, "sha256": None},
            package_status="not_run",
            step_outcomes={
                "checkout": "success",
                "setup_php": "failure",
                "composer_install": "skipped",
                "phpunit": "skipped",
                "build_package": "skipped",
            },
        )
        _, v2, inc2 = self._adjudicate(setup_fail, workflow_result="failure")
        self.assertEqual(v2, "INFRA_FAILED")
        self.assertFalse(inc2)

    def test_packaging_tool_failure_returns_infra_failed(self) -> None:
        rec = platform_record(
            job_result="failure",
            failed_phase="build",
            package={"name": None, "sha256": None},
            package_status="build_failed",
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "success",
                "build_package": "failure",
            },
        )
        _, verdict, inc = self._adjudicate(rec, workflow_result="failure")
        self.assertEqual(verdict, "INFRA_FAILED")
        self.assertFalse(inc)

    def test_phpunit_process_failure_without_failed_testcase_is_infra_failed(self) -> None:
        rec_missing = platform_record(
            job_result="failure",
            failed_phase="test",
            junit_status="missing",
            tests={"total": 0, "passed": 0, "failed": 0, "skipped": 0},
            package={"name": None, "sha256": None},
            package_status="not_run",
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "failure",
                "build_package": "skipped",
            },
        )
        _, v1, inc1 = self._adjudicate(rec_missing, workflow_result="failure")
        self.assertEqual(v1, "INFRA_FAILED")
        self.assertTrue(inc1)

        rec_zero_fail = platform_record(
            job_result="failure",
            failed_phase="test",
            junit_status="valid",
            tests={"total": 2, "passed": 2, "failed": 0, "skipped": 0},
            package={"name": None, "sha256": None},
            package_status="not_run",
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "failure",
                "build_package": "skipped",
            },
        )
        _, v2, inc2 = self._adjudicate(rec_zero_fail, workflow_result="failure")
        self.assertEqual(v2, "INFRA_FAILED")
        self.assertFalse(inc2)

    def test_success_with_non_success_step_outcome_returns_hold(self) -> None:
        rec_build_skipped = platform_record(
            job_result="success",
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "success",
                "build_package": "skipped",
            },
        )
        _, v1, inc1 = self._adjudicate(rec_build_skipped)
        self.assertEqual(v1, "HOLD")
        self.assertTrue(inc1)

        rec_restore_skipped = platform_record(
            platform="windows",
            job_result="success",
            step_outcomes={
                "checkout": "success",
                "restore_bytes": "skipped",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "success",
                "build_package": "success",
            },
        )
        _, v2, inc2 = self._adjudicate(rec_restore_skipped, platform="windows")
        self.assertEqual(v2, "HOLD")
        self.assertTrue(inc2)

    def test_contradictory_success_with_failed_phpunit_step_returns_hold(self) -> None:
        rec = platform_record(
            job_result="success",
            failed_phase=None,
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "failure",
                "build_package": "success",
            },
        )
        _, verdict, inc = self._adjudicate(rec, workflow_result="success")
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_legacy_failed_phase_test_without_evidence_returns_hold(self) -> None:
        rec = platform_record(
            job_result="failure",
            failed_phase="test",
            tests={"total": 0, "passed": 0, "failed": 0, "skipped": 0},
            omit_junit_status=True,
            omit_step_outcomes=True,
            omit_package_status=True,
        )
        _, verdict, inc = self._adjudicate(rec, workflow_result="failure")
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_legacy_failed_phase_build_without_evidence_returns_hold(self) -> None:
        rec = platform_record(
            job_result="failure",
            failed_phase="build",
            tests={"total": 3, "passed": 3, "failed": 0, "skipped": 0},
            package={"name": None, "sha256": None},
            omit_junit_status=True,
            omit_step_outcomes=True,
            omit_package_status=True,
        )
        _, verdict, inc = self._adjudicate(rec, workflow_result="failure")
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_run_binding_rejects_mismatch_future_invalid_and_stale_failure(self) -> None:
        def with_run(rec: dict[str, object], run_id: object, attempt: object) -> dict[str, object]:
            out = dict(rec)
            out["run_id"] = run_id
            out["run_attempt"] = attempt
            return out

        base = platform_record()
        cases = [
            ("missing_run_id", {**base, "run_attempt": 2}, "success"),
            ("missing_run_attempt", {**base, "run_id": "123"}, "success"),
            ("wrong_run_id", with_run(base, "999", 2), "success"),
            ("future_attempt", with_run(base, "123", 3), "success"),
            ("invalid_run_id", with_run(base, "", 2), "success"),
            ("invalid_attempt_zero", with_run(base, "123", 0), "success"),
            ("invalid_attempt_bool", with_run(base, "123", True), "success"),
            (
                "stale_prior_attempt_failure",
                with_run(
                    platform_record(
                        job_result="failure",
                        failed_phase="test",
                        tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
                    ),
                    "123",
                    1,
                ),
                "failure",
            ),
        ]
        for name, rec, wf_result in cases:
            with self.subTest(case=name):
                path = write_json(self.root / f"{name}.json", rec)
                _, verdict, inc = ci_result.load_platform(
                    "ubuntu",
                    str(path),
                    wf_result,
                    MERGE_SHA,
                    expected_run_id="123",
                    expected_attempt=2,
                )
                self.assertEqual(verdict, "HOLD")
                self.assertTrue(inc)

    def test_workflow_result_missing_invalid_skipped_and_cancelled_in_load_platform(self) -> None:
        pass_rec = platform_record()
        for wf in ("", "unknown"):
            with self.subTest(workflow_result=wf):
                _, verdict, inc = self._adjudicate(pass_rec, workflow_result=wf)
                self.assertEqual(verdict, "HOLD")
                self.assertTrue(inc)

        fail_rec = platform_record(
            job_result="failure",
            failed_phase="test",
            tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
        )
        _, v_skip, inc_skip = self._adjudicate(fail_rec, workflow_result="skipped")
        self.assertEqual(v_skip, "HOLD")
        self.assertTrue(inc_skip)

        _, v_cancel, inc_cancel = self._adjudicate(fail_rec, workflow_result="cancelled")
        self.assertEqual(v_cancel, "TEST_FAILED")
        self.assertTrue(inc_cancel)

    def test_missing_or_malformed_platform_json_returns_hold_not_infra_failed(self) -> None:
        missing_path = self.root / "does-not-exist.json"
        _, v1, inc1 = ci_result.load_platform("ubuntu", str(missing_path), "failure", MERGE_SHA)
        self.assertEqual(v1, "HOLD")
        self.assertTrue(inc1)

        bad_json = write_text(self.root / "bad.json", "{not valid json")
        _, v2, inc2 = ci_result.load_platform("ubuntu", str(bad_json), "failure", MERGE_SHA)
        self.assertEqual(v2, "HOLD")
        self.assertTrue(inc2)

        list_json = write_json(self.root / "list.json", ["not", "a", "dict"])
        _, v3, inc3 = ci_result.load_platform("ubuntu", str(list_json), "failure", MERGE_SHA)
        self.assertEqual(v3, "HOLD")
        self.assertTrue(inc3)

    def test_build_failure_with_missing_junit_and_phpunit_failure_with_bad_phase_are_incomplete(self) -> None:
        build_missing_junit = platform_record(
            job_result="failure",
            failed_phase="build",
            junit_status="missing",
            tests={"total": 0, "passed": 0, "failed": 0, "skipped": 0},
            package={"name": None, "sha256": None},
            package_status="build_failed",
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "success",
                "build_package": "failure",
            },
        )
        _, v1, inc1 = self._adjudicate(build_missing_junit, workflow_result="failure")
        self.assertEqual(v1, "INFRA_FAILED")
        self.assertTrue(inc1)

        phpunit_bad_phase = platform_record(
            job_result="failure",
            failed_phase="bogus",
            junit_status="valid",
            tests={"total": 2, "passed": 2, "failed": 0, "skipped": 0},
            package={"name": None, "sha256": None},
            package_status="not_run",
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "failure",
                "build_package": "skipped",
            },
        )
        _, v2, inc2 = self._adjudicate(phpunit_bad_phase, workflow_result="failure")
        self.assertEqual(v2, "INFRA_FAILED")
        self.assertTrue(inc2)

    def test_windows_load_platform_requires_restore_bytes_step_outcome(self) -> None:
        rec = platform_record(
            platform="windows",
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "success",
                "build_package": "success",
            },
        )
        _, verdict, inc = self._adjudicate(rec, platform="windows", workflow_result="success")
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_pass_requires_step_outcomes_junit_status_and_package_status(self) -> None:
        for plat in ("ubuntu", "windows"):
            for omit_key in ("omit_step_outcomes", "omit_junit_status", "omit_package_status"):
                with self.subTest(platform=plat, omit=omit_key):
                    rec = platform_record(platform=plat, **{omit_key: True})
                    _, verdict, inc = self._adjudicate(rec, platform=plat, workflow_result="success")
                    self.assertEqual(verdict, "HOLD")
                    self.assertTrue(inc)

    def test_contradictory_unexecuted_phpunit_setup_incomplete_and_build_status_in_load_platform(self) -> None:
        unexec_phpunit = platform_record(
            job_result="failure",
            failed_phase="test",
            junit_status="valid",
            tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "skipped",
                "build_package": "skipped",
            },
        )
        self.assertEqual(self._adjudicate(unexec_phpunit, workflow_result="failure")[1:], ("HOLD", True))

        win_setup_incomplete = platform_record(
            platform="windows",
            job_result="failure",
            failed_phase="test",
            tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
            step_outcomes={
                "checkout": "success",
                "restore_bytes": "skipped",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "failure",
                "build_package": "skipped",
            },
        )
        self.assertEqual(
            self._adjudicate(win_setup_incomplete, platform="windows", workflow_result="failure")[1:],
            ("TEST_FAILED", True),
        )

        wf_success_but_failed = platform_record(
            job_result="failure",
            failed_phase="test",
            tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
        )
        self.assertEqual(self._adjudicate(wf_success_but_failed, workflow_result="success")[1:], ("TEST_FAILED", True))

        build_status_mismatch = platform_record(
            job_result="failure",
            failed_phase="build",
            package_status="valid",
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "success",
                "build_package": "failure",
            },
        )
        self.assertEqual(self._adjudicate(build_status_mismatch, workflow_result="failure")[1:], ("HOLD", True))

        missing_junit_with_counts = platform_record(
            job_result="success",
            junit_status="missing",
            tests={"total": 2, "passed": 2, "failed": 0, "skipped": 0},
        )
        self.assertEqual(self._adjudicate(missing_junit_with_counts, workflow_result="success")[1:], ("HOLD", True))

    def test_omitted_junit_status_cannot_classify_test_failed_or_complete_infra_failure(self) -> None:
        counter_only_failure = platform_record(
            job_result="failure",
            failed_phase="test",
            tests={"total": 3, "passed": 2, "failed": 1, "skipped": 0},
            omit_junit_status=True,
            omit_step_outcomes=True,
        )
        self.assertEqual(self._adjudicate(counter_only_failure, workflow_result="failure")[1:], ("HOLD", True))

        counter_only_all_skipped = platform_record(
            job_result="success",
            tests={"total": 3, "passed": 0, "failed": 0, "skipped": 3},
            omit_junit_status=True,
        )
        self.assertEqual(self._adjudicate(counter_only_all_skipped, workflow_result="success")[1:], ("HOLD", True))

        phpunit_fail_omitted_junit = platform_record(
            job_result="failure",
            failed_phase="test",
            tests={"total": 3, "passed": 2, "failed": 1, "skipped": 0},
            omit_junit_status=True,
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "failure",
                "build_package": "skipped",
            },
        )
        self.assertEqual(
            self._adjudicate(phpunit_fail_omitted_junit, workflow_result="failure")[1:],
            ("INFRA_FAILED", True),
        )

        build_fail_omitted_junit = platform_record(
            job_result="failure",
            failed_phase="build",
            tests={"total": 3, "passed": 3, "failed": 0, "skipped": 0},
            package_status="build_failed",
            omit_junit_status=True,
            step_outcomes={
                "checkout": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "success",
                "build_package": "failure",
            },
        )
        self.assertEqual(
            self._adjudicate(build_fail_omitted_junit, workflow_result="failure")[1:],
            ("INFRA_FAILED", True),
        )


class TestAuxiliaryClassification(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="ci-result-aux-")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def test_quality_failure_without_aux_record_is_hold(self) -> None:
        verdict, inc = ci_result.adjudicate_quality("failure", "", MERGE_SHA)
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_quality_setup_failure_is_infra_failed(self) -> None:
        q = write_json(
            self.root / "q-setup.json",
            quality_aux_record(overrides={"composer_install": "failure", "wpcs": "skipped"}),
        )
        verdict, inc = ci_result.adjudicate_quality("failure", str(q), MERGE_SHA)
        self.assertEqual(verdict, "INFRA_FAILED")
        self.assertFalse(inc)

    def test_quality_policy_check_failure_is_test_failed(self) -> None:
        for step in ("validate_composer", "wpcs", "runtime_guard"):
            with self.subTest(step=step):
                q = write_json(
                    self.root / f"q-{step}.json",
                    quality_aux_record(overrides={step: "failure"}),
                )
                verdict, inc = ci_result.adjudicate_quality("failure", str(q), MERGE_SHA)
                self.assertEqual(verdict, "TEST_FAILED")
                self.assertFalse(inc)

    def test_unit_setup_failure_on_one_leg(self) -> None:
        unit_dir = self.root / "unit-setup"
        for variant in ci_result.UNIT_VARIANTS:
            overrides = {"setup_php": "failure", "phpunit": "skipped"} if variant == "8.3" else None
            junit_status = "not_run" if variant == "8.3" else "valid"
            tests = {"total": 0, "passed": 0, "failed": 0, "skipped": 0} if variant == "8.3" else None
            write_json(
                unit_dir / f"aux-unit-{variant}.json",
                unit_aux_record(variant, overrides=overrides, junit_status=junit_status, tests=tests),
            )
        verdict, inc = ci_result.adjudicate_unit("failure", str(unit_dir), MERGE_SHA)
        self.assertEqual(verdict, "INFRA_FAILED")
        self.assertFalse(inc)

    def test_unit_test_failure_plus_missing_leg_is_test_failed_incomplete(self) -> None:
        unit_dir = self.root / "unit-mix"
        write_json(
            unit_dir / "aux-unit-8.2.json",
            unit_aux_record(
                "8.2",
                overrides={"phpunit": "failure"},
                tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
            ),
        )
        verdict, inc = ci_result.adjudicate_unit("failure", str(unit_dir), MERGE_SHA)
        self.assertEqual(verdict, "TEST_FAILED")
        self.assertTrue(inc)

    def test_unit_phpunit_process_failure_without_failed_testcase_is_infra_failed(self) -> None:
        unit_dir = self.root / "unit-proc"
        for variant in ci_result.UNIT_VARIANTS:
            if variant == "8.4":
                write_json(
                    unit_dir / f"aux-unit-{variant}.json",
                    unit_aux_record(
                        variant,
                        overrides={"phpunit": "failure"},
                        junit_status="missing",
                        tests={"total": 0, "passed": 0, "failed": 0, "skipped": 0},
                    ),
                )
            else:
                write_json(unit_dir / f"aux-unit-{variant}.json", unit_aux_record(variant))
        verdict, inc = ci_result.adjudicate_unit("failure", str(unit_dir), MERGE_SHA)
        self.assertEqual(verdict, "INFRA_FAILED")
        self.assertTrue(inc)

    def test_aux_mismatched_checkout_sha_is_hold_incomplete(self) -> None:
        q = write_json(
            self.root / "q-wrong-sha.json",
            quality_aux_record(checkout_sha=OTHER_SHA, overrides={"wpcs": "failure"}),
        )
        verdict, inc = ci_result.adjudicate_quality("failure", str(q), MERGE_SHA)
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_unit_three_passing_plus_one_missing_leg_on_failure_is_hold(self) -> None:
        unit_dir = self.root / "unit-three-pass-one-missing"
        for variant in ("8.2", "8.3", "8.4"):
            write_json(unit_dir / f"aux-unit-{variant}.json", unit_aux_record(variant))
        verdict, inc = ci_result.adjudicate_unit("failure", str(unit_dir), MERGE_SHA)
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_unit_all_four_passing_legs_with_workflow_failure_is_infra_failed(self) -> None:
        unit_dir = self.root / "unit-four-pass-wf-fail"
        for variant in ci_result.UNIT_VARIANTS:
            write_json(unit_dir / f"aux-unit-{variant}.json", unit_aux_record(variant))
        verdict, inc = ci_result.adjudicate_unit("failure", str(unit_dir), MERGE_SHA)
        self.assertEqual(verdict, "INFRA_FAILED")
        self.assertFalse(inc)

    def test_collect_aux_emits_run_id_and_run_attempt(self) -> None:
        out_path = self.root / "aux-q-meta.json"
        env = {f"CI_STEP_{step.upper()}_OUTCOME": "success" for step in ci_result.QUALITY_SETUP_STEPS + ci_result.QUALITY_CHECK_STEPS}
        env["CI_RUN_ID"] = "555666"
        env["CI_RUN_ATTEMPT"] = "3"
        args = argparse.Namespace(job="quality", variant="", junit="", output=str(out_path))
        with mock.patch.dict(os.environ, env, clear=False), mock.patch.object(
            ci_result, "git_head", return_value=MERGE_SHA
        ):
            rc = ci_result.collect_aux(args)
        self.assertEqual(rc, 0)
        rec = json.loads(out_path.read_text(encoding="utf-8"))
        self.assertEqual(rec.get("run_id"), "555666")
        self.assertEqual(rec.get("run_attempt"), 3)

    def test_aux_run_binding_rejects_mismatch_future_invalid_and_stale_failure(self) -> None:
        def with_run(rec: dict[str, object], run_id: object, attempt: object) -> dict[str, object]:
            out = dict(rec)
            out["run_id"] = run_id
            out["run_attempt"] = attempt
            return out

        q_base = quality_aux_record()
        cases = [
            ("missing_run_id", {**q_base, "run_attempt": 2}, "success"),
            ("missing_run_attempt", {**q_base, "run_id": "123"}, "success"),
            ("wrong_run_id", with_run(q_base, "999", 2), "success"),
            ("future_attempt", with_run(q_base, "123", 3), "success"),
            ("invalid_run_id", with_run(q_base, "", 2), "success"),
            ("invalid_attempt_zero", with_run(q_base, "123", 0), "success"),
            (
                "stale_prior_attempt_failure",
                with_run(quality_aux_record(overrides={"wpcs": "failure"}), "123", 1),
                "failure",
            ),
        ]
        for name, rec, wf_result in cases:
            with self.subTest(case=name):
                q = write_json(self.root / f"aux-{name}.json", rec)
                verdict, inc = ci_result.load_aux_record(
                    str(q),
                    "quality",
                    None,
                    wf_result,
                    MERGE_SHA,
                    expected_run_id="123",
                    expected_attempt=2,
                )
                self.assertEqual(verdict, "HOLD")
                self.assertTrue(inc)

    def test_aux_missing_paths_and_workflow_result_edge_cases(self) -> None:
        self.assertEqual(ci_result.adjudicate_quality("success", "", MERGE_SHA), ("HOLD", True))
        self.assertEqual(ci_result.adjudicate_unit("success", "", MERGE_SHA), ("HOLD", True))

        q_pass = write_json(self.root / "q-pass.json", quality_aux_record())
        self.assertEqual(ci_result.adjudicate_quality("", str(q_pass), MERGE_SHA), ("HOLD", True))

        q_fail = write_json(self.root / "q-fail.json", quality_aux_record(overrides={"wpcs": "failure"}))
        self.assertEqual(ci_result.adjudicate_quality("skipped", str(q_fail), MERGE_SHA), ("HOLD", True))
        self.assertEqual(ci_result.adjudicate_quality("cancelled", str(q_fail), MERGE_SHA), ("TEST_FAILED", True))

        u_pass_dir = self.root / "u-pass"
        u_fail_dir = self.root / "u-fail"
        for variant in ci_result.UNIT_VARIANTS:
            write_json(u_pass_dir / f"aux-unit-{variant}.json", unit_aux_record(variant))
            if variant == "8.2":
                write_json(
                    u_fail_dir / f"aux-unit-{variant}.json",
                    unit_aux_record(
                        variant,
                        overrides={"phpunit": "failure"},
                        tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
                    ),
                )
            else:
                write_json(u_fail_dir / f"aux-unit-{variant}.json", unit_aux_record(variant))

        self.assertEqual(ci_result.adjudicate_unit("", str(u_pass_dir), MERGE_SHA), ("HOLD", True))
        self.assertEqual(ci_result.adjudicate_unit("skipped", str(u_fail_dir), MERGE_SHA), ("HOLD", True))
        self.assertEqual(ci_result.adjudicate_unit("cancelled", str(u_fail_dir), MERGE_SHA), ("TEST_FAILED", True))

    def test_aux_precedence_and_extra_non_success_steps(self) -> None:
        q_both = write_json(
            self.root / "q-both.json",
            quality_aux_record(overrides={"composer_install": "failure", "wpcs": "failure"}),
        )
        self.assertEqual(ci_result.adjudicate_quality("failure", str(q_both), MERGE_SHA), ("TEST_FAILED", False))

        q_extra = write_json(
            self.root / "q-extra.json",
            quality_aux_record(overrides={"mystery_step": "failure"}),
        )
        self.assertEqual(ci_result.adjudicate_quality("success", str(q_extra), MERGE_SHA), ("HOLD", True))

        u_both_dir = self.root / "u-both"
        u_extra_dir = self.root / "u-extra"
        u_skip_i18n_dir = self.root / "u-skip-i18n"
        for variant in ci_result.UNIT_VARIANTS:
            if variant == "8.2":
                write_json(
                    u_both_dir / f"aux-unit-{variant}.json",
                    unit_aux_record(
                        variant,
                        overrides={"setup_php": "failure", "phpunit": "failure"},
                        tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
                    ),
                )
                write_json(
                    u_extra_dir / f"aux-unit-{variant}.json",
                    unit_aux_record(variant, overrides={"mystery_step": "skipped"}),
                )
                write_json(
                    u_skip_i18n_dir / f"aux-unit-{variant}.json",
                    unit_aux_record(
                        variant,
                        overrides={"i18n_test": "skipped", "phpunit": "failure"},
                        tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
                    ),
                )
            else:
                write_json(u_both_dir / f"aux-unit-{variant}.json", unit_aux_record(variant))
                write_json(u_extra_dir / f"aux-unit-{variant}.json", unit_aux_record(variant))
                write_json(u_skip_i18n_dir / f"aux-unit-{variant}.json", unit_aux_record(variant))

        self.assertEqual(ci_result.adjudicate_unit("failure", str(u_both_dir), MERGE_SHA), ("TEST_FAILED", True))
        self.assertEqual(ci_result.adjudicate_unit("success", str(u_extra_dir), MERGE_SHA), ("HOLD", True))
        self.assertEqual(ci_result.adjudicate_unit("failure", str(u_skip_i18n_dir), MERGE_SHA), ("TEST_FAILED", True))

    def test_unit_aux_rejects_contradictory_junit_status_with_nonzero_counts_or_skipped_phpunit(self) -> None:
        bad_missing_dir = self.root / "u-bad-missing"
        bad_skip_phpunit_dir = self.root / "u-bad-skip-phpunit"
        for variant in ci_result.UNIT_VARIANTS:
            if variant == "8.2":
                write_json(
                    bad_missing_dir / f"aux-unit-{variant}.json",
                    unit_aux_record(
                        variant,
                        junit_status="missing",
                        tests={"total": 2, "passed": 2, "failed": 0, "skipped": 0},
                    ),
                )
                write_json(
                    bad_skip_phpunit_dir / f"aux-unit-{variant}.json",
                    unit_aux_record(
                        variant,
                        overrides={"i18n_test": "failure", "phpunit": "skipped"},
                        junit_status="valid",
                        tests={"total": 2, "passed": 2, "failed": 0, "skipped": 0},
                    ),
                )
            else:
                write_json(bad_missing_dir / f"aux-unit-{variant}.json", unit_aux_record(variant))
                write_json(bad_skip_phpunit_dir / f"aux-unit-{variant}.json", unit_aux_record(variant))

        self.assertEqual(ci_result.adjudicate_unit("success", str(bad_missing_dir), MERGE_SHA), ("HOLD", True))
        self.assertEqual(ci_result.adjudicate_unit("failure", str(bad_skip_phpunit_dir), MERGE_SHA), ("HOLD", True))


class TestAggregateAndGate(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="ci-result-agg-")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def _run_aggregate(
        self,
        ubuntu_rec: dict[str, object] | None,
        windows_rec: dict[str, object] | None,
        *,
        event: str = "pull_request",
        head_sha: str = MERGE_SHA,
        source_head_sha: str = SOURCE_HEAD_SHA,
        base_sha: str = BASE_SHA,
        tested_merge_sha: str = MERGE_SHA,
        ubuntu_job: str = "success",
        windows_job: str = "success",
        quality_job: str = "success",
        unit_job: str = "success",
        with_aux: bool = True,
        unit_override: dict[str, dict[str, object]] | None = None,
    ) -> tuple[dict[str, object], dict[str, str]]:
        u_path = self.root / "u.json"
        w_path = self.root / "w.json"
        if ubuntu_rec is not None:
            u_payload = dict(ubuntu_rec)
            u_payload.setdefault("run_id", "12345")
            u_payload.setdefault("run_attempt", 2)
            write_json(u_path, u_payload)
        if windows_rec is not None:
            w_payload = dict(windows_rec)
            w_payload.setdefault("run_id", "12345")
            w_payload.setdefault("run_attempt", 2)
            write_json(w_path, w_payload)

        q_path = ""
        unit_dir = ""
        if with_aux:
            q_payload = quality_aux_record(checkout_sha=head_sha)
            q_payload.setdefault("run_id", "12345")
            q_payload.setdefault("run_attempt", 2)
            qf = write_json(self.root / "aux-quality.json", q_payload)
            q_path = str(qf)
            ud = self.root / "unit"
            ud.mkdir(exist_ok=True)
            for variant in ci_result.UNIT_VARIANTS:
                rec = dict(
                    unit_override[variant]
                    if unit_override and variant in unit_override
                    else unit_aux_record(variant, checkout_sha=head_sha)
                )
                rec.setdefault("run_id", "12345")
                rec.setdefault("run_attempt", 2)
                write_json(ud / f"aux-unit-{variant}.json", rec)
            unit_dir = str(ud)

        out_dir = self.root / "out"
        gh_out = self.root / "github_output.txt"
        gh_out.write_text("", encoding="utf-8")

        env = {
            "CI_EVENT": event,
            "CI_HEAD_SHA": head_sha,
            "CI_SOURCE_HEAD_SHA": source_head_sha,
            "CI_BASE_SHA": base_sha,
            "CI_TESTED_MERGE_SHA": tested_merge_sha,
            "CI_BRANCH": "feat/example",
            "CI_RUN_ID": "12345",
            "CI_RUN_ATTEMPT": "2",
            "CI_UBUNTU_JOB_RESULT": ubuntu_job,
            "CI_WINDOWS_JOB_RESULT": windows_job,
            "CI_QUALITY_RESULT": quality_job,
            "CI_UNIT_RESULT": unit_job,
            "GITHUB_OUTPUT": str(gh_out),
        }
        args = argparse.Namespace(
            ubuntu_json=str(u_path),
            windows_json=str(w_path),
            quality_json=q_path,
            unit_dir=unit_dir,
            output_dir=str(out_dir),
        )
        with mock.patch.dict(os.environ, env, clear=False):
            rc = ci_result.aggregate(args)
        self.assertEqual(rc, 0)
        doc = json.loads((out_dir / "ci-result.json").read_text(encoding="utf-8"))
        outputs = dict(
            line.split("=", 1) for line in gh_out.read_text(encoding="utf-8").splitlines() if "=" in line
        )
        return doc, outputs

    def test_pass_complete_pr_identity(self) -> None:
        doc, outputs = self._run_aggregate(
            platform_record("ubuntu"),
            platform_record("windows"),
        )
        self.assertEqual(doc["outcome"], "PASS")
        self.assertEqual(doc["execution_state"], "complete")
        self.assertEqual(doc["head_sha"], MERGE_SHA)
        self.assertEqual(doc["source_head_sha"], SOURCE_HEAD_SHA)
        self.assertEqual(doc["base_sha"], BASE_SHA)
        self.assertEqual(doc["tested_merge_sha"], MERGE_SHA)
        self.assertEqual(doc["checkout_sha"], MERGE_SHA)
        self.assertEqual(outputs["outcome"], "PASS")
        self.assertEqual(outputs["execution_state"], "complete")

    def test_push_identity_fields(self) -> None:
        doc, _ = self._run_aggregate(
            platform_record("ubuntu", checkout_sha=PUSH_SHA),
            platform_record("windows", checkout_sha=PUSH_SHA),
            event="push",
            head_sha=PUSH_SHA,
            source_head_sha=PUSH_SHA,
            base_sha="",
            tested_merge_sha="",
        )
        self.assertEqual(doc["outcome"], "PASS")
        self.assertEqual(doc["execution_state"], "complete")
        self.assertEqual(doc["head_sha"], PUSH_SHA)
        self.assertEqual(doc["source_head_sha"], PUSH_SHA)
        self.assertIsNone(doc["base_sha"])
        self.assertIsNone(doc["tested_merge_sha"])
        self.assertEqual(doc["checkout_sha"], PUSH_SHA)

    def test_test_failed_plus_incomplete_platform(self) -> None:
        doc, outputs = self._run_aggregate(
            platform_record(
                "ubuntu",
                job_result="failure",
                failed_phase="test",
                tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
            ),
            None,
            ubuntu_job="failure",
            windows_job="cancelled",
        )
        self.assertEqual(doc["outcome"], "TEST_FAILED")
        self.assertEqual(doc["execution_state"], "incomplete")
        self.assertIsNone(doc["checkout_sha"])
        self.assertEqual(outputs["outcome"], "TEST_FAILED")
        self.assertEqual(outputs["execution_state"], "incomplete")

    def test_infra_failed_plus_incomplete_evidence(self) -> None:
        setup_fail = platform_record(
            "ubuntu",
            job_result="failure",
            failed_phase="setup",
            junit_status="not_run",
            tests={"total": 0, "passed": 0, "failed": 0, "skipped": 0},
            package={"name": None, "sha256": None},
            package_status="not_run",
            step_outcomes={
                "checkout": "success",
                "setup_php": "failure",
                "composer_install": "skipped",
                "phpunit": "skipped",
                "build_package": "skipped",
            },
        )
        doc, _ = self._run_aggregate(
            setup_fail,
            None,
            ubuntu_job="failure",
            windows_job="cancelled",
        )
        self.assertEqual(doc["outcome"], "INFRA_FAILED")
        self.assertEqual(doc["execution_state"], "incomplete")

    def test_only_incomplete_evidence_yields_null_incomplete(self) -> None:
        doc, outputs = self._run_aggregate(
            platform_record(
                "ubuntu",
                junit_status="missing",
                tests={"total": 0, "passed": 0, "failed": 0, "skipped": 0},
            ),
            platform_record(
                "windows",
                tests={"total": 4, "passed": 1, "failed": 0, "skipped": 0},
                omit_junit_status=True,
            ),
        )
        self.assertIsNone(doc["outcome"])
        self.assertEqual(doc["execution_state"], "incomplete")
        self.assertEqual(outputs["outcome"], "")
        self.assertEqual(outputs["execution_state"], "incomplete")

    def test_skipped_only_platform_returns_test_failed(self) -> None:
        doc, _ = self._run_aggregate(
            platform_record("ubuntu"),
            platform_record("windows", tests={"total": 3, "passed": 0, "failed": 0, "skipped": 3}),
        )
        self.assertEqual(doc["outcome"], "TEST_FAILED")
        self.assertEqual(doc["execution_state"], "complete")

    def test_wrong_subject_failure_plus_pass_yields_null_incomplete(self) -> None:
        doc, _ = self._run_aggregate(
            platform_record("ubuntu"),
            platform_record(
                "windows",
                checkout_sha=SOURCE_HEAD_SHA,  # wrong: PR must bind to tested_merge_sha
                job_result="failure",
                failed_phase="test",
                tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
            ),
            windows_job="failure",
        )
        self.assertIsNone(doc["outcome"])
        self.assertEqual(doc["execution_state"], "incomplete")

    def test_gate_condition(self) -> None:
        self.assertTrue(ci_result.gate_passes("PASS", "complete"))
        self.assertFalse(ci_result.gate_passes(None, "complete"))
        self.assertFalse(ci_result.gate_passes(None, "incomplete"))
        self.assertFalse(ci_result.gate_passes("TEST_FAILED", "complete"))
        self.assertFalse(ci_result.gate_passes("INFRA_FAILED", "complete"))
        self.assertFalse(ci_result.gate_passes("PASS", "incomplete"))

    def test_artifact_shape_and_package_sha256_preservation(self) -> None:
        expected_pkg_name = f"persian-gravity-{MERGE_SHA[:7]}.zip"
        ubuntu_hash = "2" * 64
        windows_hash = "2" * 64
        doc, _ = self._run_aggregate(
            platform_record(
                "ubuntu",
                package={"name": expected_pkg_name, "sha256": ubuntu_hash},
            ),
            platform_record(
                "windows",
                package={"name": expected_pkg_name, "sha256": windows_hash},
            ),
        )
        expected_root_keys = {
            "schema",
            "execution_state",
            "outcome",
            "head_sha",
            "source_head_sha",
            "base_sha",
            "tested_merge_sha",
            "checkout_sha",
            "branch",
            "event",
            "run_id",
            "run_attempt",
            "finished_at",
            "platforms",
        }
        expected_platform_keys = {
            "job_result",
            "checkout_sha",
            "failed_phase",
            "environment",
            "tests",
            "package",
        }
        self.assertEqual(set(doc.keys()), expected_root_keys)
        self.assertEqual(set(doc["platforms"].keys()), {"ubuntu", "windows"})
        self.assertEqual(set(doc["platforms"]["ubuntu"].keys()), expected_platform_keys)
        self.assertEqual(set(doc["platforms"]["windows"].keys()), expected_platform_keys)
        self.assertEqual(
            doc["platforms"]["ubuntu"]["package"],
            {"name": expected_pkg_name, "sha256": ubuntu_hash},
        )
        self.assertEqual(
            doc["platforms"]["windows"]["package"],
            {"name": expected_pkg_name, "sha256": windows_hash},
        )

    def _with_run(self, rec: dict[str, object], run_id: str = "12345", attempt: int = 1) -> dict[str, object]:
        out = dict(rec)
        out["run_id"] = run_id
        out["run_attempt"] = attempt
        return out

    def _win_pass(self, run_id: str = "12345", attempt: int = 1) -> dict[str, object]:
        rec = platform_record(
            "windows",
            step_outcomes={
                "checkout": "success",
                "restore_bytes": "success",
                "setup_php": "success",
                "composer_install": "success",
                "phpunit": "success",
                "build_package": "success",
            },
        )
        return self._with_run(rec, run_id=run_id, attempt=attempt)

    def _run_aggregate_dirs(
        self,
        *,
        case_name: str,
        ubuntu_dir: Path,
        windows_dir: Path,
        quality_dir: Path,
        unit_dir: Path,
        run_id: str = "12345",
        run_attempt: str = "2",
        event: str = "pull_request",
        head_sha: str = MERGE_SHA,
        source_head_sha: str = SOURCE_HEAD_SHA,
        base_sha: str = BASE_SHA,
        tested_merge_sha: str = MERGE_SHA,
        ubuntu_job: str = "success",
        windows_job: str = "success",
        quality_job: str = "success",
        unit_job: str = "success",
    ) -> tuple[dict[str, object], dict[str, str]]:
        out_dir = self.root / f"out-{case_name}"
        gh_out = self.root / f"gh-{case_name}.txt"
        gh_out.write_text("", encoding="utf-8")
        env = {
            "CI_EVENT": event,
            "CI_HEAD_SHA": head_sha,
            "CI_SOURCE_HEAD_SHA": source_head_sha,
            "CI_BASE_SHA": base_sha,
            "CI_TESTED_MERGE_SHA": tested_merge_sha,
            "CI_BRANCH": "feat/example",
            "CI_RUN_ID": run_id,
            "CI_RUN_ATTEMPT": run_attempt,
            "CI_UBUNTU_JOB_RESULT": ubuntu_job,
            "CI_WINDOWS_JOB_RESULT": windows_job,
            "CI_QUALITY_RESULT": quality_job,
            "CI_UNIT_RESULT": unit_job,
            "GITHUB_OUTPUT": str(gh_out),
        }
        args = argparse.Namespace(
            ubuntu_json=str(ubuntu_dir),
            windows_json=str(windows_dir),
            quality_json=str(quality_dir),
            unit_dir=str(unit_dir),
            output_dir=str(out_dir),
        )
        with mock.patch.dict(os.environ, env, clear=False):
            rc = ci_result.aggregate(args)
        self.assertEqual(rc, 0)
        doc = json.loads((out_dir / "ci-result.json").read_text(encoding="utf-8"))
        outputs = dict(
            line.split("=", 1) for line in gh_out.read_text(encoding="utf-8").splitlines() if "=" in line
        )
        return doc, outputs

    def test_aggregate_attempt_scoped_rerun_success_and_stale_rejection(self) -> None:
        # Attempt 2 rerun success: ubuntu/quality/unit-8.2..8.4 from a1, windows/unit-8.5 fresh in a2.
        case1 = self.root / "rerun-pass"
        write_json(case1 / "u" / "platform-ubuntu-a1" / "platform-ubuntu.json", self._with_run(platform_record("ubuntu"), "12345", 1))
        write_json(
            case1 / "w" / "platform-windows-a1" / "platform-windows.json",
            self._with_run(
                platform_record(
                    "windows",
                    job_result="failure",
                    failed_phase="test",
                    tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
                    step_outcomes={
                        "checkout": "success",
                        "restore_bytes": "success",
                        "setup_php": "success",
                        "composer_install": "success",
                        "phpunit": "failure",
                        "build_package": "skipped",
                    },
                ),
                "12345",
                1,
            ),
        )
        write_json(case1 / "w" / "platform-windows-a2" / "platform-windows.json", self._win_pass("12345", 2))
        write_json(case1 / "q" / "aux-quality-a1" / "aux-quality.json", self._with_run(quality_aux_record(), "12345", 1))
        for variant in ci_result.UNIT_VARIANTS:
            write_json(case1 / "un" / f"aux-unit-{variant}-a1" / f"aux-unit-{variant}.json", self._with_run(unit_aux_record(variant), "12345", 1))
        write_json(case1 / "un" / "aux-unit-8.5-a2" / "aux-unit-8.5.json", self._with_run(unit_aux_record("8.5"), "12345", 2))

        doc, outputs = self._run_aggregate_dirs(
            case_name="rerun-pass",
            ubuntu_dir=case1 / "u",
            windows_dir=case1 / "w",
            quality_dir=case1 / "q",
            unit_dir=case1 / "un",
        )
        self.assertEqual(doc["outcome"], "PASS")
        self.assertEqual(doc["execution_state"], "complete")
        self.assertEqual(outputs["artifact_name"], f"ci-result_{MERGE_SHA[:7]}_a2")
        self.assertEqual(
            set(doc["platforms"]["ubuntu"].keys()),
            {"job_result", "checkout_sha", "failed_phase", "environment", "tests", "package"},
        )
        self.assertEqual(
            set(doc["platforms"]["windows"].keys()),
            {"job_result", "checkout_sha", "failed_phase", "environment", "tests", "package"},
        )

        # Attempt 2 crash leaving only stale a1 Windows TEST_FAILED.
        case2 = self.root / "rerun-stale-fail"
        write_json(case2 / "u" / "platform-ubuntu-a1" / "platform-ubuntu.json", self._with_run(platform_record("ubuntu"), "12345", 1))
        write_json(
            case2 / "w" / "platform-windows-a1" / "platform-windows.json",
            self._with_run(
                platform_record(
                    "windows",
                    job_result="failure",
                    failed_phase="test",
                    tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
                    step_outcomes={
                        "checkout": "success",
                        "restore_bytes": "success",
                        "setup_php": "success",
                        "composer_install": "success",
                        "phpunit": "failure",
                        "build_package": "skipped",
                    },
                ),
                "12345",
                1,
            ),
        )
        write_json(case2 / "q" / "aux-quality-a1" / "aux-quality.json", self._with_run(quality_aux_record(), "12345", 1))
        for variant in ci_result.UNIT_VARIANTS:
            write_json(case2 / "un" / f"aux-unit-{variant}-a1" / f"aux-unit-{variant}.json", self._with_run(unit_aux_record(variant), "12345", 1))
        doc2, _ = self._run_aggregate_dirs(
            case_name="rerun-stale-fail",
            ubuntu_dir=case2 / "u",
            windows_dir=case2 / "w",
            quality_dir=case2 / "q",
            unit_dir=case2 / "un",
            windows_job="failure",
        )
        self.assertIsNone(doc2["outcome"])
        self.assertEqual(doc2["execution_state"], "incomplete")

        # Attempt 2 crash leaving only stale a1 Windows PASS with CI_WINDOWS_JOB_RESULT=failure.
        case3 = self.root / "rerun-stale-pass"
        write_json(case3 / "u" / "platform-ubuntu-a1" / "platform-ubuntu.json", self._with_run(platform_record("ubuntu"), "12345", 1))
        write_json(case3 / "w" / "platform-windows-a1" / "platform-windows.json", self._win_pass("12345", 1))
        write_json(case3 / "q" / "aux-quality-a1" / "aux-quality.json", self._with_run(quality_aux_record(), "12345", 1))
        for variant in ci_result.UNIT_VARIANTS:
            write_json(case3 / "un" / f"aux-unit-{variant}-a1" / f"aux-unit-{variant}.json", self._with_run(unit_aux_record(variant), "12345", 1))
        doc3, _ = self._run_aggregate_dirs(
            case_name="rerun-stale-pass",
            ubuntu_dir=case3 / "u",
            windows_dir=case3 / "w",
            quality_dir=case3 / "q",
            unit_dir=case3 / "un",
            windows_job="failure",
        )
        self.assertIsNone(doc3["outcome"])
        self.assertEqual(doc3["execution_state"], "incomplete")

        # Attempt 2 unit crash leaving only stale a1 aux-unit-* PASS records.
        verdict, inc = ci_result.adjudicate_unit(
            "failure", str(case3 / "un"), MERGE_SHA, expected_run_id="12345", expected_attempt=2
        )
        self.assertEqual(verdict, "HOLD")
        self.assertTrue(inc)

    def test_aggregate_rejects_invalid_event_missing_merge_sha_and_bad_attempt(self) -> None:
        base_dir = self.root / "id-strict"
        u_dir = base_dir / "u"
        w_dir = base_dir / "w"
        q_dir = base_dir / "q"
        un_dir = base_dir / "un"
        write_json(u_dir / "platform-ubuntu-a1" / "platform-ubuntu.json", self._with_run(platform_record("ubuntu"), "12345", 1))
        write_json(w_dir / "platform-windows-a1" / "platform-windows.json", self._win_pass("12345", 1))
        write_json(q_dir / "aux-quality-a1" / "aux-quality.json", self._with_run(quality_aux_record(), "12345", 1))
        for variant in ci_result.UNIT_VARIANTS:
            write_json(un_dir / f"aux-unit-{variant}-a1" / f"aux-unit-{variant}.json", self._with_run(unit_aux_record(variant), "12345", 1))

        # Control: the exact same artifact directories MUST pass when identity/attempt are valid.
        ctrl_doc, _ = self._run_aggregate_dirs(
            case_name="id-strict-control",
            ubuntu_dir=u_dir,
            windows_dir=w_dir,
            quality_dir=q_dir,
            unit_dir=un_dir,
            event="pull_request",
            tested_merge_sha=MERGE_SHA,
            run_attempt="1",
        )
        self.assertEqual(ctrl_doc["outcome"], "PASS")
        self.assertEqual(ctrl_doc["execution_state"], "complete")

        cases = [
            ("empty_event", {"event": "", "run_attempt": "1"}),
            ("unsupported_event", {"event": "pull_request_target", "run_attempt": "1"}),
            ("missing_merge_sha", {"event": "pull_request", "tested_merge_sha": "", "run_attempt": "1"}),
            ("attempt_zero", {"event": "pull_request", "run_attempt": "0"}),
            ("attempt_alpha", {"event": "pull_request", "run_attempt": "abc"}),
        ]
        for name, kwargs in cases:
            with self.subTest(case=name):
                doc, _ = self._run_aggregate_dirs(
                    case_name=name,
                    ubuntu_dir=u_dir,
                    windows_dir=w_dir,
                    quality_dir=q_dir,
                    unit_dir=un_dir,
                    **kwargs,
                )
                self.assertIsNone(doc["outcome"])
                self.assertEqual(doc["execution_state"], "incomplete")

    def test_workflow_dispatch_identity_fields_pass(self) -> None:
        base_dir = self.root / "wf-dispatch"
        u_dir = base_dir / "u"
        w_dir = base_dir / "w"
        q_dir = base_dir / "q"
        un_dir = base_dir / "un"
        write_json(u_dir / "platform-ubuntu-a1" / "platform-ubuntu.json", self._with_run(platform_record("ubuntu", checkout_sha=PUSH_SHA), "12345", 1))
        write_json(
            w_dir / "platform-windows-a1" / "platform-windows.json",
            self._with_run(
                platform_record(
                    "windows",
                    checkout_sha=PUSH_SHA,
                    step_outcomes={
                        "checkout": "success",
                        "restore_bytes": "success",
                        "setup_php": "success",
                        "composer_install": "success",
                        "phpunit": "success",
                        "build_package": "success",
                    },
                ),
                "12345",
                1,
            ),
        )
        write_json(q_dir / "aux-quality-a1" / "aux-quality.json", self._with_run(quality_aux_record(checkout_sha=PUSH_SHA), "12345", 1))
        for variant in ci_result.UNIT_VARIANTS:
            write_json(un_dir / f"aux-unit-{variant}-a1" / f"aux-unit-{variant}.json", self._with_run(unit_aux_record(variant, checkout_sha=PUSH_SHA), "12345", 1))

        doc, _ = self._run_aggregate_dirs(
            case_name="wf-dispatch",
            ubuntu_dir=u_dir,
            windows_dir=w_dir,
            quality_dir=q_dir,
            unit_dir=un_dir,
            run_attempt="1",
            event="workflow_dispatch",
            head_sha=PUSH_SHA,
            source_head_sha=PUSH_SHA,
            base_sha="",
            tested_merge_sha="",
        )
        self.assertEqual(doc["outcome"], "PASS")
        self.assertEqual(doc["execution_state"], "complete")
        self.assertEqual(doc["head_sha"], PUSH_SHA)
        self.assertEqual(doc["source_head_sha"], PUSH_SHA)
        self.assertIsNone(doc["base_sha"])
        self.assertIsNone(doc["tested_merge_sha"])
        self.assertEqual(doc["checkout_sha"], PUSH_SHA)

    def _populate_pass_dirs(self, base_dir: Path, run_id: str = "12345", attempt: int = 1, checkout_sha: str = MERGE_SHA) -> tuple[Path, Path, Path, Path]:
        u_dir = base_dir / "u"
        w_dir = base_dir / "w"
        q_dir = base_dir / "q"
        un_dir = base_dir / "un"
        write_json(u_dir / f"platform-ubuntu-a{attempt}" / "platform-ubuntu.json", self._with_run(platform_record("ubuntu", checkout_sha=checkout_sha), run_id, attempt))
        write_json(
            w_dir / f"platform-windows-a{attempt}" / "platform-windows.json",
            self._with_run(platform_record("windows", checkout_sha=checkout_sha), run_id, attempt),
        )
        write_json(q_dir / f"aux-quality-a{attempt}" / "aux-quality.json", self._with_run(quality_aux_record(checkout_sha=checkout_sha), run_id, attempt))
        for variant in ci_result.UNIT_VARIANTS:
            write_json(
                un_dir / f"aux-unit-{variant}-a{attempt}" / f"aux-unit-{variant}.json",
                self._with_run(unit_aux_record(variant, checkout_sha=checkout_sha), run_id, attempt),
            )
        return u_dir, w_dir, q_dir, un_dir

    def test_aggregate_rejects_missing_or_blank_run_id_and_run_attempt_and_blocks_foreign_attribution(self) -> None:
        u_dir, w_dir, q_dir, un_dir = self._populate_pass_dirs(self.root / "f9-pass", run_id="12345", attempt=1)
        ctrl, _ = self._run_aggregate_dirs(
            case_name="f9-ctrl",
            ubuntu_dir=u_dir,
            windows_dir=w_dir,
            quality_dir=q_dir,
            unit_dir=un_dir,
            run_id="12345",
            run_attempt="1",
        )
        self.assertEqual(ctrl["outcome"], "PASS")
        self.assertEqual(ctrl["execution_state"], "complete")

        bad_envs = [
            ("blank_run_id", {"CI_RUN_ID": "", "CI_RUN_ATTEMPT": "1"}),
            ("ws_run_id", {"CI_RUN_ID": "   ", "CI_RUN_ATTEMPT": "1"}),
            ("embedded_ws_run_id", {"CI_RUN_ID": "123 456", "CI_RUN_ATTEMPT": "1"}),
            ("missing_run_id", {"CI_RUN_ID": None, "CI_RUN_ATTEMPT": "1"}),
            ("blank_run_attempt", {"CI_RUN_ID": "12345", "CI_RUN_ATTEMPT": ""}),
            ("missing_run_attempt", {"CI_RUN_ID": "12345", "CI_RUN_ATTEMPT": None}),
        ]
        for name, overrides in bad_envs:
            with self.subTest(case=name):
                out_dir = self.root / f"out-f9-{name}"
                gh_out = self.root / f"gh-f9-{name}.txt"
                gh_out.write_text("", encoding="utf-8")
                env: dict[str, str] = {
                    "CI_EVENT": "pull_request",
                    "CI_HEAD_SHA": MERGE_SHA,
                    "CI_SOURCE_HEAD_SHA": SOURCE_HEAD_SHA,
                    "CI_BASE_SHA": BASE_SHA,
                    "CI_TESTED_MERGE_SHA": MERGE_SHA,
                    "CI_BRANCH": "feat/example",
                    "CI_UBUNTU_JOB_RESULT": "success",
                    "CI_WINDOWS_JOB_RESULT": "success",
                    "CI_QUALITY_RESULT": "success",
                    "CI_UNIT_RESULT": "success",
                    "GITHUB_OUTPUT": str(gh_out),
                }
                for key, val in overrides.items():
                    if val is not None:
                        env[key] = val
                args = argparse.Namespace(
                    ubuntu_json=str(u_dir),
                    windows_json=str(w_dir),
                    quality_json=str(q_dir),
                    unit_dir=str(un_dir),
                    output_dir=str(out_dir),
                )
                with mock.patch.dict(os.environ, env, clear=True):
                    self.assertEqual(ci_result.aggregate(args), 0)
                doc = json.loads((out_dir / "ci-result.json").read_text(encoding="utf-8"))
                self.assertIsNone(doc["outcome"])
                self.assertEqual(doc["execution_state"], "incomplete")

        # F9b: blank CI_RUN_ID / CI_RUN_ATTEMPT must NOT attribute a foreign run's TEST_FAILED.
        f_u, f_w, f_q, f_un = self._populate_pass_dirs(self.root / "f9b-foreign", run_id="99999", attempt=1)
        write_json(
            f_w / "platform-windows-a1" / "platform-windows.json",
            self._with_run(
                platform_record(
                    "windows",
                    job_result="failure",
                    failed_phase="test",
                    tests={"total": 2, "passed": 1, "failed": 1, "skipped": 0},
                ),
                "99999",
                1,
            ),
        )
        for name, run_id, run_attempt in (("blank_run_id_foreign", "", "1"), ("blank_attempt_foreign", "99999", "")):
            with self.subTest(case=name):
                doc, _ = self._run_aggregate_dirs(
                    case_name=name,
                    ubuntu_dir=f_u,
                    windows_dir=f_w,
                    quality_dir=f_q,
                    unit_dir=f_un,
                    run_id=run_id,
                    run_attempt=run_attempt,
                    windows_job="failure",
                )
                self.assertIsNone(doc["outcome"])
                self.assertEqual(doc["execution_state"], "incomplete")

    def test_aggregate_rejects_corrupt_higher_attempt_dir_future_attempt_dir_ambiguous_flat_and_dir_attempt_spoof(self) -> None:
        # 1. Empty platform-windows-a2/ must NOT fall back to a1.
        u1, w1, q1, un1 = self._populate_pass_dirs(self.root / "f10-empty-a2", run_id="12345", attempt=1)
        (w1 / "platform-windows-a2").mkdir(parents=True, exist_ok=True)
        doc1, _ = self._run_aggregate_dirs(
            case_name="f10-empty-a2",
            ubuntu_dir=u1,
            windows_dir=w1,
            quality_dir=q1,
            unit_dir=un1,
            run_attempt="2",
        )
        self.assertIsNone(doc1["outcome"])
        self.assertEqual(doc1["execution_state"], "incomplete")

        # 2. Future platform-ubuntu-a2/ alongside valid a1 on Attempt 1.
        u2, w2, q2, un2 = self._populate_pass_dirs(self.root / "f10-future", run_id="12345", attempt=1)
        write_json(u2 / "platform-ubuntu-a2" / "platform-ubuntu.json", self._with_run(platform_record("ubuntu"), "12345", 2))
        doc2, _ = self._run_aggregate_dirs(
            case_name="f10-future",
            ubuntu_dir=u2,
            windows_dir=w2,
            quality_dir=q2,
            unit_dir=un2,
            run_attempt="1",
        )
        self.assertIsNone(doc2["outcome"])
        self.assertEqual(doc2["execution_state"], "incomplete")

        # 3. Ambiguous flat platform-ubuntu.json coexisting with platform-ubuntu-a1/.
        u3, w3, q3, un3 = self._populate_pass_dirs(self.root / "f10-flat", run_id="12345", attempt=1)
        write_json(u3 / "platform-ubuntu.json", self._with_run(platform_record("ubuntu"), "12345", 1))
        doc3, _ = self._run_aggregate_dirs(
            case_name="f10-flat",
            ubuntu_dir=u3,
            windows_dir=w3,
            quality_dir=q3,
            unit_dir=un3,
            run_attempt="1",
        )
        self.assertIsNone(doc3["outcome"])
        self.assertEqual(doc3["execution_state"], "incomplete")

        # 4. Directory/payload attempt spoof: a1 dir claiming run_attempt=2, and a2 dir claiming run_attempt=1.
        u4, w4, q4, un4 = self._populate_pass_dirs(self.root / "f10-spoof-1", run_id="12345", attempt=1)
        write_json(w4 / "platform-windows-a1" / "platform-windows.json", self._with_run(platform_record("windows"), "12345", 2))
        doc4, _ = self._run_aggregate_dirs(
            case_name="f10-spoof-1",
            ubuntu_dir=u4,
            windows_dir=w4,
            quality_dir=q4,
            unit_dir=un4,
            run_attempt="2",
        )
        self.assertIsNone(doc4["outcome"])
        self.assertEqual(doc4["execution_state"], "incomplete")

        u5, w5, q5, un5 = self._populate_pass_dirs(self.root / "f10-spoof-2", run_id="12345", attempt=1)
        write_json(w5 / "platform-windows-a2" / "platform-windows.json", self._with_run(platform_record("windows"), "12345", 1))
        doc5, _ = self._run_aggregate_dirs(
            case_name="f10-spoof-2",
            ubuntu_dir=u5,
            windows_dir=w5,
            quality_dir=q5,
            unit_dir=un5,
            run_attempt="2",
        )
        self.assertIsNone(doc5["outcome"])
        self.assertEqual(doc5["execution_state"], "incomplete")

    def test_push_and_workflow_dispatch_reject_missing_source_head_sha(self) -> None:
        u_dir, w_dir, q_dir, un_dir = self._populate_pass_dirs(self.root / "f14-src", run_id="12345", attempt=1, checkout_sha=PUSH_SHA)
        ctrl, _ = self._run_aggregate_dirs(
            case_name="f14-ctrl",
            ubuntu_dir=u_dir,
            windows_dir=w_dir,
            quality_dir=q_dir,
            unit_dir=un_dir,
            run_attempt="1",
            event="push",
            head_sha=PUSH_SHA,
            source_head_sha=PUSH_SHA,
            base_sha="",
            tested_merge_sha="",
        )
        self.assertEqual(ctrl["outcome"], "PASS")
        self.assertEqual(ctrl["execution_state"], "complete")

        for ev in ("push", "workflow_dispatch"):
            with self.subTest(event=ev):
                doc, _ = self._run_aggregate_dirs(
                    case_name=f"f14-{ev}",
                    ubuntu_dir=u_dir,
                    windows_dir=w_dir,
                    quality_dir=q_dir,
                    unit_dir=un_dir,
                    run_attempt="1",
                    event=ev,
                    head_sha=PUSH_SHA,
                    source_head_sha="",
                    base_sha="",
                    tested_merge_sha="",
                )
                self.assertIsNone(doc["outcome"])
                self.assertEqual(doc["execution_state"], "incomplete")


_GHA_TOKEN_RE = re.compile(
    r"\s*(?:"
    r"(?P<op>&&|\|\||==|!=|[()!])"
    r"|(?P<str>'(?:[^']|'')*'|\"(?:[^\"]|\\\")*\")"
    r"|(?P<ident>[A-Za-z_][A-Za-z0-9_.-]*)"
    r")"
)


def _strip_yaml_quotes(value: str) -> str:
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
        return value[1:-1]
    return value


def _extract_workflow_step(yml_text: str, job_name: str, step_name: str) -> dict[str, str]:
    """Extract one step's scalar/block keys from jobs.<job_name>.steps using indentation."""
    lines = yml_text.splitlines()

    def indent_of(line: str) -> int:
        return len(line) - len(line.lstrip(" "))

    def is_ignorable(line: str) -> bool:
        stripped = line.lstrip(" ")
        return not stripped or stripped.startswith("#")

    jobs_indent: int | None = None
    job_indent: int | None = None
    steps_indent: int | None = None
    in_job = False
    in_steps = False
    raw_steps: list[dict[str, str]] = []
    current_step: dict[str, str] | None = None
    step_item_indent: int | None = None

    idx = 0
    while idx < len(lines):
        line = lines[idx]
        if is_ignorable(line):
            idx += 1
            continue
        ind = indent_of(line)
        stripped = line.strip()

        if jobs_indent is None:
            if stripped == "jobs:":
                jobs_indent = ind
            idx += 1
            continue

        if ind <= jobs_indent:
            break

        if not in_job:
            if job_indent is None:
                job_indent = ind
            if ind == job_indent and stripped == f"{job_name}:":
                in_job = True
            idx += 1
            continue

        if job_indent is not None and ind <= job_indent:
            break

        if not in_steps:
            if steps_indent is None and stripped == "steps:":
                steps_indent = ind
                in_steps = True
            idx += 1
            continue

        if steps_indent is not None and ind <= steps_indent:
            break

        if stripped.startswith("- "):
            if step_item_indent is None or ind == step_item_indent:
                step_item_indent = ind
                if current_step is not None:
                    raw_steps.append(current_step)
                current_step = {}
                rest = stripped[2:].strip()
                if ":" in rest:
                    k, v = rest.split(":", 1)
                    current_step[k.strip()] = _strip_yaml_quotes(v)
                idx += 1
                continue

        if current_step is not None and step_item_indent is not None and ind > step_item_indent:
            # Only capture direct step-level keys (not nested keys under with:/env:).
            if ind != step_item_indent + 2:
                idx += 1
                continue
            if ":" in stripped:
                key, rest = stripped.split(":", 1)
                key = key.strip()
                val = rest.strip()
                if val in ("|", "|-", "|+", ">", ">-", ">+"):
                    block_lines: list[str] = []
                    idx += 1
                    while idx < len(lines):
                        nxt = lines[idx]
                        if not nxt.strip():
                            block_lines.append("")
                            idx += 1
                            continue
                        if indent_of(nxt) <= ind:
                            break
                        block_lines.append(nxt.strip())
                        idx += 1
                    current_step[key] = "\n".join(block_lines).strip()
                    continue
                current_step[key] = _strip_yaml_quotes(val)
        idx += 1

    if current_step is not None:
        raw_steps.append(current_step)

    for step in raw_steps:
        if step.get("name") == step_name:
            return step
    raise AssertionError(f"Step {step_name!r} not found under jobs.{job_name}.steps")


def _tokenize_gha_expr(expr: str) -> list[tuple[str, str]]:
    tokens: list[tuple[str, str]] = []
    pos = 0
    while pos < len(expr):
        if expr[pos:].isspace():
            break
        match = _GHA_TOKEN_RE.match(expr, pos)
        if not match:
            raise ValueError(f"Unsupported token near {expr[pos:]!r}")
        if match.group("op"):
            tokens.append(("OP", match.group("op")))
        elif match.group("str"):
            raw = match.group("str")
            if raw[0] == "'":
                tokens.append(("STR", raw[1:-1].replace("''", "'")))
            else:
                tokens.append(("STR", raw[1:-1].replace('\\"', '"')))
        else:
            tokens.append(("IDENT", match.group("ident")))
        pos = match.end()
    return tokens


def _eval_gha_gate_expr(expr: str, context: dict[str, object]) -> tuple[bool, bool]:
    """Safely evaluate a GitHub Actions gate `if:` expression without eval().

    Returns (result, used_always).
    """
    tokens = _tokenize_gha_expr(expr)
    pos = 0
    used_always = False

    def peek() -> tuple[str, str] | None:
        return tokens[pos] if pos < len(tokens) else None

    def consume() -> tuple[str, str]:
        nonlocal pos
        tok = tokens[pos]
        pos += 1
        return tok

    def parse_or() -> bool:
        left = parse_and()
        while peek() == ("OP", "||"):
            consume()
            right = parse_and()
            left = left or right
        return left

    def parse_and() -> bool:
        left = parse_cmp()
        while peek() == ("OP", "&&"):
            consume()
            right = parse_cmp()
            left = left and right
        return left

    def parse_value() -> object:
        nonlocal used_always
        tok = peek()
        if tok is None:
            raise ValueError("Unexpected end of expression")
        if tok == ("OP", "("):
            consume()
            val = parse_or()
            if consume() != ("OP", ")"):
                raise ValueError("Expected closing parenthesis")
            return val
        if tok == ("OP", "!"):
            consume()
            return not bool(parse_value())
        if tok[0] == "STR":
            consume()
            return tok[1]
        if tok[0] == "IDENT":
            ident = consume()[1]
            if peek() == ("OP", "("):
                consume()
                if consume() != ("OP", ")"):
                    raise ValueError(f"Unsupported arguments for {ident}()")
                if ident == "always":
                    used_always = True
                    return True
                raise ValueError(f"Unsupported function call: {ident}()")
            if ident == "true":
                return True
            if ident == "false":
                return False
            if ident not in context:
                raise ValueError(f"Unknown identifier: {ident}")
            return context[ident]
        raise ValueError(f"Unexpected token: {tok!r}")

    def parse_cmp() -> bool:
        left = parse_value()
        nxt = peek()
        if nxt in (("OP", "=="), ("OP", "!=")):
            op = consume()[1]
            right = parse_value()
            return (left == right) if op == "==" else (left != right)
        return bool(left)

    result = parse_or()
    if pos != len(tokens):
        raise ValueError(f"Unexpected trailing token: {tokens[pos]!r}")
    return result, used_always


class TestWorkflowAndPhpunitContracts(unittest.TestCase):
    def _gate_expr_mismatches(self, expr: str) -> list[str]:
        mismatches: list[str] = []
        for outcome in ("PASS", "TEST_FAILED", "INFRA_FAILED", None, ""):
            for execution_state in ("complete", "incomplete", ""):
                ctx = {
                    "steps.aggregate.outputs.outcome": "" if outcome is None else outcome,
                    "steps.aggregate.outputs.execution_state": execution_state,
                }
                gate_triggers, used_always = _eval_gha_gate_expr(expr, ctx)
                if not used_always:
                    mismatches.append(f"missing always() for ({outcome!r}, {execution_state!r})")
                if (not gate_triggers) != ci_result.gate_passes(outcome, execution_state):
                    mismatches.append(
                        f"mismatch for ({outcome!r}, {execution_state!r}): "
                        f"workflow_allows={not gate_triggers}, gate_passes={ci_result.gate_passes(outcome, execution_state)}"
                    )
        return mismatches

    def _assert_expr_matches_gate_passes(self, expr: str) -> None:
        mismatches = self._gate_expr_mismatches(expr)
        self.assertEqual(mismatches, [], f"Gate expression {expr!r} diverged: {mismatches}")

    def test_ci_workflow_gate_condition_matches_gate_passes(self) -> None:
        ci_yml = (REPO_ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        gate_step = _extract_workflow_step(ci_yml, "ci-result-aggregate", "Enforce ci-result/2 gate")

        self.assertIn("if", gate_step, "Gate step missing if: condition")
        self.assertIn("run", gate_step, "Gate step missing run: script")
        self._assert_expr_matches_gate_passes(gate_step["if"])

        exit_match = re.search(r"\bexit\s+([0-9]+)\b", gate_step["run"])
        self.assertIsNotNone(exit_match, "Gate step must exit with a non-zero status code")
        assert exit_match is not None
        self.assertGreater(int(exit_match.group(1)), 0)

    def test_gate_semantic_evaluator_accepts_reformatting_and_rejects_weakened_exprs(self) -> None:
        # Harmless reformatting (double quotes, reversed operands, extra whitespace) must pass.
        reformatted = (
            '(  "complete" != steps.aggregate.outputs.execution_state '
            '|| "PASS" != steps.aggregate.outputs.outcome ) && always()'
        )
        self._assert_expr_matches_gate_passes(reformatted)

        # Weakened expressions must fail to match ci_result.gate_passes().
        weakened_exprs = (
            "always() && steps.aggregate.outputs.outcome != 'PASS'",
            "always() && (steps.aggregate.outputs.outcome != 'PASS' && steps.aggregate.outputs.execution_state != 'complete')",
            "steps.aggregate.outputs.outcome != 'PASS' || steps.aggregate.outputs.execution_state != 'complete'",
        )
        for bad_expr in weakened_exprs:
            with self.subTest(bad_expr=bad_expr):
                self.assertNotEqual(self._gate_expr_mismatches(bad_expr), [])

    def test_phpunit_config_exposes_warning_and_deprecation_details_without_changing_pass_policy(self) -> None:
        config_path = REPO_ROOT / "phpunit.xml.dist"
        root = ET.parse(config_path).getroot()
        self.assertEqual(root.tag, "phpunit")
        self.assertEqual(root.attrib.get("displayDetailsOnTestsThatTriggerWarnings"), "true")
        self.assertEqual(root.attrib.get("displayDetailsOnTestsThatTriggerDeprecations"), "true")
        self.assertNotEqual(root.attrib.get("failOnWarning"), "true")
        self.assertNotEqual(root.attrib.get("failOnDeprecation"), "true")

    def test_windows_restore_bytes_clears_git_index_and_verifies_full_tree_blobs(self) -> None:
        ci_yml = (REPO_ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        step = _extract_workflow_step(
            ci_yml,
            "ci-result-windows",
            "Restore committed file bytes before Windows tests",
        )
        run_script = step.get("run", "")
        self.assertIn("git config --local core.autocrlf false", run_script)
        self.assertIn("git config --local core.eol lf", run_script)
        self.assertIn("rm -f .git/index", run_script)
        self.assertIn("git reset --hard HEAD", run_script)
        self.assertLess(
            run_script.index("rm -f .git/index"),
            run_script.index("git reset --hard HEAD"),
            ".git/index must be removed before git reset --hard HEAD",
        )
        self.assertIn("git ls-tree -r -z HEAD", run_script)
        self.assertIn("git diff --exit-code", run_script)
        self.assertNotIn("git cat-file blob", run_script)

    def test_windows_index_reset_restores_exact_lf_bytes_even_with_non_racy_stat_cache(self) -> None:
        with tempfile.TemporaryDirectory(prefix="ci-result-crlf-") as tmp:
            repo = Path(tmp)
            tracked = repo / "sample.txt"
            env = dict(
                os.environ,
                GIT_AUTHOR_NAME="CI Test",
                GIT_AUTHOR_EMAIL="ci-test@example.invalid",
                GIT_COMMITTER_NAME="CI Test",
                GIT_COMMITTER_EMAIL="ci-test@example.invalid",
            )

            def git(*args: str) -> None:
                subprocess.run(["git", "-C", str(repo), *args], env=env, check=True, capture_output=True)

            git("init")
            git("config", "--local", "core.autocrlf", "false")
            tracked.write_bytes(b"line1\nline2\n")
            git("add", "sample.txt")
            git("commit", "-m", "init lf fixture")

            # Simulate Windows autocrlf=true checkout followed by non-racy stat cache:
            # file's mtime still matches its cached index entry, while .git/index's own
            # mtime is strictly newer (checkout crossed a 1-second boundary).
            git("config", "--local", "core.autocrlf", "true")
            tracked.write_bytes(b"line1\r\nline2\r\n")
            git("add", "sample.txt")
            index_path = repo / ".git" / "index"
            now = index_path.stat().st_mtime
            os.utime(index_path, (now + 5, now + 5))
            git("config", "--local", "core.autocrlf", "false")
            git("config", "--local", "core.eol", "lf")
            # Confirm the bug exists before clearing .git/index, then confirm the fix.
            git("reset", "--hard", "HEAD")
            self.assertEqual(tracked.read_bytes(), b"line1\r\nline2\r\n")
            index_path.unlink()
            git("reset", "--hard", "HEAD")

            self.assertEqual(tracked.read_bytes(), b"line1\nline2\n")
            git("diff", "--exit-code")

    def test_workflow_uses_attempt_scoped_artifacts_and_preserves_read_only_perms(self) -> None:
        ci_yml = (REPO_ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")

        self.assertIn("permissions:\n  contents: read", ci_yml)
        self.assertNotIn("actions: write", ci_yml)

        expected_uploads = [
            ("quality", "Upload quality auxiliary record", "aux-quality-a${{ github.run_attempt }}"),
            ("unit", "Upload unit auxiliary record", "aux-unit-${{ matrix.php }}-a${{ github.run_attempt }}"),
            ("ci-result-ubuntu", "Upload ubuntu platform record", "platform-ubuntu-a${{ github.run_attempt }}"),
            ("ci-result-windows", "Upload windows platform record", "platform-windows-a${{ github.run_attempt }}"),
        ]
        for job_name, step_name, expected_name in expected_uploads:
            with self.subTest(upload=f"{job_name}:{step_name}"):
                step = _extract_workflow_step(ci_yml, job_name, step_name)
                self.assertIn(f"name: {expected_name}", ci_yml)
                self.assertTrue(step.get("uses", "").startswith("actions/upload-artifact@"))

        expected_downloads = [
            ("Download ubuntu platform record", "pattern: platform-ubuntu-a*"),
            ("Download windows platform record", "pattern: platform-windows-a*"),
            ("Download quality auxiliary record", "pattern: aux-quality-a*"),
            ("Download unit auxiliary records", "pattern: aux-unit-*-a*"),
        ]
        for step_name, expected_pattern in expected_downloads:
            with self.subTest(download=step_name):
                step = _extract_workflow_step(ci_yml, "ci-result-aggregate", step_name)
                self.assertIn(expected_pattern, ci_yml)
                self.assertTrue(step.get("uses", "").startswith("actions/download-artifact@"))
        self.assertNotIn("merge-multiple: true", ci_yml)

        for job_name, step_name in (
            ("quality", "Collect quality failure classification"),
            ("unit", "Collect unit failure classification"),
            ("ci-result-ubuntu", "Collect ubuntu ci-result/2 platform record"),
            ("ci-result-windows", "Collect windows ci-result/2 platform record"),
        ):
            with self.subTest(collector=f"{job_name}:{step_name}"):
                _extract_workflow_step(ci_yml, job_name, step_name)
        self.assertGreaterEqual(ci_yml.count("CI_RUN_ID: ${{ github.run_id }}"), 5)
        self.assertGreaterEqual(ci_yml.count("CI_RUN_ATTEMPT: ${{ github.run_attempt }}"), 5)

    def test_workflow_isolates_junit_in_runner_temp_and_clears_stale_outputs(self) -> None:
        ci_yml = (REPO_ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")

        for job_name, collect_step_name, out_file in (
            ("ci-result-ubuntu", "Collect ubuntu ci-result/2 platform record", "${RUNNER_TEMP_DIR}/platform-ubuntu.json"),
            ("ci-result-windows", "Collect windows ci-result/2 platform record", "${RUNNER_TEMP_DIR}/platform-windows.json"),
        ):
            with self.subTest(platform=job_name):
                phpunit_step = _extract_workflow_step(ci_yml, job_name, "Run PHPUnit with JUnit log")
                pu_run = phpunit_step.get("run", "")
                self.assertIn('rm -f "${RUNNER_TEMP_DIR}/junit-platform.xml"', pu_run)
                self.assertIn('vendor/bin/phpunit --log-junit "${RUNNER_TEMP_DIR}/junit-platform.xml"', pu_run)
                self.assertNotIn("--log-junit junit.xml", pu_run)

                build_step = _extract_workflow_step(ci_yml, job_name, "Build archive package")
                self.assertIn('rm -f "${RUNNER_TEMP_DIR}/persian-gravity-${head7}.zip"', build_step.get("run", ""))

                collect_step = _extract_workflow_step(ci_yml, job_name, collect_step_name)
                c_run = collect_step.get("run", "")
                self.assertIn(f'rm -f "{out_file}"', c_run)
                self.assertIn('--junit "${RUNNER_TEMP_DIR}/junit-platform.xml"', c_run)

        unit_phpunit = _extract_workflow_step(ci_yml, "unit", "Run PHPUnit")
        self.assertIn('rm -f "${RUNNER_TEMP_DIR}/junit-unit.xml"', unit_phpunit.get("run", ""))
        unit_collect = _extract_workflow_step(ci_yml, "unit", "Collect unit failure classification")
        self.assertIn('rm -f "${RUNNER_TEMP_DIR}/aux-unit-${{ matrix.php }}.json"', unit_collect.get("run", ""))
        quality_collect = _extract_workflow_step(ci_yml, "quality", "Collect quality failure classification")
        self.assertIn('rm -f "${RUNNER_TEMP_DIR}/aux-quality.json"', quality_collect.get("run", ""))

        agg_section = ci_yml.split("  ci-result-aggregate:\n", 1)[1]
        self.assertIn("CI_RUN_ID: ${{ github.run_id }}", agg_section)
        self.assertIn("CI_RUN_ATTEMPT: ${{ github.run_attempt }}", agg_section)


if __name__ == "__main__":
    unittest.main()
