# G-008 — System-date expansion and bounded Gravity Flow Inbox/Status/Entry Detail/Timeline admission

## Stable conversion/consumer contract

The expansion rule remains **one conversion authority, many bounded presentation adapters**.

`PGR_Gregorian_Jalali_Converter` and the typed `PGR_Jalali_Presentation` facade remain the only conversion authority. `format_datetime()` accepts an authoritative `DateTimeInterface` whose source timezone semantics have already been established; `format_date()` accepts an explicitly Gregorian civil date. Both retain the validated product range `1800-01-01..2124-03-19` and the null/native-fallback contract.

A consumer must never pass an arbitrary display string or a `pgr_jalali_date` value into Gregorian conversion. `pgr_jalali_date` is already Jalali-domain data and remains independent.

`jalali_presentation` remains opt-in. When it is disabled, its runtime presentation classes and hooks are not active. If host identity, raw source, parsing, validated range, facade availability or conversion is unsafe, the host's native display value is returned unchanged.

## Source-backed surface registry

`tools/jalali/g008-system-date-surfaces.json` is the repository-owned development/qualification registry. It is not loaded as a second runtime calendar registry.

Each surface records exact product/version/package authority, raw source/domain/timezone, the presentation seam, operational dependencies, native fallback, independent discovery/support states, admitted adapter identity, evidence provenance and fail-closed drift behavior.

`SOURCE_PROVEN` remains discovery evidence only. `RUNTIME_PROVEN + ADMITTED_VERIFIED` requires exact source semantics plus authentic exact-package runtime/browser evidence for the admitted baseline. A capability-local runtime compatibility contract may be version-equality-independent only after separate evidence-backed migration; that does not qualify a real newer package.

## Existing Gravity Forms V1 remains the regression reference

Gravity Forms 3.1.1.1 Entries List `date_created` remains admitted. Its adapter reads the raw UTC Entry property, never the formatted display string, and changes only `gform_entries_field_value`. Storage, API, query, sort and filter semantics remain native.

The existing G-008 V1 runtime workflow remains a mandatory regression lane for later expansion batches.

## Gravity Flow 3.1.0 Inbox — admitted surfaces

The currently admitted Gravity Flow Inbox system-date presentations are exactly:

- `gravityflow.inbox.date-created`
- `gravityflow.inbox.last-updated`
- `gravityflow.inbox.due-date`

The authentic qualification authority remains Gravity Flow `3.1.0` package SHA-256 `ac0573b75831380417a21a455176e25eb746d718bbbd0bb70d6da6f48cba5404`. WU-03 migrated these direct Inbox adapters so a syntactically valid version-string difference alone is no longer a production runtime veto when their stronger capability-local contract remains intact; this does not qualify any real later Gravity Flow package.

The production adapter is `PGR_Gravity_Flow_Inbox_Jalali_Presentation_Adapter`. It hooks only `gravityflow_inbox_field_value` and recognizes only these human-readable display identities:

- `date_created_human_readable`
- `last_updated_human_readable`
- `due_date_human_readable`

It never modifies raw `date_created`, raw `last_updated`, or raw `due_date`; the qualified Inbox adapter only observes raw `due_date` at the existing presentation filter long enough to bind its already-computed epoch/0 to the same form+entry for the immediately following display callback. Status output is handled only by its separately admitted adapter; Entry Detail, Timeline/history, Print and arbitrary date-looking strings remain outside this Inbox seam.

### `date_created` source and timezone contract

The exact Gravity Flow 3.1.0 Inbox task model derives:

- `date_created_human_readable` from the Entry's `date_created` string;
- raw AG Grid `date_created` separately from that same source for comparison/sorting/filtering.

Gravity Forms 3.1.1.1 defines Entry `date_created` as `Y-m-d H:i:s` UTC. The adapter therefore strict-parses only the authoritative Entry property in explicit `UTC`, then delegates timezone localization and Jalali formatting to `PGR_Jalali_Presentation::format_datetime()`.

