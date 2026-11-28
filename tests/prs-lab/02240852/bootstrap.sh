#!/usr/bin/env bash
set -euo pipefail
umask 077
phase(){ printf 'PRS_LAB_PHASE %s\n' "$1"; }
phase IDENTITY
cd "$GITHUB_WORKSPACE/source"
test "$(git rev-parse HEAD)" = "af890bbca1e10b4131bdb2d9acd806d3d5981b9a"
test "$(git rev-parse HEAD^{tree})" = "e8e45e6b3bef4f7f11d93cbe0648e886e4b8b8f4"
export WU008_PGR_SHA="af890bbca1e10b4131bdb2d9acd806d3d5981b9a" WU008_PGR_TREE="e8e45e6b3bef4f7f11d93cbe0648e886e4b8b8f4"
export WU008_ADMIN_PASSWORD="$(openssl rand -hex 24)"
test ! -e "$WU008_WP_PATH" && test ! -e "$WU008_PACKAGE_DIR" && test ! -e "$WU008_ARTIFACT_DIR"
mkdir -p "$WU008_WP_PATH" "$WU008_PACKAGE_DIR" "$WU008_ARTIFACT_DIR"
: > "$WU008_ARTIFACT_DIR/package-verification.jsonl"
php tools/compatibility/gravityflow-package.php env WU008_FLOW > "$PRS_PRIVATE/flow.env"
set -a
source "$PRS_PRIVATE/flow.env"
set +a
phase BUILD
PGR_PACKAGE_SOURCE_SHA="$WU008_PGR_SHA" PGR_PACKAGE_OUTPUT_FILE="$PRS_PRIVATE/package.env" bash tools/build-production-package.sh
read_output(){ sed -n "s/^$1=//p" "$PRS_PRIVATE/package.env"; }
export WU008_PGR_VERSION="$(read_output version)" WU008_PGR_ZIP_NAME="$(read_output zip_name)" WU008_PGR_PACKAGE_SHA256="$(read_output zip_sha)"
test "$(read_output source_head)" = "$WU008_PGR_SHA"
test "$(read_output source_tree)" = "$WU008_PGR_TREE"
test "$WU008_PGR_VERSION" = "4.10.0"
[[ "$WU008_PGR_ZIP_NAME" =~ ^[a-zA-Z0-9._-]+\.zip$ ]]
[[ "$WU008_PGR_PACKAGE_SHA256" =~ ^[a-f0-9]{64}$ ]]
echo "$WU008_PGR_PACKAGE_SHA256  dist/$WU008_PGR_ZIP_NAME" | sha256sum -c -
phase CORE
set -euo pipefail
curl -L --fail --retry 4 --retry-all-errors --retry-delay 2 -o "$WU008_WP_CLI" https://raw.githubusercontent.com/wp-cli/builds/ad68e4ad3b29c3d3bdb361e5ed9b37e709123a9b/phar/wp-cli.phar
echo "ce34ddd838f7351d6759068d09793f26755463b4a4610a5a5c0a97b68220d85c  $WU008_WP_CLI" | sha256sum -c -
php "$WU008_WP_CLI" core download --path="$WU008_WP_PATH" --version=6.8.3 --force --skip-content
php "$WU008_WP_CLI" config create --path="$WU008_WP_PATH" --dbname=wordpress --dbuser=root --dbpass=wu008-root --dbhost=127.0.0.1:3306 --skip-check
php "$WU008_WP_CLI" core install --path="$WU008_WP_PATH" --url="$WU008_BASE_URL" --title='WU008 Real Integration' --admin_user=runtime_admin --admin_password="$WU008_ADMIN_PASSWORD" --admin_email='runtime@example.invalid' --skip-email
php "$WU008_WP_CLI" option update home "$WU008_BASE_URL" --path="$WU008_WP_PATH"
php "$WU008_WP_CLI" option update siteurl "$WU008_BASE_URL" --path="$WU008_WP_PATH"
test "$(php "$WU008_WP_CLI" option get home --path="$WU008_WP_PATH")" = "$WU008_BASE_URL"
test "$(php "$WU008_WP_CLI" option get siteurl --path="$WU008_WP_PATH")" = "$WU008_BASE_URL"
test "$(php "$WU008_WP_CLI" core version --path="$WU008_WP_PATH")" = "6.8.3"
php "$WU008_WP_CLI" language core install fa_IR --activate --path="$WU008_WP_PATH"
test "$(php "$WU008_WP_CLI" option get WPLANG --path="$WU008_WP_PATH")" = "fa_IR"
php "$WU008_WP_CLI" core verify-checksums --path="$WU008_WP_PATH" --version=6.8.3 --locale=en_US
set -euo pipefail
theme="$WU008_WP_PATH/wp-content/themes/wu008-runtime"
mkdir -p "$theme"
cat > "$theme/style.css" <<'CSS'
/*
Theme Name: WU008 Runtime
Version: 1.0.0
*/
CSS
cat > "$theme/index.php" <<'PHP'
<?php
?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
  <meta charset="<?php bloginfo( 'charset' ); ?>">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<main><?php while ( have_posts() ) : the_post(); the_content(); endwhile; ?></main>
