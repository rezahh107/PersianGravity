<?php
/** Test-only native consumers for the exact owned synthetic Visual fixture. */
defined( 'ABSPATH' ) || exit;

function pgr12_consumer_record( $kind ) {
	$records = array( 'notification' => 'pgr12notify', 'default' => 'pgr12default', 'conditional' => 'pgr12conditional' );
	if ( ! isset( $records[ $kind ] ) ) { throw new RuntimeException( 'PGR12_CONSUMER_KIND' ); }
	return $records[ $kind ];
}
function pgr12_consumer_manual( $kind, $which ) {
	pgr12_consumer_record( $kind );
	if ( ! in_array( $which, array( 'native', 'jalali' ), true ) ) { throw new RuntimeException( 'PGR12_CONSUMER_VARIANT' ); }
	$literal = 'native' === $which ? '{Probe name:1}' : '{pgr_jdate_created}';
	// Independent literal, not copied from the browser-saved message.
	return '<strong>LEFT ' . $literal . '</strong><em>' . "\xc2\xa0" . 'RIGHT</em>' . "\r\n\r\n" . 'TAIL-' . $kind;
}
function pgr12_consume_record( $form, $entry, $kind, $manual = null, $rich = false ) {
	$record_id = pgr12_consumer_record( $kind );
	$collection = 'notification' === $kind ? 'notifications' : 'confirmations';
	$record = $form[ $collection ][ $record_id ] ?? null;
	if ( ! is_array( $record ) || $record_id !== ( $record['id'] ?? null ) || ! is_string( $record['message'] ?? null ) || (int) $form['id'] !== (int) $entry['form_id'] ) {
		throw new RuntimeException( 'PGR12_CONSUMER_IDENTITY' );
	}
	if ( 'notification' === $kind ) {
		if ( ! empty( $record['isActive'] ) || 'probe@example.invalid' !== ( $record['to'] ?? null ) || 'probe@example.invalid' !== ( $record['from'] ?? null ) ) { throw new RuntimeException( 'PGR12_NO_OUTBOUND_MAIL' ); }
	} elseif ( 'message' !== ( $record['type'] ?? null ) || ( $rich && ! in_array( $record['disableAutoformat'] ?? null, array( true, 1, '1' ), true ) ) ) {
		throw new RuntimeException( 'PGR12_CONSUMER_SETTINGS' );
	}
	$copy = $form;
	if ( null !== $manual ) { $copy[ $collection ][ $record_id ]['message'] = $manual; }
	$input = $copy[ $collection ][ $record_id ]['message'];
	$settings = $copy[ $collection ][ $record_id ];
	unset( $settings['message'] );
	$captured = array();
	$mail_attempts = 0;
	$abort = static function ( $email ) use ( &$captured ) {
		$captured[] = $email['message'] ?? null;
		$email['abort_email'] = true;
		return $email;
	};
	$block = static function () use ( &$mail_attempts ) { ++$mail_attempts; return true; };
	$sync = static function () { return false; };
	add_filter( 'pre_wp_mail', $block, PHP_INT_MAX, 1 );
	try {
		if ( 'notification' === $kind ) {
			add_filter( 'gform_pre_send_email', $abort, PHP_INT_MAX, 1 );
			add_filter( 'gform_is_asynchronous_notifications_enabled', $sync, PHP_INT_MAX, 1 );
			try { GFAPI::send_notification( $copy['notifications'][ $record_id ], $copy, $entry ); }
			finally {
				remove_filter( 'gform_pre_send_email', $abort, PHP_INT_MAX, 1 );
				remove_filter( 'gform_is_asynchronous_notifications_enabled', $sync, PHP_INT_MAX, 1 );
			}
			if ( 1 !== count( $captured ) ) { throw new RuntimeException( 'PGR12_NOTIFICATION_CAPTURE' ); }
			$output = $captured[0];
		} else {
			$output = GFFormDisplay::handle_confirmation( $copy, $entry, false );
			if ( $record_id !== ( $copy['confirmation']['id'] ?? null ) ) { throw new RuntimeException( 'PGR12_NATIVE_CONFIRMATION_ID' ); }
		}
	} finally { remove_filter( 'pre_wp_mail', $block, PHP_INT_MAX, 1 ); }
	if ( ! is_string( $output ) || 0 !== $mail_attempts ) { throw new RuntimeException( 'PGR12_CONSUMER_OUTPUT_OR_MAIL' ); }
	return array( 'output' => $output, 'consumer' => 'notification' === $kind ? 'GFAPI::send_notification' : 'GFFormDisplay::handle_confirmation',
		'form_id' => (int) $form['id'], 'record_id' => $record_id, 'entry_id' => (int) $entry['id'],
		'input_sha256' => hash( 'sha256', $input ), 'output_sha256' => hash( 'sha256', $output ),
		'settings_sha256' => hash( 'sha256', serialize( $settings ) ), 'disable_autoformat' => 'notification' === $kind ? null : in_array( $settings['disableAutoformat'] ?? null, array( true, 1, '1' ), true ),
		'aborted' => count( $captured ), 'mail_attempts' => $mail_attempts, 'locale' => get_locale(), 'timezone' => wp_timezone_string(),
		'module' => PGR_Module_Registry::is_enabled( 'jalali_presentation' ) );
}

