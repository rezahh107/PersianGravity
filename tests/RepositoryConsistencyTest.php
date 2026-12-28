<?php

use PHPUnit\Framework\TestCase;

require_once dirname( __DIR__ ) . '/includes/class-pgr-module-registry.php';
require_once dirname( __DIR__ ) . '/admin/class-pgr-help-catalog.php';

final class RepositoryConsistencyTest extends TestCase {

	public function test_active_version_declarations_are_synchronized() {
		$root               = dirname( __DIR__ );
		$plugin             = file_get_contents( $root . '/persian-gravityforms.php' );
		$readme             = file_get_contents( $root . '/readme.txt' );
		$github             = file_get_contents( $root . '/README.md' );
		$agents             = file_get_contents( $root . '/AGENTS.md' );
		$languages_readme   = file_get_contents( $root . '/languages/README.md' );
		$architecture       = file_get_contents( $root . '/docs/ARCHITECTURE.md' );
		$localization       = file_get_contents( $root . '/docs/LOCALIZATION.md' );
		$pot                = file_get_contents( $root . '/languages/persian-gravityforms.pot' );
		$po                 = file_get_contents( $root . '/languages/persian-gravityforms-fa_IR.po' );
		$header_match       = array();
		$constant_match     = array();
		$stable_tag_match   = array();

		$this->assertSame( 1, preg_match( '/^ \* Version:\s*([^\r\n]+)$/m', $plugin, $header_match ) );
		$version = trim( $header_match[1] );
		$this->assertMatchesRegularExpression( '/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/', $version );

		$this->assertSame( 1, preg_match( "/define\\(\\s*'PGR_VERSION',\\s*'([^']+)'\\s*\\);/", $plugin, $constant_match ) );
		$this->assertSame( $version, $constant_match[1] );

		$this->assertSame( 1, preg_match( '/^Stable tag:\s*([^\r\n]+)$/m', $readme, $stable_tag_match ) );
		$this->assertSame( $version, trim( $stable_tag_match[1] ) );
		$this->assertStringContainsString( 'Current repository source exposes six bounded source-defined modules enabled by default for backward compatibility plus one bounded opt-in module', $readme );
		$this->assertStringNotContainsString( 'Version ' . $version . ' exposes six bounded source-defined modules enabled by default for backward compatibility plus one bounded opt-in module', $readme );
		$this->assertStringContainsString( '- Plugin version: `' . $version . '`', $github );
		$this->assertStringContainsString( 'Current repository source exposes six bounded default-enabled modules plus one bounded opt-in module', $github );
		$this->assertStringNotContainsString( 'PersianGravity ' . $version . ' exposes six bounded default-enabled modules plus one bounded opt-in module', $github );
		$this->assertStringContainsString( '- Version: `' . $version . '`', $agents );
		$this->assertStringContainsString( 'own-plugin text domain in ' . $version, $languages_readme );
		$this->assertStringContainsString( 'Version ' . $version . ' ships:', $languages_readme );
		$this->assertStringContainsString( '# Persian Gravity Forms Architecture — ' . $version, $architecture );
		$this->assertStringContainsString( 'active repository identity is **' . $version . '**', $localization );
		$this->assertStringContainsString( '"Project-Id-Version: Persian Gravity Forms ' . $version . '\\n"', $pot );
		$this->assertStringContainsString( '"Project-Id-Version: Persian Gravity Forms ' . $version . '\\n"', $po );
	}


	public function test_current_g008_documentation_matches_timeline_admission() {
		$root         = dirname( __DIR__ );
		$readme       = file_get_contents( $root . '/readme.txt' );
		$github       = file_get_contents( $root . '/README.md' );
		$architecture = file_get_contents( $root . '/docs/ARCHITECTURE.md' );

		foreach ( array( $readme, $github ) as $document ) {
			$this->assertStringContainsString( 'Entry Detail Submitted / Last Updated / Due / Expiration', $document );
			$this->assertStringContainsString( 'Timeline/history', $document );
			$this->assertStringContainsString( 'Print', $document );
			$this->assertStringContainsString( 'Status `due_date`', $document );
			$this->assertStringContainsString( 'Entry Detail Scheduled', $document );
			$this->assertStringContainsString( 'GravityView 3.3.4', $document );
			$this->assertStringContainsString( '`date_created`/`date_updated`', $document );
		}

		$this->assertStringContainsString( 'Print owns no independent calendar or digit-shaping engine', $readme );
		$this->assertStringContainsString( 'Print owns no independent calendar or digit-shaping engine', $github );
		$this->assertStringContainsString( 'Timeline/history and Print remain outside the Entry Detail digit adapter', $readme );
		$this->assertStringContainsString( 'Timeline/history and Print remain outside the Entry Detail digit adapter', $github );
		$this->assertStringNotContainsString( 'Timeline initial/stored event dates, and any independent Print date seam remain evidence-qualified final no-admission', $github );

		$this->assertStringContainsString( 'PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter', $architecture );
		$this->assertStringContainsString( 'PGR_Gravity_Flow_Timeline_Jalali_Presentation_Adapter', $architecture );
		$this->assertStringContainsString( 'PGR_GravityView_Jalali_Presentation_Adapter', $architecture );
		$this->assertStringContainsString( 'Print owns no independent calendar or compatibility engine', $architecture );
		$this->assertStringContainsString( 'Status `due_date` and Entry Detail Scheduled', $architecture );
		$this->assertStringContainsString( 'Timeline and Print remain outside the separate Entry Detail Persian-digit adapter', $architecture );
	}