<?php wp_footer(); ?>
</body>
</html>
PHP
php "$WU008_WP_CLI" theme activate wu008-runtime --path="$WU008_WP_PATH"
phase PACKAGES
set -euo pipefail
download() {
  local file_id="$1" output="$2"
  curl -L --fail --retry 4 --retry-delay 2 --retry-max-time 60 --retry-connrefused --connect-timeout 20 --max-time 180 \
    -o "$output" "https://drive.usercontent.google.com/download?id=${file_id}&export=download&confirm=t"
}
download "$WU008_GF_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_GF_FILE"
download "$WU008_FLOW_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_FLOW_FILE"
download "$WU008_VIEW_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_VIEW_FILE"
download "$WU008_PERKS_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_PERKS_FILE"
download "$WU008_FUP_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_FUP_FILE"
download "$WU008_ADVS_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_ADVS_FILE"
set -euo pipefail
evidence="$WU008_ARTIFACT_DIR/package-verification.jsonl"
tests/real-integration/verify-package.sh "Gravity Forms" "$WU008_GF_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_GF_FILE" "$WU008_GF_FILE" "$WU008_GF_SIZE" "$WU008_GF_SHA256" "gravityforms/gravityforms.php" "$WU008_GF_VERSION" "$evidence"
tests/real-integration/verify-package.sh "Gravity Flow" "$WU008_FLOW_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_FLOW_FILE" "$WU008_FLOW_FILE" "$WU008_FLOW_SIZE" "$WU008_FLOW_SHA256" "$WU008_FLOW_MAIN_FILE" "$WU008_FLOW_VERSION" "$evidence"
tests/real-integration/verify-package.sh "GravityView" "$WU008_VIEW_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_VIEW_FILE" "$WU008_VIEW_FILE" "$WU008_VIEW_SIZE" "$WU008_VIEW_SHA256" "gravityview/gravityview.php" "$WU008_VIEW_VERSION" "$evidence"
tests/real-integration/verify-package.sh "Gravity Perks" "$WU008_PERKS_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_PERKS_FILE" "$WU008_PERKS_FILE" "$WU008_PERKS_SIZE" "$WU008_PERKS_SHA256" "gravityperks/gravityperks.php" "$WU008_PERKS_VERSION" "$evidence"
tests/real-integration/verify-package.sh "GP File Upload Pro" "$WU008_FUP_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_FUP_FILE" "$WU008_FUP_FILE" "$WU008_FUP_SIZE" "$WU008_FUP_SHA256" "gp-file-upload-pro/gp-file-upload-pro.php" "$WU008_FUP_VERSION" "$evidence"
tests/real-integration/verify-package.sh "GP Advanced Select" "$WU008_ADVS_FILE_ID" "$WU008_PACKAGE_DIR/$WU008_ADVS_FILE" "$WU008_ADVS_FILE" "$WU008_ADVS_SIZE" "$WU008_ADVS_SHA256" "gp-advanced-select/gp-advanced-select.php" "$WU008_ADVS_VERSION" "$evidence"
test "$(wc -l < "$evidence")" -eq 6
phase BROWSER
export PLAYWRIGHT_BROWSERS_PATH=/tmp/prs-lab-browsers
test "$(node --version)" = v22.19.0
npm install --ignore-scripts --no-save --package-lock=false playwright@1.55.0
node -e "if(require('playwright/package.json').version!=='1.55.0')process.exit(1)"
./node_modules/.bin/playwright install --with-deps chromium
phase OFFICIAL_RELEASE
export PRS_RELEASE_AVAILABLE=1
for asset in vazir-font-wp-1.5.0.zip vazir-font-wp-1.5.0.zip.sha256 release-manifest.json; do
  if ! curl --silent --show-error --fail --location --retry 2 --connect-timeout 20 --max-time 120 -o "$WU008_PACKAGE_DIR/$asset" "https://github.com/rezahh107/Vazir/releases/download/v1.5.0/$asset"; then PRS_RELEASE_AVAILABLE=0; fi
