<?php
/**
 * G013 extended authenticated browser fixtures. Runs only inside isolated WU008,
 * after the original evidence has been staged and before private DB snapshots.
 * No production code or vendor package changes.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
$dir = getenv( 'WU008_ARTIFACT_DIR' );
$input = getenv( 'WU008_MANIFEST_PATH' );
if ( ! is_string( $dir ) || ! is_string( $input ) || ! is_readable( $input ) ) {
	throw new RuntimeException( 'G013 requires genuine WU008 paths.' );
}
$manifest = json_decode( (string) file_get_contents( $input ), true, 512, JSON_THROW_ON_ERROR );
// A03: the retained Perks fixture must not depend on Gutenberg registration or page creation.
// Existing GravityView frontend fixtures and evidence are owned by the unchanged Core/WU008 lane.
$head = (string) getenv( 'WU008_PGR_SHA' );
if ( ! preg_match( '/^[a-f0-9]{40}$/D', $head ) || ( $manifest['persiangravity_source_commit'] ?? null ) !== $head ) {
	throw new RuntimeException( 'G013 exact retained fixture source identity missing.' );
}
$spec = array(
	'schema' => 'g013-real-extended-fixture-v3',
	'head' => $head,
	'perks_admin_url' => admin_url( 'admin.php?page=gwp_perks' ),
);
$json = wp_json_encode( $spec, JSON_UNESCAPED_SLASHES );
if ( ! is_string( $json ) || '' === $json ) {
	throw new RuntimeException( 'G013 fixture JSON encoding failed.' );
}
$payload = $json . "\n";
$written = file_put_contents( $dir . '/g013-extended-fixture.json', $payload );
if ( strlen( $payload ) !== $written ) {
	throw new RuntimeException( 'G013 fixture evidence write failed.' );
}