It never reparses the native human-readable cell string.

### `last_updated` source and timezone contract

Gravity Flow owns `workflow_timestamp` as numeric Entry meta. Its update callback produces Unix epoch timestamps and the Inbox task model uses the integer `workflow_timestamp` directly as raw AG Grid `last_updated` compare data.

The human-readable `last_updated` is derived separately from that epoch. In the qualified WordPress runtime, PHP's default timezone is explicitly proven to remain `UTC` for Gravity Flow's native `date()` intermediate; Gravity Forms formatting then applies the WordPress site timezone.

The PersianGravity adapter avoids the intermediate string entirely: it constructs an instant directly from the authoritative Unix epoch and passes it to `PGR_Jalali_Presentation::format_datetime()`. The native `-` sentinel is preserved unchanged.

### `due_date` source, deadline and timezone contract

The exact Gravity Flow 3.1.0 current step owns the due-date authority through `get_due_date_timestamp()`. Its documented result is a UTC timestamp. The Inbox task model uses that same result in two separate channels:

- raw `due_date` is the Unix epoch value used by AG Grid as a `date` compare value;
- `due_date_human_readable` is formatted separately from the same epoch for display.

When the current step has no due date, the authentic Inbox contract is raw `due_date = 0` and `due_date_human_readable = '-'`. The adapter preserves that sentinel exactly.

The same current-step `get_due_date_timestamp()` drives `is_overdue()`, which compares the due epoch with `time()`. Inbox overdue highlighting is then based on `is_overdue()` plus the host-owned highlight setting. Gravity Flow can derive a due timestamp from configured date, date-field or delay timing; exact-package source qualification binds those modes as well: date/date-field civil values are converted to GMT before epoch conversion, date-field offsets are applied to the epoch, and delay mode starts from the step-scoped `workflow_step_<step_id>_timestamp` before adding the configured unit offset.

Scheduling remains a distinct host-owned channel. Exact Gravity Flow source proves step start gating calls `validate_schedule()`, which reads `get_schedule_timestamp()` using the `schedule` namespace and the separate `gravityflow_step_schedule_timestamp` filter; the schedule getter does not call the due getter and the due getter does not call the schedule getter.

Exact Gravity Flow 3.1.0 source qualification proves `get_columns()` inserts raw `due_date` before `due_date_human_readable`, `get_data_for_row()` iterates those columns in order, and `get_column_value()` sends both results through `gravityflow_inbox_field_value`. The adapter captures only the already-computed raw integer epoch/0 under the current form+entry key, returns it unchanged, then consumes that one-shot authority for `due_date_human_readable`. It never re-runs `get_due_date_timestamp()`, parses the localized display string, writes due state, hooks/bypasses `gravityflow_step_due_date_timestamp`, changes scheduling/deadline calculation, or substitutes Jalali text for the raw compare value. Missing, malformed, mismatched or out-of-order capture returns native display unchanged.

## Exact runtime/browser qualification

The existing current-Head WU008 WordPress/Playwright lab is reused; no second integration lab exists.

The lane installs and hash-verifies the exact Gravity Flow 3.1.0 package, the exact current PersianGravity production ZIP, Gravity Forms 3.1.1.1 and GravityView 3.3.4. It creates an authentic Gravity Flow approval workflow and three deterministic pending Inbox entries assigned to the authenticated test user.

The site timezone is set to `Asia/Tehran` while PHP/WordPress default timezone is asserted as `UTC`. The Inbox fixture includes an overdue due date whose UTC instant crosses into the next Tehran civil day, a future due date and a no-due-date current step. A test-only MU plugin uses Gravity Flow's supported `gravityflow_step_due_date_timestamp` filter to pin the two due epochs and count every operational-filter execution in each browser request. If that filter is re-entered while `gravityflow_inbox_field_value` is active, the probe deliberately returns a different timestamp; this falsifies any adapter that performs an extra operational getter call. Production PersianGravity never registers that hook. The overdue and future epochs are separated by years, so the native host `time()` comparison is not near a boundary during qualification.

