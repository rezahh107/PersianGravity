import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {diagnosticSummary} from './g013-safe-qualification-diagnostic.mjs';

test('actual full profile captures and the bounded comparison error are reported safely',()=>{
  const input=[
    'G013_PROFILE_CAPTURED BASELINE fa_IR GRID=FAIL',
    'G013_PROFILE_CAPTURED BASELINE en_US GRID=PASS',
    'G013_PROFILE_CAPTURED WITH_VAZIR fa_IR GRID=FAIL',
    'G013_PROFILE_CAPTURED WITH_VAZIR en_US GRID=PASS',
    'Error: G013_EVIDENCE_REJECTED: missing or WITH_VAZIR-changed native Grid mode fa_IR/gravity-flow/390',
  ].join('\n');
  assert.equal(diagnosticSummary(input),
    'G013 safe_diagnostic=GRID_MODE_DIFFERENCE captured_profiles=4/4 baseline-fa_IR=FAIL baseline-en_US=PASS with-vazir-fa_IR=FAIL with-vazir-en_US=PASS input_status=READ profile_records=4 duplicate_records=0 unknown_records=0 conflicting_profiles=0 failure_records=1 reason_counts=GRID_MODE_DIFFERENCE:1');
});
test('untrusted arbitrary contents cannot escape the closed summary',()=>{
  const privateToken='SYNTHETIC_PRIVATE_CANARY_1234';
  const s=diagnosticSummary('Error: G013_PUBLIC_BOUNDARY_REJECTED: attacker '+privateToken+'\n'+
    'vazir font failure cookie='+privateToken+'\n'+
    'G013_PROFILE_CAPTURED BASELINE fa_IR GRID=PASS\n'+
    'G013_PROFILE_CAPTURED BASELINE fa_IR GRID=FAIL');
  assert.ok(!s.includes(privateToken));
  assert.match(s,/safe_diagnostic=OTHER_PUBLIC_BOUNDARY/);
  assert.match(s,/captured_profiles=1\/4 baseline-fa_IR=NOT_PROVEN/);
  assert.match(s,/profile_records=2 duplicate_records=1 unknown_records=0 conflicting_profiles=1/);
  assert.ok(!s.includes('cookie='));
});
test('missing/unreadable private log remains a sanitized diagnostic',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-safe-'));
  try {
    const exe=fileURLToPath(new URL('./g013-safe-qualification-diagnostic.mjs',import.meta.url));
    const result=spawnSync(process.execPath,[exe,path.join(dir,'missing.log')],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    assert.match(result.stdout,/safe_diagnostic=NO_RECOGNIZED_ERROR captured_profiles=0\/4/);
    assert.match(result.stdout,/input_status=UNAVAILABLE/);
    assert.ok(!result.stdout.includes(dir));
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});


test('distinct and subsequent failures are not discarded, including repeated reasons',()=>{
  const raw=[
    'Error: G013_EVIDENCE_REJECTED: new Vazir-only document overflow',
    'Error: G013_PUBLIC_BOUNDARY_REJECTED: unexpected field',
    'Error: G013_EVIDENCE_REJECTED: new Vazir-only document overflow',
    'G013_EVIDENCE_REJECTED: private canary G013_PUBLIC_BOUNDARY_REJECTED: private token',
  ].join('\n');
  const s=diagnosticSummary(raw);
  assert.match(s,/failure_records=5 reason_counts=NEW_DOCUMENT_OVERFLOW:2,UNAPPROVED_EVIDENCE_FIELD:1,OTHER_EVIDENCE_BOUNDARY:1,OTHER_PUBLIC_BOUNDARY:1$/);
  assert.ok(!s.includes('private'));
});
test('identical duplicates and unknown profile records are visible; a real FAIL remains FAIL',()=>{
  const s=diagnosticSummary([
    'G013_PROFILE_CAPTURED BASELINE fa_IR GRID=FAIL',
    'G013_PROFILE_CAPTURED BASELINE fa_IR GRID=FAIL',
    'G013_PROFILE_CAPTURED WITH_VAZIR en_US GRID=NOT_PROVEN',
    'G013_PROFILE_CAPTURED UNEXPECTED private-canary GRID=PASS',
  ].join('\n'));
  assert.match(s,/captured_profiles=2\/4 baseline-fa_IR=FAIL baseline-en_US=NOT_CAPTURED with-vazir-fa_IR=NOT_CAPTURED with-vazir-en_US=NOT_PROVEN/);
  assert.match(s,/profile_records=3 duplicate_records=1 unknown_records=1 conflicting_profiles=0/);
  assert.ok(!s.includes('private-canary'));
});
test('file and direct-input size bounds distinguish an oversized log from an empty log',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-safe-'));
  try{
    const exe=fileURLToPath(new URL('./g013-safe-qualification-diagnostic.mjs',import.meta.url));
    const file=path.join(dir,'private.log');
    const prefix='G013_PROFILE_CAPTURED BASELINE fa_IR GRID=FAIL\n';
    const exact=prefix+'x'.repeat(1000000-Buffer.byteLength(prefix));
    for(const [raw,status] of [[exact,'READ'],[exact+'x','OVERSIZE'],['ژ'.repeat(500001),'OVERSIZE'],['','READ']]){
      fs.writeFileSync(file,raw);
      const result=spawnSync(process.execPath,[exe,file],{encoding:'utf8'});
      assert.equal(result.status,0,result.stderr);
      assert.equal(result.stdout.trimEnd(),diagnosticSummary(raw));
      assert.match(result.stdout,new RegExp('input_status='+status));
      if(raw===exact)assert.match(result.stdout,/baseline-fa_IR=FAIL/);
      if(status==='OVERSIZE')assert.match(result.stdout,/captured_profiles=0\/4/);
      assert.ok(!result.stdout.includes(dir));
      assert.ok(result.stdout.length<1000);
    }
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
// Exercise the entire existing workflow publication path, including the
// unmodified per-format allowlists, with synthetic producer outputs. The
// stub only supplies bytes and status; the real Bash consumer writes stdout
// and the step summary. No real private information enters the test.
function workflowBlock(){
  const workflow=fs.readFileSync(new URL('../../.github/workflows/wu008-real-integration.yml',import.meta.url),'utf8');
  const block=workflow.match(/^          # Validate the entire bounded byte sequence[\s\S]*?^          exit "\$qualification_rc"$/m)?.[0]||
    workflow.match(/^          # Private G013 scenes never enter public artifacts[\s\S]*?^          exit "\$qualification_rc"$/m)?.[0];
  assert.ok(block,'missing actual WU008 publication block');
  return block;
}
function publicationFixture(fn){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-publication-'));
  try{
    fs.mkdirSync(path.join(dir,'artifacts/g013-acceptance-private'),{recursive:true});
    const step=path.join(dir,'step-summary.txt');
    const resultPath=path.join(dir,'result-input');
    const expandedPath=path.join(dir,'expanded-input');
    const raw=path.join(dir,'diagnostics.log');
    const run=(summary,expanded,rc=7,producerRc=0,stepFails=false)=>{
      fs.writeFileSync(resultPath,summary);fs.writeFileSync(expandedPath,expanded);
      fs.writeFileSync(raw,'');
      fs.rmSync(step,{force:true,recursive:true});
      if(stepFails)fs.mkdirSync(step);
      const script=`set -euo pipefail
qualification_rc="$1"; private_dir="$2"; GITHUB_STEP_SUMMARY="$3"; WU008_PGR_SHA='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
RESULT_INPUT="$4"; EXPANDED_INPUT="$5"; PRODUCER_RC="$6"
node() {
  case "$1" in
    */g013-safe-qualification-diagnostic.mjs) cat "$RESULT_INPUT";;
    */g013-expanded-check.mjs) cat "$EXPANDED_INPUT";;
    *) return 99;;
  esac
  return "$PRODUCER_RC"
}
`+workflowBlock();
      const result=spawnSync('bash',['-c',script,'fixture',String(rc),dir,step,resultPath,expandedPath,String(producerRc)],{encoding:'buffer'});
      const published=fs.existsSync(step)&&fs.statSync(step).isFile()?fs.readFileSync(step):Buffer.alloc(0);
      return {status:result.status,stdout:result.stdout,stderr:result.stderr,published};
    };
    fn(run);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
const validSummary=diagnosticSummary('G013_PROFILE_CAPTURED BASELINE fa_IR GRID=FAIL\nG013_EVIDENCE_REJECTED: new Vazir-only document overflow\nG013_PUBLIC_BOUNDARY_REJECTED: unexpected field')+'\n';
const validExpanded='G013 expanded baseline-fa_IR=NOT_PROVEN,cases=NP,deferred=DEFERRED_BY_OWNER/NOT_PROVEN baseline-en_US=PASS,cases=PP,deferred=DEFERRED_BY_OWNER/NOT_PROVEN with-vazir-fa_IR=FAIL,cases=PF,deferred=DEFERRED_BY_OWNER/NOT_PROVEN with-vazir-en_US=NOT_CAPTURED,cases=UU,deferred=DEFERRED_BY_OWNER/NOT_PROVEN\n';

for(const [format,line] of [['summary',validSummary],['expanded',validExpanded]])test('actual WU008 '+format+' consumer validates complete bytes, not a matching line',()=>{
  publicationFixture(run=>{
    const positive=run(validSummary,validExpanded);
    assert.equal(positive.status,7);
    assert.equal(positive.stdout.toString(),validExpanded+validSummary);
    assert.deepEqual(positive.published,positive.stdout);
      const variants=[
        ['unterminated second line',line+'SYNTHETIC_PRIVATE_CANARY'],
        ['terminated second line',line+'SYNTHETIC_PRIVATE_CANARY\n'],
        ['leading line','SYNTHETIC_PRIVATE_CANARY\n'+line],
        ['trailing empty line',line+'\n'],
        ['missing final LF',line.slice(0,-1)],
        ['CRLF',line.replace(/\n$/,'\r\n')],
        ['NUL after valid line',Buffer.concat([Buffer.from(line),Buffer.from([0])])],
        ['embedded NUL',Buffer.concat([Buffer.from(line.slice(0,6)),Buffer.from([0]),Buffer.from(line.slice(6))])],
        ['non-ASCII',line.replace('G013','G013ژ')],
        ['oversize',line+'x'.repeat(17000)],
        ['empty',''],
        ['unknown field',line.trimEnd()+' PRIVATE_CANARY\n'],
      ];
      for(const [name,bad] of variants){
        const result=format==='summary'?run(bad,''):run('',bad);
        assert.equal(result.status,7,format+' '+name+' exit');
        assert.equal(result.stdout.length,0,format+' '+name+' stdout');
        assert.equal(result.published.length,0,format+' '+name+' step summary');
        assert.equal(result.stderr.length,0,format+' '+name+' stderr');
      }
  });
});
test('worsened overflow gets a distinct safe code and is admitted by the actual summary consumer',()=>{
  const summary=diagnosticSummary('G013_EVIDENCE_REJECTED: worsened preexisting document overflow SYNTHETIC_PRIVATE_CANARY')+'\n';
  assert.match(summary,/safe_diagnostic=WORSENED_DOCUMENT_OVERFLOW/);
  assert.match(summary,/reason_counts=WORSENED_DOCUMENT_OVERFLOW:1$/m);
  assert.ok(!summary.includes('SYNTHETIC_PRIVATE_CANARY'));
  publicationFixture(run=>{
    const result=run(summary,'');
    assert.equal(result.status,7);
    assert.equal(result.stdout.toString(),summary);
    assert.deepEqual(result.published,result.stdout);
    const rejected=run(summary+'SYNTHETIC_PRIVATE_CANARY','');
    assert.equal(rejected.status,7);
    assert.equal(rejected.stdout.length,0);
    assert.equal(rejected.published.length,0);
  });
});
test('Core/Expanded consistency failures retain closed diagnostic categories',()=>{
  for(const [reason,code] of [
    ['Core/Expanded runtime environment drift baseline-fa_IR','PROFILE_ENVIRONMENT_DIFFERENCE'],
    ['PASS contradicts browser error or failure evidence','FONT_OR_BROWSER_OBSERVATION'],
    ['worsened preexisting document overflow','WORSENED_DOCUMENT_OVERFLOW'],
    ['worsened nested control clipping','NESTED_CONTROL_CLIPPING'],
    ['inconsistent Grid mode observation','GRID_STATUS_INCONSISTENT'],
  ]){
    const marker=code==='GRID_STATUS_INCONSISTENT'?'G013_PUBLIC_BOUNDARY_REJECTED':'G013_EXTENDED_EVIDENCE_REJECTED';
    const summary=diagnosticSummary(marker+': '+reason+' SYNTHETIC_PRIVATE_CANARY')+'\n';
    assert.match(summary,new RegExp('safe_diagnostic='+code+' '));
    assert.ok(!summary.includes('SYNTHETIC_PRIVATE_CANARY'));
    publicationFixture(run=>{
      const result=run(summary,'');
      assert.equal(result.status,7);
      assert.equal(result.stdout.toString(),summary);
      assert.deepEqual(result.published,result.stdout);
    });
  }
});
test('Core browser failure phases traverse the real safe-summary consumer',()=>{
  const phases=["CORE_LOGIN","CORE_NAVIGATION","CORE_GF_PRECONDITIONS","CORE_GF_POST_WAIT","CORE_GF_RESPONSE","CORE_GF_RENDER","CORE_GV_FIXTURE","CORE_GV_ROWS_WAIT","CORE_GV_ROWS","CORE_ADVANCED_SELECT","CORE_GRID","CORE_CAPTURE","CORE_FINALIZE"];
  const producer=fs.readFileSync(new URL('./vazir-coexistence-browser.mjs',import.meta.url),'utf8');
  assert.deepEqual([...new Set([...producer.matchAll(/corePhase='(CORE_[A-Z_]+)'/g)].map(m=>m[1]))].sort(),[...phases].sort());
  assert.match(producer,/console\.error\('G013_EVIDENCE_REJECTED: '\+corePhase\)/);
  for(const phase of phases){
    const summary=diagnosticSummary('G013_EVIDENCE_REJECTED: '+phase+'\nError: SYNTHETIC_PRIVATE_CANARY')+'\n';
    assert.match(summary,new RegExp('safe_diagnostic='+phase+' '));
    assert.match(summary,new RegExp('reason_counts='+phase+':1
  publicationFixture(run=>{
    for(const summary of [diagnosticSummary('x'.repeat(1000001)),diagnosticSummary(undefined)]){
      const result=run(summary+'\n','');
      assert.equal(result.status,7);assert.equal(result.stdout.toString(),summary+'\n');
    }
    for(const bad of [validSummary.replace('NEW_DOCUMENT_OVERFLOW:1','PRIVATE_CANARY:1'),validSummary.replace('input_status=READ','input_status=PRIVATE_CANARY'),validSummary.replace('safe_diagnostic=UNAPPROVED_EVIDENCE_FIELD','safe_diagnostic=PRIVATE_CANARY')]){
      const result=run(bad,'');assert.equal(result.stdout.length,0);assert.equal(result.published.length,0);
    }
    for(const bad of [validExpanded.replace('cases=NP','cases=NPXX'),validExpanded.replace('cases=NP','cases=NX'),
      validExpanded.replace('deferred=DEFERRED_BY_OWNER/NOT_PROVEN','deferred=DEFERRED_BY_OWNER/PASS'),
      validExpanded.replace('NOT_PROVEN,cases=NP','PRIVATE_CANARY,cases=NP'),
      validExpanded.replace('cases=PP','cases=PP,gv1280=PRIVATE_CANARY')]){
      const result=run('',bad);assert.equal(result.stdout.length,0);assert.equal(result.published.length,0);
    }
    for(const rc of [0,7]){
      const failedProducer=run(validSummary,validExpanded,rc,9);
      assert.equal(failedProducer.status,rc);assert.equal(failedProducer.stdout.length,0);assert.equal(failedProducer.published.length,0);
      const badDestination=run(validSummary,validExpanded,rc,0,true);
      assert.equal(badDestination.status,rc,'optional publication failure must preserve qualification status');
      assert.equal(badDestination.stderr.length,0,'private publication diagnostics must not escape');
      const valid=run(validSummary,validExpanded,rc);
      assert.equal(valid.status,rc);assert.equal(valid.stdout.toString(),validExpanded+(rc===0?'':validSummary));
    }
  });
});

test('actual WU008 failure-summary block consumes the CLI result without changing qualification exit',()=>{
  const root=fileURLToPath(new URL('../../',import.meta.url));
  const block=workflowBlock();
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-summary-consumer-'));
  try{
    const log=path.join(dir,'diagnostics.log'), summaryFile=path.join(dir,'step-summary.txt');
    const raw='G013_PROFILE_CAPTURED BASELINE fa_IR GRID=FAIL\nError: G013_EVIDENCE_REJECTED: new Vazir-only document overflow\nError: G013_PUBLIC_BOUNDARY_REJECTED: unexpected field PRIVATE_CANARY\n';
    fs.writeFileSync(log,raw);
    const run=rc=>spawnSync('bash',['-c','set -euo pipefail\nqualification_rc="$1"; private_dir="$2"; GITHUB_STEP_SUMMARY="$3"; WU008_PGR_SHA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n'+block,'fixture',String(rc),dir,summaryFile],{cwd:root,encoding:'utf8'});
    const failure=run(7);
    assert.equal(failure.status,7,failure.stderr);
    assert.equal(failure.stdout,diagnosticSummary(raw)+'\n');
    assert.equal(fs.readFileSync(summaryFile,'utf8'),failure.stdout);
    assert.ok(!failure.stdout.includes('PRIVATE_CANARY'));
    assert.equal(fs.readFileSync(log,'utf8'),raw);
    fs.unlinkSync(summaryFile);
    const success=run(0);
    assert.equal(success.status,0,success.stderr);
    assert.equal(success.stdout,'');
    assert.ok(!fs.existsSync(summaryFile));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});


test('actual Expanded safe CLI output is admitted by the WU008 publication consumer',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-expanded-real-cli-'));
  try{
    const exe=fileURLToPath(new URL('./g013-expanded-check.mjs',import.meta.url));
    const head='a'.repeat(40), widths=[1280,390];
    const profiles=['baseline-fa_IR','baseline-en_US','with-vazir-fa_IR','with-vazir-en_US'];
    for(const key of profiles.slice(0,3)){
      const cases=widths.map(width=>({name:'perks-admin',width,status:'PASS',firstPageError:null}));
      if(key==='baseline-fa_IR'){cases[0].status='NOT_PROVEN';cases[1].status='FAIL';cases[0].privateError='SYNTHETIC_PRIVATE_CANARY';}
      if(key==='with-vazir-fa_IR')cases[1].status='FAIL';
      fs.writeFileSync(path.join(dir,key+'.json'),JSON.stringify({schema:'g013-extended-browser-v3',head,status:'NOT_PROVEN',cases}));
    }
    const producer=spawnSync(process.execPath,[exe,'safe',dir,head],{encoding:'utf8'});
    assert.equal(producer.status,0,producer.stderr);
    assert.match(producer.stdout,/baseline-fa_IR=FAIL,cases=NF,deferred=DEFERRED_BY_OWNER\/NOT_PROVEN/);
    assert.match(producer.stdout,/with-vazir-fa_IR=FAIL,cases=PF,deferred=DEFERRED_BY_OWNER\/NOT_PROVEN/);
    assert.match(producer.stdout,/with-vazir-en_US=NOT_CAPTURED,cases=UU,deferred=DEFERRED_BY_OWNER\/NOT_PROVEN/);
    assert.ok(!producer.stdout.includes('SYNTHETIC_PRIVATE_CANARY'));
    publicationFixture(run=>{
      const accepted=run('',producer.stdout);
      assert.equal(accepted.status,7);assert.equal(accepted.stdout.toString(),producer.stdout);assert.deepEqual(accepted.published,accepted.stdout);
      const rejected=run('',producer.stdout+'SYNTHETIC_PRIVATE_CANARY');
      assert.equal(rejected.status,7);assert.equal(rejected.stdout.length,0);assert.equal(rejected.published.length,0);
    });
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
,'m'));
    assert.ok(!summary.includes('SYNTHETIC_PRIVATE_CANARY'));
    publicationFixture(run=>{
      const result=run(summary,'');
      assert.equal(result.status,7);
      assert.equal(result.stdout.toString(),summary);
      assert.deepEqual(result.published,result.stdout);
    });
  }
  const bad=diagnosticSummary('G013_EVIDENCE_REJECTED: CORE_GF_POST_WAIT SYNTHETIC_PRIVATE_CANARY');
  assert.match(bad,/safe_diagnostic=OTHER_EVIDENCE_BOUNDARY/);
  assert.ok(!bad.includes('SYNTHETIC_PRIVATE_CANARY'));
});
test('actual WU008 summary guard retains closed grammar and does not override qualification status',()=>{
  publicationFixture(run=>{
    for(const summary of [diagnosticSummary('x'.repeat(1000001)),diagnosticSummary(undefined)]){
      const result=run(summary+'\n','');
      assert.equal(result.status,7);assert.equal(result.stdout.toString(),summary+'\n');
    }
    for(const bad of [validSummary.replace('NEW_DOCUMENT_OVERFLOW:1','PRIVATE_CANARY:1'),validSummary.replace('input_status=READ','input_status=PRIVATE_CANARY'),validSummary.replace('safe_diagnostic=UNAPPROVED_EVIDENCE_FIELD','safe_diagnostic=PRIVATE_CANARY')]){
      const result=run(bad,'');assert.equal(result.stdout.length,0);assert.equal(result.published.length,0);
    }
    for(const bad of [validExpanded.replace('cases=NP','cases=NPXX'),validExpanded.replace('cases=NP','cases=NX'),
      validExpanded.replace('deferred=DEFERRED_BY_OWNER/NOT_PROVEN','deferred=DEFERRED_BY_OWNER/PASS'),
      validExpanded.replace('NOT_PROVEN,cases=NP','PRIVATE_CANARY,cases=NP'),
      validExpanded.replace('cases=PP','cases=PP,gv1280=PRIVATE_CANARY')]){
      const result=run('',bad);assert.equal(result.stdout.length,0);assert.equal(result.published.length,0);
    }
    for(const rc of [0,7]){
      const failedProducer=run(validSummary,validExpanded,rc,9);
      assert.equal(failedProducer.status,rc);assert.equal(failedProducer.stdout.length,0);assert.equal(failedProducer.published.length,0);
      const badDestination=run(validSummary,validExpanded,rc,0,true);
      assert.equal(badDestination.status,rc,'optional publication failure must preserve qualification status');
      assert.equal(badDestination.stderr.length,0,'private publication diagnostics must not escape');
      const valid=run(validSummary,validExpanded,rc);
      assert.equal(valid.status,rc);assert.equal(valid.stdout.toString(),validExpanded+(rc===0?'':validSummary));
    }
  });
});

test('actual WU008 failure-summary block consumes the CLI result without changing qualification exit',()=>{
  const root=fileURLToPath(new URL('../../',import.meta.url));
  const block=workflowBlock();
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-summary-consumer-'));
  try{
    const log=path.join(dir,'diagnostics.log'), summaryFile=path.join(dir,'step-summary.txt');
    const raw='G013_PROFILE_CAPTURED BASELINE fa_IR GRID=FAIL\nError: G013_EVIDENCE_REJECTED: new Vazir-only document overflow\nError: G013_PUBLIC_BOUNDARY_REJECTED: unexpected field PRIVATE_CANARY\n';
    fs.writeFileSync(log,raw);
    const run=rc=>spawnSync('bash',['-c','set -euo pipefail\nqualification_rc="$1"; private_dir="$2"; GITHUB_STEP_SUMMARY="$3"; WU008_PGR_SHA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n'+block,'fixture',String(rc),dir,summaryFile],{cwd:root,encoding:'utf8'});
    const failure=run(7);
    assert.equal(failure.status,7,failure.stderr);
    assert.equal(failure.stdout,diagnosticSummary(raw)+'\n');
    assert.equal(fs.readFileSync(summaryFile,'utf8'),failure.stdout);
    assert.ok(!failure.stdout.includes('PRIVATE_CANARY'));
    assert.equal(fs.readFileSync(log,'utf8'),raw);
    fs.unlinkSync(summaryFile);
    const success=run(0);
    assert.equal(success.status,0,success.stderr);
    assert.equal(success.stdout,'');
    assert.ok(!fs.existsSync(summaryFile));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});


test('actual Expanded safe CLI output is admitted by the WU008 publication consumer',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-expanded-real-cli-'));
  try{
    const exe=fileURLToPath(new URL('./g013-expanded-check.mjs',import.meta.url));
    const head='a'.repeat(40), widths=[1280,390];
    const profiles=['baseline-fa_IR','baseline-en_US','with-vazir-fa_IR','with-vazir-en_US'];
    for(const key of profiles.slice(0,3)){
      const cases=widths.map(width=>({name:'perks-admin',width,status:'PASS',firstPageError:null}));
      if(key==='baseline-fa_IR'){cases[0].status='NOT_PROVEN';cases[1].status='FAIL';cases[0].privateError='SYNTHETIC_PRIVATE_CANARY';}
      if(key==='with-vazir-fa_IR')cases[1].status='FAIL';
      fs.writeFileSync(path.join(dir,key+'.json'),JSON.stringify({schema:'g013-extended-browser-v3',head,status:'NOT_PROVEN',cases}));
    }
    const producer=spawnSync(process.execPath,[exe,'safe',dir,head],{encoding:'utf8'});
    assert.equal(producer.status,0,producer.stderr);
    assert.match(producer.stdout,/baseline-fa_IR=FAIL,cases=NF,deferred=DEFERRED_BY_OWNER\/NOT_PROVEN/);
    assert.match(producer.stdout,/with-vazir-fa_IR=FAIL,cases=PF,deferred=DEFERRED_BY_OWNER\/NOT_PROVEN/);
    assert.match(producer.stdout,/with-vazir-en_US=NOT_CAPTURED,cases=UU,deferred=DEFERRED_BY_OWNER\/NOT_PROVEN/);
    assert.ok(!producer.stdout.includes('SYNTHETIC_PRIVATE_CANARY'));
    publicationFixture(run=>{
      const accepted=run('',producer.stdout);
      assert.equal(accepted.status,7);assert.equal(accepted.stdout.toString(),producer.stdout);assert.deepEqual(accepted.published,accepted.stdout);
      const rejected=run('',producer.stdout+'SYNTHETIC_PRIVATE_CANARY');
      assert.equal(rejected.status,7);assert.equal(rejected.stdout.length,0);assert.equal(rejected.published.length,0);
    });
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
