=== Persian Gravity Forms ===
Contributors: rezahh107
Requires at least: 6.7
Requires PHP: 8.2
Stable tag: 5.1.0
Tags: gravity forms, persian, iran, national id, jalali, scanner

Focused Persian and Iranian capabilities for Gravity Forms with runtime module control, bilingual product UI, and local help.

== Scanner failed-save Edit identity (merged PR #110) ==

The merged PR #110 Scanner failed-save implementation keeps the native WordPress same-request recovery for rejected Create/Edit submissions. For a rejected Edit, the immutable Profile ID and hidden existing_id are reconstructed from the original nonce/capability-checked request identity, never from a mismatched submitted profile[id]. The submitted editable labels, outputs and parser values remain available for correction; the original revision and incarnation are retained for Registry v2 CAS. The rejected Edit cannot silently become Create or overwrite a newer profile. Successful saves still redirect. No extra persistence or automatic rebase is introduced.

The mismatch/guarded-retry regression passed in the licensed disposable WU008 lane, alongside ordinary Create/Edit, stale revision, controlled WordPress option-filter rejection, and unchanged GFAPI mapping checks. These historical results establish the exercised merged-source behavior, not live database failure proof, deployment, broader UX acceptance, or qualification of a later release package. See docs/SCANNER_SAVE_RECOVERY.md and docs/VALIDATION.md.

== Description ==

Persian Gravity Forms provides generic Persian/Iranian functionality for Gravity Forms. It also provides explicitly manifested `fa_IR` localization overlays for bounded Gravity ecosystem products; it does not own typography, workflow business rules, payment gateways, or arbitrary third-party translations.

Current repository source exposes six bounded source-defined modules enabled by default for backward compatibility plus one bounded opt-in module:

* Iranian National ID (`pgr_national_id`).
* Jalali Date (`pgr_jalali_date`).
* Jalali System-Date Presentation (`jalali_presentation`) — opt-in; verified presentation covers Gravity Forms Entries List `date_created`, Gravity Flow Inbox `date_created`/`last_updated`/`due_date`, Status `date_created`/`workflow_timestamp`, and Entry Detail Submitted / Last Updated / Due / Expiration with authentic Flow 3.1.0 evidence, Timeline/history with inherited Print presentation under a capability-local behavioral runtime contract and authentic Flow 3.1.0 CI baseline. Stored/native timestamps, DB/API/query/search/sort/filter semantics and workflow-owned operational values remain host-owned. Inbox/Status direct adapters and Timeline may remain eligible across syntactically valid version-string drift when their stronger capability-local contracts hold; Timeline additionally requires its exact caller/data/note/Entry/form/timestamp/one-shot-marker invariants. Entry Detail workflow-info dates do not: the shared format/date_i18n seam has no semantic row identity, so date marker ownership is exact repository-target-version gated before conversion. The separate Entry Detail Persian-digit adapter remains version-equality-independent under its canonical-host/locale/DOM contract. Print has no independent calendar engine and inherits only when its live render actually traverses the admitted Timeline path. Automatic conversion of GravityView 3.3.4 `date_created`/`date_updated` is temporarily suspended for all versions to preserve host display decisions; native output remains unchanged. Other Jalali capabilities remain enabled according to their existing settings.
* Iranian Address type and province choices.
* Form-level Persian/Arabic digit normalization (`pgr_normalize_digits`).
* Iranian Rial (IRR) and Toman (IRT) currency definitions.
* Structured Scanner (`pgr_structured_scanner`).

The Module Manager affects real runtime participation. Disabled modules do not register their owned Gravity Forms fields/hooks and do not enqueue their owned frontend assets. Core administration, Settings, System Status, Help, translation bootstrap, dependency notices, Module Registry, and Scanner Profiles administration remain available.

The existing six modules retain their previous default-enabled behavior. `jalali_presentation` defaults disabled, including on upgrades whose schema-v1 module option predates G-008, so installing/upgrading PersianGravity cannot silently change system-date presentation.

Before disable, PersianGravity performs a bounded Gravity Forms form-metadata usage check. Confirmed use blocks disable. When safe non-use cannot be established, the state is UNKNOWN and a second explicit confirmation is required. No Entries are scanned and no direct SQL is used. `jalali_presentation` now supports explicit Jalali Merge Tags saved in form configurations: detected `{pgr_jdate_` usage blocks module Disable, and indeterminate form metadata follows the existing UNKNOWN/second-confirmation safeguard. Disabling never deletes forms or Entries; if the handler is absent, dedicated tags may appear literally in output.

Overview always presents capability names and concise descriptions in Persian and English. Ordinary application UI remains WordPress-gettext based with the `persian-gravityforms` text domain.

The complete Help & Documentation Center ships locally with Persian and English content and native WordPress contextual help links.

= G-014 optional native Inbox RTL (merged PR #114) =

**G-014 (merged PR #114):** An independent, optional `pgr_settings[gravity_flow_inbox_rtl]` setting defaults **OFF**; it is not a Module Registry switch. With strict integer ON and the canonical Gravity Flow 3.1.0 host, the `gform_loaded` adapter registers `gravityflow_js_config_shared` at priority 11 after the native priority-10 producer and adds `enableRtl` **only if missing** on genuine producer-verified Inbox grids, based on `is_rtl()`. It never overwrites a host/integration value. Gravity Flow owns Inbox 1 task membership, permissions, data, operations, sorting, pagination, AG Grid construction and persisted column state. GPP independently owns its four-selector physical-LTR-axis preference; neither plugin writes the other's option.

`pgr_gravity_flow_inbox_rtl_status()` v1 is an optional, public **read-only** seam reporting requested state, admitted host and request direction, with `grid_mode=not_observed` (not a browser observation). The administrator-only warning consumes GPP's validated public status v1 and attributes documented Persian browser failures **only** to site `fa_IR` Frontend or effective `fa_IR` Admin locale; other RTL languages alone are insufficient. G-014 warnings, instructions and accessible descriptions use WordPress gettext in the `persian-gravityforms` domain: English primary except for `fa_IR`, which uses the bundled Persian catalog. This is a warning system, not a Grid repair, compatibility guarantee, Settings migration or private-option bridge.

[WU008 run 42517920199](https://github.com/rezahh107/PersianGravity/actions/runs/42517920199) had **27 PASS authentic reciprocal Settings controls** at source Head `8d84c1e9462a8d544d90491887907dabb750ec80` versus exact GPP Head `c8cf9fd7bb615075402b78eaa1f01dd33d855d28`; this is historical relative to the code-review repairs. The separate historical native GPP run [42469384530](https://github.com/rezahh107/Gravity-Presentation-Profiles/actions/runs/42469384530) exercised *older* PGR `311c2f5d...`: **40 PASS, 28 FAIL and 28 NOT_PROVEN**. Its Grid scroll, touch, column-order and persisted-state failures do not establish 28 independent product causes. Native Mode B compatibility and production activation remain **NOT_PROVEN**. PR #114 is merged; the historical browser results do not establish qualification of a new release package.

The feature is integrated in main; see docs/G014_OPTIONAL_GRAVITY_FLOW_INBOX_RTL.md and docs/VALIDATION.md for source-bound evidence and limits.

= Jalali System-Date Presentation =

`jalali_presentation` is separate from the dedicated `pgr_jalali_date` field. The field keeps true Jalali-domain storage semantics; the presentation module converts only explicitly known Gregorian/system sources for display.

The module uses a source-owned Borkowski-lineage Gregorian→Jalali engine and typed `DateTimeInterface` presentation facade. Gravity Forms Entries List `date_created` remains admitted through `gform_entries_field_value`. Gravity Flow Inbox `date_created`/`last_updated`/`due_date` and Status-table `date_created`/`workflow_timestamp` are admitted through capability-local contracts whose authentic qualification baseline remains exact Owner-supplied Gravity Flow 3.1.0; those direct adapters require canonical `gravityflow/gravityflow.php` host identity plus bounded valid runtime-version observation and their exact presentation/provenance seams without comparing runtime version to localization `target_version` as the activation oracle. Entry Detail workflow-info Submitted / Last Updated / Due / Expiration has a stricter boundary: because its shared format hook → owned request-local marker → exact `date_i18n` chain has no semantic row identity, the adapter reuses the repository-owned Gravity Flow `target_version` and fails closed before marker ownership when runtime Flow version differs. On exact qualified Flow 3.1.0 it preserves GMT/integer timestamp semantics, local-civil extraction without a second timezone shift, marker stripping on every owned fallback and conservative aggregate diagnostics; post-render call counting remains reporting-only, not an activation gate. Automatic GravityView `date_created` and `date_updated` presentation is temporarily suspended. The prior exact GravityView 3.3.4 output hooks could replace restricted or custom output with a date reconstructed from the Entry. The adapter now registers no output filters and its legacy callbacks return native output unchanged without reading the Entry. Existing Views require no migration for this protective fallback; their dates use native GravityView presentation until a safe replacement is qualified. This is not a permanent retirement of the product goal or a qualification of Custom Content Merge Tags. Timeline/history uses canonical Flow identity plus the authentic contiguous caller/argument/note/notes/Entry/form/event/timestamp/one-shot-marker contract; exact Flow/GF version equality and whole-file runtime hashes are no longer activation oracles, while the exact Owner-supplied Flow 3.1.0 package and source fingerprints remain CI qualification authority. The Timeline adapter changes only the localized Gregorian date component and, in a separate row-local context under `fa_IR`, shapes only visible host time digits (for example `12:01` → `۱۲:۰۱`) after successful same-row calendar admission, without changing the time value or timezone semantics. Print owns no independent calendar or digit-shaping engine: it inherits only when `Gravity_Flow_Print_Entries::render()` actually encloses that same live admitted Timeline invocation, and nested/re-entrant Timeline calls cannot borrow an outer Print owner. Native storage, raw `date_created`, note/event identity, bodies, ordering, API/state behavior and workflow semantics remain host-owned and unchanged. English/LTR Timeline and inherited Print remain native Gregorian with ASCII digits. Exact Flow 3.1.0 Status `due_date` and Entry Detail Scheduled calendar conversion remain evidence-qualified final no-admission surfaces. Separately, under `fa_IR`, Entry Detail status-box field text may receive presentation-only ASCII→Persian digit shaping after the exact post-workflow-info hook; the PHP gate uses canonical Flow identity plus bounded version observation instead of exact target-version equality, while the browser DOM/text-node safety contract remains unchanged. Attributes, Entry ID URLs/query values, form/control values and all raw/system values remain native, while non-Persian and module-disabled requests do not load that Entry Detail digit adapter. Scheduled text may receive glyph shaping when present in that same status box, but its calendar conversion remains unadmitted. Timeline/history and Print remain outside the Entry Detail digit adapter and use their own narrower Timeline time seam. G-010 compatibility details are documented in `docs/G010_WU03_BATCH1.md`, `docs/G010_WU03_BATCH2.md`, and `docs/G010_WU04_TIMELINE_CONTRACT.md`.

The V1 `VALIDATED_PRODUCT_RANGE` is Gregorian `1800-01-01..2124-03-19`. Outside that evidence-backed range, native presentation is retained. Full provenance, MIT attribution, official University of Tehran golden cases, ICU/reference differential evidence, timezone behavior and known limitations are documented in `docs/G008_JALALI_PRESENTATION.md`.

G-011 adds opt-in, explicit Jalali Merge Tags in `fa_IR`: use `{pgr_jdate_created_date}`, `{pgr_jdate_updated_date}`, `{pgr_jdate_payment_date}`, or `{pgr_jdate_today_date}` for system dates; `{pgr_jdate_field_2}` converts an actual Gregorian Date field with ID 2. Date/time variants are documented in `docs/G011_EXPLICIT_JALALI_MERGE_TAGS.md`. Insert them deliberately in Gravity Forms Text Confirmations, supported Page/Redirect Query Strings, or Notifications. Existing native Merge Tags are never converted automatically and existing forms require manual editing. The module defaults OFF; an absent handler may leave dedicated tags unresolved. Exact GF 3.1.1.1 qualification does not imply support for all newer versions, third-party consumers or live production routes.

With the PGR-12 native picker addendum, enabled `jalali_presentation` on `fa_IR` exposes the Persian group `تاریخ‌های جلالی` inside the native Gravity Forms Notification Message and Text Confirmation (`_gform_setting_message`) Merge Tags picker via capability-based `gform_merge_tags` integration (12 existing system-date tokens plus eligible current-form native Gregorian `GF_Field_Date` fields), reusing the existing G-011/G-008 replacement path and degrading safely to native behavior when prerequisites are unavailable or incompatible. Authentic licensed browser/host qualification remains `NOT_PROVEN` while WU008 is manually disabled.

= Structured Scanner =

Structured Scanner is a transient, display-only controller. Raw scan input is not intentionally persisted as the Scanner field value. Parsed outputs map only to ordinary `text` and `hidden` fields. Mapping is validated as one atomic update plan and fails closed for invalid scans or mappings.

Built-in `sayad_v01` uses structural `segments_v1` parsing with exactly these ordered outputs: `qr_version`, `owner_type`, `owner_identifier`, `iban`, `bank_branch`, `cheque_serial`, and `sayad_id`. It does not establish Sayad checksum authority, bank validity, cross-bank compatibility, payment behavior, or online inquiry.

= Gravity ecosystem localization foundation =

The shared generic `fa_IR` provider overlay is cross-cutting infrastructure outside the module registry. Resolvers register immediately after constants without loading foreign catalogs. Provider translations win only where supplied; upstream/vendor/TranslationsPress remains fallback. No vendor files or updaters are changed.

The locked Gravity products are now fully admitted at the exact source versions: Gravity Forms 3.1.1.1 at 4207/4207 accepted source-backed identities, Gravity Flow 3.1.0 at 1098/1098, and GravityView 3.3.4 at 3127/3127. GravityView preserves the existing 461-identity historical surface union and adds the exact reviewed 2666-identity product remainder. One exact singular/plural gettext collision projects the 3127 admitted GravityView source identities to 3126 runtime provider entries; both source identities remain separately reviewed and authority-bound. Native product script maps remain empty and no provider translation JSON is generated.

G-007 adds separately bounded, exact-version provider authority for Gravity Perks 2.3.16 (`gravityperks`, 83/83), GP File Upload Pro 1.5.13 (`gp-file-upload-pro`, 39/39), and GP Advanced Select 1.1.21 (`gp-advanced-select`, 5/5): 127/127 reviewed source-backed primary-domain identities in total. Broader/current/future Gravity Perks products are not implicitly supported, observed cross-domain calls remain explicit exclusions, and all three native script-translation maps remain empty. File Upload Pro's uploader labels are supplied through its real PHP gettext → `wp_localize_script()` path, including `select files` → `انتخاب فایل‌ها`, `Drop files here` → `فایل‌ها را اینجا رها کنید`, and `or` → `یا`. GP Advanced Select uses a bounded `fa_IR` RTL compatibility adapter attached only to the exact `gp-advanced-select-tom-select` style handle; vendor package bytes, vendor CSS and updater behavior remain unmodified.

Current WU008 exact-package browser evidence now verifies the authentic File Upload Pro 1.5.13 labels/RTL layout and the GP Advanced Select 1.1.21 Tom Select caret/padding behavior at desktop and narrow RTL/LTR profiles. Advanced Select remains a bounded adapter case: exact version + `fa_IR`/RTL + exact style handle are required, the correction is scoped to the authentic wrapper, and LTR/drift states fail closed to native behavior. Source/unit evidence remains distinct from browser evidence. See `docs/LOCALIZATION.md`, `docs/G007_GRAVITY_PERKS_LOCALIZATION.md`, `docs/VALIDATION_G007.md`, and `docs/G009_RTL_BIDI_COMPATIBILITY.md`.

== Requirements ==

* WordPress 6.7 or newer.
* PHP 8.2 or newer.
* Gravity Forms 3.0 or newer.

== Installation ==

1. Install and activate Gravity Forms 3.0 or newer.
2. Upload and activate Persian Gravity Forms.
3. Open Persian Gravity > Overview to review module state.
4. Open a Gravity Forms Form Editor and use enabled PersianGravity fields/features.
5. Explicitly enable Jalali System-Date Presentation only if you want bounded system-date Jalali display.
6. Use Persian Gravity > Help & Documentation for the complete bilingual guide.

== Persistence ==

* `pgr_modules` stores schema version 1 and boolean module state only; legacy module states are preserved and `jalali_presentation` defaults false when absent.
* `pgr_settings` stores plugin settings such as `default_force_english`.
* Registry v2, merged into `main` by PR #106 on 2026-11-01, uses the same non-autoloaded `pgr_scanner_profiles` option, with `schema_version = 2`, a fresh random immutable `incarnation_id` for every custom-profile creation, and an edit `revision`. Public profile IDs and Gravity Forms field mappings remain unchanged. Built-in profiles remain read-only.
* Registry v2 was merged after the public `v4.10.0` baseline. The source merge alone did not publish or deploy it. Where legacy data actually requires migration, production migration and site-specific backup/rollback qualification require applicable authority and evidence.
* Delete still opens a read-only profile-specific GET confirmation with the label, stable ID and mapping warning. Only a capability-checked, nonce-verified Confirm delete POST can remove the current custom profile; Cancel changes nothing. The nonce/snapshot fingerprint covers identity, revision, labels, enabled state, parser and ordered outputs. The Registry revalidates it and conditionally updates the exact old serialized option, rejecting stale confirmations (including same-ID **identical-content** recreation) or interleaved replacement. Create/edit/delete/migration writes reject storage conflicts and failed writes. Deletion never rewrites saved GFAPI form mappings.
* **Historical v1 limitation (not merged v2 behavior):** content-only fingerprinting could delete an identically recreated profile; the handler check followed by ID-only deletion could race a changed replacement. The merged v2 implementation remedies both in its tested WordPress/MariaDB configuration, not universally on arbitrary hosts or with external option writers.
* Valid legacy v1 profiles can be read without auto-migration, but v1 Registry writes/deletes require an **explicit**, verified-raw-backup-hash, idempotent v1-to-v2 migration first. There is no automatic or lossless v2-to-v1 downgrade. Rollback to the earlier plugin requires first restoring its matching pre-migration Registry backup; post-backup Registry edits/creations will be lost and must be reconciled. Historical candidate development/test approval and the subsequent source merge do not themselves establish release, deployment, live migration or production-host rollback qualification. See `docs/SCANNER_PROFILE_V2_CANDIDATE.md` and `docs/VALIDATION.md` in the source repository.
* Field configuration, `pgr_normalize_digits`, Scanner Profile selection, and Scanner mappings remain Gravity Forms form metadata.

Disabling a module does not delete Entries, form definitions, settings, Profiles, or mappings. G-008 adds no data migration and does not rewrite existing Entry dates.

== Development ==

Run the repository validation commands:

`composer install`
`composer test`
`composer cs`
`composer compat`
`node --test tests/js/structured-scanner.test.js`
`node --test tests/js/g008-jalali-oracles.test.js`
`composer i18n:check`
`PGR_WP_CORE=/path/to/pinned/core composer i18n:test`

Generate/update the POT template with WP-CLI when available:

`composer i18n:pot`

Source/unit tests are not equivalent to a real licensed WordPress + Gravity Forms browser integration test.

== Changelog ==

= Unreleased =
* Added capability-based G-011 native Merge Tag picker discoverability (PGR-12): when `jalali_presentation` is enabled and site locale is `fa_IR`, registers the Persian group `تاریخ‌های جلالی` on Notification Message and Text Confirmation (`_gform_setting_message`) editors via `gform_merge_tags` with the 12 existing system-date tokens and eligible current-form native Gregorian `GF_Field_Date` fields, scoped RTL rules, behavioral compatibility probes, and fail-safe native fallback without exact host-version locks.

= 5.1.0 =
* Migrated Gravity Flow Entry Detail workflow-info date presentation (`jalali_presentation`, OFF by default) from exact `'3.1.0'` version equality to canonical `gravityflow/gravityflow.php` host identity plus its runtime marker/format contract, keeping `GRAVITY_FLOW_VERSION` as bounded diagnostic provenance only.
* Migrated GP Advanced Select RTL caret compatibility from exact `'1.1.21'` version equality to bounded version-string identity plus runtime `fa_IR`, `is_rtl()`, and registered `gp-advanced-select-tom-select` handle checks, with no new settings or modules.
* Migrated optional Gravity Flow Inbox RTL (`G-014`, OFF by default) host admission in `pgr_gravity_flow_inbox_rtl_status()` from exact `'3.1.0'` version equality to canonical `gravityflow/gravityflow.php` basename plus a syntactically valid version string (`<= 32` chars), while preserving Contract v1, `DEFAULT OFF`, native producer verification (`is_producer_inbox_grid()`), explicit `enableRtl` ownership, and fail-safe native fallback.
* Kept `PGR_GPP_Inbox_RTL_Compatibility::facts()` strictly read-only and scoped historical browser-failure attribution to the recorded Gravity Flow 3.1.0 evidence so untested host versions (such as 3.2.0) honestly report `problem=none` and `compatibility=unknown`, with four-state RTL x GPP contract coverage across Ubuntu and Windows CI.
* Note: These capability-local contract migrations do not imply real-runtime qualification of newer external plugin versions; GravityView 3.3.4 automatic Jalali date conversion remains protectively suspended and all existing v5.0.1 defaults remain unchanged.

= 5.0.1 =
* Protective correction: temporarily suspend automatic Jalali conversion of GravityView system date fields (date_created and date_updated) to preserve native display restrictions and avoid reconstructing hidden values from entries. Existing Views retain their native date output without configuration changes; other Jalali capabilities remain unchanged. Safe GravityView Jalali presentation is not yet restored.

= 5.0.0 =
* Improved the Overview module inventory with aligned, responsive bilingual rows and accessible row-specific actions and Help links. UNKNOWN module-disable decisions now use a short-lived, user/module-bound, single-use confirmation ticket and a fresh server-side usage check; USED still blocks, UNUSED remains direct, and Cancel leaves module state unchanged (PRs #98 and #99).
* Scanner Profile Registry v2 preserves stable public profile IDs and Gravity Forms mappings while adding immutable per-creation incarnation IDs, edit revisions and conditional writes. Stale deletes (including identical same-ID recreation), stale edits and conflicting writes are rejected (PR #106).
* Breaking Registry compatibility: valid stored v1 profiles remain readable, but custom Registry writes/deletes require explicit, backup-hash-verified v1-to-v2 migration first. Installation/activation/read never auto-migrates. There is no automatic or lossless v2-to-v1 downgrade; restoring an earlier plugin requires its matching pre-migration Registry backup and reconciliation of later changes. See the Registry migration and rollback contract in the source repository.
* Scanner Create/Edit retains submitted editable values on a rejected save and the original immutable Edit identity, revision and incarnation for safe correction/retry. Adds a native Back to Scanner Profiles action for unsaved/rejected forms without saving or changing mappings (PRs #110 and #112).
* Added optional native Gravity Flow Inbox 1 RTL support (PR #114), OFF by default, bounded to the canonical Gravity Flow 3.1.0 producer. Adds only a missing enableRtl setting; does not override host/integration settings or take ownership of tasks, permissions or persisted Grid state. Adds the read-only status v1 and localized reciprocal GPP warning; this is not full Mode B/GPP compatibility or a browser-observed Grid state.
* Maintenance: retained the existing disposable integration lab and retired Radar monitoring/tooling without replacement; neither change adds a runtime product capability or qualifies newer host packages.

= 4.10.0 =
* Added seven practical Persian/English worked examples to in-plugin Help & Documentation, covering module setup, copy-ready sample inputs, expected results, verification steps, and limitations.
* Improved G-011 Jalali Merge Tag discoverability from Overview to the relevant Help section, with copy-ready tags, keyboard-operable copy controls and accessible status feedback, plus responsive RTL/LTR Help layouts. These merged changes are not in the published 4.9.0 package.

= 4.9.0 =
* Added G-011 opt-in, explicit Jalali date Merge Tags for Gravity Forms confirmations and notifications: Entry created/updated/payment/today datetime, date-only and time-only tags, plus typed native Gregorian Date-field tags (e.g. `{pgr_jdate_created_date}`, `{pgr_jdate_field_2}`). Existing native Merge Tags are never auto-converted; existing form templates must opt in manually. Reuses the G-008 calendar engine and leaves stored dates, native tokens and other Gravity Forms consumers unchanged.
* Qualified G-011 against the locked Gravity Forms 3.1.1.1 host using real Form/Entry persistence and browser Text/Page/Redirect confirmations, including ordinary/AJAX, conditional selection, English-locale fallback, and disabled-handler behavior. The module stays disabled by default; saved tag use is protected against unsafe module disable. Unsupported/invalid cases retain unresolved tags, and absent handlers may expose literal tokens. No newer Gravity Forms release, third-party Merge Tag consumer, external email delivery or live-site destination is qualified by these tests.
* Migrated Gravity Flow Timeline/history runtime compatibility from exact Flow/GF version equality and whole-file runtime SHA-256 gates to the stronger capability-local behavioral contract while retaining canonical Flow identity, native fallback, one-shot/re-entrancy isolation, exact Owner-supplied Flow 3.1.0 package/source qualification in CI, and truthful request-local diagnostics. Print remains an inherited capability only when its live renderer traverses the same admitted Timeline path; nested Timeline calls cannot borrow an outer Print owner. Synthetic version/source drift does not qualify a real newer package.
* Repaired the Gravity Flow Entry Detail Submitted / Last Updated / Due / Expiration compatibility boundary: the shared workflow-info date seam reuses the existing repository-qualified Flow `target_version` and fails closed before marker ownership on version drift, preventing any additional/unqualified shared-seam date surface from receiving Jalali conversion before post-render reconciliation. Qualified Flow 3.1.0 keeps the existing marker/date_i18n hardening and aggregate diagnostics; the separate Persian status-box digit adapter remains version-equality-independent, Schedule calendar no-admission remains unchanged, and Timeline/Print compatibility is migrated separately by WU-04. No newer Flow package is qualified.
* Migrated the existing Gravity Flow Inbox `date_created`/`last_updated`/`due_date` and Status `date_created`/`workflow_timestamp` presentation adapters from exact-version runtime vetoes to capability-local host/callback/data/context contracts. Canonical Flow plugin identity, native fallbacks and request-local provenance remain required; diagnostics are reporting-only, localization/source-admission package policy remains exact 3.1.0, and no real newer Flow package is qualified by this change.
* Added bounded production Jalali presentation for exact GravityView 3.3.4 `date_created` and `date_updated`, preserving native DB/API/query/search/sort/filter semantics and returning native output for module-disabled, non-Persian, malformed-context, or exact-version-drift states.
* Completed bounded Persian localization coverage for exact GravityView 3.3.4 across the accepted 3127/3127 source census: the historical 461-identity surface union remains provenance and the reviewed 2666-identity product remainder completes exact-source content authority. One exact singular/plural source collision yields 3126 canonical runtime provider entries; native script handles remain zero, `gk-query-filters` remains outside `gk-gravityview` provider authority, and no future-version or broader ecosystem compatibility is implied.

= 4.8.0 =
* Fixed mixed-digit exact Gravity Flow 3.1.0 Timeline/history and inherited Print presentation in `fa_IR`: admitted Jalali dates now keep the host-owned time value while rendering its visible digits with Persian glyphs. Timeline bodies, note IDs/order, raw timestamps, timezone/workflow semantics, APIs and native disabled/English controls remain unchanged.
* Added presentation-only Persian digit shaping for exact Gravity Flow 3.1.0 Entry Detail status-box field text in `fa_IR`, including visible Entry ID and native time text, while preserving ASCII/native storage, API, URLs/query values, attributes, controls, workflow state and non-Persian/module-disabled output. Timeline and Print remain untouched by this Entry Detail digit-shaping adapter, and Scheduled remains calendar-unadmitted.
* Added bounded Jalali calendar presentation for exact Gravity Flow 3.1.0 Timeline/history. Print inherits that verified Timeline rendering rather than owning a separate date adapter. Raw/storage/workflow values, note/event identity, order and bodies, and surrounding native time semantics remain unchanged; unsupported formats or exact version/source/caller-chain drift fail closed to native output. Status `due_date` and Entry Detail Scheduled remain calendar-unadmitted.

= 4.7.0 =
* Expanded exact Gravity Flow 3.1.0 Jalali system-date presentation to Inbox `date_created`/`last_updated`/`due_date` and Status `date_created`/`workflow_timestamp`, with exact-source and authentic runtime/browser evidence while preserving native raw/storage/API/query/sort/filter, workflow/assignment, due/overdue/deadline, compare-value, and Status CSV/export semantics.
* Added bounded Entry Detail workflow-info Jalali presentation for Submitted / Last Updated / Due / Expiration. Exact Flow 3.1.0 Status `due_date`, Entry Detail Scheduled, Timeline/history timestamps, and independent Print date seams remain native under evidence-qualified no-admission dispositions where no safe supported presentation seam was proven.
* Closed the remaining non-GravityView G-009 Gravity Perks browser scope: exact public-read package provisioning, authentic File Upload Pro Persian labels/RTL, exact Advanced Select Tom Select qualification with a scoped logical-padding repair, and a final no-repair/no-admission disposition for `gform_admin` on the exercised Flow frontend surface.

= 4.6.0 =
* Added opt-in `jalali_presentation` as a module independent from the existing `jalali_date` field.
* Added a source-owned Borkowski-lineage Gregorian→Jalali presentation engine, typed timezone-aware facade, bounded Gravity Forms Entries List `date_created` adapter, exhaustive ICU/reference verification, official-calendar golden fixtures, and native fallback outside the validated range.
* Preserved Gregorian/UTC Entry storage, API, sorting and filtering semantics; no version/tag/release change is part of G-008 implementation.

= 4.5.0 =
* Added bounded Persian localization support for exact Gravity Perks 2.3.16, GP File Upload Pro 1.5.13 and GP Advanced Select 1.1.21, covering 127 reviewed source-backed primary-domain identities.
* Added Persian File Upload Pro uploader labels through the product's real gettext/localized-script path and a bounded `fa_IR` RTL compatibility adapter for GP Advanced Select's Tom Select caret/padding behavior, without modifying vendor files.
* Existing Gravity Forms and Gravity Flow full localization states remain intact; GravityView remains partial at 461/3127 with 2666 identities still mandatory.

= 4.4.0 =
* Gravity Flow 3.1.0 now has complete accepted Persian coverage for all 1098 canonical identities, including the former 366 residual identities.
* Gravity Forms 3.1.1.1 now has complete accepted Persian coverage for all 4207 canonical source-backed identities, including the former 2448 residual identities; the known vendor-POT-only stale identity remains excluded.
* GravityView 3.3.4 remains partial at 461/3127 accepted Persian identities; 2666 identities remain mandatory and are not complete in this release.

= 4.3.0 =
* Completed Gravity Flow 3.1.0 Content Admission v2 across all seven accepted surfaces: 732 unique admitted identities, 366 non-admitted source identities, an auditable zero-identity Entry Detail Sidebar record, zero JS handles/translation JSON, and unchanged fallback semantics.
* Completed GravityView 3.3.4 Content Admission v2 across all six accepted surfaces: 467 surface occurrences, 461 unique admitted identities, 2666 unclassified/non-admitted source identities, deterministic MO/`.l10n.php`, zero JS handles/translation JSON, preserved two-message shortcode baseline, and no licensed browser-validation claim.
* Synchronized active documentation to WU-004 GravityView 3.3.4 source admission: exact package/source evidence is admitted, while Persian translation content, runtime JS handles, provider MO/`.l10n.php`/translation JSON, and licensed browser validation remain absent/not run.
* Repaired the bounded Gravity Forms frontend-shortcode admission: seven locked Persian semantic corrections, product-scoped Gravity Flow regression fixtures, deterministic regenerated provider artifacts, and active documentation truth synchronization; 41/4207 scope, zero JS handles, no translation JSON, and fallback boundaries are unchanged.
* Admitted the reviewed Gravity Flow 3.1.0 Status surface alongside the existing Inbox surface through revision-2 deterministic multi-record content authority: 43 Status identities, 10 identical Inbox/Status overlaps, and 288 unique aggregate identities from a separate 1098-message source census; zero JS handles and no translation JSON remain unchanged.
* Historical source-admission checkpoint before WU-004: admitted exact Gravity Forms 3.1.1.1 and Gravity Flow 3.1.0 package/source evidence while GravityView remained package-unavailable at that checkpoint.
* Reconciled owner-authorized localization targets to Gravity Forms 3.1.1.1, Gravity Flow 3.1.0 and GravityView 3.3.4.
* Integrated the shared localization provider foundation with the existing 4.2.0 module manager and bilingual admin/help. Localization remains outside the six modules.
* Preserved provider fallback and deterministic build/provenance checks. No version bump or release.

= 4.2.0 =
* Added bounded `PGR_Module_Registry` with the small autoloaded `pgr_modules` option and default-enabled upgrade behavior.
* Added real runtime gating for National ID, Jalali Date, Iranian Address, digit normalization, IRR/IRT currencies, and Structured Scanner.
* Added bounded safe-disable form-metadata checks with USED/UNUSED/UNKNOWN behavior and explicit second confirmation for UNKNOWN.
* Added bilingual Persian/English capability cards and module state controls on Overview.
* Added local bilingual Help & Documentation plus native WordPress contextual help.
* Added module states to System Status while keeping Scanner Profiles available when Scanner runtime is disabled.
* Added Persian `fa_IR` translation assets and repository consistency/module/help regression tests.
* Synchronized active release metadata to 4.2.0.

= 4.1.0 =
* Established the current Structured Scanner and Scanner Profiles administration foundation used by 4.2.0.

= 4.0.0 =
* Consolidated the repository to one `PGR_*` runtime.
* Moved Gravity Forms initialization to `gform_loaded`.
* Reduced National ID and Jalali behavior to canonical field implementations and removed obsolete legacy architecture.
== Consequential module disable ==

When current use cannot be determined, the Module Manager displays a bilingual confirmation panel near the top. It names the module, explains possible effects and confirms no change has occurred. Explicit Confirm disable and Cancel and return actions replace the old separated notices/forms. A short-lived, user-scoped decision ticket is required for the second POST; WordPress capability/nonce checks and fresh USED/UNUSED/UNKNOWN inspection remain authoritative. Cancel changes no module state.


== Module inventory layout (merged PR #99) ==

Overview uses responsive rows with each module's bilingual names/descriptions, state, ID, one existing Enable/Disable POST action, and Help link grouped together. A valid UNKNOWN decision remains the sole separate top-of-page action for its target; six other rows remain accessible. G-011's explicit Jalali example stays available. Module defaults, safety logic, confirmation tickets and server behavior are unchanged. This UI is not yet Owner-accepted or released.
