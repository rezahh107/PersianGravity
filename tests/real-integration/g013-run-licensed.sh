#!/usr/bin/env bash
# G013 disposable WU008 qualification only. No production site or vendor writes.
set -euo pipefail
: "${WU008_WP_CLI:?}" "${WU008_WP_PATH:?}" "${WU008_PACKAGE_DIR:?}"
: "${WU008_ARTIFACT_DIR:?}" "${WU008_PGR_SHA:?}" "${WU008_PGR_ZIP_NAME:?}"
wp() { php "$WU008_WP_CLI" --path="$WU008_WP_PATH" "$@"; }
source "$(dirname "${BASH_SOURCE[0]}")/g013-restore-state.sh"
evidence_dir="$WU008_ARTIFACT_DIR/vazir-coexistence-evidence"
mkdir -p "$evidence_dir" "$WU008_PACKAGE_DIR"
# Fail closed, but disclose only a fixed phase enum in the Actions summary.
phase() { printf '%s\n' "$1" > "$WU008_PACKAGE_DIR/g013-stage"; }
verify_package_integrity() {
  local zip="dist/$WU008_PGR_ZIP_NAME" entries grep_rc
  # Check the actual archive, not just the exit status of a conditional pipe.
  if ! unzip -tq "$zip" >/dev/null; then
    echo 'G013 production ZIP integrity check failed' >&2
    return 1
  fi
  if ! entries=$(unzip -Z1 "$zip"); then
    echo 'G013 production ZIP inventory unavailable' >&2
    return 1
  fi
  if grep -Eiq '(vazir-font-wp|vazirmatn.*\.woff2)' <<< "$entries"; then
    echo 'Vazir font payload contaminated the PGR production ZIP' >&2
    return 1
  else
    grep_rc=$?
    if (( grep_rc != 1 )); then
      echo 'G013 production ZIP inventory check failed' >&2
      return 1
    fi
  fi
}
# Independent of any subsequent licensed-browser failure; the built product
# must be admissible before using it in the qualification below.
phase PACKAGE_INTEGRITY
verify_package_integrity
phase PRECHECK
wp eval-file tests/real-integration/g013-extended-fixture.php
test -s "$WU008_ARTIFACT_DIR/g013-extended-fixture.json"
snapshot="$WU008_PACKAGE_DIR/g013-isolated-baseline.sql"
uploads="$WU008_PACKAGE_DIR/g013-isolated-uploads.tar"
test ! -e "$WU008_WP_PATH/wp-content/plugins/vazir-font-wp"
if wp plugin is-active vazir-font-wp >/dev/null 2>&1; then
  echo "G013 baseline has active Vazir: refusing to qualify" >&2
  exit 1
