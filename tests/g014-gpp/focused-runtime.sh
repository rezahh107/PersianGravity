#!/usr/bin/env bash
# Focused reuse of PR115/WU008 WordPress/DB/browser and existing G008/G014 assertions.
# No evidence artifact, external license service, or vendor source publication.
set -euo pipefail
umask 077
BASE=f75dd0b9e97ce74c3afd1404736e262b4859ad4d
GPP=c8cf9fd7bb615075402b78eaa1f01dd33d855d28
repo="$(pwd)"
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git -C .g014-baseline rev-parse HEAD)" = "$BASE"
test "$(git -C .g014-gpp rev-parse HEAD)" = "$GPP"
R="$(mktemp -d /tmp/pgr29-g014.XXXXXX)"
test "$R" != /tmp
private="$R/private"
mkdir -p "$private" "$R/state/tmp" "$R/home" "$R/packages" "$R/wp"
cleanup() {
  if [[ -n "${server:-}" ]]; then
    kill "$server" 2>/dev/null || true
    wait "$server" 2>/dev/null || true
  fi
  sudo rm -rf -- "$R"
}
trap cleanup EXIT
# Preserve a fixed failure family even when the reused G008 script reports raw diagnostics.
report_g008_browser_failure() {
  local log="$1" reason=UNCLASSIFIED
  if grep -Eq '^Error: Browser diagnostics failed:' "$log"; then reason=DIAGNOSTICS
  elif grep -Eq '^Error: (date_created|last_updated|due_date) (first visual sort order|reverse visual sort order)' "$log"; then reason=SORT
  elif grep -Eq '^Error: (Raw due_date quick filter|Quick filter did not restore)' "$log"; then reason=QUICK_FILTER
  elif grep -Eq '^Error: (Missing request-local due-date invocation evidence|Invalid due-date invocation count evidence)' "$log"; then reason=INVOCATION
  elif grep -Eq '^Error: (Expected [0-9]+ embedded Inbox rows|Unexpected Inbox row|Exact Gravity Flow Inbox column definitions)' "$log"; then reason=GRID_CONTRACT
  elif grep -Eq '^Error: (date_created|last_updated|due_date) (display seam drifted|raw/display compare contract drifted|raw compare value)' "$log"; then reason=RAW_OR_SEAM
  elif grep -Eq '^Error: (Enabled|Disabled) (date_created|last_updated|due_date) (display mismatch|native display mismatch)' "$log"; then reason=DISPLAY
  elif grep -Eq '^Error: (Login page failed|G008 Inbox request failed)' "$log"; then reason=HTTP
  elif grep -Eq '^(TimeoutError:|[[:space:]]*TimeoutError:)' "$log"; then reason=TIMEOUT
  fi
  printf 'PGR_G014_G008_BROWSER_FAIL %s\n' "$reason"
}
stage() {
  local name="$1"; shift
  if "$@" >"$private/$name.log" 2>&1; then
    printf '%s PASS\n' "$name"
  else
    printf '%s FAIL (raw output not published)\n' "$name" >&2
    # Only controlled test enum, not raw error or browser logs.
    grep -E '^PGR_G014_CHECK_FAIL (GRID|ROWS|DIRECTION|OPTION|LOGIN|STATUS|PAGING|AUTH|UNEXPECTED)_[A-Z0-9_]{1,40}$' "$private/$name.log" | head -n 1 || true
    case "$name" in
      baseline-browser|enabled-browser|disabled-browser) report_g008_browser_failure "$private/$name.log" >&2 ;;
    esac
    return 1
  fi
}
stage build-candidate env PGR_PACKAGE_SOURCE_SHA="$GITHUB_SHA" bash tools/build-production-package.sh
stage build-baseline bash -c 'cd .g014-baseline && PGR_PACKAGE_SOURCE_SHA="$1" bash tools/build-production-package.sh' _ "$BASE"
# Resolve each built package from its own checkout using the builder's release authority.
candidate_version="$(cd "$repo" && php tools/release/release-tool.php current)"
baseline_version="$(cd "$repo/.g014-baseline" && php tools/release/release-tool.php current)"
candidate="$repo/dist/persian-gravityforms-$candidate_version.zip"
baseline="$repo/.g014-baseline/dist/persian-gravityforms-$baseline_version.zip"
test -f "$candidate" -a -f "$baseline"
PGR_SHA="$(sha256sum "$candidate" | cut -d' ' -f1)"
GF_ID=1mnCxBZVDL5qBALXh9CvxEMwIwg-YASCy
GF_FILE=gravityforms-3.1.1.1-source-package.zip
GF_SHA=542f56ae0747f3661d1474996527298027db3fb8ed3e6469a6391aaabf61069b
# The existing canonical package authority supplies the exact Flow package identity.
# Read the existing JSON directly; do not infer alternate sources.
readarray -t flow < <(python3 - <<'PY'
import json
d=json.load(open('tools/compatibility/gravityflow-package.json'))
for k in ('google_drive_file_id','expected_filename','expected_bytes','sha256','plugin_main_file','version'):
 print(d[k])
PY
)
test "${#flow[@]}" -eq 6
test "${flow[5]}" = 3.1.0
test "${flow[3]}" = ac0573b75831380417a21a455176e25eb746d718bbbd0bb70d6da6f48cba5404
download() {
  curl -fsSL --retry 4 --connect-timeout 20 --max-time 180 -o "$2" "https://drive.usercontent.google.com/download?id=$1&export=download&confirm=t"
}
stage download-gf download "$GF_ID" "$R/packages/$GF_FILE"
stage download-flow download "${flow[0]}" "$R/packages/${flow[1]}"
stage verify-gf bash tests/real-integration/verify-package.sh 'Gravity Forms' "$GF_ID" "$R/packages/$GF_FILE" "$GF_FILE" 5300290 "$GF_SHA" gravityforms/gravityforms.php 3.1.1.1 "$private/package.jsonl"
stage verify-flow bash tests/real-integration/verify-package.sh 'Gravity Flow' "${flow[0]}" "$R/packages/${flow[1]}" "${flow[1]}" "${flow[2]}" "${flow[3]}" "${flow[4]}" "${flow[5]}" "$private/package.jsonl"
# All dependency downloads happen before any vendor PHP is loaded.
stage wp-cli curl -fsSL --retry 4 -o "$R/wp-cli.phar" https://raw.githubusercontent.com/wp-cli/builds/ad68e4ad3b29c3d3bdb361e5ed9b37e709123a9b/phar/wp-cli.phar
echo "ce34ddd838f7351d6759068d09793f26755463b4a4610a5a5c0a97b68220d85c  $R/wp-cli.phar" | sha256sum -c - >/dev/null
WPCLI="$R/wp-cli.phar"; WP="$R/wp"
admin_password="$(openssl rand -hex 24)"
viewer_password="$(openssl rand -hex 24)"
echo "::add-mask::$admin_password"; echo "::add-mask::$viewer_password"
corewp() { php "$WPCLI" --path="$WP" "$@"; }
stage wp-download corewp core download --version=6.8.3 --force --skip-content
stage wp-config corewp config create --dbname=wordpress --dbuser=root --dbpass=g014-synthetic-root --dbhost=127.0.0.1:3306 --skip-check
stage wp-install corewp core install --url=http://127.0.0.1:8080 --title='G014 Synthetic' --admin_user=runtime_admin --admin_password="$admin_password" --admin_email=runtime@example.invalid --skip-email
stage wp-home corewp option update home http://127.0.0.1:8080
stage wp-siteurl corewp option update siteurl http://127.0.0.1:8080
stage wp-language corewp language core install fa_IR --activate
mkdir -p "$WP/wp-content/themes/g014-runtime"
printf '/*\nTheme Name: G014 Runtime\nVersion: 1.0.0\n*/\n' >"$WP/wp-content/themes/g014-runtime/style.css"
cat >"$WP/wp-content/themes/g014-runtime/index.php" <<'PHP'
<?php ?><!doctype html><html <?php language_attributes(); ?>>
<head><meta charset="<?php bloginfo('charset'); ?>"><meta name="viewport" content="width=device-width, initial-scale=1"><?php wp_head(); ?></head>
<body <?php body_class(); ?>><main><?php while(have_posts()): the_post(); the_content(); endwhile; ?></main><?php wp_footer(); ?></body></html>
PHP
stage theme corewp theme activate g014-runtime
stage playwright npm install --prefix "$R" --no-save --package-lock=false playwright@1.55.0
stage chromium env PLAYWRIGHT_BROWSERS_PATH="$R/browsers" "$R/node_modules/.bin/playwright" install --with-deps chromium
mkdir -p "$R/tests"
cp tests/real-integration/{g008-flow-inbox-setup-runtime.php,g008-flow-inbox-state.php,g008-flow-inbox-browser.mjs,g014-reciprocal-gpp-warning-browser.mjs} "$R/tests/"
cp tests/g014-gpp/focused-inbox-browser.mjs "$R/tests/"
# Verify ZIP member containment before extraction; do not rewrite vendor archives.
stage package-paths python3 - "$R/packages/$GF_FILE" "$R/packages/${flow[1]}" "$candidate" "$baseline" <<'PY'
import sys,zipfile,pathlib,stat
for p,root in zip(sys.argv[1:],('gravityforms','gravityflow','persian-gravityforms','persian-gravityforms')):
 with zipfile.ZipFile(p) as z:
  for i in z.infolist():
   q=pathlib.PurePosixPath(i.filename)
   if q.is_absolute() or '..' in q.parts or not q.parts or q.parts[0]!=root or '\\' in i.filename or stat.S_ISLNK(i.external_attr>>16):
    raise SystemExit(1)
