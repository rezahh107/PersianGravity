<?php
/**
 * Disposable REAL Gravity Forms form for USED / UNUSED module-disable checks.
 * This file only runs inside the WU008 pinned WordPress installation.
 */
defined( 'ABSPATH' ) || exit;
$root  = getenv( 'WU008_WP_PATH' );
$phase = getenv( 'PGR_DECISION_FIXTURE_PHASE' );
$dir   = getenv( 'PGR_DECISION_PRIVATE_DIR' );
$token = getenv( 'PGR_DECISION_FIXTURE_TOKEN' );
if ( ! $root || ! $dir || ! is_dir( $dir ) || is_link( $dir ) || realpath( ABSPATH ) !== realpath( $root ) ||
	! is_string( $token ) || ! preg_match( '/\A[a-f0-9]{32}\z/', $token ) ||
	! in_array( $phase, array( 'setup', 'release', 'cleanup', 'verify' ), true ) || ! class_exists( 'GFAPI' ) ) {
	throw new RuntimeException( 'Refusing module-decision fixture outside disposable licensed WU008 runtime.' );
}
$file  = $dir . '/ownership.json';
$title = 'WU008 synthetic module decision ' . $token;
$ids = static function () use ( $title ) {
	$found = array();
	foreach ( array( true, false ) as $active ) {
		foreach ( array( true, false ) as $trash ) {
			$forms = GFAPI::get_forms( $active, $trash );
			if ( ! is_array( $forms ) ) {
				throw new RuntimeException( 'Module-decision ownership discovery failed.' );
			}
			foreach ( $forms as $form ) {
				if ( $title === ( $form['title'] ?? null ) ) {
					$id = (int) ( $form['id'] ?? 0 );
					if ( $id < 1 ) {
						throw new RuntimeException( 'Module-decision invalid form identity.' );
					}
					$found[ $id ] = true;
				}
			}
		}
	}
	return array_keys( $found );
};
$read_state = static function () {
	return array(
		'iranian_currency' => PGR_Module_Registry::is_enabled( 'iranian_currency' ),
		'national_id'      => PGR_Module_Registry::is_enabled( 'national_id' ),
	);
};
if ( 'setup' === $phase ) {
	if ( file_exists( $file ) || is_link( $file ) || array() !== $ids() ) {
		throw new RuntimeException( 'Refusing ambiguous module-decision fixture ownership.' );
	}
	$states = $read_state();
	if ( array( 'iranian_currency' => true, 'national_id' => true ) !== $states ) {
		throw new RuntimeException( 'Expected modules not enabled at WU008 fixture start.' );
	}
	// Persist ownership and baseline before the first write to WordPress.
	// If add_form creates a form but fails to return its ID, recovery still has
	// a unique, previously absent title; no unrelated form is eligible.
	$record = array( 'token' => $token, 'original_states' => $states, 'site_locale' => get_option( 'WPLANG', false ) );
	if ( false !== $record['site_locale'] && ! is_string( $record['site_locale'] ) ) {
		throw new RuntimeException( 'Unexpected site locale baseline.' );
	}
	$encoded = wp_json_encode( $record );
	if ( ! is_string( $encoded ) ) {
		throw new RuntimeException( 'Cannot encode module-decision ownership.' );
	}
	// Atomic create (private parent supplied by the workflow). No form write
	// can occur before a complete, verified record is in place.
	$tmp = tempnam( $dir, '.decision-' );
	if ( false === $tmp ) {
		throw new RuntimeException( 'Cannot stage module-decision ownership.' );
	}
	try {
		if ( strlen( $encoded ) !== file_put_contents( $tmp, $encoded ) || $encoded !== file_get_contents( $tmp ) || ! chmod( $tmp, 0600 ) || ! link( $tmp, $file ) ) {
			throw new RuntimeException( 'Cannot persist module-decision ownership.' );
		}
	} finally {
		if ( ! unlink( $tmp ) ) {
			throw new RuntimeException( 'Cannot remove temporary ownership file.' );
		}
	}
	$form_id = GFAPI::add_form( array(
		'title'  => $title,
		'fields' => array(
			array( 'id' => 1, 'type' => 'pgr_national_id', 'label' => 'Disposable NID' ),
		),
	) );
	if ( ! is_int( $form_id ) || $form_id < 1 || array( $form_id ) !== $ids() ) {
		throw new RuntimeException( 'GFAPI could not confirm the disposable USED form.' );
	}
	$form = GFAPI::get_form( $form_id );
	if ( ! is_array( $form ) || $title !== ( $form['title'] ?? null ) || PGR_Module_Usage::USED !== PGR_Module_Usage::inspect( 'national_id' )['status'] ) {
		throw new RuntimeException( 'Saved form is not actually classified USED.' );
	}
	echo 'WU008_DECISION_FIXTURE_USED ' . $form_id;
	return;
}
if ( ! file_exists( $file ) && ! is_link( $file ) ) {
	if ( in_array( $phase, array( 'cleanup', 'verify' ), true ) && array() === $ids() ) {
		echo 'WU008_DECISION_FIXTURE_NO_OWNED_WRITE';
		return;
	}
	throw new RuntimeException( 'Module-decision ownership missing.' );
}
if ( is_link( $file ) || ! is_file( $file ) || filesize( $file ) > 4096 ) {
	throw new RuntimeException( 'Module-decision ownership is not a bounded regular file.' );
}
$data = json_decode( file_get_contents( $file ), true, 512, JSON_THROW_ON_ERROR );
if ( ! is_array( $data ) || array_keys( $data ) !== array( 'token', 'original_states', 'site_locale' ) ||
	$token !== $data['token'] || array( 'iranian_currency' => true, 'national_id' => true ) !== $data['original_states'] ||
	( false !== $data['site_locale'] && ! is_string( $data['site_locale'] ) ) ) {
	throw new RuntimeException( 'Module-decision ownership identity mismatch.' );
}
if ( 'verify' === $phase ) {
	if ( array() !== $ids() || $read_state() !== $data['original_states'] || get_option( 'WPLANG', false ) !== $data['site_locale'] ) {
		throw new RuntimeException( 'Fresh module-decision cleanup verification failed.' );
	}
	echo 'WU008_DECISION_FIXTURE_FRESH_READBACK';
	return;
}
$failure = false;
try {
	$owned = $ids();
	if ( count( $owned ) > 1 ) {
		throw new RuntimeException( 'Ambiguous module-decision form identity.' );
	}
	foreach ( $owned as $form_id ) {
		$form = GFAPI::get_form( $form_id );
		if ( ! is_array( $form ) || $title !== ( $form['title'] ?? null ) ) {
			throw new RuntimeException( 'Module-decision ownership changed.' );
		}
		// These fixtures never submit entries. Unexpected entries are not owned
		// by this cleanup, and a form containing them must be retained.
		foreach ( array( 'active', 'spam', 'trash' ) as $status ) {
			$entries = GFAPI::get_entries( $form_id, array( 'status' => $status ), null, array( 'offset' => 0, 'page_size' => 1 ) );
			if ( array() !== $entries ) {
				throw new RuntimeException( 'Module-decision form has entries or entry state is unknown.' );
			}
		}
		if ( true !== GFAPI::delete_form( $form_id ) || GFAPI::get_form( $form_id ) ) {
			throw new RuntimeException( 'Failed to confirm disposable form deletion.' );
		}
	}
	if ( array() !== $ids() ) {
		throw new RuntimeException( 'Owned form remains after cleanup.' );
	}
} catch ( Throwable $e ) {
	$failure = true;
}
if ( 'release' === $phase ) {
	if ( $failure || PGR_Module_Usage::UNUSED !== PGR_Module_Usage::inspect( 'national_id' )['status'] ) {
		throw new RuntimeException( 'Disposable USED fixture was not released to UNUSED.' );
	}
	echo 'WU008_DECISION_FIXTURE_UNUSED';
	return;
}
// Even if form cleanup fails, restore separately owned state, but never
// report full cleanup success after a failed or unverified operation.
foreach ( $data['original_states'] as $id => $enabled ) {
	try {
		PGR_Module_Registry::set_enabled( $id, $enabled );
		if ( PGR_Module_Registry::is_enabled( $id ) !== $enabled ) {
			$failure = true;
		}
	} catch ( Throwable $e ) {
		$failure = true;
	}
}
try {
	if ( false === $data['site_locale'] ) {
		delete_option( 'WPLANG' );
	} else {
		update_option( 'WPLANG', $data['site_locale'] );
	}
	if ( get_option( 'WPLANG', false ) !== $data['site_locale'] ) {
		$failure = true;
	}
} catch ( Throwable $e ) {
	$failure = true;
}
if ( $failure || $read_state() !== $data['original_states'] || array() !== $ids() ) {
	throw new RuntimeException( 'Module-decision cleanup incomplete; ownership retained.' );
}
// Preserve the journal in private runner storage for a separate fresh-process
// readback. It is never copied into the upload staging directory.
echo 'WU008_DECISION_FIXTURE_RESTORED';
