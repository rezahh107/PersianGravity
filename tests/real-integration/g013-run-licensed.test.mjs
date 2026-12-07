import './g013-inbox-live.test.mjs';
import test from 'node:test';
import './g013-restore-state.test.mjs';
import './g013-stage-consumer.test.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const runner=fs.readFileSync(new URL('./g013-run-licensed.sh',import.meta.url),'utf8');
const fn=name=>runner.match(new RegExp('^'+name+'\\(\\) \\{\\n[\\s\\S]*?^\\}','m'))?.[0];
const bash=(script,args,options={})=>spawnSync('bash',['-c',script,'fixture',...args],{encoding:'utf8',...options});

test('cleanup reports failure of each operation and still attempts later recovery steps',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-cleanup-'));
  try{
    const wp=path.join(dir,'wp');
    const plugin=path.join(wp,'wp-content/plugins/vazir-font-wp');
    fs.mkdirSync(plugin,{recursive:true});
    const trace=path.join(dir,'trace');
    const steps=['deactivate','import','remove-plugin','remove-uploads','extract','verify','flush'];
    const cleanup=fn('cleanup');
    assert.ok(cleanup);
    const script=`set -euo pipefail
WU008_WP_PATH="$1"; TRACE="$2"; FAIL="$3"; ORIGINAL_RC="$4"
snapshot=fixture.sql; uploads=fixture.tar
step() { printf '%s\\n' "$1" >> "$TRACE"; [[ "$FAIL" != "$1" ]]; }
wp() { case "$1 $2" in 'plugin deactivate') step deactivate;; 'db import') step import;; 'cache flush') step flush;; *) exit 99;; esac; }
rm() { case "$2" in */plugins/vazir-font-wp) step remove-plugin;; */uploads) step remove-uploads;; *) exit 99;; esac; }
g013_restore_uploads() { step extract; }
g013_verify_restored_state() { step verify; }
phase() { printf '%s\\n' "$1" > "$TRACE.phase"; }
${cleanup}
trap cleanup EXIT
exit "$ORIGINAL_RC"`;
    const run=(failure,code,expected,expectedSteps=steps)=>{
      fs.writeFileSync(trace,'');
      fs.writeFileSync(trace+'.phase','PRIMARY');
      const result=bash(script,[wp,trace,failure,String(code)]);
      assert.equal(result.status,expected,`failure=${failure} original=${code}: ${result.stderr}`);
      assert.deepEqual(fs.readFileSync(trace,'utf8').trim().split('\n'),expectedSteps);
      assert.equal(fs.readFileSync(trace+'.phase','utf8').trim(),failure!=='none'&&expected===1&&code===0?'CLEANUP_FAILED':'PRIMARY');
    };
    run('none',0,0); run('none',7,7);
    for(const step of steps){run(step,0,1);run(step,7,1);}
    fs.rmdirSync(plugin);
    run('deactivate',0,0,steps.slice(1));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('actual ZIP check rejects missing, damaged and contaminated archives and accepts clean archive',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-zip-'));
  try{
    fs.mkdirSync(path.join(dir,'dist'));
    const payload='G013_SYNTHETIC_CRC_FIXTURE';
    fs.writeFileSync(path.join(dir,'ordinary.txt'),payload);
    fs.writeFileSync(path.join(dir,'vazirmatn-fixture.woff2'),'synthetic');
    const zip=(name,file)=>{
      const result=spawnSync('zip',['-0','-q','dist/'+name,file],{cwd:dir,encoding:'utf8'});
      assert.equal(result.status,0,result.stderr);
    };
    zip('clean.zip','ordinary.txt'); zip('contaminated.zip','vazirmatn-fixture.woff2');
    const damaged=fs.readFileSync(path.join(dir,'dist/clean.zip'));
    const offset=damaged.indexOf(payload);
    assert.ok(offset>=0);
    damaged[offset]^=1;
    fs.writeFileSync(path.join(dir,'dist/damaged.zip'),damaged);
    fs.writeFileSync(path.join(dir,'dist/notzip.zip'),'not a zip');
    // Exercise the actual selected runner check; the historical block is also
    // executable here as a rejecting control against the old implementation.
    const actual=fn('verify_package_integrity');
    const legacy=runner.match(/^phase PACKAGE_INTEGRITY\n[\s\S]*?(?=^phase EXPANDED_VALIDATION)/m)?.[0];
    assert.ok(actual||legacy);
    const script='set -euo pipefail\nWU008_PGR_ZIP_NAME="$1"; phase() { :; }\n'+(actual?actual+'\nverify_package_integrity':legacy);
    for(const [name,expected] of [['clean.zip',0],['contaminated.zip',1],['missing.zip',1],['damaged.zip',1],['notzip.zip',1]]){
      const result=bash(script,[name],{cwd:dir});
      assert.equal(result.status,expected,`${name}: ${result.stderr}`);
    }
    assert.ok(runner.indexOf('phase PACKAGE_INTEGRITY')<runner.indexOf('phase PRECHECK'),'ZIP must be checked before unrelated browser failures');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('PHP fixture writer fails on real write errors and encoding failure instead of silently proceeding',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-fixture-'));
  try{
    const manifest=path.join(dir,'manifest.json'), out=path.join(dir,'out'), shim=path.join(dir,'wp-shim.php');
    fs.mkdirSync(out);
    fs.writeFileSync(manifest,JSON.stringify({persiangravity_source_commit:'a'.repeat(40)}));
    fs.writeFileSync(shim,`<?php
    define('ABSPATH', __DIR__);
    // No Gutenberg or GravityView editor APIs are provided to the retained fixture.
    function admin_url($suffix) { return 'http://localhost/wp-admin/' . $suffix; }
    function wp_json_encode($spec,$flags) { return getenv('ENCODE_FAIL') === '1' ? false : json_encode($spec,$flags); }
    require $argv[1];`);
    const fixture=new URL('./g013-extended-fixture.php',import.meta.url);
    const run=(target,fail)=>spawnSync('php',[shim,decodeURIComponent(fixture.pathname)],{encoding:'utf8',env:{...process.env,WU008_MANIFEST_PATH:manifest,WU008_ARTIFACT_DIR:target,WU008_PGR_SHA:'a'.repeat(40),ENCODE_FAIL:fail?'1':'0'}});
    let result=run(out,false);
    assert.equal(result.status,0,result.stderr);
    const output=path.join(out,'g013-extended-fixture.json');
    assert.deepEqual(JSON.parse(fs.readFileSync(output,'utf8')),{schema:'g013-real-extended-fixture-v3',head:'a'.repeat(40),perks_admin_url:'http://localhost/wp-admin/admin.php?page=gwp_perks'});
    fs.unlinkSync(output);
    result=run(path.join(dir,'missing'),false);
    assert.notEqual(result.status,0,'PHP warning must not be an exit-zero fixture result');
    assert.match(result.stderr,/G013 fixture evidence write failed/);
    result=run(out,true);
    assert.notEqual(result.status,0,'failed encoding must not be accepted');
    assert.match(result.stderr,/G013 fixture JSON encoding failed/);
    assert.ok(!fs.existsSync(output));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('A03 aggregate gate rejects either a retained producer or independent validator failure',()=>{
  const tail=runner.slice(runner.lastIndexOf('phase EXPANDED_VALIDATION'));
  assert.ok(tail.includes('g013-expanded-check.mjs check "$WU008_ARTIFACT_DIR/g013-acceptance-private" "$WU008_PGR_SHA" "$evidence_dir"'));
  for(const [producer,validator,grid,glyph,expected] of [[0,0,0,0,0],[1,0,0,0,1],[0,1,0,0,1],[1,1,0,0,1],[0,0,1,0,1],[1,1,1,0,1],[0,0,0,1,1],[1,1,1,1,1]]){
    const script='set -euo pipefail\nexpanded_failed="$1"; CHECK_RC="$2"; grid_failed="$3"; glyph_failed="$4"; WU008_ARTIFACT_DIR=fixture; WU008_PGR_SHA=fixture; evidence_dir=fixture-core\n'+
      'native_font_diagnostic() { :; }\nphase() { printf "%s\\n" "$1"; }\nnode() { printf "CHECK_EXECUTED\\n"; return "$CHECK_RC"; }\n'+tail;
    const result=bash(script,[String(producer),String(validator),String(grid),String(glyph)]);
    assert.equal(result.status,expected,result.stderr);
    assert.match(result.stdout,/CHECK_EXECUTED/);
    assert.equal(result.stdout.includes('COMPLETE'),expected===0);
  }
});