fi
# A fresh dump before every profile restores persistent DB/options/entry data,
# rather than relying only on Chromium context isolation. File uploads are
# separately restored. The DB snapshot and upload archive are never published.
mkdir -p "$WU008_WP_PATH/wp-content/uploads"
g013_capture_database "$snapshot"
g013_capture_uploads "$uploads"
export WU008_G013_DB_SNAPSHOT_SHA
WU008_G013_DB_SNAPSHOT_SHA="$(sha256sum "$snapshot" | cut -d' ' -f1)"
test "${#WU008_G013_DB_SNAPSHOT_SHA}" -eq 64
# Distinguish an unstable native capture from drift caused by restoration.
# This is read-only and uses the exact licensed fixture, before any restore.
g013_verify_restored_state PRECHECK
cleanup() {
  local old_rc=$?
  trap - EXIT
  set +e
  local cleanup_failed=0
  # The plugin is absent during baseline-only runs; that is not a failed
  # deactivation. Once installed, any failure must remain observable.
  if [[ -e "$WU008_WP_PATH/wp-content/plugins/vazir-font-wp" || -L "$WU008_WP_PATH/wp-content/plugins/vazir-font-wp" ]]; then
    wp plugin deactivate vazir-font-wp >/dev/null 2>&1 || cleanup_failed=1
  fi
  wp db import "$snapshot" >/dev/null || cleanup_failed=1
  rm -rf "$WU008_WP_PATH/wp-content/plugins/vazir-font-wp" || cleanup_failed=1
  rm -rf "$WU008_WP_PATH/wp-content/uploads" || cleanup_failed=1
  g013_restore_uploads || cleanup_failed=1
  g013_verify_restored_state || cleanup_failed=1
  wp cache flush >/dev/null 2>&1 || cleanup_failed=1
  if (( cleanup_failed != 0 )); then
    # Preserve the primary failure marker; distinguish cleanup-only failure.
    if (( old_rc == 0 )); then phase CLEANUP_FAILED || :; fi
    echo "G013 cleanup failed; disposable state restoration not established" >&2
    exit 1
  fi
  exit "$old_rc"
}
trap cleanup EXIT
restore_profile() {
  local locale="$1" scope="${2}_${1}"
  phase "${scope}_RESTORE_IMPORT"
  wp db import "$snapshot" >/dev/null
  phase "${scope}_RESTORE_UPLOADS"
  rm -rf "$WU008_WP_PATH/wp-content/uploads"
  g013_restore_uploads
  g013_verify_restored_state "$scope"
  phase "${scope}_CACHE_FLUSH"
  wp cache flush >/dev/null
  phase "${scope}_LOCALE_STATE"
  if [ "$locale" = en_US ]; then
    # Same native English control used by existing qualified WU008 runs.
    wp option delete WPLANG >/dev/null
  else
    wp option update WPLANG fa_IR >/dev/null
  fi
  G013_LOCALE="$locale" wp eval '
    $u=get_user_by("login","runtime_admin");
    $locale=getenv("G013_LOCALE");
    if (!$u || !in_array($locale,array("fa_IR","en_US"),true))
      throw new RuntimeException("G013 invalid runtime user/locale");
    update_user_meta($u->ID,"locale",$locale);
  '
  # WordPress's request-local locale/user caches must not be used as the
  # readback for a just-mutated WP_User. Reopen the real runtime.
  G013_LOCALE="$locale" wp eval '
    $u=get_user_by("login","runtime_admin");
    $want=getenv("G013_LOCALE");
    $state=array("target"=>$want,"site"=>get_locale(),
      "user"=>get_user_locale($u),"stored_user"=>(string)get_user_meta($u->ID,"locale",true),
      "WPLANG"=>(string)get_option("WPLANG",""));
    fwrite(STDERR,"G013_LOCALE_READBACK ".wp_json_encode($state)."\n");
    if ($state["site"]!==$want || $state["user"]!==$want ||
      $state["stored_user"]!==$want)
      throw new RuntimeException("G013 fresh-request locale restore/isolation mismatch");
  '
  # G-014's independently owned native Grid RTL switch must remain OFF.
  # Use the product's public status contract before any Vazir activation.
  phase "${scope}_OPTIONS_G014"
  wp eval '
    if (!function_exists("pgr_gravity_flow_inbox_rtl_status") ||
        (pgr_gravity_flow_inbox_rtl_status()["requested"] ?? null) !== "off")
      throw new RuntimeException("G013 requires G014 native RTL OFF");
  '
  if wp plugin is-active vazir-font-wp >/dev/null 2>&1; then
    echo "Restored profile is unexpectedly WITH_VAZIR" >&2
    exit 1
  fi
}
# Keep independent four-profile Vazir results observable even if an approved
# retained Perks scene fails. That failure still blocks aggregate acceptance.
expanded_failed=0
capture_expanded() {
  if ! node tests/real-integration/g013-expanded-browser.mjs "$1" "$2"; then
    expanded_failed=1
  fi
}
for locale in fa_IR en_US; do
  phase "BASELINE_$locale"
  restore_profile "$locale" BASELINE
  test ! -d "$WU008_WP_PATH/wp-content/plugins/vazir-font-wp"
  g013_effective_options BASELINE "$locale" establish
  phase "BASELINE_${locale}_INBOX_REF_ENV"
  G013_INBOX_PROFILE=BASELINE G013_INBOX_LOCALE="$locale" wp eval-file tests/real-integration/g013-inbox-reference.php
  phase "BASELINE_${locale}_CORE"
  node tests/real-integration/vazir-coexistence-browser.mjs BASELINE "$locale"
  g013_effective_options BASELINE "$locale" compare
  phase "BASELINE_${locale}_EXPANDED"
  capture_expanded BASELINE "$locale"
  g013_effective_options BASELINE "$locale" compare
