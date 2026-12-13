<?php
/** Controlled collaborators, NOT WordPress or a licensed integration test. */
if ( 'cli-server' === PHP_SAPI ) {
	$scenario = getenv( 'PGR12_TEST_SCENARIO' );
	$directory = getenv( 'PGR12_TEST_DIRECTORY' );
} else {
	if ( $argc !== 3 ) { exit( 2 ); }
	$scenario = $argv[1];
	$directory = $argv[2];
}
define( 'ABSPATH', '/tmp/wu008-wordpress/' );
class GFForms { public static $version = '3.1.1.1'; }
class WP_Post { public $ID = 55; public $post_type = 'page'; public $post_title = 'PGR12 synthetic ordinary aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'; }
class PGR_Module_Registry { public static function is_enabled( $k ) { return true; } }
function trailingslashit( $s ) { return rtrim( $s, '/' ) . '/'; }
function wp_json_encode( $v ) { return json_encode( $v ); }
function wp_unslash( $v ) { return array_map( static function($x){ return is_string($x)?stripslashes($x):$x; }, $v ); }
function get_post( $id = null ) { return new WP_Post(); }
function get_queried_object_id() { return $GLOBALS['scenario'] === 'page' ? 56 : 55; }
function get_locale() { return 'fa_IR'; }
function wp_timezone_string() { return 'Asia/Tehran'; }
function get_stylesheet() { return 'wu008-runtime'; }
function is_user_logged_in() { return false; }
function is_main_query() { return true; }
function in_the_loop() { return true; }
function add_filter( $tag, $callback, $priority, $count ) { $GLOBALS['hooks'][$tag] = $callback; }
require __DIR__ . '/g011-natural-receipt.php';
if ( 'cli-server' !== PHP_SAPI ) { $_SERVER['REQUEST_METHOD'] = 'get' === $scenario ? 'GET' : 'POST'; }
pgr12_register_natural_receipt( str_repeat( 'a', 32 ), 21, 55, $directory, '/' );
// Controlled model of WP magic quotes, applied AFTER observer captures PHP native POST.
$_POST = array_map( static function($x){ return is_string($x)?addslashes($x):$x; }, $_POST );
if ( 'native_changed' === $scenario ) { $_POST['input_1'] = 'different'; }
$form = array( 'id'=>21, 'title'=>'PGR12 synthetic picker ' . str_repeat( 'a', 32 ), 'confirmation'=>array('id'=>'pgr12default','type'=>'message','isDefault'=>true,'disableAutoformat'=>true,'message'=>'synthetic body'),'notifications'=>array('pgr12notify'=>array('isActive'=>false)) );
$entry = array('id'=>42,'form_id'=>21,'1'=>'ordinary','2'=>'2026-03-20','4'=>'2026-03-23','date_created'=>'2026-03-20 21:30:00','date_updated'=>'2026-03-20 21:30:00','payment_date'=>null);
if ( 'unowned' === $scenario ) { $form['title'] = 'unrelated synthetic'; }
if ( 'record' === $scenario ) { $form['confirmation']['id'] = 'pgr12conditional'; }
if ( 'entry' === $scenario ) { $entry['1'] = 'wrong synthetic'; }
$output = "<div id='gform_confirmation_wrapper_21'><div id='gform_confirmation_message_21'>synthetic</div></div>";
$after = $hooks['gform_pre_submission_filter_21']( $form );
if ( $after !== $form ) { exit( 3 ); }
if ( 'mail' === $scenario && true !== $hooks['pre_wp_mail']( null ) ) { exit( 4 ); }
$after = $hooks['gform_confirmation_21']( $output, $form, $entry, false );
if ( $after !== $output ) { exit( 5 ); }
if ( 'duplicate_submission' === $scenario ) { $hooks['gform_pre_submission_filter_21']( $form ); }
if ( 'duplicate' === $scenario ) { $hooks['gform_confirmation_21']( $output, $form, $entry, false ); }
if ( 'cli-server' === PHP_SAPI ) {
	// Controlled callback ordering and values; actual HTTP POST and PHP input stream.
	$changed = str_replace( 'synthetic', 'different', $output );
	$shortcode = in_array( $scenario, array( 'shortcode_changed', 'restored' ), true ) ? $changed : $output;
	$content = in_array( $scenario, array( 'shortcode_changed', 'content_changed' ), true ) ? $changed : $output;
	$http = 'http_changed' === $scenario ? $changed : $content;
	$shortcode_call = static function () use ( $hooks, $shortcode, $scenario ) {
		$GLOBALS['wp_current_filter'] = array( 'the_content', 'do_shortcode_tag' );
		$value = $hooks['do_shortcode_tag']( $shortcode, 'gravityform', array( 'id' => 'wrong_form' === $scenario ? '22' : '21' ), array() );
		if ( $value !== $shortcode ) { throw new RuntimeException( 'Observer changed shortcode output' ); }
	};
	$content_call = static function () use ( $hooks, $content, $scenario ) {
		$GLOBALS['wp_current_filter'] = 'nested_content' === $scenario ? array( 'the_content', 'the_content' ) : array( 'the_content' );
		$value = $hooks['the_content']( $content );
		if ( $value !== $content ) { throw new RuntimeException( 'Observer changed content output' ); }
	};
	if ( 'wrong_order' === $scenario ) { $content_call(); $shortcode_call(); }
	else { $shortcode_call(); if ( 'duplicate_stage' === $scenario ) { $shortcode_call(); } if ( 'missing_stage' !== $scenario ) { $content_call(); } }
	header( 'Content-Type: text/plain; charset=UTF-8' );
	echo $http;
}
