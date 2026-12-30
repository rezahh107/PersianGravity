<?php

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;

if ( ! function_exists( 'add_filter' ) ) {
	function add_filter() {}
}
if ( ! class_exists( 'GFCommon', false ) ) {
	final class GFCommon {
		public static function get_default_date_format() {
			return array_key_exists( 'pgr_test_default_date_format', $GLOBALS )
				? $GLOBALS['pgr_test_default_date_format']
				: 'F j, Y';
		}
	}
}

final class G008GravityFlowEntryDetailFailClosedTest extends TestCase {

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_version_only_drift_with_intact_contract_remains_active_and_records_diagnostics(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', dirname( __DIR__ ) . '/' );
		}
		define( 'PGR_PATH', dirname( __DIR__ ) . '/' );
		define( 'GRAVITY_FLOW_VERSION', '3.2.0' );
		define( 'GRAVITY_FLOW_PLUGIN_BASENAME', 'gravityflow/gravityflow.php' );

		require_once dirname( __DIR__ ) . '/includes/class-pgr-gregorian-jalali-converter.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-jalali-presentation.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-flow-compatibility-diagnostics.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-flow-entry-detail-jalali-presentation-adapter.php';

		$adapter = new PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter();
		$format  = $adapter->filter_entry_detail_date_format( '' );

		$this->assertSame( '\\P\\G\\R\\J\\A\\L\\A\\L\\I\\E\\N\\T\\R\\Y\\D\\E\\T\\A\\I\\L\\:F j, Y', $format );

		for ( $index = 0; $index < 4; ++$index ) {
			$this->assertSame(
				'۱۴۰۹/۰۱/۰۱',
				$adapter->filter_marked_date(
					'PGRJALALIENTRYDETAIL:March 21, 2030',
					$format,
					gmmktime( 0, 3 + $index, 0, 3, 21, 2030 ),
					true
				),
				'attempt ' . $index
			);
		}

		$adapter->finalize_date_family_diagnostics( array(), array(), null );
		$snapshot = PGR_Gravity_Flow_Compatibility_Diagnostics::request_snapshot();
		foreach (
			array(
				'gravityflow.entry-detail.submitted',
				'gravityflow.entry-detail.last-updated',
				'gravityflow.entry-detail.due-date',
				'gravityflow.entry-detail.expiration',
			) as $capability_id
		) {
			$this->assertArrayHasKey( $capability_id, $snapshot );
			$this->assertSame( 'AVAILABLE', $snapshot[ $capability_id ]['state'], $capability_id );
			$this->assertSame( 'PGR-GFLOW-CONTRACT-SATISFIED', $snapshot[ $capability_id ]['reason_id'], $capability_id );
			$this->assertSame( '3.2.0', $snapshot[ $capability_id ]['host_version'], $capability_id );
		}
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_contract_violation_with_valid_version_and_host_identity_fails_safe_to_native_and_isolates_siblings(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', dirname( __DIR__ ) . '/' );
		}
		define( 'PGR_PATH', dirname( __DIR__ ) . '/' );
		define( 'GRAVITY_FLOW_VERSION', '3.2.0' );
		define( 'GRAVITY_FLOW_PLUGIN_BASENAME', 'gravityflow/gravityflow.php' );
		$GLOBALS['pgr_test_timezone'] = 'Asia/Tehran';

		require_once dirname( __DIR__ ) . '/includes/class-pgr-gregorian-jalali-converter.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-jalali-presentation.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-flow-compatibility-diagnostics.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-flow-entry-detail-jalali-presentation-adapter.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-flow-inbox-jalali-presentation-adapter.php';

		$adapter = new PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter();
		$format  = $adapter->filter_entry_detail_date_format( '' );

		$this->assertSame( 'Y-m-d', $adapter->filter_entry_detail_date_format( 'Y-m-d' ) );
		$this->assertSame(
			'March 21, 2030',
			$adapter->filter_marked_date(
				'PGRJALALIENTRYDETAIL:March 21, 2030',
				$format,
				gmmktime( 0, 3, 0, 3, 21, 2030 ),
				true
			)
		);

		$rearmed = $adapter->filter_entry_detail_date_format( '' );
		for ( $index = 0; $index < 4; ++$index ) {
			$this->assertSame(
				'March 21, 2030',
				$adapter->filter_marked_date(
					'PGRJALALIENTRYDETAIL:March 21, 2030',
					$rearmed,
					gmmktime( 0, 3 + $index, 0, 3, 21, 2030 ),
					false
				),
				'non-gmt contract violation ' . $index
			);
		}

		$adapter->finalize_date_family_diagnostics( array(), array(), null );
		$snapshot = PGR_Gravity_Flow_Compatibility_Diagnostics::request_snapshot();
		$this->assertSame( 'DEGRADED', $snapshot['gravityflow.entry-detail.submitted']['state'] );
		$this->assertSame( 'PGR-GFLOW-SOURCE-INVALID', $snapshot['gravityflow.entry-detail.submitted']['reason_id'] );

