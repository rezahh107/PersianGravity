<?php
/**
 * U-09 / PGR-13: Integrated four-state RTL x GPP matrix tests.
 *
 * Covers (G-014 RTL: OFF / ON) x (GPP: absent / present valid, invalid, error)
 * on both the recorded Gravity Flow 3.1.0 evidence baseline and an untested
 * host version (3.2.0), verifying DEFAULT OFF, explicit enableRtl ownership,
 * producer-contract fail-safe fallback, read-only GPP reporting, and admin UI.
 *
 * @package PersianGravityForms
 */

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;

final class PGR_G014_Matrix_Task_Double {
	public function get_unique_grid_id_from_args( $args ) {
		if ( ! empty( $GLOBALS['pgr_g014_matrix_throw_producer'] ) ) {
			throw new \RuntimeException( 'Simulated producer failure' );
		}
		return $GLOBALS['pgr_g014_matrix_produced_ids'][ $args['fixture'] ?? '' ] ?? '';
	}
}

final class PGR_G014_Matrix_Container_Double {
	public function get( $key ) {
		return new PGR_G014_Matrix_Task_Double();
	}
}

final class PGR_G014_Matrix_Flow_Double {
	public static function get_instance() {
		return new self();
	}

	public function container() {
		return new PGR_G014_Matrix_Container_Double();
	}
}

final class PGR_G014_Matrix_Provider_Double {
	public const TASK_MODEL = 'inbox.task';
}

final class G014RTLGPPFourStateMatrixTest extends TestCase {
	private const UPDATED_ADMISSION_COPY = 'Only the canonical Gravity Flow host with a valid runtime contract is admitted. ON does not prove GPP compatibility.';
	private const HISTORICAL_EVIDENCE_COPY = 'Historical Grid evidence is from WordPress 6.8.3, Gravity Forms 3.1.1.1, Gravity Flow 3.1.0, PGR PR #114 (311c2f5d), GPP PR #174 (c8cf9fd), Chromium 140.0.7339.16, run 42469384530.';

	private function boot_host( string $version, bool $register_producer = true ): void {
		require_once dirname( __DIR__ ) . '/includes/pgr-gravity-flow-inbox-rtl-status.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-flow-inbox-rtl.php';
		require_once dirname( __DIR__ ) . '/admin/class-pgr-admin.php';

		define( 'GRAVITY_FLOW_VERSION', $version );
		define( 'GRAVITY_FLOW_PLUGIN_BASENAME', 'gravityflow/gravityflow.php' );

		if ( $register_producer ) {
			class_alias( PGR_G014_Matrix_Flow_Double::class, 'Gravity_Flow' );
			class_alias( PGR_G014_Matrix_Provider_Double::class, 'Gravity_Flow\\Gravity_Flow\\Inbox\\Inbox_Service_Provider' );
		}

		$GLOBALS['pgr_test_fired_actions']['plugins_loaded'] = 1;
		$GLOBALS['pgr_test_fired_actions']['init']           = 1;
		$GLOBALS['pgr_test_site_locale']                     = 'fa_IR';
		$GLOBALS['pgr_test_locale']                          = 'fa_IR';
		$GLOBALS['pgr_test_is_rtl']                          = true;
		$GLOBALS['pgr_test_can_manage_options']              = true;
		$GLOBALS['pgr_g014_matrix_throw_producer']           = false;
		$GLOBALS['pgr_g014_matrix_produced_ids']             = array(
			'inbox-auto'     => 'user_id_1_inbox_default_admin_1111aaaa',
			'inbox-explicit' => 'user_id_1_inbox_default_admin_2222bbbb',
		);
	}

	private function register_gpp_stub(): void {
		if ( ! function_exists( 'gpp_gravity_flow_inbox_axis_status' ) ) {
			function gpp_gravity_flow_inbox_axis_status() {
				if ( ! empty( $GLOBALS['pgr_test_gpp_throws'] ) ) {
					throw new \RuntimeException( 'Simulated GPP interface exception' );
				}
				return $GLOBALS['pgr_test_gpp_response'] ?? null;
			}
		}
	}

