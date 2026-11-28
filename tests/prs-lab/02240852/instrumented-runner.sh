#!/usr/bin/env bash
# G013 disposable WU008 qualification only. No production site or vendor writes.
set -euo pipefail
: "${WU008_WP_CLI:?}" "${WU008_WP_PATH:?}" "${WU008_PACKAGE_DIR:?}"
: "${WU008_ARTIFACT_DIR:?}" "${WU008_PGR_SHA:?}"
wp() { php "$WU008_WP_CLI" --path="$WU008_WP_PATH" "$@"; }
evidence_dir="$WU008_ARTIFACT_DIR/vazir-coexistence-evidence"
mkdir -p "$evidence_dir" "$WU008_PACKAGE_DIR"
# Fail closed, but disclose only a fixed phase enum in the Actions summary.
phase() { printf '%s\n' "$1" > "$WU008_PACKAGE_DIR/g013-stage"; }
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
wp db export "$snapshot" --add-drop-table
tar -C "$WU008_WP_PATH/wp-content" -cf "$uploads" uploads
export WU008_G013_DB_SNAPSHOT_SHA
WU008_G013_DB_SNAPSHOT_SHA="$(sha256sum "$snapshot" | cut -d' ' -f1)"
test "${#WU008_G013_DB_SNAPSHOT_SHA}" -eq 64
db_compare() { wp db export "$1" --skip-comments --skip-dump-date --order-by-primary >/dev/null 2>&1; }
uploads_compare() { tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C "$WU008_WP_PATH/wp-content" -cf "$1" uploads; }
db_compare "$WU008_PACKAGE_DIR/prs-baseline.sql" || rm -f "$WU008_PACKAGE_DIR/prs-baseline.sql"
logical="$WU008_PACKAGE_DIR/prs-logical.json"
php .prs-db.php capture "$logical" || echo "PRS_LAB_DB_UNAVAILABLE CAPTURE FINAL"
logical_compare() {
  php .prs-db.php compare "$logical" "$1" "$2" || echo "PRS_LAB_DB_UNAVAILABLE $1 $2"
}
uploads_compare "$WU008_PACKAGE_DIR/prs-baseline.tar" || rm -f "$WU008_PACKAGE_DIR/prs-baseline.tar"
cleanup() {
  local old_rc=$?
  trap - EXIT
  set +e
  wp plugin deactivate vazir-font-wp >/dev/null 2>&1
  local deactivate_rc=$?
  wp db import "$snapshot" >/dev/null
  local restore_rc=$?
  rm -rf "$WU008_WP_PATH/wp-content/plugins/vazir-font-wp"
  rm -rf "$WU008_WP_PATH/wp-content/uploads"
  tar -C "$WU008_WP_PATH/wp-content" -xf "$uploads"
  local upload_rc=$?
  wp cache flush >/dev/null 2>&1
  local cache_rc=$?
  logical_compare CLEANUP FINAL
  echo "PRS_LAB_CLEANUP $deactivate_rc $restore_rc $upload_rc $cache_rc"
  if [ "$restore_rc" -ne 0 ] || [ "$upload_rc" -ne 0 ]; then
    echo "G013 cleanup failed; disposable DB/uploads not restored" >&2
    exit 1
  fi
  exit "$old_rc"
}
trap cleanup EXIT
restore_profile() {
  local locale="$1"
  wp db import "$snapshot" >/dev/null
  rm -rf "$WU008_WP_PATH/wp-content/uploads"
  tar -C "$WU008_WP_PATH/wp-content" -xf "$uploads"
  logical_compare BEFORE_FLUSH "$locale"
  wp cache flush >/dev/null
  logical_compare AFTER_FLUSH "$locale"
  db=UNAVAILABLE; uploads_state=UNAVAILABLE
  if test -f "$WU008_PACKAGE_DIR/prs-baseline.sql" && db_compare "$WU008_PACKAGE_DIR/prs-current.sql"; then
    if cmp -s "$WU008_PACKAGE_DIR/prs-baseline.sql" "$WU008_PACKAGE_DIR/prs-current.sql"; then db=EQUAL; else db=DIFFERENT; fi
  fi
  if test -f "$WU008_PACKAGE_DIR/prs-baseline.tar" && uploads_compare "$WU008_PACKAGE_DIR/prs-current.tar"; then
    if cmp -s "$WU008_PACKAGE_DIR/prs-baseline.tar" "$WU008_PACKAGE_DIR/prs-current.tar"; then uploads_state=EQUAL; else uploads_state=DIFFERENT; fi
  fi
  echo "PRS_LAB_RESTORE $locale $db $uploads_state"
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
  wp eval '
    $s=get_option("pgr_settings",array());
    if (!is_array($s) || !empty($s["gravity_flow_inbox_rtl"]))
      throw new RuntimeException("G013 requires G014 native RTL OFF");
  '
  if wp plugin is-active vazir-font-wp >/dev/null 2>&1; then
    echo "Restored profile is unexpectedly WITH_VAZIR" >&2
    exit 1
  fi
}
# Keep independent four-profile Vazir results observable even if an approved
# editor/Perks scene fails. That failure still blocks aggregate acceptance.
expanded_failed=0
core_failed=0
capture_expanded() {
  PRS_MODE="$1" PRS_LOCALE="$2" wp --user=runtime_admin eval-file .prs-actor.php || echo "PRS_LAB_ACTOR_UNAVAILABLE $1 $2"
  if ! node tests/real-integration/g013-expanded-browser.mjs "$1" "$2"; then
    expanded_failed=1
    echo "PRS_LAB_EXPANDED $1 $2 FAIL"
  else
    echo "PRS_LAB_EXPANDED $1 $2 PASS"
  fi
}
for locale in fa_IR en_US; do
  phase "BASELINE_$locale"
  restore_profile "$locale"
  test ! -d "$WU008_WP_PATH/wp-content/plugins/vazir-font-wp"
  if node tests/real-integration/vazir-coexistence-browser.mjs BASELINE "$locale"; then echo "PRS_LAB_CORE BASELINE $locale PASS"; else core_failed=1; echo "PRS_LAB_CORE BASELINE $locale FAIL"; fi
  capture_expanded BASELINE "$locale"