PY
plugins="$WP/wp-content/plugins"
mkdir -p "$plugins" "$WP/wp-content/mu-plugins" "$WP/wp-content/uploads"
stage unpack-gf unzip -q "$R/packages/$GF_FILE" -d "$plugins"
stage unpack-flow unzip -q "$R/packages/${flow[1]}" -d "$plugins"
stage unpack-base unzip -q "$baseline" -d "$plugins"
test "$(php -r '$x=json_decode(file_get_contents($argv[1]),true);echo $x["source_commit"];' "$plugins/persian-gravityforms/release-manifest.json")" = "$BASE"
# Reuse the pinned disposable MariaDB service, but remove every non-loopback
# interface and main route from its network namespace before loading vendor PHP.
# No host services, DNS, external routes or GitHub token in that namespace.
sudo useradd --system --no-create-home --shell /usr/sbin/nologin pgr-g014
pid="$(docker inspect --format '{{.State.Pid}}' "$DB_CONTAINER")"
test "$pid" -gt 1
test "$(sudo readlink "/proc/$pid/ns/net")" != "$(readlink /proc/self/ns/net)"
mapfile -t links < <(sudo nsenter -t "$pid" -n ip -o link show | awk -F': ' '{print $2}' | cut -d@ -f1)
for iface in "${links[@]}"; do
  [[ "$iface" == lo ]] || sudo nsenter -t "$pid" -n ip link set "$iface" down
