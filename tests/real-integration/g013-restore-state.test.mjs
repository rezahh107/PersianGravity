import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const helper=fileURLToPath(new URL('./g013-restore-state.sh',import.meta.url));
const witness=fileURLToPath(new URL('./g013-effective-options.php',import.meta.url));

test('restore witness re-reads current uploads and database export; preserve actual file modes',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'g013-state-'));
  try{
    const script=String.raw`set -euo pipefail
source "$1"
root="$2"; WU008_WP_PATH="$root/wp"; WU008_PACKAGE_DIR="$root/packages"
mkdir -p "$WU008_WP_PATH/wp-content/uploads" "$WU008_PACKAGE_DIR"
chmod 755 "$WU008_WP_PATH/wp-content/uploads"
printf 'hello\000world\n' > "$WU008_WP_PATH/wp-content/uploads/f"
chmod 644 "$WU008_WP_PATH/wp-content/uploads/f"
ln -s f "$WU008_WP_PATH/wp-content/uploads/link"
snapshot="$WU008_PACKAGE_DIR/baseline.sql"; uploads="$WU008_PACKAGE_DIR/baseline.tar"
live="$root/fixture.sql"
printf 'CREATE TABLE a;\nINSERT INTO a VALUES (1);\n' > "$live"
# Synthetic export seam only; native tar, cmp and permissions are real.
wp(){
  [[ "$1 $2" == 'db export' && "$*" == *'--lock-all-tables'* && "$*" == *'--order-by-primary'* ]] || return 9
  [[ "$EXPORT_MODE" != fail ]] || return 8
  if [[ "$EXPORT_MODE" == empty ]]; then : > "$3"; else cp "$live" "$3"; fi
}
reject(){
  if g013_verify_restored_state BASELINE_fa_IR; then echo 'FALSE GREEN' >&2; exit 1; fi
  test "$(cat "$WU008_PACKAGE_DIR/g013-stage")" = "BASELINE_fa_IR_$1"
}
# Recovery must not erase the first failure's stage.
reject_cleanup(){
  if g013_verify_restored_state; then echo 'FALSE GREEN' >&2; exit 1; fi
  test "$(cat "$WU008_PACKAGE_DIR/g013-stage")" = "$1"
}
EXPORT_MODE=normal
g013_capture_database "$snapshot"; g013_capture_uploads "$uploads"
rm -rf "$WU008_WP_PATH/wp-content/uploads"; umask 077
tar -C "$WU008_WP_PATH/wp-content" -xf "$uploads"
if [[ $(id -u) != 0 ]]; then reject UPLOADS_COMPARE; fi
rm -rf "$WU008_WP_PATH/wp-content/uploads"; g013_restore_uploads
g013_verify_restored_state PRECHECK
test "$(cat "$WU008_PACKAGE_DIR/g013-stage")" = PRECHECK_STATE_TEMP_CLEANUP
test "$(stat -c '%a' "$WU008_WP_PATH/wp-content/uploads/f")" = 644
printf 'CREATE TABLE extra;\n' >> "$live"; reject DB_COMPARE; reject_cleanup BASELINE_fa_IR_DB_COMPARE; cp "$snapshot" "$live"
EXPORT_MODE=fail; reject DB_CAPTURE; EXPORT_MODE=empty; reject DB_CAPTURE; EXPORT_MODE=normal
printf extra > "$WU008_WP_PATH/wp-content/uploads/extra"; reject UPLOADS_COMPARE
rm -rf "$WU008_WP_PATH/wp-content/uploads"; g013_restore_uploads
printf changed >> "$WU008_WP_PATH/wp-content/uploads/f"; reject UPLOADS_COMPARE
rm -rf "$WU008_WP_PATH/wp-content/uploads"; g013_restore_uploads
rm "$WU008_WP_PATH/wp-content/uploads/link"; ln -s missing "$WU008_WP_PATH/wp-content/uploads/link"; reject UPLOADS_COMPARE
rm -rf "$WU008_WP_PATH/wp-content/uploads"; g013_restore_uploads
g013_verify_restored_state`;
    const r=spawnSync('bash',['-c',script,'fixture',helper,root],{encoding:'utf8'});
    assert.equal(r.status,0,r.stderr);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('effective options witness compares the API and raw DB values; only Vazir may differ',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'g013-options-'));
  try{
    // PHP API stubs prove predicate and consumer only, not WordPress/cache runtime.
    const shim=path.join(root,'shim.php');
    fs.writeFileSync(shim,`<?php
    define('ABSPATH',__DIR__); define('ARRAY_A','ARRAY_A');
    $settings=array('gravity_flow_inbox_rtl'=>false,'stable'=>true);
    $plugins=array('gravityforms/gravityforms.php','persian-gravityforms/persian-gravityforms.php');
    if(getenv('G013_EFFECTIVE_PROFILE')==='WITH_VAZIR')$plugins[]='vazir-font-wp/vazir-font-wp.php';
    $mode=getenv('CONTROL');
    if($mode==='extra-plugin')$plugins[]='other/other.php';
    if($mode==='missing-vazir')array_pop($plugins);
    if($mode==='g014')$settings['gravity_flow_inbox_rtl']=true;
    if($mode==='changed-settings')$settings['stable']=false;
    $raw=array('pgr_settings'=>$settings,'active_plugins'=>$plugins);
    $effective=$raw;
    if($mode==='stale-cache')$effective['pgr_settings']['stable']=false;
    function get_user_by($k,$v){return (object)array('ID'=>1);}
    function get_locale(){return getenv('CONTROL')==='wrong-locale'?'fr_FR':getenv('G013_EFFECTIVE_LOCALE');}
    function get_user_locale($u){return getenv('G013_EFFECTIVE_LOCALE');}
    function get_option($k){global $effective;return $effective[$k];}
    function maybe_unserialize($v){return unserialize($v);}
    class FixtureDb{public $options='wp_options';function prepare($s,$k){return $k;}function get_row($k,$t){global $raw;return array('option_value'=>serialize($raw[$k]));}}
    $wpdb=new FixtureDb();require $argv[1];`);
    const script=String.raw`set -euo pipefail
source "$1"; WU008_PACKAGE_DIR="$2"; export FIXTURE="$3" WITNESS="$4" CONTROL="$5"
wp(){ [[ "$1 $2" == 'eval-file tests/real-integration/g013-effective-options.php' ]] || return 9; php "$FIXTURE" "$WITNESS"; }
g013_effective_options "$6" "$7" "$8"`;
    const run=(mode,profile,locale,action)=>spawnSync('bash',['-c',script,'fixture',helper,root,shim,witness,mode,profile,locale,action],{encoding:'utf8'});
    const stage=()=>fs.readFileSync(path.join(root,'g013-stage'),'utf8').trim();
    assert.notEqual(run('normal','WITH_VAZIR','fa_IR','compare').status,0,'no reference');
    assert.equal(stage(),'WITH_VAZIR_fa_IR_OPTIONS_COMPARE');
    assert.equal(run('normal','BASELINE','fa_IR','establish').status,0);
    assert.equal(run('normal','BASELINE','fa_IR','compare').status,0);
    assert.equal(run('normal','WITH_VAZIR','fa_IR','compare').status,0);
    assert.notEqual(run('changed-settings','BASELINE','fa_IR','establish').status,0,'cannot overwrite reference');
    for(const mode of ['extra-plugin','missing-vazir','g014','changed-settings','stale-cache','wrong-locale']){
      assert.notEqual(run(mode,'WITH_VAZIR','fa_IR','compare').status,0,mode);
      assert.equal(stage(),'WITH_VAZIR_fa_IR_OPTIONS_'+(['extra-plugin','changed-settings'].includes(mode)?'COMPARE':'READ'),mode);
    }
    assert.equal(run('normal','BASELINE','en_US','establish').status,0);
    assert.equal(run('normal','WITH_VAZIR','en_US','compare').status,0);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});
