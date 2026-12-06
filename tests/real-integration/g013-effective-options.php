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
// WordPress deliberately overrides gmt_offset for a named timezone. Check
// the stored inputs independently, not equality to that filtered offset.
$read_scalar = static function ( $key ) use ( $wpdb ) {
	$row = $wpdb->get_row( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $key ), ARRAY_A );
	if ( '' !== $wpdb->last_error || ( null !== $row && ( ! is_array( $row ) || ! isset( $row['option_value'] ) || ! is_string( $row['option_value'] ) ) ) ) {
		throw new RuntimeException( 'G013 stored timezone input unavailable' );
	}
	return array( 'present' => null !== $row, 'stored' => $row['option_value'] ?? null );
};
$named = $read_scalar( 'timezone_string' );
$offset = $read_scalar( 'gmt_offset' );
$expected_name = $named['present'] ? $named['stored'] : false;
if ( get_option( 'timezone_string' ) !== $expected_name ) {
	throw new RuntimeException( 'G013 timezone name differs from stored state' );
}
if ( $expected_name ) {
	$expected_timezone = new DateTimeZone( $expected_name );
} else {
	$raw_offset = $offset['present'] ? $offset['stored'] : '0';
	$effective_offset = get_option( 'gmt_offset' );
	if ( ! is_numeric( $raw_offset ) || ! is_finite( (float) $raw_offset ) ||
		( $effective_offset !== false && ! is_numeric( $effective_offset ) ) ||
		(float) $effective_offset !== (float) $raw_offset ||
		( $offset['present'] && $effective_offset === false ) ) {
		throw new RuntimeException( 'G013 fixed timezone offset differs from stored state' );
	}
	// Use the pinned host's signed hours/minutes semantics, with independent
	// stored input. No current DST offset is used for a named timezone.
	$hours = (int) (float) $raw_offset;
	$minutes = abs( ( (float) $raw_offset - $hours ) * 60 );
	$expected_timezone = new DateTimeZone( sprintf( '%s%02d:%02d', (float) $raw_offset < 0 ? '-' : '+', abs( $hours ), $minutes ) );
}
if ( $common['timezone'] !== $expected_timezone->getName() ) {
	throw new RuntimeException( 'G013 effective timezone differs from stored inputs' );
}
$common['timezone_inputs'] = array( 'name' => $named, 'offset' => $offset );
// The font treatment is intentionally excluded from common equality, but
// must stay equal to its own initially verified settings during each profile.
if ( 'WITH_VAZIR' === $profile ) {
	$font = $read_option( 'vazir_font_options', null, true, 'VAZIR' )['effective'];
	$phase( 'VAZIR_REFERENCE' );
	$reference = file_get_contents( dirname( $stage ) . '/g013-current-settings.json' );
	$expected = is_string( $reference ) ? json_decode( $reference, true ) : null;
	if ( ! defined( 'VAZIR_FONT_VERSION' ) || VAZIR_FONT_VERSION !== '1.5.0' ||
		! is_array( $expected ) || ( $expected['version'] ?? null ) !== VAZIR_FONT_VERSION ||
		( $expected['active'] ?? null ) !== true || ( $expected['options'] ?? null ) !== $font ) {
		throw new RuntimeException( 'G013 Vazir treatment settings drift or missing reference' );
	}
}
// Retain raw PHP types and exact settings, not a stringified loose comparison.
$phase( 'WRITE' );
$bytes = serialize( $common );
if ( strlen( $bytes ) !== file_put_contents( $output, $bytes ) ) {
	throw new RuntimeException( 'G013 effective state witness write failed' );
}
