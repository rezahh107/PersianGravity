<?php

declare(strict_types=1);

require_once __DIR__ . '/upstream-radar.php';

/** Snapshot every observation and source-review byte, not a fixed list of historical filenames. */
function radarEvidenceHashes(string $root): array {
    $base = rtrim($root, '/') . '/tools/compatibility/';
    $hashes = array();
    foreach (array('upstream-observations', 'upstream-source-reviews') as $directory) {
        $path = $base . $directory;
        if (!is_dir($path)) {
            throw new RuntimeException('missing isolated evidence directory: ' . $directory);
        }
        $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($path, FilesystemIterator::SKIP_DOTS));
        foreach ($iterator as $file) {
            if (!$file->isFile()) {
                continue;
            }
            $hash = hash_file('sha256', $file->getPathname());
            if ($hash === false) {
                throw new RuntimeException('unreadable isolated evidence: ' . $file->getPathname());
            }
            $hashes[substr($file->getPathname(), strlen($base))] = $hash;
        }
    }
    ksort($hashes);
    return $hashes;
}

function radarRequireAutomatic(array $record, string $path): void {
    if (($record['automation_generated'] ?? null) !== true || $record['review_state'] !== 'MODEL_REVIEW_REQUIRED'
        || $record['model_review_required'] !== true || $record['package_state'] !== 'NOT_SUPPLIED_FOR_DETECTED_VERSION'
        || $record['package_required_for_proof'] !== true
        || $record['classifications'] !== ['MODEL_REVIEW_REQUIRED', 'PACKAGE_REQUIRED_FOR_PROOF']) {
        throw new RuntimeException("protected or promoted observation: $path");
    }
}

/** Both the live smoke and publication consume the complete, single-scan output. */
function radarReadScan(string $dir): array {
    $summary = json_decode((string) file_get_contents("$dir/summary.json"), true, 512, JSON_THROW_ON_ERROR);
    $profiles = PGR_Upstream_Radar::loadProfiles();
    if (($summary['schema_version'] ?? null) !== 1 || ($summary['failures'] ?? null) !== []
        || !is_array($summary['results'] ?? null) || !array_is_list($summary['results'])
        || array_column($summary['results'], 'product_key') !== array_keys($profiles)
        || count($summary['results']) !== count($profiles)) {
        throw new RuntimeException('incomplete or failed four-product scan');
    }
    $seen = [];
    foreach ($summary['results'] as $result) {
        $key = $result['product_key'];
        $baseline = PGR_Upstream_Radar::resolveBaseline($profiles[$key]);
        $version = $result['latest_upstream_version'];
        $outcome = PGR_Upstream_Radar::compareVersions($version, $baseline['version']);
        $profile = $profiles[$key];
        $urls = array_values(array_unique(array_merge([$profile['release_source']['url']], $profile['documentation_sources'])));
        $sources = $result['official_sources'] ?? null;
        if (!is_array($sources) || !array_is_list($sources) || count($sources) !== count($urls)
            || array_column($sources, 'url') !== $urls) {
            throw new RuntimeException("$key: incomplete first-party source set");
        }
        foreach ($sources as $source) {
            if (preg_match('/^[a-f0-9]{64}$/D', $source['sha256'] ?? '') !== 1) {
                throw new RuntimeException("$key: missing source fingerprint");
            }
        }
        if (($result['product_name'] ?? null) !== $profile['name']
            || ($result['release_mode'] ?? null) !== ($profile['release_source']['mode'] ?? 'rolling')
            || ($result['baseline'] ?? null) !== $baseline || ($result['result'] ?? null) !== $outcome
            || !array_key_exists('observation_candidate', $result)
            || !is_array($result['documented_identifiers'] ?? null)) {
            throw new RuntimeException("$key: incomplete scan result");
        }
        $candidate = $result['observation_candidate'];
        if ($outcome === 'NO_NEW_VERSION') {
            if ($candidate !== null || array_key_exists('persistence', $result)) {
                throw new RuntimeException("$key: unexpected candidate or persistence");
            }
            continue;
        }
        $path = "$dir/candidates/$key/$version.json";
        if (!is_array($candidate) || !is_file($path) || is_link($path)
            || json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR) !== $candidate) {
            throw new RuntimeException("$key: missing or different scan candidate");
        }
        PGR_Upstream_Radar::validateObservation($candidate);
        radarRequireAutomatic($candidate, $path);
        if ($candidate['product_name'] !== $result['product_name'] || ($candidate['upstream_release_mode'] ?? null) !== $result['release_mode']
            || $candidate['product_key'] !== $key || $candidate['detected_upstream_version'] !== $version
            || $candidate['project_baseline'] !== $baseline || $candidate['official_sources'] !== $result['official_sources']
            || ($candidate['capability_observations'][0]['documented_identifiers'] ?? null) !== $result['documented_identifiers']) {
            throw new RuntimeException("$key: inconsistent scan identity or provenance");
        }
        $seen[$key] = $candidate;
    }
    $files = glob("$dir/candidates/*/*.json");
    if ($files === false || count($files) !== count($seen) || !isset($seen['gravityperks'])) {
        throw new RuntimeException('unmatched candidates or missing terminal Perks');
    }
    return [$summary, $seen];
}

