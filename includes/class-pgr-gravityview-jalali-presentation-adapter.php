<?php
/**
 * Protective suspension of automatic GravityView system-date conversion.
 *
 * @package PersianGravityForms
 */

defined( 'ABSPATH' ) || exit;

final class PGR_GravityView_Jalali_Presentation_Adapter {

	/** Keep the existing lifecycle entry point without registering output filters. */
	public function hooks() {
		// The output seam cannot establish ownership of the visible value.
		// Keep native presentation until a safe replacement is qualified.
	}

	/**
	 * Preserve the host's output, including intentionally restricted values.
	 *
	 * @param mixed $output  Native GravityView output.
	 * @param mixed $context GravityView context (not consumed).
	 * @return mixed
	 */
	public function filter_date_created_output( $output, $context ) {
		unset( $context );
		return $output;
	}

	/**
	 * Preserve the host's output, including intentionally restricted values.
	 *
	 * @param mixed $output  Native GravityView output.
	 * @param mixed $context GravityView context (not consumed).
	 * @return mixed
	 */
	public function filter_date_updated_output( $output, $context ) {
		unset( $context );
		return $output;
	}
}
