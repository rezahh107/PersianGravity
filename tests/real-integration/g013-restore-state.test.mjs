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

// Use the actual product semantics, never a fixture-defined G014 OFF value.
const rtlSource=fileURLToPath(new URL('../../includes/pgr-gravity-flow-inbox-rtl-status.php',import.meta.url));
const modulesSource=fileURLToPath(new URL('../../includes/class-pgr-module-registry.php',import.meta.url));
function withEffectiveFixture(fn){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'g013-options-'));
  try{
    // Only the WordPress/DB boundary is synthetic. The two PGR APIs and the
    // witness itself are actual repository code. No runtime/cache proof implied.
    const shim=path.join(root,'shim.php');
    fs.writeFileSync(shim,`<?php
    define('ABSPATH',__DIR__); define('ARRAY_A','ARRAY_A');
    $settings=array('gravity_flow_inbox_rtl'=>0,'stable'=>true);
    $plugins=array('gravityforms/gravityforms.php','persian-gravityforms/persian-gravityforms.php');
    $modules=array('schema_version'=>1,'states'=>array('jalali_presentation'=>true));
    if(getenv('G013_EFFECTIVE_PROFILE')==='WITH_VAZIR')$plugins[]='vazir-font-wp/vazir-font-wp.php';
    $mode=getenv('CONTROL');
    if($mode==='extra-plugin')$plugins[]='other/other.php';
    if($mode==='missing-vazir')array_pop($plugins);
    if($mode==='duplicate-vazir')$plugins[]='vazir-font-wp/vazir-font-wp.php';
    if($mode==='g014')$settings['gravity_flow_inbox_rtl']=1;
    if($mode==='g014-false')$settings['gravity_flow_inbox_rtl']=false;
    if($mode==='g014-string')$settings['gravity_flow_inbox_rtl']='0';
    if($mode==='g014-null')$settings['gravity_flow_inbox_rtl']=null;
    if($mode==='changed-settings')$settings['stable']=false;
    if($mode==='changed-modules')$modules['states']['jalali_presentation']=false;
    if($mode==='empty-settings')$settings=array();
    if($mode==='scalar-settings')$settings='invalid';
    $raw=array('pgr_settings'=>$settings,'pgr_modules'=>$modules,'active_plugins'=>$plugins);
    if(in_array($mode,array('missing-settings','stale-absent-settings','db-error-settings'),true))unset($raw['pgr_settings']);
    if(in_array($mode,array('missing-modules','stale-absent-modules','db-error-modules'),true))unset($raw['pgr_modules']);
    if($mode==='missing-plugins')unset($raw['active_plugins']);
    $effective=$raw;
    if($mode==='stale-cache')$effective['pgr_settings']['stable']=false;
    if($mode==='stale-absent-settings')$effective['pgr_settings']=array();
    if($mode==='stale-absent-modules')$effective['pgr_modules']=array();
    if($mode==='stale-modules')$effective['pgr_modules']['states']['jalali_presentation']=false;
    if($mode==='stale-missing-settings')unset($effective['pgr_settings']);
    function get_user_by($k,$v){return (object)array('ID'=>1);}
    function get_locale(){return getenv('CONTROL')==='wrong-locale'?'fr_FR':getenv('G013_EFFECTIVE_LOCALE');}
    function get_user_locale($u){return getenv('CONTROL')==='wrong-user-locale'?'fr_FR':getenv('G013_EFFECTIVE_LOCALE');}
    // Host API stub returns real DateTimeZone instances (not a product claim).
    function wp_timezone(){
      $mode=getenv('CONTROL');
      if($mode==='timezone-unavailable')return null;
      if($mode==='timezone-invalid')return new DateTimeZone('G013/Invalid');
      return new DateTimeZone($mode==='timezone-utc'?'UTC':($mode==='timezone-offset'?'+03:30':'Asia/Tehran'));
    }
    function get_option($k,$default=false){global $effective;return array_key_exists($k,$effective)?$effective[$k]:$default;}
    function maybe_unserialize($v){return unserialize($v);}
    class FixtureDb {
      public $options='wp_options';public $last_error='';
      function prepare($s,$k){return $k;}
      function get_row($k,$t){
        global $raw,$mode;
        $errors=array('db-error-settings'=>'pgr_settings','db-error-modules'=>'pgr_modules','db-error-plugins'=>'active_plugins');
        $this->last_error=isset($errors[$mode])&&$errors[$mode]===$k?'SYNTHETIC_DB_ERROR':'';
        return $this->last_error!==''||!array_key_exists($k,$raw)?null:array('option_value'=>serialize($raw[$k]));
      }
    }
    $wpdb=new FixtureDb();require $argv[2];require $argv[3];require $argv[1];`);
    const script=String.raw`set -euo pipefail
source "$1"; WU008_PACKAGE_DIR="$2"; export FIXTURE="$3" WITNESS="$4" CONTROL="$5" RTL_SOURCE="$9" MODULES_SOURCE="${'${10}'}"
wp(){ [[ "$1 $2" == 'eval-file tests/real-integration/g013-effective-options.php' ]] || return 9; php "$FIXTURE" "$WITNESS" "$RTL_SOURCE" "$MODULES_SOURCE"; }
g013_effective_options "$6" "$7" "$8"`;
    const run=(mode,profile='BASELINE',locale='fa_IR',action='establish')=>spawnSync('bash',['-c',script,'fixture',helper,root,shim,witness,mode,profile,locale,action,rtlSource,modulesSource],{encoding:'utf8'});
    const stage=()=>fs.readFileSync(path.join(root,'g013-stage'),'utf8').trim();
    const reference=locale=>path.join(root,'g013-effective-'+locale+'.bin');
    const readReference=locale=>{
      const r=spawnSync('php',['-r','echo json_encode(unserialize(file_get_contents($argv[1])));',reference(locale)],{encoding:'utf8'});
      assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
    };
    // Execute the actual profile tail and producer failure handler from the
    // runner. Only the browser action and the WP/DB boundary are synthetic.
    const runExpanded=(profile,locale,mode,rc)=>{
      const runner=fs.readFileSync(new URL('./g013-run-licensed.sh',import.meta.url),'utf8');
      const capture=runner.match(/^capture_expanded\(\) \{\n[\s\S]*?^\}/m)?.[0];
      const marker='  phase "'+profile+'_${locale}_EXPANDED"\n';
      const start=runner.indexOf(marker),end=runner.indexOf('\ndone',start);
      assert.ok(capture&&start>=0&&end>start,'actual profile boundary');
      const entry=script.slice(0,script.lastIndexOf('g013_effective_options "$6"'));
      const code=entry+`locale="$7"; expanded_failed=0
phase(){ :; }
EXPANDED_CONTROL="${'${11}'}"; EXPANDED_RC="${'${12}'}"
node(){ export CONTROL="$EXPANDED_CONTROL"; return "$EXPANDED_RC"; }
`+capture+'\n'+runner.slice(start,end)+'\nprintf "expanded_failed=%s\\n" "$expanded_failed"';
      return spawnSync('bash',['-c',code,'fixture',helper,root,shim,witness,'normal',profile,locale,'compare',rtlSource,modulesSource,mode,String(rc)],{encoding:'utf8'});
    };
    fn({run,stage,reference,readReference,runExpanded});
  }finally{fs.rmSync(root,{recursive:true,force:true});}
}
test('effective options witness compares actual PGR APIs and raw DB values; only Vazir may differ',()=>withEffectiveFixture(({run,stage,readReference})=>{
  assert.notEqual(run('normal','WITH_VAZIR','fa_IR','compare').status,0,'no reference');
  assert.equal(stage(),'WITH_VAZIR_fa_IR_OPTIONS_COMPARE');
  assert.equal(run('normal').status,0);
  assert.equal(run('normal','BASELINE','fa_IR','compare').status,0);
  assert.equal(run('normal','WITH_VAZIR','fa_IR','compare').status,0);
  assert.equal(readReference('fa_IR').g014_requested,'off');
  assert.equal(readReference('fa_IR').module_states.jalali_presentation,true);
  assert.notEqual(run('changed-settings','BASELINE','fa_IR','establish').status,0,'cannot overwrite reference');
  for(const mode of ['extra-plugin','changed-settings','changed-modules','missing-settings','missing-modules']){
    assert.notEqual(run(mode,'WITH_VAZIR','fa_IR','compare').status,0,mode);
    assert.equal(stage(),'WITH_VAZIR_fa_IR_OPTIONS_COMPARE',mode);
  }
  assert.equal(run('normal','BASELINE','en_US','establish').status,0);
  assert.equal(run('normal','WITH_VAZIR','en_US','compare').status,0);
}));
for(const mode of ['missing-settings','empty-settings','missing-modules'])test('effective options admit valid '+mode+' without modifying saved data',()=>withEffectiveFixture(({run,readReference})=>{
  assert.equal(run(mode).status,0,mode);
  assert.equal(run(mode,'WITH_VAZIR','fa_IR','compare').status,0,mode);
  const d=readReference('fa_IR');
  assert.equal(d.g014_requested,'off');
  if(mode==='missing-settings')assert.deepEqual(d.pgr_settings,{present:false,stored:null,effective:[]});
  if(mode==='empty-settings')assert.deepEqual(d.pgr_settings,{present:true,stored:[],effective:[]});
  if(mode==='missing-modules'){
    assert.deepEqual(d.pgr_modules,{present:false,stored:null,effective:null});
    assert.equal(d.module_states.jalali_presentation,false);
  }
}));
for(const [mode,reason] of [
  ['g014','G014'],['g014-false','G014'],['g014-string','G014'],['g014-null','G014'],
  ['scalar-settings','SETTINGS_DB'],['db-error-settings','SETTINGS_DB'],['db-error-modules','MODULES_DB'],['db-error-plugins','PLUGINS_DB'],
  ['stale-cache','SETTINGS_API'],['stale-absent-settings','SETTINGS_API'],['stale-missing-settings','SETTINGS_API'],
  ['stale-modules','MODULES_API'],['stale-absent-modules','MODULES_API'],['missing-plugins','PLUGINS_DB'],
  ['missing-vazir','ACTIVE'],['duplicate-vazir','ACTIVE'],['wrong-locale','LOCALE'],['wrong-user-locale','LOCALE']
])test('effective options reject '+mode+' at bounded '+reason,()=>withEffectiveFixture(({run,stage,reference})=>{
  // Establish neither a false positive reference nor a spurious compare PASS.
  const profile=['missing-vazir','duplicate-vazir'].includes(mode)?'WITH_VAZIR':'BASELINE';
  const r=run(mode,profile);
  assert.notEqual(r.status,0,mode);assert.equal(fs.existsSync(reference('fa_IR')),false,mode);
  assert.equal(stage(),profile+'_fa_IR_OPTIONS_'+reason,mode);
}));

