<?php

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;

final class G007GravityPerksRTLCompatibilityTest extends TestCase {

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_version_only_drift_attaches_bounded_rtl_css_once_without_new_setting(): void {
		define( 'GP_ADVANCED_SELECT_VERSION', '1.2.0' );
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-perks-rtl.php';

		$GLOBALS['pgr_test_inline_styles']                                             = array();
		$GLOBALS['pgr_test_locale']                                                    = 'fa_IR';
		$GLOBALS['pgr_test_is_rtl']                                                    = true;
		$GLOBALS['pgr_test_style_states']['gp-advanced-select-tom-select']['registered'] = true;

		$adapter = new PGR_Gravity_Perks_RTL();
		$adapter->maybe_attach();
		$adapter->maybe_attach();

		$this->assertCount( 1, $GLOBALS['pgr_test_inline_styles'] );
		$this->assertSame( 'gp-advanced-select-tom-select', $GLOBALS['pgr_test_inline_styles'][0]['handle'] );
		$this->assertSame( PGR_Gravity_Perks_RTL::css(), $GLOBALS['pgr_test_inline_styles'][0]['data'] );
	}

	public static function invalid_version_provider(): array {
		return array(
			'empty string'      => array( '' ),
			'whitespace only'   => array( '   ' ),
			'malformed chars'   => array( 'not a version' ),
			'leading symbol'    => array( '.1.2.0' ),
			'over 32 chars'     => array( '1.' . str_repeat( '0', 31 ) ),
			'non-string bool'   => array( false ),
			'non-string int'    => array( 120 ),
		);
	}

	#[DataProvider( 'invalid_version_provider' )]
	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_invalid_or_empty_version_identity_injects_no_css_and_no_php_error( $version ): void {
		define( 'GP_ADVANCED_SELECT_VERSION', $version );
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-perks-rtl.php';

		$GLOBALS['pgr_test_inline_styles']                                             = array();
		$GLOBALS['pgr_test_locale']                                                    = 'fa_IR';
		$GLOBALS['pgr_test_is_rtl']                                                    = true;
		$GLOBALS['pgr_test_style_states']['gp-advanced-select-tom-select']['registered'] = true;

		$adapter = new PGR_Gravity_Perks_RTL();
		$adapter->maybe_attach();

		$this->assertSame( array(), $GLOBALS['pgr_test_inline_styles'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_missing_handle_non_rtl_or_non_fa_ir_injects_no_css_even_with_valid_new_version(): void {
		define( 'GP_ADVANCED_SELECT_VERSION', '1.2.0' );
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-perks-rtl.php';

		$adapter = new PGR_Gravity_Perks_RTL();

		// Missing registered handle.
		$GLOBALS['pgr_test_inline_styles'] = array();
		$GLOBALS['pgr_test_style_states']  = array();
		$GLOBALS['pgr_test_locale']        = 'fa_IR';
		$GLOBALS['pgr_test_is_rtl']        = true;
		$adapter->maybe_attach();
		$this->assertSame( array(), $GLOBALS['pgr_test_inline_styles'] );

		// Non-RTL with fa_IR and registered handle.
		$GLOBALS['pgr_test_style_states']['gp-advanced-select-tom-select']['registered'] = true;
		$GLOBALS['pgr_test_is_rtl']                                                    = false;
		$adapter->maybe_attach();
		$this->assertSame( array(), $GLOBALS['pgr_test_inline_styles'] );

		// Non-fa_IR with RTL and registered handle.
		$GLOBALS['pgr_test_locale'] = 'ar';
		$GLOBALS['pgr_test_is_rtl'] = true;
		$adapter->maybe_attach();
		$this->assertSame( array(), $GLOBALS['pgr_test_inline_styles'] );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_undefined_version_fails_closed_without_affecting_healthy_capabilities(): void {
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravity-perks-rtl.php';
		require_once dirname( __DIR__ ) . '/includes/class-pgr-module-registry.php';

		$GLOBALS['pgr_test_inline_styles']                                             = array();
		$GLOBALS['pgr_test_locale']                                                    = 'fa_IR';
		$GLOBALS['pgr_test_is_rtl']                                                    = true;
		$GLOBALS['pgr_test_style_states']['gp-advanced-select-tom-select']['registered'] = true;

		$adapter = new PGR_Gravity_Perks_RTL();
		$adapter->maybe_attach();

		$this->assertSame( array(), $GLOBALS['pgr_test_inline_styles'] );
		$this->assertCount( 7, PGR_Module_Registry::all() );
		$this->assertFalse( PGR_Module_Registry::is_enabled( 'jalali_presentation' ) );
	}

	public function test_rtl_adapter_source_removes_exact_version_lock(): void {
		$source = (string) file_get_contents( dirname( __DIR__ ) . '/includes/class-pgr-gravity-perks-rtl.php' );

		$this->assertStringContainsString( "HOST_VERSION_CONSTANT = 'GP_ADVANCED_SELECT_VERSION'", $source );
		$this->assertStringContainsString( 'has_valid_host_version_identity()', $source );
		$this->assertStringNotContainsString( 'TARGET_VERSION', $source );
		$this->assertStringNotContainsString( "'1.1.21'", $source );
	}
}