	private function set_valid_gpp( string $mode ): void {
		$GLOBALS['pgr_test_gpp_throws']   = false;
		$GLOBALS['pgr_test_gpp_response'] = array(
			'api_version' => 1,
			'capability'  => 'supported',
			'requested'   => $mode,
			'effective'   => $mode,
			'scope'       => 'gravity_flow.inbox_1',
			'grid_mode'   => 'not_observed',
		);
	}

	private function sample_config(): array {
		$grid = static function ( string $fixture, array $extra = array() ): array {
			return array(
				'current_user_token' => '',
				'grid_options'       => array_merge(
					array(
						'columnDefs'         => array( array( 'field' => 'id' ) ),
						'rowData'            => array(),
						'pagination'         => true,
						'paginationPageSize' => 20,
						'searchArgs'         => array( 'fixture' => $fixture ),
					),
					$extra
				),
			);
		};

		return array(
			'meta'  => array( 'preserved' => true ),
			'grids' => array(
				'user_id_1_inbox_default_admin_1111aaaa' => $grid( 'inbox-auto' ),
				'user_id_1_inbox_default_admin_2222bbbb' => $grid( 'inbox-explicit', array( 'enableRtl' => false ) ),
				'unrelated_non_producer_grid'            => $grid( 'inbox-auto' ),
				'incompatible_grid_shape'                => array(
					'grid_options' => array( 'searchArgs' => array( 'fixture' => 'inbox-auto' ) ),
				),
			),
		);
	}

	private function render_admin_html(): string {
		$admin = new PGR_Admin();
		ob_start();
		$admin->render_gravity_flow_inbox_rtl();
		return (string) ob_get_clean();
	}

