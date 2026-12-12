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
		if ( ! isset( $_GET['pgr12_display'] ) ) { return; }
		// Keep the original admission boundary. Record only fixed codes and counts,
		// never the request token, credentials, arbitrary query values or HTML.
		if ( '/tmp/wu008-wordpress/' !== trailingslashit( ABSPATH ) ) { return; }
		$trace = array( 'stage' => 'TOKEN', 'kind' => null, 'which' => null, 'mode' => null, 'filter_calls' => 0, 'matched_calls' => 0, 'emitted' => 0, 'footer_calls' => 0, 'global_before' => 0, 'scoped_before' => 0, 'global_after' => 0, 'scoped_after' => 0 );
		add_action( 'shutdown', static function () use ( &$trace, $form_id ) {
			$trace['global_after'] = did_filter( 'gform_get_form_filter' );
			$trace['scoped_after'] = did_filter( 'gform_get_form_filter_' . $form_id );
			error_log( 'PGR12_DISPLAY_TRACE ' . wp_json_encode( $trace ) );
		}, PHP_INT_MAX );
		if ( ! is_string( $_GET['pgr12_display'] ) || $_GET['pgr12_display'] !== $token ) { return; }
		$trace['stage'] = 'HOST_VERSION';
		if ( ! class_exists( 'GFForms' ) || '3.1.1.1' !== GFForms::$version ) { return; }
		$trace['stage'] = 'METHOD';
		if ( 'GET' !== ( $_SERVER['REQUEST_METHOD'] ?? '' ) ) { return; }
		$trace['stage'] = 'PAGE';
		if ( ! is_page( $page_id ) ) { return; }
		$trace['stage'] = 'USER';
		if ( (int) get_current_user_id() !== $admin_id ) { return; }
		$trace['stage'] = 'CAPABILITY';
		$wp_permission = current_user_can( 'gravityforms_edit_forms' );
		// Lab-only observation after exact host, page and fixture actor checks.
		// Correlate only fixed synthetic scenarios; never record IDs or query secrets.
		$scenario_kind = $_GET['pgr12_kind'] ?? null;
		$scenario_which = $_GET['pgr12_which'] ?? null;
		$scenario_mode = $_GET['pgr12_mode'] ?? null;
		if ( in_array( $scenario_kind, array( 'default', 'conditional' ), true ) &&
			in_array( $scenario_which, array( 'native', 'jalali' ), true ) &&
			in_array( $scenario_mode, array( 'actual', 'manual' ), true ) ) {
			$trace['kind'] = $scenario_kind;
			$trace['which'] = $scenario_which;
			$trace['mode'] = $scenario_mode;
			$native_permission = null;
			try {
				if ( is_callable( array( 'GFCommon', 'current_user_can_any' ) ) ) {
					$observed_permission = GFCommon::current_user_can_any( 'gravityforms_edit_forms' );
					$native_permission = is_bool( $observed_permission ) ? $observed_permission : null;
				}
			} catch ( Throwable $ignored ) {
				// Unknown observation; do not expose exception text or alter admission.
			}
			error_log( 'PGR12_DISPLAY_AUTH_OBSERVATION ' . wp_json_encode( array(
				'kind' => $scenario_kind, 'which' => $scenario_which, 'mode' => $scenario_mode,
				'wp_permission' => $wp_permission, 'native_permission' => $native_permission,
				'admin_context' => is_admin(),
			) ) );
		}
		// The original WordPress authorization result remains the sole guard.
		if ( ! $wp_permission ) { return; }
		$kind = $_GET['pgr12_kind'] ?? null;
		$which = $_GET['pgr12_which'] ?? null;
		$mode = $_GET['pgr12_mode'] ?? null;
		$raw_entry = $_GET['pgr12_entry'] ?? null;
		$trace['stage'] = 'QUERY';
		if ( ! in_array( $kind, array( 'default', 'conditional' ), true ) || ! in_array( $which, array( 'native', 'jalali' ), true ) || ! in_array( $mode, array( 'actual', 'manual' ), true ) ||
			! is_string( $raw_entry ) || ! preg_match( '/\A[1-9][0-9]{0,8}\z/', $raw_entry ) ) { return; }
		$trace['kind'] = $kind; $trace['which'] = $which; $trace['mode'] = $mode;
		$entry_id = (int) $raw_entry;
		$form = GFAPI::get_form( $form_id ); $entry = GFAPI::get_entry( $entry_id ); $page = get_post( $page_id );
		$trace['stage'] = 'FORM_OWNERSHIP';
		if ( ! is_array( $form ) || pgr12_fixture_title( $token, 'picker' ) !== ( $form['title'] ?? null ) ) { return; }
		$trace['stage'] = 'PAGE_OWNERSHIP';
		if ( ! $page instanceof WP_Post || pgr12_fixture_title( $token, 'ordinary' ) !== $page->post_title ) { return; }
		$trace['stage'] = 'ENTRY_IDENTITY';
		if ( ! is_array( $entry ) || $entry_id !== (int) ( $entry['id'] ?? 0 ) || $form_id !== (int) ( $entry['form_id'] ?? 0 ) ) { return; }
		$trace['stage'] = 'ENTRY_STATUS';
		if ( 'active' !== ( $entry['status'] ?? null ) ) { return; }
		$trace['stage'] = 'ENTRY_SELECTOR';
		if ( ( 'conditional' === $kind ? 'special' : 'ordinary' ) !== ( $entry['1'] ?? null ) ) { return; }
		$trace['stage'] = 'ENTRY_DATE';
		if ( '2026-03-20 21:30:00' !== ( $entry['date_created'] ?? null ) ) { return; }
		$trace['stage'] = 'THEME';
		if ( 'wu008-runtime' !== get_stylesheet() ) { return; }
		$trace['stage'] = 'LOCALE';
		if ( 'fa_IR' !== get_locale() ) { return; }
		$trace['stage'] = 'MODULE';
		if ( ( 'jalali' === $which ) !== PGR_Module_Registry::is_enabled( 'jalali_presentation' ) ) { return; }
		$trace['stage'] = 'ADMITTED';
		$trace['global_before'] = did_filter( 'gform_get_form_filter' );
		$trace['scoped_before'] = did_filter( 'gform_get_form_filter_' . $form_id );
		nocache_headers();
		// A separate footer observation distinguishes a missing hook, wrong form,
		// repeated render and marker lost after the hook. It is NOT a proof marker.
		add_action( 'wp_footer', static function () use ( &$trace, $form_id ) {
			++$trace['footer_calls'];
			$trace['global_after'] = did_filter( 'gform_get_form_filter' );
			$trace['scoped_after'] = did_filter( 'gform_get_form_filter_' . $form_id );
			echo '<template id="pgr12-display-diagnostic" data-trace="' . esc_attr( wp_json_encode( $trace ) ) . '"></template>';
		}, PHP_INT_MAX );
		add_filter( 'gform_get_form_filter_' . $form_id, static function ( $html, $render_form ) use ( $form_id, $page_id, $entry_id, $kind, $which, $mode, $form, $entry, &$trace ) {
			++$trace['filter_calls'];
			if ( $form_id !== (int) ( $render_form['id'] ?? 0 ) ) { return $html; }
			++$trace['matched_calls'];
			$result = pgr12_consume_record( $form, $entry, $kind, 'manual' === $mode ? pgr12_consumer_manual( $kind, $which ) : null, true );
			$output = $result['output']; unset( $result['output'] );
			$result['page_id'] = $page_id; $result['mode'] = $mode; $result['theme'] = get_stylesheet();
			$result['unchanged'] = $form === GFAPI::get_form( $form_id ) && $entry === GFAPI::get_entry( $entry_id );
			++$trace['emitted'];
			return $output . '<template id="pgr12-display-witness" data-proof="' . esc_attr( wp_json_encode( $result ) ) . '"></template>';
		}, PHP_INT_MAX, 2 );
	} );
}