With `jalali_presentation` enabled, the browser must observe the exact Jalali values generated through the admitted adapter. With the module disabled, the browser must observe the exact Gravity Flow native values generated by the same exact vendor runtime. The no-due-date row must remain `-` in both modes.

Primary machine-readable evidence is emitted as:

- `g008-flow-inbox-fixture-baseline.json`
- `g008-flow-inbox-state-enabled.json`
- `g008-flow-inbox-browser-enabled.json`
- `g008-flow-inbox-state-disabled.json`
- `g008-flow-inbox-browser-disabled.json`
- `g008-flow-inbox-admission.json`

Screenshots are supplemental only.

## Operational non-interference

The admission gate compares enabled and disabled runs and fails if presentation changes any operational state covered by the fixture.

The exact runtime proves equality of:

- stored Entry `date_created` values;
- `workflow_timestamp` values;
- workflow step and final-status metadata;
- assignees;
- authoritative current-step due-date epoch and due-date enabled state;
- step-scoped workflow timestamp used by delay-mode due calculation;
- due-date type, delay offset/unit and `supports_due_date()` state;
- overdue classification and due-date highlight configuration;
- scheduled flag and schedule timestamp state;
- authentic Inbox query IDs and count;
- AG Grid raw `date_created` / `last_updated` / `due_date` compare values;
- visible ascending/descending sort behavior for all three admitted Inbox columns;
- quick-filter behavior using the exact raw `due_date` compare value.

The display and raw channels are distinct in the exact host source: each admitted column has a raw `field` and a separate `displayKey`. The adapter is invoked only for the human-readable display identity, so no query, workflow, assignment, storage, deadline, overdue, step-timing, scheduling, compare, sort or filter value is replaced by Jalali text.

## Fail-closed host/version behavior

The direct Inbox runtime gate requires canonical `gravityflow/gravityflow.php` identity, a bounded syntactically valid Flow version observation and its admitted field/source/request-local provenance contract. Version equality with localization `target_version` is not the activation oracle for these WU-03-migrated direct capabilities; malformed identity/version shape or actual callback/data/context drift returns native output. Exact package/source identity remains qualification evidence in CI.

For `due_date`, native output is retained when the qualified host/seam is unavailable, the preceding raw value was not captured for the same form+entry, the raw representation is not the qualified integer epoch/0 shape, call ordering is not the admitted ordering, raw `0` represents no due date, the instant is outside the validated range, or facade/timezone conversion fails. Unit coverage also proves one-shot consumption and cross-row isolation, while existing date-created/last-updated malformed/missing/range fallbacks remain intact. The WU008 registry/evidence reconciliation binds committed runtime-admitted Flow Inbox claims to `g008-flow-inbox-admission.json`, exact current-Head/package identity, and enabled-vs-disabled operational-filter invocation parity.

## Gravity Flow 3.1.0 Status table — admitted surfaces

The Status-table admissions remain exactly:

- `gravityflow.status.date-created`
- `gravityflow.status.workflow-timestamp`

The production adapter is `PGR_Gravity_Flow_Status_Jalali_Presentation_Adapter`. It does not infer table-vs-export authority from an intermediate `gravityflow_status_args` snapshot. Exact Gravity Flow 3.1.0 takes the final render branch only after all `gravityflow_status_args` callbacks complete. On the table branch, each admitted column then calls `gravityflow_entry_url_status_table` immediately before `gravityflow_field_value_status_table`; PersianGravity uses that table-only seam to issue a one-shot token bound to the same form/entry and consumes it at the value filter. `gravityflow_status_args` is retained only to clear stale proof at render start. Missing proof or unfamiliar/direct value-filter context stays native.

The exact 3.1.0 Status source proves `date_created` is the Gravity Forms Entry UTC `Y-m-d H:i:s` source. The browser column formats that raw Entry property before the value filter, while Status sorting, query construction, and start/end filtering continue to use the raw `date_created` field. PersianGravity ignores the formatted display string, strict-parses the raw Entry value in UTC, and delegates site-time localization and Jalali formatting to `PGR_Jalali_Presentation`.