	private function assert_admin_copy_and_contract( string $html, string $compatibility, string $problem ): void {
		$this->assertStringContainsString( self::UPDATED_ADMISSION_COPY, $html );
		$this->assertStringContainsString( self::HISTORICAL_EVIDENCE_COPY, $html );
		$this->assertStringNotContainsString( 'Only the identified Gravity Flow 3.1.0 host is admitted.', $html );
		$this->assertStringContainsString( 'data-pgr-gpp-compatibility="' . $compatibility . '"', $html );
		$this->assertStringContainsString( 'data-pgr-gpp-problem="' . $problem . '"', $html );
		$this->assertStringContainsString( 'not_observed', $html );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_state_1_rtl_off_gpp_absent_on_310_and_default_off(): void {
		$this->boot_host( '3.1.0' );
		$this->assertFalse( function_exists( 'gpp_gravity_flow_inbox_axis_status' ) );

		$config  = $this->sample_config();
		$before  = $GLOBALS['pgr_test_options'];
		$adapter = new PGR_Gravity_Flow_Inbox_RTL();
		$adapter->hooks();

		$this->assertFalse( PGR_Gravity_Flow_Inbox_RTL::is_enabled() );
		$this->assertArrayNotHasKey( 'gravityflow_js_config_shared', $GLOBALS['pgr_test_filters'] );
		$this->assertSame( $config, $adapter->inbox_grid_config( $config ) );

		$status = pgr_gravity_flow_inbox_rtl_status();
		$this->assertSame(
			array(
				'api_version' => 1,
				'capability'  => 'supported',
				'requested'   => 'off',
				'host'        => 'admitted',
				'request_rtl' => true,
				'grid_mode'   => 'not_observed',
			),
			$status
		);

		$facts = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'absent', $facts['gpp']['interface'] );
		$this->assertSame( 'none', $facts['problem'] );
		$this->assertSame( 'unknown', $facts['compatibility'] );
		$this->assertSame( 'none_for_this_combination', $facts['evidence'] );
		$this->assertSame( 'not_observed', $facts['grid_mode'] );

		$html = $this->render_admin_html();
		$this->assert_admin_copy_and_contract( $html, 'unknown', 'none' );
		$this->assertStringNotContainsString( 'checked="checked"', $html );
		$this->assertSame( $before, $GLOBALS['pgr_test_options'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_state_1_rtl_off_gpp_absent_on_320_and_default_off(): void {
		$this->boot_host( '3.2.0' );
		$this->assertFalse( function_exists( 'gpp_gravity_flow_inbox_axis_status' ) );

		$config  = $this->sample_config();
		$before  = $GLOBALS['pgr_test_options'];
		$adapter = new PGR_Gravity_Flow_Inbox_RTL();
		$adapter->hooks();

		$this->assertFalse( PGR_Gravity_Flow_Inbox_RTL::is_enabled() );
		$this->assertArrayNotHasKey( 'gravityflow_js_config_shared', $GLOBALS['pgr_test_filters'] );
		$this->assertSame( $config, $adapter->inbox_grid_config( $config ) );

		$facts = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'admitted', $facts['pgr']['host'] );
		$this->assertSame( 'off', $facts['pgr']['requested'] );
		$this->assertSame( 'absent', $facts['gpp']['interface'] );
		$this->assertSame( 'none', $facts['problem'] );
		$this->assertSame( 'unknown', $facts['compatibility'] );
		$this->assertSame( 'none_for_this_combination', $facts['evidence'] );

		$html = $this->render_admin_html();
		$this->assert_admin_copy_and_contract( $html, 'unknown', 'none' );
		$this->assertStringNotContainsString( 'checked="checked"', $html );
		$this->assertSame( $before, $GLOBALS['pgr_test_options'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_state_2_rtl_on_gpp_absent_on_310_with_producer_and_explicit_ownership(): void {
		$this->boot_host( '3.1.0' );
		$GLOBALS['pgr_test_options']['pgr_settings'] = array( 'gravity_flow_inbox_rtl' => 1 );
		$before                                      = $GLOBALS['pgr_test_options'];

		$adapter = new PGR_Gravity_Flow_Inbox_RTL();
		$adapter->hooks();
		$this->assertCount( 1, $GLOBALS['pgr_test_filters']['gravityflow_js_config_shared'][11] );

		$config = $this->sample_config();
		$actual = $adapter->inbox_grid_config( $config );
		$this->assertTrue( $actual['grids']['user_id_1_inbox_default_admin_1111aaaa']['grid_options']['enableRtl'] );
		$this->assertFalse( $actual['grids']['user_id_1_inbox_default_admin_2222bbbb']['grid_options']['enableRtl'] );
		$this->assertSame( $config['grids']['unrelated_non_producer_grid'], $actual['grids']['unrelated_non_producer_grid'] );
		$this->assertSame( $config['grids']['incompatible_grid_shape'], $actual['grids']['incompatible_grid_shape'] );
		$this->assertSame( $config['meta'], $actual['meta'] );

		$facts = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'admitted', $facts['pgr']['host'] );
		$this->assertSame( 'on', $facts['pgr']['requested'] );
		$this->assertSame( 'absent', $facts['gpp']['interface'] );
		$this->assertSame( 'none', $facts['problem'] );
		$this->assertSame( 'unknown', $facts['compatibility'] );

		$html = $this->render_admin_html();
		$this->assert_admin_copy_and_contract( $html, 'unknown', 'none' );
		$this->assertSame( $before, $GLOBALS['pgr_test_options'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_state_2_rtl_on_gpp_absent_on_320_with_producer_and_incompatible_grid_fallback(): void {
		$this->boot_host( '3.2.0' );
		$GLOBALS['pgr_test_options']['pgr_settings'] = array( 'gravity_flow_inbox_rtl' => 1 );
		$before                                      = $GLOBALS['pgr_test_options'];

		$adapter = new PGR_Gravity_Flow_Inbox_RTL();
		$adapter->hooks();
		$this->assertCount( 1, $GLOBALS['pgr_test_filters']['gravityflow_js_config_shared'][11] );

		$config = $this->sample_config();
		$actual = $adapter->inbox_grid_config( $config );
		$this->assertTrue( $actual['grids']['user_id_1_inbox_default_admin_1111aaaa']['grid_options']['enableRtl'] );
		$this->assertFalse( $actual['grids']['user_id_1_inbox_default_admin_2222bbbb']['grid_options']['enableRtl'] );
		$this->assertSame( $config['grids']['unrelated_non_producer_grid'], $actual['grids']['unrelated_non_producer_grid'] );
		$this->assertSame( $config['grids']['incompatible_grid_shape'], $actual['grids']['incompatible_grid_shape'] );

		$facts = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'admitted', $facts['pgr']['host'] );
		$this->assertSame( 'absent', $facts['gpp']['interface'] );
		$this->assertSame( 'none', $facts['problem'] );
		$this->assertSame( 'unknown', $facts['compatibility'] );
		$this->assertSame( 'none_for_this_combination', $facts['evidence'] );

		$html = $this->render_admin_html();
		$this->assert_admin_copy_and_contract( $html, 'unknown', 'none' );
		$this->assertSame( $before, $GLOBALS['pgr_test_options'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_state_3_rtl_off_gpp_present_valid_invalid_error_on_310(): void {
		$this->boot_host( '3.1.0' );
		$this->register_gpp_stub();
		$GLOBALS['pgr_test_options']['pgr_settings'] = array( 'gravity_flow_inbox_rtl' => 0 );
		$before                                      = $GLOBALS['pgr_test_options'];
		$config                                      = $this->sample_config();
		$adapter                                     = new PGR_Gravity_Flow_Inbox_RTL();
		$adapter->hooks();

		$this->assertArrayNotHasKey( 'gravityflow_js_config_shared', $GLOBALS['pgr_test_filters'] );
		$this->assertSame( $config, $adapter->inbox_grid_config( $config ) );

		$this->set_valid_gpp( 'off' );
		$facts_off = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'supported', $facts_off['gpp']['interface'] );
		$this->assertSame( 'ltr_grid_without_axis', $facts_off['problem'] );
		$this->assertSame( 'known_failure', $facts_off['compatibility'] );
		$this->assert_admin_copy_and_contract( $this->render_admin_html(), 'known_failure', 'ltr_grid_without_axis' );

		$this->set_valid_gpp( 'on' );
		$facts_on = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'supported', $facts_on['gpp']['interface'] );
		$this->assertSame( 'native_admin_mobile_scroll', $facts_on['problem'] );
		$this->assertSame( 'known_failure', $facts_on['compatibility'] );
		$this->assert_admin_copy_and_contract( $this->render_admin_html(), 'known_failure', 'native_admin_mobile_scroll' );

		$GLOBALS['pgr_test_gpp_response'] = array( 'api_version' => 2 );
		$facts_bad                        = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'unsupported', $facts_bad['gpp']['interface'] );
		$this->assertSame( 'none', $facts_bad['problem'] );
		$this->assertSame( 'unknown', $facts_bad['compatibility'] );
		$this->assert_admin_copy_and_contract( $this->render_admin_html(), 'unknown', 'none' );

		$GLOBALS['pgr_test_gpp_throws'] = true;
		$facts_err                      = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'error', $facts_err['gpp']['interface'] );
		$this->assertSame( 'none', $facts_err['problem'] );
		$this->assertSame( 'unknown', $facts_err['compatibility'] );
		$this->assert_admin_copy_and_contract( $this->render_admin_html(), 'unknown', 'none' );

		$this->assertSame( $before, $GLOBALS['pgr_test_options'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_state_3_rtl_off_gpp_present_valid_invalid_error_on_320(): void {
		$this->boot_host( '3.2.0' );
		$this->register_gpp_stub();
		$GLOBALS['pgr_test_options']['pgr_settings'] = array( 'gravity_flow_inbox_rtl' => 0 );
		$before                                      = $GLOBALS['pgr_test_options'];
		$config                                      = $this->sample_config();
		$adapter                                     = new PGR_Gravity_Flow_Inbox_RTL();
		$adapter->hooks();

		$this->assertArrayNotHasKey( 'gravityflow_js_config_shared', $GLOBALS['pgr_test_filters'] );
		$this->assertSame( $config, $adapter->inbox_grid_config( $config ) );

		foreach ( array( 'off', 'on' ) as $mode ) {
			$this->set_valid_gpp( $mode );
			$facts = PGR_GPP_Inbox_RTL_Compatibility::facts();
			$this->assertSame( 'admitted', $facts['pgr']['host'] );
			$this->assertSame( 'supported', $facts['gpp']['interface'] );
			$this->assertSame( 'none', $facts['problem'] );
			$this->assertSame( 'unknown', $facts['compatibility'] );
			$this->assertSame( 'none_for_this_combination', $facts['evidence'] );
			$this->assert_admin_copy_and_contract( $this->render_admin_html(), 'unknown', 'none' );
		}

		$GLOBALS['pgr_test_gpp_response'] = array( 'api_version' => 1, 'capability' => 'supported', 'scope' => 'wrong' );
		$facts_bad                        = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'unsupported', $facts_bad['gpp']['interface'] );
		$this->assertSame( 'none', $facts_bad['problem'] );
		$this->assertSame( 'unknown', $facts_bad['compatibility'] );

		$GLOBALS['pgr_test_gpp_throws'] = true;
		$facts_err                      = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'error', $facts_err['gpp']['interface'] );
		$this->assertSame( 'none', $facts_err['problem'] );
		$this->assertSame( 'unknown', $facts_err['compatibility'] );

		$this->assertSame( $before, $GLOBALS['pgr_test_options'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_state_4_rtl_on_gpp_present_valid_invalid_error_on_310(): void {
		$this->boot_host( '3.1.0' );
		$this->register_gpp_stub();
		$GLOBALS['pgr_test_options']['pgr_settings'] = array( 'gravity_flow_inbox_rtl' => 1 );
		$before                                      = $GLOBALS['pgr_test_options'];
		$config                                      = $this->sample_config();
		$adapter                                     = new PGR_Gravity_Flow_Inbox_RTL();
		$adapter->hooks();
		$this->assertCount( 1, $GLOBALS['pgr_test_filters']['gravityflow_js_config_shared'][11] );

		$actual = $adapter->inbox_grid_config( $config );
		$this->assertTrue( $actual['grids']['user_id_1_inbox_default_admin_1111aaaa']['grid_options']['enableRtl'] );
		$this->assertFalse( $actual['grids']['user_id_1_inbox_default_admin_2222bbbb']['grid_options']['enableRtl'] );
		$this->assertSame( $config['grids']['unrelated_non_producer_grid'], $actual['grids']['unrelated_non_producer_grid'] );
		$this->assertSame( $config['grids']['incompatible_grid_shape'], $actual['grids']['incompatible_grid_shape'] );

		$this->set_valid_gpp( 'on' );
		$facts_on = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'rtl_with_ltr_axis', $facts_on['problem'] );
		$this->assertSame( 'incompatible', $facts_on['compatibility'] );
		$this->assert_admin_copy_and_contract( $this->render_admin_html(), 'incompatible', 'rtl_with_ltr_axis' );

		$this->set_valid_gpp( 'off' );
		$facts_off = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'rtl_column_order_without_axis', $facts_off['problem'] );
		$this->assertSame( 'known_failure', $facts_off['compatibility'] );
		$this->assert_admin_copy_and_contract( $this->render_admin_html(), 'known_failure', 'rtl_column_order_without_axis' );

		$GLOBALS['pgr_test_gpp_response'] = 'invalid';
		$facts_bad                        = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'unsupported', $facts_bad['gpp']['interface'] );
		$this->assertSame( 'none', $facts_bad['problem'] );
		$this->assertSame( 'unknown', $facts_bad['compatibility'] );
		$this->assert_admin_copy_and_contract( $this->render_admin_html(), 'unknown', 'none' );

		$GLOBALS['pgr_test_gpp_throws'] = true;
		$facts_err                      = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'error', $facts_err['gpp']['interface'] );
		$this->assertSame( 'none', $facts_err['problem'] );
		$this->assertSame( 'unknown', $facts_err['compatibility'] );
		$this->assert_admin_copy_and_contract( $this->render_admin_html(), 'unknown', 'none' );

		$this->assertSame( $before, $GLOBALS['pgr_test_options'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_state_4_rtl_on_gpp_present_valid_invalid_error_on_320_with_throwing_producer_fallback(): void {
		$this->boot_host( '3.2.0' );
		$this->register_gpp_stub();
		$GLOBALS['pgr_test_options']['pgr_settings'] = array( 'gravity_flow_inbox_rtl' => 1 );
		$before                                      = $GLOBALS['pgr_test_options'];
		$config                                      = $this->sample_config();
		$adapter                                     = new PGR_Gravity_Flow_Inbox_RTL();
		$adapter->hooks();
		$this->assertCount( 1, $GLOBALS['pgr_test_filters']['gravityflow_js_config_shared'][11] );

		$actual = $adapter->inbox_grid_config( $config );
		$this->assertTrue( $actual['grids']['user_id_1_inbox_default_admin_1111aaaa']['grid_options']['enableRtl'] );
		$this->assertFalse( $actual['grids']['user_id_1_inbox_default_admin_2222bbbb']['grid_options']['enableRtl'] );
		$this->assertSame( $config['grids']['unrelated_non_producer_grid'], $actual['grids']['unrelated_non_producer_grid'] );
		$this->assertSame( $config['grids']['incompatible_grid_shape'], $actual['grids']['incompatible_grid_shape'] );

		$GLOBALS['pgr_g014_matrix_throw_producer'] = true;
		$this->assertSame( $config, $adapter->inbox_grid_config( $config ) );
		$GLOBALS['pgr_g014_matrix_throw_producer'] = false;

		foreach ( array( 'on', 'off' ) as $mode ) {
			$this->set_valid_gpp( $mode );
			$facts = PGR_GPP_Inbox_RTL_Compatibility::facts();
			$this->assertSame( 'admitted', $facts['pgr']['host'] );
			$this->assertSame( 'supported', $facts['gpp']['interface'] );
			$this->assertSame( 'none', $facts['problem'] );
			$this->assertSame( 'unknown', $facts['compatibility'] );
			$this->assertSame( 'none_for_this_combination', $facts['evidence'] );
			$this->assert_admin_copy_and_contract( $this->render_admin_html(), 'unknown', 'none' );
		}

		$GLOBALS['pgr_test_gpp_response'] = array( 'api_version' => 1, 'grid_mode' => 'ag-rtl' );
		$facts_bad                        = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'unsupported', $facts_bad['gpp']['interface'] );
		$this->assertSame( 'none', $facts_bad['problem'] );
		$this->assertSame( 'unknown', $facts_bad['compatibility'] );

		$GLOBALS['pgr_test_gpp_throws'] = true;
		$facts_err                      = PGR_GPP_Inbox_RTL_Compatibility::facts();
		$this->assertSame( 'error', $facts_err['gpp']['interface'] );
		$this->assertSame( 'none', $facts_err['problem'] );
		$this->assertSame( 'unknown', $facts_err['compatibility'] );

		$this->assertSame( $before, $GLOBALS['pgr_test_options'] );
	}
}
