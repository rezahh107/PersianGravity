<?php
/**
 * Plugin Name: PGR G014 Temporary Readback
 * Version: 0.0.1
 * Description: Test-only, administrator-scoped readback of the owned PersianGravity install. Remove after the probe.
 */
defined( 'ABSPATH' ) || exit;

add_action( 'admin_menu', static function () {
	add_management_page(
		'PGR G014 readback',
		'PGR G014 readback',
		'manage_options',
		'pgr-g014-readback',
		static function () {
			if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'install_plugins' ) || ! current_user_can( 'delete_plugins' ) ) {
				wp_die( 'Not authorized.', '', array( 'response' => 403 ) );
			}
			nocache_headers();
			$root = WP_PLUGIN_DIR . '/persian-gravityforms';
			$files = array();
			$total = 0;
			try {
				if ( is_link( $root ) || ! is_dir( $root ) || ! is_file( $root . '/persian-gravityforms.php' ) ) {
					throw new RuntimeException( 'root' );
				}
				$canonical = realpath( $root );
				if ( false === $canonical ) {
					throw new RuntimeException( 'root' );
				}
				$iterator = new RecursiveIteratorIterator(
					new RecursiveDirectoryIterator( $canonical, FilesystemIterator::SKIP_DOTS ),
					RecursiveIteratorIterator::SELF_FIRST
				);
				foreach ( $iterator as $item ) {
					if ( $item->isLink() ) {
						throw new RuntimeException( 'link' );
					}
					if ( $item->isDir() ) {
						continue;
					}
					$full = $item->getRealPath();
					if ( ! $item->isFile() || false === $full || ! str_starts_with( $full, $canonical . DIRECTORY_SEPARATOR ) ) {
						throw new RuntimeException( 'path' );
					}
					$relative = str_replace( DIRECTORY_SEPARATOR, '/', substr( $full, strlen( $canonical ) + 1 ) );
					$size = $item->getSize();
					$total += $size;
					if ( count( $files ) >= 2000 || $total > 30 * 1024 * 1024 ) {
						throw new RuntimeException( 'limit' );
					}
					$digest = hash_file( 'sha256', $full );
					if ( false === $digest ) {
						throw new RuntimeException( 'hash' );
					}
					$files[ $relative ] = array( 'bytes' => $size, 'sha256' => $digest );
				}
				ksort( $files, SORT_STRING );
				$result = array(
					'status' => 'ok',
					'files' => $files,
					'php' => PHP_VERSION,
					'wordpress' => get_bloginfo( 'version' ),
					'gf' => class_exists( 'GFForms' ) ? (string) GFForms::$version : null,
					'flow' => defined( 'GRAVITY_FLOW_VERSION' ) ? (string) GRAVITY_FLOW_VERSION : null,
					'canonical_flow' => defined( 'GRAVITY_FLOW_PLUGIN_BASENAME' ) && 'gravityflow/gravityflow.php' === GRAVITY_FLOW_PLUGIN_BASENAME,
					'pgr' => defined( 'PGR_VERSION' ) ? (string) PGR_VERSION : null,
					'fixture_api' => array(
						'add_form' => is_callable( array( 'GFAPI', 'add_form' ) ),
						'add_entry' => is_callable( array( 'GFAPI', 'add_entry' ) ),
						'delete_form' => is_callable( array( 'GFAPI', 'delete_form' ) ),
						'delete_entry' => is_callable( array( 'GFAPI', 'delete_entry' ) ),
						'add_step' => method_exists( 'Gravity_Flow_API', 'add_step' ),
						'process_workflow' => method_exists( 'Gravity_Flow_API', 'process_workflow' ),
						'get_inbox_entries' => is_callable( array( 'Gravity_Flow_API', 'get_inbox_entries' ) ),
					),
					'status_api' => function_exists( 'pgr_gravity_flow_inbox_rtl_status' ),
					'gpp_status_api' => function_exists( 'gpp_gravity_flow_inbox_axis_status' ),
					'multisite' => is_multisite(),
					'fixture_nonce' => wp_create_nonce( 'pgr_g014_fixture' ),
					'settings_digest' => hash( 'sha256', serialize( array( get_option( 'pgr_settings' ), get_option( 'gravityformsaddon_gravity-presentation-profiles_settings' ), get_option( 'WPLANG' ), get_option( 'timezone_string' ) ) ) ),
				);
			} catch ( Throwable $error ) {
				$result = array( 'status' => 'unavailable' );
			}
			echo '<div class="wrap"><h1>PGR G014 readback</h1><pre id="pgr-g014-readback">' . esc_html( wp_json_encode( $result ) ) . '</pre></div>';
		}
	);
} );


