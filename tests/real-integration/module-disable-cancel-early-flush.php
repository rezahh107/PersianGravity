<?php
/**
 * WU008 disposable early-header-flush probe.
 *
 * Install/remove only within the pinned, disposable WU008 WordPress root.
 * With the old render-time Cancel, admin_head flushes headers before it tries
 * wp_safe_redirect(). With the repaired load-hook Cancel, admin_head never runs.
 */
defined( 'ABSPATH' ) || exit;

$root  = getenv( 'WU008_WP_PATH' );
$phase = getenv( 'PGR_CANCEL_FLUSH_PHASE' );
$token = getenv( 'PGR_DECISION_FIXTURE_TOKEN' );
if ( ! $root || realpath( ABSPATH ) !== realpath( $root ) ||
	! is_string( $token ) || ! preg_match( '/\A[a-f0-9]{32}\z/', $token ) ||
	! in_array( $phase, array( 'install', 'remove' ), true ) ) {
	throw new RuntimeException( 'Refusing Cancel header-flush fixture outside disposable WU008.' );
}
$directory = WP_CONTENT_DIR . '/mu-plugins';
$file      = $directory . '/pgr-wu008-cancel-header-flush.php';
$guard = <<<'PHP'
<?php
/*
 * Disposable WU008-only output-flush instrumentation.
 * Triggers on the tested Overview cancel URL and on an explicit probe URL.
 * Deliberately sends headers while admin_head is running.
 */
add_action( 'admin_head', static function () {
	if ( ! isset( $_GET['page'] ) ||
		'persian-gravityforms' !== $_GET['page'] ||
		( ! isset( $_GET['pgr_cancel_confirm'] ) && ! isset( $_GET['pgr_wu008_probe_flush'] ) ) ) {
		return;
	}
	echo '<span id="pgr-wu008-header-flush-probe">WU008_HEADERS_FLUSHED</span>';
	while ( ob_get_level() > 0 ) {
		ob_end_flush();
	}
	flush();
}, 1 );
PHP;
// A run-owned inert comment binds installation/removal without changing the
// actual header-flush test behavior. Never remove an unowned or changed file.
$guard = substr_replace( $guard, "\n/* WU008 owner: " . $token . " */", 5, 0 );
if ( 'remove' === $phase ) {
	if ( file_exists( $file ) || is_link( $file ) ) {
		if ( is_link( $file ) || ! is_file( $file ) || $guard !== file_get_contents( $file ) || ! unlink( $file ) ) {
			throw new RuntimeException( 'Cannot remove unowned or unverified MU guard.' );
		}
	}
	clearstatcache( true, $file );
	if ( file_exists( $file ) || is_link( $file ) ) {
		throw new RuntimeException( 'MU guard remains after cleanup.' );
	}
	echo 'WU008_CANCEL_FLUSH_GUARD_REMOVED';
	return;
}
if ( file_exists( $file ) || is_link( $file ) ) {
	throw new RuntimeException( 'Refusing to overwrite an existing MU guard.' );
}
if ( ! is_dir( $directory ) && ! wp_mkdir_p( $directory ) ) {
	throw new RuntimeException( 'Unable to create disposable MU plugin directory.' );
}
$tmp = tempnam( $directory, '.pgr-flush-' );
if ( false === $tmp ) {
	throw new RuntimeException( 'Cannot stage WU008 Cancel flush guard.' );
}
try {
	if ( strlen( $guard ) !== file_put_contents( $tmp, $guard ) || $guard !== file_get_contents( $tmp ) || ! chmod( $tmp, 0644 ) || ! link( $tmp, $file ) ) {
		throw new RuntimeException( 'Failed to install complete owned WU008 Cancel flush guard.' );
	}
} finally {
	if ( ! unlink( $tmp ) ) {
		throw new RuntimeException( 'Cannot remove temporary guard file.' );
	}
}
echo 'WU008_CANCEL_FLUSH_GUARD_INSTALLED';
