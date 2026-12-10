<?php
/**
 * PGR-12 disposable fixture and independent GFAPI readback / native render.
 * Never write a tested editor message here; only native browser saves do that.
 */
defined( 'ABSPATH' ) || exit;
if ( '/tmp/wu008-wordpress/' !== trailingslashit( ABSPATH ) || '3.1.1.1' !== GFForms::$version ) {
	throw new RuntimeException( 'PGR12_HOST' );
}
$mode = getenv( 'PGR12_MODE' );
$id   = (int) getenv( 'PGR12_FORM_ID' );
$fail = static function ( $ok, $code ) {
	if ( ! $ok ) {
		throw new RuntimeException( $code );
	}
};
require_once __DIR__ . '/g011-picker-fixture-ownership.php';
$token = pgr12_fixture_token( getenv( 'PGR12_FIXTURE_TOKEN' ) );
if ( 'baseline' === $mode ) {
	$fail( array() === pgr12_fixture_forms( $token ) && array() === pgr12_fixture_pages( $token ), 'PGR12_FIXTURE_COLLISION' );
	echo wp_json_encode( pgr12_fixture_state() );
	return;
}
if ( 'state' === $mode ) {
	echo wp_json_encode( pgr12_fixture_state() );
	return;
}
if ( 'cleanup' === $mode ) {
	$baseline = json_decode( getenv( 'PGR12_BASELINE' ), true, 32, JSON_THROW_ON_ERROR );
	echo wp_json_encode( pgr12_fixture_cleanup( $token, $baseline ) );
	return;
}
if ( 'setup' === $mode ) {
	$fail( 'fa_IR' === get_locale() && PGR_Module_Registry::is_enabled( 'jalali_presentation' ), 'PGR12_LOCALE_MODULE' );
	$fields = array(
		array( 'id' => 1, 'type' => 'text', 'label' => 'Probe name' ),
		array( 'id' => 2, 'type' => 'date', 'label' => 'Visit', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
		array( 'id' => 3, 'type' => 'pgr_jalali_date', 'label' => 'Already Jalali' ),
		array( 'id' => 4, 'type' => 'date', 'label' => 'Visit', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
	);
	$id = GFAPI::add_form( array( 'title' => pgr12_fixture_title( $token, 'picker' ), 'fields' => $fields ) );
	$fail( is_int( $id ) && $id > 0, 'PGR12_FORM' );
	$fail( pgr12_fixture_title( $token, 'picker' ) === ( GFAPI::get_form( $id )['title'] ?? null ), 'PGR12_FORM_OWNERSHIP' );
	$other = GFAPI::add_form( array( 'title' => pgr12_fixture_title( $token, 'other form' ), 'fields' => array(
		array( 'id' => 1, 'type' => 'text', 'label' => 'Probe name' ),
		array( 'id' => 7, 'type' => 'date', 'label' => 'Other visit', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
		array( 'id' => 8, 'type' => 'date', 'label' => 'مسیر A\\B', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
		array( 'id' => 9, 'type' => 'date', 'label' => 'مسیر AB', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
		array( 'id' => 10, 'type' => 'date', 'label' => 'زمان / تاریخ', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
		array( 'id' => 11, 'type' => 'date', 'label' => 'R&D "Q" \'A\'', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
		array( 'id' => 12, 'type' => 'date', 'label' => 'C\\\\D', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
		array( 'id' => 13, 'type' => 'date', 'label' => '<b>Literal</b>', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
	) ) );
	$fail( is_int( $other ) && $other > 0, 'PGR12_OTHER_FORM' );
	$fail( pgr12_fixture_title( $token, 'other form' ) === ( GFAPI::get_form( $other )['title'] ?? null ), 'PGR12_OTHER_FORM_OWNERSHIP' );
	$configure = static function ( $form_id ) use ( $fail ) {
		$form = GFAPI::get_form( $form_id );
		$form['notifications'] = array(
			'pgr12notify' => array(
				'id' => 'pgr12notify', 'name' => 'PGR12 notification', 'event' => 'form_submission',
				'isActive' => false, 'toType' => 'email', 'to' => 'probe@example.invalid',
				'from' => 'probe@example.invalid', 'fromName' => 'PGR12 fixture',
				'subject' => 'PGR12 synthetic', 'message' => 'Original notification',
			),
		);
		$form['confirmations'] = array(
			'pgr12default' => array(
				'id' => 'pgr12default', 'name' => 'PGR12 default', 'type' => 'message', 'isDefault' => true,
				'isActive' => true, 'disableAutoformat' => true, 'message' => 'Original default',
			),
			'pgr12conditional' => array(
				'id' => 'pgr12conditional', 'name' => 'PGR12 conditional', 'type' => 'message', 'isDefault' => false,
				'isActive' => true, 'disableAutoformat' => true, 'message' => 'Original conditional',
				'conditionalLogic' => array( 'actionType' => 'show', 'logicType' => 'all',
					'rules' => array( array( 'fieldId' => 1, 'operator' => 'is', 'value' => 'special' ) ) ),
			),
		);
		$fail( true === GFAPI::update_form( $form ), 'PGR12_CONFIGURE' );
	};
	$configure( $id );
	$configure( $other );
	$pages = array();
	foreach ( array( 'ordinary' => 'false', 'ajax' => 'true' ) as $kind => $ajax ) {
		$page_id = wp_insert_post( array(
			'post_title' => pgr12_fixture_title( $token, $kind ), 'post_status' => 'publish', 'post_type' => 'page',
			'post_content' => '[gravityform id="' . $id . '" title="false" description="false" ajax="' . $ajax . '"]',
		) );
		$fail( is_int( $page_id ) && $page_id > 0, 'PGR12_PAGE' );
		$fail( pgr12_fixture_title( $token, $kind ) === get_post( $page_id )->post_title, 'PGR12_PAGE_OWNERSHIP' );
		$pages[ $kind ] = array( 'id' => $page_id, 'url' => get_permalink( $page_id ) );
	}
	$admin = get_user_by( 'login', 'runtime_admin' );
	$fail( $admin instanceof WP_User, 'PGR12_ADMIN' );
	echo wp_json_encode( array(
		'id' => $id, 'other' => $other, 'pages' => $pages, 'admin' => $admin->ID,
		'admin_locale' => get_user_meta( $admin->ID, 'locale', true ),
		'site_locale' => get_option( 'WPLANG' ),
	) );
	return;
}
$form = GFAPI::get_form( $id );
$fail( is_array( $form ) && (int) $form['id'] === $id, 'PGR12_READ_FORM' );
$fail( in_array( $form['title'] ?? null, array( pgr12_fixture_title( $token, 'picker' ), pgr12_fixture_title( $token, 'other form' ) ), true ), 'PGR12_READ_OWNERSHIP' );
if ( 'fields' === $mode ) {
	$fields = array();
	foreach ( $form['fields'] as $field ) {
		if ( $field instanceof GF_Field_Date && 'date' === $field->type ) {
			$fields[] = array( 'id' => (int) $field->id, 'label' => (string) $field->label );
		}
	}
	echo wp_json_encode( $fields );
	return;
}
if ( 'read' === $mode ) {
	echo wp_json_encode( array(
		'id' => (int) $form['id'],
		'record_ids' => array( 'notification' => $form['notifications']['pgr12notify']['id'], 'default' => $form['confirmations']['pgr12default']['id'], 'conditional' => $form['confirmations']['pgr12conditional']['id'] ),
		'notification' => $form['notifications']['pgr12notify']['message'],
		'notification_inactive' => empty( $form['notifications']['pgr12notify']['isActive'] ),
		'default' => $form['confirmations']['pgr12default']['message'],
		'conditional' => $form['confirmations']['pgr12conditional']['message'],
		'confirmation_type' => $form['confirmations']['pgr12default']['type'],
		'conditional_type' => $form['confirmations']['pgr12conditional']['type'],
		'conditional_logic' => $form['confirmations']['pgr12conditional']['conditionalLogic'],
	) );
	return;
}
if ( 'entries' === $mode ) {
	$entries = GFAPI::get_entries( $id, array(), array( 'key' => 'id', 'direction' => 'DESC' ), array( 'offset' => 0, 'page_size' => 10 ) );
	$fail( is_array( $entries ), 'PGR12_ENTRIES' );
	echo wp_json_encode( array_map( static function ( $entry ) {
		return array_intersect_key( $entry, array_flip( array( 'id', 'form_id', 'date_created', 'date_updated', 'payment_date', '1', '2', '4' ) ) );
	}, $entries ) );
	return;
}
$fail( 'render' === $mode, 'PGR12_MODE' );
$kind = getenv( 'PGR12_RECORD_KIND' );
$fail( in_array( $kind, array( 'notification', 'default', 'conditional' ), true ), 'PGR12_RECORD_KIND' );
// Distinct fixed UTC sources and Gregorian field values. These are input fixtures,
// not values derived from the picker or the production date converter.
$entry_id = GFAPI::add_entry( array(
	'form_id' => $id, 'status' => 'active',
	'date_created' => '2026-03-20 21:30:00',
	'date_updated' => '2026-03-22 09:00:00',
	'payment_date' => '2026-03-23 10:15:00',
	'1' => 'conditional' === $kind ? 'special' : 'ordinary', '2' => '03/20/2026', '4' => '03/23/2026',
) );
$fail( is_int( $entry_id ) && $entry_id > 0, 'PGR12_ENTRY' );
$entry = GFAPI::get_entry( $entry_id );
foreach ( array( 'date_created' => '2026-03-20 21:30:00', 'date_updated' => '2026-03-22 09:00:00',
	'payment_date' => '2026-03-23 10:15:00', '2' => '03/20/2026', '4' => '03/23/2026' ) as $key => $value ) {
	$fail( $value === ( $entry[ $key ] ?? null ), 'PGR12_DISTINCT_PERSISTED_INPUTS' );
}
$before_form = GFAPI::get_form( $id );
$before_entry = $entry;
$fail( ( 'conditional' === $kind ? 'special' : 'ordinary' ) === $entry['1'], 'PGR12_PERSISTED_RECORD_SELECTOR' );
$captured = array();
if ( 'notification' === $kind ) {
	$fail( isset( $form['notifications']['pgr12notify'] ) && empty( $form['notifications']['pgr12notify']['isActive'] ), 'PGR12_NO_OUTBOUND_MAIL' );
	$abort = static function ( $email ) use ( &$captured ) {
		$captured[] = $email['message'] ?? '';
		$email['abort_email'] = true;
		return $email;
	};
	$block = static function () { return true; };
	$sync = static function () { return false; };
	add_filter( 'gform_pre_send_email', $abort, 1, 1 );
	add_filter( 'pre_wp_mail', $block, 1, 1 );
	add_filter( 'gform_is_asynchronous_notifications_enabled', $sync, 999, 1 );
	try {
		GFAPI::send_notification( $form['notifications']['pgr12notify'], $form, $entry );
	} finally {
		remove_filter( 'gform_pre_send_email', $abort, 1, 1 );
		remove_filter( 'pre_wp_mail', $block, 1, 1 );
		remove_filter( 'gform_is_asynchronous_notifications_enabled', $sync, 999, 1 );
	}
	$fail( 1 === count( $captured ), 'PGR12_NOTIFICATION_CAPTURE' );
	$output = $captured[0];
} else {
	$copy = $form;
	$output = GFFormDisplay::handle_confirmation( $copy, $entry, false );
	$expected_confirmation = 'conditional' === $kind ? 'pgr12conditional' : 'pgr12default';
	$fail( $expected_confirmation === ( $copy['confirmation']['id'] ?? null ), 'PGR12_NATIVE_CONFIRMATION_ID' );
}
$fail( is_string( $output ), 'PGR12_OUTPUT_TYPE' );
// Independent literal control: never save or replace the browser-tested body.
// Exercise the existing native replacement pipeline with the same persisted entry.
$manual = 'PGR12_' . strtoupper( $kind ) . '|{pgr_jdate_created}|{pgr_jdate_created_date}|{pgr_jdate_created_time}|'
	. '{pgr_jdate_updated}|{pgr_jdate_updated_date}|{pgr_jdate_updated_time}|'
	. '{pgr_jdate_payment}|{pgr_jdate_payment_date}|{pgr_jdate_payment_time}|'
	. '{pgr_jdate_today}|{pgr_jdate_today_date}|{pgr_jdate_today_time}|'
	. '{pgr_jdate_field_2}|{pgr_jdate_field_4}|{Probe name:1}|END';
$variant = getenv( 'PGR12_RENDER_VARIANT' );
if ( 0 === strpos( $variant, 'rich:' ) || 0 === strpos( $variant, 'native-rich:' ) ) {
	$native_rich = 0 === strpos( $variant, 'native-rich:' );
	$style       = substr( $variant, $native_rich ? 12 : 5 );
	$fail( in_array( $style, array( 'n', 'b', 'i', 'x' ), true ), 'PGR12_RICH_STYLE' );
	$literal = $native_rich ? '{Probe name:1}' : '{pgr_jdate_created}';
	if ( 'b' === $style || 'x' === $style ) {
		$literal = '<strong>' . $literal . '</strong>';
	}
	if ( 'i' === $style || 'x' === $style ) {
		$literal = '<em>' . $literal . '</em>';
	}
	$manual = '<p><strong>LEFT </strong>' . $literal . '<em> RIGHT</em></p><p>TAIL-' . $kind . '</p>';
}
$manual_output = GFCommon::replace_variables( $manual, $form, $entry );
$invalid = array_replace( $entry, array( 'date_updated' => '2026-02-30 12:00:00', '2' => '02/30/2026', 'payment_date' => null ) );
$manual_invalid = GFCommon::replace_variables( 'Invalid={pgr_jdate_updated}|Date={pgr_jdate_field_2}|Missing=[{pgr_jdate_payment}]', $form, $invalid );
$fail( $before_form === GFAPI::get_form( $id ) && $before_entry === GFAPI::get_entry( $entry_id ), 'PGR12_RENDER_MUTATION' );
echo wp_json_encode( array(
	'entry_id' => $entry_id, 'kind' => $kind, 'output' => $output,
	'form_id' => $id,
	'record_id' => 'notification' === $kind ? $form['notifications']['pgr12notify']['id'] : $form['confirmations'][ 'conditional' === $kind ? 'pgr12conditional' : 'pgr12default' ]['id'],
	'saved_sha256' => hash( 'sha256', 'notification' === $kind ? $form['notifications']['pgr12notify']['message'] : $form['confirmations'][ 'conditional' === $kind ? 'pgr12conditional' : 'pgr12default' ]['message'] ),
	'manual_output' => $manual_output, 'manual_invalid' => $manual_invalid,
	'aborted' => count( $captured ), 'unchanged' => true,
	'locale' => get_locale(), 'timezone' => wp_timezone_string(),
) );
