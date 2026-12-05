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
$stage   = getenv( 'G013_EFFECTIVE_STAGE_FILE' );
if ( ! in_array( $profile, array( 'BASELINE', 'WITH_VAZIR' ), true ) ||
	! in_array( $locale, array( 'fa_IR', 'en_US' ), true ) || ! $output || ! $stage ) {
	throw new RuntimeException( 'G013 invalid effective state request' );
}
// Only source-owned stage tokens reach the existing bounded stage consumer.
$phase = static function ( $step ) use ( $profile, $locale, $stage ) {
	$bytes = $profile . '_' . $locale . '_OPTIONS_' . $step . "\n";
	if ( strlen( $bytes ) !== file_put_contents( $stage, $bytes ) ) {
		throw new RuntimeException( 'G013 effective stage write failed' );
	}
};
global $wpdb;
$phase( 'LOCALE' );
$user = get_user_by( 'login', 'runtime_admin' );
if ( ! $user || get_locale() !== $locale || get_user_locale( $user ) !== $locale ) {
	throw new RuntimeException( 'G013 effective locale mismatch' );
}
// Distinguish missing rows from read errors, and missing options from stale
// cached values. Explicit defaults match the real product consumers below.
$read_option = static function ( $key, $default, $required, $label ) use ( $wpdb, $phase ) {
	$phase( $label . '_DB' );
	$row = $wpdb->get_row( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $key ), ARRAY_A );
	if ( '' !== $wpdb->last_error || ( null !== $row && ( ! is_array( $row ) || ! array_key_exists( 'option_value', $row ) ) ) ) {
		throw new RuntimeException( 'G013 stored option read failed' );
	}
	$present = null !== $row;
	$stored  = $present ? maybe_unserialize( $row['option_value'] ) : null;
	if ( ( $required && ! $present ) || ( $present && ! is_array( $stored ) ) ) {
		throw new RuntimeException( 'G013 invalid stored option state' );
	}
	$phase( $label . '_API' );
	$missing = new stdClass();
	$value   = get_option( $key, $missing );
	$effective = get_option( $key, $default );
	if ( $present ? ( $value !== $stored || $effective !== $stored ) : ( $value !== $missing || $effective !== $default ) ) {
		throw new RuntimeException( 'G013 effective option differs from stored state' );
	}
	// Keep physical absence distinct from an explicitly saved default.
	return array( 'present' => $present, 'stored' => $stored, 'effective' => $effective );
};
$common = array();
$common['pgr_settings'] = $read_option( 'pgr_settings', array(), false, 'SETTINGS' );
$common['pgr_modules']  = $read_option( 'pgr_modules', null, false, 'MODULES' );
$plugins = $read_option( 'active_plugins', array(), true, 'PLUGINS' )['effective'];

$phase( 'G014' );
$settings = $common['pgr_settings']['effective'];
// Independent strict stored-value check plus the product's actual public seam.
// A falsey value is not necessarily the supported integer OFF value.
if ( ( array_key_exists( 'gravity_flow_inbox_rtl', $settings ) && 0 !== $settings['gravity_flow_inbox_rtl'] ) ||
	! function_exists( 'pgr_gravity_flow_inbox_rtl_status' ) ||
	'off' !== ( pgr_gravity_flow_inbox_rtl_status()['requested'] ?? null ) ) {
	throw new RuntimeException( 'G013 G014 OFF not established' );
}
$common['g014_requested'] = 'off';
$phase( 'MODULE_STATES' );
if ( ! class_exists( 'PGR_Module_Registry' ) || PGR_Module_Registry::OPTION !== 'pgr_modules' ) {
	throw new RuntimeException( 'G013 module registry unavailable' );
}
$common['module_states'] = PGR_Module_Registry::get_states();
$catalog = PGR_Module_Registry::all();
if ( ! is_array( $common['module_states'] ) || array_keys( $common['module_states'] ) !== array_keys( $catalog ) ) {
	throw new RuntimeException( 'G013 effective module state incomplete' );
}
foreach ( $common['module_states'] as $enabled ) {
	if ( ! is_bool( $enabled ) ) {
		throw new RuntimeException( 'G013 invalid effective module state' );
	}
}
$phase( 'ACTIVE' );
$plugin = 'vazir-font-wp/vazir-font-wp.php';
if ( ( 'WITH_VAZIR' === $profile ) !== in_array( $plugin, $plugins, true ) ||
	count( array_keys( $plugins, $plugin, true ) ) > 1 ) {
	throw new RuntimeException( 'G013 active profile mismatch' );
}
// Preserve ordering of all other active plugins, excluding only the intended
// independent font treatment.
$common['active_plugins'] = array_values( array_filter( $plugins, static function ( $name ) use ( $plugin ) { return $name !== $plugin; } ) );
// Use the same effective timezone API as the production Jalali facade.
// A named timezone and a fixed offset need not have the same transition rules.
// Keep this stable identity private; do not compare a time-varying UTC offset.
$phase( 'TIMEZONE' );
$timezone = wp_timezone();
if ( ! $timezone instanceof DateTimeZone ) {
	throw new RuntimeException( 'G013 effective timezone unavailable' );
}
$common['timezone'] = $timezone->getName();
// Retain raw PHP types and exact settings, not a stringified loose comparison.
$phase( 'WRITE' );
$bytes = serialize( $common );
if ( strlen( $bytes ) !== file_put_contents( $output, $bytes ) ) {
	throw new RuntimeException( 'G013 effective state witness write failed' );
}
