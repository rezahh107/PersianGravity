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
if ( 'setup' === $mode ) {
	$fail( 'fa_IR' === get_locale() && PGR_Module_Registry::is_enabled( 'jalali_presentation' ), 'PGR12_LOCALE_MODULE' );
	$fields = array(
		array( 'id' => 1, 'type' => 'text', 'label' => 'Probe name' ),
		array( 'id' => 2, 'type' => 'date', 'label' => 'Visit', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
		array( 'id' => 3, 'type' => 'pgr_jalali_date', 'label' => 'Already Jalali' ),
		array( 'id' => 4, 'type' => 'date', 'label' => 'Visit', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
	);
	$id = GFAPI::add_form( array( 'title' => 'PGR12 synthetic picker', 'fields' => $fields ) );
	$fail( is_int( $id ) && $id > 0, 'PGR12_FORM' );
	$other = GFAPI::add_form( array( 'title' => 'PGR12 synthetic other form', 'fields' => array(
		array( 'id' => 1, 'type' => 'text', 'label' => 'Probe name' ),
		array( 'id' => 7, 'type' => 'date', 'label' => 'Other visit', 'dateType' => 'datepicker', 'dateFormat' => 'mdy' ),
	) ) );
	$fail( is_int( $other ) && $other > 0, 'PGR12_OTHER_FORM' );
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
			'post_title' => 'PGR12 synthetic ' . $kind, 'post_status' => 'publish', 'post_type' => 'page',
			'post_content' => '[gravityform id="' . $id . '" title="false" description="false" ajax="' . $ajax . '"]',
		) );
		$fail( is_int( $page_id ) && $page_id > 0, 'PGR12_PAGE' );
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
if ( 'read' === $mode ) {
	echo wp_json_encode( array(
		'id' => (int) $form['id'],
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
// Distinct fixed UTC sources and Gregorian field values. These are input fixtures,
// not values derived from the picker or the production date converter.
$entry_id = GFAPI::add_entry( array(
	'form_id' => $id, 'status' => 'active',
	'date_created' => '2026-03-20 21:30:00',
	'date_updated' => '2026-03-22 09:00:00',
	'payment_date' => '2026-03-23 10:15:00',
	'1' => 'ordinary', '2' => '03/20/2026', '4' => '03/23/2026',
) );
$fail( is_int( $entry_id ) && $entry_id > 0, 'PGR12_ENTRY' );
$entry = GFAPI::get_entry( $entry_id );
foreach ( array( 'date_created' => '2026-03-20 21:30:00', 'date_updated' => '2026-03-22 09:00:00',
	'payment_date' => '2026-03-23 10:15:00', '2' => '03/20/2026', '4' => '03/23/2026' ) as $key => $value ) {
	$fail( $value === ( $entry[ $key ] ?? null ), 'PGR12_DISTINCT_PERSISTED_INPUTS' );
}
$before_form = GFAPI::get_form( $id );
$before_entry = $entry;
$copy = $form;
$default = GFFormDisplay::handle_confirmation( $copy, $entry, false );
// Native confirmation selection on the same saved form; browser submissions
// separately exercise conditional selection using an actual persisted new entry.
$entry_variant = $entry;
$entry_variant['1'] = 'special';
$copy = $form;
$conditional = GFFormDisplay::handle_confirmation( $copy, $entry_variant, false );
$captured = array();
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
	remove_filter( 'gform_pre_send_email', $abort, 1 );
	remove_filter( 'pre_wp_mail', $block, 1 );
	remove_filter( 'gform_is_asynchronous_notifications_enabled', $sync, 999 );
}
$fail( 1 === count( $captured ), 'PGR12_NOTIFICATION_CAPTURE' );
$fail( $before_form === GFAPI::get_form( $id ) && $before_entry === GFAPI::get_entry( $entry_id ), 'PGR12_RENDER_MUTATION' );
echo wp_json_encode( array(
	'entry_id' => $entry_id, 'default' => $default, 'conditional' => $conditional,
	'notification' => $captured[0], 'aborted' => 1, 'unchanged' => true,
	'locale' => get_locale(), 'timezone' => wp_timezone_string(),
) );