The exact 3.1.0 Status source also proves `workflow_timestamp` is numeric Gravity Flow Entry meta containing a Unix epoch instant. The native Status formatter receives that numeric source; in the qualified runtime PHP's default timezone is UTC before Gravity Forms localizes display to the WordPress site timezone. PersianGravity constructs the instant directly from the raw epoch and delegates site-time localization to the shared facade.

Exact-package source also proves the Status CSV exporter invokes `gravityflow_field_value_status_table` directly but never calls `gravityflow_entry_url_status_table`. This post-branch proof boundary therefore distinguishes the actual table path from export without depending on filter priority or an intermediate format snapshot. Authentic WU008 evidence shows ordinary CSV remains native/raw and adds adversarial `PHP_INT_MAX` late mutators in both directions: `table → csv` remains completely native, while `csv → table` reaches the admitted Jalali table presentation when the module and all other gates pass.

The shared WU008 fixture runs with WordPress site timezone `Asia/Tehran` and PHP default timezone `UTC`. Authentic browser evidence proves exact Jalali presentation for all three deterministic entries when enabled, exact native Gravity Flow presentation when disabled, and a local civil-day boundary case where Status filtering for `2026-03-21` returns only the entry created at `2026-03-20 22:15:00` UTC.

Operational evidence additionally proves enabled/disabled equality for DB, GFAPI and REST values, workflow step/final status and assignees, Status query IDs/count, ascending/descending sorting on both target raw keys, Status start/end filtering, and ordinary CSV output. Module-disabled late `csv → table` also remains native. The admission artifact is `g008-flow-status-admission.json`.

## Exact Gravity Flow 3.1.0 adversarial requalification

The adversarial review reopened the Entry Detail workflow-info date family and separated schedule, Timeline and Print instead of preserving the earlier blanket residual conclusion. Exact authority remains Gravity Flow `3.1.0`, package SHA-256 `ac0573b75831380417a21a455176e25eb746d718bbbd0bb70d6da6f48cba5404`.