	public function test_bounded_module_catalog_and_help_are_complete() {
		$modules = PGR_Module_Registry::all();
		$this->assertSame(
			array( 'national_id', 'jalali_date', 'jalali_presentation', 'iranian_address', 'digit_normalization', 'iranian_currency', 'structured_scanner' ),
			array_keys( $modules )
		);

		foreach ( $modules as $module ) {
			foreach ( array( 'label_fa', 'label_en', 'description_fa', 'description_en', 'help_topic' ) as $key ) {
				$this->assertArrayHasKey( $key, $module );
				$this->assertNotSame( '', trim( (string) $module[ $key ] ) );
			}
			foreach ( array( 'fa', 'en' ) as $lang ) {
				$topic = PGR_Help_Catalog::get( $module['help_topic'], $lang );
				$this->assertNotNull( $topic );
				$this->assertGreaterThan( 80, strlen( strip_tags( $topic['body'] ) ) );
			}
		}
	}

	public function test_persian_translation_assets_are_shipped() {
		$root = dirname( __DIR__ );
		$this->assertFileExists( $root . '/languages/persian-gravityforms.pot' );
		$this->assertFileExists( $root . '/languages/persian-gravityforms-fa_IR.po' );
		$this->assertFileExists( $root . '/languages/persian-gravityforms-fa_IR.mo' );
		$this->assertGreaterThan( 20, filesize( $root . '/languages/persian-gravityforms-fa_IR.mo' ) );
	}

	public function test_persian_translation_source_has_clean_bytes() {
		$root = dirname( __DIR__ );
		$po   = file_get_contents( $root . '/languages/persian-gravityforms-fa_IR.po' );

		$this->assertTrue( $this->has_clean_persian_gettext_bytes( $po ) );
		$this->assertTrue( $this->has_clean_persian_gettext_bytes( "msgid \"Hello\"\nmsgstr \"سلام\"\n" ) );

		$this->assertFalse( $this->has_clean_persian_gettext_bytes( "msgid \"Bad\"\nmsgstr \"\xC3\x28\"\n" ) );
		$this->assertFalse( $this->has_clean_persian_gettext_bytes( "msgid \"Bad\"\nmsgstr \"سلام\x01\"\n" ) );

		foreach ( array( 'Ø', 'Ù', 'Û', 'â€' ) as $signature ) {
			$this->assertFalse( $this->has_clean_persian_gettext_bytes( "msgid \"Bad\"\nmsgstr \"{$signature}\"\n" ) );
		}
	}

	public function test_module_admin_write_surface_is_post_nonce_capability_and_allowlist_based() {
		$admin = file_get_contents( dirname( __DIR__ ) . '/admin/class-pgr-product-admin.php' );
		$this->assertStringContainsString( "add_action( 'admin_post_pgr_module_toggle'", $admin );
		$this->assertStringContainsString( "check_admin_referer( 'pgr_module_toggle' )", $admin );
		$this->assertStringContainsString( 'current_user_can( PGR_Admin::CAPABILITY )', $admin );
		$this->assertStringContainsString( 'PGR_Module_Registry::exists( $module_id )', $admin );
		$this->assertStringContainsString( "'POST' !== strtoupper", $admin );
	}

	public function test_text_domain_remains_plugin_owned_only() {
		$root   = dirname( __DIR__ );
		$source = file_get_contents( $root . '/persian-gravityforms.php' )
			. file_get_contents( $root . '/admin/class-pgr-product-admin.php' )
			. file_get_contents( $root . '/includes/class-pgr-core.php' );
		$this->assertStringContainsString( 'persian-gravityforms', $source );
		$this->assertStringNotContainsString( 'load_textdomain_mofile', $source );
	}

	public function test_gitattributes_lf_policy_and_package_exclusions() {
		$root          = dirname( __DIR__ );
		$gitattributes = $root . '/.gitattributes';
		$this->assertFileExists( $gitattributes );

		$attributes = file_get_contents( $gitattributes );
		$this->assertIsString( $attributes );
		$this->assertStringNotContainsString( "\r", $attributes );

		$lines = preg_split( '/\n/', $attributes );
		$this->assertContains( '* text=auto eol=lf', $lines );
		$this->assertContains( '*.sh text eol=lf', $lines );
		$this->assertContains( '*.po text eol=lf', $lines );
		$this->assertContains( '*.mo binary', $lines );

		$distignore = file_get_contents( $root . '/.distignore' );
		$this->assertIsString( $distignore );
		$this->assertContains( '/.gitattributes', preg_split( '/\r?\n/', $distignore ) );

		$verify_script = file_get_contents( $root . '/tools/release/verify-production-package.sh' );
		$this->assertIsString( $verify_script );
		$this->assertStringContainsString( '"$PLUGIN_ROOT/.gitattributes"', $verify_script );
	}

	/**
	 * Validate the byte-level invariants required for the shipped Persian gettext source.
	 *
	 * This deliberately does not parse PO syntax; GNU gettext remains the format authority.
	 *
	 * @param string $content Candidate gettext source bytes.
	 * @return bool
	 */
	private function has_clean_persian_gettext_bytes( $content ) {
		if ( 1 !== preg_match( '//u', $content ) ) {
			return false;
		}

		if ( 1 === preg_match( '/[\x00-\x08\x0B\x0C\x0E-\x1F]/', $content ) ) {
			return false;
		}

		foreach ( array( 'Ø', 'Ù', 'Û', 'â€' ) as $signature ) {
			if ( false !== strpos( $content, $signature ) ) {
				return false;
			}
		}

		return true;
	}
}
