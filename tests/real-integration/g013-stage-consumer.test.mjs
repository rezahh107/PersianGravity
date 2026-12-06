import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
// Exercise the actual workflow consumer, not a second approximate regex.
const workflow=fs.readFileSync(new URL('../../.github/workflows/wu008-real-integration.yml',import.meta.url),'utf8');
const stageStart=workflow.indexOf('          # Only fixed phase identifiers may escape the runner-private log.');
const stageEnd=workflow.indexOf('          # Validate the entire bounded byte sequence',stageStart);
assert.ok(stageStart>=0&&stageEnd>stageStart);
const stageSource=workflow.slice(stageStart,stageEnd).replace(/^          /gm,'');

test('restore stage consumer admits only exact bounded stage bytes and retains qualification rc',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'g013-stage-'));
  try{
    const packages=path.join(root,'packages'), marker=path.join(packages,'g013-stage');
    const summary=path.join(root,'summary');
    fs.mkdirSync(packages);
    function run(bytes,expected,rc=7,sink=summary){
      fs.rmSync(marker,{force:true});fs.writeFileSync(summary,'');
      if(bytes!==null)fs.writeFileSync(marker,bytes);
      const r=spawnSync('bash',['-c','set -euo pipefail\nprivate_dir="$1"; GITHUB_STEP_SUMMARY="$2"; qualification_rc="$3"\n'+stageSource+'\nexit "$qualification_rc"','fixture',root,sink,String(rc)],{encoding:'utf8'});
      assert.equal(r.status,rc,r.stderr);
      assert.equal(r.stdout,expected);
      assert.equal(fs.readFileSync(summary,'utf8'),sink===summary?expected:'');
    }
    for(const stage of ['BASELINE_fa_IR','COMPLETE','GRID_LIVE_VALIDATION','PRECHECK_DB_COMPARE','BASELINE_fa_IR_DB_CAPTURE','BASELINE_en_US_UPLOADS_COMPARE','WITH_VAZIR_fa_IR_OPTIONS_READ','WITH_VAZIR_en_US_OPTIONS_COMPARE','BASELINE_fa_IR_OPTIONS_SETTINGS_DB','BASELINE_en_US_OPTIONS_MODULES_API','WITH_VAZIR_fa_IR_OPTIONS_PLUGINS_DB','WITH_VAZIR_en_US_OPTIONS_G014','BASELINE_fa_IR_OPTIONS_MODULE_STATES','BASELINE_fa_IR_OPTIONS_LOCALE','WITH_VAZIR_fa_IR_OPTIONS_TIMEZONE','WITH_VAZIR_fa_IR_OPTIONS_VAZIR_DB','WITH_VAZIR_en_US_OPTIONS_VAZIR_API','WITH_VAZIR_fa_IR_OPTIONS_VAZIR_REFERENCE','BASELINE_en_US_OPTIONS_TIMEZONE','BASELINE_fa_IR_OPTIONS_ACTIVE','BASELINE_fa_IR_OPTIONS_WRITE','WITH_VAZIR_en_US_ACTIVATE','CLEANUP_FAILED']){
      run(stage+'\n','G013 stage='+stage+'\n');
    }
    for(const profile of ['BASELINE','WITH_VAZIR'])for(const locale of ['fa_IR','en_US']){
      for(const suffix of ['ENV','MANIFEST','ACTOR','FIXTURE','ENTRY','PENDING','STEP','ASSIGNEE','DUE','QUERY','QUERY_SHAPE','QUERY_MISSING','QUERY_EXTRA_KNOWN','QUERY_EXTRA_UNKNOWN','WRITE']){
        const stage=profile+'_'+locale+'_INBOX_REF_'+suffix;
        run(stage+'\n','G013 stage='+stage+'\n');
        run(stage+'_PRIVATE_CANARY\n','');
      }
    }
    run('PRECHECK_INBOX_REF_QUERY\n','');
    run('BASELINE_fa_IR_INBOX_REF_29\n','');
    run('WITH_VAZIR_en_US_INBOX_REF_QUERY_EXTRA_KNOWN\nPRIVATE_CANARY\n','');
    for(const bytes of [null,'','COMPLETE','COMPLETE\n\n','COMPLETE\r\n','COMPLETE\nSYNTHETIC_PRIVATE_CANARY\n','COMPLETE\0\n','BASELINE_fa_IR_UNKNOWN\n','PRECHECK_OPTIONS_READ\n','BASELINE_fa_IR_OPTIONS_SETTINGS_SECRET\n','BASELINE_fa_IR_OPTIONS_TIMEZONE_UTC\n','BASELINE_fa_IR_OPTIONS_VAZIR_REFERENCE\n','WITH_VAZIR_fa_IR_OPTIONS_VAZIR_REFERENCE_CANARY\n','PRECHECK_OPTIONS_TIMEZONE\n','BASELINE_fa_IR_OPTIONS_PLUGINS_DB_CANARY\n','PRECHECK_OPTIONS_MODULES_DB\n','BASELINE_fa_IR_ACTIVATE\n',' '+ 'COMPLETE\n','X'.repeat(100)+'\n'])run(bytes,'');
    run('PRECHECK_DB_COMPARE\n','G013 stage=PRECHECK_DB_COMPARE\n',0);
    run('COMPLETE\n','G013 stage=COMPLETE\n',7,root);
    fs.writeFileSync(path.join(root,'target'),'COMPLETE\n');fs.rmSync(marker,{force:true});
    fs.symlinkSync(path.join(root,'target'),marker);
    const r=spawnSync('bash',['-c','set -euo pipefail\nprivate_dir="$1"; GITHUB_STEP_SUMMARY="$2"\n'+stageSource+'\nexit 7','fixture',root,summary],{encoding:'utf8'});
    assert.equal(r.status,7);assert.equal(r.stdout,'');
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});
