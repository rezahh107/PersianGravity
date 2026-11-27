#!/usr/bin/env bash
set -euo pipefail
umask 077
test "$(id -u)" -ne 0
test -z "${GITHUB_TOKEN-}${GITHUB_ENV-}${GITHUB_OUTPUT-}${ACTIONS_RUNTIME_TOKEN-}"
cd /tmp/prs-lab-source
phase(){ printf 'PRS_LAB_PHASE %s\n' "$1"; }
phase VENDORS
set -euo pipefail
unzip -q "$WU008_PACKAGE_DIR/$WU008_GF_FILE" -d "$WU008_WP_PATH/wp-content/plugins"
unzip -q "$WU008_PACKAGE_DIR/$WU008_FLOW_FILE" -d "$WU008_WP_PATH/wp-content/plugins"
unzip -q "$WU008_PACKAGE_DIR/$WU008_VIEW_FILE" -d "$WU008_WP_PATH/wp-content/plugins"
unzip -q "$WU008_PACKAGE_DIR/$WU008_PERKS_FILE" -d "$WU008_WP_PATH/wp-content/plugins"
unzip -q "$WU008_PACKAGE_DIR/$WU008_FUP_FILE" -d "$WU008_WP_PATH/wp-content/plugins"
unzip -q "$WU008_PACKAGE_DIR/$WU008_ADVS_FILE" -d "$WU008_WP_PATH/wp-content/plugins"
unzip -q "dist/$WU008_PGR_ZIP_NAME" -d "$WU008_WP_PATH/wp-content/plugins"

manifest="$WU008_WP_PATH/wp-content/plugins/persian-gravityforms/release-manifest.json"
test -f "$manifest"
test "$(php -r '$m=json_decode(file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR); echo $m["source_commit"];' "$manifest")" = "$WU008_PGR_SHA"
test "$(php -r '$m=json_decode(file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR); echo $m["source_tree"];' "$manifest")" = "$WU008_PGR_TREE"

php "$WU008_WP_CLI" plugin activate gravityforms --path="$WU008_WP_PATH"
php "$WU008_WP_CLI" plugin activate gravityperks gp-file-upload-pro gp-advanced-select --path="$WU008_WP_PATH"
php "$WU008_WP_CLI" plugin activate persian-gravityforms gravityflow gravityview --path="$WU008_WP_PATH"
test "$(php "$WU008_WP_CLI" plugin get gravityforms --field=version --path="$WU008_WP_PATH")" = "$WU008_GF_VERSION"
test "$(php "$WU008_WP_CLI" plugin get gravityflow --field=version --path="$WU008_WP_PATH")" = "$WU008_FLOW_VERSION"
test "$(php "$WU008_WP_CLI" plugin get gravityview --field=version --path="$WU008_WP_PATH")" = "$WU008_VIEW_VERSION"
test "$(php "$WU008_WP_CLI" plugin get gravityperks --field=version --path="$WU008_WP_PATH")" = "$WU008_PERKS_VERSION"
test "$(php "$WU008_WP_CLI" plugin get gp-file-upload-pro --field=version --path="$WU008_WP_PATH")" = "$WU008_FUP_VERSION"
test "$(php "$WU008_WP_CLI" plugin get gp-advanced-select --field=version --path="$WU008_WP_PATH")" = "$WU008_ADVS_VERSION"
test "$(php "$WU008_WP_CLI" plugin get persian-gravityforms --field=version --path="$WU008_WP_PATH")" = "$WU008_PGR_VERSION"
phase FIXTURES
set -euo pipefail
php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval-file tests/real-integration/setup-runtime.php
php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval-file tests/real-integration/g009-setup-runtime.php
test -s "$WU008_MANIFEST_PATH"
set -euo pipefail
mkdir -p "$WU008_WP_PATH/wp-content/mu-plugins"
rm -f "$WU008_WP_PATH/wp-content/mu-plugins/wu008-g008-gravityview-prototype.php"
test ! -e "$WU008_WP_PATH/wp-content/mu-plugins/wu008-g008-gravityview-prototype.php"
test "$(php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval 'echo PGR_Module_Registry::is_enabled( "jalali_presentation" ) ? "enabled" : "disabled";')" = "disabled"
php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval 'if ( ! PGR_Module_Registry::set_enabled( "jalali_presentation", true ) ) { exit( 1 ); }'
test "$(php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval 'echo PGR_Module_Registry::is_enabled( "jalali_presentation" ) && class_exists( "PGR_GravityView_Jalali_Presentation_Adapter", false ) ? "ready" : "not-ready";')" = "ready"
php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval-file tests/real-integration/g008-gravityview-setup-runtime.php
test -s "$WU008_ARTIFACT_DIR/g008-gravityview-fixture-baseline.json"
test "$(php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval 'echo wp_timezone_string();')" = "Asia/Tehran"
original_date_format="$(php -r '$d=json_decode(file_get_contents($argv[1]),true); echo $d["original_date_format"] ?? "";' "$WU008_ARTIFACT_DIR/g008-gravityview-fixture-baseline.json")"
test -n "$original_date_format"
php "$WU008_WP_CLI" option update date_format "$original_date_format" --path="$WU008_WP_PATH"
php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval 'PGR_Module_Registry::set_enabled( "jalali_presentation", false ); delete_option( "wu008_gv_qualification_mode" ); delete_option( "wu008_gv_qualification_force_version_drift" ); delete_option( "wu008_gv_qualification_trace" ); delete_option( "wu008_gv_qualification_view_id" );'
phase SERVER
php "$WU008_WP_CLI" server --path="$WU008_WP_PATH" --host=127.0.0.1 --port=8080 > "$WU008_ARTIFACT_DIR/server.private.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
ready=0
for i in $(seq 1 30); do if curl -fsS "$WU008_BASE_URL/" >/dev/null; then ready=1; break; fi; sleep 1; done
test "$ready" = 1
phase G013
bash tests/real-integration/g013-run-licensed.sh
phase COMPLETE