// Shared-host fixture: only own synthetic resources; no global locale or product setting write.
function pgr_g014_fixture_state() {
	$s = get_option( 'pgr_g014_temporary_fixture_state', false );
	return is_array( $s ) ? $s : array();
}
function pgr_g014_fixture_save( $state ) {
	update_option( 'pgr_g014_temporary_fixture_state', $state, false );
}
function pgr_g014_fixture_actor() {
	if ( ! function_exists( 'get_current_user_id' ) || ! function_exists( 'wp_get_current_user' ) ) { return false; }
	$s = pgr_g014_fixture_state();
	if ( ! empty( $s['actor'] ) && (int) $s['actor'] === get_current_user_id() ) { return true; }
	// Apply the same RTL opt-in to the viewer's own synthetic Inbox request.
	// This is an option/locale fixture only; it never alters assignee permissions.
	if ( ! empty( $s['viewer'] ) && (int) $s['viewer'] === get_current_user_id() &&
		! is_admin() && ! empty( $s['pages'][0] ) && (int) rgget( 'page_id' ) === (int) $s['pages'][0] ) { return true; }
	// The existing authorized administrator is a separate native Admin Inbox actor.
	return ! empty( $s['admin'] ) && (int) $s['admin'] === get_current_user_id() &&
		is_admin() && 'gravityflow-inbox' === rgget( 'page' ) && current_user_can( 'manage_options' );
}
function pgr_g014_fixture_case() {
	if ( ! pgr_g014_fixture_actor() || ! isset( $_GET['pgr_case'] ) || ! is_string( $_GET['pgr_case'] ) ) { return null; }
	$cases = array(
		'0' => array( 0, 'fa_IR', 'absent' ),
		'1' => array( 1, 'fa_IR', 'absent' ),
		'2' => array( 1, 'en_US', 'absent' ),
		'3' => array( '1', 'fa_IR', 'absent' ),
		'4' => array( 1, 'fa_IR', 'false' ),
		'5' => array( 1, 'en_US', 'true' ),
		'6' => array( 0, 'fa_IR', 'absent' ),
	);
	return $cases[ $_GET['pgr_case'] ] ?? null;
}
// The native Inbox args filter is used by both admin renderer and config producer.
 // Scope the existing admin's test requests to the synthetic form, without modifying
 // permission checks, roles, stored settings or any non-fixture request.
