<?php
/**
 * Private effective-state witness for the disposable G013 lab only.
 * Do not publish the serialized option values.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit( 1 );
}
$profile = getenv( 'G013_EFFECTIVE_PROFILE' );
$locale  = getenv( 'G013_EFFECTIVE_LOCALE' );
$output  = getenv( 'G013_EFFECTIVE_FILE' );
if ( ! in_array( $profile, array( 'BASELINE', 'WITH_VAZIR' ), true ) ||
	! in_array( $locale, array( 'fa_IR', 'en_US' ), true ) || ! $output ) {
	throw new RuntimeException( 'G013 invalid effective state request' );
}
global $wpdb;
$user = get_user_by( 'login', 'runtime_admin' );
if ( ! $user || get_locale() !== $locale || get_user_locale( $user ) !== $locale ) {
	throw new RuntimeException( 'G013 effective locale mismatch' );
}
$common = array();
foreach ( array( 'pgr_settings', 'active_plugins' ) as $key ) {
	// Independent DB read: do not mistake a cached get_option result for DB truth.
	$row = $wpdb->get_row( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $key ), ARRAY_A );
	$value = get_option( $key );
	if ( ! is_array( $row ) || ! is_array( $value ) || maybe_unserialize( $row['option_value'] ) !== $value ) {
		throw new RuntimeException( 'G013 effective option differs from stored state' );
	}
	$common[ $key ] = $value;
}
$plugin = 'vazir-font-wp/vazir-font-wp.php';
$plugins = $common['active_plugins'];
if ( ( 'WITH_VAZIR' === $profile ) !== in_array( $plugin, $plugins, true ) ||
	! empty( $common['pgr_settings']['gravity_flow_inbox_rtl'] ) ) {
	throw new RuntimeException( 'G013 active profile or G014 state mismatch' );
}
// Preserve ordering of all other active plugins, excluding only the intended
// independent font treatment. A duplicate target is not a valid activation.
if ( count( array_keys( $plugins, $plugin, true ) ) > 1 ) {
	throw new RuntimeException( 'G013 duplicate Vazir activation' );
}
$common['active_plugins'] = array_values( array_filter( $plugins, static function ( $name ) use ( $plugin ) { return $name !== $plugin; } ) );
// Retain raw PHP types and exact settings, not a stringified loose comparison.
$bytes = serialize( $common );
if ( strlen( $bytes ) !== file_put_contents( $output, $bytes ) ) {
	throw new RuntimeException( 'G013 effective state witness write failed' );
}
