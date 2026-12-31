# Persian Gravity Forms

Focused Persian/Iranian capabilities for Gravity Forms with one canonical `PGR_*` runtime.

- Plugin version: `5.1.0`
- WordPress minimum: `6.7`
- PHP minimum: `8.2`
- Gravity Forms minimum: `3.0`
- Text domain: `persian-gravityforms`

## Current capabilities

Current repository source exposes six bounded default-enabled modules plus one bounded opt-in module. Upgrade preserves the six existing defaults, while `jalali_presentation` remains disabled until explicitly enabled:

- `national_id` — `pgr_national_id`, server-authoritative checksum validation, canonical ten-ASCII-digit storage, native No Duplicates normalization, optional typing normalization.
- `jalali_date` — `pgr_jalali_date`, server-side Jalali validation and canonical ASCII `YYYY-MM-DD` storage with Jalali semantics.
- `jalali_presentation` — opt-in Jalali presentation of explicitly admitted authoritative Gregorian/system dates; current verified surfaces are Gravity Forms Entries List `date_created`, Gravity Flow Inbox `date_created`/`last_updated`/`due_date`, Status `date_created`/`workflow_timestamp`, and Entry Detail Submitted / Last Updated / Due / Expiration with authentic Flow 3.1.0 evidence, Timeline/history with inherited Print presentation under its capability-local behavioral runtime contract and authentic Flow 3.1.0 CI baseline. Stored/native timestamps, DB/API/query/search/sort/filter semantics and workflow-owned operational values remain host-owned. Inbox/Status direct adapters and Timeline may remain eligible across syntactically valid version-string drift when their stronger capability-local contracts hold; Timeline additionally requires its exact caller/argument/note/notes/Entry/form/timestamp/marker contract. Entry Detail workflow-info dates use canonical Flow plugin identity, a bounded syntactically valid string version, and the local marker/format/GMT/integer-timestamp contract; the 5.1.0 Owner decision removed exact `target_version` equality as a runtime gate, so valid version drift such as `3.2.0` is not itself a veto. Flow `3.1.0` remains the authentic historical package/browser qualification baseline; synthetic `3.2.0` coverage does not qualify a real newer package. Entry Detail Persian-digit shaping remains independently version-equality-independent under its canonical-host/locale/DOM contract. Print owns no independent calendar engine and is reported/admitted only when the same verified Timeline path is actually traversed. Automatic conversion of GravityView 3.3.4 `date_created`/`date_updated` is temporarily suspended for all versions to preserve host display decisions; native output remains unchanged. Other Jalali capabilities remain enabled according to their existing settings.
- `iranian_address` — Iranian Gravity Forms address type (`iran`) plus the 31-province predefined choice list.
- `digit_normalization` — form-level `pgr_normalize_digits` and server-side `gform_save_field_value` digit normalization.
- `iranian_currency` — IRR and IRT currency definitions with zero decimal places.
- `structured_scanner` — transient `pgr_structured_scanner` controller with versioned Scanner Profiles and ordinary-field output mapping.

The Module Manager is not decorative. Disabled modules do not register their owned Gravity Forms fields/hooks and do not enqueue their owned frontend assets. Administrative infrastructure remains available independently of module state and Gravity Forms availability.

`jalali_date` and `jalali_presentation` are intentionally separate. The first owns true Jalali-domain user data; the second only presents known Gregorian/system dates and cannot be activated by the presence of a `pgr_jalali_date` field.

## G-014 — optional native Gravity Flow Inbox RTL (merged PR #114)