test('effective timezone drift rejects UTC and same-current-offset but different rule identity',()=>withEffectiveFixture(({run,stage,readReference})=>{
  assert.equal(run('normal').status,0);
  assert.equal(readReference('fa_IR').timezone,'Asia/Tehran');
  for(const mode of ['timezone-utc','timezone-offset']){
    const result=run(mode,'WITH_VAZIR','fa_IR','compare');
    assert.notEqual(result.status,0,mode);
    assert.equal(stage(),'WITH_VAZIR_fa_IR_OPTIONS_COMPARE',mode);
  }
  assert.equal(run('normal','WITH_VAZIR','fa_IR','compare').status,0);
  assert.equal(run('timezone-offset','BASELINE','en_US','establish').status,0);
  assert.equal(readReference('en_US').timezone,'+03:30');
  assert.equal(run('timezone-offset','WITH_VAZIR','en_US','compare').status,0);
}));
for(const mode of ['timezone-unavailable','timezone-invalid'])test('effective timezone rejects '+mode,()=>withEffectiveFixture(({run,stage,reference})=>{
  assert.notEqual(run(mode).status,0);
  assert.equal(stage(),'BASELINE_fa_IR_OPTIONS_TIMEZONE');
  assert.equal(fs.existsSync(reference('fa_IR')),false);
}));

for(const profile of ['BASELINE','WITH_VAZIR'])for(const locale of ['fa_IR','en_US'])test('post Expanded '+profile+' '+locale+' observes drift before restoration even on producer failure',()=>withEffectiveFixture(({run,stage,runExpanded})=>{
  assert.equal(run('normal','BASELINE',locale,'establish').status,0);
  for(const producerRc of [0,7]){
    const healthy=runExpanded(profile,locale,'normal',producerRc);
    assert.equal(healthy.status,0,healthy.stderr);
    assert.match(healthy.stdout,new RegExp('expanded_failed='+(producerRc?1:0)));
    for(const mode of ['changed-modules','timezone-utc']){
      const bad=runExpanded(profile,locale,mode,producerRc);
      assert.notEqual(bad.status,0,mode);
      assert.equal(stage(),profile+'_'+locale+'_OPTIONS_COMPARE');
      assert.doesNotMatch(bad.stdout,/expanded_failed=/);
    }
  }
}));
