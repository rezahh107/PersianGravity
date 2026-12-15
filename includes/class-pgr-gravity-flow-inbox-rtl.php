<?php
/**
 * Optional, capability-bounded Gravity Flow Inbox AG Grid RTL initialization.
 *
 * Gravity Flow and AG Grid retain ownership of grid construction and behavior.
 *
 * @package PersianGravityForms
 */

defined( 'ABSPATH' ) || exit;

final class PGR_Gravity_Flow_Inbox_RTL {
	/** @var array<int,array|null> Incoming Grid IDs for nested shared-config calls. */
	private $incoming_grid_ids = array();

	/**
	 * The Settings API is the sole opt-in authority; missing/malformed means OFF.
	 *
	 * @return bool
	 */
	public static function is_enabled() {
		$settings = get_option( 'pgr_settings', array() );
		return is_array( $settings ) && isset( $settings['gravity_flow_inbox_rtl'] )
			&& 1 === $settings['gravity_flow_inbox_rtl'];
	}

	/**
	 * Wire only for a confirmed enabled setting and authentic vendor identity.
	 *
	 * @return void
	 */
	public function hooks() {
		if ( ! self::is_enabled() || ! self::has_canonical_host_identity() ) {
			return;
		}

		// The qualified native producer builds the grids at priority 10.
		// Run after that producer, before later presentation integrations.
		add_filter( 'gravityflow_js_config_shared', array( $this, 'observe_incoming_grid_ids' ), 9, 1 );
		add_filter( 'gravityflow_js_config_shared', array( $this, 'inbox_grid_config' ), 11, 1 );
	}

	/**
	 * Observe only IDs before the native producer; never retain row data/tokens.
	 * The default Admin Grid has no native shortcode registration to consult.
	 *
	 * @param mixed $config Incoming shared configuration.
	 * @return mixed Unchanged shared configuration.
	 */
	public function observe_incoming_grid_ids( $config ) {
		$ids = null;
		if ( is_array( $config ) && function_exists( 'is_admin' ) && is_admin() ) {
			if ( ! array_key_exists( 'grids', $config ) ) {
				$ids = array();
			} elseif ( is_array( $config['grids'] ) ) {
				$ids = array_keys( $config['grids'] );
			}
		}
		$this->incoming_grid_ids[] = $ids;
		return $config;
	}

	/**
	 * Before AG Grid construction, supply a missing initial direction option.
	 * Existing valid options belong to the component/integration which set them.
	 *
	 * @param mixed $config Gravity Flow's shared localized JS configuration.
	 * @return mixed Unrelated and unsupported configuration is unchanged.
	 */
	public function inbox_grid_config( $config ) {
		$incoming_ids = array_pop( $this->incoming_grid_ids );
		if ( ! self::is_enabled() || ! self::has_canonical_host_identity() ||
			! is_array( $config ) || ! isset( $config['grids'] ) || ! is_array( $config['grids'] ) ) {
			return $config;
		}

		// WordPress's active request locale (including admin user locale), not
		// an unconditional site locale or the page's potentially overridden CSS.
		$effective_rtl = is_rtl();

		// The default Admin Grid has no stored shortcode identity. Resolve the
		// actual Inbox request and model once, then keep the two paths separate.
		try {
			if ( ! class_exists( 'Gravity_Flow', false ) ||
				! class_exists( '\\Gravity_Flow\\Gravity_Flow\\Inbox\\Inbox_Service_Provider', false ) ||
				! function_exists( 'is_admin' ) || ! function_exists( 'rgget' ) ) {
				return $config;
			}
			$flow = \Gravity_Flow::get_instance();
			if ( ! is_object( $flow ) || ! is_callable( array( $flow, 'is_workflow_detail_page' ) ) ||
				$flow->is_workflow_detail_page() ) {
				return $config;
			}
			$admin = is_admin();
			if ( $admin && ( 'gravityflow-inbox' !== rgget( 'page' ) || 'entry' === rgget( 'view' ) ) ) {
				return $config;
			}
			$model = $flow->container()->get( \Gravity_Flow\Gravity_Flow\Inbox\Inbox_Service_Provider::TASK_MODEL );
			if ( ! $model instanceof \Gravity_Flow\Gravity_Flow\Inbox\Models\Task ||
				! is_callable( array( $model, 'get_all_stored_shortcodes' ) ) ) {
				return $config;
			}
			$registered = $model->get_all_stored_shortcodes();
			if ( ! is_array( $registered ) ) {
				return $config;
			}
		} catch ( \Throwable $error ) {
			return $config;
		}

		$default_admin = $admin && is_array( $incoming_ids ) && array() === $registered && 1 === count( $config['grids'] );
		foreach ( $config['grids'] as $grid_id => &$grid ) {
			$new_admin_grid = $default_admin && ! in_array( $grid_id, $incoming_ids, true );
			if ( ! self::is_producer_inbox_grid( $grid_id, $grid, $model, $registered, $new_admin_grid ) ) {
				continue;
			}

			// Respect valid explicit ownership by Gravity Flow or another filter.
			// Do not convert or overwrite even a conflicting bool.
			if ( array_key_exists( 'enableRtl', $grid['grid_options'] ) ) {
				continue;
			}

			$grid['grid_options']['enableRtl'] = $effective_rtl;
		}
		unset( $grid );

		return $config;
	}