- Entry Detail workflow-info Submitted / Last Updated / Due / Expiration are now `ADMITTED_VERIFIED`. Exact source proves `gravityflow_date_format_entry_detail` supplies the shared date format for all four values, Flow delegates to `Gravity_Flow_Common::format_date()`, Gravity Forms delegates to `GFCommon::format_date()`, and WordPress `date_i18n` exposes the downstream presentation callback. The qualified production adapter returns a unique escaped marker plus the native GF date format only after canonical host identity and exact equality with the existing repository-owned Flow `target_version`; it then acts only on that request-local exact marker at `date_i18n`. WordPress supplies a localized timestamp-plus-offset on this path; the adapter reads its UTC components with `gmdate()` as the already-local Gregorian civil date, avoiding a second timezone conversion, converts only the date through `PGR_Jalali_Presentation::format_date()`, and preserves native time text.
- The composed mechanism was qualified at Tehran local-midnight boundaries with distinct due and expiration timestamps, enabled/disabled modes, exact-version and forced version-drift states, out-of-range and forced conversion-failure fallback, repeated rendering, unrelated WordPress `date_i18n()` and Gravity Forms formatting, DB/GFAPI/REST equality, workflow/deadline/overdue/expiration state, CSV/export isolation, equal operational getter counts, and zero nested presentation re-entry. Every fallback strips the marker and reproduces native output. Because the format hook scopes all four workflow-info dates, all four were independently qualified rather than silently widening due/expiration support.
- Status `due_date` remains `FINAL_NO_ADMISSION` for exact 3.1.0: `column_due_date()` directly calls the operational `get_due_date_timestamp()`, formats and echoes it without the admitted table-only value/proof seam. CSV/export is a separate branch and the due timestamp filter is operational and also feeds overdue classification.
- Entry Detail Scheduled is a separate `FINAL_NO_ADMISSION` surface. Authentic explicit `date`, `date_field`, delay-relative and empty `date_field` branches prove the host-owned type-specific display and equal enabled/disabled operational getter behavior. `display_queued_step_details()` reads `get_schedule_timestamp()` and directly prints the Scheduled value; no supported downstream value-only presentation hook exists. Delay scheduling uses the step-scoped `workflow_step_<step_id>_timestamp` authority, not generic `workflow_timestamp`.
- Timeline/history is `RUNTIME_PROVEN + ADMITTED_VERIFIED` with authentic exact Flow `3.1.0` / GF `3.1.1.1` qualification through `PGR_Gravity_Flow_Timeline_Jalali_Presentation_Adapter`. WU-04 moves production runtime activation from exact version/hash proxies to the actual behavior they were protecting: canonical Flow identity, bounded Flow/GF version observations as provenance, the nearest complete contiguous admitted renderer chains, exact host argument vectors, stable note/notes/Entry/form/event identity, strict raw UTC `date_created`, independently derived site-local timestamp semantics, exact integer + `$gmt === true` behavior, and request-local one-shot marker ownership with replay/staleness/re-entrancy isolation. Exact package/source fingerprints remain CI qualification evidence.
- Timeline time-digit presentation remains a separate bounded concern inside the same Timeline adapter. It captures only the authentic Timeline row's host `get_default_time_format()` lookup and shapes ASCII digits only after the matching row's Jalali calendar admission succeeds and the matching time `date_i18n()` call preserves the same note/notes/Entry/form/ordering/timestamp contract. It does not parse the time, calculate a new timestamp, change timezone handling, or touch note/event bodies. Existing Persian digits are unchanged; unsupported locale/source/caller/data/context states remain native.
- Authentic multi-note browser evidence maps each fixture event to exactly one row-local header/body pair. Enabled Persian headers must contain Persian time glyphs at the `11:59`/`12:01` boundaries while the disabled and English controls remain ASCII. The body vector stays byte/text-equivalent between Persian enabled and disabled modes, row IDs/order and duplicate-timestamp identities remain stable, date-looking user text is untouched, and Timeline DOM attributes are unchanged. Marker-leak checks remain hard gates.
- Print owns no independent date formatter, calendar adapter, runtime source hash gate or time-digit engine. `gravityflow.print` inherits only when `Gravity_Flow_Print_Entries::render()` actually encloses the same live admitted `Gravity_Flow_Entry_Detail::timeline()` invocation. The nearest Timeline invocation owns attribution so a nested/re-entrant Timeline cannot borrow an outer Print owner. If a future Print path no longer traverses Timeline, ordinary Timeline remains independently eligible and Print remains native/unclaimed until separately qualified.

`g008-timeline-print-qualification.json` remains the dedicated authoritative exact-package runtime artifact for the admitted Timeline and inherited Print presentation. WU-04 synthetic version/source-drift tests are compatibility-architecture evidence only and do not replace that exact Flow 3.1.0 browser/runtime qualification or qualify a real newer package. `g008-flow-residual-no-admission.json` is authoritative only for the genuinely residual `gravityflow.status.due-date` and `gravityflow.entry-detail.schedule` no-admission claims. A final no-admission record is an evidence-qualified disposition for the exact 3.1.0 surface, not a claim of permanent impossibility: discovery of a new supported bounded seam even in the same exact package requires fresh qualification. Workflow deadline/schedule/expiration/history truth remains owned by Gravity Flow/Gravity Forms. See `docs/G010_WU04_TIMELINE_CONTRACT.md` for the runtime-authority migration.

## GravityView 3.3.4 system-date production admission (historical)

