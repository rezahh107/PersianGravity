<?php
/** Bounded ownership and cleanup for the synthetic PGR12 fixture only. */
defined( 'ABSPATH' ) || exit;

function pgr12_fixture_token( $token ) {
	if ( ! is_string( $token ) || ! preg_match( '/\A[a-f0-9]{32}\z/', $token ) ) {
		throw new RuntimeException( 'PGR12_FIXTURE_TOKEN' );
	}
	return $token;
}
function pgr12_fixture_title( $token, $role ) {
	if ( ! in_array( $role, array( 'picker', 'other form', 'ordinary', 'ajax' ), true ) ) {
		throw new RuntimeException( 'PGR12_FIXTURE_ROLE' );
	}
	return 'PGR12 synthetic ' . $role . ' ' . pgr12_fixture_token( $token );
}
function pgr12_fixture_state() {
	$admin = get_user_by( 'login', 'runtime_admin' );
	if ( ! $admin instanceof WP_User ) {
		throw new RuntimeException( 'PGR12_ADMIN' );
	}
	return array(
		'admin' => (int) $admin->ID,
		'admin_locale' => get_user_meta( $admin->ID, 'locale', true ),
		'admin_locale_exists' => metadata_exists( 'user', $admin->ID, 'locale' ),
		'site_locale' => get_option( 'WPLANG', false ),
		'effective_locale' => get_locale(),
		'module' => PGR_Module_Registry::is_enabled( 'jalali_presentation' ),
	);
}
function pgr12_fixture_forms( $token ) {
	$titles = array( pgr12_fixture_title( $token, 'picker' ), pgr12_fixture_title( $token, 'other form' ) );
	$ids = array();
	foreach ( array( true, false ) as $active ) {
		foreach ( array( true, false ) as $trash ) {
			$forms = GFAPI::get_forms( $active, $trash );
			if ( ! is_array( $forms ) ) {
				throw new RuntimeException( 'PGR12_FORM_DISCOVERY' );
			}
			foreach ( $forms as $form ) {
				if ( in_array( $form['title'] ?? null, $titles, true ) ) {
					$id = (int) ( $form['id'] ?? 0 );
					if ( $id < 1 ) {
						throw new RuntimeException( 'PGR12_FORM_IDENTITY' );
					}
					$ids[ $id ] = $form['title'];
				}
			}
		}
	}
	return $ids;
}
function pgr12_fixture_pages( $token ) {
	$ids = array();
	foreach ( array( 'ordinary', 'ajax' ) as $role ) {
		$title = pgr12_fixture_title( $token, $role );
		$posts = get_posts( array( 'post_type' => 'page', 'title' => $title,
			'post_status' => array_values( get_post_stati() ), 'numberposts' => -1, 'suppress_filters' => true ) );
		if ( ! is_array( $posts ) ) {
			throw new RuntimeException( 'PGR12_PAGE_DISCOVERY' );
		}
		foreach ( $posts as $post ) {
			if ( ! $post instanceof WP_Post || 'page' !== $post->post_type || $title !== $post->post_title || (int) $post->ID < 1 ) {
				throw new RuntimeException( 'PGR12_PAGE_IDENTITY' );
			}
			$ids[ (int) $post->ID ] = $title;
		}
	}
	return $ids;
}
function pgr12_fixture_entries( $form_id ) {
	$ids = array();
	foreach ( array( 'active', 'spam', 'trash' ) as $status ) {
		for ( $offset = 0; ; $offset += 100 ) {
			$entries = GFAPI::get_entries( $form_id, array( 'status' => $status ), array( 'key' => 'id', 'direction' => 'ASC' ), array( 'offset' => $offset, 'page_size' => 100 ) );
			if ( ! is_array( $entries ) ) {
				throw new RuntimeException( 'PGR12_ENTRY_DISCOVERY' );
			}
			foreach ( $entries as $entry ) {
				$id = (int) ( $entry['id'] ?? 0 );
				if ( $id < 1 || (int) ( $entry['form_id'] ?? 0 ) !== $form_id || isset( $ids[ $id ] ) ) {
					throw new RuntimeException( 'PGR12_ENTRY_IDENTITY' );
				}
				$ids[ $id ] = true;
			}
			if ( count( $entries ) < 100 ) {
				break;
			}
		}
	}
	return array_keys( $ids );
}
function pgr12_fixture_cleanup( $token, $baseline ) {
	pgr12_fixture_token( $token );
	$checks = array();
	$run = static function ( $name, $action ) use ( &$checks ) {
		try {
			$result = $action();
			$checks[] = array( 'name' => $name, 'status' => true === $result ? 'PASS' : 'NOT_PROVEN' );
			return true === $result;
		} catch ( Throwable $error ) {
			$checks[] = array( 'name' => $name, 'status' => 'NOT_PROVEN' );
			return false;
		}
	};
	$forms = array();
	$pages = array();
	$run( 'discover-forms', static function () use ( $token, &$forms ) { $forms = pgr12_fixture_forms( $token ); return true; } );
	$run( 'discover-pages', static function () use ( $token, &$pages ) { $pages = pgr12_fixture_pages( $token ); return true; } );
	foreach ( $pages as $id => $title ) {
		$run( 'page-' . $id, static function () use ( $id, $title ) {
			$post = get_post( $id );
			if ( ! $post instanceof WP_Post || $post->post_title !== $title || 'page' !== $post->post_type ) { return false; }
			return (bool) wp_delete_post( $id, true ) && null === get_post( $id );
		} );
	}
	foreach ( $forms as $id => $title ) {
		$entry_ids = array();
		$identified = $run( 'entries-discover-' . $id, static function () use ( $id, $title, &$entry_ids ) {
			$form = GFAPI::get_form( $id );
			if ( ! is_array( $form ) || $title !== ( $form['title'] ?? null ) ) { return false; }
			$entry_ids = pgr12_fixture_entries( $id );
			return true;
		} );
		if ( ! $identified ) { continue; }
		$entries_removed = true;
		foreach ( $entry_ids as $entry_id ) {
			$ok = $run( 'entry-' . $entry_id, static function () use ( $entry_id, $id ) {
				$entry = GFAPI::get_entry( $entry_id );
				if ( ! is_array( $entry ) || (int) ( $entry['form_id'] ?? 0 ) !== $id ) { return false; }
				$result = GFAPI::delete_entry( $entry_id );
				$read = GFAPI::get_entry( $entry_id );
				return true === $result && is_wp_error( $read ) && 'not_found' === $read->get_error_code();
			} );
			$entries_removed = $entries_removed && $ok;
		}
		$empty = $run( 'entries-empty-' . $id, static function () use ( $id ) { return array() === pgr12_fixture_entries( $id ); } );
		// Retain the owning form if entry ownership or absence was not proved.
		if ( ! $entries_removed || ! $empty ) { continue; }
		$run( 'form-' . $id, static function () use ( $id, $title ) {
			$form = GFAPI::get_form( $id );
			return is_array( $form ) && $title === ( $form['title'] ?? null ) && true === GFAPI::delete_form( $id ) && false === (bool) GFAPI::get_form( $id );
		} );
	}
	$run( 'pages-absent', static function () use ( $token ) { return array() === pgr12_fixture_pages( $token ); } );
	$run( 'forms-absent', static function () use ( $token ) { return array() === pgr12_fixture_forms( $token ); } );
	$valid = $run( 'baseline-identity', static function () use ( $baseline ) {
		$current = pgr12_fixture_state();
		return is_array( $baseline ) && array_keys( $current ) === array_keys( $baseline ) &&
			$current['admin'] === $baseline['admin'] && is_bool( $baseline['module'] ) &&
			is_bool( $baseline['admin_locale_exists'] ) && is_string( $baseline['admin_locale'] ) &&
			( false === $baseline['site_locale'] || is_string( $baseline['site_locale'] ) ) && is_string( $baseline['effective_locale'] );
	} );
	if ( $valid ) {
		$run( 'restore-site', static function () use ( $baseline ) {
			if ( false === $baseline['site_locale'] ) { delete_option( 'WPLANG' ); }
			else { update_option( 'WPLANG', $baseline['site_locale'] ); }
			return get_option( 'WPLANG', false ) === $baseline['site_locale'];
		} );
		$run( 'restore-user', static function () use ( $baseline ) {
			if ( $baseline['admin_locale_exists'] ) { update_user_meta( $baseline['admin'], 'locale', $baseline['admin_locale'] ); }
			else { delete_user_meta( $baseline['admin'], 'locale' ); }
			return get_user_meta( $baseline['admin'], 'locale', true ) === $baseline['admin_locale'] && metadata_exists( 'user', $baseline['admin'], 'locale' ) === $baseline['admin_locale_exists'];
		} );
		$run( 'restore-module', static function () use ( $baseline ) {
			PGR_Module_Registry::set_enabled( 'jalali_presentation', $baseline['module'] );
			return PGR_Module_Registry::is_enabled( 'jalali_presentation' ) === $baseline['module'];
		} );
	}
	// Effective locale and full state must also be read back in a fresh CLI process.
	return array( 'checks' => $checks, 'pass' => ! in_array( 'NOT_PROVEN', array_column( $checks, 'status' ), true ) );
}