done
if ! node tests/real-integration/vazir-release-verify.mjs "$WU008_PACKAGE_DIR" >/dev/null; then PRS_RELEASE_AVAILABLE=0; fi
echo "PRS_LAB_RELEASE $PRS_RELEASE_AVAILABLE"
phase ISOLATION
test ! -e /tmp/prs-lab-source
mkdir -m 700 /tmp/prs-lab-source
cp -a . /tmp/prs-lab-source/
lab="$GITHUB_WORKSPACE/lab/tests/prs-lab/02240852/"
cp "$lab/instrumented-expanded.mjs" /tmp/prs-lab-source/tests/real-integration/g013-expanded-browser.mjs
cp "$lab/instrumented-core.mjs" /tmp/prs-lab-source/tests/real-integration/vazir-coexistence-browser.mjs
cp "$lab/instrumented-runner.sh" /tmp/prs-lab-source/tests/real-integration/g013-run-licensed.sh
cp "$lab/actor.php" /tmp/prs-lab-source/.prs-actor.php
cp "$lab/db-state.php" /tmp/prs-lab-source/.prs-db.php
cp "$lab/runtime.sh" /tmp/prs-lab-source/.prs-runtime.sh
cd /tmp/prs-lab-source
node --check tests/real-integration/g013-expanded-browser.mjs
node --check tests/real-integration/vazir-coexistence-browser.mjs
php -l .prs-actor.php
php -l .prs-db.php
bash -n tests/real-integration/g013-run-licensed.sh
bash -n .prs-runtime.sh
sudo useradd --create-home --shell /bin/bash prsprobe
uid="$(id -u prsprobe)"
test "$uid" -ne 0
sudo chown -R prsprobe:prsprobe /tmp/prs-lab-source "$WU008_WP_PATH" "$WU008_PACKAGE_DIR" "$WU008_ARTIFACT_DIR" "$PLAYWRIGHT_BROWSERS_PATH" "$WU008_WP_CLI"
sudo chmod 700 /tmp/prs-lab-source "$WU008_WP_PATH" "$WU008_PACKAGE_DIR" "$WU008_ARTIFACT_DIR"
sudo iptables -I OUTPUT 1 -m owner --uid-owner "$uid" -j REJECT
sudo iptables -I OUTPUT 1 -m owner --uid-owner "$uid" -d 127.0.0.1/32 -j ACCEPT
sudo iptables -I OUTPUT 1 -m owner --uid-owner "$uid" -m conntrack --ctorigdst 127.0.0.1 -j ACCEPT
sudo ip6tables -I OUTPUT 1 -m owner --uid-owner "$uid" -j REJECT
sudo ip6tables -I OUTPUT 1 -m owner --uid-owner "$uid" -d ::1/128 -j ACCEPT
sudo iptables -C OUTPUT -m owner --uid-owner "$uid" -j REJECT
sudo ip6tables -C OUTPUT -m owner --uid-owner "$uid" -j REJECT
phase RUNTIME
vars=(PATH="$PATH" HOME=/home/prsprobe LC_ALL=C.UTF-8 TZ=UTC PLAYWRIGHT_BROWSERS_PATH="$PLAYWRIGHT_BROWSERS_PATH" PRS_RELEASE_AVAILABLE="$PRS_RELEASE_AVAILABLE")
for k in WU008_WP_PATH WU008_PACKAGE_DIR WU008_ARTIFACT_DIR WU008_MANIFEST_PATH WU008_BASE_URL WU008_WP_CLI WU008_ADMIN_PASSWORD WU008_PGR_SHA WU008_PGR_TREE WU008_PGR_VERSION WU008_PGR_ZIP_NAME WU008_PGR_PACKAGE_SHA256 WU008_GF_VERSION WU008_GF_FILE WU008_GF_SHA256 WU008_FLOW_VERSION WU008_FLOW_FILE WU008_FLOW_SHA256 WU008_VIEW_VERSION WU008_VIEW_FILE WU008_VIEW_SHA256 WU008_PERKS_VERSION WU008_PERKS_FILE WU008_PERKS_SHA256 WU008_FUP_VERSION WU008_FUP_FILE WU008_FUP_SHA256 WU008_ADVS_VERSION WU008_ADVS_FILE WU008_ADVS_SHA256; do vars+=("$k=${!k}"); done
sudo -u prsprobe -- env -i "${vars[@]}" bash --noprofile --norc /tmp/prs-lab-source/.prs-runtime.sh