done
phase RELEASE_DOWNLOAD
release=https://github.com/rezahh107/Vazir/releases/download/v1.5.0
for asset in vazir-font-wp-1.5.0.zip vazir-font-wp-1.5.0.zip.sha256 release-manifest.json; do
  if ! curl --fail --location --retry 4 --retry-delay 2 --connect-timeout 20 --max-time 180 \
    -o "$WU008_PACKAGE_DIR/$asset" "$release/$asset"; then
    echo "G013_OFFICIAL_RELEASE_ASSET_DOWNLOAD_FAILED: cannot download official v1.5.0 asset $asset. Inspect the actual HTTP/network/release-asset failure; repository visibility is not inferred from curl failure. Use only the exact official release asset; no rebuilt ZIP, source checkout, or substitute fixture accepted." >&2
    exit 1
  fi
done
node tests/real-integration/vazir-release-verify.mjs "$WU008_PACKAGE_DIR" > "$evidence_dir/official-release.json"
test -s "$evidence_dir/official-release.json"
phase RELEASE_VERIFIED
unzip -q "$WU008_PACKAGE_DIR/vazir-font-wp-1.5.0.zip" -d "$WU008_WP_PATH/wp-content/plugins"
for locale in fa_IR en_US; do
  phase "WITH_VAZIR_$locale"
  restore_profile "$locale" WITH_VAZIR
  phase "WITH_VAZIR_${locale}_ACTIVATE"
  wp plugin activate vazir-font-wp
  test "$(wp plugin get vazir-font-wp --field=version)" = 1.5.0
  settings_file="$WU008_PACKAGE_DIR/g013-current-settings.json"
  G013_SETTINGS_FILE="$settings_file" wp eval '
    if (!defined("VAZIR_FONT_VERSION") || VAZIR_FONT_VERSION!=="1.5.0" ||
      !in_array("vazir-font-wp/vazir-font-wp.php",(array)get_option("active_plugins"),true))
      throw new RuntimeException("G013 Vazir not active at real pinned version");
    $o=get_option("vazir_font_options");
    foreach (array("enable_frontend","enable_admin","enable_gravity_forms") as $key)
      if (!is_array($o)||($o[$key]??null)!==true)
        throw new RuntimeException("G013 missing real enabled setting: ".$key);
    foreach(array("300","400","500","700","900") as $w)
      if(!in_array($w,$o["font_weights"],true))
        throw new RuntimeException("G013 missing enabled WOFF2 weight: ".$w);
    $bytes=wp_json_encode(array(
      "version"=>VAZIR_FONT_VERSION,"active"=>true,"options"=>$o
    ),JSON_PRETTY_PRINT);
    if (!is_string($bytes) || $bytes==="" ||
      file_put_contents(getenv("G013_SETTINGS_FILE"),$bytes)!==strlen($bytes))
      throw new RuntimeException("G013 treatment reference write failed");
  '
  if [ "$locale" = fa_IR ]; then
    cp "$settings_file" "$evidence_dir/vazir-settings.json"
  else
    cmp "$settings_file" "$evidence_dir/vazir-settings.json"
  fi
  g013_effective_options WITH_VAZIR "$locale" compare
  phase "WITH_VAZIR_${locale}_INBOX_REF_ENV"
  G013_INBOX_PROFILE=WITH_VAZIR G013_INBOX_LOCALE="$locale" wp eval-file tests/real-integration/g013-inbox-reference.php
  phase "WITH_VAZIR_${locale}_CORE"
  node tests/real-integration/vazir-coexistence-browser.mjs WITH_VAZIR "$locale"
  g013_effective_options WITH_VAZIR "$locale" compare
  phase "WITH_VAZIR_${locale}_EXPANDED"
  capture_expanded WITH_VAZIR "$locale"
  g013_effective_options WITH_VAZIR "$locale" compare
