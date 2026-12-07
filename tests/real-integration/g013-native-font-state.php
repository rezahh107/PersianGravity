<?php
/** Private, read-only effective-state comparison for the disposable native reference. */
if ( ! defined( 'ABSPATH' ) ) { exit( 1 ); }
$mode = getenv( 'G013_NATIVE_MODE' );
$pgr = 'persian-gravityforms/persian-gravityforms.php';
$vazir = 'vazir-font-wp/vazir-font-wp.php';
global $wpdb;
$read = static function ( $name ) use ( $wpdb ) {
    $row = $wpdb->get_row( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $name ), ARRAY_A );
    if ( '' !== $wpdb->last_error || ( null !== $row && ! array_key_exists( 'option_value', $row ) ) ) {
        throw new RuntimeException( 'Native comparison option read failed' );
    }
    $missing = new stdClass();
    $value = get_option( $name, $missing );
    if ( null === $row ? $value !== $missing : $value !== maybe_unserialize( $row['option_value'] ) ) {
        throw new RuntimeException( 'Native comparison effective state differs from storage' );
    }
    return array( 'present' => null !== $row, 'value' => null === $row ? null : $value );
};
$plugins = $read( 'active_plugins' )['value'];
$user = get_user_by( 'login', 'runtime_admin' );
$expected = json_decode( file_get_contents( getenv( 'WU008_PACKAGE_DIR' ) . '/g013-current-settings.json' ), true );
$options = $read( 'vazir_font_options' )['value'];
if ( ! in_array( $mode, array( 'ON', 'OFF' ), true ) || ! is_array( $plugins ) ||
    count( array_keys( $plugins, $pgr, true ) ) !== ( 'ON' === $mode ? 1 : 0 ) ||
    count( array_keys( $plugins, $vazir, true ) ) !== 1 ||
    function_exists( 'pgr_gravity_flow_inbox_rtl_status' ) !== ( 'ON' === $mode ) ||
    ! defined( 'VAZIR_FONT_VERSION' ) || VAZIR_FONT_VERSION !== '1.5.0' ||
    ! is_array( $expected ) || ! is_array( $options ) || ( $expected['options'] ?? null ) !== $options ||
    ! $user || get_locale() !== 'fa_IR' || get_user_locale( $user ) !== 'fa_IR' ||
    ! user_can( $user, 'manage_options' ) || get_bloginfo( 'version' ) !== '6.8.3' ) {
    throw new RuntimeException( 'Native comparison state not established' );
}
$state = array(
    'plugins' => array_values( array_filter( $plugins, static function ( $name ) use ( $pgr ) { return $name !== $pgr; } ) ),
    'vazir' => $options, 'user' => $user->ID, 'roles' => $user->roles,
    'timezone' => wp_timezone()->getName(),
);
foreach ( array( 'WPLANG', 'pgr_settings', 'pgr_modules', 'template', 'stylesheet' ) as $key ) {
    $state[ $key ] = $read( $key );
}
echo serialize( $state );
