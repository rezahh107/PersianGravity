'use strict';

const { test } = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const vm = require( 'node:vm' );

const phpSourcePath = path.join(
	__dirname,
	'../../includes/class-pgr-gf-explicit-jalali-merge-tags.php'
);
const phpSource = fs.readFileSync( phpSourcePath, 'utf8' );

const SYSTEM_TAGS = [
	{ tag: '{pgr_jdate_created}', label: 'تاریخ و ساعت ثبت', kind: 'datetime' },
	{ tag: '{pgr_jdate_created_date}', label: 'تاریخ ثبت', kind: 'date' },
	{ tag: '{pgr_jdate_created_time}', label: 'ساعت ثبت', kind: 'time' },
	{ tag: '{pgr_jdate_updated}', label: 'تاریخ و ساعت آخرین ویرایش', kind: 'datetime' },
	{ tag: '{pgr_jdate_updated_date}', label: 'تاریخ آخرین ویرایش', kind: 'date' },
	{ tag: '{pgr_jdate_updated_time}', label: 'ساعت آخرین ویرایش', kind: 'time' },
	{ tag: '{pgr_jdate_payment}', label: 'تاریخ و ساعت پرداخت', kind: 'datetime' },
	{ tag: '{pgr_jdate_payment_date}', label: 'تاریخ پرداخت', kind: 'date' },
	{ tag: '{pgr_jdate_payment_time}', label: 'ساعت پرداخت', kind: 'time' },
	{ tag: '{pgr_jdate_today}', label: 'تاریخ و ساعت فعلی', kind: 'datetime' },
	{ tag: '{pgr_jdate_today_date}', label: 'تاریخ امروز', kind: 'date' },
	{ tag: '{pgr_jdate_today_time}', label: 'ساعت فعلی', kind: 'time' },
];

/**
 * Extract the exact inline JS template from picker_inline_script_template() in PHP.
 *
 * @return {string} Raw inline JS template containing __PGR_JALALI_PICKER_CATALOG__.
 */
