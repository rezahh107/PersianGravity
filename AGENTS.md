# AGENTS.md — Persian Gravity Forms v4

This document defines current repository rules for human contributors and coding agents.

## 1. Canonical repository identity

- Repository: `rezahh107/PersianGravity`
- Plugin name: `Persian Gravity Forms`
- Version: `5.1.0`
- Entrypoint: `persian-gravityforms.php`
- Runtime prefix: `PGR_`
- Text domain: `persian-gravityforms`
- WordPress minimum: `6.7`
- PHP minimum: `8.2`
- Gravity Forms minimum: `3.0`

There is exactly one canonical runtime. Do not recreate removed `src/PersianGravityForms/*` or `GFPersian_*` architectures.

## 2. Product scope

Current bounded modules are exactly `national_id`, `jalali_date`, `jalali_presentation`, `iranian_address`, `digit_normalization`, `iranian_currency`, and `structured_scanner`. `PGR_Module_Registry` owns their source metadata and defaults; it is not a third-party extension framework. The six pre-G-008 modules retain their previous default-enabled behavior. `jalali_presentation` is opt-in and defaults disabled so upgrade alone cannot change system-date presentation.

Out of scope: fonts, arbitrary third-party translation ownership, payment gateways, workflow/SRWF rules, custom databases, bank/checksum/cross-bank authority, OCR/camera scanning, remote module registries or marketplaces.

PersianGravity may also provide generic `fa_IR` localization overlays for explicitly manifested Gravity ecosystem domains. This is cross-cutting infrastructure outside the user-module registry. Exact licensed source admission is required before activating catalog content or JS handles.

Cross-product responsibility with Gravity Presentation Profiles (GPP) is governed by [`docs/PERSIANGRAVITY_GPP_RESPONSIBILITY_BOUNDARY.md`](docs/PERSIANGRAVITY_GPP_RESPONSIBILITY_BOUNDARY.md). That contract preserves host → PersianGravity → GPP ownership, does not widen runtime authority by documentation, and requires GPP to qualify its own exact PersianGravity provider release/source seam before consumption.

## 3. Runtime architecture