	/**
	 * Use the host's recorded Grid/args pair for shortcode and block. The
	 * default Admin Grid is unregistered, so require a newly introduced ID, native page/context
	 * and a matching native Task identity. Never guess a Grid ID prefix.
	 *
	 * @param mixed $grid_id Shared-config Grid identity.
	 * @param mixed $grid Shared-config Grid payload.
	 * @param object $model Native Task model.
	 * @param array $registered Native request-local Grid arguments.
	 * @param bool $default_admin Whether the default Admin Grid can be present.
	 * @return bool
	 */
	private static function is_producer_inbox_grid( $grid_id, $grid, $model, $registered, $default_admin ) {
		if ( ! is_string( $grid_id ) || '' === $grid_id || ! is_array( $grid ) ||
			! isset( $grid['grid_options'] ) || ! is_array( $grid['grid_options'] ) ) {
			return false;
		}

		$options = $grid['grid_options'];
		// Gravity Flow 3.1.0 Inbox_Service_Provider::get_config_for_grids().
		if ( ! isset( $options['searchArgs'], $options['columnDefs'], $options['rowData'], $options['paginationPageSize'] ) ||
			! is_array( $options['searchArgs'] ) || ! is_array( $options['columnDefs'] ) ||
			! count( $options['columnDefs'] ) || ! is_array( $options['rowData'] ) ||
			true !== ( $options['pagination'] ?? null ) ||
			! is_int( $options['paginationPageSize'] ) || $options['paginationPageSize'] < 1 ||
			! array_key_exists( 'current_user_token', $grid ) ) {
			return false;
		}

		$args = $options['searchArgs'];
		if ( array_key_exists( $grid_id, $registered ) ) {
			return is_array( $registered[ $grid_id ] ) && array() !== $registered[ $grid_id ] &&
				$registered[ $grid_id ] === $args;
		}

		if ( ! $default_admin || 'wp-admin' !== ( $args['context_key'] ?? null ) ||
			! empty( $args['is_shortcode'] ) || ! empty( $args['is_block'] ) ||
			! is_callable( array( $model, 'get_unique_grid_id_from_args' ) ) ) {
			return false;
		}

		try {
			$produced = $model->get_unique_grid_id_from_args( $args );
			return is_string( $produced ) && hash_equals( $produced, $grid_id );
		} catch ( \Throwable $error ) {
			// A changed or ambiguous native identity leaves the host untouched.
			return false;
		}
	}

	/**
	 * Canonical identity is required; version is provenance, not runtime proof.
	 * The public status v1 remains scoped to its exact historical warning host.
	 *
	 * @return bool
	 */
	private static function has_canonical_host_identity() {
		if ( ! defined( 'GRAVITY_FLOW_VERSION' ) || ! defined( 'GRAVITY_FLOW_PLUGIN_BASENAME' ) ) {
			return false;
		}
		$version  = constant( 'GRAVITY_FLOW_VERSION' );
		$basename = constant( 'GRAVITY_FLOW_PLUGIN_BASENAME' );
		return is_string( $version ) && strlen( $version ) <= 32 &&
			1 === preg_match( '/^[A-Za-z0-9][A-Za-z0-9._+\\-]*$/', $version ) &&
			is_string( $basename ) && 'gravityflow/gravityflow.php' === str_replace( '\\', '/', $basename );
	}
}
