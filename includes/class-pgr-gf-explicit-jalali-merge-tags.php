<?php
/**
 * Explicit human-readable Jalali Merge Tags for Gravity Forms.
 *
 * Native merge tags and all persistence remain under Gravity Forms ownership.
 *
 * @package PersianGravityForms
 */
defined( 'ABSPATH' ) || exit;

final class PGR_GF_Explicit_Jalali_Merge_Tags {

	/** Owned Gravity Forms merge-tag group key. */
	public const PICKER_GROUP_KEY = 'pgr_jalali_dates';

	/** Persian group heading shown in the native Merge Tags selector. */
	public const PICKER_GROUP_LABEL = 'تاریخ‌های جلالی';

	/** Qualified native message-editor target element ID. */
	public const PICKER_TARGET_ELEMENT_ID = '_gform_setting_message';

	/** Gravity Forms admin bundle owning native merge-tag dropdown construction. */
	private const ADMIN_SCRIPT_HANDLE = 'gform_gravityforms_admin';

	/** Candidate admin stylesheet handles for scoped Jalali-group RTL alignment. */
	private const ADMIN_STYLE_HANDLES = array( 'gform_admin', 'gform_settings', 'common', 'wp-admin' );

	/** Supported Gravity Forms admin subpages hosting the qualified message editor. */
	private const SUPPORTED_ADMIN_PAGES = array( 'notification_edit', 'confirmation' );

	/** Idempotent post-bundle trigger retrying registration if window.gform loads after before-inline execution. */
	public const PICKER_RETRY_SCRIPT = 'if(window&&typeof window.__pgr_jdate_picker_retry==="function"){window.__pgr_jdate_picker_retry();}';

	/** Scoped RTL rules affecting only Jalali merge-tag items and groups; plain selector separated from :has(). */
	private const PICKER_RTL_CSS = '[data-js-input-id="_gform_setting_message"] button[data-value^="{pgr_jdate_"],.gform-dropdown button[data-value^="{pgr_jdate_"]{direction:rtl;text-align:right;}'
		. '[data-js-input-id="_gform_setting_message"] li.gform-dropdown__group:has(button[data-value^="{pgr_jdate_"]){direction:rtl;text-align:right;}'
		. '.gform-dropdown li.gform-dropdown__group:has(button[data-value^="{pgr_jdate_"]){direction:rtl;text-align:right;}';

	/**
	 * Authoritative G-011 system-date token families and readable Persian labels.
	 *
	 * Each family maps its three existing suffixes ('', '_date', '_time') to labels
	 * that explicitly distinguish date-time, date-only, and time-only outputs.
	 *
	 * @var array<string,array<string,string>>
	 */
	private const SYSTEM_TAG_LABELS = array(
		'created' => array(
			''      => 'تاریخ و ساعت ثبت',
			'_date' => 'تاریخ ثبت',
			'_time' => 'ساعت ثبت',
		),
		'updated' => array(
			''      => 'تاریخ و ساعت آخرین ویرایش',
			'_date' => 'تاریخ آخرین ویرایش',
			'_time' => 'ساعت آخرین ویرایش',
		),
		'payment' => array(
			''      => 'تاریخ و ساعت پرداخت',
			'_date' => 'تاریخ پرداخت',
			'_time' => 'ساعت پرداخت',
		),
		'today'   => array(
			''      => 'تاریخ و ساعت فعلی',
			'_date' => 'تاریخ امروز',
			'_time' => 'ساعت فعلی',
		),
	);

	/** @var bool Whether hooks() registered the post-native replacement filter. */
	private static $replace_hook_registered = false;

