set -euo pipefail
# Restrict mutations to the existing disposable WU008 installation.
[[ "$WU008_WP_PATH" == /tmp/wu008-wordpress && -d "$WU008_WP_PATH" && ! -L "$WU008_WP_PATH" ]]
# Bind the disposable fixture to this invocation before any WP mutation.
PGR_DECISION_PRIVATE_DIR="$(mktemp -d "$RUNNER_TEMP/pgr-decision.XXXXXX")"
PGR_DECISION_FIXTURE_TOKEN="$(php -r 'echo bin2hex(random_bytes(16));')"
export PGR_DECISION_PRIVATE_DIR PGR_DECISION_FIXTURE_TOKEN
flush_started=0
restore_decision_fixture() {
  local failed=0
  if [[ "$flush_started" = 1 ]]; then
    if ! PGR_CANCEL_FLUSH_PHASE=remove php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval-file tests/real-integration/module-disable-cancel-early-flush.php; then failed=1; fi
    if [[ -e "$WU008_WP_PATH/wp-content/mu-plugins/pgr-wu008-cancel-header-flush.php" || -L "$WU008_WP_PATH/wp-content/mu-plugins/pgr-wu008-cancel-header-flush.php" ]]; then failed=1; fi
  fi
  if ! PGR_DECISION_FIXTURE_PHASE=cleanup php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval-file tests/real-integration/module-disable-decision-fixture.php; then failed=1; fi
  if ! PGR_DECISION_FIXTURE_PHASE=verify php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval-file tests/real-integration/module-disable-decision-fixture.php; then failed=1; fi
  return "$failed"
}
finish_decision_on_exit() {
  local original_status=$?
  trap - EXIT
  if ! restore_decision_fixture; then
    echo WU008_MODULE_DECISION_CLEANUP_INCOMPLETE >&2
    exit 1
  fi
  exit "$original_status"
}
trap finish_decision_on_exit EXIT
PGR_DECISION_FIXTURE_PHASE=setup php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval-file tests/real-integration/module-disable-decision-fixture.php
flush_started=1
PGR_CANCEL_FLUSH_PHASE=install php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval-file tests/real-integration/module-disable-cancel-early-flush.php
php "$WU008_WP_CLI" option update WPLANG fa_IR --path="$WU008_WP_PATH"
PGR_DECISION_LOCALE=fa_IR PGR_DECISION_PHASE=used node tests/real-integration/module-disable-decision-browser.mjs
php "$WU008_WP_CLI" option delete WPLANG --path="$WU008_WP_PATH"
PGR_DECISION_LOCALE=en_US PGR_DECISION_PHASE=used node tests/real-integration/module-disable-decision-browser.mjs
PGR_DECISION_FIXTURE_PHASE=release php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval-file tests/real-integration/module-disable-decision-fixture.php
php "$WU008_WP_CLI" option update WPLANG fa_IR --path="$WU008_WP_PATH"
PGR_DECISION_LOCALE=fa_IR PGR_DECISION_PHASE=unused node tests/real-integration/module-disable-decision-browser.mjs
php "$WU008_WP_CLI" option delete WPLANG --path="$WU008_WP_PATH"
PGR_DECISION_LOCALE=en_US PGR_DECISION_PHASE=unused node tests/real-integration/module-disable-decision-browser.mjs
trap - EXIT
restore_decision_fixture
node tests/real-integration/module-disable-decision-summary.mjs