done
phase PAIR_COMPARISON
node tests/real-integration/vazir-evidence-check.mjs "$evidence_dir" compare
phase INDEPENDENT_GATE
# Record native RTL failures accurately; the paired font gate rejects an
# unobserved mode or a new WITH_VAZIR-only mode change, not an existing ag-ltr.
node tests/real-integration/vazir-evidence-check.mjs "$evidence_dir" check
phase GRID_LIVE_VALIDATION
grid_failed=0
if ! node tests/real-integration/g013-inbox-live.mjs check "$WU008_PACKAGE_DIR" "$WU008_PGR_SHA" "$WU008_G013_DB_SNAPSHOT_SHA" > "$WU008_PACKAGE_DIR/g013-grid-safe.txt"; then
  grid_failed=1
fi
glyph_failed=0
if ! node tests/real-integration/g013-owned-glyph-witness.mjs check "$WU008_PACKAGE_DIR" "$WU008_PGR_SHA" "$WU008_G013_DB_SNAPSHOT_SHA" "$WU008_MANIFEST_PATH" "$evidence_dir" > "$WU008_PACKAGE_DIR/g013-glyph-safe.txt"; then
  glyph_failed=1
fi
# Read the six additional selected-target diagnostics after both producers.
# Do not convert an actual wrong font or invalid record into qualification success.
if ! node tests/real-integration/g013-supplemental-glyph.mjs check "$WU008_PACKAGE_DIR" "$WU008_PGR_SHA" "$WU008_G013_DB_SNAPSHOT_SHA" "$evidence_dir" "$WU008_ARTIFACT_DIR/g013-acceptance-private" > "$WU008_PACKAGE_DIR/g013-supplemental-glyph-safe.txt"; then
  glyph_failed=1
fi
# Additional attribution diagnostic, not a change to any original glyph gate.
# Restore the identical private snapshot separately for both treatments.
native_font_diagnostic() {
  local mode
  for mode in ON OFF; do
    restore_profile fa_IR WITH_VAZIR
    wp plugin activate vazir-font-wp
    g013_effective_options WITH_VAZIR fa_IR compare
    phase NATIVE_FONT_DIAGNOSTIC
    if [[ "$mode" == OFF ]]; then
      wp plugin deactivate persian-gravityforms
      wp cache flush >/dev/null
    fi
    G013_NATIVE_MODE="$mode" wp eval-file tests/real-integration/g013-native-font-state.php > "$WU008_PACKAGE_DIR/g013-native-$mode.state"
    node tests/real-integration/g013-native-font-comparison.mjs "$mode"
    G013_NATIVE_MODE="$mode" wp eval-file tests/real-integration/g013-native-font-state.php > "$WU008_PACKAGE_DIR/g013-native-$mode.after"
    cmp -s "$WU008_PACKAGE_DIR/g013-native-$mode.state" "$WU008_PACKAGE_DIR/g013-native-$mode.after"
  done
  cmp -s "$WU008_PACKAGE_DIR/g013-native-ON.state" "$WU008_PACKAGE_DIR/g013-native-OFF.state"
  node tests/real-integration/g013-native-font-comparison.mjs compare > "$WU008_PACKAGE_DIR/g013-native-safe.txt"
}
phase EXPANDED_VALIDATION
if ! node tests/real-integration/g013-expanded-check.mjs check "$WU008_ARTIFACT_DIR/g013-acceptance-private" "$WU008_PGR_SHA" "$evidence_dir"; then
  expanded_failed=1
fi
native_font_diagnostic
phase 'EXPANDED_VALIDATION'
if (( expanded_failed != 0 )); then
  echo "G013_APPROVED_EXTENDED_CASE_NOT_PROVEN: independent core checks completed; overall acceptance rejected" >&2
  exit 1
fi
if (( grid_failed != 0 )); then
  phase GRID_LIVE_VALIDATION
  echo 'G013_INBOX_LIVE_NOT_PROVEN: retained Grid interaction evidence incomplete' >&2
  exit 1
fi
if (( glyph_failed != 0 )); then
  phase INDEPENDENT_GATE
  echo 'G013_SCOPED_GLYPH_WITNESS_NOT_PROVEN' >&2
  exit 1
fi
phase COMPLETE