done
sudo nsenter -t "$pid" -n ip link set lo up
sudo nsenter -t "$pid" -n ip -4 route flush table main
sudo nsenter -t "$pid" -n ip -6 route flush table main
test "$(sudo nsenter -t "$pid" -n ip -o link show up | awk -F': ' '{print $2}' | cut -d@ -f1)" = lo
sudo nsenter -t "$pid" -n ip -4 route get 192.0.2.1 >/dev/null 2>&1 && exit 1
sudo nsenter -t "$pid" -n ip -6 route get 2001:db8::1 >/dev/null 2>&1 && exit 1
printf '{"login_url":"http://127.0.0.1:8080/wp-login.php"}\n' >"$R/state/manifest.json"
# Test-only explicit host option from a later-registered priority-10 integration.
# It is not a vendor edit or a substitute producer.
cat >"$WP/wp-content/mu-plugins/g014-explicit-option-fixture.php" <<'PHP'
<?php
add_action('wp_loaded',static function(){
 add_filter('gravityflow_js_config_shared',static function($c){
  $v=get_option('pgr_g014_test_override','absent');
  if(!in_array($v,array('true','false'),true)||!is_array($c)||!isset($c['grids'])||!is_array($c['grids']))return $c;
  foreach($c['grids'] as &$g){if(isset($g['grid_options'])&&is_array($g['grid_options']))$g['grid_options']['enableRtl']='true'===$v;}
  unset($g);return $c;
 },10);
});
PHP
chmod a+r "$WP/wp-content/mu-plugins/g014-explicit-option-fixture.php"
chmod 755 "$R"; chmod -R a+rX "$WP" "$R/tests" "$R/node_modules" "$R/browsers"
chmod a+r "$WPCLI"
chmod 700 "$private" "$R/packages"
sudo chown -R pgr-g014:pgr-g014 "$R/home" "$R/state" "$WP/wp-content/mu-plugins" "$WP/wp-content/uploads"
sudo chown root:pgr-g014 "$WP/wp-config.php"; sudo chmod 640 "$WP/wp-config.php"
# PHP/Node/Chromium run unprivileged with only local test credentials, no inherited env.
runtime_path="$(dirname "$(command -v php)"):$(dirname "$(command -v node)"):/usr/local/bin:/usr/bin:/bin"
isolated() {
  sudo nsenter -t "$pid" -n -- runuser -u pgr-g014 -- env -i \
    PATH="$runtime_path" HOME="$R/home" TMPDIR="$R/state/tmp" \
    PLAYWRIGHT_BROWSERS_PATH="$R/browsers" \
    WU008_WP_CLI="$WPCLI" WU008_WP_PATH="$WP" WU008_BASE_URL=http://127.0.0.1:8080 \
    WU008_ADMIN_PASSWORD="$admin_password" WU008_VIEWER_PASSWORD="$viewer_password" \
    WU008_ARTIFACT_DIR="$R/state" WU008_MANIFEST_PATH="$R/state/manifest.json" \
    WU008_PGR_SHA="$GITHUB_SHA" WU008_PGR_PACKAGE_SHA256="$PGR_SHA" \
    WU008_FLOW_VERSION=3.1.0 WU008_FLOW_SHA256="${flow[3]}" PGR_G014_GPP_REF="$GPP" "$@"
}
stage network-preflight isolated python3 - <<'PY'
import os,socket
assert os.geteuid()!=0
with socket.create_connection(('127.0.0.1',3306),timeout=2): pass
for addr in [('192.0.2.1',443),('2001:db8::1',443)]:
 try:
  with socket.create_connection(addr,timeout=1): raise RuntimeError('external connection')
 except OSError: pass
