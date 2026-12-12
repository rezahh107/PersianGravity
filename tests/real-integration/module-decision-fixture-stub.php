<?php
// Controlled host double: no real WordPress, database, network, or external writes.
// This executes the actual fixture PHP against a private per-test state file.
if ( $argc !== 2 || ! is_file( $argv[1] ) ) { exit( 2 ); }
define( 'ABSPATH', getenv( 'WU008_WP_PATH' ) . '/' );
define( 'WP_CONTENT_DIR', ABSPATH . 'wp-content' );
function wp_mkdir_p( $d ) { return mkdir( $d, 0755, true ); }
$state_path = getenv( 'TEST_STATE_FILE' );
$state = json_decode( file_get_contents( $state_path ), true, 512, JSON_THROW_ON_ERROR );
function persist_state() { global $state_path, $state; file_put_contents( $state_path, json_encode( array_replace( $state, array( 'options' => (object) $state['options'] ) ), JSON_THROW_ON_ERROR ) ); }
function wp_json_encode( $x ) { return json_encode( $x, JSON_THROW_ON_ERROR ); }
function is_wp_error( $x ) { return false; }
function get_option( $k, $default = false ) { global $state; return $state['options'][$k] ?? $default; }
function update_option( $k, $v ) { global $state; if ( ! empty( $state['faults']['locale_restore'] ) ) { return false; } $state['options'][$k] = $v; persist_state(); return true; }
function delete_option( $k ) { global $state; if ( ! empty( $state['faults']['locale_restore'] ) ) { return false; } unset( $state['options'][$k] ); persist_state(); return true; }
class GFAPI {
	static function get_forms( $active, $trash ) { global $state; if ( ! empty( $state['faults']['discover'] ) ) { return false; } return array_values( array_filter( $state['forms'], fn($f) => $f['active'] === $active && $f['trash'] === $trash ) ); }
	static function add_form( $f ) { global $state; if ( ! empty( $state['faults']['before_add'] ) ) { return false; } $id = $state['next_id']++; $state['forms'][] = $f + array( 'id'=>$id, 'active'=>true, 'trash'=>false ); persist_state(); if ( ! empty( $state['faults']['lost_response'] ) ) { return false; } return $id; }
	static function get_form( $id ) { global $state; foreach ( $state['forms'] as $f ) { if ( $f['id'] === $id ) { return $f; } } return false; }
	static function get_entries( $id, $criteria, $sort, $page ) { global $state; if ( ! empty( $state['faults']['entries_read'] ) ) { return false; } return array_values( array_filter( $state['entries'], fn($e) => $e['form_id'] === $id && $e['status'] === $criteria['status'] ) ); }
	static function delete_form( $id ) { global $state; if ( ! empty( $state['faults']['delete'] ) ) { return false; } $state['forms'] = array_values( array_filter( $state['forms'], fn($f) => $f['id'] !== $id ) ); persist_state(); return true; }
}
class PGR_Module_Registry {
	static function is_enabled( $id ) { global $state; return $state['modules'][$id]; }
	static function set_enabled( $id, $value ) { global $state; if ( ! empty( $state['faults']['restore_module'] ) ) { return false; } $state['modules'][$id] = $value; persist_state(); return true; }
}
class PGR_Module_Usage {
	const USED='USED'; const UNUSED='UNUSED';
	static function inspect( $id ) { global $state; if ( ! empty( $state['faults']['inspect'] ) ) { return array('status'=>'UNKNOWN'); } foreach($state['forms'] as $f) { foreach($f['fields'] as $field) { if ($field['type']==='pgr_national_id') return array('status'=>self::USED); } } return array('status'=>self::UNUSED); }
}
try { require $argv[1]; } catch ( Throwable $e ) { fwrite(STDERR, 'FIXTURE_REJECTED\n'); exit( 1 ); }