function extractInlineTemplateFromPhp() {
	const methodMatch = phpSource.match(
		/public static function picker_inline_script_template\(\): string \{\s*return ([\s\S]*?__PGR_JALALI_PICKER_CATALOG__\);\s*';)\s*\}/
	);
	assert.ok( methodMatch, 'picker_inline_script_template() method must exist in PHP source' );

	const expr = methodMatch[ 1 ];
	const tokenPattern = /'((?:\\'|\\\\|[^'])*)'|"\\([nt])"/g;
	let reconstructed = '';
	let match;
	while ( ( match = tokenPattern.exec( expr ) ) !== null ) {
		if ( typeof match[ 1 ] === 'string' ) {
			reconstructed += match[ 1 ].replace( /\\'/g, "'" ).replace( /\\\\/g, '\\' );
		} else if ( match[ 2 ] === 'n' ) {
			reconstructed += '\n';
		} else if ( match[ 2 ] === 't' ) {
			reconstructed += '\t';
		}
	}

	assert.ok(
		reconstructed.includes( '__PGR_JALALI_PICKER_CATALOG__' ),
		'Extracted JS template must contain catalog placeholder'
	);
	return reconstructed;
}

function extractRetryScriptFromPhp() {
	const constMatch = phpSource.match(
		/public const PICKER_RETRY_SCRIPT = '([^']+)';/
	);
	assert.ok( constMatch, 'PICKER_RETRY_SCRIPT constant must exist in PHP source' );
	return constMatch[ 1 ];
}

const INLINE_TEMPLATE = extractInlineTemplateFromPhp();
const RETRY_SCRIPT = extractRetryScriptFromPhp();

function buildInlineScript( catalog ) {
	return INLINE_TEMPLATE.replace(
		'__PGR_JALALI_PICKER_CATALOG__',
		JSON.stringify( catalog )
	);
}

function makeSampleCatalog( fieldTags = [] ) {
	return {
		label: 'تاریخ‌های جلالی',
		tags: SYSTEM_TAGS.map( ( { tag, label } ) => ( { tag, label } ) ).concat( fieldTags ),
	};
}

const normalize = ( value ) => JSON.parse( JSON.stringify( value ) );

/**
 * Authentic Gravity Forms gforms_hooks.js filter manager model.
 */
function createGformHooks() {
	const filters = {};
	return {
		_filters: filters,
		addFilter( hookName, callable, priority = 10, tag = '' ) {
			if ( ! filters[ hookName ] ) {
				filters[ hookName ] = [];
			}
			filters[ hookName ].push( { callable, priority, tag } );
			filters[ hookName ].sort( ( a, b ) => a.priority - b.priority );
		},
		removeFilter( hookName, priority, tag ) {
			if ( ! filters[ hookName ] ) {
				return;
			}
			filters[ hookName ] = filters[ hookName ].filter( ( entry ) => {
				if ( typeof priority !== 'undefined' && entry.priority !== priority ) {
					return true;
				}
				if ( typeof tag !== 'undefined' && tag !== '' && entry.tag !== tag ) {
					return true;
				}
				return false;
			} );
			if ( filters[ hookName ].length === 0 ) {
				delete filters[ hookName ];
			}
		},
		applyFilters( hookName, value, ...args ) {
			const list = filters[ hookName ] ? filters[ hookName ].slice() : [];
			let current = value;
			for ( const entry of list ) {
				current = entry.callable( current, ...args );
			}
			return current;
		},
	};
}

function createNativeGroups() {
	return {
		ungrouped: {
			label: false,
			tags: [
				{ tag: '{all_fields}', label: 'All Submitted Fields' },
			],
		},
		required: {
			label: 'Required Form Fields',
			tags: [
				{ tag: '{Probe name:1}', label: 'Probe name' },
			],
		},
		optional: {
			label: 'Optional Form Fields',
			tags: [
				{ tag: '{Visit:2}', label: 'Visit' },
				{ tag: '{Visit:4}', label: 'Visit' },
			],
		},
		pricing: {
			label: 'Pricing Fields',
			tags: [],
		},
		other: {
			label: 'Other',
			tags: [
				{ tag: '{ip}', label: 'User IP Address' },
				{ tag: '{date_mdy}', label: 'Date (mm/dd/yyyy)' },
				{ tag: '{admin_email}', label: 'Admin Email' },
			],
		},
		custom: {
			label: 'Custom',
			tags: [
				{ tag: '{custom_ref}', label: 'Custom Reference' },
			],
		},
	};
}

function createEditorDocument( {
	element = { tagName: 'TEXTAREA', value: '', selectionStart: 0, selectionEnd: 0 },
	readyState = 'complete',
} = {} ) {
	return {
		readyState,
		getElementById( id ) {
			return id === '_gform_setting_message' ? element : null;
		},
	};
}

/**
 * Simulate Gravity Forms' native InsertVariable() behavior for textarea and TinyMCE.
 */
function createNativeEditorHarness( initialText = '' ) {
	const textarea = {
		id: '_gform_setting_message',
		tagName: 'TEXTAREA',
		value: initialText,
		selectionStart: initialText.length,
		selectionEnd: initialText.length,
		focused: false,
		focus() {
			this.focused = true;
		},
		setSelectionRange( start, end ) {
			this.selectionStart = start;
			this.selectionEnd = end;
		},
	};

	return {
		textarea,
		insertVariable( token ) {
			const start = textarea.selectionStart;
			const end = textarea.selectionEnd;
			textarea.value =
				textarea.value.slice( 0, start ) +
				token +
				textarea.value.slice( end );
			const caret = start + token.length;
			textarea.selectionStart = caret;
			textarea.selectionEnd = caret;
		},
	};
}

/**
 * Simulate Gravity Forms' keyup-driven dropdown search across all groups.
 */
function filterDropdownGroups( groups, query ) {
	const normalized = String( query || '' ).trim().toLowerCase();
	const visibleGroups = [];
	for ( const [ key, group ] of Object.entries( groups ) ) {
		const matchedTags = normalized === ''
			? group.tags.slice()
			: group.tags.filter( ( item ) => item.label.toLowerCase().includes( normalized ) );
		if ( matchedTags.length > 0 ) {
			visibleGroups.push( {
				key,
				label: group.label,
				tags: matchedTags,
			} );
		}
	}
	return visibleGroups;
}

test( 'PHP source contains no exact Gravity Forms version lock and produces valid JS', () => {
	assert.doesNotMatch( phpSource, /3\.1\.1\.1/ );
	assert.doesNotMatch( phpSource, /GFForms::\$version\s*===/ );
	assert.doesNotMatch( phpSource, /===\s*GFForms::\$version/ );

	const script = buildInlineScript( makeSampleCatalog() );
	assert.doesNotThrow( () => new vm.Script( script ) );
} );

test( 'exposes exact 12 system-date tokens and eligible Date-field tags on _gform_setting_message', () => {
	const gform = createGformHooks();
	const doc = createEditorDocument();
	const windowObj = { gform };
	const fieldTags = [
		{ tag: '{pgr_jdate_field_2}', label: 'تاریخ جلالی فیلد «Visit» (شناسه 2)' },
		{ tag: '{pgr_jdate_field_4}', label: 'تاریخ جلالی فیلد «Visit» (شناسه 4)' },
	];

	vm.runInNewContext( buildInlineScript( makeSampleCatalog( fieldTags ) ), {
		window: windowObj,
		document: doc,
	} );

	assert.equal( gform._filters.__pgr_jdate_picker_contract_probe__, undefined );
	assert.equal( gform._filters.gform_merge_tags.length, 1 );

	const filtered = gform.applyFilters(
		'gform_merge_tags',
		createNativeGroups(),
		'_gform_setting_message'
	);

	assert.ok( filtered.pgr_jalali_dates );
	assert.equal( filtered.pgr_jalali_dates.label, 'تاریخ‌های جلالی' );
	assert.equal( filtered.pgr_jalali_dates.tags.length, 14 );

	const systemSlice = filtered.pgr_jalali_dates.tags.slice( 0, 12 );
	assert.equal( systemSlice.length, 12 );
	assert.equal( new Set( systemSlice.map( ( t ) => t.tag ) ).size, 12 );
	assert.equal( new Set( systemSlice.map( ( t ) => t.label ) ).size, 12 );

	for ( let i = 0; i < SYSTEM_TAGS.length; i++ ) {
		assert.equal( systemSlice[ i ].tag, SYSTEM_TAGS[ i ].tag );
		assert.equal( systemSlice[ i ].label, SYSTEM_TAGS[ i ].label );
		if ( SYSTEM_TAGS[ i ].kind === 'datetime' ) {
			assert.ok( systemSlice[ i ].label.startsWith( 'تاریخ و ساعت ' ) );
		} else if ( SYSTEM_TAGS[ i ].kind === 'date' ) {
			assert.ok(
				systemSlice[ i ].label.startsWith( 'تاریخ ' ) &&
				! systemSlice[ i ].label.startsWith( 'تاریخ و ساعت ' )
			);
		} else {
			assert.ok( systemSlice[ i ].label.startsWith( 'ساعت ' ) );
		}
	}

	assert.deepEqual( normalize( filtered.pgr_jalali_dates.tags.slice( 12 ) ), fieldTags );
} );

test( 'preserves native groups, ordering, third-party groups, and non-target elementIds', () => {
	const gform = createGformHooks();
	gform.addFilter(
		'gform_merge_tags',
		function ( groups ) {
			groups.third_party_addon = {
				label: 'Third-Party Add-On',
				tags: [ { tag: '{addon_token}', label: 'Add-On Token' } ],
			};
			return groups;
		},
		5,
		'third_party_addon'
	);

	const windowObj = { gform };
	const doc = createEditorDocument();
	vm.runInNewContext( buildInlineScript( makeSampleCatalog() ), {
		window: windowObj,
		document: doc,
	} );

	const nonTargets = [
		'queryString',
		'_gform_setting_subject',
		'to',
		'from',
		'replyTo',
		'bcc',
		'url',
		'field_default_value',
		'',
		null,
		undefined,
	];
	for ( const targetId of nonTargets ) {
		const groups = createNativeGroups();
		const baselineSnapshot = JSON.parse( JSON.stringify( groups ) );
		baselineSnapshot.third_party_addon = {
			label: 'Third-Party Add-On',
			tags: [ { tag: '{addon_token}', label: 'Add-On Token' } ],
		};
		const result = gform.applyFilters( 'gform_merge_tags', groups, targetId );
		assert.equal( result.pgr_jalali_dates, undefined, `must not expose Jalali group on ${ String( targetId ) }` );
		assert.deepEqual( result, baselineSnapshot );
	}

	const baselineGroups = createNativeGroups();
	const expectedNativeKeys = Object.keys( baselineGroups ).concat( 'third_party_addon' );
	const messageResult = gform.applyFilters(
		'gform_merge_tags',
		createNativeGroups(),
		'_gform_setting_message'
	);

	assert.deepEqual(
		Object.keys( messageResult ),
		expectedNativeKeys.concat( 'pgr_jalali_dates' )
	);
	for ( const key of Object.keys( baselineGroups ) ) {
		assert.deepEqual( messageResult[ key ], baselineGroups[ key ] );
	}

	// Defensive copy check: mutating returned group tags cannot corrupt subsequent opens.
	messageResult.pgr_jalali_dates.tags.splice( 0, 10 );
	const secondOpen = gform.applyFilters(
		'gform_merge_tags',
		createNativeGroups(),
		'_gform_setting_message'
	);
	assert.equal( secondOpen.pgr_jalali_dates.tags.length, 12 );
} );

test( 'participates cleanly in native search filtering without disrupting native items', () => {
	const gform = createGformHooks();
	const windowObj = { gform };
	const doc = createEditorDocument();
	const fieldTags = [
		{ tag: '{pgr_jdate_field_2}', label: 'تاریخ جلالی فیلد «Visit» (شناسه 2)' },
		{ tag: '{pgr_jdate_field_4}', label: 'تاریخ جلالی فیلد «Visit» (شناسه 4)' },
	];

	vm.runInNewContext( buildInlineScript( makeSampleCatalog( fieldTags ) ), {
		window: windowObj,
		document: doc,
	} );

	const groups = gform.applyFilters(
		'gform_merge_tags',
		createNativeGroups(),
		'_gform_setting_message'
	);

	const paymentSearch = filterDropdownGroups( groups, 'پرداخت' );
	assert.equal( paymentSearch.length, 1 );
	assert.equal( paymentSearch[ 0 ].key, 'pgr_jalali_dates' );
	assert.deepEqual(
		normalize( paymentSearch[ 0 ].tags.map( ( t ) => t.tag ) ),
		[
			'{pgr_jdate_payment}',
			'{pgr_jdate_payment_date}',
			'{pgr_jdate_payment_time}',
		]
	);

	const timeSearch = filterDropdownGroups( groups, 'ساعت' );
	assert.equal( timeSearch.length, 1 );
	assert.equal( timeSearch[ 0 ].tags.length, 8 );
	assert.ok( ! timeSearch[ 0 ].tags.some( ( t ) => t.tag.endsWith( '_date}' ) ) );

	const idSearch = filterDropdownGroups( groups, 'شناسه 4' );
	assert.equal( idSearch.length, 1 );
	assert.deepEqual( normalize( idSearch[ 0 ].tags.map( ( t ) => t.tag ) ), [ '{pgr_jdate_field_4}' ] );

	const mixedVisitSearch = filterDropdownGroups( groups, 'Visit' );
	assert.deepEqual(
		normalize( mixedVisitSearch.map( ( g ) => g.key ) ),
		[ 'optional', 'pgr_jalali_dates' ]
	);

	const nativeOnlySearch = filterDropdownGroups( groups, 'Admin Email' );
	assert.deepEqual( normalize( nativeOnlySearch.map( ( g ) => g.key ) ), [ 'other' ] );

	const clearedSearch = filterDropdownGroups( groups, '' );
	assert.ok( clearedSearch.some( ( g ) => g.key === 'pgr_jalali_dates' && g.tags.length === 14 ) );
	assert.ok( clearedSearch.some( ( g ) => g.key === 'required' ) );
} );

test( 'inserts exact tokens at empty, start, middle, end, and selected ranges with accurate caret placement', () => {
	const gform = createGformHooks();
	const editor = createNativeEditorHarness( '' );
	const doc = createEditorDocument( { element: editor.textarea } );
	const windowObj = { gform };
	const fieldTags = [
		{ tag: '{pgr_jdate_field_2}', label: 'تاریخ جلالی فیلد «تاریخ مراجعه» (شناسه 2)' },
	];

	vm.runInNewContext( buildInlineScript( makeSampleCatalog( fieldTags ) ), {
		window: windowObj,
		document: doc,
	} );

	const groups = gform.applyFilters(
		'gform_merge_tags',
		createNativeGroups(),
		'_gform_setting_message'
	);
	const jalaliItems = groups.pgr_jalali_dates.tags;
	const selectByLabel = ( label, activationMode = 'pointer' ) => {
		const item = jalaliItems.find( ( entry ) => entry.label === label );
		assert.ok( item, `missing picker item for label: ${ label }` );
		if ( activationMode === 'keyboard' ) {
			editor.textarea.focus();
		}
		editor.insertVariable( item.tag );
		return item.tag;
	};

	// 1. Empty editor insertion.
	const firstToken = selectByLabel( 'تاریخ ثبت', 'pointer' );
	assert.equal( editor.textarea.value, '{pgr_jdate_created_date}' );
	assert.equal( editor.textarea.selectionStart, firstToken.length );
	assert.equal( editor.textarea.selectionEnd, firstToken.length );

	// 2. Insertion before existing text (beginning, caret at 0).
	editor.textarea.value = ' — پایان';
	editor.textarea.setSelectionRange( 0, 0 );
	const startToken = selectByLabel( 'ساعت ثبت', 'keyboard' );
	assert.equal( editor.textarea.value, '{pgr_jdate_created_time} — پایان' );
	assert.equal( editor.textarea.selectionStart, startToken.length );
	assert.equal( editor.textarea.selectionEnd, startToken.length );

	// 3. Insertion between existing text (middle, collapsed caret).
	editor.textarea.value = 'شروع [] پایان';
	const midPos = editor.textarea.value.indexOf( ']' );
	editor.textarea.setSelectionRange( midPos, midPos );
	const midToken = selectByLabel( 'تاریخ جلالی فیلد «تاریخ مراجعه» (شناسه 2)', 'pointer' );
	assert.equal( editor.textarea.value, 'شروع [{pgr_jdate_field_2}] پایان' );
	assert.equal( editor.textarea.selectionStart, midPos + midToken.length );
	assert.equal( editor.textarea.selectionEnd, midPos + midToken.length );

	// 4. Insertion after existing text (end).
	editor.textarea.value = 'زمان ویرایش: ';
	const endPos = editor.textarea.value.length;
	editor.textarea.setSelectionRange( endPos, endPos );
	const endToken = selectByLabel( 'تاریخ و ساعت آخرین ویرایش', 'keyboard' );
	assert.equal( editor.textarea.value, 'زمان ویرایش: {pgr_jdate_updated}' );
	assert.equal( editor.textarea.selectionStart, endPos + endToken.length );
	assert.equal( editor.textarea.selectionEnd, endPos + endToken.length );

	// 5. Replacement of selected text while preserving surrounding content.
	editor.textarea.value = 'سلام PLACEHOLDER عزیز';
	const selStart = editor.textarea.value.indexOf( 'PLACEHOLDER' );
	const selEnd = selStart + 'PLACEHOLDER'.length;
	editor.textarea.setSelectionRange( selStart, selEnd );
	const repToken = selectByLabel( 'تاریخ امروز', 'keyboard' );
	assert.equal( editor.textarea.value, 'سلام {pgr_jdate_today_date} عزیز' );
	assert.equal( editor.textarea.selectionStart, selStart + repToken.length );
	assert.equal( editor.textarea.selectionEnd, selStart + repToken.length );
} );

test( 'switching forms updates active catalog cleanly without leaking stale Date-field tags or duplicating callbacks', () => {
	const gform = createGformHooks();
	const doc = createEditorDocument();
	const windowObj = { gform };

	const form1Catalog = makeSampleCatalog( [
		{ tag: '{pgr_jdate_field_2}', label: 'تاریخ جلالی فیلد «Visit A» (شناسه 2)' },
		{ tag: '{pgr_jdate_field_4}', label: 'تاریخ جلالی فیلد «Visit B» (شناسه 4)' },
	] );
	const form2Catalog = makeSampleCatalog( [
		{ tag: '{pgr_jdate_field_7}', label: 'تاریخ جلالی فیلد «Contract Date» (شناسه 7)' },
	] );
	const form3Catalog = makeSampleCatalog( [] );

	vm.runInNewContext( buildInlineScript( form1Catalog ), { window: windowObj, document: doc } );
	let groups = gform.applyFilters( 'gform_merge_tags', createNativeGroups(), '_gform_setting_message' );
	assert.deepEqual(
		normalize( groups.pgr_jalali_dates.tags.slice( 12 ).map( ( t ) => t.tag ) ),
		[ '{pgr_jdate_field_2}', '{pgr_jdate_field_4}' ]
	);

	vm.runInNewContext( buildInlineScript( form2Catalog ), { window: windowObj, document: doc } );
	assert.equal( gform._filters.gform_merge_tags.length, 1 );
	groups = gform.applyFilters( 'gform_merge_tags', createNativeGroups(), '_gform_setting_message' );
	assert.deepEqual(
		normalize( groups.pgr_jalali_dates.tags.slice( 12 ).map( ( t ) => t.tag ) ),
		[ '{pgr_jdate_field_7}' ]
	);

	vm.runInNewContext( buildInlineScript( form3Catalog ), { window: windowObj, document: doc } );
	assert.equal( gform._filters.gform_merge_tags.length, 1 );
	groups = gform.applyFilters( 'gform_merge_tags', createNativeGroups(), '_gform_setting_message' );
	assert.equal( groups.pgr_jalali_dates.tags.length, 12 );
} );

test( 'degrades safely when client-side host capabilities are missing or behaviorally incompatible', () => {
	const script = buildInlineScript( makeSampleCatalog() );
	const doc = createEditorDocument();

	// 1. Missing or invalid window.gform / hook methods: zero uncaught exceptions.
	const missingHosts = [
		{},
		{ gform: null },
		{ gform: 'invalid' },
		{ gform: {} },
		{ gform: { addFilter: 'not-a-function' } },
		{ gform: { addFilter() {} } }, // Missing applyFilters.
	];
	for ( const win of missingHosts ) {
		assert.doesNotThrow( () => {
			vm.runInNewContext( script, { window: win, document: doc } );
		} );
	}

	// 2. Symbol exists, but applyFilters drops elementId or returns wrong value.
	let registeredMergeTagsFilter = false;
	const brokenArgHost = {
		gform: {
			addFilter( hook ) {
				if ( hook === 'gform_merge_tags' ) {
					registeredMergeTagsFilter = true;
				}
			},
			applyFilters( hook, value ) {
				return value;
			},
		},
	};
	vm.runInNewContext( script, { window: brokenArgHost, document: doc } );
	assert.equal( registeredMergeTagsFilter, false, 'must reject hook system that never invokes probe callback' );

	const dropsSecondArgGform = {
		_cbs: {},
		addFilter( hook, cb ) {
			this._cbs[ hook ] = cb;
		},
		applyFilters( hook, value ) {
			// Deliberately omits elementId second argument.
			return this._cbs[ hook ] ? this._cbs[ hook ]( value ) : value;
		},
	};
	vm.runInNewContext( script, { window: { gform: dropsSecondArgGform }, document: doc } );
	assert.equal( dropsSecondArgGform._cbs.gform_merge_tags, undefined );

	const throwingHost = {
		gform: {
			addFilter() {
				throw new Error( 'host hook failure' );
			},
			applyFilters() {
				throw new Error( 'host apply failure' );
			},
		},
	};
	assert.doesNotThrow( () => {
		vm.runInNewContext( script, { window: throwingHost, document: doc } );
	} );

	// 3. Valid hook system, but incompatible groups contract passed to gform_merge_tags.
	const gform = createGformHooks();
	vm.runInNewContext( script, { window: { gform }, document: doc } );

	const frozenGroups = Object.freeze( createNativeGroups() );
	const incompatiblePayloads = [
		null,
		undefined,
		'not-an-object',
		42,
		[ { tag: '{Probe name:1}', label: 'Probe name' } ],
		{},
		frozenGroups,
		{ version: 2, items: [] },
		{ other: { label: 'Other', tags: 'not-an-array' } },
		{ other: { label: 'Other', tags: [ { value: '{ip}', text: 'IP' } ] } },
		{ other: { label: { nested: 'Other' }, tags: [ { tag: '{ip}', label: 'IP' } ] } },
		{ other: { label: 'Other', tags: [] } }, // Zero native tags across all groups.
	];

	for ( const badGroups of incompatiblePayloads ) {
		const snapshot = badGroups && typeof badGroups === 'object'
			? JSON.stringify( badGroups )
			: badGroups;
		let output;
		assert.doesNotThrow( () => {
			output = gform.applyFilters( 'gform_merge_tags', badGroups, '_gform_setting_message' );
		} );
		assert.equal( output, badGroups );
		if ( badGroups && typeof badGroups === 'object' ) {
			assert.equal( JSON.stringify( output ), snapshot );
		}
	}

	// 4. Incompatible or missing target DOM element in loaded document.
	const badDocuments = [
		createEditorDocument( { element: null, readyState: 'complete' } ),
		createEditorDocument( { element: { tagName: 'SELECT', value: 'x' }, readyState: 'complete' } ),
		createEditorDocument( { element: { tagName: 'DIV', textContent: 'x' }, readyState: 'complete' } ),
		createEditorDocument( { element: { tagName: 'INPUT', type: 'checkbox', value: '1' }, readyState: 'complete' } ),
	];
	for ( const badDoc of badDocuments ) {
		const localGform = createGformHooks();
		vm.runInNewContext( script, { window: { gform: localGform }, document: badDoc } );
		const result = localGform.applyFilters(
			'gform_merge_tags',
			createNativeGroups(),
			'_gform_setting_message'
		);
		assert.equal( result.pgr_jalali_dates, undefined );
	}

	// 5. Loading document before body textarea is parsed remains supported.
	const loadingGform = createGformHooks();
	const loadingDoc = createEditorDocument( { element: null, readyState: 'loading' } );
	vm.runInNewContext( script, { window: { gform: loadingGform }, document: loadingDoc } );
	const loadingResult = loadingGform.applyFilters(
		'gform_merge_tags',
		createNativeGroups(),
		'_gform_setting_message'
	);
	assert.equal( loadingResult.pgr_jalali_dates.tags.length, 12 );
} );

test( 'retries registration cleanly when window.gform loads after before-inline script', () => {
	const script = buildInlineScript( makeSampleCatalog() );
	const domListeners = [];
	const doc = {
		readyState: 'loading',
		getElementById( id ) {
			return id === '_gform_setting_message'
				? { tagName: 'TEXTAREA', value: '', selectionStart: 0, selectionEnd: 0 }
				: null;
		},
		addEventListener( eventName, handler, options ) {
			domListeners.push( { eventName, handler, options } );
		},
	};

	// Scenario A: window.gform appears between 'before' and 'after' retry trigger.
	const winA = {};
	vm.runInNewContext( script, { window: winA, document: doc } );
	assert.equal( typeof winA.__pgr_jdate_picker_retry, 'function' );
	assert.equal( domListeners.length, 1 );
	assert.equal( domListeners[ 0 ].eventName, 'DOMContentLoaded' );
	assert.deepEqual( normalize( domListeners[ 0 ].options ), { once: true } );

	winA.gform = createGformHooks();
	vm.runInNewContext( RETRY_SCRIPT, { window: winA, document: doc } );
	assert.equal( winA.__pgr_jdate_picker_retry, null );
	assert.equal( winA.gform._filters.gform_merge_tags.length, 1 );
	assert.equal( winA.gform._filters.__pgr_jdate_picker_contract_probe__, undefined );

	// Firing DOMContentLoaded afterward is a strict no-op (no duplicate filter).
	domListeners[ 0 ].handler();
	assert.equal( winA.gform._filters.gform_merge_tags.length, 1 );
	const outA = winA.gform.applyFilters( 'gform_merge_tags', createNativeGroups(), '_gform_setting_message' );
	assert.equal( outA.pgr_jalali_dates.tags.length, 12 );

	// Scenario B: window.gform appears after 'after' trigger and before DOMContentLoaded.
	domListeners.length = 0;
	const winB = {};
	vm.runInNewContext( script, { window: winB, document: doc } );
	vm.runInNewContext( RETRY_SCRIPT, { window: winB, document: doc } );
	assert.equal( typeof winB.__pgr_jdate_picker_retry, 'function' );
	winB.gform = createGformHooks();
	assert.equal( domListeners.length, 1 );
	domListeners[ 0 ].handler();
	assert.equal( winB.__pgr_jdate_picker_retry, null );
	assert.equal( winB.gform._filters.gform_merge_tags.length, 1 );
	const outB = winB.gform.applyFilters( 'gform_merge_tags', createNativeGroups(), '_gform_setting_message' );
	assert.equal( outB.pgr_jalali_dates.tags.length, 12 );

	// Scenario C: window.gform remains missing across 'before', 'after', and DOMContentLoaded.
	domListeners.length = 0;
	const winC = {};
	assert.doesNotThrow( () => {
		vm.runInNewContext( script, { window: winC, document: doc } );
		vm.runInNewContext( RETRY_SCRIPT, { window: winC, document: doc } );
		assert.equal( domListeners.length, 1 );
		domListeners[ 0 ].handler();
	} );
	assert.equal( winC.__pgr_jdate_picker_retry, null );
} );

test( 'tolerates third-party group quirks and contentEditable editor while keeping core guards strict', () => {
	const script = buildInlineScript( makeSampleCatalog() );
	const gform = createGformHooks();
	const contentEditableDoc = createEditorDocument( {
		element: { tagName: 'DIV', isContentEditable: true },
		readyState: 'complete',
	} );

	vm.runInNewContext( script, { window: { gform }, document: contentEditableDoc } );

	// Third-party metadata property, malformed non-core group, and numeric field label must not block PGR-12.
	const groupsWithAddonQuirks = createNativeGroups();
	groupsWithAddonQuirks.third_party_meta = 'v2';
	groupsWithAddonQuirks.broken_addon = { label: { bad: true }, tags: 'not-array' };
	groupsWithAddonQuirks.numeric_label_addon = {
		label: 'Addon',
		tags: [ { tag: '{addon_num}', label: 123 } ],
	};
	groupsWithAddonQuirks.partially_bad_addon = {
		label: 'Partial',
		tags: [ { tag: '{ok}', label: 'OK' }, { bad: true } ],
	};

	const tolerantResult = gform.applyFilters(
		'gform_merge_tags',
		groupsWithAddonQuirks,
		'_gform_setting_message'
	);
	assert.ok( tolerantResult.pgr_jalali_dates );
	assert.equal( tolerantResult.pgr_jalali_dates.tags.length, 12 );

	// Core-group contract corruption still fails closed.
	const brokenCore = createNativeGroups();
	brokenCore.other = { label: 'Other', tags: [ { value: '{ip}', text: 'IP' } ] };
	const rejectedCore = gform.applyFilters(
		'gform_merge_tags',
		brokenCore,
		'_gform_setting_message'
	);
	assert.equal( rejectedCore.pgr_jalali_dates, undefined );
} );