done
phase RELEASE_DOWNLOAD
test "$PRS_RELEASE_AVAILABLE" = 1
node tests/real-integration/vazir-release-verify.mjs "$WU008_PACKAGE_DIR" > "$evidence_dir/official-release.json"
test -s "$evidence_dir/official-release.json"
phase RELEASE_VERIFIED
unzip -q "$WU008_PACKAGE_DIR/vazir-font-wp-1.5.0.zip" -d "$WU008_WP_PATH/wp-content/plugins"
for locale in fa_IR en_US; do
  phase "WITH_VAZIR_$locale"
  restore_profile "$locale"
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
    file_put_contents(getenv("G013_SETTINGS_FILE"),wp_json_encode(array(
      "version"=>VAZIR_FONT_VERSION,"active"=>true,"options"=>$o
    ),JSON_PRETTY_PRINT));
  '
  if [ "$locale" = fa_IR ]; then
    cp "$settings_file" "$evidence_dir/vazir-settings.json"
  else
    cmp "$settings_file" "$evidence_dir/vazir-settings.json"
  fi
  if node tests/real-integration/vazir-coexistence-browser.mjs WITH_VAZIR "$locale"; then echo "PRS_LAB_CORE WITH_VAZIR $locale PASS"; else core_failed=1; echo "PRS_LAB_CORE WITH_VAZIR $locale FAIL"; fi
  capture_expanded WITH_VAZIR "$locale"
done
phase PAIR_COMPARISON
if (( core_failed != 0 )); then echo "PRS_LAB_PAIR NOT_CAPTURED"; exit 1; fi
node tests/real-integration/vazir-evidence-check.mjs "$evidence_dir" compare
phase INDEPENDENT_GATE
# Record native RTL failures accurately; the paired font gate rejects an
# unobserved mode or a new WITH_VAZIR-only mode change, not an existing ag-ltr.
node tests/real-integration/vazir-evidence-check.mjs "$evidence_dir" check
phase PACKAGE_INTEGRITY
if unzip -Z1 "dist/$WU008_PGR_ZIP_NAME" | grep -Ei '(vazir-font-wp|vazirmatn.*\.woff2)'; then
  echo 'Vazir font payload contaminated the PGR production ZIP' >&2
  exit 1
fi

phase EXPANDED_VALIDATION
if (( expanded_failed != 0 )); then
  echo "G013_APPROVED_EXTENDED_CASE_NOT_PROVEN: independent core checks completed; overall acceptance rejected" >&2
  exit 1
fi
node tests/real-integration/g013-expanded-check.mjs check "$WU008_ARTIFACT_DIR/g013-acceptance-private" "$WU008_PGR_SHA"
phase COMPLETE