		$inbox = new PGR_Gravity_Flow_Inbox_Jalali_Presentation_Adapter();
		$this->assertSame(
			'۱۴۰۵/۰۱/۰۱، ۰۱:۴۵',
			$inbox->filter_inbox_value(
				'native created',
				1,
				'date_created_human_readable',
				array(
					'id'           => 9,
					'form_id'      => 1,
					'date_created' => '2026-03-20 22:15:00',
				)
			)
		);
		$snapshot = PGR_Gravity_Flow_Compatibility_Diagnostics::request_snapshot();
		$this->assertSame( 'AVAILABLE', $snapshot['gravityflow.inbox.date-created']['state'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_entry_detail_adapter_remains_default_off_without_explicit_jalali_presentation_config_even_on_new_version(): void {
		define( 'GRAVITY_FLOW_VERSION', '3.2.0' );
		define( 'GRAVITY_FLOW_PLUGIN_BASENAME', 'gravityflow/gravityflow.php' );

		eval( 'class GFForms { public static $version = "3.1.0"; }' );
		eval( 'class GF_Field { public $id = 1; public $type = ""; public $forceEnglish = true; public $displayOnly = false; }' );
		eval( 'class GF_Fields { public static $registered = array(); public static function register( $field ) { self::$registered[] = $field; } }' );

		$GLOBALS['pgr_test_options']['pgr_modules'] = array(
			'schema_version' => 1,
			'states'         => array(
				'jalali_presentation' => 'invalid-non-bool',
			),
		);

		require dirname( __DIR__ ) . '/persian-gravityforms.php';
		do_action( 'gform_loaded' );

		$this->assertFalse( class_exists( 'PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter', false ) );
		$this->assertArrayNotHasKey( 'gravityflow_date_format_entry_detail', $GLOBALS['pgr_test_filters'] );
		$this->assertArrayNotHasKey( 'gravityflow_below_workflow_info_entry_detail', $GLOBALS['pgr_test_actions'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_gravity_flow_plugin_identity_drift_never_arms_marker_format(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', dirname( __DIR__ ) . '/' );
		}
		define( 'PGR_PATH', dirname( __DIR__ ) . '/' );
		define( 'GRAVITY_FLOW_VERSION', '3.1.0' );
		define( 'GRAVITY_FLOW_PLUGIN_BASENAME', 'gravityflow-next/gravityflow.php' );

		require_once dirname( __DIR__ ) . '/includes/class-pgr-gregorian-jalali-converter.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-jalali-presentation.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-flow-entry-detail-jalali-presentation-adapter.php';

		$adapter = new PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter();
		$this->assertSame( '', $adapter->filter_entry_detail_date_format( '' ) );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_malformed_host_version_observation_never_arms_marker_format(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', dirname( __DIR__ ) . '/' );
		}
		define( 'PGR_PATH', dirname( __DIR__ ) . '/' );
		define( 'GRAVITY_FLOW_VERSION', 'not a version' );
		define( 'GRAVITY_FLOW_PLUGIN_BASENAME', 'gravityflow/gravityflow.php' );

		require_once dirname( __DIR__ ) . '/includes/class-pgr-gregorian-jalali-converter.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-jalali-presentation.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-flow-entry-detail-jalali-presentation-adapter.php';

		$adapter = new PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter();
		$this->assertSame( '', $adapter->filter_entry_detail_date_format( '' ) );
	}
	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_boolean_host_version_observation_is_rejected_without_string_cast(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', dirname( __DIR__ ) . '/' );
		}
		define( 'PGR_PATH', dirname( __DIR__ ) . '/' );
		define( 'GRAVITY_FLOW_VERSION', true );
		define( 'GRAVITY_FLOW_PLUGIN_BASENAME', 'gravityflow/gravityflow.php' );

		require_once dirname( __DIR__ ) . '/includes/class-pgr-gregorian-jalali-converter.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-jalali-presentation.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-flow-entry-detail-jalali-presentation-adapter.php';

		$adapter = new PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter();
		$this->assertSame( '', $adapter->filter_entry_detail_date_format( '' ) );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_integer_host_version_observation_is_rejected_without_string_cast(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', dirname( __DIR__ ) . '/' );
		}
		define( 'PGR_PATH', dirname( __DIR__ ) . '/' );
		define( 'GRAVITY_FLOW_VERSION', 320 );
		define( 'GRAVITY_FLOW_PLUGIN_BASENAME', 'gravityflow/gravityflow.php' );

		require_once dirname( __DIR__ ) . '/includes/class-pgr-gregorian-jalali-converter.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-jalali-presentation.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-flow-entry-detail-jalali-presentation-adapter.php';

		$adapter = new PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter();
		$this->assertSame( '', $adapter->filter_entry_detail_date_format( '' ) );
	}

}
