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
    $expected[$key] = array( 'id' => $id, 'due' => $due );
}
$phase( 'QUERY' );
$total = 0;
$rows = Gravity_Flow_API::get_inbox_entries( array( 'form_id' => $form_id, 'user_id' => 1, 'filter_key' => 'workflow_user_id_1', 'paging' => array( 'page_size' => 50 ) ), $total );
$phase( 'QUERY_SHAPE' );
if ( ! is_array( $rows ) || (int) $total !== count( $rows ) ) { $reject(); }
$actual_ids = array_map( 'intval', wp_list_pluck( $rows, 'id' ) );
$expected_ids = array_column( $expected, 'id' );
sort( $actual_ids ); sort( $expected_ids );
if ( count( array_unique( $expected_ids ) ) !== 3 || count( array_unique( $actual_ids ) ) !== count( $actual_ids ) || $expected['alpha']['due'] === $expected['beta']['due'] ) { $reject(); }
// Preserve the original exact-three assertion. Diagnose a larger valid-looking
// result without admitting it, so a future repair can use actual evidence.
if ( $actual_ids !== $expected_ids ) {
    if ( array_diff( $expected_ids, $actual_ids ) ) {
        $phase( 'QUERY_MISSING' );
    } else {
        $other = array_map( 'intval', array_column( $manifest['g008_flow_entry_detail_candidate_entries'] ?? array(), 'id' ) );
        $extra = array_diff( $actual_ids, $expected_ids );
        $phase( array_diff( $extra, $other ) ? 'QUERY_EXTRA_UNKNOWN' : 'QUERY_EXTRA_KNOWN' );
    }
    $reject();
}
$phase( 'WRITE' );
$key = strtolower( str_replace( '_', '-', $profile ) ) . '-' . $locale;
$record = array( 'schema' => 'g013-inbox-reference-v1', 'head' => $head, 'snapshot' => $snapshot, 'profile' => $profile, 'locale' => $locale, 'actor' => 1, 'form' => $form_id, 'fixtures' => $expected );
$payload = wp_json_encode( $record, JSON_UNESCAPED_SLASHES );
if ( ! is_string( $payload ) || file_put_contents( $dir . '/g013-inbox-reference-' . $key . '.json', $payload ) !== strlen( $payload ) ) { $reject(); }