```text
persian-gravityforms.php
        |
        +-- PGR_Localization (immediate, load-free resolver registration)
        |
        +-- non-disableable admin infrastructure
        |     +-- PGR_Module_Registry
        |     +-- PGR_Product_Admin / PGR_Admin
        |     +-- Scanner Profiles
        |     +-- Help Catalog
        |     +-- Settings / System Status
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

Disabled modules must not register owned fields/hooks/assets merely to return early later. Shared utility loading may use explicit small conditions; do not introduce a service container or generic dependency resolver.

## 4. Module persistence and disable safety

`pgr_modules` is a small autoloaded option with schema version 1 and booleans only. Missing/malformed state falls back safely to source defaults. The six pre-G-008 modules default enabled; `jalali_presentation` defaults disabled. When a schema-v1 option from an older installation lacks the new key, source-default merging keeps all stored legacy states unchanged and leaves G-008 disabled. Do not persist labels, callbacks, class names, paths or Help content.

Disable checks run only on the explicit admin disable request. Use supported Gravity Forms APIs and form metadata only; never direct SQL or Entry scans. `USED` blocks. `UNKNOWN` requires explicit second confirmation. Gravity Forms unavailable is `UNKNOWN`. Enable does not require a usage scan. `jalali_presentation` now supplies explicit Merge Tags that can persist in form metadata; the on-demand disable check conservatively detects `{pgr_jdate_` in form definitions. Detected use blocks disable; missing GFAPI/indeterminate metadata follows the existing UNKNOWN confirmation policy. Its default remains OFF.

Disabling must never delete Entries, form definitions, `pgr_settings`, `pgr_scanner_profiles`, mappings or form settings.

## 5. Capability contracts

- National ID: `pgr_national_id`; server Mod-11 validation, Persian/Arabic digit normalization, canonical 10 ASCII digits, native No Duplicates normalization. Typing normalization is UX only.
- Jalali: `pgr_jalali_date`; dedicated field, server Jalali validation, canonical ASCII `YYYY-MM-DD` with Jalali semantics. Never replace native GF Date fields.
- Jalali system-date presentation: `jalali_presentation`; opt-in presentation of authoritative Gregorian/system dates through the typed `PGR_Jalali_Presentation` facade. Currently admitted bounded surfaces are `gravityforms.entries-list.date-created`; Gravity Flow Inbox `gravityflow.inbox.date-created`, `gravityflow.inbox.last-updated`, and `gravityflow.inbox.due-date`; Gravity Flow Status `gravityflow.status.date-created` and `gravityflow.status.workflow-timestamp`; Gravity Flow Entry Detail workflow-info `gravityflow.entry-detail.submitted`, `gravityflow.entry-detail.last-updated`, `gravityflow.entry-detail.due-date`, and `gravityflow.entry-detail.expiration`; Gravity Flow `gravityflow.timeline-history` with inherited `gravityflow.print`. The previously admitted GravityView 3.3.4 `gravityview.date-created` and `gravityview.date-updated` are temporarily protectively suspended, not current runtime admissions. The direct Inbox/Status capabilities are runtime-qualified by canonical `gravityflow/gravityflow.php` host identity, a bounded syntactically valid `GRAVITY_FLOW_VERSION` observation, and their admitted callback/source/context/provenance contracts; a differing version string is not by itself a runtime veto for those direct adapters. The four Entry Detail workflow-info date capabilities use a capability-local `gravityflow_date_format_entry_detail` → owned request-local marker → exact `date_i18n` seam. The 5.1.0 Owner decision removes the former exact `target_version`/version-equality admission gate: runtime eligibility requires canonical `gravityflow/gravityflow.php` host identity, a defined actual-string `GRAVITY_FLOW_VERSION` bounded to 32 syntactically valid characters, and the existing native-format/owned-marker/GMT/integer-timestamp contract; a syntactically valid newer version is not rejected solely because it differs from `target_version`. A non-string version observation fails closed. The Owner-supplied Flow 3.1.0 package remains the authentic historical qualification baseline; synthetic `3.2.0` acceptance is not real-package/browser qualification. The post-render observer remains diagnostics-only: exactly four successful calls may yield four `AVAILABLE` observations; a fifth call is already converted and causes the observer to reset without four-capability observations, so call counting is not a pre-conversion safety gate. For the exact qualified host, Entry Detail preserves admitted `$gmt === true` plus integer timestamp-with-offset semantics, local-civil extraction without a second timezone conversion, marker removal on every PersianGravity-owned fallback, and aggregate four-capability diagnostics only when a complete four-call render truthfully supports attribution. Inbox due-date must preserve the raw integer epoch/0 → immediately matching display one-shot contract without re-entering `get_due_date_timestamp()`. Status must preserve the one-shot `gravityflow_entry_url_status_table` → matching value callback proof so direct/export paths remain native. Entry Detail Persian digit shaping is independently bounded to the exact post-workflow-info hook, `fa_IR`, canonical host identity, one-time asset enqueue, exact status-box root, `.gravityflow-status-box-field` descendants and human-visible text nodes only; version equality is not its runtime oracle. Do not create a shared digit-shaping diagnostics capability unless browser success can be reported truthfully without intrusive instrumentation; PHP enqueue eligibility alone is not browser-contract `AVAILABLE`. The exact Owner-supplied Flow 3.1.0 package remains the authentic qualification baseline and no real newer package is implied compatible. Timeline runtime admission is capability-local: canonical Flow plugin identity plus bounded Flow/GF version observations as provenance, the nearest complete contiguous admitted caller chains, exact argument vectors, stable note/notes/Entry/form/event identity, strict authoritative UTC `note->date_created`, independently derived WordPress-localized timestamp semantics, exact `$gmt === true` + integer timestamp behavior, request-local one-shot marker/time ownership, replay/staleness/re-entrancy isolation, and successful calendar admission before time-digit shaping. Exact Flow/GF version equality and whole-file source fingerprints are not Timeline runtime activation authorities; the exact Owner-supplied package and source fingerprints remain mandatory qualification evidence in CI. Print owns no independent date seam or calendar authority: it is observed/admitted only when `Gravity_Flow_Print_Entries::render()` actually contains the same live admitted Timeline invocation, and nested Timeline calls must not borrow an outer Print owner. A Print divergence must not disable ordinary Timeline or fabricate a Print result. These adapters are presentation-only: native raw/storage/API/query/workflow/deadline/schedule/expiration semantics remain authoritative. Exact Flow 3.1.0 Status `gravityflow.status.due-date` and Entry Detail `gravityflow.entry-detail.schedule` remain evidence-qualified final no-admission surfaces. A final no-admission disposition is exact-package evidence, not permanent impossibility: a newly discovered supported bounded seam in the same 3.1.0 package requires fresh qualification. Other unmigrated adapters retain their exact qualified version/seam guards until separately migrated. GravityView must preserve native output without reconstructing a raw Entry date or registering automatic output hooks until a safe presentation-ownership replacement is qualified. Preserve DB/API/query/search/sort/filter semantics, historical evidence and explicit user display restrictions. No permanent removal of the product goal or migration of existing Views is implied. This capability remains independent from `jalali_date` and must never reinterpret `pgr_jalali_date` storage as Gregorian.
- Address: address type id `iran` and Iranian province choices.
- Digit normalization: form-level `pgr_normalize_digits` plus authoritative server `gform_save_field_value` normalization; semantically separate from National ID typing UX.
- Currency: IRR/IRT definitions, zero decimal places in current source; no payment behavior.
- Structured Scanner: `pgr_structured_scanner`, transient/displayOnly, raw value not persisted, text/hidden destinations only, parser-driven completion, atomic fail-closed mapping. Built-in `sayad_v01` outputs exactly `qr_version`, `owner_type`, `owner_identifier`, `iban`, `bank_branch`, `cheque_serial`, `sayad_id` and is structural only.

Scanner Profiles administration is non-disableable and remains available when Scanner runtime is disabled.

## 6. Admin, Help and i18n

Persian Gravity admin pages are Overview, Scanner Profiles, Settings, System Status and Help & Documentation. Admin CSS/JS must remain scoped to these screens.

Capability presentation explicitly contains FA/EN metadata together. Persian is primary only when WordPress user locale is Persian; otherwise English is primary. Technical identifiers are LTR.

Ordinary UI uses WordPress gettext with text domain `persian-gravityforms`. Arbitrary external-domain interception remains prohibited; only the bounded provider contract below is permitted. The full bilingual Help Catalog is static, local, source-owned and version-controlled. Use native `WP_Screen` contextual help for concise page help and links into the full Help Center.

### Bounded localization provider

PersianGravity's own UI uses `persian-gravityforms`. For explicitly supported products
and `fa_IR`, PersianGravity may act as the generic local provider/overlay through
**Shared Core + Declarative Product Manifests + Bounded Adapters** (closed decision C).
This intentionally replaces the previous blanket foreign-translation ban.

Locked contracts:

- Provider entries win collisions; missing entries retain upstream/vendor/TranslationsPress fallback.
- Registry-level discovery supports operation without an upstream Persian catalog and preserves existing upstream paths.
- Partial JavaScript catalogs preserve upstream messages, contexts and compatible plural metadata.
- Resolver registration occurs immediately in the plugin file, independently of optional vendor classes; registration must not load foreign translations.
- Load activity before PersianGravity itself is included cannot be intercepted. Do not erase already-loaded translation state to hide this boundary.
- PO is editable source; compilation, source census, hashes and drift checks belong exclusively to development/CI.
- Domain/handle approval and catalog content require source provenance. Empty scaffolds do not prove product support or translation coverage.

Gravity Forms and Gravity Flow remain data-only for localization. Add executable GravityView handling
only for a source-proven failure which data cannot express. G-008's bounded admitted system-date adapters are separate presentation functionality
and do not change localization ownership. Do not introduce a service
container, product-class hierarchy, arbitrary callbacks/DSL, gettext replacement engine,
translation database/editor, vendor writes or updater disabling, SRWF semantic rewriting,
or runtime compilation/downloads. `load_textdomain_mofile` remains prohibited.

Commands: `composer i18n:pot` for own UI; `composer i18n:build` for deliberate
provider generation; `composer i18n:check` for non-mutating drift validation;
`PGR_WP_CORE=/path/to/pinned/core composer i18n:test` for real Core translation tests.
See `docs/LOCALIZATION.md` for source-admission and licensed integration gaps.

## 7. Gravity Forms API policy

Prefer documented public APIs/hooks, including `gform_loaded`, `GF_Field`, `GF_Fields::register()`, `GFAPI::get_forms()`, `gform_field_advanced_settings`, `gform_form_settings_fields`, `gform_save_field_value`, `gform_value_pre_duplicate_check`, `gform_enqueue_scripts`, `gform_address_types`, `gform_predefined_choices`, `gform_currencies`, `gform_entries_field_value`, and browser `gform/post_render` where already required.

Do not reintroduce deprecated form-settings paths or private/direct-SQL usage. G-008 may parse host-owned `date_created` only in bounded admitted adapters where the qualified host contract establishes the source semantics; the typed presentation facade must not accept arbitrary date-looking strings.

## 8. Testing and CI

Gravity Flow qualification package authority lives at `tools/compatibility/gravityflow-package.json`. Active qualification consumers must resolve it through the repository helper rather than discovering, substituting, or hard-coding another Gravity Flow package reference.

Gravity Flow compatibility diagnostics are informational maintenance evidence, not runtime authority. `PGR_Gravity_Flow_Compatibility_Diagnostics` reuses established G-008 capability IDs, accepts only the bounded `AVAILABLE` / `DEGRADED` / `UNAVAILABLE` / `NOT_EVALUATED` states and source-owned `PGR-GFLOW-*` reasons, and exposes only a latest bounded reporting snapshot. The optional cross-request option is non-autoloaded and must never be read by a production adapter to decide activation. Unknown/new Gravity Flow versions are not automatically incompatible. An adapter may stop using exact-version equality only through an evidence-backed capability-local migration that first preserves a stronger host/callback/data/context/provenance contract; version-string difference alone must not override that contract. The Entry Detail workflow-info date family is an explicit 5.1.0 Owner decision: despite the shared seam lacking semantic row identity, runtime admission uses canonical host identity, a bounded syntactically valid string version, and the existing marker/format/timestamp contract; exact repository-target equality is no longer required. A fifth marked call is converted before the post-render observer can count it, and a five-call render produces no four-capability diagnostic promotion. This accepted runtime policy does not qualify an actual newer licensed package. Timeline does satisfy a separately proven capability-local replacement contract and therefore uses its canonical host/caller/data/note/entry/form/timestamp/marker behavior as runtime authority instead of exact Flow/GF equality or whole-file runtime hashes. Exact Owner-supplied package/source identity, source fingerprints and authentic path verification remain mandatory CI qualification evidence; synthetic version/source drift is architecture evidence only and cannot qualify a real newer package. Diagnostics observe the adapter decision after evaluation and may never supply or cache activation authority. `gravityflow.print` may be reported only when the same evaluated Timeline invocation is actually inside the live Print renderer; ordinary Timeline evaluation must never fabricate Print state. Browser-only outcomes must not be promoted to shared `AVAILABLE` merely from PHP enqueue/asset eligibility. Unmigrated adapters keep their existing guards until separately qualified.

### G-010 compatibility and retirement boundary

Owner decision 2026-12-15 retires WU-05 Radar and its monitoring, observation, publication, repair and acceptance obligations without replacement. Absence of Radar is not a product defect. Historical evidence remains in Git; see the [pre-retirement record](https://github.com/rezahh107/PersianGravity/blob/81ab4cfb26e6980280b684d2be9c8d022d60f2f1/docs/G010_WU05_UPSTREAM_RADAR.md). Exact Owner-supplied package identity, independent source/runtime qualification, reporting-only diagnostics and native fallback remain required. Documentation or diagnostic observations never authorize package admission. No automatic commercial acquisition, adoption or merge is permitted.

Required validation categories:

```bash
composer install
composer test
composer cs
composer compat
node --test tests/js/structured-scanner.test.js
node --test tests/js/g008-jalali-oracles.test.js
composer i18n:check
PGR_WP_CORE=/path/to/pinned/core composer i18n:test
```

CI preserves GNU-gettext validation of the own-plugin PO/POT/MO, provider artifact/provenance drift checks, pinned WordPress 6.7.2 and 7.1 localization contracts, PHP syntax, WPCS, PHPCompatibility, Scanner JS, runtime-integrity guards and PHPUnit PHP 8.2–8.5. Repository consistency tests must keep active version declarations, bilingual module metadata, Help coverage and translation assets aligned. G-008 additionally owns exhaustive ICU/reference differential verification, an exact Gravity Forms 3.1.1.1 Entries List runtime gate, and authentic exact Gravity Flow 3.1.0 runtime/browser qualification for its admitted Inbox/Status/Entry Detail/Timeline surfaces and inherited Print presentation. That exact 3.1.0 lane remains the qualification baseline even where a capability-local production runtime contract is version-equality-independent.

Unit/stub/source tests are not equivalent to a real WordPress + licensed Gravity Forms browser/integration test. Record executed vs unexecuted evidence in `docs/VALIDATION.md`.

### WU008 as an optional, task-specific evidence route (PGR-23)

GitHub currently reports the `WU008 Licensed Real Integration` workflow as `disabled_manually` (verified 2026-12-30). The presence of its workflow file or harness guide does not make the route available. This alignment does not enable, restore or replace WU008. A WU008 run, full lab restoration, real-site installation or real-site acceptance is not a general engineering-completion prerequisite. The responsible specialist selects proportionate, permitted validation methods for the actual changed behavior, uses other available routes where adequate, and reports unavailable or unexecuted behavior honestly. If WU008 is available and selected because it materially validates a required property, the existing exact-Head, licensed-package, artifact-integrity, disclosure, privacy and qualification controls below apply; WU008 evidence is technical evidence, not product acceptance.

The operational details below apply only when a WU008 run is actually available and selected:

- Work on an authorized, focused main-based candidate, with actual repository/Actions access and operation-specific rights. The WU008 workflow runs on a PR to main when its configured paths match (including `tests/real-integration/**`); an AGENTS-only change does not match. Branch creation/push alone is not a WU008 trigger. `workflow_dispatch` is declared, not demonstrated as available to every specialist. Inspect the event, exact checkout SHA/tree, applicable tests and workflow effects before triggering. The unchanged same-repository PR success path can publish bounded evidence to a public run-attempt branch: establish the existing publication authority and disclosure boundary before triggering it. Do not bypass required gates, publish new evidence classes or expose licensed/private material.
- Identify the actual run, attempt, job, candidate Head and runtime/package versions. Read executed steps rather than relying on the overall badge. The `always()` staging/upload attempts preserve bounded evidence on success or failure, subject to privacy checks and available files. Find `wu008-real-integration-<run_id>-<attempt>` in Actions; record provider artifact ID, digest, expiry and original Head. Retention is 30 days, not guaranteed availability. Verify the downloaded ZIP against the trusted provider digest and its manifest against the original Head. Keep evidence within authorized access; do not redistribute raw logs, private scenes, vendor packages or secrets.
- For local offline diagnostics from a trusted checkout, use Python 3.9+ (standard library), Node.js and ImageMagick (`magick` preferred; `convert` fallback). Linux, Python 3.13.5, Node 22.16.0 and both ImageMagick 7.1.2-1 paths were directly exercised; other versions/hosts are not thereby qualified. The exact observed IMv7 `convert` deprecation preamble is harmless; all other decode diagnostics remain non-PASS.
  ```bash
  python3 tests/real-integration/replay-wu008-admin.py /path/to/authorized.zip --head ORIGINAL_HEAD --sha256 TRUSTED_SHA256_HEX
  ```
  Supply the original 40-character lowercase Head and 64-character lowercase SHA-256 from independently trusted provider metadata, not the current candidate Head or values taken only from the ZIP. Record provider run/attempt/artifact ID separately. The CLI emits fixed reason/stage codes, validated supplied identities, digest-match and runtime-manifest Head-match flags, gate hash, dependency versions and (on decode failure) a 1-based index in sorted baseline JPEG order when available. No raw dependency diagnostics or evidence are echoed. `PASS` (exit 0) means only the 67-file/4-manifest gate and strict decoding of 62 JPEGs passed; it does not establish image semantics, WordPress/browser correctness, other publisher gates or acceptance. `REJECTED` (1) identifies a failed input/evidence check; verify original identity or obtain valid evidence rather than overriding it. `NOT_RUN` (2) identifies an unavailable/incompatible prerequisite or local diagnostic scope limit; restore the prerequisite or use an authorized adequate host. `NOT_PROVEN` (2) identifies unresolved execution, policy/resource/timeout, unexpected gate protocol, interruption or other local failure; do not blame the ZIP without proof. Check the stage/reason in an authorized environment, then retry only after resolving the relevant condition. The original runtime `PASS` / `FAIL` / `SKIP` / `NOT_PROVEN` stays separate. Replay never executes archive code, runs WordPress or publishes. The local archive limits are 256 MiB, 4096 entries and 4 MiB per selected file; exceeding diagnostic limits is not a product verdict.
  On the exercised Linux host, SIGINT/SIGTERM and dependency timeout stop the invocation's active child process group and clean its own temporary staging. No guarantee for SIGKILL, host crash, detached descendants or untested platforms. Use a private per-invocation `TMPDIR` if residual recovery matters; after an uncatchable stop, confirm the invocation and its children are no longer live and remove only its identified staging directory. Never sweep other runs or alter the original ZIP. For direct regression (not a CI/publisher gate), run `python3 tests/real-integration/test-replay-wu008-admin.py /path/to/authorized.zip --head ORIGINAL_HEAD --sha256 TRUSTED_SHA256_HEX` with the real dependencies and an authorized original. Do not commit artifact bytes; distinguish executed real paths, controlled responses and skips.
- Historical examples: [successful WU008](https://github.com/rezahh107/PersianGravity/actions/runs/47654004711) and [failed G-013 WU008](https://github.com/rezahh107/PersianGravity/actions/runs/47777326052), both on PR113. A baseline replay PASS of the latter does not make G-013 or the run pass. These are historical examples, not current candidate qualification. G-013/Vazir-specific tests, private reports and their restoration mechanisms remain donor-only and deferred; they are not general main capabilities or required for normal lab use.

## 9. Runtime-integrity and release safety

Do not reintroduce `src/`, `GFPersian_*`, `mellicart`, `ir_national_id`, external `load_textdomain_mofile` interception, bundled fonts, old payment/RSS/transaction subsystems or SRWF identifiers.

Work on focused branches. Do not force-push shared history or claim browser validation without actual execution. Under [Owner standing delegation v1.3](https://docs.google.com/document/d/1KXegtO7K_IK7w8z4iNxu3-XImJV0IlL-9L0fQhKbe4s/edit), competent responsible specialists may integrate to `main`, publish tags/releases and deploy only within the authorized mission, actual rights, applicable platform controls and sufficient relevant evidence. Preserve all specific operational holds, package/licensing and disclosure restrictions, security, data integrity and release safeguards; do not infer authority from a green check or this document alone. No separate internal case-by-case approval is required for delegated operations. Material runtime changes update README, readme.txt, ARCHITECTURE, VALIDATION and—when governance changes—AGENTS in the same PR.