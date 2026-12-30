# G-010 WU-03 Batch 2 — Entry Detail compatibility contracts

## Scope

WU-03 Batch 2 covers only the existing Gravity Flow Entry Detail presentation paths:

- Jalali workflow-info dates: `gravityflow.entry-detail.submitted`, `gravityflow.entry-detail.last-updated`, `gravityflow.entry-detail.due-date`, `gravityflow.entry-detail.expiration`;
- presentation-only Persian digit shaping in the qualified Entry Detail workflow-info status box.

It does not admit Entry Detail Scheduled calendar presentation, migrate Timeline/history or inherited Print, change GravityView/Gravity Forms behavior, alter localization source admission, or replace package authority. The authentic package baseline remains the Owner-supplied Gravity Flow `3.1.0` package recorded by `tools/compatibility/gravityflow-package.json`.

## Final Batch 2 admission split

The two Entry Detail paths do not share the same forward-compatibility boundary.

The Persian-digit PHP gate follows the WU-03 Batch 1 host-identity pattern: canonical `gravityflow/gravityflow.php`, bounded syntactically valid `GRAVITY_FLOW_VERSION`, exact post-workflow-info hook, `fa_IR`, assets, and the existing browser DOM/text-node contract. Exact target-version equality is not its runtime oracle.

The Jalali date family still has no semantic row identity at its shared hook. A post-render call-count observer cannot prevent conversion of an additional marked call because conversion has already occurred before the observer runs. The 5.1.0 final Owner decision explicitly accepts this forward-compatible behavior: a correctly marked Entry Detail date on a host that passes the canonical identity and bounded string-version gate may be converted even when the version differs from the historical 3.1.0 baseline. This is a deliberate compatibility choice, not semantic per-row attribution or proof that a real newer package has been qualified.

Accordingly, the former exact-qualified-version pre-marker gate is removed for 5.1.0. The adapter keeps the canonical host identity, strict string-type/bounded-version validation, and the existing marker/format/timestamp contract; it does not consult the localization product manifest or compare runtime Flow version with `target_version` for admission.

## Entry Detail date-family enforcement boundary

Marker ownership is admitted only when all preconditions hold:

1. `GRAVITY_FLOW_PLUGIN_BASENAME` is exactly `gravityflow/gravityflow.php`.
2. `GRAVITY_FLOW_VERSION` is present and syntactically bounded.
3. `GRAVITY_FLOW_VERSION` is an actual string (not a castable boolean/integer), non-empty after trimming, at most 32 characters, and matches `/^[A-Za-z0-9][A-Za-z0-9._+\-]*$/`.
4. `gravityflow_date_format_entry_detail` invokes the adapter with an empty native format.
5. `GFCommon::get_default_date_format()` returns a non-empty string.
6. Each actual marked `date_i18n` call must still satisfy `$gmt === true` and integer timestamp-with-offset semantics before conversion.
7. `PGR_Jalali_Presentation` is available.

Only after those checks may PersianGravity arm its unique escaped `PGRJALALIENTRYDETAIL:` marker plus the exact native format for the current request context.

Once armed, the existing composed hardening remains unchanged:

- `date_i18n` conversion occurs only for the exact currently armed marked format;
- `$gmt === true` and an integer localized timestamp-with-offset are required;
- `gmdate()` reads the already-local Gregorian civil components without a second timezone shift;
- only the calendar date is converted through `PGR_Jalali_Presentation::format_date()`;
- Gravity Flow's surrounding native time text is preserved;
- every fallback from a PersianGravity-owned marked format strips the marker, including stale/unarmed/wrong-format paths;
- unrelated non-owned `date_i18n` output remains byte-for-byte native, including literal marker collisions;
- operational due/schedule/expiration getters and Timeline hooks are not entered.

Wrong/missing canonical identity, missing/non-string/malformed/empty/overlong version observation, non-empty format override, invalid default format, stale/wrong marker context, unexpected GMT semantics, malformed timestamp, out-of-range date, unavailable conversion facade, or conversion failure all fail to native presentation. A valid version-string difference from `target_version` is not a failure condition under the 5.1.0 Owner decision.

## Version-drift defect-class closure

A synthetic host with valid canonical identity, `GRAVITY_FLOW_VERSION = '3.2.0'`, and otherwise intact callback/marker/timestamp behavior is admitted by the 5.1.0 runtime gate. Five otherwise valid marked calls are all converted; after the fifth call, `finalize_date_family_diagnostics()` observes a count other than four, resets the request-local marker state, and emits no four-capability diagnostic observations. This test records the Owner-approved runtime policy and the diagnostic boundary; it does not qualify a real Gravity Flow 3.2.0 package or claim that the authentic 3.1.0 package emits a fifth row.

