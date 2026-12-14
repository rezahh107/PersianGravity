#!/usr/bin/env php
<?php

declare(strict_types=1);

require_once __DIR__ . '/upstream-radar-publication.php';

// Replay the *same live scan results* through first-run and repeat-run
// persistence in an isolated copy. PR jobs never write canonical observations.
[$script, $firstRunRoot, $committedRoot, $candidateDir] = $argv + array( null, null, null, null );
if (!is_string($firstRunRoot) || !is_string($committedRoot) || !is_string($candidateDir)
    || !is_dir($firstRunRoot) || !is_dir($committedRoot) || !is_dir($candidateDir)
    || realpath($firstRunRoot) === realpath($committedRoot)) {
    fwrite(STDERR, "usage: upstream-radar-persistence-smoke.php FIRST_RUN_ROOT COMMITTED_ROOT LIVE_CANDIDATES_DIR\n");
    exit(1);
}

[$summary, $seen] = radarReadScan(dirname(rtrim($candidateDir, '/')));

$pristine = radarEvidenceHashes($committedRoot);
if (radarEvidenceHashes($firstRunRoot) !== $pristine) {
    throw new RuntimeException('first-run and committed fixtures did not start from identical evidence');
}

$wasCommitted = array();
foreach ($seen as $key => $candidate) {
    if ($key === 'gravityperks') {
        continue; // The reviewed Gravity Perks observation is never a creation fixture.
    }
    $relative = 'tools/compatibility/upstream-observations/' . $key . '/' . $candidate['detected_upstream_version'] . '.json';
    $committedPath = rtrim($committedRoot, '/') . '/' . $relative;
    $firstPath = rtrim($firstRunRoot, '/') . '/' . $relative;
    $wasCommitted[$key] = is_file($committedPath);
    if (!$wasCommitted[$key]) {
        continue;
    }
    $existing = json_decode((string) file_get_contents($firstPath), true, 512, JSON_THROW_ON_ERROR);
    PGR_Upstream_Radar::validateObservation($existing);
    if (($existing['product_key'] ?? null) !== $key
        || ($existing['detected_upstream_version'] ?? null) !== $candidate['detected_upstream_version']
        || ($existing['review_state'] ?? null) !== 'MODEL_REVIEW_REQUIRED'
        || ($existing['automation_generated'] ?? false) !== true) {
        throw new RuntimeException($key . ': candidate cannot be removed from first-run fixture without discarding reviewed/unrelated evidence');
    }
    if (!unlink($firstPath)) {
        throw new RuntimeException('cannot prepare isolated automatic candidate absence: ' . $key);
    }
}

$firstBaseline = radarEvidenceHashes($firstRunRoot);
$profiles = PGR_Upstream_Radar::loadProfiles();
[$expectedHashes, $decisions] = radarExpectedHashes($firstBaseline, $seen, $firstRunRoot);
$first = PGR_Upstream_Radar::persistValidatedResults($summary, $profiles, $firstRunRoot);
if ($first !== $decisions) {
    throw new RuntimeException('first persistence decisions differ from preflight');
}
foreach ($seen as $key => $candidate) {
    $status = $first[$key] ?? null;
    $expected = $key === 'gravityperks' ? 'REVIEWED_CURRENT_SOURCE_ATTESTED' : 'CREATED';
    if ($status !== $expected) {
        throw new RuntimeException($key . ': expected first-run ' . $expected . ', got ' . $status);
    }
    fwrite(STDOUT, $key . ': ' . $status . " (isolated first run)\n");
}
radarAssertHashes($expectedHashes, $firstRunRoot);
$repeat = PGR_Upstream_Radar::persistValidatedResults($summary, $profiles, $firstRunRoot);
foreach ($seen as $key => $candidate) {
    $expected = $key === 'gravityperks' ? 'REVIEWED_CURRENT_SOURCE_ATTESTED' : 'AUTOMATED_DEDUPLICATED';
    if (($repeat[$key] ?? null) !== $expected) {
        throw new RuntimeException($key . ': unexpected repeat-run persistence outcome');
    }
}
radarAssertHashes($expectedHashes, $firstRunRoot);

// A separate complete committed-state fixture must exercise existing records,
// not a tree where the candidates were removed and then recreated.
[$expectedHashes, $decisions] = radarExpectedHashes($pristine, $seen, $committedRoot);
$committed = PGR_Upstream_Radar::persistValidatedResults($summary, $profiles, $committedRoot);
if ($committed !== $decisions) {
    throw new RuntimeException('committed persistence decisions differ from preflight');
}
foreach ($seen as $key => $candidate) {
    $status = $committed[$key] ?? null;
    if ($key === 'gravityperks') {
        if ($status !== 'REVIEWED_CURRENT_SOURCE_ATTESTED') {
            throw new RuntimeException('Gravity Perks changed source or lost current-source attestation');
        }
        continue;
    }
    if ($wasCommitted[$key]) {
        if (!in_array($status, array('AUTOMATED_DEDUPLICATED', 'AUTOMATED_UPDATED'), true)) {
            throw new RuntimeException($key . ': existing automated candidate was not safely deduplicated/updated: ' . $status);
        }
    } elseif ($status !== 'CREATED') {
        throw new RuntimeException($key . ': absent committed candidate was not created: ' . $status);
    }
    if ($status === 'AUTOMATED_UPDATED' || $status === 'CREATED') {
        $path = rtrim($committedRoot, '/') . '/tools/compatibility/upstream-observations/' . $key . '/' . $candidate['detected_upstream_version'] . '.json';
        $stored = json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        if ($stored !== $candidate) {
            throw new RuntimeException($key . ': automatic candidate update did not persist only the validated scan record');
        }
    }
    fwrite(STDOUT, $key . ': ' . $status . " (isolated committed state)\n");
}
radarAssertHashes($expectedHashes, $committedRoot);
$committedRepeat = PGR_Upstream_Radar::persistValidatedResults($summary, $profiles, $committedRoot);
foreach ($seen as $key => $candidate) {
    $expected = $key === 'gravityperks' ? 'REVIEWED_CURRENT_SOURCE_ATTESTED' : 'AUTOMATED_DEDUPLICATED';
    if (($committedRepeat[$key] ?? null) !== $expected) {
        throw new RuntimeException($key . ': committed-state repeat was not safely deduplicated');
    }
}
radarAssertHashes($expectedHashes, $committedRoot);
fwrite(STDOUT, "Live persistence first/repeat/committed-state verified: all reviewed and unrelated evidence unchanged\n");
