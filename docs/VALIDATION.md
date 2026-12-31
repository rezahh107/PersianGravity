## Current validation boundary — 2026-12-30

The Owner decision dated 2026-12-29 removes a blanket real-site acceptance requirement from active development goals; it does not make actual-site installation or acceptance a universal engineering-completion prerequisite. This is not a waiver, cancellation or completion record for separately defined version-specific release, delivery, migration, site-acceptance or product-acceptance commitments. Those remain governed by their own current scope and records, including PGR-6; its 5.1.0 release and operational site-acceptance state remains `NOT_VERIFIED`. PGR-29's authentic licensed-package, source and browser qualification requirements also remain independently scoped; synthetic version tests do not qualify an actual newer package or browser behavior, and unqualified product combinations remain `NOT_PROVEN`. Do not create a new universal acceptance gate around actual website installation or operation, and do not infer that an existing scoped commitment has been waived or satisfied. GitHub currently reports `WU008 Licensed Real Integration` as `disabled_manually`. WU008 run records, test plans and qualification statements below remain evidence scoped to their named historical candidate or feature; they do not create a universal development-completion or acceptance gate. This alignment does not enable, restore or replace WU008, or require full lab restoration. Apply the active CI and product-specific checks relevant to the changed behavior. Preserve exact-package, licensing, privacy, data-integrity and evidence restrictions wherever those apply. A disabled, skipped or unexecuted workflow is not a PASS; report the affected behavior as `NOT_RUN` or `NOT_PROVEN`, as applicable.

## PGR-STG-004 — G-011 Jalali Merge Tag Picker Discoverability (PGR-12)

Implemented on `stage/PGR-STG-004` (base `main @ 14fe4aefae16f51958c1eeb22c764c246fdd3688`, baseline `v5.1.0`). Adds capability-based native Merge Tags picker integration (`gform_merge_tags` on `notification_edit` and `confirmation` targeting `_gform_setting_message`) in `includes/class-pgr-gf-explicit-jalali-merge-tags.php`, reusing the existing `gform_replace_merge_tags` / `PGR_Jalali_Presentation` rendering path without exact host-version locks.

- **Automated repository verification:**
  - `tests/G011JalaliMergeTagPickerTest.php` covers the exact 12 system-date tokens and distinct Persian labels, strict Gregorian `GF_Field_Date` dynamic eligibility/exclusions and form switching, Notification/Text Confirmation rendering equivalence to manually entered tokens (including conditional confirmation preservation, URL encoding, missing/invalid dates, and `en_US` fallback), bootstrap gating when disabled, negative/fallback guards (locale, screen, capability, script handle, unhooked renderer, invalid/missing form, XSS label escaping, corrupt `fields`), version-drift capability acceptance (`3.0`–`4.0.0`) and broken-contract rejection (`GFCommon::parse_date`), scoped RTL inline CSS attachment, and `node --check` + VM execution of the exact PHP-emitted inline script.
  - `tests/js/g011-jalali-merge-tag-picker.test.js` verifies no exact-version lock, exact 12 system-date tokens + dynamic Date-field exposure, native group/order/third-party preservation and non-target exclusion (`queryString`, subject, etc.), native search participation, insertion/replacement/caret fidelity (empty, start, middle, end, selected range), form switching without callback duplication, and client-side capability/DOM/groups fail-safe fallback.
  - Repository `CI` (`quality`, `unit (8.2–8.5)`, `ci-result-ubuntu`, `ci-result-windows`, `ci-result-aggregate`) and `Artifact Install Smoke` execute against the final PR commit SHA.
- **Unverified / runtime boundary (`NOT_PROVEN`):** No local licensed WordPress/Gravity Forms runtime is installed, and GitHub reports `WU008 Licensed Real Integration` as `disabled_manually`. Authentic browser-level Chromium verification of the live Gravity Forms 3.1.1.1+ dropdown DOM, TinyMCE Visual mode insertion, native keyup search UI, live keyboard navigation/selection, computed RTL geometry/readability, live `confirmation` type switching (`message`/`page`/`redirect`), real `GFAPI` form save/readback, and ordinary/AJAX form submissions remain `NOT_PROVEN` and are not inferred from PHPUnit, VM, or mocked-editor tests.

## PGR-29 — GravityView protective suspension (2026-12-16)
## Current release 5.1.0 Owner decision — Entry Detail runtime gate

The final Owner decision for 5.1.0 explicitly removes the former exact Gravity Flow `target_version` equality gate from `PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter`. Runtime admission keeps the canonical `gravityflow/gravityflow.php` host identity and requires `GRAVITY_FLOW_VERSION` to be defined as an actual string, non-empty after trimming, no longer than 32 characters, and syntactically valid. A boolean or integer constant is rejected rather than cast to a string. Valid version drift such as the synthetic `3.2.0` test value is accepted when the existing empty-format, request-local marker, `$gmt === true`, and integer timestamp-with-offset contract holds.

The Owner-supplied Gravity Flow `3.1.0` package, its exact source identity, and the historical licensed/browser runs remain the authentic qualification baseline. Synthetic `3.2.0` tests establish only the new runtime admission policy; they do not qualify an actual newer licensed package or browser behavior. Because the shared hook has no semantic row identity, each correctly marked call is converted immediately. Four successful calls may produce four `AVAILABLE` observations; a fifth call is also converted, after which `finalize_date_family_diagnostics()` resets marker state and emits no four-capability observation. The post-render observer is diagnostic-only and is not a pre-conversion safety gate.

Automatic GravityView `date_created` and `date_updated` presentation is temporarily suspended. The prior exact GravityView 3.3.4 output hooks could replace restricted or custom output with a date reconstructed from the Entry. The adapter now registers no output filters and its legacy callbacks return native output unchanged without reading the Entry. Existing Views require no migration for this protective fallback; their dates use native GravityView presentation until a safe replacement is qualified. This is not a permanent retirement of the product goal or a qualification of Custom Content Merge Tags.

Local PHP 8.4.24 controlled-bootstrap differential: both previous callbacks reconstructed the synthetic restricted output; 32 old Entry reads versus zero for the protective candidate. All 32 direct/hook output-preservation observations matched input, with only the two GravityView hook groups removed; 14 other hook groups and explicit GF date Merge Tag result were unchanged. Node tests for the unchanged reconciliation/source-evidence logic: 69/69 PASS. This is controlled component/bootstrap evidence, not authentic WordPress/GravityView access or browser qualification. Historical positive GravityView production-admission tests are retained and are not passing evidence for the suspension. Current support NOT_PROVEN; historical discovery and evidence retained. WU008/G006 HOLDs, G014 PR #124 and other capabilities remain untouched. No release or live deployment claimed.

## G-014 PR #114 — exact-Head reciprocal Settings verification and guidance scope (2026-11-09)

