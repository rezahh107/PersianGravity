<?php
/** Runner-private, read-only fresh reference for the existing G008 Inbox fixtures. */
if ( ! defined( 'ABSPATH' ) ) { exit( 1 ); }
$reject = static function () { throw new RuntimeException( 'G013_INBOX_REFERENCE_NOT_PROVEN' ); };
$profile = getenv( 'G013_INBOX_PROFILE' );
$locale = getenv( 'G013_INBOX_LOCALE' );
$head = getenv( 'WU008_PGR_SHA' );
$snapshot = getenv( 'WU008_G013_DB_SNAPSHOT_SHA' );
$dir = getenv( 'WU008_PACKAGE_DIR' );
if ( ! in_array( $profile, array( 'BASELINE', 'WITH_VAZIR' ), true ) || ! in_array( $locale, array( 'fa_IR', 'en_US' ), true ) || ! preg_match( '/^[a-f0-9]{40}$/D', (string) $head ) || ! preg_match( '/^[a-f0-9]{64}$/D', (string) $snapshot ) || ! is_string( $dir ) || ! is_dir( $dir ) || ! defined( 'GRAVITY_FLOW_VERSION' ) || '3.1.0' !== GRAVITY_FLOW_VERSION ) { $reject(); }
// The caller marks INBOX_REF_ENV before invocation; never derive public
// diagnostics from error messages, record values or exception text.
$phase = static function ( $stage ) use ( $dir, $profile, $locale, $reject ) {
    $allowed = array( 'MANIFEST', 'ACTOR', 'FIXTURE', 'ENTRY', 'PENDING', 'STEP', 'ASSIGNEE', 'DUE', 'QUERY', 'QUERY_SHAPE', 'QUERY_MISSING', 'QUERY_EXTRA_KNOWN', 'QUERY_EXTRA_UNKNOWN', 'WRITE' );
    if ( ! in_array( $stage, $allowed, true ) ) { $reject(); }
    $marker = $profile . '_' . $locale . '_INBOX_REF_' . $stage . "\n";
    if ( file_put_contents( $dir . '/g013-stage', $marker ) !== strlen( $marker ) ) { $reject(); }
};
$phase( 'MANIFEST' );
$manifest = json_decode( (string) file_get_contents( getenv( 'WU008_MANIFEST_PATH' ) ), true, 512, JSON_THROW_ON_ERROR );
$form_id = (int) ( $manifest['g008_flow_form_id'] ?? 0 );
$fixtures = $manifest['g008_flow_entries'] ?? null;
if ( ( $manifest['persiangravity_source_commit'] ?? null ) !== $head || $form_id < 1 || ! is_array( $fixtures ) || count( $fixtures ) !== 3 ) { $reject(); }
$phase( 'ACTOR' );
$user = get_user_by( 'login', 'runtime_admin' );
if ( ! $user || (int) $user->ID !== 1 || get_locale() !== $locale || get_user_locale( $user ) !== $locale ) { $reject(); }
wp_set_current_user( 1 );
$api = new Gravity_Flow_API( $form_id );
$expected = array();
foreach ( $fixtures as $fixture ) {
    $phase( 'FIXTURE' );
    $key = $fixture['key'] ?? null;
    $id = (int) ( $fixture['id'] ?? 0 );
    if ( ! in_array( $key, array( 'alpha', 'beta', 'gamma' ), true ) || isset( $expected[$key] ) || $id < 1 ) { $reject(); }
    $phase( 'ENTRY' );
    $entry = GFAPI::get_entry( $id );
    if ( is_wp_error( $entry ) || ! is_array( $entry ) || (int) ( $entry['id'] ?? 0 ) !== $id || (int) ( $entry['form_id'] ?? 0 ) !== $form_id || ( $entry['1'] ?? null ) !== $key ) { $reject(); }
    // Admin Inbox has no due_date column in the observed native configuration.
    // Derive its submitted-date search value from the current authoritative UTC entry.
    $created_raw = $entry['date_created'] ?? null;
    if ( ! is_string( $created_raw ) || $created_raw !== ( $fixture['date_created'] ?? null ) || ! preg_match( '/^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}$/D', $created_raw ) ) { $reject(); }
    $created = DateTimeImmutable::createFromFormat( '!Y-m-d H:i:s', $created_raw, new DateTimeZone( 'UTC' ) );
    if ( ! $created || $created->format( 'Y-m-d H:i:s' ) !== $created_raw || $created->getTimestamp() <= 0 ) { $reject(); }
    $phase( 'PENDING' );
    if ( 'pending' !== gform_get_meta( $id, 'workflow_user_id_1' ) ) { $reject(); }
    $phase( 'STEP' );
    $step = $api->get_current_step( $entry );
    if ( ! $step ) { $reject(); }
    $phase( 'ASSIGNEE' );
    $assignees = array_map( static function ( $assignee ) { return $assignee->get_key(); }, $step->get_assignees() );
    if ( ! in_array( 'user_id|1', $assignees, true ) ) { $reject(); }
    $phase( 'DUE' );
    $due = ! empty( $step->due_date ) ? (int) $step->get_due_date_timestamp() : 0;
    if ( $due !== ( $fixture['expected_due_timestamp'] ?? null ) || ( 'gamma' === $key ? 0 !== $due : $due <= 0 ) ) { $reject(); }
    $expected[$key] = array( 'id' => $id, 'due' => $due, 'created' => $created->getTimestamp() );
}
$phase( 'QUERY' );
$total = 0;
$rows = Gravity_Flow_API::get_inbox_entries( array( 'form_id' => $form_id, 'user_id' => 1, 'filter_key' => 'workflow_user_id_1', 'paging' => array( 'page_size' => 50 ) ), $total );
$phase( 'QUERY_SHAPE' );
if ( ! is_array( $rows ) || (int) $total !== count( $rows ) ) { $reject(); }
$actual_ids = array_map( 'intval', wp_list_pluck( $rows, 'id' ) );
$expected_ids = array_column( $expected, 'id' );
sort( $actual_ids ); sort( $expected_ids );
if ( count( array_unique( $expected_ids ) ) !== 3 || count( array_unique( $actual_ids ) ) !== count( $actual_ids ) || $expected['alpha']['due'] === $expected['beta']['due'] || count( array_unique( array_column( $expected, 'created' ) ) ) !== 3 ) { $reject(); }
// The original three fixtures are required. The later Entry Detail lane also
// creates two entries on this form; the exact actor query may return them.
// Admit only independently identified, current, compatible fixture records.
if ( array_diff( $expected_ids, $actual_ids ) ) {
    $phase( 'QUERY_MISSING' ); $reject();
}
$extra = array_values( array_diff( $actual_ids, $expected_ids ) );
$additional = array();
if ( $extra ) {
    $phase( 'QUERY_EXTRA_UNKNOWN' );
    $candidates = $manifest['g008_flow_entry_detail_candidate_entries'] ?? null;
    $candidate_id = $manifest['g008_flow_entry_detail_candidate_entry_id'] ?? null;
    $range_id = $manifest['g008_flow_entry_detail_range_entry_id'] ?? null;
    $step_id = $manifest['g008_flow_entry_detail_candidate_step_id'] ?? null;
    if ( ! is_array( $candidates ) || count( $candidates ) !== 2 || ! is_int( $candidate_id ) || ! is_int( $range_id ) || ! is_int( $step_id ) || min( $candidate_id, $range_id, $step_id ) < 1 || $candidate_id === $range_id || array_intersect( array( $candidate_id, $range_id ), $expected_ids ) ) { $reject(); }
    $markers = array( $candidate_id => 'entry-detail-candidate', $range_id => 'entry-detail-range-fallback' );
    $by_id = array();
    foreach ( $candidates as $candidate ) {
        $id = $candidate['id'] ?? null;
        if ( ! is_int( $id ) || ! isset( $markers[$id] ) || isset( $by_id[$id] ) ) { $reject(); }
        $by_id[$id] = $candidate;
    }
    if ( array_diff( $extra, array_keys( $by_id ) ) ) { $reject(); }
    $phase( 'QUERY_EXTRA_KNOWN' );
    foreach ( $extra as $id ) {
        $candidate = $by_id[$id];
        $entry = GFAPI::get_entry( $id );
        if ( is_wp_error( $entry ) || ! is_array( $entry ) || (int) ( $entry['id'] ?? 0 ) !== $id || (int) ( $entry['form_id'] ?? 0 ) !== $form_id || ( $entry['1'] ?? null ) !== $markers[$id] || ( $entry['date_created'] ?? null ) !== ( $candidate['date_created'] ?? null ) || ! is_string( $candidate['date_created'] ?? null ) ) { $reject(); }
        // Unlike alpha/beta/gamma, the residual fixture sets the final status
        // and current step directly, not the per-user pending meta. Do not
        // invent an assignee-meta requirement the actual fixture never sets.
        if ( 'pending' !== ( $candidate['workflow_final_status'] ?? null ) || 'pending' !== gform_get_meta( $id, 'workflow_final_status' ) || $step_id !== ( $candidate['workflow_step'] ?? null ) || $step_id !== (int) gform_get_meta( $id, 'workflow_step' ) || ! is_int( $candidate['workflow_timestamp'] ?? null ) || $candidate['workflow_timestamp'] !== (int) gform_get_meta( $id, 'workflow_timestamp' ) ) { $reject(); }
        $step = $api->get_current_step( $entry );
        if ( ! $step || empty( $step->due_date ) ) { $reject(); }
        $assignees = array_map( static function ( $assignee ) { return $assignee->get_key(); }, $step->get_assignees() );
        $due = (int) $step->get_due_date_timestamp();
        if ( ! in_array( 'user_id|1', $assignees, true ) || $due <= 0 || $due !== ( $candidate['due_timestamp'] ?? null ) || in_array( $due, array( $expected['alpha']['due'], $expected['beta']['due'] ), true ) ) { $reject(); }
        $additional[] = array( 'id' => $id, 'due' => $due );
    }
}
$phase( 'WRITE' );
$key = strtolower( str_replace( '_', '-', $profile ) ) . '-' . $locale;
$record = array( 'schema' => 'g013-inbox-reference-v3', 'head' => $head, 'snapshot' => $snapshot, 'profile' => $profile, 'locale' => $locale, 'actor' => 1, 'form' => $form_id, 'fixtures' => $expected, 'additional' => $additional, 'query_ids' => $actual_ids );
$payload = wp_json_encode( $record, JSON_UNESCAPED_SLASHES );
if ( ! is_string( $payload ) || file_put_contents( $dir . '/g013-inbox-reference-' . $key . '.json', $payload ) !== strlen( $payload ) ) { $reject(); }