**Current protective suspension:** Automatic GravityView `date_created` and `date_updated` presentation is temporarily suspended. The prior exact GravityView 3.3.4 output hooks could replace restricted or custom output with a date reconstructed from the Entry. The adapter now registers no output filters and its legacy callbacks return native output unchanged without reading the Entry. Existing Views require no migration for this protective fallback; their dates use native GravityView presentation until a safe replacement is qualified. This is not a permanent retirement of the product goal or a qualification of Custom Content Merge Tags. Current registry support is NOT_PROVEN with disposition PROTECTIVE_SUSPENSION. The following admission record and its original acceptance evidence are historical; they are not current qualification.

Exact GravityView `3.3.4` package SHA-256 `af5959fb6bf0cfcb4d07d14b1933cf9ea0a9d0f994b9991f27aed47edbcb9829` and Gravity Forms `3.1.1.1` package SHA-256 `542f56ae0747f3661d1474996527298027db3fb8ed3e6469a6391aaabf61069b` now back production admission for both `gravityview.date-created` and `gravityview.date-updated`. The production adapter is `PGR_GravityView_Jalali_Presentation_Adapter`; both registry rows are `RUNTIME_PROVEN + ADMITTED_VERIFIED` with exact-version disposition `ADMITTED_FOR_EXACT_VERSION`.

Exact source proves `DateCreated::get_content()` reads the authoritative Entry `date_created` value and formats it through `GVCommon::format_date()`, while `DateUpdated` inherits that renderer under its distinct `date_updated` identity. After native rendering, `Template_Field::field_output()` exposes the field-specific filters `gravityview/template/field/date_created/output` and `gravityview/template/field/date_updated/output` with `Template_Context`, including exact field identity and the Entry object.

The production adapter registers only those two hooks. Under enabled `jalali_presentation`, frontend `fa_IR`, exact GravityView `3.3.4`, exact field/context identity and a valid raw source, it reads the authoritative raw Entry property via `as_entry()`, strict-parses Gravity Forms' UTC `Y-m-d H:i:s` value, and delegates visible output to the existing typed `PGR_Jalali_Presentation` facade. It does not parse GravityView's already-localized display string, add diagnostic markup, mutate vendor code, or enter query/search/sort/filter/storage/API paths. Host/version, locale, module, context, field identity, raw value, range or conversion drift returns the native GravityView output.

The authentic WU008 production-admission lane runs against exact installed packages with the earlier qualification MU prototype explicitly absent. Its `Asia/Tehran` boundary fixtures cross local midnight and exercise four controls: production enabled, module disabled, `en_US`/LTR, and forced observed GravityView version drift. Enabled Persian output renders Jalali values for both fields; all three control modes remain native.

Machine semantics remain host-owned. Across those modes, DB, GFAPI and REST `date_created`/`date_updated` values remain equal; raw GFAPI sorting and authentic GravityView ascending/descending sorting remain equal; the host-native `entry_date` search path for `date_created` returns the same result set; and an unconfigured direct `filter_date_updated` request remains the same native no-op. The latter is intentionally narrow and does not claim exhaustive optional `date_updated` Search Bar configurations. Row attributes, sort links, repeated rendering, entry identity/order and user-authored date-looking text remain unchanged.

Exact vendor source remains ephemeral inside CI. Persisted source evidence is metadata-only: exact package/Head identity, boolean contract results, normalized relative paths, bounded line ranges, file SHA-256 fingerprints and contract IDs. Raw licensed source lines/windows are not staged for upload. The production admission artifact is `g008-gravityview-admission.json`; the earlier `g008-gravityview-date-qualification.json` remains the historical seam-qualification artifact.

Historical exact-version dispositions (before protective suspension):

- `gravityview.date-created`: `ADMITTED_FOR_EXACT_VERSION`
- `gravityview.date-updated`: `ADMITTED_FOR_EXACT_VERSION`

## G-009 remains independent

The same WU008 infrastructure carries G-009 RTL/BiDi qualification, but the evidence domains remain independently attributable. The existing `fa_IR` RTL scenarios, `en_US` LTR controls, Gravity Forms/Gravity Flow/GravityView qualification and `gform_admin` disposition must continue to pass without being reclassified by G-008.