The latest **executed reciprocal Settings** evidence is [licensed WU008 #42597965918](https://github.com/rezahh107/PersianGravity/actions/runs/42597965918), run attempt 1, on exact PersianGravity `53379268ca554b0dd81e40a3ee9d3cb74884c5e1` with GPP #174 `c8cf9fd7bb615075402b78eaa1f01dd33d855d28`. Both the licensed WordPress/Chromium job and evidence-publication job completed **SUCCESS**. The actual job log records `PGR_G014_RECIPROCAL_BROWSER_PASS cases=35` and `PGR_G014_RECIPROCAL_LICENSED_EVIDENCE_PASS controls=35`. Artifact `wu008-real-integration-42597965918-1` (ID `13665675245`) includes `g014-reciprocal-warning-evidence/report.json` with **35/35 PASS** and exact source identities, WordPress 6.8.3, Gravity Forms 3.1.1.1, licensed Gravity Flow 3.1.0 and Chromium 140.0.7339.16.

The 35 controls preserve the prior 27, add six authenticated fa_IR/en_US safety-copy/accessible-label checks in same/mixed site/admin locales and two negative Arabic/Hebrew Admin classifications (`UNKNOWN`). Both Subscriber valid-nonce unauthorized POSTs returned HTTP **403**; original plugin activation, PGR/GPP option existence/value and site/user locales were restored with exact readback. In this fixture both plugin options were originally absent, so recovery from other preexisting values was **not** tested.

**Historical, not current Head:** Earlier PGR `8d84c1e9462a8d544d90491887907dabb750ec80` passed 27/27 reciprocal Settings controls in [WU008 #42517920199](https://github.com/rezahh107/PersianGravity/actions/runs/42517920199), artifact ID `13633095057`. These 27 PASS are not the current 35-test result.

For exact predecessor `53379268ca554b0dd81e40a3ee9d3cb74884c5e1`: [CI #42597965878](https://github.com/rezahh107/PersianGravity/actions/runs/42597965878) **SUCCESS** (gettext/quality and PHPUnit PHP 8.2–8.5), [ZIP Install Smoke #42597965895](https://github.com/rezahh107/PersianGravity/actions/runs/42597965895) **SUCCESS**, and [G008 Jalali Runtime #42597966035](https://github.com/rezahh107/PersianGravity/actions/runs/42597966035) **SUCCESS**. This successor's checks must be evaluated on its **own new commit**, not inferred from the predecessor.

Separate historical GPP [four-state browser #42469384530](https://github.com/rezahh107/Gravity-Presentation-Profiles/actions/runs/42469384530), on GPP `c8cf9fd7bb615075402b78eaa1f01dd33d855d28` with **older PGR `311c2f5d188aec7254e11d37a351510736bd97de`**, recorded **40 PASS / 28 FAIL / 28 NOT_PROVEN**. The 28 observed failures include header/body scroll (14), touch (6), reversed order (4) and persisted state (4), with causation still `PRODUCT_OR_HARNESS_UNDETERMINED`. None is repaired or proved resolved by the 35 Settings PASS; current-pair native Grid parity remains **NOT_PROVEN**.

The Mode A `ag-ltr` engine with Persian RTL text and five-column presentation is an **intended schematic**, not evidence of universal alignment or persistence: header/row scroll synchronization and saved-layout recovery must be tested under actual viewports, locale/setting combinations and reloads. Visible/accessible English and fa_IR gettext guidance now says so explicitly. The public status v1 (`grid_mode=not_observed`), default-OFF option, independent GPP setting, host/vendor/Grid ownership, and security checks remain unchanged. No merge, release or deployment has been authorized.

---

## Registry v2 — current source and release status (2026-11-01)

[PR #106](https://github.com/rezahh107/PersianGravity/pull/106) **merged into `main` on 2026-11-01** (merge commit `810ed1eabf956f7073ea7f568fc7d1c24a69b661`). Current `main` includes the Registry v2 implementation (`schema_version = 2`). This is **source integration, not a public v2 release**: the most recent published release remains `v4.10.0`, published on 2026-10-29 before the merge. Explicit production v1→v2 migration, deployment, backup/restore and rollback on the target site still require separate authorization and qualification. The earlier PR #106 candidate runs and exact evidence IDs below remain historical, scoped observations; none is rewritten or treated as a new release or production test.

---

## Scanner Profiles failed-save Edit identity — PR #110 merged, not released (2026-11-01)

**State:** PR #110 **MERGED** to `main` on 2026-11-01 at `a20a2baab2cd0450efcf852d4c4f5e95e07e087c`, after exact qualified PR Head `b60444d55df0a57b17eed621271247f136f6d307`. Source integrated; **NOT** newly released, deployed or production-migrated. This section documents the specific regression contract, not a blanket UX-G02/UX-G03/UX-G04 or Registry rollout acceptance. The historical Registry v2 PR #106 evidence below predates its eventual merge into `main`; headings describing it as unmerged are historical checkpoints, not current status claims.

**Exact PR #110 Head qualification:** [CI 41340977806](https://github.com/rezahh107/PersianGravity/actions/runs/41340977806), [Artifact Install Smoke 41340977835](https://github.com/rezahh107/PersianGravity/actions/runs/41340977835), and [licensed WU008 41340977814](https://github.com/rezahh107/PersianGravity/actions/runs/41340977814) all SUCCESS on `b60444d55df0a57b17eed621271247f136f6d307`. [Immutable evidence reports/screenshots](https://github.com/rezahh107/PersianGravity/tree/1a0463ac4f97037681aef9da312602794d97b2aa/scanner-save-recovery-evidence) show 8/8 qualified scenarios in each of fa_IR/en_US and 15 PNG screenshots per locale. [Post-merge CI 41343428091](https://github.com/rezahh107/PersianGravity/actions/runs/41343428091) and [install 41343428074](https://github.com/rezahh107/PersianGravity/actions/runs/41343428074) succeeded on merge SHA. Full licensed WU008 was **not separately rerun on the merge SHA**. A controlled WP option-filter rejection is not an actual MariaDB outage. Full UI/UX acceptance, production site, hardware, host-specific v1→v2 migration/recovery, and public release remain unproven.

**Defect:** on an authenticated, nonce-checked rejected Edit POST, `profile_save_attempt()` correctly retains `existing_id`, revision and incarnation while Registry v2 rejects a mismatching `profile[id]` as `immutable_id`. Previous same-request reconstruction instead used submitted `profile[id]` to populate the retry form's hidden `existing_id`, corrupting the retry identity. **Fix:** restore the immutable profile ID from `existing_id` only during rejected Edit form reconstruction; preserve editable submitted values and the original revision/incarnation. The Registry CAS, immutable-contract, nonce and capability checks remain unchanged.

**New negative regression in** `tests/real-integration/scanner-save-recovery-browser.mjs`: start with valid custom Edit, capture original hidden ID/revision/incarnation, deliberately change readonly `profile[id]` to a different valid ID, submit, then assert the rejected request leaves Registry and GFAPI mappings untouched, renders the **original** ID (both hidden and readonly), preserves both CAS fields and the edited label/output, and does not create the alternate ID. Submit the recovered form unmodified; assert successful Edit of the original only, single revision increment, unchanged incarnation and no mapped GFAPI change. Captures cover fa_IR/en_US at 1280/390/320 CSS px; exact-Head WU008 publication gate verifies test reports and PNGs.

Existing Create, corrected Create, immutable Edit, corrected Edit, stale revision, controlled option-filter rejection and GFAPI mapping regressions must remain green. **The option-filter rejection is a synthetic WordPress write refusal, not an actual MariaDB failure.** The corrective runtime source Head `da4001037550e272f3b33f714b586c6ec2eb3712` passed [CI 41338908137](https://github.com/rezahh107/PersianGravity/actions/runs/41338908137) (PHP 8.2–8.5, WPCS/quality/gettext), [artifact-install smoke 41338908145](https://github.com/rezahh107/PersianGravity/actions/runs/41338908145), and [licensed WU008 41338908142](https://github.com/rezahh107/PersianGravity/actions/runs/41338908142). Those observations are bound to that exact source Head; subsequent documentation-only Heads require their own applicable checks and do not retroactively receive a new licensed runtime qualification. Real database outage, production execution, screen readers, authorization attack matrix, full Scanner UX and Owner acceptance remain NOT_PROVEN independently.

---

## Scanner Profile Registry v2 — historical pre-merge candidate qualification (2026-11-01)

**Historical pre-merge checkpoint (not current PR status):** CANDIDATE SAFETY TESTED ON DISPOSABLE HOSTS; NOT PRODUCTION-QUALIFIED, NOT MERGED OR RELEASED **at the time of this candidate evidence**. The tested product/engineering Head is `a5d796c053df3f932fbcee3fde47ddcbe10fbe0a` ([PR #106](https://github.com/rezahh107/PersianGravity/pull/106), base `ff3f390511da3ce194815a2c856251ade145b2cc`). The preceding candidate Head `a9fe6eb7303648224d48089086475b099693963b` differs from the tested Head only by an editor-test workflow repair and a disposable rollback fixture; **no production Scanner PHP/JS/CSS code was changed**. This documentation-sync change is likewise documentation-only: exact-Head runtime PASS statements below refer to `a5d796c...`, **not** to the later documentation-commit SHA. Plugin header/Stable tag still say `4.10.0`; this is **not** a v2 public release.

### Source-backed repair and historical classification

- **Historical schema v1 failures (pre-candidate, still valid historical evidence):** after A deletion, a recreated B with the same public ID and identical canonical content could be deleted by A's old confirmation (ABA); also, changing B at the handler-check/Registry-ID-delete interleaving could cause B's deletion (TOCTOU). The [post-merge v1 diagnostic evidence](https://github.com/rezahh107/PersianGravity/blob/9e25f60bf1da07f7b8494d8d7cb5dcb861f908a2/scanner-incarnation-evidence/report.json) proves those failures **for v1 only**. The older snapshot-lock repair and its non-atomic limitation documented in the 2026-10-31 sections *below* remain date-scoped; they must **not** be read as current v2 behavior or overwritten as historical PASS.
- **Registry v2 protection (subsequently merged into `main`):** one canonical non-autoloaded `pgr_scanner_profiles` Registry option with `schema_version = 2`; each CREATE generates a random immutable incarnation and initializes a revision, each accepted edit advances revision. Delete confirmations bind a nonce and complete-profile fingerprint that **includes incarnation and revision**. Admin compares current label/fingerprint; Registry rechecks fingerprint and all create/edit/delete/explicit migration writes commit through an exact-prior-serialized-option conditional database compare-and-swap. Invalid v1/unknown data, stale versions, failed writes and conflicts are denied. This fixes both failures *for the actually exercised WordPress/MariaDB/Redis configuration*, not for arbitrary direct option writers or all caches.
- **Migration and recovery:** reading valid stored v1 is supported; mutations are blocked until separately authorized, explicit, backup-SHA-matched, idempotent v1-to-v2 conversion. No migration runs on activation or read. There is no automatic/lossless v2-to-v1 downgrade; old v1 code must never run against an un-restored v2 option. A rollback requires writer suspension, verified matching pre-migration Registry bytes, matching historic plugin version, complete backup and mapping readback. Changes to Registry after the backup **are lost** unless manually reconciled.
- **Authority reconciliation:** the older pending-approval request and `SCANNER SAFETY NOT_IMPLEMENTED` passages in [PR #105's draft decision document](https://github.com/rezahh107/PersianGravity/pull/105) describe the **historical v1 checkpoint**. The later dated **2026-11-01 Manager disposition** in that same decision and [GOAL_AUTHORITY](https://docs.google.com/document/d/1fHxw8Ny4CXbo-uobaEYI6gpiqmFXxvte44cqu7GvK8c/edit) approves **bounded candidate development and proof only**. PR #105 is a separate unmerged decision record; that direction does not grant Owner approval to merge, release, deploy or migrate live data.

### Actually executed candidate evidence (all tests bound to product Head `a5d796c...`)

| Gate | Observed result and exact evidence | Proven boundary / limit |
| --- | --- | --- |
| Automated CI | **PASS** — [CI 41287822477](https://github.com/rezahh107/PersianGravity/actions/runs/41287822477), quality + unit tests PHP 8.2, 8.3, 8.4, 8.5 | Repository test/quality matrix only; not real hosting |
| Package installation | **PASS** — [Artifact Install Smoke 41287822529](https://github.com/rezahh107/PersianGravity/actions/runs/41287822529) | Disposable install smoke, not deployment |
| Licensed WordPress/Gravity ecosystem + Scanner authenticated decisions | **PASS** — [WU008 41287822485](https://github.com/rezahh107/PersianGravity/actions/runs/41287822485), main + evidence-publisher jobs SUCCESS; [8-case deletion report](https://github.com/rezahh107/PersianGravity/blob/667881eb7332bb521fc26af17736e7129916f143/scanner-incarnation-evidence/report.json) | Real WP 6.8.3, GF 3.1.1.1, Flow 3.1.0, View 3.3.4, MariaDB 11.4.8, authenticated Chromium; unchanged A deletes; stale A cannot delete same-ID B even with identical content; controlled interleaved B survives; original GFAPI field mappings unchanged. Only exercised cases/layouts |
| Real independent PHP workers / DB CAS | **PASS** — [two-worker MariaDB report](https://github.com/rezahh107/PersianGravity/blob/667881eb7332bb521fc26af17736e7129916f143/scanner-cas-worker-evidence/report.json) | Distinct PHP worker PIDs, A suspended while B writes, stale A rejected; **no persistent-cache claim from this report alone** |
| Persistent object cache | **PASS for tested Redis backend** — [Redis 2.8.0 cross-process report](https://github.com/rezahh107/PersianGravity/blob/667881eb7332bb521fc26af17736e7129916f143/scanner-redis-cas-worker-evidence/report.json) | Two workers and independent cached option reader observed B incarnation/revision; not a universal cache/provider guarantee |
| v1 migration / SQL failure / raw recovery | **PASS for nine bounded checks** — [WU008 recovery report](https://github.com/rezahh107/PersianGravity/blob/667881eb7332bb521fc26af17736e7129916f143/scanner-registry-recovery-evidence/report.json) | Raw backup hash, no auto migration, wrong-hash rejection, preserved v1 when actual `wpdb` query was **intercepted by a WordPress query filter**, idempotent v2 conversion, GFAPI mapping readback, backup restore losing later data, remigration and restoring original test bytes; **not** physical DB outage or old-binary restore in this report |
| Scanner Editor authenticated Form Builder | **PASS** — [Browser 41287822508](https://github.com/rezahh107/PersianGravity/actions/runs/41287822508) and [hashed artifact 13075893509](https://github.com/rezahh107/PersianGravity/actions/runs/41287822508/artifacts/13075893509) | Genuine login, GF 3.1.1.1 editor, seven mapping controls, clear/restore profile, actual model mapping, fa_IR provider + RTL, zero product JS errors. Separate [original run 41286086492](https://github.com/rezahh107/PersianGravity/actions/runs/41286086492) **FAILED pre-browser** because PHP 8.2.33 pin faced installed 8.2.35; fixing the test Harness, not Scanner runtime, made the new proof possible |
| Matched historical plugin + pre-migration backup restore | **PASS in disposable harness** — same [Browser/rollback run 41287822508](https://github.com/rezahh107/PersianGravity/actions/runs/41287822508), [artifact](https://github.com/rezahh107/PersianGravity/actions/runs/41287822508/artifacts/13075893509) | Verified official [v4.10.0 release ZIP](https://github.com/rezahh107/PersianGravity/releases/tag/v4.10.0) SHA-256 `8d7a61d77f9ef7f59ac39336767a65f125c36df01f85ae7854fe7b80fa1d9f91`; historical code created genuine v1, candidate migrated it, post-backup edit/create exercised, original raw backup restored **before** reinstalling old code, v1 + GFAPI mapping hash verified, later Registry changes demonstrably **lost**. Private raw backup not published; no post-backup GFAPI *form edits* tested |

**Published-artifact provenance:** The new Head's [WU008 artifact 13076212066](https://github.com/rezahh107/PersianGravity/actions/runs/41287822485/artifacts/13076212066) and [published evidence-branch commit `667881eb...`](https://github.com/rezahh107/PersianGravity/tree/667881eb7332bb521fc26af17736e7129916f143) bind the real execution to product Head `a5d796c...`. The separate Scanner Editor artifact has archive SHA-256 `45a79da13cc34dd32b7604b459517789ae07f718e02b83138be0ab9bd779decc`. Older negative v1 reports and earlier original v2 Head `a9fe6...` reports are preserved as their own evidence, not retroactively relabeled.

**NOT_PROVEN / rollout restrictions:** No production hosting, real-site or production-data recovery; no host-specific direct option writers, unknown cache providers, crash/outage behavior or all possible concurrency interleavings; no generic lossless downgrade, preservation/recovery of post-backup Registry writes, or rollback of post-backup GFAPI form changes; no full Scanner Profiles list/edit UI/accessibility acceptance. The separate matched-binary rehearsal closes that *specific* disposable gate only; it does not change WU008's narrower migration-report `matched_version_plugin_restore=NOT_PROVEN` field. A new site-specific qualification and **separate Owner rollout authorization** are required. **At this historical test checkpoint**, PR #106 was OPEN / DRAFT / UNMERGED. **As of 2026-11-01 it is MERGED into `main`**, without a new public Registry v2 release, production deployment or live migration.

---

## Current G-011 merged validation checkpoint — 2026-10-28

[PR #86](https://github.com/rezahh107/PersianGravity/pull/86) merged 2026-10-28T08:10:03Z; exact qualified PR Head `cc1f88807e5dedeb560c647df62169eaafb37ed2`, merge/main `06a5406a7b477a0db6485c0901ff894b53a3a0ca`. This is the current implementation/evidence status, whereas older dated sections below remain historical. No version bump, package upgrade, release or live deployment.

Exact licensed GF 3.1.1.1 WU008 [#40653366355](https://github.com/rezahh107/PersianGravity/actions/runs/40653366355) SUCCESS: independent native GF Date baseline 9/9; production explicit-tag PHP/Notification no-send and unchanged stored Form/Entry; 29 explicit token-matrix cases including 12 system variants and typed Date; real Chromium selected Text Confirmation 3/3; real Page/Redirect navigation 4/4 enabled + 4/4 disabled (8/8) with destination receipts, native/UTF-8/repeated/unrelated parameters; en_US enabled-handler fallback 13; disabled-module and inactive-plugin unresolved-tag checks. [G008 #40653366365](https://github.com/rezahh107/PersianGravity/actions/runs/40653366365), [CI #40653366413](https://github.com/rezahh107/PersianGravity/actions/runs/40653366413), [Artifact Install Smoke #40653366393](https://github.com/rezahh107/PersianGravity/actions/runs/40653366393) all SUCCESS. Post-merge main [CI #40654861962](https://github.com/rezahh107/PersianGravity/actions/runs/40654861962) and [install smoke #40654861926](https://github.com/rezahh107/PersianGravity/actions/runs/40654861926) SUCCESS.

The Owner-approved 2026-10-27 contract replaced automatic native date tag conversion with explicit, user-selected Jalali tags. This was implemented with `gform_replace_merge_tags` and existing G-008. Historic PR #83 remains unmerged; PR #84 preserved reusable evidence. G-011 functionality and previously unqualified Page/Redirect paths are evidenced for this **exact pinned host and tested combinations**, not arbitrary newer GF versions, real production deployment, external mail delivery or third-party extension contexts. No blanket overall-project Done assertion follows from these executions. See `docs/G011_EXPLICIT_JALALI_MERGE_TAGS.md` and `docs/WU008_REAL_INTEGRATION.md` for details.

---

# Persian Gravity Forms Validation — 4.3.0

## G-010 / WU-06 — historical checkpoint (2026-10-25; Radar obligations retired 2026-12-15)

Owner decision 2026-12-15 retires WU-05 Radar and its monitoring, observation, publication, repair and acceptance obligations without replacement. Absence of Radar is not a product defect. Historical evidence remains in Git; see the [pre-retirement record](https://github.com/rezahh107/PersianGravity/blob/81ab4cfb26e6980280b684d2be9c8d022d60f2f1/docs/G010_WU05_UPSTREAM_RADAR.md). The following dated observations are historical only; they do not impose current acceptance or repair obligations.

Current canonical `main` inspected at `1c7bc7248cf28b634517627082eceb37f1eaa9fb`. Merger state: PR #79 (pre-write persistence safety), #81 (growth-safe observation fixtures) and #80 (three published `DETECTED_ONLY` observations) are all merged. Non-persisting manual Radar run [40086954962](https://github.com/rezahh107/PersianGravity/actions/runs/40086954962) and genuine persisting manual run [40130703147](https://github.com/rezahh107/PersianGravity/actions/runs/40130703147) both succeeded; #80 is actual automation-created reviewable publication, not simulated branch/push evidence. This cures the **current** manual-dispatch/publication verification gap without retroactively changing the original #73 history.

Gravity Flow first-party response `fac0e6b6ca19525c5896a5a45eb3cb6965482085764c199086467518bc37bdd4` reported `3.1.2.1` first (run `40086954962`, artifact `12557197288`). Response `f2024bb0964a2104a738fd1f5efbb0810ac72bffa45d16d306a04fdf3a7fc338` reported `3.1.2` first (runs `40130703147`, `40175007477`; artifacts `12574354613`, `12591642899`). The eight-probe official-source HTTP investigation [40180969275](https://github.com/rezahh107/PersianGravity/actions/runs/40180969275) showed four ordinary and four no-cache/revalidation requests all returned HTTP 200, same `3.1.2` body fingerprint; cache-revalidation did **not** recover `3.1.2.1`. Root cause in CDN/cache/origin is **NOT_PROVEN**. The governed heading parser is consistent *within each response*. Upstream latest-version completeness is therefore **NOT_PROVEN**, although the bounded first-party detection and reviewable publication paths were executed.

This is a documentation-only reconciliation. Previous sections in this validation document retain dated, original scope and exact-Head evidence. No previous runtime/browser/CI run becomes verified on the new WU-06 Head merely by citation; only the workflows actually executed on that Head may be reported as such. The exact Flow `3.1.0` package, historical `3.1.1.1` uncertainty, historical Entry Detail four-date exact-version gate (superseded by the 5.1.0 Owner decision), contract-local native fallback, Timeline/Print behavior, reporting-only diagnostics and WU-05 commercial safety boundaries remain unchanged. The historical destination/Goal Coverage assessment at that checkpoint is recorded in [`docs/G010_WU06_GOAL_COVERAGE.md`](G010_WU06_GOAL_COVERAGE.md).

## G-010 / WU-03 — PR #71 Entry Detail semantic-contract evidence reconciliation — 2026-09-27

Canonical conclusion: `NO_SAFE_REPLACEMENT_PROVEN`.

This section is the canonical `docs/VALIDATION.md` classification for the G-010 / WU-03 Entry Detail date semantic-contract requalification introduced by PR #71. The supporting requalification document, machine-readable record, source inspection and PHPUnit test remain subordinate evidence; none of them replaces this validation authority. The exact technical execution Head whose PR #71 evidence is classified below is `10939d5274975452b6be6bfa6db4bdeaad79bfb8`. A later documentation-only repair Head does not retroactively make these runs exact-Head evidence for that later commit; any lane not executed on the later Head remains `NOT_PROVEN` for that later Head and must not be inferred from the runs listed here.

### AUTHENTIC EXECUTED EVIDENCE

The authentic Gravity Flow authority is the existing repository-owned Owner-supplied package record: Gravity Flow `3.1.0`, canonical plugin main `gravityflow/gravityflow.php`, package SHA-256 `ac0573b75831380417a21a455176e25eb746d718bbbd0bb70d6da6f48cba5404`. PR #71 does not create or replace package authority and does not claim vendor authenticity beyond the repository's existing package-identity contract.

On exact PersianGravity Head `10939d5274975452b6be6bfa6db4bdeaad79bfb8`, the following executions completed successfully:

| Executed evidence | Run ID | Classification / claim ceiling |
| --- | ---: | --- |
| CI | `36318957864` | `AUTHENTIC_EXECUTED_EVIDENCE` for repository tests, quality/static checks and PHPUnit on that exact Head; not licensed-host runtime proof by itself. |
| Artifact Install Smoke | `36318957818` | `AUTHENTIC_EXECUTED_EVIDENCE` for building/installing the exact Head package under that workflow; not Gravity Flow Entry Detail semantic proof by itself. |
| G008 Jalali Presentation Runtime | `36318957847` | `AUTHENTIC_EXECUTED_EVIDENCE` for the G008 exact-host scenarios that workflow actually exercises; it is an applicable regression lane, not a substitute for the licensed Flow Entry Detail WU008 evidence. |
| WU008 Licensed Real Integration | `36318957834` | `AUTHENTIC_EXECUTED_EVIDENCE` for real WordPress + exact Owner-supplied Gravity ecosystem execution, including the exact Flow `3.1.0` Entry Detail scenarios exercised by WU008. |

The WU008 execution is the authentic runtime evidence for the existing four Entry Detail workflow-info date surfaces: Submitted, Last Updated, Due and Expiration. On the exact qualified Flow `3.1.0` host it exercised enabled and disabled presentation plus the English/non-Persian control, observed the production four-date workflow-info path, and reconciled the existing Entry Detail adapter without changing raw DB/GFAPI/REST values, workflow/deadline/expiration state, CSV/export isolation or operational due/expiration getter behavior. The executed lane also preserved zero presentation-induced nested operational-getter re-entry and marker-leak-free rendering for the scenarios it actually exercised. Those observations establish the real four-surface qualified baseline only; they do not establish behavior for an added fifth workflow-info date row or for a newer Gravity Flow package.

### SOURCE / STATIC EVIDENCE

Exact-package source inspection and the PR #71 candidate-seam inventory are `SOURCE_STATIC_EVIDENCE`, not runtime execution. The inspected Flow `3.1.0` call graph establishes the shared family shape: `gravityflow_date_format_entry_detail` supplies one shared format context; Submitted, Last Updated, Due and Expiration then flow through the common formatting chain to `date_i18n`; and `gravityflow_below_workflow_info_entry_detail` runs only after the workflow-info values have been formatted.

The supported-hook/provenance review did not identify a supported pre-conversion semantic row identity shared by all four surfaces. The shared date-format filter exposes format context but not semantic row identity; the PersianGravity marker plus `date_i18n` bounds the owned formatting family but does not identify which Flow row is being converted; the post-workflow-info action arrives too late for activation; due/expiration timestamp filters are operational value seams rather than a four-surface presentation identity; raw-value matching and ordinal call count are correlation rather than provenance; rendered row classes/labels exist only after formatting; and source-line/stack-line or hash fingerprints are rejected as brittle runtime eligibility contracts. These are source/static findings and must not be promoted to evidence that a licensed host actually rendered a fifth row.

### SYNTHETIC FALSIFICATION EVIDENCE

`G010GravityFlowEntryDetailDateSemanticContractRequalificationTest` is explicitly `SYNTHETIC_FALSIFICATION_EVIDENCE`. Its five-call model is synthetic: it deliberately drives five otherwise valid calls through the already-armed shared Entry Detail marker/date chain to demonstrate the defect class that a fifth call can be converted before post-render count reconciliation observes that the family is no longer exactly four calls.

That test proves why call count or post-render reconciliation cannot serve as the sole pre-conversion safety contract. It does **not** prove that licensed Gravity Flow `3.1.0` contains or rendered a real fifth Entry Detail workflow-info date row, does **not** qualify a newer Gravity Flow package, and does **not** replace the authentic WU008 four-surface runtime evidence.

### NOT PROVEN / NOT CLAIMED

The following remain explicitly `NOT_PROVEN` / not claimed by PR #71:

- no real newer Gravity Flow package has been Owner-supplied, admitted, inspected and runtime-qualified for this Entry Detail date family;
- no authentic licensed-host execution with an actual fifth Entry Detail workflow-info date row has been observed;
- no supported replacement semantic seam that binds each shared conversion to a semantic row before conversion has been established;
- no compatibility claim is made for Gravity Flow `3.1.1.1` or any other newer Flow version merely because adjacent CI/runtime lanes are green;
- source inspection and the synthetic five-call regression are not licensed-runtime evidence;
- any workflow not executed on a later documentation-only PR Head is `NOT_PROVEN` for that later Head and must be reported as such rather than inferred from the exact `10939d5...` execution set.

### Production eligibility remains unchanged

At the PR #71 / 2026-09-27 validation checkpoint, the production Entry Detail Jalali date adapter had not yet been changed by that evidence reconciliation. The statement at that checkpoint that exact equality with the repository `target_version` was required before marker ownership is historical and is superseded by the 5.1.0 Owner decision at the top of this document. For 5.1.0, canonical Flow host identity plus a bounded, syntactically valid string version is the runtime host gate; the four-date marker/format/GMT/integer timestamp contract remains, while version equality is not required. PR #69 Inbox/Status contracts, Entry Detail Schedule final no-admission, Timeline/Print behavior, package authority, localization `target_version`, plugin version/Stable tag, vendor files and release/deployment state remain unchanged by this policy clarification.

Entry Detail Persian-digit eligibility remains independently version-equality-independent under its own post-workflow-info/browser contract. PR #69 Inbox/Status contracts, Entry Detail Schedule final no-admission, Timeline/Print behavior, package authority, localization `target_version`, plugin version/Stable tag, vendor files and release/deployment state remain unchanged. This repair changes validation classification only and introduces no production PHP/JavaScript/API/contract migration.

## G-008 GravityView 3.3.4 production admission — 2026-09-25

PR #63 established the earlier qualification-only seam proof. PR #64 is the production follow-up from `main@96be93f83cecde6c45cb869d75afb150b471357b`; it does not change plugin version metadata, release branches, tags or deployment state. Exact authority remains GravityView `3.3.4` SHA-256 `af5959fb6bf0cfcb4d07d14b1933cf9ea0a9d0f994b9991f27aed47edbcb9829` plus Gravity Forms `3.1.1.1` SHA-256 `542f56ae0747f3661d1474996527298027db3fb8ed3e6469a6391aaabf61069b`.

Production adds one bounded `PGR_GravityView_Jalali_Presentation_Adapter` and only the exact field-specific output seams `gravityview/template/field/date_created/output` and `gravityview/template/field/date_updated/output`. The adapter requires enabled `jalali_presentation`, frontend `fa_IR`, exact GravityView plugin identity/version, exact field/context identity and a strict raw UTC Entry value. It reads the authoritative Entry property via `Template_Context::entry->as_entry()`, passes a UTC `DateTimeImmutable` to `PGR_Jalali_Presentation`, and returns native GravityView output on any unsupported/drifted condition. It never reparses the localized native display string.

The exact-package WU008 production lane proves enabled Jalali presentation for both fields with `Asia/Tehran` midnight-boundary fixtures. Separate controls prove module-disabled native output, `en_US` LTR native output and forced observed GravityView version drift to `3.3.5` returning native output. The qualification MU prototype is absent throughout production admission, and production output contains no qualification diagnostic wrapper or data attributes.

The lane also proves machine semantics remain unchanged: DB/GFAPI/REST `date_created` and `date_updated` values remain equal across modes; GFAPI and authentic GravityView sorting remain equal; the native `entry_date` filter path for `date_created` remains equal; the unconfigured direct `filter_date_updated` request remains the same native no-op; row/sort-link attributes, repeated render ordering and user-authored date-looking text remain unchanged. Exhaustive optional `date_updated` Search Bar configurations are not claimed.

The committed registry now records both `gravityview.date-created` and `gravityview.date-updated` as `RUNTIME_PROVEN + ADMITTED_VERIFIED`, with adapter identity `PGR_GravityView_Jalali_Presentation_Adapter`, runtime evidence `g008-gravityview-admission.json`, and exact-version disposition `ADMITTED_FOR_EXACT_VERSION`. The earlier `QUALIFIED_FOR_PRODUCTION_ADAPTER` state is retained only in historical PR #63 evidence, not as current support state. Source evidence remains metadata-only and privacy-checked; raw licensed source content is not persisted or uploaded.

## G-008 post-PR58 Timeline/Print truth reconciliation — 2026-09-25

Canonical `main@d9ed597a600c16d2dcca0e76339be845b84198c6` is the merge commit of PR #58 production Head `c74bca28496c2ae09be123d3762769fae2d78b31`. Exact-Head CI `36063495049`, Artifact Install Smoke `36063495060`, G008 Jalali Presentation Runtime `36063495364`, and WU008 Licensed Real Integration `36063494990` all completed successfully.

For exact Gravity Flow `3.1.0`, `gravityflow.timeline-history` is `RUNTIME_PROVEN + ADMITTED_VERIFIED` for bounded Jalali calendar presentation and now also has a separately bounded `fa_IR` time-digit presentation: the already-computed host time keeps its value/timezone semantics while visible ASCII digits are shaped to Persian glyphs. Print owns no independent calendar or digit adapter; `gravityflow.print` is admitted only by inheritance when the verified Timeline renderer is reused. Native storage, raw `date_created`, note/event identity, bodies, ordering, DOM machine attributes, API/state behavior and workflow semantics remain unchanged. Module-disabled output remains exact native presentation, and English/LTR Timeline plus inherited Print remain native Gregorian with ASCII digits. Unsupported locale/formats or exact source/version/caller-chain drift fail closed to native rendering. Status `gravityflow.status.due-date` and Entry Detail `gravityflow.entry-detail.schedule` remain the exact Flow 3.1.0 residual final no-admission calendar surfaces.

PR #57 digit shaping remains a separate Entry Detail presentation concern: exact Flow 3.1.0 Entry Detail status-box visible field text may receive presentation-only Persian digits under its admitted contract. Timeline/history and Print still do not load or execute that Entry Detail adapter; their time digits use the narrower Timeline-specific exact-source/caller-chain adapter described above. Earlier dated validation sections below remain historical records of their own checkpoints; any Timeline/Print no-admission statement in those earlier sections is superseded for current repository truth by merged PR #58 and the subsequent bounded Timeline digit repair, not rewritten as if it had been true later.

## G-008 Entry Detail presentation-only Persian digits — 2026-09-24

Implementation base is fresh canonical `main@511870b9152180bae4544f692fdb4e003d4c04e7`, after the 4.7.0 release-candidate PR was merged. The immutable candidate commit remains `26f5fa648fb8917b795061a3e8d6aa828f233411`; this feature is isolated on `feat/flow-workflow-info-persian-digits` and does not modify the release branch/candidate. Exact Gravity Flow authority remains `3.1.0`, owner-supplied package SHA-256 `ac0573b75831380417a21a455176e25eb746d718bbbd0bb70d6da6f48cba5404`.

Exact-package source establishes the host wrapper as `#gravityflow-status-box-container > #submitcomment > #minor-publishing.gravityflow-status-box`. `maybe_display_entry_detail_workflow_info()` emits Entry ID, Submitted, Last Updated, Submitted By, Status, Due and Expiration as `.gravityflow-status-box-field` human-readable nodes, then invokes `gravityflow_below_workflow_info_entry_detail`; `maybe_display_entry_detail_step_status()` follows inside the same wrapper, and the queued Scheduled/step-name path reuses the same field/value classes. There is no supported final-value server filter for the whole box. The selected seam therefore uses the host's post-workflow-info action only to enqueue a footer browser adapter; the browser adapter is exact-container scoped and mutates only visible text nodes below `.gravityflow-status-box-field`.

Digit shaping is a codepoint-only mapping `0..9 → ۰..۹`. It does not parse, recalculate or reinterpret numbers, dates, timezones, AM/PM markers, timestamps or workflow state. The existing composed `gravityflow_date_format_entry_detail → date_i18n` Jalali adapter is unchanged and remains the sole calendar-conversion owner. Visible Entry ID text is intentionally shaped; its anchor `href` and ASCII `lid` query value remain native. Scheduled/current-step text may receive digit glyph shaping when rendered in the same status box, but the exact 3.1.0 Scheduled calendar seam remains `FINAL_NO_ADMISSION_FOR_EXACT_3_1_0`. Timeline/history and Print do not load or execute the digit adapter.

Qualification is bound to the existing WU008 exact-package lane rather than a weaker substitute. Focused unit coverage tests the pure glyph map, missing-container fail-closed behavior, hidden-node exclusion, DOM attribute immutability, exact-host/version gating and non-Persian locale fallback. Authentic Playwright coverage exercises Persian enabled, Persian module-disabled and English/non-Persian enabled modes; requires Persian visible times/Entry ID in the enabled mode, ASCII time/Entry ID in the controls, exact DOM machine-attribute/control/link equality enabled vs disabled, unchanged RTL direction, unchanged raw DB/GFAPI/REST `date_created` and `workflow_timestamp`, unchanged workflow step/final status, distinct/equal due+expiration operational timestamps, equal getter counts, query/CSV isolation, and no digit adapter on Timeline or Print. The schedule branch lane compares enabled Persian glyph output against disabled native ASCII after normalizing presentation glyphs only, while retaining its calendar no-admission disposition. Exact PASS/FAIL status belongs to the resulting PR Head GitHub Actions run and is not inferred from source preparation alone.

## G-008 Gravity Flow adversarial remediation — 2026-09-23

Planning base and actual canonical base remain `main@670c9104987c067ce1e3a244864571d0e4bad4e6`; no rebind was required. Exact Gravity Flow authority remains version `3.1.0`, owner-supplied package SHA-256 `ac0573b75831380417a21a455176e25eb746d718bbbd0bb70d6da6f48cba5404`.

The review invalidated the previous blanket Entry Detail no-admission conclusion. The exact shared workflow-info format chain plus WordPress `date_i18n` forms a bounded two-hook mechanism, so Entry Detail Submitted / Last Updated / Due / Expiration are now `RUNTIME_PROVEN + ADMITTED_VERIFIED` through `PGR_Gravity_Flow_Entry_Detail_Jalali_Presentation_Adapter`. The adapter arms a request-local escaped marker only from `gravityflow_date_format_entry_detail`, acts only on that exact format at `date_i18n`, interprets the timestamp-with-offset as local Gregorian civil components via `gmdate` without a second timezone conversion, converts only the date, preserves native time text, and strips the marker on every fallback.

Authentic exact-version prototype and final production browser qualification covers different due/expiration instants, Tehran local-midnight boundaries, enabled/disabled states, forced version drift, unsupported range, forced conversion failure, repeated rendering, unrelated WordPress/GF date formatting, DB/GFAPI/REST equality, workflow/deadline/overdue/expiration state, query/CSV isolation, equal operational getter counts and zero nested getter re-entry. The affected format-hook family is exactly Submitted / Last Updated / Due / Expiration; all four were qualified because the hook cannot identify only due/expiration.

The remaining exact Flow 3.1.0 no-admission surfaces are now separate:
- Status `due_date`: direct operational getter/format/echo table path; native enabled/disabled Status proof; no table-only downstream value seam.
- Entry Detail Scheduled: explicit `date`, `date_field`, delay-relative and empty `date_field` branches authentically exercised. Type-specific native rendering and operational getter counts are unchanged, and no downstream value-only hook exists.
- Timeline initial/stored events: `gravityflow_timeline_notes` runs after `array_reverse()`. Multi-note experiments preserve storage, IDs, order, bodies and date-looking text; a display-only property is ignored while `date_created` is consumed by the renderer, so no bounded date-display property exists.
- Print: field-grid and Timeline reuse are proven; no independent date formatter exists. Workflow-sidebar dates are absent from the native Print path, not propagated.

PHP `8.2.34` is the exact qualification runtime. The prior `8.2.33` pin stopped reproducing reliably on hosted `setup-php`, so qualification infrastructure moved to `8.2.34`; production implementation was not changed by that pin, and no complete semantic-equivalence claim between patch versions is made.

Evidence is separated by class: `g008-entry-detail-admission.json` proves production admission; `g008-flow-schedule-qualification.json` proves schedule branch rejection; `g008-timeline-print-qualification.json` proves Timeline/Print behavior; `g008-flow-residual-no-admission.json` aggregates only final no-admission surfaces; source-only evidence cannot promote runtime claims. Existing Flow Inbox/Status admissions, Gravity Forms V1 and G-009/WU008 remain independent regression gates. Gravity Perks packages were not consumed by this remediation.

## G-008 Gravity Flow Inbox `due_date` admission — 2026-09-23

Planning and actual implementation base were both `main@f8bb09d2fef6458441731c45086de70178db6f09`; no base rebind was required. The admission remains exact to Gravity Flow `3.1.0`, package SHA-256 `ac0573b75831380417a21a455176e25eb746d718bbbd0bb70d6da6f48cba5404`.

Exact-package source provenance establishes that the Inbox task model reads current-step `get_due_date_timestamp()` for both raw AG Grid `due_date` and, separately, native `due_date_human_readable`; the step contract documents that operational result as a UTC timestamp, `is_overdue()` compares the same authority with `time()`, and no-due is raw `0` plus display `-`. The same exact source also proves raw `due_date` is inserted before `due_date_human_readable`, row data is built by iterating those columns in order, and both values pass through `gravityflow_inbox_field_value`. The bounded production adapter now captures that already-computed raw integer epoch/0 by form+entry, returns it unchanged, consumes it only for Jalali display, and never invokes `get_due_date_timestamp()` from presentation processing.

The shared current-Head WU008 exact-package WordPress/Playwright lane contains three authentic assigned Inbox fixtures: an overdue due date crossing the UTC→`Asia/Tehran` civil-day boundary, a future due date, and a no-due current step. Its test-only `gravityflow_step_due_date_timestamp` callback pins deterministic epochs, records per-request/per-entry invocation counts, and returns a deliberately different timestamp if presentation processing re-enters the operational filter. The admission gate requires enabled invocation counts to equal disabled/native counts with zero nested presentation re-entry. It also compares authoritative due timestamp, overdue state, due configuration/highlight, workflow step timestamp/final status, scheduling state, assignments, Inbox IDs/count, AG Grid raw compare values, ascending/descending sort and raw-due quick-filter behavior. PersianGravity production code never registers the operational filter; only `due_date_human_readable` may become Jalali when enabled, while raw `0` and native display `-` stay unchanged.

Primary evidence is `g008-flow-inbox-admission.json` plus the enabled/disabled browser/state artifacts. Registry/evidence reconciliation requires a committed `RUNTIME_PROVEN + ADMITTED_VERIFIED` Flow Inbox surface to name that runtime artifact and requires the artifact to admit the exact surface while binding the exact PersianGravity Head and exact Gravity Flow package. The existing Inbox `date_created`/`last_updated`, Status `date_created`/`workflow_timestamp`, Gravity Forms V1 and G-009 lanes remain separate regression gates. For exact Gravity Flow 3.1.0, Entry Detail Submitted / Last Updated / Due / Expiration are admitted; Status `due_date`, Entry Detail Scheduled, Timeline/history and the independent/Timeline portions of Print remain evidence-qualified `FINAL_NO_ADMISSION`. Workflow-sidebar dates are absent from Print. GravityView system dates remain deferred/unqualified by this batch.

## G-008 Jalali presentation validation — 2026-09-20

Required and observed implementation base: `3c89992ab19482df10bdcba22e00aba62ec0f761`.

G-008 adds the opt-in `jalali_presentation` module without changing plugin version `4.5.0`. The six pre-G-008 module defaults remain enabled; the new module default is disabled. A schema-v1 option written by an older installation is merged over source defaults so existing boolean states are preserved and the missing G-008 key remains false. `jalali_date` / `pgr_jalali_date` remains a separate true-Jalali data contract.

Production algorithm lineage is Borkowski 1996, adapted from the MIT-licensed `jalaali-js` 2.0.1 reference at commit `7ff10a0a4145c84a6911e87bfacf40ddf51a2adc`; the required notice is shipped with production runtime under `includes/jalali-presentation/LICENSE.jalaali-js.txt`. No production calendar package, Node requirement, or `ext-intl` requirement was added.

The ranges are intentionally distinct:

- `REFERENCE_CROSSCHECK_RANGE`: Gregorian years `1800..2256`, recorded as the upstream `jalaali-js` documented `Intl` agreement claim.
- `VALIDATED_PRODUCT_RANGE`: Gregorian civil dates `1800-01-01..2124-03-19` inclusive.
- Official golden coverage: directly sourced published dates from the University of Tehran Institute of Geophysics Calendar Center final calendar for 1405; this is not represented as official coverage for the whole product range.

Local exhaustive differential execution before the production commit used PHP `8.4.23`, Node `22.16.0`, and Unicode ICU `77.1`. `tests/js/g008-jalali-oracles.test.js` exercised all `118,417` Gregorian dates in `VALIDATED_PRODUCT_RANGE` and observed:

| Evidence | Result |
| --- | --- |
| Production PHP vs ICU Persian Calendar | PASS — `0` mismatches / `118,417` |
| Production PHP vs locked `jalaali-js` reference | PASS — `0` mismatches / `118,417` |
| Production Jalali → production Gregorian round-trip | PASS — `0` mismatches / `118,417` |
| First excluded date | `2124-03-20` |
| Borkowski/reference at first excluded date | `1502-12-30` |
| ICU 77.1 at first excluded date | `1503-01-01` |

That first current independent-oracle divergence is the reason V1 fails native after `2124-03-19` instead of silently equating the broader upstream reference claim with PersianGravity product support. Round-trip is consistency evidence only; it is not treated as official-calendar correctness proof.

Official 1405 golden fixtures include `2026-03-21 → 1405-01-01` plus published month-boundary cases from the same Calendar Center source. The fixture records the source identity and does not manually invent unrelated historical/future official values.

Targeted source execution before the production commit:

- PHP syntax: PASS for all staged G-008 PHP files and runtime harnesses.
- Deterministic direct assertions: PASS for official anchor, validated-range boundaries, malformed Gregorian dates, timezone day-crossing, date-only no-shift, adapter fallback, and raw Entry-value immutability.
- Exhaustive ICU/reference verifier: PASS as recorded above.
- Full repository `composer test`, `composer cs`, `composer compat`, localization checks, and PHP 8.2–8.5 matrix: delegated to the exact PR Head CI because Composer/PHPCS/PHPUnit are not installed in the source-preparation runtime.

`.github/workflows/g008-jalali-presentation-runtime.yml` is the exact-host evidence gate. It independently runs the exhaustive oracle check and installs the hash-verified owner-supplied Gravity Forms `3.1.1.1` package in disposable WordPress. The runtime harness inspects exact Gravity Forms 3.1.1.1 Entry List source for the bounded `gform_entries_field_value` / `date_created` seam; verifies visible Jalali/site-time presentation while raw GFAPI/database/REST values and native sorting/filtering remain Gregorian; disables the module; then starts a fresh WP-CLI request and proves the presentation classes/filter are absent and the display pipeline returns its native value unchanged. Exact resulting-Head workflow status must be taken from the PR run, not inferred from this source record.

The original G-008 V1 lane remains the Gravity Forms Entries List regression contract. The shared current-Head WU008 licensed integration separately validates exact Gravity Flow 3.1.0 Inbox `date_created`/`last_updated` and Status `date_created`/`workflow_timestamp`. For Status it binds exact-package source/timezone/context evidence to enabled/disabled browser output and proves DB/GFAPI/REST values, workflow state/assignees, query IDs/count, ascending/descending sort, local-civil-day start/end filtering, and CSV/export are unchanged. Its admission artifact is `g008-flow-status-admission.json`. Due dates, Entry Detail, Timeline/history, Print, GravityView system dates, global WordPress dates, GPP, ordinary GF Date fields, and future Gravity Flow versions remain unverified by that admission.

## G-009 non-GravityView browser qualification

The shared WU008 lane now also provisions exact Gravity Perks 2.3.16, GP File Upload Pro 1.5.13 and GP Advanced Select 1.1.21 from the owner-supplied public-read Drive IDs and verifies filename, ZIP signature/type, archive integrity, byte size, full SHA-256, expected plugin main file/root and exact version before extraction. Licensed ZIPs and extracted source stay outside uploaded artifacts.

For fa_IR/RTL and en_US/LTR at 1280x900 and 390x844, the authentic File Upload Pro field proves the three admitted Persian labels travel through the real PHP gettext → `wp_localize_script()` path, preserves native English in LTR, and preserves a mixed Persian/technical filename with BiDi isolation. Authentic GP Advanced Select proves the exact `gp-advanced-select-tom-select` handle and wrapper state, the bounded exact-version adapter's mirrored logical caret reserve, and usable search/keyboard/selection/focus; the LTR control receives no adapter CSS. Gravity Perks family `NATIVE_PASS` is limited to these two admitted Perks.

The same WU008 run re-exercises `gform_admin` on the authentic Gravity Flow frontend Inbox. Stylesheet reachability and root-direction CSS causality are proven, but no material visible defect is observed on the exercised visible grid/interactive surface and no safe bounded permanent seam is established. Its exact-version production disposition is therefore `NO_REPAIR_NO_ADMISSION`, not a dequeue or global direction override.

## Current content-admission snapshot — 2026-09-26

- Gravity Forms: revision 3 `CONTENT_ADMITTED_FULL`. The 6 historical surface records still deduplicate to the same 1759 identities; one reviewed `PRODUCT_REMAINDER` record admits the exact disjoint 2448 residual source-backed identities. The required union is 4207/4207, with 0 fuzzy, empty, rejected or unreviewed remainder entries.
- Gravity Forms remainder review: 2 semantic passes, 1604 second-pass corrections, per-identity accepted translation hashes and source-derived risk flags. The revision-3 validator pins the original 1759 keyset/translation fingerprint, requires the exact canonical keyset `1b92edc87f2d152cb98a026dde815ab93e3e8303eef2954e95b3a816a85801fb`, and fails closed on overlap, omission, stale-POT-only admission, source-census drift, review drift, placeholder/markup drift or protected technical-literal drift.
- Gravity Flow: revision 3 `CONTENT_ADMITTED_FULL` remains unchanged. The 7 historical surface records deduplicate to 732 identities and its reviewed `PRODUCT_REMAINDER` remains 366, for 1098/1098 with 0 fuzzy, empty, rejected or unreviewed remainder entries.
- Gravity Flow remainder review remains: 2 semantic passes, 34 second-pass corrections, with the original 732 keyset/translation fingerprint pinned and unchanged.
- Gravity Forms, Gravity Flow and GravityView native JS handles: 0; generated provider translation JSON: 0. `vendor_authenticity` remains `NOT_PROVEN`; exact package byte/version admission is not a vendor-authenticity claim.
- GravityView: revision 3 `CONTENT_ADMITTED_FULL`. The 6 historical surface records still contain 467 occurrences deduplicating to the same 461 identities; one reviewed `PRODUCT_REMAINDER` admits the exact disjoint 2666 residual source-backed identities. The required source-authority union is 3127/3127 with canonical keyset `3b533294de818bd7e772533512424571c85e5aa7bccb78cfe06b8b6820645c95`, 0 fuzzy/empty/rejected/unreviewed remainder entries, 2 semantic/context review passes and 7 second-pass corrections.
- GravityView runtime projection is intentionally distinct from source admission: one exact singular/plural source collision projects 3127 admitted identities to 3126 canonical gettext runtime entries, with the alias explicitly recorded and validated rather than dropping a source identity. The dedicated G006 GravityView runtime/browser lane verifies exact GravityView 3.3.4 package identity, 3127 source authority, 3126 runtime provider entries, 127 contextual keys, 42 plural keys, zero runtime translation mismatches, provider-first/upstream-fallback behavior, frontend/admin `fa_IR` RTL, a real GravityView entry fixture and representative Persian admin labels. This is representative runtime/browser evidence, not exhaustive visual exercise of all 3127 source identities.
- The historical WU-008/WU-009 19-surface browser evidence below remains historical evidence for the earlier bounded surfaces. The current G-006 Gravity Forms and GravityView runtime lanes separately execute against the exact PR Head and exact verified vendor packages; their representative host/browser checks do not turn source-census completeness into an all-UI claim.

## G-006 Gravity Forms full-content qualification

This batch completes only the exact locked Gravity Forms 3.1.1.1 `gravityforms` authority. The source-backed census remains 4207 identities even though the verified vendor POT contains 4208 keys: the single POT-only stale identity `2b64a903d2065499fa0248c6199db150bb7d1a43025d2908e8a66e4af9d4ab92` (`I'm a Button!`) is not source-backed and remains excluded. The six historical surface records remain the unchanged 1759-identity accepted baseline. The new product remainder is exactly 2448 disjoint identities, and the committed aggregate must therefore be exactly 4207 identities with the pinned source keyset hash.

The remainder review index binds every accepted identity to the exact committed translation hash, records two semantic/context review passes and 1604 second-pass corrections, and reports 2448 accepted / 0 unreviewed / 0 rejected. Structural validation covers Persian plural completeness, printf placeholders, HTML/markup, URLs/entities, brace/merge-tag/template tokens and protected brand/technical literals. No correction to the original 1759 accepted Gravity Forms mappings is part of this batch. Gravity Flow must remain 1098/1098 and GravityView provider content must remain byte/semantic stable.

`G006 Gravity Forms Runtime` is the dedicated disposable integration gate for this batch. It installs the exact hash-verified Gravity Forms 3.1.1.1 and Gravity Flow 3.1.0 packages into a real `fa_IR` WordPress runtime, activates the exact PR Head, exercises newly admitted Gravity Forms text-field title and validation paths, checks representative preexisting Gravity Forms translations, checks Gravity Flow translation health, verifies provider-first/upstream-fallback behavior, verifies the stale POT-only key remains non-authoritative, renders a real Gravity Forms form, and asserts zero Gravity Forms native-JS authority/provider JSON. Passing this workflow proves representative host/runtime behavior only; it does not mean every one of the 4207 identities was browser-exercised.

## G-006 GravityView full-content qualification

This batch closes the exact locked GravityView 3.3.4 `gk-gravityview` content census without changing the six historical surface records. Their existing 461-identity union remains the pinned accepted baseline. The new `PRODUCT_REMAINDER` is exactly 2666 disjoint source-backed identities, so the final source-authority union is exactly 3127 identities. The remainder review index binds every accepted identity to its committed translation, records two semantic/context review passes with 7 second-pass corrections, and reports 2666 accepted / 0 unreviewed / 0 rejected.

The exact source census contains one gettext lookup collision: `+[count] action` exists as a singular source identity while the singular side of the plural `+[count] action` / `+[count] actions` is a separate source identity. Admission therefore keeps both source identities, while the runtime compiler projects them to the WordPress gettext key-space with 3126 canonical runtime entries plus exact plural lookup aliases. This is an explicit source→runtime projection, not a missing translation. WordPress checks the combined singular+plural key before falling back to the singular key, so generated PHP catalogs carry both lookup forms to preserve PersianGravity provider precedence over an upstream plural answer.

`G006 GravityView Runtime` is the dedicated disposable integration/browser gate. It installs hash-verified Gravity Forms 3.1.1.1 and GravityView 3.3.4 with the exact PR Head into a real `fa_IR` WordPress runtime; validates package/version identity before extraction; proves source authority 3127 and runtime provider 3126 separately; checks all 3126 runtime mappings with 127 contextual keys, 42 plural keys and zero mismatches; verifies historical mappings plus a formerly residual identity; proves provider-first collision handling and healthy out-of-census upstream/source fallback; confirms zero GravityView native-JS authority/provider JSON; renders a real GravityView entry on the frontend and the real GravityView editor in admin; and verifies RTL plus representative Persian UI labels. Client-side `net::ERR_ABORTED` events caused by deliberate page navigation/browser teardown remain diagnostic-only, while page errors and non-aborted request failures remain blocking.

The shared WU008 licensed integration remains a required regression gate because the plural lookup fix is implemented in the shared deterministic catalog compiler. It re-exercises the exact licensed Gravity ecosystem, provider/fallback semantics, RTL/LTR controls and admitted presentation adapters to ensure the cause-level compiler fix does not regress Gravity Forms, Gravity Flow, GravityView, or the existing G-008/G-009 runtime boundaries.

## Current licensed real-browser/runtime/RTL evidence — WU-008 + WU-009

WU-008 exercised exactly 19 accepted production surfaces in a disposable real WordPress/browser runtime: Gravity Forms 6, Gravity Flow 7, and GravityView 6. That execution discovered a real PersianGravity defect on the Gravity Forms Form Builder Structured Scanner surface: the generated inline JavaScript did not preserve the `%1$s` / `%2$s` formatting placeholders as valid JavaScript. WU-009 remediated that focused defect in PR #25 by preserving those placeholders in the emitted Form Editor script and adding focused syntax/runtime regression coverage. PR #25 merged as `e2629498eb406177f876e8c9ea3c7bb976730c0b`.

The post-remediation licensed real-browser revalidation installed and tested exact PersianGravity commit `e2629498eb406177f876e8c9ea3c7bb976730c0b` with these exact owner-supplied package versions and package hashes:

| Product | Version | Package SHA-256 | Vendor authenticity |
| --- | --- | --- | --- |
| Gravity Forms | `3.1.1.1` | `542f56ae0747f3661d1474996527298027db3fb8ed3e6469a6391aaabf61069b` | `NOT_PROVEN` |
| Gravity Flow | `3.1.0` | `ac0573b75831380417a21a455176e25eb746d718bbbd0bb70d6da6f48cba5404` | `NOT_PROVEN` |
| GravityView | `3.3.4` | `af5959fb6bf0cfcb4d07d14b1933cf9ea0a9d0f994b9991f27aed47edbcb9829` | `NOT_PROVEN` |

Final post-remediation evidence:

| Evidence dimension | Result |
| --- | --- |
| Exact PersianGravity SHA installed | PASS — `e2629498eb406177f876e8c9ea3c7bb976730c0b` |
| Licensed package verification | PASS — 3/3 |
| Accepted runtime surfaces | PASS — 19/19 (Gravity Forms 6 / Gravity Flow 7 / GravityView 6) |
| Positive-admission provider proof | PASS — 18/18 |
| Gravity Flow Entry Detail sidebar | `NOT_APPLICABLE_ZERO_ADMISSION` — intentional zero-admission surface |
| RTL/BiDi presentation | PASS — 19/19 |
| Structured Scanner Form Builder remediation | PASS — functional browser proof after PR #25 |
| JavaScript/provider JSON boundary | PASS |
| Uncaught browser `pageerror` | 0 |
| Unresolved `BLOCKING_IN_SCOPE` findings | 0 |
| Internal artifact `SHA256SUMS` | PASS |

Authoritative run reference: GitHub Actions run `34888229939` (`https://github.com/rezahh107/PersianGravity/actions/runs/34888229939`). Final artifact: `wu008-final-revalidation-34888229939-1`. Artifact digest: `sha256:a0c781b463857ab428db8cbc10fa37849854fc59af4f33428100ca29a1939a45`. The artifact was independently downloaded and its internal `SHA256SUMS` verified. Remaining browser diagnostics were evidence-backed upstream/vendor or environment behavior; no unresolved project blocker remained.

Claim ceiling for this evidence remains strict:

- it does not claim all Gravity Forms content is Persian;
- that WU-008/WU-009 evidence by itself does not claim all Gravity Flow content is Persian;
- it does not claim all GravityView content is Persian;
- it does not claim ecosystem-wide Persian completion;
- identities outside the admitted sets remain outside this project's translation authority and continue through the documented fallback chain;
- package byte/version verification is proven, but vendor authenticity remains `NOT_PROVEN`.

Historical `NOT_PROVEN` / `NOT_EXECUTED` statements below are preserved as contemporaneous records of the work units in which they were written. They are not rewritten as though newer evidence existed at those earlier checkpoints; for the current accepted 19-surface licensed browser/runtime/RTL state, the WU-008/WU-009 record above is controlling.

WU-006 GravityView classified Content Admission v2 source evidence on 2026-09-14: exact GravityView 3.3.4 package SHA-256 `af5959fb6bf0cfcb4d07d14b1933cf9ea0a9d0f994b9991f27aed47edbcb9829` was reverified; the reviewed authority input was byte-verified before header-only GNU-gettext canonicalization; repository-native content validation reproduced all six surface fingerprints and the 461-identity aggregate; `composer i18n:build` and `composer i18n:check` passed deterministically; PHP syntax, `composer test`, `composer cs`, `composer compat`, Structured Scanner Node tests, runtime-integrity guards, zero-JS/no-JSON checks and protected-boundary diffs passed before the production commit. No real licensed GravityView browser/UI scenario was executed, so browser/runtime presentation remains `NOT_PROVEN`.

WU-007 cross-product integrated hardening evidence on 2026-09-14: no production runtime defect was found. The production manifest validates exactly 19 accepted records (Gravity Forms 6 / Gravity Flow 7 / GravityView 6) with deterministic unions 1759 / 732 / 461 and non-admitted counts 2448 / 366 / 2666. All three product script maps remain empty; `gk-query-filters` and `action-scheduler` remain unmanaged dependency domains. WordPress Core production-provider validation now exercises committed PHP/MO artifacts for all three products: admitted identities resolve from PersianGravity, representative non-admitted identities preserve upstream fallback in both PHP and MO formats and source-English fallback with upstream absent, six cross-domain contamination checks pass, and both excluded dependency domains remain unmanaged. The Core run passed 97 general localization checks plus 25 production-provider checks. A clean checkout ran `composer i18n:build` with zero tracked or untracked drift, followed by `composer i18n:check`; PHPUnit passed 130 tests / 1464 assertions on PHP 8.3 in that clean-build gate. Licensed WordPress/product browser surfaces and RTL presentation remain `NOT_PROVEN` here and belong to WU-008.

This file distinguishes source evidence from real WordPress/Gravity Forms browser evidence.

Status vocabulary:

- `SOURCE_AUTOMATED_PASS` — an automated source/unit/static check was actually executed and passed.
- `MANUAL_ADMIN_PASS` — a real WordPress admin scenario was executed and passed.
- `MANUAL_GF_PASS` — a real WordPress + Gravity Forms scenario was executed and passed.
- `NOT_EXECUTED` — the check was not run.
- `NOT_PROVEN` — available evidence is insufficient for the claimed behavior.

## Baseline

Initial `main` for the 4.2 work:

`b1a52c975988bf60f473d4b843de057ed5bd0c06`

Runtime plugin header / `PGR_VERSION` at that checkpoint: `4.1.0`.

Observed active-documentation drift at baseline:

- README current version: `4.0.0`.
- AGENTS current version: `4.0.0`.
- readme Stable tag: `4.0.0`.
- `languages/` contained no POT/PO/MO assets.

These observations do not rewrite historical 4.0/4.1 validation claims; they only establish the 4.2 starting state. Earlier detailed validation remains historical evidence in repository history.

> **Historical 2026-10-31 v1 record only:** The following findings and proposed snapshot-lock limitations predate the Registry v2 implementation subsequently merged through PR #106. Their original negative outcomes remain valid historical evidence; the current v2 protections and executed results are classified at the top of this document. Do not reinterpret the historical failure descriptions as v2 behavior.

### Bounded stale delete confirmation — selected snapshot-lock repair (2026-10-31)

- Confirmed earlier in authentic WU008 qualification: A=`alpha`/`Alpha` deleted, B recreated with identical ID/label but different parser/output, and original A nonce erroneously deleted B. Exact original Head `11e2c5974d37878ec6f2398aa99d5dc147629e11`; immutable evidence under `scanner-incarnation-evidence/` at commit `418a87077d3b72a739dbc40024e024e12e26d62d`.
- Repair: bind nonce action to ID plus SHA-256 canonical complete validated Registry profile snapshot; reject old POST if new Registry state differs. Fingerprint includes enabled and output display labels, not only executable parser data. No persistent identity or schema added.
- WU008 regression adds unchanged/missing/changed label/same-ID changed definition/enabled-only/output-label-only/fresh-B confirmation/identical-content recreation controls; the latter intentionally establishes a residual rather than falsely claiming protection.
- Final Head, CI, authentic runtime outcome and publication link are evidence-dependent and must not be asserted before the actual final run. The Registry read-to-delete interval is not an atomic compare-and-delete.

## Scanner Profile deletion decision — focused correction (2026-10-31)

- Expected user flow: custom profile Delete link uses GET to render a dedicated, translated confirmation with exact label, immutable LTR ID, mapping warning, Confirm delete and Cancel without deleting. Missing and built-in selections produce a non-destructive unavailable view; no competing Create action or browser dialog.
- POST checks: `manage_options`, nonce bound to the posted immutable profile ID, canonical ID, registry re-read, custom-only eligibility, and unchanged confirmed label before the existing registry deletion method. Destructive GET, wrong-ID nonce, stale label, missing/invalid nonce, built-in and replay must be refused.
- Automated checks introduced: `tests/ScannerProfileDeleteDecisionTest.php` (isolated PHP stubs) and `tests/real-integration/scanner-profile-delete-*.{php,mjs}` (genuine disposable WU008 licensed WordPress, Gravity Forms and Chromium). WU008 plans authentic fa_IR/en_US at 1280/390/320 px, 320 without JS, keyboard focus, cancellation, POST outcomes, actual `GFAPI::get_form()` mapping identity before/after and durable screenshots published only after independent evidence-gate success.
- **Evidence status at implementation:** Source reviewed and tests authored; authentic new runtime, browser screenshot and CI results require observation of the new PR run. Existing WU008 Overview and System Status checks are preserved. Human comprehension and screen reader behavior are not proved by automated assertions.

## 4.2 source changes

The 4.2 branch adds:

- bounded `PGR_Module_Registry` and `pgr_modules` state persistence;
- class-load and hook/field runtime gates;
- bounded safe-disable usage inspection;
- bilingual Overview module controls;
- module state in System Status;
- Scanner Profiles availability while Scanner runtime is disabled;
- local bilingual Help Catalog and native contextual help;
- `fa_IR` POT/PO/MO translation assets;
- module/usage/runtime/help/repository-consistency tests;
- active version metadata synchronized to 4.2.0.

## Historical 4.2 preparation evidence

### PHP syntax

Command category:

```sh
php -l <new-or-replaced-4.2-php-file>
```

Result: `SOURCE_AUTOMATED_PASS` for the new/replaced 4.2 PHP files prepared for the branch.

### MO structure

The generated `languages/persian-gravityforms-fa_IR.mo` was identified by the local `file` utility as a GNU message catalog.

Result: `SOURCE_AUTOMATED_PASS` for binary catalog structure only.

This does not prove WordPress locale loading.

## Repository CI

The existing workflow continues to run:

- shipped PHP syntax;
- WPCS/PHPCS;
- PHPCompatibility baseline;
- Structured Scanner pure-JavaScript tests;
- runtime-integrity guard;
- PHPUnit on PHP 8.2, 8.3, 8.4, and 8.5.

The new PHPUnit files are discovered through the existing test suite; no second CI system is introduced.

The original preparation record did not bind a CI run. Reconciliation evidence below supersedes that pending statement for the integrated source tree; exact resulting-head CI is recorded in PR #8 after execution.

## Translation generation

`composer i18n:pot`: `NOT_EXECUTED` in the preparation runtime because WP-CLI i18n tooling was unavailable there.

The shipped POT/PO/MO are therefore source assets that still require CI/reviewer verification against extracted source strings. Do not treat their presence as proof of complete translation coverage.

## Manual WordPress / Gravity Forms validation

No disposable real WordPress + licensed Gravity Forms environment was available during source preparation.

Therefore all of the following remain `NOT_EXECUTED` / `NOT_PROVEN` until performed:

1. Overview renders six bilingual capability cards.
2. Upgrade from 4.1.0 leaves all six modules enabled.
3. Disable an unused custom-field module and confirm its GF field disappears after reload.
4. Re-enable it and confirm field return.
5. Used custom-field module disable is blocked with affected-form count.
6. Form-level digit-normalization use blocks disable.
7. Currency `UNKNOWN` flow requires explicit second confirmation.
8. Scanner disable removes Scanner field/runtime assets while Scanner Profiles stays available.
9. Scanner re-enable restores field availability and keeps prior profile/mapping configuration.
10. System Status matches persisted module state.
11. `default_force_english` remains preserved across National ID disable/enable.
12. Help opens in Persian and English and language tabs work server-side.
13. Contextual Help appears on all PersianGravity screens.
14. `fa_IR` ordinary UI loads from the plugin text domain.
15. English locale renders English ordinary UI.
16. Technical IDs remain LTR.
17. PersianGravity admin assets do not load on unrelated wp-admin screens.
18. National ID enabled behavior remains functionally equivalent to pre-4.2.
19. Jalali enabled behavior remains functionally equivalent to pre-4.2.
20. Structured Scanner enabled behavior and parser/mapping/browser lifecycle remain equivalent to 4.1.

## Evidence ceiling

Source validation claims must be bound to the integrated tree and its exact resulting PR Head; an older branch run does not validate reconciliation.

Until real WordPress/GF checks are executed, browser/admin/GF behavior remains `NOT_PROVEN` even if source/unit tests pass.

## Historical validation record

The complete pre-4.2 validation record from baseline `b1a52c975988bf60f473d4b843de057ed5bd0c06` is preserved byte-for-byte as `docs/VALIDATION_HISTORY_4.1.md`. It remains historical evidence and is not promoted to proof of 4.2 behavior.

## PR #8 semantic reconciliation

Work unit: `WU-PR8-SEMANTIC-RECONCILIATION-01`. Normal merge of main `62ee8b2808640578bfdba0583342d29b7ef8a164` into PR #8 starting at `7aa31708c38deffd98cd99752a75fdf2297ee0cf`; both histories are preserved. Active identity remains **4.2.0**, with exactly six modules, the current module-state gates, bilingual admin/help and own-plugin GNU-gettext assets. Localization is immediate, load-free, cross-cutting infrastructure outside the module registry. No PR merge into main, tag or release is performed.

| Independent dimension | Status | Evidence / boundary |
| --- | --- | --- |
| RUNTIME_PROVIDER_STATUS | PARTIAL | Shared core implemented; empty production source scaffolds and no approved JS handles |
| PHP_PRECEDENCE_STATUS | AUTOMATED_PASS | Actual Core gettext/JIT/controller with synthetic provider and upstream catalogs, all three manifest domains |
| JS_PRECEDENCE_STATUS | CONTENT_COMPOSITION_PASS; PRODUCT_LIFECYCLE_NOT_PROVEN | Pure Jed composition/pass-through tests; no invented vendor handle is tested |
| DISCOVERY_STATUS | AUTOMATED_PASS | Provider-only JIT, upstream custom path retained, unmanaged/non-fa_IR pass-through |
| CATALOG_BUILD_STATUS | AUTOMATED_PASS_FOR_SCAFFOLDS_AND_SYNTHETIC_FIXTURES | Pinned PO/MO dependency, reproducible PHP/JSON, PO unchanged, no fake production output |
| TRANSLATION_CONTENT_COVERAGE | SOURCE_UNAVAILABLE_EMPTY_SCAFFOLD | Each product PO: 0 translated / 0 untranslated / 0 fuzzy; actual product totals and coverage unknown |
| VENDOR_SURFACE_DRIFT_STATUS | NOT_EXECUTED_PACKAGE_UNAVAILABLE | Internal metadata/artifact/manifest checks are separate from exact source verification |
| REAL_INTEGRATION_STATUS | NOT_PROVEN_REAL_INTEGRATION_ENVIRONMENT_UNAVAILABLE | No licensed WordPress + GF/Flow/View site/browser execution |

### Integrated validation execution

Executed on 2026-09-08 with PHP 8.3.6, Composer 2.8.12, Node and GNU gettext:

| Required local check | Result |
| --- | --- |
| `composer validate --strict` and locked `composer install` | PASS; dependency graph unchanged |
| GNU `msgfmt --check`, `msgcmp`, and exact generated/committed MO comparison | PASS; existing PO header warnings for missing revision date, translator and language team |
| Shipped PHP syntax, including `languages/` | PASS; 19 PHP files |
| `composer cs` | PASS; 19 shipped PHP files |
| `composer compat` | PASS; configured PHP 8.2+ baseline |
| Scanner JavaScript tests | PASS; 15 tests |
| `composer i18n:check` | PASS; dormant source, provenance and artifact state unchanged |
| Pinned WordPress 6.7.2 (`6abb46bec8b58abba32602738a785ba1c83f2a1c`) | PASS; 97 localization contract checks |
| Pinned WordPress 7.1 (`b998fef9238af183f9523b3df71618e6e57498b6`) | PASS; 97 localization contract checks |
| Combined `composer test` | PASS; 72 tests, 708 assertions |

The integrated suite preserves every current-main test and PR #8 localization test.
An additional bootstrap regression verifies resolver registration with all six module
states disabled and all optional vendors absent. The runtime-integrity test now covers
all admin PHP files and uninstall code as well as includes; the legacy hook ban remains.
The workflow contains the union of the own-catalog GNU-gettext gate and pinned Core/provider
checks, plus the existing quality gates and PHP 8.2/8.3/8.4/8.5 unit jobs.

The two Core checkouts are read-only dependencies. Their translation implementations run
with host/DB/cache services stubbed; no licensed product integration is implied. Exact
resulting-head GitHub Actions and ancestry evidence are recorded in PR #8 after execution.
A fresh independent review of that exact Head remains required before any owner merge decision.

## WU-PGR-GF-FLOW-REAL-SOURCE-ADMISSION-01

Required and observed base: `b35453e68a1e71063d8f4212bed4f62791ca856e`.

| Evidence | Gravity Forms | Gravity Flow |
| --- | --- | --- |
| Observed version | 3.1.1.1 | 3.1.0 |
| Package SHA-256 | `542f56ae0747f3661d1474996527298027db3fb8ed3e6469a6391aaabf61069b` | `ac0573b75831380417a21a455176e25eb746d718bbbd0bb70d6da6f48cba5404` |
| Vendor POT SHA-256 | `a4eb120ee9513552004400548c26a568612ace6accdf9fdcd60b8aa4b163bccf` | `09a66357bb86fa4b425c2905a6c3417b057da18a9d423d934aa4c544be306961` |
| Source status | `PACKAGE_INSPECTED_METADATA_ONLY` | `PACKAGE_INSPECTED_METADATA_ONLY` |
| Vendor authenticity | `NOT_PROVEN` | `NOT_PROVEN` |
| Source-backed / vendor keys | 4207 / 4208 | 1098 / 1098 |
| Missing from vendor POT | 0 | 0 |
| Vendor-POT-only stale | 1 | 0 |
| Context / plural differences | 0 / 0 | 0 / 0 |

GravityView 3.3.4 remains `PACKAGE_UNAVAILABLE` / `NOT_ADMITTED_PACKAGE_UNAVAILABLE`.

Static source extraction used a deterministic PHP tokenizer plus byte-level reconciliation for distributed JavaScript and plugin-header strings. Temporary WP-CLI 2.12.0 regeneration was attempted but not executed because the environment blocked the tool download; this is recorded as a tooling gap, not a passed check.

Gravity Forms source confirms `gravityforms`, its explicit `load_textdomain()` path, `load_plugin_textdomain()`, one native script-translation attachment, and multiple `wp_localize_script()` surfaces. Gravity Flow confirms `gravityflow`, parent/add-on translation lifecycle, no native `wp_set_script_translations()` call in the admitted target, and multiple PHP-localized classic-script surfaces. Script Modules are `NOT_PRESENT_IN_TARGET_SOURCE` for both.

The committed Surface Registry contains 13 source-backed surfaces: six Gravity Forms and seven Gravity Flow. GF message census: 4207 unique, 1759 classified, 2448 unclassified, 55 multi-surface. Flow: 1098 unique, 732 classified, 366 unclassified, 30 multi-surface. Classification is explicit source-path-rule driven with no hidden semantic fallback.

RTL/Bidi inspection is source-informed but visual execution remains `NOT_EXECUTED_ENVIRONMENT_UNAVAILABLE`; no production RTL patch is included. Terminology baseline contains 5 common provisional entries with both-product evidence, 2 Gravity Forms extensions, 3 Gravity Flow extensions, and 9 anti-glossary tokens; `Entry` is not hard-locked.

Metadata-only scope invariants are enforced by `tools/i18n/admission.php`, `tools/i18n/build.php`, `SourceAdmissionTest`, and `CatalogBuildTest`: production product translated `msgstr` = 0; product MO = absent; product `.l10n.php` = absent; product translation JSON = absent; active product JS handles = 0; production RTL patches = 0; vendor ZIP/source/full POT committed = 0; PGR version bump = none. `source_pot_sha256` remains null in metadata-only state because no full source POT is committed; the inspected POT identity is held in `vendor_pot_sha256`.

These were source-admission-phase invariants at that historical checkpoint; later bounded Content Admission v2 records supersede the zero-content state only for their explicitly admitted surfaces. They are not a claim that current Gravity Forms or Gravity Flow production content authority is zero.

The exact PR-head CI for this work unit is the completion authority for repository tests, existing pinned WordPress localization contracts, admission consistency, Surface Registry validation, glossary evidence, and runtime integrity. A green static/source CI run still does not prove licensed browser/runtime RTL behavior.

## WU-005 — Gravity Flow Status bounded content admission

Required base: `main@8c8a7642fa8362775bc0730c6db3e00dede3eb3a`.

This Work Unit changes only Gravity Flow translation-content authority. Source admission remains separately pinned. Production revision-2 authority must contain exactly Inbox plus Status, with no third content record. The Status path rule is exactly `includes/pages/class-status.php`.

Deterministic preparation and independent reproduction establish these locked values before exact-final-Head CI:

| Evidence | Value |
| --- | --- |
| Reviewed Gravity Flow PO | `c1dbd59c8364b5fbe9e0b3aaad4c20363642d80a8b7869592993c127cb7c84d9` |
| Source census | `1098` |
| Inbox admitted count | `255` |
| Inbox keyset | `446d961de3a5572fb8ff7ebce8a24ce3ed7d7372efcce7022967d319a20a147a` |
| Inbox path fingerprint | `6e0459570b6b10dab7385cb712d00b7b80d1550c0d3f4f2d8c80f81d2a38aa09` |
| Inbox translation fingerprint | `6fda7b2d1c75a2441eb6f0fc2447cc39af76312283f08a57819f1cc4998ffa1f` |
| Status admitted count | `43` |
| Status keyset | `08f03c79014c427b13d0f8cb37fd2f3d873b7f60b63db9bb7bc06e1f0640ba6d` |
| Status path fingerprint | `0fc86212261393e443a9c07954fb7286204ae5f33b25ee13e8b7a8dad23603ed` |
| Status translation fingerprint | `32ff81b876f917c75741c137b2b3513d740159b386613a13fb12db6600244aa7` |
| Inbox/Status identical overlap | `10` |
| Aggregate admitted unique count | `288` |
| Aggregate keyset | `58167ac415f0367a5a64dc098273b81bdca07a38641deaf75fd29ff4be42f363` |
| Aggregate translation fingerprint | `00c79c563019f01f68e0c03c9671e3587779cd6757fb830c53d1c2da4ecb4139` |
| Aggregate PO | `bc52c11763b536e44e977a1417d9096a1e3086f016b0a31206291340f411b757` |
| Generated MO | `8f00043eae653e1993eb7d07d3dd1c6ad832348499b0bd59aa932b03bafbe640` |
| Generated `.l10n.php` | `7d3f2231831377e3a75d2e745a43553f5535fdabd85d68fbda6d360d93614e44` |

The aggregate admitted count `288` is intentionally reported separately from the full Gravity Flow source census `1098`; no full-product coverage claim is implied. Gravity Flow native JS handles remain zero and no Gravity Flow translation JSON is generated. Provider-first/upstream-fallback semantics are unchanged.

`GravityFlowInboxContentAdmissionTest`, `GravityFlowStatusContentAdmissionTest`, the generic revision-2 content-admission regression suite, `composer i18n:check`, the PHP 8.2–8.5 CI matrix, and pinned WordPress Core localization contracts are the automated completion gates. Exact PASS/FAIL claims belong to the final PR Head only. Real WordPress + licensed Gravity Flow browser/UI validation remains `NOT_EXECUTED` unless separately evidenced.

## WU-007 / PR #15 Gravity Forms frontend bounded content

Gravity Forms production Content Admission v2 authority is exactly one record:

`gravityforms::frontend_runtime::shortcode:gravityform`

The registered source-path rule is exactly `form_display.php`; the admitted set remains 41 canonical identities from the independently admitted 4207-message source census. The keyset remains `827255f0e88f86eac6f25217e801100fa8597a2ea28ab98236cb87cd9aa45ecb` and the source-path fingerprint remains `5ced80516bff2df13f4c8e4a3fd46446548d90fa6ea4beec9b31f1ada7b0d177`.

The WU-003 reviewed full Persian baseline SHA-256 `2c7960c895216da61ff7d6b8f6a248c2ac130fdf7927efc5c3d09c5e58bc79b1` remains historical reviewed-input provenance. PR #15 applies exactly seven locked semantic corrections to the admitted sparse provider source; the final corrected translations are therefore not claimed to be a byte-for-byte untouched subset of WU-003. No msgid/context/plural/surface expansion is authorized.

The repaired sparse and aggregate PO SHA-256 is `ba4337ab4a7df342c59aec346464e67065ea48a7fa4045aa161b7f0162d9cf5a`; its translation-content fingerprint is `1fc2c6ceb203c48d757d53a0892b11b417ad6c956350e3414b9588cf80afb3b6`. `GravityFormsFrontendContentAdmissionTest` mechanically binds all seven exact English=>Persian mappings while retaining the 41-identity/keyset/path contract and non-admitted fallback check.

Gravity Flow regression tests are product-scoped: the global manifest may contain the Gravity Forms record, while the Gravity Flow production subset must remain exactly Inbox plus Status. A third Gravity Flow production record fails that exact-set assertion. Dedicated Status fixtures filter to Gravity Flow records before validation so removing Status restores Inbox-only authority without unrelated Gravity Forms fixture files. The generic content validator and its fail-closed test coverage are unchanged.

Gravity Forms runtime script handles remain empty and no Gravity Forms translation JSON is generated. `composer i18n:build` remains the sole deliberate generation path for `.mo`, `.l10n.php` and generated `metadata.json`; `composer i18n:check` is the deterministic non-mutating drift gate. Exact build/check/CI results are bound to the resulting PR state and must not be inferred from object existence alone.

Real licensed WordPress + Gravity Forms browser/integration validation remains `NOT_PROVEN` unless separately executed and recorded. This bounded admission is not full-product Gravity Forms localization.

## WU-006 — GravityView first bounded frontend content admission

Required base: `main@1a7108eea20ddd1d84680cc64e73e4c824f08811`.

GravityView production Content Admission v2 authority now contains exactly one record:

`gravityview::frontend_runtime::shortcode:gravityview`

The registered source-path rule is exactly `src/Shortcode/GravityViewShortcode.php`. The admitted set is exactly the two WU-004 source-proven canonical identities `3fe848f1b629acdcb7bfd703d8a9787cf579eabb1fc3db0c1ba7bae368ed86de` and `8d69b8871a337eb30ca4da453d62b8fbae894f7859cbdae3129485f8ded2588c`, from the separately admitted `gk-gravityview` source census of 3127 canonical identities.

The exact reviewed translation authority is final WU-002 baseline SHA-256 `2f57d0e1878801f30f6f9c1c8d354c68a739e8364cea063cdb7a56a8f81a2fca`. The full baseline contains 3281 reviewed canonical identities; only the two identities with exact target-surface source evidence are admitted here. Their Persian translations are copied unchanged from that baseline.

Deterministically derived fingerprints for the bounded record/aggregate are:

| Evidence | Value |
| --- | --- |
| Admitted count | `2` |
| Admitted keyset | `061ddb2324a950ef0e64f9c252cec438403031c7a07a5c235dee5e71594729db` |
| Surface-path fingerprint | `881e5750f77fbd1fedb4677d2e0775488ee9ac19ee42679e46ab6c045fe2668c` |
| Translation-content fingerprint | `293073a2b4d1a49b8c5becb59fe1f00f5c83e5b578b8b27de57749792368d13d` |
| Sparse / aggregate PO | `3232e2363aeebab7b83af786b2dfd17a2748b4918561e5123bd9cde900387fb4` |
| Generated MO | `9ba47e194420791882ceef7e183e65f441e185933a8c5fccfdfa7304b0baeeb7` |
| Generated `.l10n.php` | `f6896f38496a97074f079c173683f63f1160dbf5bfb381a319d8f2c283e7de37` |

The exact source package contains no vendor POT. The content validator therefore permits `vendor_pot_sha256=null` only as a representable value; the record still must bind exactly to the already-validated source-admission record. Products with a vendor POT continue to require their exact 64-hex POT hash, and existing hash-drift regression coverage remains in force.

`gk-query-filters` remains a separate bounded dependency/domain and is not merged into `gk-gravityview` or runtime-activated. The GravityView product script map remains empty, zero native JS translation handles are activated, and no GravityView translation JSON is generated. Non-admitted GravityView identities remain absent from the sparse provider and therefore preserve the existing upstream/vendor/TranslationsPress fallback, then source English.

`GravityViewContentAdmissionTest`, the generic Content Admission v2 suite, `CatalogBuildTest`, `composer i18n:check`, the PHP 8.2–8.5 test matrix, code style/compatibility checks, and pinned WordPress localization contracts are the automated repository evidence classes for the exact PR Head. Exact PASS/FAIL claims are recorded only after those checks execute on that Head.

Real WordPress + licensed GravityView browser/UI validation remains `NOT_RUN` / `NOT_PROVEN`. This Work Unit establishes bounded `CONTENT_ADMITTED_PARTIAL` evidence only; it does not establish full GravityView translation coverage, product completion, ecosystem completion, or Work Unit/project closure.

## G-010 / WU-02 — Compatibility Diagnostics Foundation

Scope: reporting/governance infrastructure only. The change adds the bounded Gravity Flow diagnostics catalog/recorder/latest reporting snapshot and reuses the existing System Status page. Current Flow adapter eligibility, exact-version/source/caller-chain gates, package authority and presentation behavior are intentionally unchanged.

Executed pre-PR implementation evidence:

- source Head `3eba01fe31046b98b0108a1ffd213cd0d07cb0d4`;
- CI run `36272863126` — SUCCESS;
- quality job — SUCCESS, including shipped-PHP syntax, WordPress Coding Standards, PHPCompatibility, JavaScript tests, pinned WordPress Core localization contracts, provider integrity/drift and runtime-integrity guard;
- PHPUnit jobs on PHP 8.2, 8.3, 8.4 and 8.5 — SUCCESS, including diagnostics governance, System Status reporting, persistence fail-closed behavior, WU-01 package-authority protection and existing adapter guard assertions.

At this pre-PR checkpoint, PR-triggered Artifact Install Smoke, G006 Gravity Forms Runtime, G008 Jalali Presentation Runtime and WU008 Licensed Real Integration are **NOT EXECUTED for WU-02**. They must be evaluated on the final PR Head if path filters trigger them. Green unit/CI evidence does not itself prove authentic licensed-host/browser behavior.

## G008/WU008 PHP qualification runtime-policy correction — 2026-10-24

The earlier statement that PHP `8.2.34` was the *exact historical qualification runtime* remains true of those earlier runs; it is not an Owner-mandated minimum PHP patch. The current product contract is PHP `>=8.2` (Composer/repository policy), while these licensed CI lanes intentionally qualify against only stable PHP `8.2.x`. Both now use the same pinned `setup-php` action with `php-version: '8.2'` and `update: true`, then run `tools/ci/check-php82-runtime.php` to reject a wrong PHP major/minor or prerelease visibly. `tests/CiPhp82RuntimePolicyTest.php` probes the lower boundary (`8.2.0`), historical patches (`8.2.33/34`), the observed `8.2.35`, the upper boundary (`8.3.0`) and prereleases. Version-policy acceptance does not qualify the semantics of an untested PHP patch; an authentic exact-Head WordPress/licensed-package/browser run must independently pass, and its observed PHP patch is logged. The WU008 manifest also retains `php_version`. Historical evidence was not rewritten; no vendor package or product runtime adapter changed. Success/failure of the corrected G008 and WU008 runs must be judged from their actual exact-Head workflow results, not from this text.

## System Status diagnostics table responsive containment (PR #97, verification-only)

**Baseline:** merged main `c88a046564e9d5c1c129fc850da0404173fd41b2`.
Authentic WU008 browser evidence [commit `9cadb449...`](https://github.com/rezahh107/PersianGravity/blob/9cadb44938566eb3719484abe6a46a137e6b5d0c/admin-ui-evidence/CONTACT_SHEET.md) identified the uncontained five-column `widefat striped` diagnostics table as the document-level overflow: fa_IR document width **520px**, en_US **522px** at both 390px and 320px. The actual table extends left in RTL and right in LTR. Desktop 1280px has no recorded document overflow.

**Bounded fix:** a labelled `role=region` / `tabindex=0` wrapper with `overflow-x:auto` and a 760px table minimum width; explicit `:focus-visible` outline. Five semantic columns, actual report values, reporting-only logic and module/permission behavior unchanged. This is not global document overflow suppression or a mobile card rewrite.

**Qualified evidence method:** `tests/real-integration/system-status-responsive-browser.mjs` runs *inside licensed authenticated WU008* in 12 combinations (fa_IR/en_US × normal/disabled × 1280/390/320). It must verify document width <= viewport, the table's 5 column headers and all 5 data cells per row, last column reachable by internal scrolling, keyboard focus/arrow scrolling, pointer-wheel and Chromium touch scrolling at mobile widths, representative long identifiers/status reasons in disposable browser DOM, and one negative per 320px combination that temporarily removes containment and detects document overflow. `system-status-scroll-summary.mjs` creates the linked before/after and measurement report. Existing WU008 67-file evidence and licensed vendor privacy boundaries are preserved; separate extra evidence is fail-closed validated and attached to the exact run's content-addressed publication.

**Do not infer product acceptance** from code inspection or this plan. Actual exact-Head CI, browser outcomes, per-case measurements, new evidence branch and Owner visual review must be reported individually. Screen-reader behavior and untested host configurations remain NOT_PROVEN.

## PR #98 — consequential module disable decision (exact-Head verification)

Source baseline: `4a63c00860543e388f642ff0bd4b25d92f345de5`. The change is scoped to a top-level bilingual UNKNOWN decision panel, native POST/Cancel actions, a five-minute user/module-bound one-time intent ticket, and source-only regression evidence; no production field/adapter/business-rule change. Original WU008 [visual baseline](https://github.com/rezahh107/PersianGravity/blob/9cadb44938566eb3719484abe6a46a137e6b5d0c/admin-ui-evidence/CONTACT_SHEET.md) shows the first warning and distant repeated second-stage form; it does **not** measure user error rates.

Automated verification: `tests/ModuleUsageTest.php` covers authoritative USED / UNUSED / UNKNOWN, forged confirmed POST, ticket consumption, fake GET, mismatch, expired/missing transient, cancellation and normal Overview. `tests/real-integration/module-disable-decision-browser.mjs` exercises authenticated WU008 in both user locales and 1280/390/320px, with legitimate and forged query/POST, invalid nonce, unauthenticated request, clear Cancel, real confirmation, genuine GF USED fixture, direct UNUSED, keyboard focus and layout. The disposable GF form and changed module states must be restored by the CI trap. The existing native WU008 67-file and System Status evidence remain required; new decision screenshots/JSONs are separately fail-closed validated and published by Commit SHA.

**Verification must cite actual exact-Head CI/WU008 outcomes and a read-back evidence branch; source code or planned tests are not runtime PASS.** Human visual acceptance, independent screen-reader audit and untested browsers/production hosts remain NOT_PROVEN until separately exercised.


## Overview module inventory UI (merged PR #99) — historical verification contract

Source baseline: merged `main` at `54580d22966760e9a7e40ba9881724337aafdb4c`. The bounded UI change replaces the Overview-only equal-weight card grid with aligned bilingual inventory rows; PR #98's top-level decision and server semantics remain unchanged. The focused PHPUnit assertions check the row/list rendering and removal of the UNKNOWN target action. The authenticated licensed `module-disable-decision-browser.mjs` now probes both user locales at CSS widths 1280, 782, 768, 390 and 320, checking bilingual row content, native toggle/Help association, correct ID/status/action mapping, all-seven identity accounting during UNKNOWN, no document overflow, and actual all-enabled/default states. A 320px long-content mutation tests wrapping; separate negative DOM mutations remove an action or duplicate the decision and must be detected. Original USED/UNUSED/UNKNOWN, Cancel, stale GET, invalid nonce, and real confirmed POST checks remain in the same suite. Evidence publication is fail-closed against an exact-Head manifest and linked screenshots.

At that historical design checkpoint these were **planned gates**, not success claims. PR #99 subsequently merged at `be5c2d8f812b2dc404c3555782e8c87bd71c0972`. Record observed CI, licensed WP/browser runs, evidence publication, and any failures against the final PR SHA. Historical before captures: [WU008 exact evidence](https://github.com/rezahh107/PersianGravity/blob/f5e353a412dca501ecb078db3ffa4490a3d1ff59/module-disable-evidence/README.md). This implementation does not prove human comprehension, screen-reader behavior or Owner visual acceptance.
