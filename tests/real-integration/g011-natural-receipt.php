<?php
/** Test-only observation of one ordinary synthetic confirmation; no HTTP endpoint. */
defined( 'ABSPATH' ) || exit;

function pgr12_register_natural_receipt( $token, $form_id, $page_id, $directory ) {
	// The caller creates a private per-invocation directory outside WordPress.
	if ( '/tmp/wu008-wordpress/' !== trailingslashit( ABSPATH ) ||
		! preg_match( '/\A[a-f0-9]{32}\z/', $token ) || $form_id < 1 || $page_id < 1 ||
		! is_dir( $directory ) || is_link( $directory ) || realpath( $directory ) !== $directory ||
		0 !== ( fileperms( $directory ) & 0077 ) ||
		! preg_match( '/\Apgr12-natural-receipt-[A-Za-z0-9_]+\z/', basename( $directory ) ) ||
		0 === strpos( $directory . '/', trailingslashit( ABSPATH ) ) ) {
		throw new RuntimeException( 'PGR12_NATURAL_PRIVATE_SCOPE' );
	}
	$owns = static function ( $form ) use ( $token, $form_id ) {
		return is_array( $form ) && (int) ( $form['id'] ?? 0 ) === $form_id &&
			( $form['title'] ?? null ) === 'PGR12 synthetic picker ' . $token &&
			'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' ) &&
			class_exists( 'GFForms' ) && '3.1.1.1' === GFForms::$version;
	};
	$write = static function ( $name, $value ) use ( $directory ) {
		// Fixed filenames only. A missing/failed/duplicate record is rejected by
		// the browser harness; observation must never change a confirmation.
		$old = umask( 0077 );
		try {
			$encoded = wp_json_encode( $value );
			if ( is_string( $encoded ) && strlen( $encoded ) <= 4096 ) {
				file_put_contents( $directory . '/' . $name, $encoded . "\n", FILE_APPEND | LOCK_EX );
			}
		} finally { umask( $old ); }
	};
	$armed = false;
	$mail_attempts = 0;
	// Preserve no-send for this owned synthetic submission only. The native
	// notification is already disabled; a mail attempt is a failing control.
	add_filter( 'gform_pre_submission_filter_' . $form_id, static function ( $form ) use ( $owns, &$armed, &$mail_attempts, $write ) {
		if ( ! $armed && $owns( $form ) ) {
			$armed = true;
			add_filter( 'pre_wp_mail', static function () use ( &$mail_attempts ) { ++$mail_attempts; return true; }, PHP_INT_MAX, 1 );
			register_shutdown_function( static function () use ( &$mail_attempts, $write ) {
				$write( 'mail.jsonl', array( 'mail_attempts' => $mail_attempts ) );
			} );
		}
		return $form;
	}, PHP_INT_MAX, 1 );
	add_filter( 'gform_confirmation_' . $form_id, static function ( $output, $form, $entry, $ajax ) use ( $owns, &$armed, $write, $token, $form_id, $page_id ) {
		if ( ! $owns( $form ) ) { return $output; }
		$record = $form['confirmation'] ?? null;
		$notice = $form['notifications']['pgr12notify'] ?? null;
		$page = get_post( $page_id );
		$settings = is_array( $record ) ? $record : array();
		unset( $settings['message'] );
		$checks = array(
			'armed' => $armed,
			'ordinary' => false === $ajax && ! is_user_logged_in(),
			'page' => (int) get_queried_object_id() === $page_id && $page instanceof WP_Post && 'page' === $page->post_type && $page->post_title === 'PGR12 synthetic ordinary ' . $token,
			'record' => is_array( $record ) && ( $record['id'] ?? null ) === 'pgr12default' && ( $record['type'] ?? null ) === 'message' && ! empty( $record['isDefault'] ) && in_array( $record['disableAutoformat'] ?? null, array( true, 1, '1' ), true ) && is_string( $record['message'] ?? null ),
			'notification' => is_array( $notice ) && count( $form['notifications'] ) === 1 && empty( $notice['isActive'] ),
			'context' => 'fa_IR' === get_locale() && 'Asia/Tehran' === wp_timezone_string() && 'wu008-runtime' === get_stylesheet() && PGR_Module_Registry::is_enabled( 'jalali_presentation' ),
			'entry' => is_array( $entry ) && (int) ( $entry['id'] ?? 0 ) > 0 && (int) ( $entry['form_id'] ?? 0 ) === $form_id && ( $entry['1'] ?? null ) === 'ordinary' && ( $entry['2'] ?? null ) === '2026-03-20' && ( $entry['4'] ?? null ) === '2026-03-23' && empty( $entry['payment_date'] ) && is_string( $entry['date_created'] ?? null ) && is_string( $entry['date_updated'] ?? null ) && preg_match( '/\A\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\z/', $entry['date_created'] ) === 1 && preg_match( '/\A\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\z/', $entry['date_updated'] ) === 1,
		);
		$marker = "id='gform_confirmation_wrapper_{$form_id}'";
		$root = "id='gform_confirmation_message_{$form_id}'";
		$checks['output'] = is_string( $output ) && strlen( $output ) > 0 && strlen( $output ) <= 4096 && substr_count( $output, $marker ) === 1 && substr_count( $output, $root ) === 1;
		$row = array( 'schema' => 'PGR12_NATURAL_RECEIPT_V1', 'status' => 'REJECTED', 'checks' => $checks );
		if ( ! in_array( false, $checks, true ) ) {
			$row['status'] = 'OBSERVED';
			$row['form_id'] = $form_id;
			$row['page_id'] = $page_id;
			$row['record_id'] = 'pgr12default';
			$row['entry_id'] = (int) $entry['id'];
			$row['created'] = $entry['date_created'];
			$row['updated'] = $entry['date_updated'];
			$row['body_sha256'] = hash( 'sha256', $record['message'] );
			$row['settings_sha256'] = hash( 'sha256', serialize( $settings ) );
			$row['output_sha256'] = hash( 'sha256', $output );
			$row['output_bytes'] = strlen( $output );
			$row['marker_offset'] = strpos( $output, $marker );
		}
		$write( 'receipt.jsonl', $row );
		return $output; // No rendering, response replacement, entry read or mutation.
	}, PHP_INT_MAX, 4 );
}
