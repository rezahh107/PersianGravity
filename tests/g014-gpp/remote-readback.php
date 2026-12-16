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
				);
			} catch ( Throwable $error ) {
				$result = array( 'status' => 'unavailable' );
			}
			echo '<div class="wrap"><h1>PGR G014 readback</h1><pre id="pgr-g014-readback">' . esc_html( wp_json_encode( $result ) ) . '</pre></div>';
		}
	);
} );