PY
wp() { isolated php "$WPCLI" --path="$WP" "$@"; }
# No vendor bootstrap occurs before successful network preflight.
stage no-cli-opcache isolated php -r 'if(filter_var(ini_get("opcache.enable_cli"),FILTER_VALIDATE_BOOLEAN))exit(1);'
stage activate-baseline wp plugin activate gravityforms gravityflow persian-gravityforms
stage installed-identities wp eval 'if(!defined("GRAVITY_FLOW_VERSION")||GRAVITY_FLOW_VERSION!=="3.1.0"||GFForms::$version!=="3.1.1.1")throw new RuntimeException("host identity");'
stage viewer wp user create g014_reciprocal_viewer viewer@example.invalid --role=subscriber --user_pass="$viewer_password"
stage fixture wp eval-file "$R/tests/g008-flow-inbox-setup-runtime.php" --user=1
stage block-fixture wp eval '$m=json_decode(file_get_contents(getenv("WU008_MANIFEST_PATH")),true);$a=array("selectedFormsJson"=>wp_json_encode(array(array("value"=>(int)$m["g008_flow_form_id"]))),"idColumn"=>true,"lastUpdated"=>true,"dueDate"=>true);$id=wp_insert_post(array("post_type"=>"page","post_status"=>"publish","post_title"=>"G014 synthetic block","post_content"=>"<!-- wp:gravityflow/inbox ".wp_json_encode($a)." /-->"),true);if(is_wp_error($id)||!$id)throw new RuntimeException("fixture");$m["g014_block_url"]=add_query_arg("page_id",$id,home_url("/"));file_put_contents(getenv("WU008_MANIFEST_PATH"),wp_json_encode($m));'
isolated php "$WPCLI" server --path="$WP" --host=127.0.0.1 --port=8080 >"$private/server.log" 2>&1 &
server=$!
stage http-readiness isolated python3 - <<'PY'
import urllib.request,time
for _ in range(40):
 try:
  with urllib.request.urlopen('http://127.0.0.1:8080/wp-login.php',timeout=2) as r:
   if r.status==200: break
 except Exception: time.sleep(1)