add_filter( 'gravityflow_inbox_args', static function ( $args ) {
	$s = pgr_g014_fixture_state();
	if ( pgr_g014_fixture_case() && is_admin() && ! empty( $s['form'] ) &&
		(int) ( $s['admin'] ?? 0 ) === get_current_user_id() && current_user_can( 'manage_options' ) &&
		'gravityflow-inbox' === rgget( 'page' ) && is_array( $args ) ) {
		$args['form_id'] = (int) $s['form'];
	}
	return $args;
} );
add_filter( 'pre_determine_locale', static function ( $locale ) {
	$c = pgr_g014_fixture_case();
	return $c ? $c[1] : $locale;
} );
add_filter( 'locale', static function ( $locale ) {
	$c = pgr_g014_fixture_case();
	return $c ? $c[1] : $locale;
} );
// Request-local fixture value: production option reader, registration, native producer
// and browser are exercised. Settings API persistence is NOT asserted by this lane.
$pgr_g014_original_settings = get_option( 'pgr_settings', array() );
add_filter( 'pre_option_pgr_settings', static function ( $pre ) use ( $pgr_g014_original_settings ) {
	$c = pgr_g014_fixture_case();
	if ( ! $c ) { return $pre; }
	$s = is_array( $pgr_g014_original_settings ) ? $pgr_g014_original_settings : array();
	$s['gravity_flow_inbox_rtl'] = $c[0];
	return $s;
} );
add_action( 'wp_loaded', static function () {
	add_filter( 'gravityflow_js_config_shared', static function ( $config ) {
		$c = pgr_g014_fixture_case();
		if ( ! $c || 'absent' === $c[2] || ! is_array( $config ) || ! is_array( $config['grids'] ?? null ) ) { return $config; }
		foreach ( $config['grids'] as &$grid ) {
			if ( is_array( $grid['grid_options'] ?? null ) ) { $grid['grid_options']['enableRtl'] = 'true' === $c[2]; }
		}
		unset( $grid );
		return $config;
	}, 10 );
} );
add_action( 'template_redirect', static function () {
	$s = pgr_g014_fixture_state();
	if ( in_array( (int) get_queried_object_id(), array_map( 'intval', $s['pages'] ?? array() ), true ) &&
		! in_array( get_current_user_id(), array( (int) ( $s['actor'] ?? 0 ), (int) ( $s['viewer'] ?? 0 ) ), true ) ) {
		wp_die( 'Not available.', '', array( 'response' => 404 ) );
	}
} );
add_action( 'admin_post_pgr_g014_fixture', static function () {
	if ( 'POST' !== $_SERVER['REQUEST_METHOD'] || ! current_user_can( 'manage_options' ) || ! current_user_can( 'install_plugins' ) || ! current_user_can( 'delete_plugins' ) ) {
		wp_send_json_error( 'DENIED', 403 );
	}
	check_admin_referer( 'pgr_g014_fixture' );
	$op = isset( $_POST['operation'] ) && is_string( $_POST['operation'] ) ? $_POST['operation'] : '';
	$token = isset( $_POST['token'] ) && is_string( $_POST['token'] ) ? $_POST['token'] : '';
	if ( ! preg_match( '/^[a-f0-9]{16}$/D', $token ) ) { wp_send_json_error( 'TOKEN', 400 ); }
	$state = pgr_g014_fixture_state();
	try {
		if ( 'setup' === $op ) {
			if ( get_option( 'pgr_g014_temporary_fixture_state', false ) !== false || is_multisite() ||
				! class_exists( 'GFAPI' ) || ! class_exists( 'Gravity_Flow_API' ) ||
				! defined( 'GRAVITY_FLOW_VERSION' ) || '3.1.0' !== GRAVITY_FLOW_VERSION ) {
				throw new RuntimeException( 'PRECONDITION' );
			}
			$pass = isset( $_POST['fixture_password'] ) && is_string( $_POST['fixture_password'] ) ? wp_unslash( $_POST['fixture_password'] ) : '';
			if ( ! preg_match( '/^[a-f0-9]{48}$/D', $pass ) ) { throw new RuntimeException( 'PASSWORD' ); }
			$state = array( 'token' => $token, 'admin' => get_current_user_id(), 'actor' => 0, 'viewer' => 0, 'form' => 0, 'entries' => array(), 'pages' => array() );
			if ( ! add_option( 'pgr_g014_temporary_fixture_state', $state, '', false ) ) { throw new RuntimeException( 'STATE' ); }
			foreach ( array( 'actor', 'viewer' ) as $kind ) {
				$login = 'pgrg014_' . $token . '_' . $kind;
				if ( username_exists( $login ) || email_exists( $login . '@example.invalid' ) ) { throw new RuntimeException( 'USER_EXISTS' ); }
				$id = wp_insert_user( array( 'user_login' => $login, 'user_pass' => $pass, 'user_email' => $login . '@example.invalid', 'role' => 'subscriber', 'locale' => 'fa_IR' ) );
				if ( is_wp_error( $id ) || ! $id ) { throw new RuntimeException( 'USER' ); }
				$state[ $kind ] = (int) $id; pgr_g014_fixture_save( $state );
				if ( 'actor' === $kind ) { ( new WP_User( $id ) )->add_cap( 'gravityflow_inbox' ); }
			}
			$form = GFAPI::add_form( array( 'title' => 'G014 synthetic ' . $token, 'fields' => array( array( 'id' => 1, 'label' => 'Qualification Marker', 'type' => 'text' ) ) ) );
			if ( is_wp_error( $form ) || ! $form ) { throw new RuntimeException( 'FORM' ); }
			$state['form'] = (int) $form; pgr_g014_fixture_save( $state );
			$api = new Gravity_Flow_API( $form );
			$step = $api->add_step( array( 'step_name' => 'G014 synthetic approval', 'step_type' => 'approval', 'type' => 'select', 'assignees' => array( 'user_id|' . $state['actor'], 'user_id|' . $state['admin'] ), 'assignee_policy' => 'any', 'due_date' => false, 'assignee_notification_enabled' => false ) );
			if ( ! $step || is_wp_error( $step ) ) { throw new RuntimeException( 'STEP' ); }
			foreach ( array( 'alpha', 'beta', 'gamma' ) as $marker ) {
				$id = GFAPI::add_entry( array( 'form_id' => $form, 'created_by' => $state['actor'], '1' => $marker ) );
				if ( is_wp_error( $id ) || ! $id ) { throw new RuntimeException( 'ENTRY' ); }
				$state['entries'][] = (int) $id; pgr_g014_fixture_save( $state );
				$api->process_workflow( $id );
				if ( ! $api->get_current_step( GFAPI::get_entry( $id ) ) ) { throw new RuntimeException( 'WORKFLOW' ); }
			}
			$block = array( 'selectedFormsJson' => wp_json_encode( array( array( 'value' => (int) $form ) ) ), 'idColumn' => true, 'lastUpdated' => true, 'dueDate' => true );
			$contents = array(
				sprintf( '[gravityflow page="inbox" form="%d" last_updated="true" due_date="true" display_filter="true"]', $form ),
				'<!-- wp:gravityflow/inbox ' . wp_json_encode( $block ) . ' /-->',
				sprintf( '[gravityflow page="status" form="%d" last_updated="true" due_date="true"]', $form )
			);
			foreach ( $contents as $i => $content ) {
				$id = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'G014 synthetic ' . $token . ' ' . $i, 'post_content' => $content ), true );
				if ( is_wp_error( $id ) || ! $id ) { throw new RuntimeException( 'PAGE' ); }
				$state['pages'][] = (int) $id; pgr_g014_fixture_save( $state );
			}
		} elseif ( 'expand' === $op ) {
			if ( ( $state['token'] ?? '' ) !== $token || count( $state['entries'] ) !== 3 ) { throw new RuntimeException( 'STATE' ); }
			$api = new Gravity_Flow_API( $state['form'] );
			for ( $i = 0; $i < 25; ++$i ) {
				$id = GFAPI::add_entry( array( 'form_id' => $state['form'], 'created_by' => $state['actor'], '1' => 'synthetic-page-' . $i ) );
				if ( is_wp_error( $id ) || ! $id ) { throw new RuntimeException( 'ENTRY' ); }
				$state['entries'][] = (int) $id; pgr_g014_fixture_save( $state );
				$api->process_workflow( $id );
			}
		} elseif ( 'viewer_control' === $op ) {
			if ( ( $state['token'] ?? '' ) !== $token || count( $state['entries'] ) !== 28 || ! empty( $state['viewer_entry'] ) ) { throw new RuntimeException( 'STATE' ); }
			$api = new Gravity_Flow_API( $state['form'] );
			$step = $api->add_step( array( 'step_name' => 'G014 synthetic viewer control', 'step_type' => 'approval', 'type' => 'select', 'assignees' => array( 'user_id|' . $state['viewer'] ), 'assignee_policy' => 'any', 'due_date' => false, 'assignee_notification_enabled' => false ) );
			if ( ! $step || is_wp_error( $step ) ) { throw new RuntimeException( 'VIEWER_STEP' ); }
			$id = GFAPI::add_entry( array( 'form_id' => $state['form'], 'created_by' => $state['viewer'], '1' => 'synthetic-viewer-control' ) );
			if ( is_wp_error( $id ) || ! $id ) { throw new RuntimeException( 'VIEWER_ENTRY' ); }
			$state['entries'][] = (int) $id; $state['viewer_entry'] = (int) $id; pgr_g014_fixture_save( $state );
			$entry = GFAPI::get_entry( $id );
			$api->send_to_step( $entry, $step );
			$current = $api->get_current_step( GFAPI::get_entry( $id ) );
			if ( ! $current || (int) $current->get_id() !== (int) $step ) { throw new RuntimeException( 'VIEWER_STEP_READBACK' ); }
		} elseif ( 'cleanup' === $op ) {
			if ( ! $state ) { wp_send_json_success( array( 'absent' => true ) ); }
			if ( ( $state['token'] ?? '' ) !== $token ) { throw new RuntimeException( 'STATE' ); }
			foreach ( $state['pages'] as $id ) {
				$p = get_post( $id );
				if ( $p && ! str_starts_with( $p->post_title, 'G014 synthetic ' . $token . ' ' ) ) { throw new RuntimeException( 'PAGE_IDENTITY' ); }
				if ( $p && ! wp_delete_post( $id, true ) ) { throw new RuntimeException( 'PAGE_DELETE' ); }
				if ( get_post( $id ) ) { throw new RuntimeException( 'PAGE_RESTORE' ); }
			}
			if ( $state['form'] ) {
				$f = GFAPI::get_form( $state['form'] );
				if ( $f && ( $f['title'] ?? '' ) !== 'G014 synthetic ' . $token ) { throw new RuntimeException( 'FORM_IDENTITY' ); }
				foreach ( $state['entries'] as $id ) {
					$e = GFAPI::get_entry( $id );
					if ( ! is_wp_error( $e ) ) {
						if ( (int) $e['form_id'] !== $state['form'] ) { throw new RuntimeException( 'ENTRY_IDENTITY' ); }
						GFAPI::delete_entry( $id );
					}
					if ( ! is_wp_error( GFAPI::get_entry( $id ) ) ) { throw new RuntimeException( 'ENTRY_DELETE' ); }
				}
				if ( $f ) { GFAPI::delete_form( $state['form'] ); }
				if ( GFAPI::get_form( $state['form'] ) ) { throw new RuntimeException( 'FORM_DELETE' ); }
			}
			require_once ABSPATH . 'wp-admin/includes/user.php';
			foreach ( array( 'actor', 'viewer' ) as $kind ) {
				$u = get_user_by( 'id', (int) $state[$kind] );
				if ( $u && $u->user_login !== 'pgrg014_' . $token . '_' . $kind ) { throw new RuntimeException( 'USER_IDENTITY' ); }
				if ( $u && ! wp_delete_user( $u->ID ) ) { throw new RuntimeException( 'USER_DELETE' ); }
				if ( $u && get_user_by( 'id', $u->ID ) ) { throw new RuntimeException( 'USER_RESTORE' ); }
			}
			delete_option( 'pgr_g014_temporary_fixture_state' );
			if ( get_option( 'pgr_g014_temporary_fixture_state', false ) !== false ) { throw new RuntimeException( 'STATE_DELETE' ); }
			wp_send_json_success( array( 'absent' => true ) );
		} else { throw new RuntimeException( 'OPERATION' ); }
		wp_send_json_success( $state );
	} catch ( Throwable $error ) {
		$reason = $error instanceof RuntimeException && preg_match( '/^[A-Z_]{1,32}$/D', $error->getMessage() ) ? $error->getMessage() : 'UNEXPECTED';
		wp_send_json_error( $reason, 409 );
	}
} );
