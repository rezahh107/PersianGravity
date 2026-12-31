# Persian Gravity Forms Architecture — 5.1.0

## Runtime topology

```text
persian-gravityforms.php
        |
        +-- PGR_Localization (immediate, load-free resolver registration)
        |
        +-- non-disableable admin infrastructure
        |     +-- PGR_Module_Registry
        |     +-- PGR_Module_Usage
        |     +-- PGR_Product_Admin
        |     +-- PGR_Admin (existing settings/profile implementation)
        |     +-- PGR_Scanner_Profile_Registry
        |     +-- PGR_Help_Catalog
        |     +-- Settings / System Status / Help
        |
        +-- gform_loaded
              +-- module-state class-load gates
              +-- PGR_Core
                    +-- National ID [conditional]
                    +-- Jalali Date [conditional]
                    +-- Jalali system-date presentation [conditional]
                    +-- Iranian Address [conditional]
                    +-- Digit normalization [conditional]
                    +-- Iranian Currency [conditional]
                    +-- Structured Scanner [conditional]
```

This remains one canonical `PGR_*` runtime. There is no service container, generic plugin framework, remote registry, runtime third-party registration API, custom table, CPT, REST toggle endpoint, or SPA.

## G-014 — optional native RTL / reciprocal warning

**G-014 (merged PR #114):** An independent, optional `pgr_settings[gravity_flow_inbox_rtl]` setting defaults **OFF**; it is not a Module Registry switch. With strict integer ON and the canonical Gravity Flow 3.1.0 host, the `gform_loaded` adapter registers `gravityflow_js_config_shared` at priority 11 after the native priority-10 producer and adds `enableRtl` **only if missing** on genuine producer-verified Inbox grids, based on `is_rtl()`. It never overwrites a host/integration value. Gravity Flow owns Inbox 1 task membership, permissions, data, operations, sorting, pagination, AG Grid construction and persisted column state. GPP independently owns its four-selector physical-LTR-axis preference; neither plugin writes the other's option.

`pgr_gravity_flow_inbox_rtl_status()` v1 is an optional, public **read-only** seam reporting requested state, admitted host and request direction, with `grid_mode=not_observed` (not a browser observation). The administrator-only warning consumes GPP's validated public status v1 and attributes documented Persian browser failures **only** to site `fa_IR` Frontend or effective `fa_IR` Admin locale; other RTL languages alone are insufficient. G-014 warnings, instructions and accessible descriptions use WordPress gettext in the `persian-gravityforms` domain: English primary except for `fa_IR`, which uses the bundled Persian catalog. This is a warning system, not a Grid repair, compatibility guarantee, Settings migration or private-option bridge.

The source owner is PersianGravity only for the missing Grid initialization bit; GPP owns presentation axis, and the authentic browser owns observable mode. See [G-014](G014_OPTIONAL_GRAVITY_FLOW_INBOX_RTL.md) and [validation](VALIDATION.md).

## Module Registry

`PGR_Module_Registry` is a bounded code-owned catalog for exactly:

- `national_id`
- `jalali_date`
- `jalali_presentation`
- `iranian_address`
- `digit_normalization`
- `iranian_currency`
- `structured_scanner`

Metadata is source-owned: IDs, defaults, bilingual labels/descriptions, help topic, and only minimal field-type metadata. The option never stores callbacks, class names, paths, labels, help text, or executable definitions.

### Persistence

Option: `pgr_modules`

```php
array(
    'schema_version' => 1,
    'states' => array(
        'national_id' => true,
        'jalali_date' => true,
        'jalali_presentation' => false,
        'iranian_address' => true,
        'digit_normalization' => true,
        'iranian_currency' => true,
        'structured_scanner' => true,
    ),
)
```

The option is small and explicitly autoloaded when first persisted. Missing/malformed state falls back safely to source defaults. Unknown IDs and non-boolean values are ignored. The six pre-G-008 modules retain their prior default-enabled behavior. `jalali_presentation` defaults disabled so installing or upgrading PersianGravity cannot silently change system-date presentation. Existing schema-v1 state is merged over source defaults, so pre-G-008 stored states remain intact without a data migration or schema bump.

## Runtime gating

At `gform_loaded`, the GF runtime bootstrap loads `PGR_Module_Registry` first, then conditionally loads only enabled Gravity Forms runtime files. `PGR_Core::init()` independently honors the same states before registering fields/hooks.

### Ownership matrix

| Module | Runtime ownership |
|---|---|
| `national_id` | `pgr_national_id`, editor setting, duplicate normalization, typing-normalization asset |
| `jalali_date` | `pgr_jalali_date` and Jalali-domain helper runtime |
| `jalali_presentation` | source-owned Gregorian→Jalali converter, typed presentation facade, bounded Gravity Forms Entries List adapter, capability-contract Flow Inbox/Status adapters, host-identity/marker-contract Flow Entry Detail workflow-info date family, separately contract-qualified Entry Detail Persian-digit adapter, capability-contract Flow Timeline adapter with authentic exact-3.1.0 qualification baseline; the historical GravityView 3.3.4 `date_created`/`date_updated` adapter is protectively suspended; Print inherits only an actually traversed admitted Timeline renderer and owns no independent calendar adapter |
| `iranian_address` | `gform_address_types`, `gform_predefined_choices` |
| `digit_normalization` | `pgr_normalize_digits` form setting, `gform_save_field_value` |
| `iranian_currency` | `gform_currencies` IRR/IRT definitions |
| `structured_scanner` | `pgr_structured_scanner`, editor integration, Scanner frontend assets/runtime |

`PGR_Utils` loads when National ID or generic digit normalization needs it. Scanner Profile administration is intentionally independent of `structured_scanner` runtime state.

## G-008 Jalali system-date presentation

`jalali_presentation` is deliberately separate from `jalali_date`. `PGR_Persian_Date` and `pgr_jalali_date` continue to own true Jalali-domain user data and canonical Jalali storage. G-008 never activates from field presence and never interprets a `pgr_jalali_date` value as Gregorian.

The production path is intentionally narrow:

```text
known Gregorian/system source
        ↓
PGR_Gregorian_Jalali_Converter (pure calendar arithmetic)
        ↓
PGR_Jalali_Presentation (typed timezone + formatting facade)
        ↓
bounded presentation adapters
        ├── PGR_GF_Jalali_Presentation_Adapter → Gravity Forms Entries List date_created
        ├── PGR_Gravity_Flow_Inbox_Jalali_Presentation_Adapter → contract-qualified Flow Inbox date_created / last_updated / due_date; authentic baseline 3.1.0
        ├── PGR_Gravity_Flow_Status_Jalali_Presentation_Adapter → contract-qualified Flow Status date_created / workflow_timestamp; authentic baseline 3.1.0
        ├── PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter → host-identity/marker-contract-qualified Flow Entry Detail Submitted / Last Updated / Due / Expiration; authentic baseline 3.1.0
        ├── PGR_Gravity_Flow_Timeline_Jalali_Presentation_Adapter → behaviorally contract-qualified Flow Timeline/history initial + stored dates; authentic baseline 3.1.0
        │       └── Gravity Flow Print → inherited only through the same live admitted Timeline rendering; no independent calendar adapter
        └── PGR_GravityView_Jalali_Presentation_Adapter → protective suspension; no output hooks
```

`PGR_Gregorian_Jalali_Converter` is a source-owned PHP adaptation of the Borkowski-lineage arithmetic represented by `jalaali-js` 2.0.1 commit `7ff10a0a4145c84a6911e87bfacf40ddf51a2adc`. MIT attribution ships in `includes/jalali-presentation/LICENSE.jalaali-js.txt`. Production adds no calendar library, Node, or `ext-intl` requirement.

The public capability is `PGR_Jalali_Presentation::format_datetime( DateTimeInterface, ?DateTimeZone )`. The input's timezone is part of the typed source semantics. The facade applies the target/site timezone before extracting Gregorian Y/M/D, converts only that local date, and preserves local time-of-day. `format_date()` is the bounded civil-date companion and performs no timezone shift.

The upstream reference documents a Gregorian `1800..2256` `Intl` cross-check range. PersianGravity records that separately as `REFERENCE_CROSSCHECK_RANGE`; it is not promoted to the V1 product range. Exhaustive current differential evidence against Unicode ICU 77.1 and the locked reference establishes `VALIDATED_PRODUCT_RANGE = 1800-01-01..2124-03-19` (118,417 dates, zero mismatches). The first current ICU/reference divergence is `2124-03-20`, so that date and everything outside the validated product range fall back to native presentation rather than emitting a guessed Jalali value.

The V1 Gravity Forms adapter uses `gform_entries_field_value`, acts only on `date_created`, parses `entry['date_created']` under Gravity Forms' documented UTC contract, and never parses arbitrary display strings. It has no save/update/query/global-date hooks. Raw Entry values, database storage, REST/API values, sorting/filtering keys, and chronological comparisons remain Gregorian/native.

The Gravity Flow Inbox direct adapter uses only `gravityflow_inbox_field_value` and recognizes the separate raw/display identities for `date_created`, `last_updated`, and `due_date`. Authentic Flow 3.1.0 source/runtime evidence proves each row emits raw `due_date` before `due_date_human_readable` through that same filter. The adapter therefore captures the already-computed native integer epoch/0 by canonical form+entry identity, returns raw unchanged, consumes that request-local value only for Jalali display, and never calls `get_due_date_timestamp()` from presentation processing or parses `due_date_human_readable`. Gravity Flow's deadline calculation/filter invocation count, raw `due_date` AG Grid compare value, raw-0/display-`-` no-due sentinel, `is_overdue()` comparison, highlight state, workflow/assignment state, query/sort/filter behavior and date/date-field/delay timing remain host-owned. G-010 WU-03 Batch 1 removes exact-version equality as this adapter's runtime veto: canonical `gravityflow/gravityflow.php` host identity, the admitted callback/field, source domain and request-local provenance now determine eligibility. Missing/malformed/out-of-order capture or actual contract drift fails only due-date presentation to native output. A synthetic version-string change with an otherwise intact contract is architecture evidence only and is not qualification of any real newer Flow package.

The Status direct adapter uses `gravityflow_entry_url_status_table` as a one-shot table-only proof immediately before a matching `gravityflow_field_value_status_table` callback for `date_created` or `workflow_timestamp`. The proof is bound to the same canonical form+entry identity. Export/direct value-filter calls do not receive that proof and therefore remain native. G-010 WU-03 Batch 1 likewise removes exact-version equality as the runtime veto while preserving canonical Flow plugin identity, exact column identity, strict UTC/Unix source semantics and conversion requirements. Authentic package/runtime qualification remains exact Flow 3.1.0; no real newer package is admitted by the architecture test alone.

Automatic GravityView `date_created` and `date_updated` presentation is temporarily suspended. The prior exact GravityView 3.3.4 output hooks could replace restricted or custom output with a date reconstructed from the Entry. The adapter now registers no output filters and its legacy callbacks return native output unchanged without reading the Entry. Existing Views require no migration for this protective fallback; their dates use native GravityView presentation until a safe replacement is qualified. This is not a permanent retirement of the product goal or a qualification of Custom Content Merge Tags.

The Flow Entry Detail date adapter admits only workflow-info Submitted / Last Updated / Due / Expiration through the composed format-marker → `date_i18n` path and does not call operational deadline/expiration getters. In 5.1.0, runtime admission requires canonical `gravityflow/gravityflow.php` identity and a defined, actual-string, non-empty, syntactically valid `GRAVITY_FLOW_VERSION` of at most 32 characters; exact equality with the repository localization `target_version` was removed by the final Owner decision. The adapter also requires an empty incoming host format and a valid non-empty `GFCommon::get_default_date_format()` before arming its request-local marker. A syntactically valid newer version (including the synthetic `3.2.0` test value) is not rejected solely for version drift, while non-string/malformed observations fail closed. Conversion retains `$gmt === true`, integer timestamp-with-offset semantics, local-civil extraction with `gmdate()`, and Jalali conversion through `PGR_Jalali_Presentation::format_date()`. Marker text is removed on every fallback from a PersianGravity-owned marked format, including stale or wrong-format contexts, while unrelated non-owned `date_i18n` output remains byte-for-byte native. The Owner-supplied Flow 3.1.0 package remains the historical authentic qualification baseline; the runtime policy does not claim that a real newer package has been qualified.

Entry Detail date diagnostics are deliberately aggregate and conservative. The authentic Flow 3.1.0 qualification baseline establishes that a complete four-row workflow-info render routes Submitted, Last Updated, Due and Expiration through the shared date-format/date_i18n chain before `gravityflow_below_workflow_info_entry_detail`; the shared hooks do not expose a trustworthy semantic row identity. Under the 5.1.0 runtime contract, exactly four successful marked calls on an admitted canonical host may record the four existing capability IDs as `AVAILABLE / PGR-GFLOW-CONTRACT-SATISFIED`. A partial render or mixed four-call result creates no per-capability observation. A fifth correctly marked call is converted before the observer runs; because the count is five, `finalize_date_family_diagnostics()` resets the request-local context and emits no four-capability observation. This accepted behavior is an explicit Owner decision, not proof of a real fifth row in Flow 3.1.0 or qualification of a real newer Flow package. The observer is diagnostics-only and never supplies activation authority.

The Entry Detail Persian-digit PHP gate is migrated separately: actual `gravityflow_below_workflow_info_entry_detail` invocation, `fa_IR`, canonical Flow basename, bounded valid version observation, asset availability and one-time enqueue remain required, while exact target-version equality no longer vetoes enqueue. The browser contract is unchanged: it requires `#gravityflow-status-box-container > #submitcomment > #minor-publishing.gravityflow-status-box`, scans only `.gravityflow-status-box-field` descendants, touches only visible text nodes, excludes hidden/editable/machine-owned descendants and substitutes only ASCII digit glyphs. Attributes, URLs, IDs, data attributes and control values remain native. No shared Persian-digit diagnostics capability is added because PHP enqueue success cannot truthfully prove browser DOM success without intrusive instrumentation.

The Timeline calendar adapter admits initial/stored Timeline dates only after the actual capability-local runtime contract is satisfied. Canonical `gravityflow/gravityflow.php` identity and bounded Flow/GF version strings establish host/provenance shape without making version equality a runtime oracle. The nearest complete contiguous date-format, time-format and `date_i18n` caller chains plus exact `GFCommon::format_date()` / `Gravity_Flow_Common::format_date()` argument vectors prove the authentic renderer. The adapter then binds the same note object and immutable snapshot, notes collection/order, Entry snapshot/key, form identity, initial-vs-stored event identity, strict raw UTC `note->date_created`, independently derived WordPress-site localized timestamp, exact integer timestamp + `$gmt === true` semantics, and request-local one-shot date/time marker ownership. Replay, stale context, re-entrant borrowing, note/notes/Entry/form substitution, unsupported formats, malformed source and conversion failure all fall back to native output. Time-digit shaping remains a separate row-local stage and is allowed only after the same row's calendar conversion succeeds; it never parses or recalculates time.

Exact Flow/GF version equality and whole-file Flow Entry Detail/Common/Print or GF Common fingerprints are no longer production Timeline activation authorities. They remain exact-package/source qualification evidence in WU008/CI against the Owner-supplied Flow 3.1.0 baseline. Synthetic version-only or source-fingerprint-only drift is architecture/falsification evidence, not qualification of a real newer Flow/GF package. Print owns no independent calendar or compatibility engine: only when the same live admitted `Gravity_Flow_Entry_Detail::timeline()` invocation is enclosed by `Gravity_Flow_Print_Entries::render()` may `gravityflow.print` inherit the Timeline result. The nearest Timeline invocation owns attribution; a nested Timeline cannot borrow an outer Print owner. A future Print path that stops traversing Timeline therefore remains native/unclaimed while ordinary Timeline remains independently eligible. Status `due_date` and Entry Detail Scheduled remain the exact Flow 3.1.0 residual calendar no-admission surfaces. Timeline and Print remain outside the separate Entry Detail Persian-digit adapter.

See `docs/G008_JALALI_PRESENTATION.md` for converter provenance, `docs/G008_SYSTEM_DATE_EXPANSION.md` for the exact Flow 3.1.0 runtime/source evidence baseline, `docs/G010_WU03_BATCH1.md` for the migrated Inbox/Status compatibility contracts, `docs/G010_WU03_BATCH2.md` for the Entry Detail compatibility split, and `docs/G010_WU04_TIMELINE_CONTRACT.md` for the Timeline/Print runtime-authority migration.

## G-010 Gravity Flow compatibility diagnostics foundation

`PGR_Gravity_Flow_Compatibility_Diagnostics` is a small reporting/governance component loaded with the existing non-disableable admin infrastructure. WU-02 introduced it without changing production adapter eligibility. Runtime safety decisions remain adapter-local; diagnostics may only observe a decision after the adapter has made it.

The capability allowlist reuses the established G-008 Gravity Flow surface IDs for Inbox, Status, Entry Detail, Timeline/history and inherited Print. It is intentionally not a second source-semantics registry. Observations use exactly four states: `AVAILABLE`, `DEGRADED`, `UNAVAILABLE`, and `NOT_EVALUATED`. Stable `PGR-GFLOW-*` reasons classify contract satisfaction, unqualified host identity/version, unavailable seam/source contract, missing request/caller context, invalid source data, non-applicable module/locale/context, conversion failure, and absence of trustworthy evaluation. Human explanations are source-owned by the reason catalog rather than accepted as free-form request data.

The request-local recorder accepts only a known capability ID, state and reason. It has no generic context/payload parameter and records no user, form, entry, URL, cookie, token, request body, source excerpt or stack trace. Within one request, precedence is deterministic and failure-preserving: `UNAVAILABLE > DEGRADED > AVAILABLE > NOT_EVALUATED`; equal-state later observations replace earlier observations.

System Status is a separate request, so the reporter may keep one small cross-request latest snapshot in the non-autoloaded `pgr_gravityflow_compatibility_latest` option. Schema version 1 stores only `capability_id`, `state`, `reason_id`, the source-owned short summary, `observed_at`, and the observed Gravity Flow version. The complete serialized snapshot is capped at 8192 bytes, observations older than seven days or implausibly future-dated are discarded, and persisted evidence from another currently observed Gravity Flow version is not trusted. Missing, malformed, stale or version-mismatched data renders as `NOT_EVALUATED`, never as incompatible and never as activation authority.

### WU-03 Batch 1 — direct Inbox/Status contract migration

The five direct capabilities `gravityflow.inbox.date-created`, `gravityflow.inbox.last-updated`, `gravityflow.inbox.due-date`, `gravityflow.status.date-created`, and `gravityflow.status.workflow-timestamp` now record diagnostics only after their adapter-local runtime contracts are evaluated. They do not call `status_snapshot()`, read `pgr_gravityflow_compatibility_latest`, or consult a previous request's observation to decide conversion. `AVAILABLE / PGR-GFLOW-CONTRACT-SATISFIED` means the current callback's contract passed; host/context/source/conversion failures map to the existing bounded reason taxonomy and preserve native output for only the affected capability.

These five adapters no longer read the localization product `target_version` or compare the runtime version string with `3.1.0`. They still require a bounded syntactically valid `GRAVITY_FLOW_VERSION` observation plus the canonical `GRAVITY_FLOW_PLUGIN_BASENAME = gravityflow/gravityflow.php` identity. The version string remains reporting evidence, not the compatibility oracle. Localization/source-admission policy remains exact-version bounded and is not modified by G-010.

### WU-03 Batch 2 — Entry Detail compatibility split

The four admitted Entry Detail workflow-info date capabilities now use the 5.1.0 capability-local host/marker contract rather than the earlier exact-target-version exception. Runtime checks require canonical Flow basename, a defined actual-string `GRAVITY_FLOW_VERSION` bounded by the existing syntax/length rule, and the exact request-local marker/format plus GMT/integer timestamp semantics; localization `target_version` equality is not consulted for admission. A complete four-call render may support four `AVAILABLE` observations, while any five-call render converts all five marked dates and then emits no four-capability observation. The Owner-supplied Flow 3.1.0 package and source fingerprints remain authentic CI qualification evidence, not a runtime version lock or evidence that an actual newer package has been qualified.

The Entry Detail Persian-digit PHP gate remains the separately migrated path: it does not use exact target-version equality, but keeps the post-workflow-info hook, Persian locale, canonical host identity, bounded runtime-version observation, asset availability and one-time enqueue contract. Its browser selector/text-node contract is unchanged. No new digit-shaping diagnostics ID is added because the PHP boundary cannot prove the browser outcome without adding disproportionate instrumentation. `gravityflow.entry-detail.schedule` plus `gravityflow.status.due-date` remain calendar-unadmitted. Timeline/history and inherited Print are migrated separately by WU-04 rather than inheriting the Entry Detail exception. See `docs/G010_WU03_BATCH2.md` for the full Entry Detail contract map and falsification boundary.

### WU-04 — Timeline/Print behavioral compatibility migration

`gravityflow.timeline-history` now uses actual request-local Timeline behavior as production compatibility authority. Exact Flow/GF version equality and whole-file source fingerprints were removed only after their safety properties were replaced by the stronger caller/data/identity/timestamp/marker contract described above. Bounded syntactically valid Flow/GF version observations remain provenance, not ranges or hidden whitelists. Whole-file hashes remain qualification-only evidence and are still checked against the exact Owner-supplied package in WU008.

Diagnostics remain downstream of this decision. Timeline records only after an actual Timeline candidate path is evaluated; `gravityflow.print` is recorded only when the current nearest Timeline invocation is actually enclosed by `Gravity_Flow_Print_Entries::render()`. Print source drift cannot disable ordinary Timeline, and an ordinary Timeline render cannot fabricate a Print observation. Persisted diagnostics never participate in activation. See `docs/G010_WU04_TIMELINE_CONTRACT.md`.

### G-010 package qualification boundary

Owner decision 2026-12-15 retires WU-05 Radar and its monitoring, observation, publication, repair and acceptance obligations without replacement. Absence of Radar is not a product defect. Historical evidence remains in Git; see the [pre-retirement record](https://github.com/rezahh107/PersianGravity/blob/81ab4cfb26e6980280b684d2be9c8d022d60f2f1/docs/G010_WU05_UPSTREAM_RADAR.md). The Owner-controlled Flow qualification package remains exact `3.1.0` in `tools/compatibility/gravityflow-package.json`; future Owner-supplied packages require integrity verification, separate source/runtime/browser qualification and explicit admission. `PGR_Gravity_Flow_Compatibility_Diagnostics` remains reporting-only and does not determine production adapter eligibility.

## Safe disable

Usage inspection runs only on an explicit disable POST and reads Gravity Forms form configuration through `GFAPI::get_forms( null, false )`. It does not scan Entries or use direct SQL.

States:

- `USED` — disable is blocked.
- `UNUSED` — disable is allowed.
- `UNKNOWN` — a second explicit confirmation is required.

Detection:

- custom field modules: field type match.
- `jalali_presentation`: saved G-011 `{pgr_jdate_*}` references in serializable Gravity Forms form metadata return `USED` and block disable, even though the module does not own migrated Entry data. Verified absence with valid form metadata returns `UNUSED`; missing/invalid metadata, unavailable GFAPI or failed enumeration returns `UNKNOWN` and requires the existing second confirmation. Inspection is metadata-only, with no Entry or direct SQL scan.
- digit normalization: form-level `pgr_normalize_digits`.
- Iranian address: Address field with `addressType = iran`.
- Iranian currency: intentionally `UNKNOWN`; safe site-wide non-use is not inferred from incomplete form metadata.
- Gravity Forms/API unavailable or enumeration failure: `UNKNOWN`.

Enable never performs a usage scan.

### Scanner Profiles rejected Edit identity (merged PR #110)

`PGR_Product_Admin` owns the active native Scanner Profiles page hook and forwards same-screen POST processing to `PGR_Admin` before WordPress sends the admin header. `profile_save_attempt()` verifies the capability/nonce through its caller and passes the separate sanitized `existing_id`, revision, incarnation and submitted profile to the unchanged Registry v2 writer. Rejection remains request-local; success uses the existing redirect.

In `PGR_Admin::render_profiles_page()`, rebuilding a rejected Edit explicitly restores the **immutable display/form Profile ID** from the original `existing_id`, while keeping the submitted *editable* fields intact and the same revision/incarnation for the retry form. Without this separation, a tampered submitted `profile[id]` can wrongly become the hidden `existing_id` on the next POST even though the original attempt was correctly rejected. No server-side write is authorized by form reconstruction: the unchanged Registry checks immutable ID/contract, revision, incarnation and DB compare-and-swap on every retry. The rejected Edit remains an Edit, not Create. No sessions, transients, side tables, auto-rebase, schema or mapped-GFAPI changes.

The negative browser qualification intentionally changes the readonly ID in an authenticated form, verifies refusal/no mutation/original hidden identity preservation and correct guarded retry. `docs/VALIDATION.md` distinguishes those candidate tests from production rollout, actual SQL outage and complete UI/accessibility acceptance.

## Admin architecture

`PGR_Product_Admin` owns the 4.2 product shell and reuses `PGR_Admin` for the existing Scanner Profiles implementation and Settings registration. The menu is:

1. Overview
2. Scanner Profiles
3. Settings
4. System Status
5. Help & Documentation

Overview renders bilingual module metadata, text state, nonce-protected POST controls, Help links, and second-confirmation warnings. Persian is primary only when `get_user_locale()` starts with `fa`; otherwise English is primary. Technical IDs are LTR.

All module writes require `manage_options`, POST, nonce, a source allowlist, sanitization, and `wp_safe_redirect`.

Scanner Profile deletion remains separate from module disable. The list opens a read-only GET confirmation for exactly one valid custom profile, showing its label, stable public ID, unchanged-form-mapping consequence and Cancel link. Missing or built-in profiles have no destructive confirmation form. The existing `admin_post_pgr_scanner_profile_delete` POST still requires `manage_options`, exact public ID, WordPress nonce bound to ID **and** confirmed fingerprint, displayed-label equality, and the built-in/nonexistence guard. Gravity Forms form usage is not scanned, and deletion does not rewrite GFAPI form metadata.

### Scanner Registry v2 — merged source via PR #106, not a new public release

The only canonical store remains the non-autoloaded WordPress `pgr_scanner_profiles` option. The merged Registry v2 source uses `schema_version = 2`, retaining the stable public profile ID and validated parser/output definition. Each new custom profile receives an unpredictable 128-bit hex `incarnation_id` at CREATE and an integer `revision` starting at 1; an accepted edit increments its revision while preserving the incarnation and immutable executable parser/output contract. A stale edit form must present the current incarnation and revision or fail. Built-in `sayad_v01` remains source-owned and cannot be mutated.

`snapshot_fingerprint()` hashes the validated complete canonical profile (ID, label, enabled, kind/read-only, parser and ordered output keys/labels/required flags) **plus the stored incarnation and revision**. The confirmed POST checks the signed action, current label and fingerprint, then passes that fingerprint into `delete_custom_profile()`; the Registry independently checks it once more against a fresh database snapshot. All Registry create/edit/delete/migration writes use the same bounded conditional persistence path: for an existing option, a prepared `UPDATE` constrained by option name and `BINARY` equality to the exact previous serialized `option_value`; for initial creation, a unique-name `$wpdb->insert()`. Only one affected row counts as success. A conflict, invalid storage, or write failure is rejected, without a misleading successful deletion. Registered Options API write hooks are mirrored where applicable; value-changing write filters are rejected rather than trusted to bypass canonical state. Option caches (`options`, `alloptions`, `notoptions`) are invalidated after successful writes. The conditional database write, **not** the nonce or cache eviction, is the conflict-detection boundary. Arbitrary external direct writers to this option are unsupported.

This mechanism closes both **historical v1** failure types within the tested host: (1) an old A confirmation cannot delete a newly created B even if public ID and content are identical, because incarnation differs; (2) a replacement between handler validation and Registry commit fails the exact-old-serialized-value condition. A fresh confirmation for the current incarnation may delete it. The v1 fingerprint-only and handler-read/ID-delete mechanisms below the 2026-11-01 decision checkpoint are **historical diagnostics, not merged Registry v2 source behavior**.

Valid stored v1 can be read for compatibility, but cannot be saved/deleted by the v2 Registry without an **explicit operator-invoked**, idempotent `migrate_v1_to_v2( $verified_backup_sha256 )`. `pre_migration_backup()` supplies the exact raw pre-migration serialized bytes and SHA-256 only for strictly valid, losslessly representable legacy records. The operator must separately retain and verify the backup before conversion; unknown/malformed records, changed raw bytes or failed CAS reject migration. No activation/read migration and **no automatic or lossless v2-to-v1 downgrade** exists. Restoring old v1 code against a v2 Registry is unsafe: first stop all writers, retain current v2 for comparison, restore the **matching historical plugin version and matching pre-migration raw Registry backup**, then check GFAPI mappings and account for **loss of all subsequent Registry writes**.

**Decision and proof boundary:** The 2026-11-01 [Manager-approved candidate disposition in PR #105](https://github.com/rezahh107/PersianGravity/pull/105) supersedes that draft's earlier *pending technical-direction approval* language for **candidate development/tests only**. It did not itself authorize merge, release, deployment or live migration; PR #105 remains a separate, unmerged historical decision record. [PR #106](https://github.com/rezahh107/PersianGravity/pull/106) subsequently **merged into `main` on 2026-11-01** (merge commit `810ed1eabf956f7073ea7f568fc7d1c24a69b661`), and its Registry v2 implementation is present in current `main`. The source merge occurred after the public `v4.10.0` baseline and did not itself publish a new release. Production deployment, explicit v1→v2 migration and site-specific rollback qualification remain separately constrained. Its historically tested candidate Head `a5d796c053df3f932fbcee3fde47ddcbe10fbe0a` passed CI, WU008 authentic WordPress 6.8.3/MariaDB independent PHP-worker CAS and Redis Object Cache 2.8.0, authenticated fa_IR/en_US deletion cases, and a separate Scanner Editor Chromium plus matched v4.10.0 binary/backup restore rehearsal. See [source-bound evidence and its limits](VALIDATION.md) and [migration/rollback contract](SCANNER_PROFILE_V2_CANDIDATE.md). Those disposable tests do **not** establish behavior on the Owner's production hosting, unknown cache providers, external option writers, crash/outage sequences or lost post-backup GFAPI edits; the separately required Scanner list/edit UI review remains outstanding.


## Help and i18n

`PGR_Help_Catalog` is static code-owned version-controlled content. It contains Persian and English topics and is not stored in options or fetched remotely. Help language is restricted to `fa` or `en`. `WP_Screen::add_help_tab()` supplies concise contextual help links for PersianGravity admin screens.

Ordinary UI remains WordPress gettext with text domain `persian-gravityforms`. Explicit FA/EN module metadata exists only for always-visible product capability presentation and the bilingual Help Center.

## Existing data contracts

- `pgr_settings` — current plugin settings, including `default_force_english`.
- `pgr_scanner_profiles` — the single non-autoloaded Custom Scanner Profiles Registry option; v2 candidate adds persisted per-creation incarnation and revision while public IDs and GFAPI mappings stay unchanged. Existing stored v1 requires explicit guarded migration before writes.
- `pgr_modules` — module state only.
- field types, `pgr_normalize_digits`, Scanner Profile selection, and mappings — Gravity Forms form metadata.

Disable does not delete Entries, field definitions, settings, profiles, mappings, or form metadata. G-008 adds no database migration, custom table, or alternate date storage.

## Scanner invariants

Structured Scanner remains `displayOnly` and transient. Its raw capture is not intentionally persisted as a Scanner value. Only ordinary `text` and `hidden` destinations are supported. Mapping is validated as an atomic fail-closed update plan.

Built-in `sayad_v01` remains a structural `segments_v1` profile with exactly:

`qr_version`, `owner_type`, `owner_identifier`, `iban`, `bank_branch`, `cheque_serial`, `sayad_id`.

It adds no Sayad checksum authority, bank validity, cross-bank guarantee, payment behavior, or online inquiry.

## Localization provider

Localization is cross-cutting infrastructure, outside `PGR_Module_Registry` semantics and never gated by `pgr_modules`. Registration follows plugin constants and precedes all late lifecycle registration. The seven-module manager and bilingual admin/help remain independent from localization provider state.

Decision C: **Shared Core + Declarative Product Manifests + Bounded Adapters**.
`PGR_Localization` is the single shared core. `includes/localization/products.php`
contains data for `gravityforms`, `gravityflow` and `gk-gravityview` only. No standard
product classes or service container are introduced. GravityView's owner-supplied
`gravityview` prefix is data; no executable exception is claimed without exact
package evidence.

Registration is synchronous in the main plugin file, before any late lifecycle
hook and without gettext, foreign loads or optional vendor classes. Optional
products may all be absent. Requests before PersianGravity itself loads cannot be
intercepted; already-loaded state is preserved.

`lang_dir_for_domain` supplies a provider directory only if Core has no upstream
path and a managed `fa_IR` catalog exists. During actual PHP requests,
`load_translation_file` makes a guarded native `load_textdomain()` call to load
provider entries first, then retains Core's upstream file attempt. Core provides
MO/PHP parsing and lookup; upstream-only keys remain available. No vendor paths
are overwritten and no PO is read at runtime.

JS uses content composition through `load_script_translations`; provider-only
fallback is supplied through `pre_load_script_translations` only at the final
`file=false` request. Partial catalogs retain upstream keys, context/plural arrays
and compatible metadata. It applies only to approved handles/domains and `fa_IR`.
PHP-localized script data relies on PHP translations.

PO, compilation, census, review provenance and artifact drift belong to development/
CI. The runtime performs only discovery, request-driven file resolution and overlay.
PersianGravity's own UI remains on `persian-gravityforms`. Provider ownership means
a local generic overlay, not vendor file ownership or official upstream status.
Provider entries win; missing entries fall back to vendor/TranslationsPress.
No updater disabling, remote download, runtime compilation, translation DB/editor,
plugin scanning or project-specific terminology is permitted.

**Current source/content boundary:** exact owner-supplied Gravity Forms 3.1.1.1, Gravity
Flow 3.1.0 and GravityView 3.3.4 packages are inspected and pinned as source evidence.
GravityView is `PACKAGE_INSPECTED_METADATA_ONLY` from package SHA-256
`af5959fb6bf0cfcb4d07d14b1933cf9ea0a9d0f994b9991f27aed47edbcb9829`, with
`project_source_authority=OWNER_SUPPLIED_EXACT_PACKAGE` and `vendor_authenticity=NOT_PROVEN`.
Its exact package contains no vendor POT, so `vendor_pot_sha256=null` and no POT hash is
invented. The primary `gk-gravityview` source census is 3127 canonical identities, 127
contextual identities, 42 plural identities and 3931 source references. `gk-query-filters`
remains a bounded separate Composer dependency/domain and is not manifested or runtime-
activated by PersianGravity. GravityView contributes six source-backed surfaces; the full
registry is 19 surfaces total: 6 Gravity Forms + 7 Gravity Flow + 6 GravityView.

GravityView production content authority is revision 3 `CONTENT_ADMITTED_FULL`. All six accepted Surface Registry records remain independently validated and unchanged: frontend shortcode 2, Gutenberg View block 1, Admin Builder 340, Foundation Settings 41, Entry Approval 30, and Search Widget 53. Their 467 surface occurrences still deduplicate to the same deterministic 461 historical identities. One exact reviewed `PRODUCT_REMAINDER` adds the disjoint 2666 residual source-backed identities, so the locked GravityView 3.3.4 source authority is exactly 3127/3127. The remainder review is bound per identity to the committed translation, requires two semantic/context passes, and records zero unreviewed/rejected entries. One exact singular/plural source pair shares a WordPress gettext runtime lookup family; the admission model therefore keeps all 3127 source identities while the generated runtime provider contains 3126 canonical runtime entries plus evidence-bound plural lookup aliases. `gk-query-filters` remains outside the manifested/runtime-activated provider boundary. GravityView script handles remain zero and no GravityView translation JSON is generated. Upstream/vendor/TranslationsPress fallback now applies only to identities outside the admitted exact-version source census. The dedicated G006 GravityView runtime lane verifies the exact 3.3.4 package, full source/runtime census boundary, provider precedence/fallback, fa_IR RTL frontend/admin rendering, and representative Persian labels without promoting that representative browser exercise to exhaustive UI coverage.

Gravity Forms production content authority is revision 3 `CONTENT_ADMITTED_FULL`. Its six historical accepted Surface Registry records remain unchanged and deduplicate to 1759 identities; one exact reviewed `PRODUCT_REMAINDER` adds the disjoint 2448 residual source-backed identities. The complete locked Gravity Forms 3.1.1.1 authority is therefore 4207/4207 accepted Persian identities. The known vendor-POT-only stale identity remains excluded. Gravity Forms script handles remain zero and no Gravity Forms translation JSON is generated.

Gravity Flow production content authority is revision 3 `CONTENT_ADMITTED_FULL`. Its seven historical accepted Surface Registry records remain unchanged: shortcode 15, Inbox 255, Status 43, Reports 20, Form Settings / Admin Builder 391, Settings & Integrations 44, and Entry Detail Sidebar 0. Their 768 surface occurrences still deduplicate to 732 identities; one exact reviewed `PRODUCT_REMAINDER` adds the disjoint 366 residual identities. The complete locked Gravity Flow 3.1.0 authority is therefore 1098/1098 accepted Persian identities. Inbox and Status locked fingerprints remain unchanged, and the zero-identity Entry Detail Sidebar record remains explicit and auditable. Gravity Flow script handles remain zero and no Gravity Flow translation JSON is generated.

Across the exact locked-source censuses, accepted Persian source coverage is now 8432/8432: Gravity Forms 4207/4207, Gravity Flow 1098/1098, and GravityView 3127/3127. Provider authority remains exact-version bounded; `action-scheduler` and `gk-query-filters` remain outside the owned runtime provider boundary, vendor/upstream plugins remain unmodified, and no native product JS handles/provider JSON are activated. The GravityView source/runtime count split (3127 admitted source identities → 3126 canonical gettext runtime entries) is an explicit evidence-bound projection, not an omission. Full accepted content authority for these exact versions does not establish ecosystem-wide, future-version, all-browser-exercised, or native-product-JS localization coverage. See `docs/ARCHITECTURE_CONTENT_ADMISSION_V2.md`, `docs/VALIDATION_CONTENT_ADMISSION_V2.md`, `docs/WU004_GRAVITYVIEW_SOURCE_ADMISSION.md`, and `docs/WU006_GRAVITYVIEW_FRONTEND_CONTENT_ADMISSION.md` for the historical bounded source/content contracts.

## Scope

PersianGravity does not own Gravity Flow workflow, GravityView business behavior, SRWF business logic, fonts, payment gateways, arbitrary external plugin translations, OCR/camera scanning, online Sayad inquiry, or custom databases. G-008 owns only explicitly admitted presentation seams. Flow Inbox `date_created`/`last_updated`/`due_date` and Status `date_created`/`workflow_timestamp` use capability-local runtime contracts with authentic exact 3.1.0 evidence; a version-string difference alone is not their runtime veto, but no real newer Flow package is qualified by that fact. Entry Detail workflow-info Submitted / Last Updated / Due / Expiration use canonical Flow host identity, a valid bounded string-version observation, and their shared request-local marker/format/GMT/integer-timestamp contract; the 5.1.0 Owner decision removed exact equality with the repository Flow target version despite the seam's lack of semantic row identity. A fifth valid marked call is converted before the post-render diagnostic observer and results in no four-capability observation. The date adapter never calls operational workflow getters. Separately, the Entry Detail Persian-digit adapter remains version-equality-independent under canonical host identity, `fa_IR`, exact post-render hook and exact browser DOM/text-node constraints. Timeline conversion uses its capability-local canonical-host/caller/data/note/entry/form/timestamp/marker contract and preserves raw `date_created`, note/event identity, bodies, ordering and surrounding native time semantics; exact runtime version equality and source hashes remain CI qualification evidence rather than activation authority. Print owns no independent calendar adapter and inherits presentation only when the same live verified Timeline invocation is actually traversed by Print; Print divergence remains capability-local and cannot disable ordinary Timeline. Exact Flow 3.1.0 Status `due_date` and Entry Detail Scheduled calendar conversion remain evidence-qualified final no-admission surfaces. When `jalali_presentation` is enabled and the effective WordPress locale is exactly `fa_IR`, the dedicated Entry Detail digit-presentation adapter attaches only to `gravityflow_below_workflow_info_entry_detail` and enqueues a footer script after canonical host identity plus bounded version observation. That script requires the exact host wrapper `#gravityflow-status-box-container > #submitcomment > #minor-publishing.gravityflow-status-box` and mutates only rendered, non-hidden text nodes below `.gravityflow-status-box-field`; it never writes attributes, URLs, `data-*`, element IDs, form/control values or server state. Visible Entry ID text is therefore shapeable while its native ASCII `lid` query value remains unchanged. Scheduled/current-step field text can receive digit glyph shaping because it shares the same exact status-box field contract, but this does not admit Scheduled calendar conversion. Timeline and Print remain outside this digit-shaping adapter; Print does not render the workflow sidebar. Global WordPress dates, ordinary GF Date fields, GravityView dates, and unqualified future Flow package behavior remain outside the admitted evidence boundary.

## G-007 bounded Gravity Perks family extension

G-007 keeps `PGR_Localization` as the single shared runtime core. `includes/localization/products.php` continues to hold the prior Gravity Forms / Gravity Flow / GravityView manifest data; `includes/localization/registry.php` now merges that unchanged set with the bounded G-007 data in `includes/localization/g007-products.php`. The only added domains are `gravityperks`, `gp-file-upload-pro`, and `gp-advanced-select`, bound to exact package versions 2.3.16, 1.5.13, and 1.1.21 and admitted primary-domain censuses 83, 39, and 5. Observed cross-domain/default-domain calls are evidence only and do not activate unrelated domains.

GP File Upload Pro remains data-only at runtime: its exact source passes the relevant gettext values into the uploader through `wp_localize_script()`, so the shared PHP provider supplies the Persian labels without a new JavaScript translation subsystem. GP Advanced Select is the only G-007 product with executable compatibility behavior. `PGR_Gravity_Perks_RTL` fails closed unless `GP_ADVANCED_SELECT_VERSION` is a defined actual string with a non-empty bounded syntactically valid value, `fa_IR` + RTL are active, and the exact `gp-advanced-select-tom-select` handle is registered; exact `1.1.21` remains the source/browser evidence baseline rather than a runtime equality check; its CSS is further scoped to the authentic `.ts-wrapper.gfield_select.plugin-change_listener.rtl` state and uses logical inline padding to mirror the caret reserve. Exact-package WU008 browser evidence verifies that seam in RTL and verifies native no-adapter behavior in LTR. Vendor package bytes, vendor CSS, and updater behavior remain untouched.
## G-011: explicit Jalali Merge Tags (2026-10-27)

The Owner superseded the automatic Post-native conversion method. The opt-in `jalali_presentation` module loads `PGR_GF_Explicit_Jalali_Merge_Tags` only when enabled; this host-supported `gform_replace_merge_tags` callback replaces its collision-free explicit tags using the existing G-008 facade. It never calls the native rendering engine again. Existing native date/raw/timestamp/relative tags stay native. Dedicated tags can be stored in Confirmation/Notification metadata, so on-demand form metadata usage detection now blocks unsafe module disable. See `docs/G011_EXPLICIT_JALALI_MERGE_TAGS.md`. Page/Redirect Query String destination navigation (ordinary/AJAX, Page/Redirect, enabled/disabled) is independently runtime-qualified only against exact licensed GF 3.1.1.1 and disposable WordPress in [WU008 #40649882507](https://github.com/rezahh107/PersianGravity/actions/runs/40649882507), with server-side destination receipts and unchanged persisted Form/Entry checks. This is not a runtime-version pin or qualification of other consumers/versions. On-demand disable inspection preserves USED > UNKNOWN > UNUSED; per-form JSON serialization failure is UNKNOWN, while a confirmed tag in any other form remains USED.

## Bounded UNKNOWN disable decision presentation (PR #98)

The original `PGR_Module_Usage::inspect()` tri-state remains the only disable-safety classification. After authenticated POST/nonce verification, the first UNKNOWN request stores a five-minute user-scoped transient `pgr_disable_confirm_<user_id>` containing an unpredictable module-bound ticket; the redirect returns this ticket as **presentation-only** context. Overview renders a single top-level bilingual decision only if module/query/ticket/user context matches, the module is still enabled and a new inspection still reports UNKNOWN. The affected module is omitted from the lower grid only while that top decision is active. Forged, mismatched and stale GETs render no action form.

The actual second POST must still satisfy capability and nonce checks, a matching one-time ticket, and **fresh** `PGR_Module_Usage::inspect()` (USED blocks, UNUSED remains directly disableable). Cancel uses the ticket to revoke transient UI intent, redirects to the clean Overview and never changes `pgr_modules`. No transient is a usage cache or runtime gate; no GF vendor or form metadata is changed. This bounded state is entirely separate from existing module persistence and frontend activation contracts.


## Overview module inventory presentation (merged PR #99)

The source-owned `PGR_Module_Registry::all()` still determines the canonical seven module identities, order, bilingual metadata and default state. `PGR_Product_Admin::render_overview_page()` now emits a single `.pgr-module-list` with row-scoped identity/details and an adjacent state/action control group, while `assets/css/pgr-admin.css` owns only scoped responsive presentation. Each row keeps one existing POST form with identical fields, nonce, capability boundary and server handler, and the Help link points to the same topic; `aria-labelledby` binds both actions to the module heading. At widths <=782px, controls move beneath details without changing DOM/keyboard order.

PR #98's separately rendered, near-top UNKNOWN decision remains unchanged. While it is valid, the target row is omitted and the decision identifies that same target; together with the other six rows the page still represents all seven distinct modules. No parallel state, i18n exception or module activation is introduced.

### G-011 native Merge Tag picker integration (PGR-12)

`PGR_GF_Explicit_Jalali_Merge_Tags` retains `gform_replace_merge_tags` as the single post-native rendering path (reusing `PGR_Jalali_Presentation` and `GFCommon::parse_date()`) and adds `admin_enqueue_scripts` (priority `999`) to attach a minimal, defensive inline script before `gform_gravityforms_admin` using the native `gform_merge_tags` JavaScript filter.

- **Eligibility & capability-based compatibility:** no exact Gravity Forms version equality is used. Server-side registration requires `jalali_presentation` enabled, site `get_locale() === 'fa_IR'`, verified `PGR_Jalali_Presentation` conversion and registered `replace()` hook, syntactically valid `GFForms::$version >= PGR_MIN_GF_VERSION` (`3.0`), `GFCommon::current_user_can_any( 'gravityforms_edit_forms' ) === true`, supported admin pages (`notification_edit`, `confirmation`), enqueued `gform_gravityforms_admin`, strict positive-integer request form ID, and matching `GFAPI::get_form()` array. Client-side registration performs a self-cleaning `addFilter`/`applyFilters`/`removeFilter` behavioral probe verifying callback invocation, identity preservation, and `elementId` forwarding; on each invocation it targets only `_gform_setting_message`, verifies target editor DOM compatibility (`textarea` or text-like `input`, or `readyState === 'loading'`), and validates that incoming `groups` is an extensible object containing valid native group/tag entries before adding a cloned `groups.pgr_jalali_dates` entry.
- **Dynamic field discovery:** `eligible_date_field_tags()` verifies `GFCommon::parse_date()` behaviorally before enumerating fields. Only strict `GF_Field_Date` instances (`get_class === GF_Field_Date`, `type === 'date'`, empty/`'date'` `inputType`, valid string `dateFormat` when set, matching `formId` when set, unique canonical positive `id`, scalar/null `label`) produce `{pgr_jdate_field_N}` entries. `pgr_jalali_date`, non-date fields, subclasses, raw arrays, duplicate IDs, cross-form fields, and malformed metadata are excluded without fatal errors.
- **Native preservation, RTL, and fallback:** native group ordering, search, keyboard interaction, selection/caret insertion, and non-target editors (`queryString`, subject, etc.) remain untouched. A scoped inline RTL CSS rule attaches to `gform_admin`, `gform_settings`, or `common` only when the picker activates. Form switching refreshes `window.__pgr_jdate_picker_catalog` without duplicating the filter callback. Any missing or incompatible capability degrades cleanly to the unmodified native picker.
