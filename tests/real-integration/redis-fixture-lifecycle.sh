# Sourced only by the existing disposable WU008 Redis step.
# Preflight proves absence before the first owned mutation. No global cache flush.
redis_fixture_begin() {
  [[ "$WU008_WP_PATH" == /tmp/wu008-wordpress && -d "$WU008_WP_PATH" && ! -L "$WU008_WP_PATH" ]] || return 1
  [[ -d "$WU008_WP_PATH/wp-content/plugins" && ! -L "$WU008_WP_PATH/wp-content" && ! -L "$WU008_WP_PATH/wp-content/plugins" ]] || return 1
  redis_plugin_dir="$WU008_WP_PATH/wp-content/plugins/redis-cache"
  redis_dropin="$WU008_WP_PATH/wp-content/object-cache.php"
  [[ ! -e "$redis_plugin_dir" && ! -L "$redis_plugin_dir" && ! -e "$redis_dropin" && ! -L "$redis_dropin" ]] || return 1
  php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval '
    if (realpath(ABSPATH) !== realpath(getenv("WU008_WP_PATH")) || realpath(WP_CONTENT_DIR) !== realpath(ABSPATH . "wp-content") || realpath(WP_PLUGIN_DIR) !== realpath(ABSPATH . "wp-content/plugins") || wp_using_ext_object_cache() || !class_exists("PGR_Scanner_Profile_Registry") || null !== PGR_Scanner_Profile_Registry::get("alpha")) { throw new RuntimeException("WU008_REDIS_BASELINE"); }
  ' || return 1
  redis_a=""; redis_b=""
  trap redis_fixture_exit EXIT
}

redis_fixture_join() {
  local failure=0
  if [[ -n "$redis_b" ]]; then
    if ! wait "$redis_b"; then failure=1; fi
    redis_b=""
  fi
  if [[ -n "$redis_a" ]]; then
    if ! wait "$redis_a"; then failure=1; fi
    redis_a=""
  fi
  return "$failure"
}

redis_fixture_cleanup() {
  local failure=0
  redis_fixture_join || failure=1
  # Only paths absent at preflight in this isolated installation are eligible.
  if [[ -L "$redis_plugin_dir" || -L "$redis_dropin" ]]; then return 1; fi
  if [[ -e "$redis_dropin" ]]; then
    if ! php "$WU008_WP_CLI" --path="$WU008_WP_PATH" redis disable; then failure=1; fi
  fi
  # A still-active drop-in must not be orphaned by deleting its plugin.
  if [[ -e "$redis_dropin" || -L "$redis_dropin" ]]; then return 1; fi
  if [[ -e "$redis_plugin_dir" ]]; then
    if ! php "$WU008_WP_CLI" --path="$WU008_WP_PATH" plugin deactivate redis-cache; then failure=1; fi
    if ! php "$WU008_WP_CLI" --path="$WU008_WP_PATH" plugin delete redis-cache; then failure=1; fi
  fi
  if [[ -e "$redis_dropin" || -L "$redis_dropin" || -e "$redis_plugin_dir" || -L "$redis_plugin_dir" ]]; then failure=1; fi
  # Separate fresh process checks effective cache and fixture state; never repair
  # an unexpected registry by deleting profiles or overwriting its option.
  if ! php "$WU008_WP_CLI" --path="$WU008_WP_PATH" eval '
    if (wp_using_ext_object_cache() || !class_exists("PGR_Scanner_Profile_Registry") || null !== PGR_Scanner_Profile_Registry::get("alpha")) { throw new RuntimeException("WU008_REDIS_RESTORE_INCOMPLETE"); }
  '; then failure=1; fi
  return "$failure"
}

redis_fixture_exit() {
  local status=$?
  trap - EXIT
  if ! redis_fixture_cleanup; then
    echo WU008_REDIS_CLEANUP_INCOMPLETE >&2
    exit 1
  fi
  echo WU008_REDIS_CLEANUP_PASS
  exit "$status"
}