The original defect-class falsification was written under the former exact-version policy: five attempts on a version-unqualified host remained native. That historical test rationale is superseded for valid version-string drift by the 5.1.0 Owner decision. The current negative boundary is wrong canonical identity or a missing/non-string/malformed version observation, which must still fail before marker ownership.

This date-family behavior remains distinct from Batch 1 Inbox/Status and from the Entry Detail Persian-digit adapter. Synthetic `3.2.0` coverage verifies only acceptance by the new bounded runtime gate; it does not qualify Gravity Flow 3.1.1.1 or any real newer package.

## Truthful date diagnostics attribution

The four date capability IDs already exist in `PGR_Gravity_Flow_Compatibility_Diagnostics`; no new date IDs are created.

For the authentic Flow 3.1.0 evidence baseline, source/runtime qualification establishes that a complete four-row workflow-info render routes Submitted, Last Updated, Due and Expiration through the shared date-format/date_i18n chain before `gravityflow_below_workflow_info_entry_detail`. The same runtime contract can accept other syntactically valid version strings, but those hosts are not thereby source/browser-qualified.

The diagnostics-only post-render observer may record all four IDs as `AVAILABLE / PGR-GFLOW-CONTRACT-SATISFIED` only when exactly four successful marked calls were observed on the admitted host. Partial renders or mixed four-call results emit no per-capability observation. Five calls (including the explicitly tested synthetic `3.2.0` case) are all converted before this observer runs, after which no four-capability observation is emitted. Uniform source/conversion failure may use the existing bounded reason only when that same failure was observed across the complete four-call family.

A missing/wrong canonical identity or missing/non-string/malformed version never arms the marker. A syntactically valid version difference alone does not block marker ownership. The observer never authorizes or rolls back conversion and the adapter never reads `status_snapshot()`, `pgr_gravityflow_compatibility_latest`, or persisted diagnostics as activation authority.

## Persian digit-shaping contract

The separate digit adapter remains version-equality-independent. PHP eligibility is bounded to:

- actual `gravityflow_below_workflow_info_entry_detail` invocation;
- exact `fa_IR` locale;
- canonical Gravity Flow plugin basename plus bounded valid runtime-version observation;
- available `PGR_URL` and `PGR_VERSION` assets;
- one-time enqueue semantics.

The browser adapter is unchanged. It requires exactly:

`#gravityflow-status-box-container > #submitcomment > #minor-publishing.gravityflow-status-box`

Only `.gravityflow-status-box-field` descendants are scanned. Only visible text nodes are eligible. Script/style/textarea/select/option/template/noscript, hidden, `aria-hidden`, contenteditable and CSS-hidden descendants are excluded. Only ASCII digit glyphs are substituted. Attributes, URLs, control values, IDs, `data-*`, hidden machine state and semantic numeric values are never rewritten.

A missing/drifted root safely does nothing. Visible Scheduled text may receive digit glyph shaping when rendered in this status box; that does not change the separate `gravityflow.entry-detail.schedule` calendar `FINAL_NO_ADMISSION` disposition.

No `gravityflow.entry-detail.persian-digits` diagnostics capability is added because PHP enqueue eligibility cannot truthfully prove browser DOM execution without intrusive instrumentation.

## Isolation and preservation

- Date-family canonical-identity or invalid/non-string-version failure does not disable the independent digit adapter.
- Digit hook/locale/asset/DOM failure does not weaken the date-family host-identity/marker contract.
- Inbox/Status Batch 1 contracts are unchanged.
- DB/GFAPI/REST/query/export/workflow/assignment/deadline/overdue/expiration/schedule semantics remain host-owned.
- Entry Detail Schedule Jalali calendar admission remains unchanged.
- Timeline/history exact version/source/caller-chain guards remain unchanged for WU-04.
- Print continues to inherit only the verified Timeline renderer and is not migrated here.
- Canonical package authority, plugin version, Stable tag, vendor files, release state and deployment state are unchanged.

## Validation boundary

Focused PHP/JS tests cover the authentic 3.1.0 behavior baseline; valid newer string-version admission including the five-call `3.2.0` diagnostic boundary; non-string boolean/integer version rejection; marker lifecycle, GMT/timestamp/conversion fallback, partial/mixed diagnostic non-attribution; independent synthetic version drift for the digit adapter; exact DOM root/field scoping; excluded descendants; and machine-state non-mutation.

Authentic acceptance still requires exact-final-Head CI, Artifact Install Smoke, G008 Jalali Presentation Runtime and WU008 Licensed Real Integration against the unchanged Owner-supplied Gravity Flow 3.1.0 package. Unavailable execution is `NOT_PROVEN`, never inferred as pass.
