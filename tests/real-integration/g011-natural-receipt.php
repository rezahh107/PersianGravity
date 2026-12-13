<?php
/** Test-only observation of one ordinary synthetic confirmation; no HTTP endpoint. */
defined( 'ABSPATH' ) || exit;

// Same byte-window comparator as the local Node prototype; no rendering or raw persistence.
function pgr12_natural_snapshot_reason( $row, $output ) {
	if ( ! is_array( $row ) || ! is_int( $row['form_id'] ?? null ) || $row['form_id'] < 1 || ! is_int( $row['output_bytes'] ?? null ) || $row['output_bytes'] < 1 || $row['output_bytes'] > 4096 || ! is_int( $row['marker_offset'] ?? null ) || $row['marker_offset'] < 0 || $row['marker_offset'] >= $row['output_bytes'] || ! is_string( $row['output_sha256'] ?? null ) || ! preg_match( '/\A[a-f0-9]{64}\z/', $row['output_sha256'] ) || ! is_string( $output ) || strlen( $output ) > 4 * 1024 * 1024 ) { return 'INVALID'; }
	$marker = "id='gform_confirmation_wrapper_{$row['form_id']}'";
	$at = strpos( $output, $marker );
	if ( false === $at || false !== strpos( $output, $marker, $at + 1 ) ) { return 'MARKER_NOT_UNIQUE'; }
	$start = $at - $row['marker_offset'];
	if ( $start < 0 || $start + $row['output_bytes'] > strlen( $output ) ) { return 'WINDOW_INVALID'; }
	return hash( 'sha256', substr( $output, $start, $row['output_bytes'] ) ) === $row['output_sha256'] ? 'EXACT_MATCH' : 'HASH_MISMATCH';
}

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
	// Request-local identity, independent of response bytes. No request modification.
	$request = null;
	$receipt = null;
	$sequence = 0;
	$main_context = static function () use ( $page_id, $token ) {
		global $wp_current_filter;
		$post = get_post();
		return 'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' ) && ! is_user_logged_in() && (int) get_queried_object_id() === $page_id && $post instanceof WP_Post && (int) $post->ID === $page_id && 'page' === $post->post_type && $post->post_title === 'PGR12 synthetic ordinary ' . $token && is_main_query() && in_the_loop() && is_array( $wp_current_filter ) && count( array_keys( $wp_current_filter, 'the_content', true ) ) === 1;
	};
	$observe = static function ( $stage, $output, $context ) use ( &$request, &$receipt, &$sequence, $write ) {
		++$sequence;
		try {
			$attributed = is_array( $request ) && is_array( $receipt ) && $context();
			// Private fixed metadata only; observer failure must not change the returned value.
			@$write( 'stages.jsonl', array(
				'stage' => $stage, 'sequence' => $sequence, 'request_token' => $request['token'] ?? null,
				'request_sha256' => $request['sha256'] ?? null, 'form_id' => $receipt['form_id'] ?? null,
				'page_id' => $receipt['page_id'] ?? null, 'record_id' => $receipt['record_id'] ?? null,
				'entry_id' => $receipt['entry_id'] ?? null, 'attributed' => $attributed,
				'reason' => $attributed ? pgr12_natural_snapshot_reason( $receipt, $output ) : 'INVALID',
			) );
		} catch ( Throwable $ignored ) { /* Missing sequence is invalid evidence, never a response error. */ }
		return $output;
	};
	// These are observed late callbacks, NOT a claim that no later filter runs.
	add_filter( 'do_shortcode_tag', static function ( $output, $tag, $attr, $match ) use ( &$armed, $form_id, $main_context, $observe ) {
		if ( ! $armed || 'gravityform' !== $tag ) { return $output; }
		return $observe( 'SHORTCODE_RETURN', $output, static function () use ( $attr, $form_id, $main_context ) {
			return $main_context() && is_array( $attr ) && in_array( $attr['id'] ?? null, array( $form_id, (string) $form_id ), true );
		} );
	}, PHP_INT_MAX, 4 );
	add_filter( 'the_content', static function ( $output ) use ( &$armed, $main_context, $observe ) {
		return $armed ? $observe( 'CONTENT_RETURN', $output, $main_context ) : $output;
	}, PHP_INT_MAX, 1 );
	// Preserve no-send for this owned synthetic submission only. The native
	// notification is already disabled; a mail attempt is a failing control.
	add_filter( 'gform_pre_submission_filter_' . $form_id, static function ( $form ) use ( $owns, &$armed, &$mail_attempts, &$request, $write ) {
		if ( ! $armed && $owns( $form ) ) {
			$armed = true;
			try {
				$input = @file_get_contents( 'php://input', false, null, 0, 65537 );
				if ( is_string( $input ) && strlen( $input ) > 0 && strlen( $input ) <= 65536 ) {
					$request = array( 'token' => bin2hex( random_bytes( 16 ) ), 'sha256' => hash( 'sha256', $input ) );
				}
			} catch ( Throwable $ignored ) { /* No request attribution on observer failure. */ }
			add_filter( 'pre_wp_mail', static function () use ( &$mail_attempts ) { ++$mail_attempts; return true; }, PHP_INT_MAX, 1 );
			register_shutdown_function( static function () use ( &$mail_attempts, $write ) {
				$write( 'mail.jsonl', array( 'mail_attempts' => $mail_attempts ) );
			} );
		}
		return $form;
	}, PHP_INT_MAX, 1 );
	add_filter( 'gform_confirmation_' . $form_id, static function ( $output, $form, $entry, $ajax ) use ( $owns, &$armed, $write, $token, $form_id, $page_id, &$receipt, $observe ) {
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
		if ( 'OBSERVED' === $row['status'] ) {
			$receipt = $row;
			$observe( 'CONFIRMATION_RECEIPT', $output, static function () { return true; } );
		}
		return $output; // No rendering, response replacement, entry read or mutation.
	}, PHP_INT_MAX, 4 );
}