**G-014 (merged PR #114):** An independent, optional `pgr_settings[gravity_flow_inbox_rtl]` setting defaults **OFF**; it is not a Module Registry switch. With strict integer ON and the canonical Gravity Flow 3.1.0 host, the `gform_loaded` adapter registers `gravityflow_js_config_shared` at priority 11 after the native priority-10 producer and adds `enableRtl` **only if missing** on genuine producer-verified Inbox grids, based on `is_rtl()`. It never overwrites a host/integration value. Gravity Flow owns Inbox 1 task membership, permissions, data, operations, sorting, pagination, AG Grid construction and persisted column state. GPP independently owns its four-selector physical-LTR-axis preference; neither plugin writes the other's option.

`pgr_gravity_flow_inbox_rtl_status()` v1 is an optional, public **read-only** seam reporting requested state, admitted host and request direction, with `grid_mode=not_observed` (not a browser observation). The administrator-only warning consumes GPP's validated public status v1 and attributes documented Persian browser failures **only** to site `fa_IR` Frontend or effective `fa_IR` Admin locale; other RTL languages alone are insufficient. G-014 warnings, instructions and accessible descriptions use WordPress gettext in the `persian-gravityforms` domain: English primary except for `fa_IR`, which uses the bundled Persian catalog. This is a warning system, not a Grid repair, compatibility guarantee, Settings migration or private-option bridge.

[WU008 run 42517920199](https://github.com/rezahh107/PersianGravity/actions/runs/42517920199) had **27 PASS authentic reciprocal Settings controls** at source Head `8d84c1e9462a8d544d90491887907dabb750ec80` versus exact GPP Head `c8cf9fd7bb615075402b78eaa1f01dd33d855d28`; this is historical relative to the code-review repairs. The separate historical native GPP run [42469384530](https://github.com/rezahh107/Gravity-Presentation-Profiles/actions/runs/42469384530) exercised *older* PGR `311c2f5d...`: **40 PASS, 28 FAIL and 28 NOT_PROVEN**. Its Grid scroll, touch, column-order and persisted-state failures do not establish 28 independent product causes. Native Mode B compatibility and production activation remain **NOT_PROVEN**. PR #114 is merged; the historical browser results do not establish qualification of a new release package.

More details: [G-014 evidence and warnings](docs/G014_OPTIONAL_GRAVITY_FLOW_INBOX_RTL.md), [architecture](docs/ARCHITECTURE.md), [validation](docs/VALIDATION.md).

## Scanner failed-save Edit identity — merged PR #110

Scanner Profiles Create/Edit uses the existing native WordPress screen POST and same-request recovery of rejected saves. After a rejected **Edit**, the retry form derives its immutable profile ID and hidden `existing_id` from the original nonce/capability-checked request identity, **not** from a potentially mismatched submitted `profile[id]`. The original revision and incarnation are retained; submitted editable labels, outputs, and parser choices remain editable. The Registry v2 immutable-ID, immutable-contract, and compare-and-swap (CAS) guards still decide all writes: a rejected Edit never becomes a Create and a stale retry cannot overwrite a newer revision. Successful saves continue to redirect. No session, transient, alternate persistence, automatic rebase, or Registry migration is introduced.

This repair was **merged via PR #110 on 2026-11-01** into repository `main`; it is **not** a new public `4.10.0` release, production deployment or live-site validation. The exact-Head WU008 negative test intentionally mismatches `existing_id` and submitted `profile[id]`, checks rejected writes and the recovered identity, then retries a safe Edit; previous Create/Edit, stale/CAS, simulated WordPress filter-rejection and GFAPI mapping scenarios remain in the same suite. A test-only option-filter refusal is not a verified database outage. See [bounded implementation and evidence contract](docs/SCANNER_SAVE_RECOVERY.md) and [validation limits](docs/VALIDATION.md).

## Admin product surface

`Persian Gravity` contains:

1. Overview / Module Manager
2. Scanner Profiles
3. Settings
4. System Status
5. Help & Documentation

Overview always shows Persian and English product labels/descriptions. Persian is primary only for a Persian WordPress user locale; otherwise English is primary. Ordinary interface strings continue to use WordPress gettext.

Disable requests use bounded form-metadata inspection. Detected use blocks disable. When safe non-use cannot be proven, the action requires an explicit second confirmation. The current currency module deliberately uses `UNKNOWN` because site-wide IRR/IRT usage is not reliably enumerable from the documented public Form Object alone. `jalali_presentation` can be referenced by saved G-011 `{pgr_jdate_*}` tags in Gravity Forms form metadata: detected use is `USED` and blocks Disable. Only proven non-use is `UNUSED`; missing or indeterminate metadata follows the existing `UNKNOWN` second-confirmation safeguard. This check does not scan Entries.

Scanner Profiles remain available while Structured Scanner runtime is disabled. Choosing **Delete** on a custom profile opens a separate, read-only confirmation view identifying its name and immutable ID. Only the explicit Confirm delete POST removes the profile; Cancel navigates back without changes. Existing Gravity Forms mappings are not rewritten and fields referencing the deleted profile may become unavailable. Built-in profiles are read-only and cannot be deleted.

In the **Registry v2 implementation merged into `main` via PR #106 on 2026-11-01**, the canonical, non-autoloaded `pgr_scanner_profiles` option stores `schema_version = 2`. Each new custom profile has a random, immutable `incarnation_id` distinct from its stable public ID, plus an edit `revision`. The Confirm delete nonce is tied to the public ID and a SHA-256 fingerprint of the **complete validated snapshot including incarnation and revision**. The handler checks the confirmed label and fingerprint; the Registry checks the same fingerprint again and uses a conditional SQL compare-and-swap against the exact previously read serialized option. Create, edit, delete, and explicit migration share this conflict-detecting write boundary. A stale confirmation for a deleted/recreated profile, **even with identical content**, or a replacement before the conditional write is rejected instead of deleting the replacement. A fresh confirmation for the current profile still permits deletion. Concurrent edits also require the opened incarnation/revision. Conflicts and failed writes report failure rather than success; native capability/nonce and read-only built-in protections remain.

**Legacy v1 vs merged Registry v2 source:** v1 had a content-only fingerprint and a separate, non-atomic read-then-ID-delete; the two stale-confirmation failures documented in historical WU008 reports describe **v1, not Registry v2**. v2 can read valid legacy v1 data but does **not** auto-migrate on activation/read; custom writes or deletes to a stored v1 Registry are blocked until an explicitly invoked, backup-hash-verified, idempotent v1-to-v2 conversion. No automatic or lossless v2-to-v1 downgrade exists. Restoring a previous plugin requires the matching pre-migration Registry backup **before** loading v1 code; later Registry changes are lost and require reconciliation. See [the Registry v2 migration and rollback contract](docs/SCANNER_PROFILE_V2_CANDIDATE.md), [architecture](docs/ARCHITECTURE.md), and [executed validation](docs/VALIDATION.md). The earlier Manager approval covered **candidate development/testing only**; PR #106 was subsequently merged into `main`. Neither that historical approval nor the merge establishes a new public release or authorizes production deployment or live migration. Authentic WordPress 6.8.3/MariaDB/two-worker/Redis and browser tests prove only their exercised configurations; other hosts, external option writers, and production rollback are not qualified.

## Persistence

- `pgr_modules` — schema version plus boolean state for seven bounded modules; source-default merging keeps pre-G-008 states intact and leaves the new presentation module disabled until opt-in.
- `pgr_settings` — current plugin settings, including `default_force_english` and optional G-014 `gravity_flow_inbox_rtl` (default OFF).
- `pgr_scanner_profiles` — canonical non-autoloaded Scanner Profiles option; merged-source schema v2 retains public IDs and records immutable per-create incarnation plus revision. Existing v1 data requires explicit guarded migration before mutation.
- `pgr_normalize_digits`, field types, Scanner mappings and other field configuration — Gravity Forms form metadata.

Disabling a module does not delete Entries, field definitions, settings, Scanner Profiles, mappings, or form metadata.

## G-008 Jalali system-date presentation

G-008 adds a source-owned Borkowski-lineage Gregorian→Jalali engine, typed `PGR_Jalali_Presentation` facade, and bounded presentation adapters. The validated product range is Gregorian `1800-01-01..2124-03-19`; dates outside it retain native presentation. Instant conversion applies the target/site timezone before calendar conversion and preserves local time-of-day. Date-only conversion never timezone-shifts.

Automatic GravityView `date_created` and `date_updated` presentation is temporarily suspended. The prior exact GravityView 3.3.4 output hooks could replace restricted or custom output with a date reconstructed from the Entry. The adapter now registers no output filters and its legacy callbacks return native output unchanged without reading the Entry. Existing Views require no migration for this protective fallback; their dates use native GravityView presentation until a safe replacement is qualified. This is not a permanent retirement of the product goal or a qualification of Custom Content Merge Tags.

The original Gravity Forms seam remains `gform_entries_field_value` for `date_created`. Gravity Flow Inbox `date_created`/`last_updated`/`due_date` and Status-table `date_created`/`workflow_timestamp` are admitted through capability-local contracts whose authentic package/runtime baseline remains Owner-supplied Flow 3.1.0; those direct adapters require canonical Gravity Flow identity plus bounded runtime-version observation and their exact presentation/provenance contracts, but do not compare runtime Flow version to localization `target_version` as their activation oracle. Entry Detail workflow-info Submitted / Last Updated / Due / Expiration uses canonical `gravityflow/gravityflow.php` identity plus a defined, bounded, syntactically valid string `GRAVITY_FLOW_VERSION`; exact equality with the localization `target_version` is no longer a runtime gate under the 5.1.0 Owner decision. The shared `gravityflow_date_format_entry_detail` → request-local owned marker → exact `date_i18n` path still requires an empty incoming host format, a valid native default format, the exact armed marker, `$gmt === true`, and an integer timestamp-with-offset. A valid newer version such as `3.2.0` is accepted by the runtime gate, while a non-string/malformed version or host identity mismatch fails closed. The exact Flow `3.1.0` package remains the authentic historical qualification baseline; synthetic newer-version tests are not real-package/browser qualification. Conversion retains local-civil extraction without a second timezone shift, marker removal on every PersianGravity-owned fallback, and byte-for-byte native output for non-owned `date_i18n`. The post-render observer can report the four capabilities only after exactly four successful calls; a fifth call is already converted and then produces no four-capability observation. Timeline/history initial and stored event dates are admitted through `PGR_Gravity_Flow_Timeline_Jalali_Presentation_Adapter` when canonical Flow identity plus its exact contiguous caller/argument/note/notes/Entry/form/event/timestamp/marker contract is satisfied; exact Flow/GF version equality and whole-file source fingerprints remain CI qualification evidence rather than runtime activation oracles. The same Timeline adapter keeps digit shaping in a separate row-local context bound to the host's own time-format/date_i18n path; under `fa_IR` it changes only visible ASCII time glyphs such as `12:01` → `۱۲:۰۱` after successful same-row calendar admission, without parsing or recalculating the time. Print owns no independent calendar or digit-shaping engine; only a live Print renderer that actually traverses that same verified Timeline invocation inherits both presentations, while ordinary Timeline eligibility remains independent of Print source identity. Raw `date_created`, DB/GFAPI/REST values, note/event identity, bodies and ordering, workflow/assignment state, timestamp/timezone semantics, deadline/overdue/expiration state, query/sort/filter behavior, raw compare values, operational getter counts and CSV/export remain native. Exact Flow 3.1.0 Status `due_date` and Entry Detail Scheduled remain evidence-qualified final no-admission calendar surfaces. Separately, under `fa_IR`, the Entry Detail status-box digit adapter shapes ASCII digits only in rendered `.gravityflow-status-box-field` visible text nodes after the exact workflow-info post-render hook. Its PHP gate uses canonical Flow identity plus bounded version observation instead of exact target-version equality; the browser root/text-node safety contract is unchanged. Entry ID link/query values, element attributes, `data-*`, IDs, form/control values, APIs and stored workflow values remain native ASCII; non-Persian locale and module-disabled requests do not load that adapter. Scheduled text may receive glyph shaping when visibly rendered in that status box even though its calendar conversion remains unadmitted. Timeline/history and Print remain outside the Entry Detail digit adapter and use their own narrower Timeline time seam. Print does not render the workflow sidebar. Full expansion evidence is in [`docs/G008_SYSTEM_DATE_EXPANSION.md`](docs/G008_SYSTEM_DATE_EXPANSION.md); G-010 migration details are in [`docs/G010_WU03_BATCH1.md`](docs/G010_WU03_BATCH1.md), [`docs/G010_WU03_BATCH2.md`](docs/G010_WU03_BATCH2.md), and [`docs/G010_WU04_TIMELINE_CONTRACT.md`](docs/G010_WU04_TIMELINE_CONTRACT.md); converter provenance/range details remain in [`docs/G008_JALALI_PRESENTATION.md`](docs/G008_JALALI_PRESENTATION.md).

## G-010 Gravity Flow forward compatibility

WU-03 Batch 1 removes exact-version equality as the runtime eligibility veto for the five direct Inbox/Status capabilities. The 5.1.0 Owner decision separately removes the former Entry Detail date-family exact-version lock: it now follows canonical Flow host identity, a bounded syntactically valid string version, and the existing marker/format/GMT/integer-timestamp contract. Flow 3.1.0 remains the historical authentic evidence baseline, not an exact runtime-version allowlist.

For Entry Detail dates, marker ownership requires canonical `gravityflow/gravityflow.php` identity, a defined actual-string `GRAVITY_FLOW_VERSION` with a non-empty value of at most 32 characters matching the bounded version syntax, an empty incoming host format, and a valid non-empty `GFCommon::get_default_date_format()`. The exact repository `target_version` equality gate was removed by the 5.1.0 Owner decision; valid version drift is no longer a veto. The shared seam has no semantic row identity, so every correctly marked call is converted immediately: a fifth call is converted too, and `finalize_date_family_diagnostics()` then emits no four-capability observation because the count is not exactly four. This observer is reporting-only, not an authorization or rollback mechanism. The Owner-supplied Flow 3.1.0 package remains the historical qualification baseline; synthetic 3.2.0 tests do not qualify a real newer package.

WU-04 migrates `gravityflow.timeline-history` away from exact Flow/GF version equality and whole-file runtime SHA-256 activation gates only after preserving the stronger behavioral contract: canonical `gravityflow/gravityflow.php` identity, bounded version observations as provenance, nearest contiguous caller chains, exact host argument vectors, stable note/notes/Entry/form/event identity, authoritative UTC `date_created`, independently derived site-local timestamp semantics, one-shot marker/time ownership, replay/staleness/re-entrancy isolation, and native fallback. Print remains separately reportable and inherits only when the same live admitted Timeline invocation occurs inside `Gravity_Flow_Print_Entries::render()`; a nested Timeline cannot borrow an outer Print owner. Exact Owner-supplied Flow 3.1.0 package/source fingerprints remain mandatory CI qualification evidence, and synthetic drift tests do not qualify any real newer package.

`PGR_Gravity_Flow_Compatibility_Diagnostics` remains reporting-only. Runtime adapters do not read `status_snapshot()` or the persisted compatibility option to activate conversion. Localization/source-admission package identity and `target_version` policy remain unchanged. Synthetic version-only drift for the Entry Detail **date family** is accepted by the 5.1.0 runtime identity/marker contract when the version is a valid string; this is architecture evidence only, not qualification of a real newer package. Entry Detail Schedule calendar no-admission remains unchanged. See [`docs/G010_WU03_BATCH1.md`](docs/G010_WU03_BATCH1.md), [`docs/G010_WU03_BATCH2.md`](docs/G010_WU03_BATCH2.md), and [`docs/G010_WU04_TIMELINE_CONTRACT.md`](docs/G010_WU04_TIMELINE_CONTRACT.md).

### G-010 compatibility scope

Owner decision 2026-12-15 retires WU-05 Radar and its monitoring, observation, publication, repair and acceptance obligations without replacement. Absence of Radar is not a product defect. Historical evidence remains in Git; see the [pre-retirement record](https://github.com/rezahh107/PersianGravity/blob/81ab4cfb26e6980280b684d2be9c8d022d60f2f1/docs/G010_WU05_UPSTREAM_RADAR.md). The exact Owner-controlled Flow 3.1.0 authority stays in `tools/compatibility/gravityflow-package.json`; compatibility diagnostics remain reporting-only. G-011 explicit, opt-in Jalali Merge Tags were implemented and merged via PR #86 on 2026-10-28; G-010 remains independent. See `docs/G011_EXPLICIT_JALALI_MERGE_TAGS.md` for qualified scope and limitations.

## Structured Scanner contract

The Scanner field is `displayOnly` and transient. Its raw multiline capture has no Gravity Forms submission `name` and is not intentionally persisted as a Scanner field value. Parsed outputs map only to ordinary `text` and `hidden` fields. Mapping changes are planned atomically and fail closed.

Built-in `sayad_v01` uses `segments_v1` and outputs, in order: `qr_version`, `owner_type`, `owner_identifier`, `iban`, `bank_branch`, `cheque_serial`, `sayad_id`. It is structural only: no Sayad checksum authority, bank validity, cross-bank guarantee, online inquiry, workflow, or payment behavior is implied.

## Help and i18n

The complete bilingual Help Center ships locally with the plugin and is version-controlled. Native `WP_Screen` contextual help on PersianGravity admin pages links into the corresponding full topic. No runtime Internet documentation fetch or third-party frontend framework is used.

Translation assets for `fa_IR` ship in `languages/` as POT, PO and MO. These root assets serve the `persian-gravityforms` UI domain. The separate provider directory holds the bounded ecosystem localization foundation described below.

## Gravity ecosystem localization foundation

Localization is cross-cutting infrastructure outside the module registry. Its resolvers register immediately after plugin constants, independently of module state and optional vendor classes.

برای دامنه‌های `gravityforms`، `gravityflow` و `gk-gravityview` زیرساخت مشترک ترجمهٔ فارسی اضافه شده است. اگر ترجمهٔ ارائه‌دهنده موجود باشد اولویت دارد؛ در غیر این صورت ترجمهٔ upstream/TranslationsPress باقی می‌ماند و بعد از آن متن اصلی نمایش داده می‌شود. هیچ فایل فروشنده یا updater تغییر نمی‌کند.

**وضعیت provider به‌صورت source-bounded و fail-closed است:** targetهای مالک GF `3.1.1.1`، Flow `3.1.0` و GravityView `3.3.4` هستند. هر سه محصول اکنون revision-3 `CONTENT_ADMITTED_FULL` هستند. Gravity Forms شش surface تاریخی `1759`-identity را بدون تغییر نگه می‌دارد و `2448` identity remainder را می‌پذیرد (`4207/4207`)؛ کلید stale فقط-POT همچنان خارج از authority است. Gravity Flow نیز `732` identity تاریخی + `366` remainder را به `1098/1098` می‌رساند. GravityView شش surface تاریخیِ همان `461` identity را حفظ می‌کند و یک `PRODUCT_REMAINDER` مستقل دقیقاً `2666` identity باقیمانده را پس از دو دور review می‌پذیرد؛ union source-authority نهایی `3127/3127` است. یک collision دقیق singular/plural در gettext باعث می‌شود projection اجرایی GravityView `3126` runtime entry داشته باشد، اما هر دو source identity جداگانه review/admit شده‌اند و این alias در evidence قفل شده است. در مجموع سه census قفل‌شده `8432/8432` source identity پذیرفته دارند. برای هر سه محصول script map خالی و native JS/provider translation JSON برابر صفر است. `gk-query-filters` مرز dependency/domain جداگانه باقی می‌ماند. package bytes/version قفل و بررسی شده‌اند و `vendor_authenticity=NOT_PROVEN` همچنان فقط یک سقف ادعای اصالت vendor است؛ full content authority برای این نسخه‌های دقیق به معنی پوشش نسخه‌های آینده، همهٔ UIها یا کل اکوسیستم نیست.

`composer i18n:check` سازگاری source و metadata، content-admission fingerprints و deterministic artifact drift را کنترل می‌کند. برای تولید آگاهانه `composer i18n:build` و برای آزمون Core، `PGR_WP_CORE=/path/to/wordpress composer i18n:test` را اجرا کنید. PO هنگام ساخت دست‌نخورده می‌ماند. فایل‌های `.mo` و `.l10n.php` فقط برای محتوای معتبر و ثبت‌شده ساخته می‌شوند و JSON تنها برای handleهای صریحاً مجاز ممکن است.

ثبت resolverها فوری و بدون بارگذاری ترجمه است. درخواست‌هایی که پیش از بارگذاری خود PersianGravity رخ داده‌اند خارج از این مرز هستند. جزئیات source/load-order و مدل revision-3 `PRODUCT_REMAINDER` در [`docs/LOCALIZATION.md`](docs/LOCALIZATION.md) و شواهد validation در [`docs/VALIDATION.md`](docs/VALIDATION.md) ثبت شده‌اند؛ سند v2 تاریخی همچنان معماری surface-admission اولیه را توضیح می‌دهد.

## Release

قبل از release باید حداقل این موارد هم‌راستا باشند:

- plugin header / `PGR_VERSION`
- `readme.txt` Stable tag
- Composer PHP baseline
- CI matrix
- changelog
- production package contents

ادغام تغییرات عادی یا تغییر خود سامانهٔ انتشار، به‌تنهایی نسخه یا انتشار تولید نمی‌کند. تغییر نسخه فقط از مسیر **Prepare Release** و انتشار فقط پس از تأیید صریح مالک از مسیر **Publish Release** انجام می‌شود.

مستندات contributor/agent: [`AGENTS.md`](AGENTS.md)

## Development and validation

```sh
composer install
composer test
composer cs
composer compat
node --test tests/js/structured-scanner.test.js
node --test tests/js/g008-jalali-oracles.test.js
composer i18n:check
PGR_WP_CORE=/path/to/pinned/core composer i18n:test
```

Own UI POT extraction uses `composer i18n:pot` when deliberately updating source assets. CI preserves GNU-gettext PO/POT/MO validation, provider drift checks, pinned Core localization contracts, syntax, WPCS, PHPCompatibility, Scanner JavaScript tests, runtime-integrity guards, repository consistency, and PHPUnit on the supported PHP matrix. G-008 additionally runs exhaustive ICU/reference differential verification and an exact Gravity Forms 3.1.1.1 Entries List runtime gate. Source/unit tests are not browser proof; real WordPress + Gravity Forms validation is recorded separately in `docs/VALIDATION.md`.

## Scope

PersianGravity does not own Gravity Flow workflows, GravityView business behavior, SRWF-specific business logic, fonts, payment gateways, online Sayad inquiry, OCR/camera scanning, custom databases, or arbitrary third-party translations. Only explicitly manifested generic `fa_IR` overlays are permitted; vendor files and updaters remain vendor-owned.

## G-007 — Gravity Perks family localization

G-007 adds exact-version, source-bounded `fa_IR` provider authority for Gravity Perks 2.3.16 (`gravityperks`, 83/83), GP File Upload Pro 1.5.13 (`gp-file-upload-pro`, 39/39), and GP Advanced Select 1.1.21 (`gp-advanced-select`, 5/5). Cross-domain calls remain outside these three catalogs. File Upload Pro’s uploader labels use its real PHP-gettext → `wp_localize_script()` path. GP Advanced Select’s bounded RTL adapter uses a defined, bounded, syntactically valid string `GP_ADVANCED_SELECT_VERSION` plus `fa_IR`/RTL and the registered `gp-advanced-select-tom-select` handle; exact 1.1.21 is its historical source/browser evidence baseline, not a runtime equality gate, and the adapter remains scoped to its authentic Tom Select wrapper. Current WU008 exact-package browser evidence verifies the visible File Upload Pro labels/RTL behavior and the Advanced Select caret/padding plus LTR fail-closed control. No vendor package bytes or vendor files are committed or modified. See `docs/G007_GRAVITY_PERKS_LOCALIZATION.md`, `docs/VALIDATION_G007.md`, and `docs/G009_RTL_BIDI_COMPATIBILITY.md`.

## G-011 — explicit Jalali Merge Tags (merged PR #86)

The opt-in `jalali_presentation` module supports user-selected `{pgr_jdate_created}`, `{pgr_jdate_updated}`, `{pgr_jdate_payment}`, `{pgr_jdate_today}` with `_date` and `_time` forms, and typed native Gregorian Date-field syntax such as `{pgr_jdate_field_2}`. Native Gravity Forms Merge Tags are not automatically converted; existing form templates require deliberate editing. G-008 remains the sole conversion engine. Missing/disabled handler can leave explicit tags visible; saved use is detected when disabling the module.

Merged [PR #86](https://github.com/rezahh107/PersianGravity/pull/86), final Head `cc1f88807e5dedeb560c647df62169eaafb37ed2`, main merge commit `06a5406a7b477a0db6485c0901ff894b53a3a0ca`. Exact licensed GF 3.1.1.1 [WU008 #40653366355](https://github.com/rezahh107/PersianGravity/actions/runs/40653366355) proved native 9/9, explicit token matrix 29, Text Confirmation browser 3/3, Page/Redirect enabled/disabled browser 8/8, and en_US fallback 13 within tested paths. CI, G008, install smoke and post-merge main checks passed. PR #86's merge did not itself publish a release. The subsequent G-012 Help/Overview improvements merged via PR #92 are recorded in the [`v4.10.0`](https://github.com/rezahh107/PersianGravity/releases/tag/v4.10.0) release changelog. Third-party consumers, external delivery, newer Gravity Forms versions and live production destinations remain unqualified.

### G-011 native picker discoverability (PGR-12)

When `jalali_presentation` is enabled and site locale is `fa_IR`, `PGR_GF_Explicit_Jalali_Merge_Tags::register_picker()` adds the Persian group `تاریخ‌های جلالی` to the native Gravity Forms Merge Tags selector on the Notification Message and Text Confirmation (`_gform_setting_message`) editors via the supported `gform_merge_tags` JavaScript filter. It exposes the exact 12 existing G-011 system-date tokens with readable Persian labels distinguishing date, time, and date-time, plus dynamic `{pgr_jdate_field_N}` entries for genuine Gregorian `GF_Field_Date` fields belonging strictly to the current form (excluding `pgr_jalali_date`, non-date, duplicate-ID, cross-form, and malformed fields). Compatibility is capability-based across Gravity Forms >= `3.0` without exact host-version equality: missing or behaviorally incompatible PHP/JS/rendering prerequisites degrade safely to the native picker. Existing G-011/G-008 replacement logic remains the sole rendering path; authentic licensed WordPress + Gravity Forms browser/TinyMCE qualification remains `NOT_PROVEN` while WU008 is `disabled_manually`.

## Consequential module disable: UNKNOWN confirmation

Disabling a module always uses the existing on-demand `PGR_Module_Usage` inspection. `USED` blocks; `UNUSED` disables directly; `UNKNOWN` requires a separate, explicit decision. When `UNKNOWN` is reported, Overview shows one bilingual, module-specific warning and **Confirm disable / Cancel and return** actions near the top instead of repeating the risk far down the module grid. Other modules remain manageable.

A first authenticated, nonce-verified UNKNOWN POST issues a **short-lived, user-scoped, one-time decision ticket**. The GET page requires this ticket, matching module IDs, an enabled module, and fresh UNKNOWN inspection before it shows the second form. Cancellation revokes the pending ticket without changing module state. The consequential confirmation POST requires the ticket and **reinspects usage**, including the USED blocker; the ticket never grants permission to bypass server rules. Confirmation tickets expire after five minutes. No forms, Entries or module metadata are deleted by this workflow.


## Module inventory readability (merged PR #99)

Overview presents the seven existing modules as aligned, responsive rows instead of equally weighted cards. Each row keeps both Persian and English names/descriptions, its technical ID, native enabled/disabled state, exactly one WordPress POST toggle, and its existing Help destination. The action and Help labels reference that row's module heading for accessible identification; the G-011 Jalali Merge Tag example remains in its original module. On a valid UNKNOWN disable request, the one top-level decision still represents the target and the inventory lists the other six modules—seven distinct identities in total, without duplicate actions or risk warnings. No module semantics, storage or translation catalogs change. Visual acceptance remains with the Owner.