	/** Register the post-native custom-tag processor and bounded native picker seam. */
	public function hooks(): void {
		add_filter( 'gform_replace_merge_tags', array( __CLASS__, 'replace' ), 10, 7 );
		self::$replace_hook_registered = true;
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'register_picker' ), 999 );
	}

	/**
	 * Supply the Persian Jalali merge-tag group to qualified native message editors.
	 *
	 * Eligibility is capability-based and respects existing module, locale, form,
	 * editor-target, and rendering contracts without relying on exact host version
	 * equality. Native behavior is retained whenever any prerequisite is absent or
	 * behaviorally incompatible.
	 */
	public static function register_picker(): void {
		if (
			! class_exists( 'PGR_Module_Registry', false ) ||
			! PGR_Module_Registry::is_enabled( 'jalali_presentation' ) ||
			! function_exists( 'get_locale' ) ||
			'fa_IR' !== get_locale() ||
			! self::has_rendering_capability() ||
			! self::has_compatible_host_capabilities()
		) {
			return;
		}

		try {
			if ( true !== GFCommon::current_user_can_any( 'gravityforms_edit_forms' ) ) {
				return;
			}

			$page = GFForms::get_page();
			if ( ! is_string( $page ) || ! in_array( $page, self::SUPPORTED_ADMIN_PAGES, true ) ) {
				return;
			}

			if ( true !== wp_script_is( self::ADMIN_SCRIPT_HANDLE, 'enqueued' ) ) {
				return;
			}

			$form_id = self::resolve_requested_form_id();
			if ( null === $form_id ) {
				return;
			}

			$form = GFAPI::get_form( $form_id );
			if ( ! is_array( $form ) || self::parse_positive_int( $form['id'] ?? null ) !== $form_id ) {
				return;
			}

			$catalog = self::build_picker_catalog( $form, $form_id );
			$script  = self::build_picker_inline_script( $catalog );
			if ( null === $script ) {
				return;
			}

			if ( ! wp_add_inline_script( self::ADMIN_SCRIPT_HANDLE, $script, 'before' ) ) {
				return;
			}

			wp_add_inline_script( self::ADMIN_SCRIPT_HANDLE, self::PICKER_RETRY_SCRIPT, 'after' );
			self::attach_picker_rtl_style();
		} catch ( Throwable $exception ) {
			unset( $exception );
			return;
		}
	}

	/**
	 * Return the authoritative 12 G-011 system-date merge-tag definitions.
	 *
	 * @return array<int,array{tag:string,label:string}>
	 */
	public static function system_merge_tags(): array {
		$tags = array();
		foreach ( self::SYSTEM_TAG_LABELS as $source => $variants ) {
			foreach ( $variants as $suffix => $label ) {
				$tags[] = array(
					'tag'   => '{pgr_jdate_' . $source . $suffix . '}',
					'label' => $label,
				);
			}
		}
		return $tags;
	}

	/**
	 * Format an eligible native Gregorian Date field's G-011 token.
	 *
	 * @param int $field_id Positive integer Gravity Forms Date field ID.
	 * @return string
	 */
	public static function field_merge_tag( int $field_id ): string {
		return '{pgr_jdate_field_' . $field_id . '}';
	}

	/**
	 * Build the complete Jalali merge-tag group catalog for a validated form.
	 *
	 * @param array<string,mixed> $form    Validated Gravity Forms form definition.
	 * @param int                 $form_id Validated positive form ID.
	 * @return array{label:string,tags:array<int,array{tag:string,label:string}>}
	 */
	public static function build_picker_catalog( array $form, int $form_id ): array {
		return array(
			'label' => self::PICKER_GROUP_LABEL,
			'tags'  => array_merge(
				self::system_merge_tags(),
				self::eligible_date_field_tags( $form, $form_id )
			),
		);
	}

	/**
	 * Return the inline JS template that verifies the client-side Gravity Forms
	 * filter and grouped-picker behavioral contracts before adding the Jalali group.
	 *
	 * @return string
	 */
	public static function picker_inline_script_template(): string {
		return '(function(window,document,catalog){' . "\n"
			. "\t" . '"use strict";' . "\n"
			. "\t" . 'try{' . "\n"
			. "\t\t" . 'if(!window||!catalog||typeof catalog.label!=="string"||!Array.isArray(catalog.tags)){' . "\n"
			. "\t\t\t" . 'return;' . "\n"
			. "\t\t" . '}' . "\n"
			. "\t\t" . 'var cloneCatalog=function(source){' . "\n"
			. "\t\t\t" . 'var tags=[];' . "\n"
			. "\t\t\t" . 'for(var i=0;i<source.tags.length;i++){' . "\n"
			. "\t\t\t\t" . 'var item=source.tags[i];' . "\n"
			. "\t\t\t\t" . 'if(item&&typeof item.tag==="string"&&item.tag!==""&&typeof item.label==="string"){' . "\n"
			. "\t\t\t\t\t" . 'tags.push({tag:item.tag,label:item.label});' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t" . '}' . "\n"
			. "\t\t\t" . 'return {label:source.label,tags:tags};' . "\n"
			. "\t\t" . '};' . "\n"
			. "\t\t" . 'var hasCompatibleTargetEditor=function(){' . "\n"
			. "\t\t\t" . 'if(!document||typeof document.getElementById!=="function"){' . "\n"
			. "\t\t\t\t" . 'return false;' . "\n"
			. "\t\t\t" . '}' . "\n"
			. "\t\t\t" . 'var target=document.getElementById("_gform_setting_message");' . "\n"
			. "\t\t\t" . 'if(!target){' . "\n"
			. "\t\t\t\t" . 'return document.readyState==="loading";' . "\n"
			. "\t\t\t" . '}' . "\n"
			. "\t\t\t" . 'if(target.isContentEditable===true){' . "\n"
			. "\t\t\t\t" . 'return true;' . "\n"
			. "\t\t\t" . '}' . "\n"
			. "\t\t\t" . 'var tagName=typeof target.tagName==="string"?target.tagName.toUpperCase():"";' . "\n"
			. "\t\t\t" . 'if(tagName==="TEXTAREA"){' . "\n"
			. "\t\t\t\t" . 'return typeof target.value==="string";' . "\n"
			. "\t\t\t" . '}' . "\n"
			. "\t\t\t" . 'if(tagName==="INPUT"){' . "\n"
			. "\t\t\t\t" . 'var inputType=typeof target.type==="string"?target.type.toLowerCase():"text";' . "\n"
			. "\t\t\t\t" . 'return (inputType===""||inputType==="text"||inputType==="search"||inputType==="url")&&typeof target.value==="string";' . "\n"
			. "\t\t\t" . '}' . "\n"
			. "\t\t\t" . 'return false;' . "\n"
			. "\t\t" . '};' . "\n"
			. "\t\t" . 'var coreGroupKeys={ungrouped:1,required:1,optional:1,pricing:1,other:1,custom:1};' . "\n"
			. "\t\t" . 'var hasCompatibleGroupsContract=function(groups){' . "\n"
			. "\t\t\t" . 'if(!groups||typeof groups!=="object"||Array.isArray(groups)||!Object.isExtensible(groups)){' . "\n"
			. "\t\t\t\t" . 'return false;' . "\n"
			. "\t\t\t" . '}' . "\n"
			. "\t\t\t" . 'var keys=Object.keys(groups);' . "\n"
			. "\t\t\t" . 'if(keys.length===0){' . "\n"
			. "\t\t\t\t" . 'return false;' . "\n"
			. "\t\t\t" . '}' . "\n"
			. "\t\t\t" . 'var nativeGroupCount=0;' . "\n"
			. "\t\t\t" . 'var labeledGroupCount=0;' . "\n"
			. "\t\t\t" . 'var nativeTagCount=0;' . "\n"
			. "\t\t\t" . 'for(var i=0;i<keys.length;i++){' . "\n"
			. "\t\t\t\t" . 'var key=keys[i];' . "\n"
			. "\t\t\t\t" . 'if(key==="pgr_jalali_dates"){' . "\n"
			. "\t\t\t\t\t" . 'continue;' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . 'var isCore=Object.prototype.hasOwnProperty.call(coreGroupKeys,key);' . "\n"
			. "\t\t\t\t" . 'var group=groups[key];' . "\n"
			. "\t\t\t\t" . 'if(!group||typeof group!=="object"||Array.isArray(group)||!Array.isArray(group.tags)){' . "\n"
			. "\t\t\t\t\t" . 'if(isCore){return false;}' . "\n"
			. "\t\t\t\t\t" . 'continue;' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . 'var isStringLabel=typeof group.label==="string";' . "\n"
			. "\t\t\t\t" . 'if(!isStringLabel&&group.label!==false&&group.label!==null&&typeof group.label!=="undefined"){' . "\n"
			. "\t\t\t\t\t" . 'if(isCore){return false;}' . "\n"
			. "\t\t\t\t\t" . 'continue;' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . 'var groupValid=true;' . "\n"
			. "\t\t\t\t" . 'var groupTagCount=0;' . "\n"
			. "\t\t\t\t" . 'for(var j=0;j<group.tags.length;j++){' . "\n"
			. "\t\t\t\t\t" . 'var entry=group.tags[j];' . "\n"
			. "\t\t\t\t\t" . 'if(!entry||typeof entry!=="object"||Array.isArray(entry)||typeof entry.tag!=="string"||(typeof entry.label!=="string"&&typeof entry.label!=="number")){' . "\n"
			. "\t\t\t\t\t\t" . 'if(isCore){return false;}' . "\n"
			. "\t\t\t\t\t\t" . 'groupValid=false;' . "\n"
			. "\t\t\t\t\t\t" . 'break;' . "\n"
			. "\t\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t\t" . 'if(entry.tag!==""){' . "\n"
			. "\t\t\t\t\t\t" . 'groupTagCount++;' . "\n"
			. "\t\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . 'if(!groupValid){' . "\n"
			. "\t\t\t\t\t" . 'continue;' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . 'nativeGroupCount++;' . "\n"
			. "\t\t\t\t" . 'if(isStringLabel){' . "\n"
			. "\t\t\t\t\t" . 'labeledGroupCount++;' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . 'nativeTagCount+=groupTagCount;' . "\n"
			. "\t\t\t" . '}' . "\n"
			. "\t\t\t" . 'return nativeGroupCount>0&&labeledGroupCount>0&&nativeTagCount>0;' . "\n"
			. "\t\t" . '};' . "\n"
			. "\t\t" . 'window.__pgr_jdate_picker_catalog=cloneCatalog(catalog);' . "\n"
			. "\t\t" . 'var attemptRegister=function(){' . "\n"
			. "\t\t\t" . 'try{' . "\n"
			. "\t\t\t\t" . 'var gform=window.gform;' . "\n"
			. "\t\t\t\t" . 'if(!gform||typeof gform!=="object"||typeof gform.addFilter!=="function"||typeof gform.applyFilters!=="function"){' . "\n"
			. "\t\t\t\t\t" . 'return false;' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . 'if(gform.__pgr_jdate_picker_registered===true){' . "\n"
			. "\t\t\t\t\t" . 'window.__pgr_jdate_picker_retry=null;' . "\n"
			. "\t\t\t\t\t" . 'return true;' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . 'var probeHook="__pgr_jdate_picker_contract_probe__";' . "\n"
			. "\t\t\t\t" . 'var probeValue={};' . "\n"
			. "\t\t\t\t" . 'var probeMatched=false;' . "\n"
			. "\t\t\t\t" . 'gform.addFilter(probeHook,function(candidate,elementId){' . "\n"
			. "\t\t\t\t\t" . 'probeMatched=candidate===probeValue&&elementId==="_gform_setting_message";' . "\n"
			. "\t\t\t\t\t" . 'return candidate;' . "\n"
			. "\t\t\t\t" . '},10,"pgr_jalali_picker_probe");' . "\n"
			. "\t\t\t\t" . 'var probeResult=gform.applyFilters(probeHook,probeValue,"_gform_setting_message");' . "\n"
			. "\t\t\t\t" . 'if(typeof gform.removeFilter==="function"){' . "\n"
			. "\t\t\t\t\t" . 'gform.removeFilter(probeHook,10,"pgr_jalali_picker_probe");' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . 'if(!probeMatched||probeResult!==probeValue){' . "\n"
			. "\t\t\t\t\t" . 'return false;' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . 'gform.addFilter("gform_merge_tags",function(groups,elementId){' . "\n"
			. "\t\t\t\t\t" . 'try{' . "\n"
			. "\t\t\t\t\t\t" . 'if(elementId!=="_gform_setting_message"){' . "\n"
			. "\t\t\t\t\t\t\t" . 'return groups;' . "\n"
			. "\t\t\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t\t\t" . 'var activeCatalog=window.__pgr_jdate_picker_catalog;' . "\n"
			. "\t\t\t\t\t\t" . 'if(!activeCatalog||!Array.isArray(activeCatalog.tags)||activeCatalog.tags.length===0||!hasCompatibleTargetEditor()||!hasCompatibleGroupsContract(groups)){' . "\n"
			. "\t\t\t\t\t\t\t" . 'return groups;' . "\n"
			. "\t\t\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t\t\t" . 'groups.pgr_jalali_dates=cloneCatalog(activeCatalog);' . "\n"
			. "\t\t\t\t\t\t" . 'return groups;' . "\n"
			. "\t\t\t\t\t" . '}catch(err){' . "\n"
			. "\t\t\t\t\t\t" . 'return groups;' . "\n"
			. "\t\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . '},10,"pgr_jalali_dates");' . "\n"
			. "\t\t\t\t" . 'gform.__pgr_jdate_picker_registered=true;' . "\n"
			. "\t\t\t\t" . 'window.__pgr_jdate_picker_retry=null;' . "\n"
			. "\t\t\t\t" . 'return true;' . "\n"
			. "\t\t\t" . '}catch(err){' . "\n"
			. "\t\t\t\t" . 'return false;' . "\n"
			. "\t\t\t" . '}' . "\n"
			. "\t\t" . '};' . "\n"
			. "\t\t" . 'if(attemptRegister()){' . "\n"
			. "\t\t\t" . 'return;' . "\n"
			. "\t\t" . '}' . "\n"
			. "\t\t" . 'window.__pgr_jdate_picker_retry=attemptRegister;' . "\n"
			. "\t\t" . 'if(document&&document.readyState==="loading"&&typeof document.addEventListener==="function"){' . "\n"
			. "\t\t\t" . 'document.addEventListener("DOMContentLoaded",function(){' . "\n"
			. "\t\t\t\t" . 'if(window.__pgr_jdate_picker_retry===attemptRegister){' . "\n"
			. "\t\t\t\t\t" . 'attemptRegister();' . "\n"
			. "\t\t\t\t\t" . 'if(window.__pgr_jdate_picker_retry===attemptRegister){' . "\n"
			. "\t\t\t\t\t\t" . 'window.__pgr_jdate_picker_retry=null;' . "\n"
			. "\t\t\t\t\t" . '}' . "\n"
			. "\t\t\t\t" . '}' . "\n"
			. "\t\t\t" . '},{once:true});' . "\n"
			. "\t\t" . '}' . "\n"
			. "\t" . '}catch(err){' . "\n"
			. "\t\t" . 'return;' . "\n"
			. "\t" . '}' . "\n"
			. '})(window,document,__PGR_JALALI_PICKER_CATALOG__);';
	}

	/**
	 * Replace only the deliberately namespaced tags. No second native render.
	 *
	 * @param mixed $text       Rendered Merge Tag text.
	 * @param mixed $form       The host form.
	 * @param mixed $entry      The host entry.
	 * @param bool  $url_encode The host requested URL encoding.
	 * @param bool  $esc_html   The host requested HTML escaping.
	 * @param bool  $nl2br      The host requested newline formatting.
	 * @param string $format    Host output format.
	 * @return mixed
	 */
	public static function replace( $text, $form, $entry, $url_encode, $esc_html, $nl2br, $format ) {
		unset( $nl2br );
		if (
			! is_string( $text ) || false === strpos( $text, '{pgr_jdate_' ) ||
			! is_array( $form ) || ! is_array( $entry ) ||
			'fa_IR' !== get_locale() ||
			! class_exists( 'PGR_Jalali_Presentation', false )
		) {
			return $text;
		}

		return preg_replace_callback(
			'/\{pgr_jdate_(created|updated|payment|today)(?:_(date|time))?\}|\{pgr_jdate_field_([1-9][0-9]*)\}/',
			static function ( $tag_match ) use ( $form, $entry, $url_encode, $esc_html, $format ) {
				$value = isset( $tag_match[3] ) && '' !== $tag_match[3]
					? self::date_field( $form, $entry, (int) $tag_match[3] )
					: self::system_date( $entry, $tag_match[1], $tag_match[2] ?? '' );

				// Null means unsafe/unavailable: leave the explicit token visible.
				if ( null === $value ) {
					return $tag_match[0];
				}
				if ( $url_encode || 'url' === $format ) {
					return rawurlencode( $value );
				}
				return $esc_html ? esc_html( $value ) : $value;
			},
			$text
		);
	}

	/**
	 * Convert an authoritative system instant, using the existing G-008 facade.
	 */
	private static function system_date( array $entry, string $source, string $part ): ?string {
		if ( 'today' === $source ) {
			$instant = new DateTimeImmutable( 'now', new DateTimeZone( 'UTC' ) );
		} else {
			$key = array(
				'created' => 'date_created',
				'updated' => 'date_updated',
				'payment' => 'payment_date',
			)[ $source ] ?? '';
			$raw = $entry[ $key ] ?? null;
			if ( ( null === $raw || '' === $raw ) && 'payment' === $source ) {
				return '';
			}
			if ( ! is_string( $raw ) ) {
				return null;
			}
			$instant = self::parse_utc( $raw );
			if ( null === $instant ) {
				return null;
			}
		}

		$presented = PGR_Jalali_Presentation::format_datetime( $instant );
		if ( null === $presented ) {
			return null;
		}
		$pieces = explode( '، ', $presented, 2 );
		if ( 'date' === $part ) {
			return $pieces[0];
		}
		if ( 'time' === $part ) {
			return $pieces[1] ?? null;
		}
		return $presented;
	}

	/**
	 * Read a persisted native Gregorian Date field; never infer from text shape.
	 */
	private static function date_field( array $form, array $entry, int $id ): ?string {
		foreach ( (array) ( $form['fields'] ?? array() ) as $field ) {
			if ( ! $field instanceof GF_Field_Date || (int) $field->id !== $id ) {
				continue;
			}
			$raw = $entry[ (string) $id ] ?? null;
			if ( ! is_string( $raw ) || '' === $raw ) {
				return null;
			}
			// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- GF Date property.
			$parts = GFCommon::parse_date( $raw, $field->dateFormat );
			if ( ! is_array( $parts ) || ! isset( $parts['year'], $parts['month'], $parts['day'] ) ) {
				return null;
			}
			$year  = (int) $parts['year'];
			$month = (int) $parts['month'];
			$day   = (int) $parts['day'];
			return checkdate( $month, $day, $year )
				? PGR_Jalali_Presentation::format_date( $year, $month, $day )
				: null;
		}
		return null;
	}

	/** Parse only strict UTC Gravity Forms Entry/system timestamps. */
	private static function parse_utc( string $raw ): ?DateTimeImmutable {
		$instant = DateTimeImmutable::createFromFormat( '!Y-m-d H:i:s', $raw, new DateTimeZone( 'UTC' ) );
		$errors  = DateTimeImmutable::getLastErrors();
		if (
			false === $instant ||
			( is_array( $errors ) && ( $errors['warning_count'] || $errors['error_count'] ) ) ||
			$instant->format( 'Y-m-d H:i:s' ) !== $raw
		) {
			return null;
		}
		return $instant;
	}

	/**
	 * Build the encoded inline script for wp_add_inline_script().
	 *
	 * @param array{label:string,tags:array<int,array{tag:string,label:string}>} $catalog Picker group catalog.
	 * @return string|null
	 */
	private static function build_picker_inline_script( array $catalog ): ?string {
		if ( empty( $catalog['tags'] ) || ! is_array( $catalog['tags'] ) ) {
			return null;
		}

		$encoded = wp_json_encode(
			$catalog,
			JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
		);
		if ( ! is_string( $encoded ) || '' === $encoded ) {
			return null;
		}

		return str_replace(
			'__PGR_JALALI_PICKER_CATALOG__',
			$encoded,
			self::picker_inline_script_template()
		);
	}

	/**
	 * Extract dynamic Jalali field tags for genuine native Gregorian Date fields
	 * belonging to the current form.
	 *
	 * @param array<string,mixed> $form    Current Gravity Forms form definition.
	 * @param int                 $form_id Current positive integer form ID.
	 * @return array<int,array{tag:string,label:string}>
	 */
	private static function eligible_date_field_tags( array $form, int $form_id ): array {
		if (
			$form_id < 1 ||
			! isset( $form['fields'] ) ||
			! is_array( $form['fields'] ) ||
			! self::has_date_field_rendering_capability()
		) {
			return array();
		}

		$id_counts = array();
		foreach ( $form['fields'] as $candidate ) {
			if ( ! is_object( $candidate ) ) {
				continue;
			}
			$candidate_id = self::parse_positive_int( $candidate->id ?? null );
			if ( null !== $candidate_id ) {
				$id_counts[ $candidate_id ] = ( $id_counts[ $candidate_id ] ?? 0 ) + 1;
			}
		}

		$tags = array();
		foreach ( $form['fields'] as $field ) {
			if (
				! is_object( $field ) ||
				! $field instanceof GF_Field_Date ||
				GF_Field_Date::class !== get_class( $field ) ||
				! isset( $field->type ) ||
				'date' !== $field->type
			) {
				continue;
			}

			// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Gravity Forms GF_Field property.
			if ( isset( $field->inputType ) && null !== $field->inputType ) {
				// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Gravity Forms GF_Field property.
				if ( ! is_string( $field->inputType ) || ( '' !== $field->inputType && 'date' !== $field->inputType ) ) {
					continue;
				}
			}

			// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Gravity Forms GF_Field_Date property.
			if ( isset( $field->dateFormat ) && null !== $field->dateFormat && ! is_string( $field->dateFormat ) ) {
				continue;
			}

			// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Gravity Forms GF_Field property.
			$raw_field_form_id = $field->formId ?? null;
			if (
				null !== $raw_field_form_id &&
				'' !== $raw_field_form_id &&
				0 !== $raw_field_form_id &&
				'0' !== $raw_field_form_id
			) {
				$field_form_id = self::parse_positive_int( $raw_field_form_id );
				if ( null === $field_form_id || $field_form_id !== $form_id ) {
					continue;
				}
			}

			$id = self::parse_positive_int( $field->id ?? null );
			if ( null === $id || 1 !== ( $id_counts[ $id ] ?? 0 ) ) {
				continue;
			}

			if (
				isset( $field->label ) &&
				null !== $field->label &&
				! is_string( $field->label ) &&
				! is_int( $field->label ) &&
				! is_float( $field->label )
			) {
				continue;
			}

			$raw_label = isset( $field->label ) && null !== $field->label ? (string) $field->label : '';
			$stripped  = wp_strip_all_tags( $raw_label );
			$collapsed = preg_replace( '/\s+/u', ' ', $stripped );
			$clean     = trim( is_string( $collapsed ) ? $collapsed : $stripped );
			$display   = '' === $clean ? 'بدون عنوان' : $clean;

			$tags[] = array(
				'tag'   => self::field_merge_tag( $id ),
				'label' => 'تاریخ جلالی فیلد «' . $display . '» (شناسه ' . $id . ')',
			);
		}

		return $tags;
	}

	/**
	 * Verify that the existing G-011/G-008 replacement and calendar pipeline is
	 * operational in the current runtime before advertising Jalali merge tags.
	 *
	 * @return bool
	 */
	private static function has_rendering_capability(): bool {
		if (
			! class_exists( 'PGR_Jalali_Presentation', false ) ||
			! is_callable( array( 'PGR_Jalali_Presentation', 'format_datetime' ) ) ||
			! is_callable( array( 'PGR_Jalali_Presentation', 'format_date' ) ) ||
			! function_exists( 'wp_timezone' )
		) {
			return false;
		}

		if ( function_exists( 'has_filter' ) ) {
			if ( false === has_filter( 'gform_replace_merge_tags', array( __CLASS__, 'replace' ) ) ) {
				return false;
			}
		} elseif ( ! self::$replace_hook_registered ) {
			return false;
		}

		try {
			$timezone = wp_timezone();
			if ( ! $timezone instanceof DateTimeZone ) {
				return false;
			}

			if ( '۱۴۰۵/۰۱/۰۱' !== PGR_Jalali_Presentation::format_date( 2026, 3, 21 ) ) {
				return false;
			}

			$probe_instant = new DateTimeImmutable( '2026-03-21 00:00:00', new DateTimeZone( 'UTC' ) );
			return is_string( PGR_Jalali_Presentation::format_datetime( $probe_instant, $timezone ) );
		} catch ( Throwable $exception ) {
			unset( $exception );
			return false;
		}
	}

	/**
	 * Verify that native Date-field parsing required by date_field() behaves
	 * according to Gravity Forms' year/month/day contract.
	 *
	 * @return bool
	 */
	private static function has_date_field_rendering_capability(): bool {
		if (
			! class_exists( 'GF_Field_Date', false ) ||
			! class_exists( 'GFCommon', false ) ||
			! is_callable( array( 'GFCommon', 'parse_date' ) )
		) {
			return false;
		}

		try {
			$parsed = GFCommon::parse_date( '2026-03-21', 'ymd_dash' );
			return is_array( $parsed )
				&& isset( $parsed['year'], $parsed['month'], $parsed['day'] )
				&& 2026 === (int) $parsed['year']
				&& 3 === (int) $parsed['month']
				&& 21 === (int) $parsed['day'];
		} catch ( Throwable $exception ) {
			unset( $exception );
			return false;
		}
	}

	/**
	 * Verify required Gravity Forms and WordPress admin script capabilities
	 * without gating on exact host-version equality.
	 *
	 * @return bool
	 */
	private static function has_compatible_host_capabilities(): bool {
		if (
			! class_exists( 'GFForms', false ) ||
			! isset( GFForms::$version ) ||
			! is_string( GFForms::$version )
		) {
			return false;
		}

		$version = trim( GFForms::$version );
		if (
			'' === $version ||
			strlen( $version ) > 32 ||
			1 !== preg_match( '/^[0-9]+(?:\.[0-9]+)*(?:[._+\-][A-Za-z0-9._+\-]+)?$/D', $version )
		) {
			return false;
		}

		$min_version = defined( 'PGR_MIN_GF_VERSION' ) && is_string( PGR_MIN_GF_VERSION )
			? PGR_MIN_GF_VERSION
			: '3.0';
		if ( version_compare( $version, $min_version, '<' ) ) {
			return false;
		}

		return is_callable( array( 'GFForms', 'get_page' ) )
			&& class_exists( 'GFCommon', false )
			&& is_callable( array( 'GFCommon', 'current_user_can_any' ) )
			&& class_exists( 'GFAPI', false )
			&& is_callable( array( 'GFAPI', 'get_form' ) )
			&& function_exists( 'wp_script_is' )
			&& function_exists( 'wp_add_inline_script' );
	}

	/**
	 * Read and strictly validate the current Gravity Forms admin request form ID.
	 *
	 * @return int|null
	 */
	private static function resolve_requested_form_id(): ?int {
		if ( function_exists( 'rgget' ) ) {
			$requested_id = rgget( 'id' );
		} else {
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Read-only Gravity Forms admin screen form ID query parameter; strict positive-integer validation and GFCommon::current_user_can_any('gravityforms_edit_forms') enforce authorization.
			$requested_id = $_GET['id'] ?? null;
		}

		return self::parse_positive_int( $requested_id );
	}

	/**
	 * Parse a strict canonical positive integer without coercing booleans, floats,
	 * leading zeroes, or malformed suffixes.
	 *
	 * @param mixed $value Candidate integer value.
	 * @return int|null
	 */
	private static function parse_positive_int( $value ): ?int {
		if ( is_int( $value ) ) {
			return $value >= 1 ? $value : null;
		}

		if ( ! is_string( $value ) || 1 !== preg_match( '/^[1-9][0-9]*$/D', $value ) ) {
			return null;
		}

		$parsed = (int) $value;
		return $parsed >= 1 && (string) $parsed === $value ? $parsed : null;
	}

	/**
	 * Attach scoped RTL direction rules for the Jalali picker group when an admin
	 * stylesheet handle is available, without altering unrelated native groups.
	 */
	private static function attach_picker_rtl_style(): void {
		if ( ! function_exists( 'wp_style_is' ) || ! function_exists( 'wp_add_inline_style' ) ) {
			return;
		}

		foreach ( self::ADMIN_STYLE_HANDLES as $style_handle ) {
			if ( wp_style_is( $style_handle, 'enqueued' ) && wp_add_inline_style( $style_handle, self::PICKER_RTL_CSS ) ) {
				return;
			}
		}
	}
}
