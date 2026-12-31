<?php

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;

final class G011JalaliMergeTagPickerTest extends TestCase {

	public function test_source_uses_capability_based_compatibility_without_exact_version_lock(): void {
		$source = file_get_contents( dirname( __DIR__ ) . '/includes/class-pgr-gf-explicit-jalali-merge-tags.php' );
		$this->assertIsString( $source );
		$this->assertStringNotContainsString( '3.1.1.1', $source );
		$this->assertDoesNotMatchRegularExpression( '/GFForms::\$version\s*===|===\s*GFForms::\$version/', $source );
		$this->assertStringContainsString( "add_action( 'admin_enqueue_scripts'", $source );
		$this->assertStringContainsString( 'gform_merge_tags', $source );
	}

	public function test_system_date_token_inventory_exposes_exact_twelve_tokens_with_distinct_persian_labels(): void {
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gf-explicit-jalali-merge-tags.php';

		$tags = PGR_GF_Explicit_Jalali_Merge_Tags::system_merge_tags();
		$this->assertCount( 12, $tags );

		$expected = array(
			array( '{pgr_jdate_created}', 'تاریخ و ساعت ثبت', 'datetime' ),
			array( '{pgr_jdate_created_date}', 'تاریخ ثبت', 'date' ),
			array( '{pgr_jdate_created_time}', 'ساعت ثبت', 'time' ),
			array( '{pgr_jdate_updated}', 'تاریخ و ساعت آخرین ویرایش', 'datetime' ),
			array( '{pgr_jdate_updated_date}', 'تاریخ آخرین ویرایش', 'date' ),
			array( '{pgr_jdate_updated_time}', 'ساعت آخرین ویرایش', 'time' ),
			array( '{pgr_jdate_payment}', 'تاریخ و ساعت پرداخت', 'datetime' ),
			array( '{pgr_jdate_payment_date}', 'تاریخ پرداخت', 'date' ),
			array( '{pgr_jdate_payment_time}', 'ساعت پرداخت', 'time' ),
			array( '{pgr_jdate_today}', 'تاریخ و ساعت فعلی', 'datetime' ),
			array( '{pgr_jdate_today_date}', 'تاریخ امروز', 'date' ),
			array( '{pgr_jdate_today_time}', 'ساعت فعلی', 'time' ),
		);

		$seen_tokens = array();
		$seen_labels = array();
		foreach ( $expected as $index => $item ) {
			$actual = $tags[ $index ];
			$this->assertSame( $item[0], $actual['tag'] );
			$this->assertSame( $item[1], $actual['label'] );
			$this->assertStringNotContainsString( ':', $actual['tag'] );
			$this->assertArrayNotHasKey( $actual['tag'], $seen_tokens );
			$this->assertArrayNotHasKey( $actual['label'], $seen_labels );
			$seen_tokens[ $actual['tag'] ]   = true;
			$seen_labels[ $actual['label'] ] = true;

			if ( 'datetime' === $item[2] ) {
				$this->assertStringStartsWith( 'تاریخ و ساعت ', $actual['label'] );
			} elseif ( 'date' === $item[2] ) {
				$this->assertStringStartsWith( 'تاریخ ', $actual['label'] );
				$this->assertStringNotContainsString( 'ساعت', $actual['label'] );
			} else {
				$this->assertStringStartsWith( 'ساعت ', $actual['label'] );
				$this->assertStringNotContainsString( 'تاریخ', $actual['label'] );
			}
		}
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_dynamic_date_field_eligibility_excludes_ineligible_and_malformed_fields_and_switches_forms(): void {
		$this->boot_picker_runtime_stubs();
		$this->enable_jalali_presentation_module();
		( new PGR_GF_Explicit_Jalali_Merge_Tags() )->hooks();

		$form_10_fields = array(
			$this->make_generic_field( 1, 'text', 'Probe name', 10 ),
			$this->make_date_field( 2, 'Visit', 'mdy', 10 ),
			$this->make_jalali_field( 3, 'Already Jalali', 10 ),
			$this->make_date_field( 4, 'Visit', 'ymd_dash', '10' ),
			$this->make_date_field( 5, 'Post Custom Date', 'mdy', 10, 'post_custom_field', 'date' ),
			$this->make_date_field( 6, "  <b>تاریخ</b>\n  مراجعه  ", '', 10 ),
			$this->make_date_field( 8, '   ', 'dmy', 10 ),
			$this->make_date_field( 9, 'Mutated InputType', 'mdy', 10, 'date', 'hidden' ),
			$this->make_date_subclass_field( 11, 'Custom Subclass Date', 10 ),
			(object) array( 'id' => 12, 'type' => 'date', 'label' => 'StdClass Date', 'formId' => 10 ),
			array( 'id' => 13, 'type' => 'date', 'label' => 'Array Date', 'formId' => 10 ),
			$this->make_date_field( 0, 'Zero ID', 'mdy', 10 ),
			$this->make_date_field( -2, 'Negative ID', 'mdy', 10 ),
			$this->make_date_field( '014', 'Leading Zero ID', 'mdy', 10 ),
			$this->make_date_field( '15abc', 'Malformed Suffix ID', 'mdy', 10 ),
			$this->make_date_field( true, 'Bool ID', 'mdy', 10 ),
			$this->make_date_field( 16.5, 'Float ID', 'mdy', 10 ),
			$this->make_date_field( null, 'Null ID', 'mdy', 10 ),
			$this->make_generic_field( 17, 'text', 'Duplicate ID Text', 10 ),
			$this->make_date_field( 17, 'Duplicate ID Date', 'mdy', 10 ),
			$this->make_date_field( 18, 'Duplicate Date A', 'mdy', 10 ),
			$this->make_date_field( 18, 'Duplicate Date B', 'mdy', 10 ),
			$this->make_date_field( 19, 'Stale Other Form Date', 'mdy', 20 ),
			$this->make_date_field( 21, array( 'non-scalar-label' ), 'mdy', 10 ),
			$this->make_date_field( 22, 'Bad DateFormat', array( 'mdy' ), 10 ),
			null,
			false,
			'broken-field-entry',
		);

		GFAPI::$forms = array(
			10 => array(
				'id'     => 10,
				'title'  => 'Primary Form',
				'fields' => $form_10_fields,
			),
			20 => array(
				'id'     => 20,
				'title'  => 'Secondary Form',
				'fields' => array(
					$this->make_generic_field( 1, 'text', 'Title', 20 ),
					$this->make_date_field( 7, 'تاریخ قرارداد', 'ymd_dash', 20 ),
				),
			),
			30 => array(
				'id'     => 30,
				'title'  => 'No Date Fields Form',
				'fields' => array(
					$this->make_generic_field( 1, 'text', 'Name', 30 ),
					$this->make_jalali_field( 2, 'Jalali Only', 30 ),
				),
			),
		);

		foreach ( array( 'notification_edit', 'confirmation' ) as $page ) {
			GFForms::$page = $page;

			// Form 10: 12 system tags + 4 genuine eligible Date fields (IDs 2, 4, 6, 8).
			$catalog_10 = $this->run_picker_and_extract_catalog( 10 );
			$this->assertSame( PGR_GF_Explicit_Jalali_Merge_Tags::PICKER_GROUP_LABEL, $catalog_10['label'] );
			$this->assertCount( 16, $catalog_10['tags'] );
			$this->assertSame(
				array(
					array( 'tag' => '{pgr_jdate_field_2}', 'label' => 'تاریخ جلالی فیلد «Visit» (شناسه 2)' ),
					array( 'tag' => '{pgr_jdate_field_4}', 'label' => 'تاریخ جلالی فیلد «Visit» (شناسه 4)' ),
					array( 'tag' => '{pgr_jdate_field_6}', 'label' => 'تاریخ جلالی فیلد «تاریخ مراجعه» (شناسه 6)' ),
					array( 'tag' => '{pgr_jdate_field_8}', 'label' => 'تاریخ جلالی فیلد «بدون عنوان» (شناسه 8)' ),
				),
				array_slice( $catalog_10['tags'], 12 )
			);

			// Form 20: switches dynamically with zero leakage from Form 10.
			$catalog_20 = $this->run_picker_and_extract_catalog( 20 );
			$this->assertCount( 13, $catalog_20['tags'] );
			$this->assertSame(
				array(
					array( 'tag' => '{pgr_jdate_field_7}', 'label' => 'تاریخ جلالی فیلد «تاریخ قرارداد» (شناسه 7)' ),
				),
				array_slice( $catalog_20['tags'], 12 )
			);

			// Form 30: no eligible Date fields -> exact 12 system tags only.
			$catalog_30 = $this->run_picker_and_extract_catalog( 30 );
			$this->assertCount( 12, $catalog_30['tags'] );

			// Switch back to Form 10 -> restores Form 10 Date fields cleanly.
			$catalog_10_again = $this->run_picker_and_extract_catalog( 10 );
			$this->assertSame( $catalog_10, $catalog_10_again );
		}
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_picker_tokens_render_equivalently_to_manual_tokens_in_notifications_and_text_confirmations(): void {
		$this->boot_picker_runtime_stubs();
		$this->enable_jalali_presentation_module();
		( new PGR_GF_Explicit_Jalali_Merge_Tags() )->hooks();

		$form = array(
			'id'            => 10,
			'title'         => 'Equivalence Form',
			'fields'        => array(
				$this->make_generic_field( 1, 'text', 'Probe name', 10 ),
				$this->make_date_field( 2, 'Visit', 'mdy', 10 ),
				$this->make_jalali_field( 3, 'Already Jalali', 10 ),
				$this->make_date_field( 4, 'Follow-up', 'ymd_dash', 10 ),
			),
			'notifications' => array(
				'n1' => array(
					'id'      => 'n1',
					'name'    => 'Admin Notification',
					'message' => '',
				),
			),
			'confirmations' => array(
				'c_default'     => array(
					'id'        => 'c_default',
					'type'      => 'message',
					'isDefault' => true,
					'message'   => '',
				),
				'c_conditional' => array(
					'id'               => 'c_conditional',
					'type'             => 'message',
					'isDefault'        => false,
					'message'          => '',
					'conditionalLogic' => array(
						'actionType' => 'show',
						'logicType'  => 'all',
						'rules'      => array(
							array( 'fieldId' => 1, 'operator' => 'is', 'value' => 'special' ),
						),
					),
				),
			),
		);
		GFAPI::$forms = array( 10 => $form );

		GFForms::$page = 'notification_edit';
		$notif_catalog = $this->run_picker_and_extract_catalog( 10 );
		GFForms::$page = 'confirmation';
		$conf_catalog  = $this->run_picker_and_extract_catalog( 10 );
		$this->assertSame( $notif_catalog, $conf_catalog );

		$picker_tokens = array_column( $notif_catalog['tags'], 'tag' );
		$manual_tokens = array(
			'{pgr_jdate_created}',
			'{pgr_jdate_created_date}',
			'{pgr_jdate_created_time}',
			'{pgr_jdate_updated}',
			'{pgr_jdate_updated_date}',
			'{pgr_jdate_updated_time}',
			'{pgr_jdate_payment}',
			'{pgr_jdate_payment_date}',
			'{pgr_jdate_payment_time}',
			'{pgr_jdate_today}',
			'{pgr_jdate_today_date}',
			'{pgr_jdate_today_time}',
			'{pgr_jdate_field_2}',
			'{pgr_jdate_field_4}',
		);
		$this->assertSame( $manual_tokens, $picker_tokens );

		$picker_template = 'PREFIX|' . implode( '|', $picker_tokens ) . '|Native={Probe name:1}|SUFFIX';
		$manual_template = 'PREFIX|' . implode( '|', $manual_tokens ) . '|Native={Probe name:1}|SUFFIX';
		$this->assertSame( $manual_template, $picker_template );

		$entry = array(
			'id'           => 55,
			'form_id'      => 10,
			'date_created' => '2026-03-20 21:30:00',
			'date_updated' => '2026-03-22 09:00:00',
			'payment_date' => '2026-03-23 10:15:00',
			'1'            => 'special',
			'2'            => '03/20/2026',
			'3'            => '1404-12-29',
			'4'            => '2026-03-23',
		);

		$GLOBALS['pgr_test_timezone'] = 'Asia/Tehran';
		$before_form                  = $form;
		$before_entry                 = $entry;

		foreach ( array( 'notification', 'default_confirmation', 'conditional_confirmation' ) as $context ) {
			$picker_msg = strtoupper( $context ) . '|' . $picker_template;
			$manual_msg = strtoupper( $context ) . '|' . $manual_template;

			$rendered_picker = apply_filters( 'gform_replace_merge_tags', $picker_msg, $form, $entry, false, false, false, 'html' );
			$rendered_manual = apply_filters( 'gform_replace_merge_tags', $manual_msg, $form, $entry, false, false, false, 'html' );

			$this->assertSame( $rendered_manual, $rendered_picker, $context );
			$this->assertStringContainsString( '|۱۴۰۵/۰۱/۰۱، ۰۱:۰۰|۱۴۰۵/۰۱/۰۱|۰۱:۰۰|', $rendered_picker );
			$this->assertStringContainsString( '|۱۴۰۵/۰۱/۰۲، ۱۲:۳۰|۱۴۰۵/۰۱/۰۲|۱۲:۳۰|', $rendered_picker );
			$this->assertStringContainsString( '|۱۴۰۵/۰۱/۰۳، ۱۳:۴۵|۱۴۰۵/۰۱/۰۳|۱۳:۴۵|', $rendered_picker );
			$this->assertStringContainsString( '|۱۴۰۴/۱۲/۲۹|۱۴۰۵/۰۱/۰۳|Native={Probe name:1}|SUFFIX', $rendered_picker );
			$this->assertStringNotContainsString( '{pgr_jdate_', $rendered_picker );
		}

		// Conditional confirmation metadata and entry remain untouched.
		$this->assertSame( $before_form, $form );
		$this->assertSame( $before_entry, $entry );
		$this->assertSame( 'special', $form['confirmations']['c_conditional']['conditionalLogic']['rules'][0]['value'] );

		// Escaped and URL-encoded paths match identically.
		$this->assertSame(
			apply_filters( 'gform_replace_merge_tags', '{pgr_jdate_field_2}', $form, $entry, true, false, false, 'url' ),
			rawurlencode( '۱۴۰۴/۱۲/۲۹' )
		);

		// Missing payment yields empty string; invalid dates stay literal.
		$edge_entry = array_replace(
			$entry,
			array(
				'payment_date' => null,
				'date_updated' => '2026-02-30 12:00:00',
				'2'            => '02/30/2026',
			)
		);
		$this->assertSame(
			'P=[]|U={pgr_jdate_updated}|F={pgr_jdate_field_2}|J={pgr_jdate_field_3}',
			apply_filters(
				'gform_replace_merge_tags',
				'P=[{pgr_jdate_payment}]|U={pgr_jdate_updated}|F={pgr_jdate_field_2}|J={pgr_jdate_field_3}',
				$form,
				$edge_entry,
				false,
				false,
				false,
				'html'
			)
		);

		// Non-fa_IR locale preserves literal tokens.
		$GLOBALS['pgr_test_site_locale'] = 'en_US';
		$this->assertSame(
			$picker_template,
			apply_filters( 'gform_replace_merge_tags', $picker_template, $form, $entry, false, false, false, 'html' )
		);
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_disabled_module_never_loads_or_hooks_picker_during_bootstrap(): void {
		eval( 'class GFForms { public static $version = "3.2.0"; }' );
		eval( 'class GF_Field { public $id = 1; public $type = ""; public $forceEnglish = true; public $displayOnly = false; }' );
		eval( 'class GF_Fields { public static $registered = array(); public static function register( $field ) { self::$registered[] = $field; } }' );

		$GLOBALS['pgr_test_options']['pgr_modules'] = array(
			'schema_version' => 1,
			'states'         => array(
				'jalali_presentation' => false,
			),
		);

		require dirname( __DIR__ ) . '/persian-gravityforms.php';
		do_action( 'gform_loaded' );

		$this->assertFalse( class_exists( 'PGR_GF_Explicit_Jalali_Merge_Tags', false ) );
		$this->assertArrayNotHasKey( 'gform_replace_merge_tags', $GLOBALS['pgr_test_filters'] );
		$picker_callbacks = array();
		foreach ( ( $GLOBALS['pgr_test_actions']['admin_enqueue_scripts'] ?? array() ) as $priority => $entries ) {
			foreach ( $entries as $entry ) {
				if ( array( 'PGR_GF_Explicit_Jalali_Merge_Tags', 'register_picker' ) === $entry[0] ) {
					$picker_callbacks[] = $priority;
				}
			}
		}
		$this->assertSame( array(), $picker_callbacks );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_negative_and_fallback_guards_retain_native_picker_without_errors(): void {
		$this->boot_picker_runtime_stubs();
		$this->enable_jalali_presentation_module();
		( new PGR_GF_Explicit_Jalali_Merge_Tags() )->hooks();

		GFAPI::$forms = array(
			10 => array(
				'id'     => 10,
				'title'  => 'Guard Form',
				'fields' => array(
					$this->make_date_field( 2, 'Visit </script><script>alert(1)</script> & "x" \'y\'', 'mdy', 10 ),
				),
			),
			11 => array(
				'id'     => 11,
				'title'  => 'Corrupt Fields Property',
				'fields' => 'not-an-array',
			),
			12 => array(
				'id'     => 999,
				'title'  => 'Mismatched Form ID',
				'fields' => array(),
			),
		);

		// Baseline positive control with XSS-hostile label verifies safe hex encoding.
		$script = $this->run_picker_and_get_inline_script( 10 );
		$this->assertStringNotContainsString( '</script>', $script );
		$this->assertStringNotContainsString( '<script>', $script );
		$catalog = $this->decode_catalog_from_inline_script( $script );
		$this->assertSame(
			'تاریخ جلالی فیلد «Visit alert(1) & "x" \'y\'» (شناسه 2)',
			$catalog['tags'][12]['label']
		);

		// Non-array fields metadata degrades cleanly to 12 system tags without fatal error.
		$corrupt_catalog = $this->run_picker_and_extract_catalog( 11 );
		$this->assertCount( 12, $corrupt_catalog['tags'] );

		// 1. Module disabled mid-request.
		$GLOBALS['pgr_test_options']['pgr_modules']['states']['jalali_presentation'] = false;
		$this->assertPickerDoesNotAttach( 10 );
		$GLOBALS['pgr_test_options']['pgr_modules']['states']['jalali_presentation'] = true;

		// 2. Unsupported site locales (even when admin user locale is fa_IR).
		$GLOBALS['pgr_test_locale'] = 'fa_IR';
		foreach ( array( 'en_US', 'ar', 'fa_AF', '' ) as $locale ) {
			$GLOBALS['pgr_test_site_locale'] = $locale;
			$this->assertPickerDoesNotAttach( 10 );
		}
		$GLOBALS['pgr_test_site_locale'] = 'fa_IR';

		// Mixed locale where site is fa_IR and admin user is en_US remains eligible
		// because G-011 rendering gates on site get_locale() === 'fa_IR'.
		$GLOBALS['pgr_test_locale'] = 'en_US';
		$this->assertCount( 13, $this->run_picker_and_extract_catalog( 10 )['tags'] );
		$GLOBALS['pgr_test_locale'] = 'fa_IR';

		// 3. Unsupported editor screens.
		foreach ( array( 'form_editor', 'notification_list', 'entry_detail', 'settings', '', null, array() ) as $bad_page ) {
			GFForms::$page = $bad_page;
			$this->assertPickerDoesNotAttach( 10 );
		}
		GFForms::$page = 'notification_edit';

		// 4. Unauthorized user or non-boolean capability return or exception.
		foreach ( array( false, '1', 1, null ) as $bad_cap ) {
			GFCommon::$can_edit = $bad_cap;
			$this->assertPickerDoesNotAttach( 10 );
		}
		GFCommon::$throw_on_cap = true;
		$this->assertPickerDoesNotAttach( 10 );
		GFCommon::$throw_on_cap = false;
		GFCommon::$can_edit     = true;

		// 5. Required admin script handle missing or only registered (not enqueued).
		$GLOBALS['pgr_test_script_states'] = array();
		$this->assertPickerDoesNotAttach( 10 );
		$GLOBALS['pgr_test_script_states']['gform_gravityforms_admin'] = array( 'registered' => true );
		$this->assertPickerDoesNotAttach( 10 );
		$GLOBALS['pgr_test_script_states']['gform_gravityforms_admin'] = array( 'enqueued' => true );

		// 6. Replacement filter unhooked -> rendering capability unavailable.
		remove_filter( 'gform_replace_merge_tags', array( 'PGR_GF_Explicit_Jalali_Merge_Tags', 'replace' ), 10 );
		$this->assertPickerDoesNotAttach( 10 );
		add_filter( 'gform_replace_merge_tags', array( 'PGR_GF_Explicit_Jalali_Merge_Tags', 'replace' ), 10, 7 );

		// 7. Missing or invalid form IDs.
		foreach ( array( null, '', '0', '-1', '010', '10abc', array( '10' ) ) as $bad_id ) {
			$GLOBALS['pgr_test_inline_scripts'] = array();
			$GLOBALS['pgr_test_inline_styles']  = array();
			if ( null === $bad_id ) {
				unset( $_GET['id'] );
			} else {
				$_GET['id'] = $bad_id;
			}
			PGR_GF_Explicit_Jalali_Merge_Tags::register_picker();
			$this->assertSame( array(), $GLOBALS['pgr_test_inline_scripts'] );
			$this->assertSame( array(), $GLOBALS['pgr_test_inline_styles'] );
		}

		// 8. Missing form, mismatched form ID, non-array return, or GFAPI exception.
		$this->assertPickerDoesNotAttach( 404 );
		$this->assertPickerDoesNotAttach( 12 );
		GFAPI::$raw_return = (object) array( 'id' => 10, 'fields' => array() );
		$this->assertPickerDoesNotAttach( 10 );
		GFAPI::$raw_return = null;
		GFAPI::$throw      = true;
		$this->assertPickerDoesNotAttach( 10 );
		GFAPI::$throw = false;
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_capability_based_compatibility_accepts_version_drift_and_rejects_broken_contracts(): void {
		$this->boot_picker_runtime_stubs();
		$this->enable_jalali_presentation_module();
		( new PGR_GF_Explicit_Jalali_Merge_Tags() )->hooks();

		GFAPI::$forms = array(
			10 => array(
				'id'     => 10,
				'title'  => 'Version Drift Form',
				'fields' => array(
					$this->make_date_field( 2, 'Visit', 'mdy', 10 ),
				),
			),
		);

		// Changing only the Gravity Forms version string never disables the picker.
		foreach ( array( '3.0', '3.0.1', '3.1.0', '3.1.1.1', '3.1.2', '3.2.0', '3.9.0-beta.1', '4.0.0' ) as $version ) {
			GFForms::$version = $version;
			foreach ( array( 'notification_edit', 'confirmation' ) as $page ) {
				GFForms::$page = $page;
				$catalog       = $this->run_picker_and_extract_catalog( 10 );
				$this->assertCount( 13, $catalog['tags'], "version={$version} page={$page}" );
				$this->assertSame( '{pgr_jdate_field_2}', $catalog['tags'][12]['tag'] );
			}
		}

		// Below-baseline or malformed version strings fail closed.
		foreach ( array( '2.9.9', '', '   ', true, 311, null, 'bad/version', '3.' . str_repeat( '1', 35 ) ) as $bad_version ) {
			GFForms::$version = $bad_version;
			$this->assertPickerDoesNotAttach( 10 );
		}
		GFForms::$version = '3.2.0';

		// Symbol-exists-but-incompatible-behavior: GFCommon::parse_date returns invalid shape.
		// Date-field tags must be withheld while 12 system-date tokens remain safe.
		GFCommon::$broken_parse_date = true;
		$degraded_catalog            = $this->run_picker_and_extract_catalog( 10 );
		$this->assertCount( 12, $degraded_catalog['tags'] );
		GFCommon::$broken_parse_date = false;
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_resolve_requested_form_id_prefers_rgget_when_available(): void {
		$this->boot_picker_runtime_stubs();
		$this->enable_jalali_presentation_module();
		( new PGR_GF_Explicit_Jalali_Merge_Tags() )->hooks();

		GFAPI::$forms = array(
			10 => array(
				'id'     => 10,
				'fields' => array(
					$this->make_date_field( 2, 'Visit', 'mdy', 10 ),
				),
			),
		);

		eval(
			'function rgget( $name, $array = null ) {'
			. ' unset( $array );'
			. ' return array_key_exists( $name, $GLOBALS["pgr_test_rgget"] ?? array() ) ? $GLOBALS["pgr_test_rgget"][ $name ] : "";'
			. '}'
		);

		// Valid rgget('id') succeeds even when $_GET['id'] is absent.
		unset( $_GET['id'] );
		$GLOBALS['pgr_test_rgget']          = array( 'id' => '10' );
		$GLOBALS['pgr_test_inline_scripts'] = array();
		$GLOBALS['pgr_test_inline_styles']  = array();
		PGR_GF_Explicit_Jalali_Merge_Tags::register_picker();
		$this->assertCount( 2, $GLOBALS['pgr_test_inline_scripts'] );
		$catalog = $this->decode_catalog_from_inline_script( $GLOBALS['pgr_test_inline_scripts'][0]['data'] );
		$this->assertCount( 13, $catalog['tags'] );

		// Missing or invalid rgget('id') fails closed even if $_GET['id'] were populated.
		$_GET['id'] = '10';
		foreach ( array( '', '0', '-5', '010', '10abc', array( '10' ), null ) as $bad_id ) {
			$GLOBALS['pgr_test_rgget']          = array( 'id' => $bad_id );
			$GLOBALS['pgr_test_inline_scripts'] = array();
			$GLOBALS['pgr_test_inline_styles']  = array();
			PGR_GF_Explicit_Jalali_Merge_Tags::register_picker();
			$this->assertSame( array(), $GLOBALS['pgr_test_inline_scripts'] );
			$this->assertSame( array(), $GLOBALS['pgr_test_inline_styles'] );
		}
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_scoped_rtl_style_attaches_only_when_picker_activates(): void {
		$this->boot_picker_runtime_stubs();
		$this->enable_jalali_presentation_module();
		( new PGR_GF_Explicit_Jalali_Merge_Tags() )->hooks();

		GFAPI::$forms = array(
			10 => array( 'id' => 10, 'fields' => array() ),
		);

		$GLOBALS['pgr_test_style_states'] = array(
			'gform_admin' => array( 'enqueued' => true ),
		);
		$this->run_picker_and_get_inline_script( 10 );
		$this->assertCount( 1, $GLOBALS['pgr_test_inline_styles'] );
		$this->assertSame( 'gform_admin', $GLOBALS['pgr_test_inline_styles'][0]['handle'] );
		$css = $GLOBALS['pgr_test_inline_styles'][0]['data'];
		$this->assertStringContainsString( '[data-js-input-id="_gform_setting_message"]', $css );
		$this->assertStringContainsString( '.gform-dropdown button[data-value^="{pgr_jdate_"]', $css );
		$this->assertStringContainsString( 'direction:rtl', $css );
		$this->assertStringNotContainsString( 'html', $css );

		// Plain button rule must not share a selector list with :has() so browsers without :has() still apply RTL.
		$blocks = array_filter( explode( '}', $css ) );
		$this->assertGreaterThanOrEqual( 2, count( $blocks ) );
		$plain_selector_found = false;
		foreach ( $blocks as $block ) {
			$selector = explode( '{', $block, 2 )[0];
			if ( false !== strpos( $selector, 'button[data-value^="{pgr_jdate_"]' ) && false === strpos( $selector, ':has(' ) ) {
				$plain_selector_found = true;
			}
		}
		$this->assertTrue( $plain_selector_found, 'Plain button RTL selector must be isolated from :has() rules.' );

		// Registered-only gform_admin must be skipped in favor of enqueued gform_settings.
		$GLOBALS['pgr_test_style_states'] = array(
			'gform_admin'    => array( 'registered' => true ),
			'gform_settings' => array( 'enqueued' => true ),
		);
		$this->run_picker_and_get_inline_script( 10 );
		$this->assertCount( 1, $GLOBALS['pgr_test_inline_styles'] );
		$this->assertSame( 'gform_settings', $GLOBALS['pgr_test_inline_styles'][0]['handle'] );

		// Registered-only gform_admin must also fall through to enqueued common.
		$GLOBALS['pgr_test_style_states'] = array(
			'gform_admin' => array( 'registered' => true ),
			'common'      => array( 'enqueued' => true ),
		);
		$this->run_picker_and_get_inline_script( 10 );
		$this->assertCount( 1, $GLOBALS['pgr_test_inline_styles'] );
		$this->assertSame( 'common', $GLOBALS['pgr_test_inline_styles'][0]['handle'] );

		// Registered-only handles across the board must not attach dead inline CSS.
		$GLOBALS['pgr_test_style_states'] = array(
			'gform_admin'    => array( 'registered' => true ),
			'gform_settings' => array( 'registered' => true ),
			'common'         => array( 'registered' => true ),
			'wp-admin'       => array( 'registered' => true ),
		);
		$this->run_picker_and_get_inline_script( 10 );
		$this->assertSame( array(), $GLOBALS['pgr_test_inline_styles'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_emitted_inline_script_passes_node_syntax_and_runtime_contract_and_js_suite(): void {
		$this->boot_picker_runtime_stubs();
		$this->enable_jalali_presentation_module();
		( new PGR_GF_Explicit_Jalali_Merge_Tags() )->hooks();

		GFAPI::$forms = array(
			10 => array(
				'id'     => 10,
				'fields' => array(
					$this->make_date_field( 2, 'Visit', 'mdy', 10 ),
				),
			),
		);

		$script       = $this->run_picker_and_get_inline_script( 10 );
		$retry_script = PGR_GF_Explicit_Jalali_Merge_Tags::PICKER_RETRY_SCRIPT;

		$temp_file = tempnam( sys_get_temp_dir(), 'pgr-g011-picker-' );
		$this->assertNotFalse( $temp_file );
		$js_file    = $temp_file . '.cjs';
		$retry_file = $temp_file . '-retry.cjs';
		$probe_file = $temp_file . '-probe.cjs';
		$output     = array();
		$status     = 0;

		try {
			$this->assertTrue( rename( $temp_file, $js_file ) );
			$this->assertNotFalse( file_put_contents( $js_file, $script ) );
			$this->assertNotFalse( file_put_contents( $retry_file, $retry_script ) );
			exec( 'node --check ' . escapeshellarg( $js_file ) . ' 2>&1', $output, $status );
			$this->assertSame( 0, $status, implode( "\n", $output ) );
			$retry_output = array();
			$retry_status = 0;
			exec( 'node --check ' . escapeshellarg( $retry_file ) . ' 2>&1', $retry_output, $retry_status );
			$this->assertSame( 0, $retry_status, implode( "\n", $retry_output ) );

			$runtime_probe = "const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');\n"
				. "const src=fs.readFileSync(process.argv[2],'utf8');\n"
				. "const retry=fs.readFileSync(process.argv[3],'utf8');\n"
				. "const makeGform=()=>{\n"
				. " const filters={};\n"
				. " return {\n"
				. "  addFilter(h,cb,p=10,t=''){filters[h]=filters[h]||[];filters[h].push({cb,p,t});},\n"
				. "  removeFilter(h,p,t){if(!filters[h])return;filters[h]=filters[h].filter(e=>!(e.p===p&&e.t===t));if(!filters[h].length)delete filters[h];},\n"
				. "  applyFilters(h,v,...a){return (filters[h]||[]).reduce((acc,e)=>e.cb(acc,...a),v);}\n"
				. " };\n"
				. "};\n"
				. "const ta={tagName:'TEXTAREA',value:'LEFT xx RIGHT',selectionStart:5,selectionEnd:7};\n"
				. "const doc={readyState:'complete',getElementById:id=>id==='_gform_setting_message'?ta:null};\n"
				. "const gform=makeGform();\n"
				. "vm.runInNewContext(src,{window:{gform},document:doc});\n"
				. "const out=gform.applyFilters('gform_merge_tags',{other:{label:'Other',tags:[{tag:'{ip}',label:'IP'}]}},'_gform_setting_message');\n"
				. "assert.equal(out.pgr_jalali_dates.tags.length,13);\n"
				. "const token=out.pgr_jalali_dates.tags[12].tag;\n"
				. "assert.equal(token,'{pgr_jdate_field_2}');\n"
				. "ta.value=ta.value.slice(0,ta.selectionStart)+token+ta.value.slice(ta.selectionEnd);\n"
				. "assert.equal(ta.value,'LEFT {pgr_jdate_field_2} RIGHT');\n"
				. "const deferredWin={};\n"
				. "vm.runInNewContext(src,{window:deferredWin,document:doc});\n"
				. "assert.equal(typeof deferredWin.__pgr_jdate_picker_retry,'function');\n"
				. "deferredWin.gform=makeGform();\n"
				. "vm.runInNewContext(retry,{window:deferredWin,document:doc});\n"
				. "assert.equal(deferredWin.__pgr_jdate_picker_retry,null);\n"
				. "const deferredOut=deferredWin.gform.applyFilters('gform_merge_tags',{other:{label:'Other',tags:[{tag:'{ip}',label:'IP'}]}},'_gform_setting_message');\n"
				. "assert.equal(deferredOut.pgr_jalali_dates.tags.length,13);\n";

			$this->assertNotFalse( file_put_contents( $probe_file, $runtime_probe ) );
			$probe_output = array();
			$probe_status = 0;
			exec(
				'node ' . escapeshellarg( $probe_file ) . ' ' . escapeshellarg( $js_file ) . ' ' . escapeshellarg( $retry_file ) . ' 2>&1',
				$probe_output,
				$probe_status
			);
			$this->assertSame( 0, $probe_status, implode( "\n", $probe_output ) );
		} finally {
			if ( is_file( $temp_file ) ) {
				unlink( $temp_file );
			}
			if ( is_file( $js_file ) ) {
				unlink( $js_file );
			}
			if ( is_file( $retry_file ) ) {
				unlink( $retry_file );
			}
			if ( is_file( $probe_file ) ) {
				unlink( $probe_file );
			}
		}

		$suite_output = array();
		$suite_status = 0;
		$suite_path   = dirname( __DIR__ ) . '/tests/js/g011-jalali-merge-tag-picker.test.js';
		exec( 'node --test ' . escapeshellarg( $suite_path ) . ' 2>&1', $suite_output, $suite_status );
		$this->assertSame( 0, $suite_status, implode( "\n", $suite_output ) );
	}

	private function boot_picker_runtime_stubs(): void {
		require_once dirname( __DIR__ ) . '/includes/class-pgr-module-registry.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gregorian-jalali-converter.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-jalali-presentation.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gf-explicit-jalali-merge-tags.php';

		eval(
			'class GFForms {'
			. ' public static $version = "3.2.0";'
			. ' public static $page = "notification_edit";'
			. ' public static function get_page() { return self::$page; }'
			. '}'
		);
		eval(
			'class GFCommon {'
			. ' public static $can_edit = true;'
			. ' public static $throw_on_cap = false;'
			. ' public static $broken_parse_date = false;'
			. ' public static function current_user_can_any( $caps ) {'
			. '  if ( self::$throw_on_cap ) { throw new RuntimeException( "cap failure" ); }'
			. '  return "gravityforms_edit_forms" === $caps ? self::$can_edit : false;'
			. ' }'
			. ' public static function parse_date( $date, $format = "mdy" ) {'
			. '  if ( self::$broken_parse_date ) { return array( "y" => 2026 ); }'
			. '  if ( ! is_string( $date ) ) { return array(); }'
			. '  if ( "ymd_dash" === $format && preg_match( "/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/", $date, $m ) ) {'
			. '   return array( "year" => $m[1], "month" => $m[2], "day" => $m[3] );'
			. '  }'
			. '  if ( ( "" === $format || "mdy" === $format ) && preg_match( "/^([0-9]{2})\/([0-9]{2})\/([0-9]{4})$/", $date, $m ) ) {'
			. '   return array( "year" => $m[3], "month" => $m[1], "day" => $m[2] );'
			. '  }'
			. '  if ( "dmy" === $format && preg_match( "/^([0-9]{2})\/([0-9]{2})\/([0-9]{4})$/", $date, $m ) ) {'
			. '   return array( "year" => $m[3], "month" => $m[2], "day" => $m[1] );'
			. '  }'
			. '  return array();'
			. ' }'
			. '}'
		);
		eval(
			'class GFAPI {'
			. ' public static $forms = array();'
			. ' public static $raw_return = null;'
			. ' public static $throw = false;'
			. ' public static function get_form( $id ) {'
			. '  if ( self::$throw ) { throw new RuntimeException( "GFAPI failure" ); }'
			. '  if ( null !== self::$raw_return ) { return self::$raw_return; }'
			. '  return self::$forms[ (int) $id ] ?? false;'
			. ' }'
			. '}'
		);
		eval(
			'class GF_Field {'
			. ' public $id = 0;'
			. ' public $type = "";'
			. ' public $label = "";'
			. ' public $formId = 0;'
			. ' public $inputType = "";'
			. '}'
		);
		eval(
			'class GF_Field_Date extends GF_Field {'
			. ' public $type = "date";'
			. ' public $dateFormat = "mdy";'
			. '}'
		);
		eval( 'class PGR_Test_Custom_Date_Subclass extends GF_Field_Date {}' );
		eval(
			'class PGR_GF_Field_Jalali_Date extends GF_Field {'
			. ' public $type = "pgr_jalali_date";'
			. '}'
		);
	}

	private function enable_jalali_presentation_module(): void {
		$GLOBALS['pgr_test_site_locale'] = 'fa_IR';
		$GLOBALS['pgr_test_locale']      = 'fa_IR';
		$GLOBALS['pgr_test_timezone']    = 'Asia/Tehran';
		$GLOBALS['pgr_test_options']     = array(
			'pgr_modules' => array(
				'schema_version' => 1,
				'states'         => array(
					'jalali_presentation' => true,
				),
			),
		);
		$GLOBALS['pgr_test_script_states'] = array(
			'gform_gravityforms_admin' => array( 'enqueued' => true ),
		);
		$GLOBALS['pgr_test_style_states'] = array(
			'gform_admin' => array( 'enqueued' => true ),
		);
	}

	private function make_generic_field( $id, string $type, string $label, $form_id ): object {
		$field         = new GF_Field();
		$field->id     = $id;
		$field->type   = $type;
		$field->label  = $label;
		$field->formId = $form_id;
		return $field;
	}

	private function make_jalali_field( $id, string $label, $form_id ): object {
		$field         = new PGR_GF_Field_Jalali_Date();
		$field->id     = $id;
		$field->label  = $label;
		$field->formId = $form_id;
		return $field;
	}

	private function make_date_field(
		$id,
		$label,
		$date_format,
		$form_id,
		string $type = 'date',
		string $input_type = ''
	): object {
		$field             = new GF_Field_Date();
		$field->id         = $id;
		$field->type       = $type;
		$field->label      = $label;
		$field->dateFormat = $date_format;
		$field->formId     = $form_id;
		$field->inputType  = $input_type;
		return $field;
	}

	private function make_date_subclass_field( $id, string $label, $form_id ): object {
		$field         = new PGR_Test_Custom_Date_Subclass();
		$field->id     = $id;
		$field->type   = 'date';
		$field->label  = $label;
		$field->formId = $form_id;
		return $field;
	}

	private function run_picker_and_get_inline_script( int $form_id ): string {
		$GLOBALS['pgr_test_inline_scripts'] = array();
		$GLOBALS['pgr_test_inline_styles']  = array();
		$_GET['id']                         = (string) $form_id;

		PGR_GF_Explicit_Jalali_Merge_Tags::register_picker();

		$this->assertCount( 2, $GLOBALS['pgr_test_inline_scripts'] );
		$this->assertSame( 'gform_gravityforms_admin', $GLOBALS['pgr_test_inline_scripts'][0]['handle'] );
		$this->assertSame( 'before', $GLOBALS['pgr_test_inline_scripts'][0]['position'] );
		$this->assertSame( 'gform_gravityforms_admin', $GLOBALS['pgr_test_inline_scripts'][1]['handle'] );
		$this->assertSame( 'after', $GLOBALS['pgr_test_inline_scripts'][1]['position'] );
		$this->assertSame( PGR_GF_Explicit_Jalali_Merge_Tags::PICKER_RETRY_SCRIPT, $GLOBALS['pgr_test_inline_scripts'][1]['data'] );
		return $GLOBALS['pgr_test_inline_scripts'][0]['data'];
	}

	private function run_picker_and_extract_catalog( int $form_id ): array {
		return $this->decode_catalog_from_inline_script( $this->run_picker_and_get_inline_script( $form_id ) );
	}

	private function decode_catalog_from_inline_script( string $script ): array {
		$matches = array();
		$this->assertSame(
			1,
			preg_match( '/\}\)\(window,document,(\{[\s\S]*\})\);$/', $script, $matches ),
			'Inline script must pass encoded JSON catalog to IIFE.'
		);
		$decoded = json_decode( $matches[1], true, 512, JSON_THROW_ON_ERROR );
		$this->assertIsArray( $decoded );
		return $decoded;
	}

	private function assertPickerDoesNotAttach( int $form_id ): void {
		$GLOBALS['pgr_test_inline_scripts'] = array();
		$GLOBALS['pgr_test_inline_styles']  = array();
		$_GET['id']                         = (string) $form_id;

		PGR_GF_Explicit_Jalali_Merge_Tags::register_picker();

		$this->assertSame( array(), $GLOBALS['pgr_test_inline_scripts'] );
		$this->assertSame( array(), $GLOBALS['pgr_test_inline_styles'] );
	}
}