/** Compute from the pre-write snapshot only. Dedup keeps the original byte hash. */
function radarExpectedHashes(array $before, array $seen, string $root): array {
    $decisions = [];
    foreach ($seen as $key => $record) {
        $status = PGR_Upstream_Radar::persistCandidate($record, $root, true);
        PGR_Upstream_Radar::assertPersistenceOutcome($key, $status);
        if ($key === 'gravityperks' && $status !== 'REVIEWED_CURRENT_SOURCE_ATTESTED') {
            throw new RuntimeException('missing terminal Perks attestation');
        }
        $decisions[$key] = $status;
        if (in_array($status, ['CREATED', 'AUTOMATED_UPDATED'], true)) {
            $path = 'upstream-observations/' . $key . '/' . $record['detected_upstream_version'] . '.json';
            $before[$path] = hash('sha256', json_encode($record, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) . "\n");
        }
    }
    ksort($before);
    return [$before, $decisions];
}

function radarAssertHashes(array $expected, string $root): void {
    $actual = radarEvidenceHashes($root);
    if ($actual !== $expected) {
        $paths = array_keys(array_diff_assoc($expected, $actual) + array_diff_assoc($actual, $expected));
        throw new RuntimeException('unexpected persistence delta: ' . implode(', ', $paths));
    }
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    if (!in_array($argc, [3, 5], true)) {
        throw new RuntimeException('expected CANONICAL TARGET [PRE_SCAN EVIDENCE]');
    }
    // The shell exports these snapshots from the exact structurally approved commits.
    [, $canonical, $target] = $argv;
    PGR_Upstream_Radar::validateObservationDirectory($canonical);
    PGR_Upstream_Radar::validateObservationDirectory($target);
    $base = radarEvidenceHashes($canonical);
    $pending = array_diff_assoc(radarEvidenceHashes($target), $base);
    foreach ($pending as $path => $hash) {
        foreach (isset($base[$path]) ? [$canonical, $target] : [$target] as $root) {
            radarRequireAutomatic(PGR_Upstream_Radar::readObservation("$root/tools/compatibility/$path", $root), $path);
        }
    }
    echo 'pending=', json_encode(array_keys($pending)), "\n";
    if ($argc === 5) {
        [, , , $pre, $dir] = $argv;
        [$summary, $seen] = radarReadScan($dir);
        $before = radarEvidenceHashes($pre);
        [$expected, $decisions] = radarExpectedHashes($before, $seen, $pre);
        foreach ($summary['results'] as $result) {
            $key = $result['product_key'];
            if (($result['persistence'] ?? null) !== ($decisions[$key] ?? null)) {
                throw new RuntimeException("$key: incorrect persistence decision");
            }
        }
        echo 'decisions=', json_encode($decisions), ' expected=', json_encode(array_diff_assoc($expected, $before)),
            ' observed=', json_encode(array_diff_assoc(radarEvidenceHashes($target), $before)), "\n";
        radarAssertHashes($expected, $target);
    }
}
