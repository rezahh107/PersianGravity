<?php
/**
 * Bounded RTL compatibility for the GP Advanced Select integration.
 *
 * @package PersianGravity
 */

defined( 'ABSPATH' ) || exit;

/** Correct source-proven Tom Select RTL caret behavior without modifying vendor files. */
final class PGR_Gravity_Perks_RTL {
	/** Host-owned runtime version observation. Version equality is not eligibility. */
	private const HOST_VERSION_CONSTANT = 'GP_ADVANCED_SELECT_VERSION';

	/** Upstream Tom Select style handle registered by GP Advanced Select. */
	private const STYLE_HANDLE = 'gp-advanced-select-tom-select';

	/** Whether the request-local inline fix has already been attached. */
	private $attached = false;

	/** Register only bounded lifecycle hooks. */
	public function hooks() {
		add_action( 'wp_enqueue_scripts', array( $this, 'maybe_attach' ), 100, 0 );
		add_action( 'gform_enqueue_scripts', array( $this, 'maybe_attach' ), 100, 0 );
		add_action( 'admin_enqueue_scripts', array( $this, 'maybe_attach' ), 100, 0 );
	}

	/**
	 * Attach the fix only for fa_IR RTL requests and only after the vendor
	 * handle has been registered. Inline CSS then prints only when that handle is
	 * actually enqueued by GP Advanced Select.
	 *
	 * @return void
	 */
	public function maybe_attach() {
		if (
			$this->attached
			|| ! $this->has_valid_host_version_identity()
			|| 'fa_IR' !== determine_locale()
			|| ! is_rtl()
			|| ! wp_style_is( self::STYLE_HANDLE, 'registered' )
		) {
			return;
		}

		if ( wp_add_inline_style( self::STYLE_HANDLE, self::css() ) ) {
			$this->attached = true;
		}
	}

	/**
	 * Validate GP Advanced Select version identity without making version
	 * equality an activation oracle. Capability eligibility comes from the
	 * runtime locale, RTL state, and registered style handle contract.
	 *
	 * @return bool
	 */
	private function has_valid_host_version_identity() {
		if ( ! defined( self::HOST_VERSION_CONSTANT ) ) {
			return false;
		}

		$raw = constant( self::HOST_VERSION_CONSTANT );
		if ( ! is_string( $raw ) ) {
			return false;
		}

		$version = trim( $raw );
		return '' !== $version
			&& strlen( $version ) <= 32
			&& 1 === preg_match( '/^[A-Za-z0-9][A-Za-z0-9._+\-]*$/', $version );
	}

	/**
	 * The GP Advanced Select runtime creates a `gfield_select` Tom Select
	 * wrapper with its `change_listener` plugin and sets `rtl` on that wrapper.
	 * The bundled stylesheet targets `.ts-control.rtl` instead and keeps the
	 * single-select caret on the LTR side. Scope the compatibility rule to the
	 * authentic wrapper state and reserve the caret gap on RTL inline-end.
	 *
	 * @return string
	 */
	public static function css() {
		return '.ts-wrapper.gfield_select.plugin-change_listener.rtl .ts-control,.ts-wrapper.gfield_select.plugin-change_listener.rtl .ts-control>input{direction:rtl;text-align:right;}'
			. '.ts-wrapper.gfield_select.plugin-change_listener.rtl:not(.form-control):not(.form-select).single .ts-control{background-position:left .75rem center;padding-inline-start:var(--ts-pr-min)!important;padding-inline-end:max(var(--ts-pr-min),var(--ts-pr-caret))!important;}';
	}
}
