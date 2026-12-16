<?php

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;

final class G008GravityViewJalaliPresentationTest extends TestCase {

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_protective_suspension_preserves_native_output_without_reading_entry(): void {
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravityview-jalali-presentation-adapter.php';
		$adapter = new PGR_GravityView_Jalali_Presentation_Adapter();
		$entry   = new class() {
			public function as_entry() {
				throw new RuntimeException( 'The suspended adapter must not read the Entry.' );
			}
		};

		foreach ( array( 'date_created', 'date_updated' ) as $field_id ) {
			$context = (object) array(
				'field' => (object) array( 'ID' => $field_id, 'type' => $field_id ),
				'view'  => new stdClass(),
				'entry' => $entry,
			);
			$method = 'filter_' . $field_id . '_output';
			foreach ( array( '', 'REDACTED', '2000-01-01', '2026-03-21 00:30:00', '2026-03-21', '<a href="/entry/7">2026-03-21</a>', null, false ) as $output ) {
				$this->assertSame( $output, $adapter->$method( $output, $context ) );
				$this->assertSame( $output, $adapter->$method( $output, null ) );
			}
		}
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_suspended_adapter_does_not_register_any_filters(): void {
		require_once dirname( __DIR__ ) . '/includes/class-pgr-gravityview-jalali-presentation-adapter.php';
		$before  = $GLOBALS['pgr_test_filters'];
		$adapter = new PGR_GravityView_Jalali_Presentation_Adapter();
		$adapter->hooks();
		$adapter->hooks();
		$this->assertSame( $before, $GLOBALS['pgr_test_filters'] );
	}
}