else: raise SystemExit(1)
PY
stage baseline-native isolated env G014_PHASE=baseline node "$R/tests/focused-inbox-browser.mjs"
stage baseline-operational isolated env WU008_G008_MODE=enabled php "$WPCLI" --path="$WP" eval-file "$R/tests/g008-flow-inbox-state.php"
stage baseline-browser isolated env WU008_G008_MODE=enabled WU008_PGR_SHA="$BASE" WU008_PGR_PACKAGE_SHA256="$(sha256sum "$baseline" | cut -d' ' -f1)" node "$R/tests/g008-flow-inbox-browser.mjs"
stage baseline-snapshot isolated cp "$R/state/g008-flow-inbox-state-enabled.json" "$R/state/baseline-state.json"
stage deactivate-baseline wp plugin deactivate persian-gravityforms
rm -rf -- "$plugins/persian-gravityforms"
stage unpack-candidate unzip -q "$candidate" -d "$plugins"
chmod -R a+rX "$plugins/persian-gravityforms"
test "$(php -r '$x=json_decode(file_get_contents($argv[1]),true);echo $x["source_commit"];' "$plugins/persian-gravityforms/release-manifest.json")" = "$GITHUB_SHA"
test "$(php -r '$x=json_decode(file_get_contents($argv[1]),true);echo $x["source_tree"];' "$plugins/persian-gravityforms/release-manifest.json")" = "$(git rev-parse HEAD^{tree})"
stage activate-candidate wp plugin activate persian-gravityforms
stage candidate-native isolated env G014_PHASE=candidate node "$R/tests/focused-inbox-browser.mjs"
# The fixture has already enabled this module. Registry returns the WP option-write
# result, which is false on an unchanged value. Assert persisted state instead.
stage enable-jalali wp eval '$before=PGR_Module_Registry::is_enabled("jalali_presentation");$changed=PGR_Module_Registry::set_enabled("jalali_presentation",true);if(!PGR_Module_Registry::is_enabled("jalali_presentation"))throw new RuntimeException("enable readback");echo $before&&!$changed?"already-enabled-noop":"enabled";'
stage enable-jalali-fresh-request wp eval 'if(!PGR_Module_Registry::is_enabled("jalali_presentation"))throw new RuntimeException("enable persistence");'
stage enabled-state isolated env WU008_G008_MODE=enabled php "$WPCLI" --path="$WP" eval-file "$R/tests/g008-flow-inbox-state.php"
stage enabled-browser isolated env WU008_G008_MODE=enabled node "$R/tests/g008-flow-inbox-browser.mjs"
stage disable-jalali wp eval 'if(!PGR_Module_Registry::is_enabled("jalali_presentation"))throw new RuntimeException("missing enabled precondition");PGR_Module_Registry::set_enabled("jalali_presentation",false);if(PGR_Module_Registry::is_enabled("jalali_presentation"))throw new RuntimeException("disable readback");'
stage disable-jalali-fresh-request wp eval 'if(PGR_Module_Registry::is_enabled("jalali_presentation"))throw new RuntimeException("disable persistence");'
stage disabled-state isolated env WU008_G008_MODE=disabled php "$WPCLI" --path="$WP" eval-file "$R/tests/g008-flow-inbox-state.php"
stage disabled-browser isolated env WU008_G008_MODE=disabled node "$R/tests/g008-flow-inbox-browser.mjs"
stage compare-state isolated python3 - "$R/state/baseline-state.json" "$R/state/g008-flow-inbox-state-enabled.json" "$R/state/g008-flow-inbox-state-disabled.json" "$R/state/g014-baseline.json" "$R/state/g014-candidate.json" <<'PY'
import json,sys
a,b,c,x,y=[json.load(open(p)) for p in sys.argv[1:]]
assert a['adapter_registered'] and b['adapter_registered'] and not c['adapter_registered']
for k in ('entries','query_ids','query_total','gravityflow_version','site_timezone','php_default_timezone'):
 assert a[k]==b[k]==c[k], k
assert x==y
PY
# Extra rows only after the existing exact three-entry G008 regression.
stage pagination-fixture wp eval '$m=json_decode(file_get_contents(getenv("WU008_MANIFEST_PATH")),true);$f=(int)$m["g008_flow_form_id"];$api=new Gravity_Flow_API($f);for($i=0;$i<55;$i++){$e=GFAPI::add_entry(array("form_id"=>$f,"created_by"=>1,"1"=>"synthetic-page-".$i));if(is_wp_error($e)||!$e)throw new RuntimeException("fixture");$api->process_workflow($e);}'
stage pagination-auth isolated env G014_PHASE=expanded node "$R/tests/focused-inbox-browser.mjs"
# Reuse the existing reciprocal-warning browser suite with its exact historical GPP reference.
mkdir -p "$plugins/gravity-presentation-profiles"
rsync -a --exclude=.git --exclude=.github .g014-gpp/ "$plugins/gravity-presentation-profiles/"
chmod -R a+rX "$plugins/gravity-presentation-profiles"
stage activate-gpp-reference wp plugin activate gravity-presentation-profiles
stage reciprocal isolated node "$R/tests/g014-reciprocal-gpp-warning-browser.mjs"
stage reciprocal-check isolated python3 - "$R/state/g014-reciprocal-warning-evidence/report.json" "$GITHUB_SHA" "$GPP" <<'PY'
import json,sys
d=json.load(open(sys.argv[1]))
assert d['status']=='PASS' and d['source_pgr']==sys.argv[2] and d['source_gpp']==sys.argv[3]
assert len(d['cases'])==35 and all(c['status']=='PASS' for c in d['cases'])
PY
printf 'G014_FOCUSED_RUNTIME_PASS head=%s baseline=%s GF=%s FLOW=%s candidate_zip=%s\n' "$GITHUB_SHA" "$BASE" "$GF_SHA" "${flow[3]}" "$PGR_SHA"
# No upload-artifact, raw logs, screenshots, manifests, vendor bytes, or public evidence branch.