/** A bounded, authenticated lab-only display of the real consumer output.
 * The owned ordinary page, theme, native wrapper and form asset lifecycle are
 * unchanged. The public form-render hook substitutes only the native output
 * for this synthetic read-only observation. No submit or record overwrite.
 */
function pgr12_register_consumer_display( $token, $form_id, $page_id, $admin_id ) {
	add_action( 'template_redirect', static function () use ( $token, $form_id, $page_id, $admin_id ) {
		if ( ! isset( $_GET['pgr12_display'] ) || ! is_string( $_GET['pgr12_display'] ) || $_GET['pgr12_display'] !== $token ) { return; }
		if ( '/tmp/wu008-wordpress/' !== trailingslashit( ABSPATH ) || ! class_exists( 'GFForms' ) || '3.1.1.1' !== GFForms::$version ||
			'GET' !== ( $_SERVER['REQUEST_METHOD'] ?? '' ) || ! is_page( $page_id ) || (int) get_current_user_id() !== $admin_id || ! current_user_can( 'gravityforms_edit_forms' ) ) { return; }
		$kind = $_GET['pgr12_kind'] ?? null;
		$which = $_GET['pgr12_which'] ?? null;
		$mode = $_GET['pgr12_mode'] ?? null;
		$raw_entry = $_GET['pgr12_entry'] ?? null;
		if ( ! in_array( $kind, array( 'default', 'conditional' ), true ) || ! in_array( $which, array( 'native', 'jalali' ), true ) || ! in_array( $mode, array( 'actual', 'manual' ), true ) ||
			! is_string( $raw_entry ) || ! preg_match( '/\A[1-9][0-9]{0,8}\z/', $raw_entry ) ) { return; }
		$entry_id = (int) $raw_entry;
		$form = GFAPI::get_form( $form_id ); $entry = GFAPI::get_entry( $entry_id ); $page = get_post( $page_id );
		if ( ! is_array( $form ) || pgr12_fixture_title( $token, 'picker' ) !== ( $form['title'] ?? null ) || ! $page instanceof WP_Post || pgr12_fixture_title( $token, 'ordinary' ) !== $page->post_title ||
			! is_array( $entry ) || $entry_id !== (int) ( $entry['id'] ?? 0 ) || $form_id !== (int) ( $entry['form_id'] ?? 0 ) || 'active' !== ( $entry['status'] ?? null ) ||
			( 'conditional' === $kind ? 'special' : 'ordinary' ) !== ( $entry['1'] ?? null ) || '2026-03-20 21:30:00' !== ( $entry['date_created'] ?? null ) ||
			'wu008-runtime' !== get_stylesheet() || 'fa_IR' !== get_locale() || ( 'jalali' === $which ) !== PGR_Module_Registry::is_enabled( 'jalali_presentation' ) ) { return; }
		nocache_headers();
		add_filter( 'gform_get_form_filter_' . $form_id, static function ( $html, $render_form ) use ( $form_id, $page_id, $entry_id, $kind, $which, $mode, $form, $entry ) {
			if ( $form_id !== (int) ( $render_form['id'] ?? 0 ) ) { return $html; }
			$result = pgr12_consume_record( $form, $entry, $kind, 'manual' === $mode ? pgr12_consumer_manual( $kind, $which ) : null, true );
			$output = $result['output']; unset( $result['output'] );
			$result['page_id'] = $page_id; $result['mode'] = $mode; $result['theme'] = get_stylesheet();
			$result['unchanged'] = $form === GFAPI::get_form( $form_id ) && $entry === GFAPI::get_entry( $entry_id );
			return $output . '<template id="pgr12-display-witness" data-proof="' . esc_attr( wp_json_encode( $result ) ) . '"></template>';
		}, PHP_INT_MAX, 2 );
	} );
}
