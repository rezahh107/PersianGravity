import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessNaturalReceipt, diagnoseNaturalBytes, projectNaturalByteDiagnostic, compareSnapshot, localizeNaturalStages, stageGap } from './g011-natural-receipt.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const flags=['armed','ordinary','page','record','notification','context','entry','output'];
const candidate=()=>{
 const segment=Buffer.from("<div id='gform_confirmation_wrapper_21'><div id='gform_confirmation_message_21'>synthetic</div></div>");
 const created='2026-03-20 21:30:00',updated='2026-03-20 21:30:00',bodyHash=sha('independent synthetic body');
 return {rows:[{schema:'PGR12_NATURAL_RECEIPT_V1',status:'OBSERVED',checks:Object.fromEntries(flags.map(x=>[x,true])),form_id:21,page_id:55,record_id:'pgr12default',entry_id:42,created,updated,body_sha256:bodyHash,settings_sha256:sha('fixture settings'),output_sha256:sha(segment),output_bytes:segment.length,marker_offset:5}],mail:[{mail_attempts:0}],entry:{id:'42',form_id:'21','1':'ordinary','2':'2026-03-20','4':'2026-03-23',date_created:created,date_updated:updated,payment_date:null},expected:{formId:21,pageId:55,bodyHash},body:Buffer.concat([Buffer.from('<html><body>'),segment,Buffer.from('</body></html>')]),http:true,roots:{root:1,wrapper:1,native:0}};
};
const pass=x=>Object.values(assessNaturalReceipt(x)).every(v=>v===true);
test('synthetic matching observation passes only the six narrow predicates',()=>assert.equal(pass(candidate()),true));
const cases=[
 ['missing receipt',c=>c.rows=[]],['duplicate receipt',c=>c.rows.push(c.rows[0])],['rejected hook',c=>c.rows[0].status='REJECTED'],['unknown receipt key',c=>c.rows[0].raw='synthetic'],['wrong page',c=>c.expected.pageId++],['wrong form',c=>c.expected.formId++],['wrong entry',c=>c.entry.id='43'],['wrong record',c=>c.rows[0].record_id='pgr12conditional'],['changed saved body',c=>c.expected.bodyHash=sha('different')],['changed state',c=>c.entry.date_updated='2026-03-21 21:30:00'],['wrong date field',c=>c.entry['2']='2026-03-21'],['payment present',c=>c.entry.payment_date='2026-03-21'],['mail attempt',c=>c.mail[0].mail_attempts=1],['missing mail observation',c=>c.mail=[]],['duplicate mail observation',c=>c.mail.push(c.mail[0])],['non POST navigation',c=>c.http=false],['duplicate DOM root',c=>c.roots.root=2],['native form remains',c=>c.roots.native=1],['different response bytes',c=>c.body=Buffer.from(c.body.toString().replace('synthetic','different'))],['duplicate response wrapper',c=>c.body=Buffer.concat([c.body,c.body])],['invalid offset',c=>c.rows[0].marker_offset=9999],['unknown check',c=>c.rows[0].checks.extra=true],...flags.map(k=>['failed '+k,c=>c.rows[0].checks[k]=false])
];
for(const [name,mutate] of cases)test('reject '+name,()=>{const c=candidate();mutate(c);assert.equal(pass(c),false);});

const diagnosticCandidate=()=>{
 const c=candidate(),old=Buffer.from('synthetic'), replacement=Buffer.from('synthetic TAIL-default');
 const oldBody=c.body;
 const begin=oldBody.indexOf(Buffer.from("<div id='gform_confirmation_wrapper_21'"));
 const oldSegment=oldBody.subarray(begin,begin+c.rows[0].output_bytes);
 const segment=Buffer.from(oldSegment.toString().replace(old.toString(),replacement.toString()));
 c.body=Buffer.concat([oldBody.subarray(0,begin),segment,oldBody.subarray(begin+oldSegment.length)]);
 c.rows[0].output_bytes=segment.length;c.rows[0].output_sha256=sha(segment);
 return c;
};
const diagnosticCases=[
 ['exact',c=>{},'EXACT_MATCH'],
 ['missing receipt',c=>c.rows=[],'RECEIPT_NOT_PROVEN'],
 ['wrong http',c=>c.http=false,'HTTP_NOT_PROVEN'],
 ['invalid body',c=>c.body='not a Buffer','BODY_INVALID'],
 ['oversize body',c=>c.body=Buffer.alloc(4*1024*1024+1),'BODY_INVALID'],
 ['invalid receipt length',c=>c.rows[0].output_bytes=4097,'RECEIPT_METADATA_INVALID'],
 ['invalid receipt hash',c=>c.rows[0].output_sha256='bad','RECEIPT_METADATA_INVALID'],
 ['invalid receipt offset',c=>c.rows[0].marker_offset=-1,'RECEIPT_METADATA_INVALID'],
 ['absent marker',c=>c.body=Buffer.from('other content'),'MARKER_MISSING'],
 ['alternate quotes',c=>c.body=Buffer.from(c.body.toString().replaceAll("'",'"')),'MARKER_MISSING_DOUBLE_QUOTED_PRESENT'],
 ['duplicate marker',c=>c.body=Buffer.concat([c.body,c.body]),'MARKER_MULTIPLE'],
 ['left window',c=>c.body=c.body.subarray(c.body.indexOf(Buffer.from("id='gform_confirmation_wrapper_21'"))),'WINDOW_START_INVALID'],
 ['right window',c=>c.body=c.body.subarray(0,60),'WINDOW_END_INVALID'],
 ['content drift',c=>c.body=Buffer.from(c.body.toString().replace('synthetic','different')),'HASH_MISMATCH'],
 ['prefix drift',c=>c.body=Buffer.from(c.body.toString().replace('<div id=', '<div\tid=')),'HASH_MISMATCH'],
];
for(const [name,mutate,reason] of diagnosticCases)test('diagnose '+name,()=>{
 const c=diagnosticCandidate();mutate(c);const d=diagnoseNaturalBytes(c);
 assert.equal(d.reason,reason);
 assert.equal(assessNaturalReceipt(c).bytes,reason==='EXACT_MATCH');
 assert.equal(d.marker_control,reason==='EXACT_MATCH'?'PASS':'BLOCKED_BY_BASELINE');
 assert.equal(d.content_control,reason==='EXACT_MATCH'?'PASS':'BLOCKED_BY_BASELINE');
 assert.deepEqual(Object.keys(d).sort(),['content_control','marker_control','reason']);
});
test('no known synthetic text cannot qualify content control',()=>{
 const c=candidate(),segment=Buffer.from("<div id='gform_confirmation_wrapper_21'");
 c.body=segment;c.rows[0].output_bytes=segment.length;c.rows[0].output_sha256=sha(segment);
 assert.equal(assessNaturalReceipt(c).bytes,true);
 assert.deepEqual(diagnoseNaturalBytes(c),{reason:'EXACT_MATCH',marker_control:'PASS',content_control:'NOT_APPLICABLE'});
});

for(const [name,mutate,reason] of diagnosticCases)test('projection '+name,()=>{
 const c=diagnosticCandidate();mutate(c);const d=diagnoseNaturalBytes(c),checks=assessNaturalReceipt(c);
 assert.deepEqual(projectNaturalByteDiagnostic(d,checks,d.marker_control==='PASS'),d);
});
test('projection rejects unknown and raw values, extra properties and inconsistent control',()=>{
 const c=diagnosticCandidate(),d=diagnoseNaturalBytes(c),checks=assessNaturalReceipt(c);
 const invalid={reason:'NOT_RECORDED_OR_INVALID',marker_control:'NOT_RUN',content_control:'NOT_RUN'};
 for(const v of [null,{}, {...d,raw:'PRIVATE'}, {...d,reason:'PRIVATE'}, {...d,marker_control:'PRIVATE'}, {...d,content_control:'PRIVATE'}, {...d,reason:'HASH_MISMATCH'}, {...d,content_control:'BLOCKED_BY_BASELINE'}]){
  assert.deepEqual(projectNaturalByteDiagnostic(v,checks,true),invalid);
 }
 assert.deepEqual(projectNaturalByteDiagnostic(d,checks,false),invalid);
 const failed={...d,reason:'HASH_MISMATCH',marker_control:'BLOCKED_BY_BASELINE',content_control:'BLOCKED_BY_BASELINE'};
 assert.deepEqual(projectNaturalByteDiagnostic(failed,{receipt:false,http:false,bytes:false},false),invalid);
 assert.deepEqual(projectNaturalByteDiagnostic(failed,{receipt:true,http:false,bytes:false},false),invalid);
 assert.deepEqual(projectNaturalByteDiagnostic(failed,{receipt:true,http:true,bytes:false},true),invalid);
});

// Exercise the actual projection entry point, including its exit status.
const projectionHead='a'.repeat(40),projectionRun='123',projectionAttempt='1';
const passedNames=names=>names.map(name=>({name,status:'PASS'}));
function reportFixture(){
 const c=diagnosticCandidate(),checks=assessNaturalReceipt(c);
 const state={effective_locale:'fa_IR',module:true};
 return {head:projectionHead,run_id:projectionRun,run_attempt:projectionAttempt,gf:'3.1.1.1',status:'NOT_PROVEN',
  form_id:21,other_form_id:22,page_ids:{ordinary:55,ajax:56},cases:[],visual_roundtrips:[],
  cleanup:'PASS',baseline_state:state,restored_state:{...state},
  cleanup_checks:passedNames(['browser-close','observer-absent','owned-resources-and-state','fresh-state-readback']),
  fixture_cleanup:passedNames(['form-21','entries-discover-21','entries-empty-21','form-22','entries-discover-22','entries-empty-22','page-55','page-56','entry-42','discover-forms','discover-pages','pages-absent','forms-absent','baseline-identity','restore-site','restore-user','restore-module']),
  natural_diagnostic:{storage:true,reopen:true,insertion:true,observation:{stage:'COMPLETE',hook_status:'OBSERVED',hook_count:1,mail_count:1,hook_checks:c.rows[0].checks,entry_id:42,
   get_without_receipt:true,one_new_entry:true,stored_unchanged:true,visible_expected:true,reject_wrong_identity:true,reject_changed_response:true,checks,byte_diagnostic:diagnoseNaturalBytes(c)}}};
}
function runProjection(report){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'pgr12-v2-projection-test-'));
 try {
  fs.writeFileSync(path.join(directory,'g011-native-picker.json'),JSON.stringify(report),{mode:0o600});
  const result=spawnSync(process.execPath,[fileURLToPath(new URL('./g011-natural-diagnostic-projection.mjs',import.meta.url))],{encoding:'utf8',env:{...process.env,WU008_PGR_SHA:projectionHead,GITHUB_RUN_ID:projectionRun,GITHUB_RUN_ATTEMPT:projectionAttempt,WU008_ARTIFACT_DIR:directory}});
  assert.ifError(result.error);assert.equal(result.signal,null);assert.equal(result.stderr,'');
  assert.ok(!result.stdout.includes('SYNTHETIC_PRIVATE_SENTINEL'));
  return {status:result.status,report:JSON.parse(result.stdout)};
 } finally {fs.rmSync(directory,{recursive:true,force:true});}
}
const projectionCases=[
 ['valid exact match',n=>{},'SEAM_OBSERVED',0,'EXACT_MATCH','PASS'],
 ['missing byte diagnostic',n=>{delete n.byte_diagnostic;},'NOT_PROVEN',1,'NOT_RECORDED_OR_INVALID','NOT_RUN'],
 ['invalid extra field',n=>{n.byte_diagnostic.raw='SYNTHETIC_PRIVATE_SENTINEL';},'NOT_PROVEN',1,'NOT_RECORDED_OR_INVALID','NOT_RUN'],
 ['marker failure inconsistent',n=>{n.byte_diagnostic.marker_control='FAIL';},'NOT_PROVEN',1,'NOT_RECORDED_OR_INVALID','NOT_RUN'],
 ['content failure',n=>{n.byte_diagnostic.content_control='FAIL';},'NOT_PROVEN',1,'EXACT_MATCH','FAIL'],
 ['content not applicable',n=>{n.byte_diagnostic.content_control='NOT_APPLICABLE';},'NOT_PROVEN',1,'EXACT_MATCH','NOT_APPLICABLE'],
 ['original bytes failure retained',n=>{n.checks.bytes=false;n.reject_changed_response=false;n.byte_diagnostic={reason:'HASH_MISMATCH',marker_control:'BLOCKED_BY_BASELINE',content_control:'BLOCKED_BY_BASELINE'};},'NOT_PROVEN',1,'HASH_MISMATCH','BLOCKED_BY_BASELINE'],
 ['old identity rejection failure retained',n=>{n.reject_wrong_identity=false;},'NOT_PROVEN',1,'EXACT_MATCH','PASS'],
 ['old response rejection failure retained',n=>{n.reject_changed_response=false;n.byte_diagnostic.marker_control='FAIL';},'NOT_PROVEN',1,'EXACT_MATCH','PASS'],
];
for(const [name,mutate,diagnostic,status,reason,content] of projectionCases)test('projection CLI '+name,()=>{
 const report=reportFixture();mutate(report.natural_diagnostic.observation);
 const actual=runProjection(report);
 assert.equal(actual.report.schema,'PGR12_NATURAL_DIAGNOSTIC_V4');
 assert.equal(actual.report.qualification,'NOT_PROVEN');
 assert.equal(actual.report.diagnostic,diagnostic);assert.equal(actual.status,status);
 assert.equal(actual.report.byte_diagnostic.reason,reason);assert.equal(actual.report.byte_diagnostic.content_control,content);
});

// Same local comparator, now consumed by the actual private stage-record contract.
function stageFixture() {
 const c=diagnosticCandidate(),receipt=c.rows[0],posted=Buffer.from('independent synthetic POST'),requestHash=sha(posted),contentType='text/plain';
 const requestRows=[{phase:'START',token:'a'.repeat(32)},{phase:'COMPLETE',token:'a'.repeat(32),type:contentType,length:posted.length,raw_status:'AVAILABLE',raw_sha256:requestHash,native_sha256:null,native_status:'NOT_NEEDED',submission_count:1}];
 const stageRows=['CONFIRMATION_RECEIPT','SHORTCODE_RETURN','CONTENT_RETURN'].map((stage,i)=>({stage,sequence:i+1,request_token:'a'.repeat(32),request_sha256:requestHash,form_id:receipt.form_id,page_id:receipt.page_id,record_id:receipt.record_id,entry_id:receipt.entry_id,attributed:true,context_valid:true,reason:'EXACT_MATCH'}));
 return {stageRows,receipt,body:c.body,requestRows,posted,contentType,requestCount:1,requestMatched:true,stageBaseline:true,checks:assessNaturalReceipt(c)};
}
test('stage comparator exact and distinct transitions',()=>{
 const s=stageFixture();assert.equal(compareSnapshot(s.receipt,s.body),'EXACT_MATCH');
 assert.equal(localizeNaturalStages(s).status,'ALL_OBSERVED_EXACT');
 s.stageRows[1].reason='HASH_MISMATCH';let d=localizeNaturalStages(s);assert.equal(d.first,'SHORTCODE_RETURN');assert.equal(d.final,'EXACT_MATCH');
 s.stageRows[1].reason='EXACT_MATCH';s.stageRows[2].reason='HASH_MISMATCH';d=localizeNaturalStages(s);assert.equal(d.first,'CONTENT_RETURN');
 s.stageRows[2].reason='EXACT_MATCH';s.body=Buffer.from(s.body.toString().replace('synthetic','different'));d=localizeNaturalStages(s);assert.equal(d.first,'HTTP_RESPONSE');assert.equal(d.final,'HASH_MISMATCH');
});
test('ambiguous stage remains unresolved even when later bytes differ',()=>{
 const s=stageFixture();s.stageRows[1].reason='MARKER_NOT_UNIQUE';s.body=Buffer.from(s.body.toString().replace('synthetic','different'));
 assert.equal(localizeNaturalStages(s).status,'FIRST_OBSERVED_BOUNDARY_UNRESOLVED');
});
for(const [name,mutate,gap] of [
 ['different browser request',s=>s.posted=Buffer.alloc(s.posted.length,65),'RAW_REQUEST_MISMATCH'],
 ['different PHP request token',s=>s.stageRows[1].request_token='b'.repeat(32),'STAGE_REQUEST_IDENTITY_INVALID'],
 ['different PHP request digest',s=>s.stageRows[2].request_sha256=sha('other POST'),'STAGE_REQUEST_IDENTITY_INVALID'],
 ['different browser request object',s=>s.requestMatched=false,'REQUEST_NOT_PROVEN'],
 ['multiple browser requests',s=>s.requestCount=2,'REQUEST_NOT_PROVEN'],
 ['unclean GET baseline',s=>s.stageBaseline=false,'REQUEST_NOT_PROVEN'],
 ['wrong form',s=>s.stageRows[1].form_id++,'STAGE_ATTRIBUTION_INVALID'],
 ['wrong page',s=>s.stageRows[2].page_id++,'STAGE_ATTRIBUTION_INVALID'],
 ['wrong confirmation',s=>s.stageRows[1].record_id='pgr12conditional','STAGE_ATTRIBUTION_INVALID'],
 ['wrong entry',s=>s.stageRows[1].entry_id++,'STAGE_ATTRIBUTION_INVALID'],
 ['unattributed stage',s=>s.stageRows[2].attributed=false,'STAGE_ATTRIBUTION_INVALID'],
 ['invalid context',s=>s.stageRows[2].context_valid=false,'STAGE_CONTEXT_INVALID'],
 ['same-content second server request',s=>s.requestRows.push({...s.requestRows[0],token:'b'.repeat(32)}),'SERVER_ATTEMPT_COUNT_INVALID'],
 ['incomplete server attempt',s=>s.requestRows.pop(),'SERVER_ATTEMPT_INCOMPLETE'],
 ['wrong server completion token',s=>s.requestRows[1].token='b'.repeat(32),'SERVER_ATTEMPT_INCOMPLETE'],
 ['second native submission',s=>s.requestRows[1].submission_count=2,'SUBMISSION_COUNT_INVALID'],
 ['missing stage',s=>s.stageRows.pop(),'STAGE_COUNT_INVALID'],
 ['duplicate stage',s=>s.stageRows.push(s.stageRows[1]),'STAGE_COUNT_INVALID'],
 ['wrong stage order',s=>[s.stageRows[1],s.stageRows[2]]=[s.stageRows[2],s.stageRows[1]],'STAGE_ORDER_INVALID'],
 ['wrong sequence',s=>s.stageRows[2].sequence=2,'STAGE_ORDER_INVALID'],
 ['unrelated extra data',s=>s.stageRows[0].raw='SYNTHETIC_PRIVATE_SENTINEL','STAGE_ORDER_INVALID'],
 ['invalid reason',s=>s.stageRows[1].reason='INVALID','STAGE_OBSERVATION_INVALID'],
 ['wrong anchor bytes',s=>s.stageRows[0].reason='HASH_MISMATCH','STAGE_OBSERVATION_INVALID'],
 ['receipt attribution failure',s=>s.checks.identity=false,'RECEIPT_NOT_PROVEN'],
])test('stage rejects '+name,()=>{
 const s=stageFixture();mutate(s);const d=localizeNaturalStages(s);assert.equal(d.gap,gap);assert.equal(d.status,'NOT_PROVEN');assert.equal(d.attribution,'NOT_PROVEN');assert.deepEqual(d.observations,[]);
});
test('retained prototype independent 72-window comparison',()=>{
 const s=stageFixture(),r=s.receipt,at=s.body.indexOf(Buffer.from("id='gform_confirmation_wrapper_21'"))-r.marker_offset;
 const fragment=s.body.subarray(at,at+r.output_bytes);
 const variants=[fragment,Buffer.from(fragment.toString().replace('synthetic','different')),Buffer.from(fragment.toString().replace("id='gform_confirmation_message_21'",'id="gform_confirmation_message_21"')),Buffer.from(fragment.toString().replace('synthetic','synthetic&nbsp;')),Buffer.concat([Buffer.from('x'),fragment]),fragment.subarray(1)];
 let count=0;
 for(const prefix of ['', 'a', 'abc', ' فارسی '])for(const suffix of ['', 'q', '</main>'])for(const candidate of variants){
  const b=Buffer.concat([Buffer.from(prefix),candidate,Buffer.from(suffix)]);
  const expected=Array.from({length:Math.max(0,b.length-fragment.length+1)},(_,i)=>b.subarray(i,i+fragment.length).equals(fragment)).some(Boolean);
  assert.equal(compareSnapshot(r,b)==='EXACT_MATCH',expected);count++;
 }
 assert.equal(count,72);
});
test('stage projection CLI retains old byte verdict and emits only fixed localization',()=>{
 const report=reportFixture(),n=report.natural_diagnostic.observation,s=stageFixture();
 s.stageRows[2].reason='HASH_MISMATCH';s.body=Buffer.from(s.body.toString().replace('synthetic','different'));
 n.stage_diagnostic=localizeNaturalStages(s);n.checks.bytes=false;n.reject_changed_response=false;n.byte_diagnostic={reason:'HASH_MISMATCH',marker_control:'BLOCKED_BY_BASELINE',content_control:'BLOCKED_BY_BASELINE'};
 const actual=runProjection(report);assert.equal(actual.status,1);assert.equal(actual.report.qualification,'NOT_PROVEN');assert.equal(actual.report.diagnostic,'NOT_PROVEN');
 assert.equal(actual.report.stage_diagnostic.first,'CONTENT_RETURN');assert.equal(actual.report.stage_diagnostic.attribution,'VERIFIED');assert.deepEqual(actual.report.stage_diagnostic,n.stage_diagnostic);
});
for(const [name,mutate] of [
 ['raw extra field',n=>n.stage_diagnostic.raw='SYNTHETIC_PRIVATE_SENTINEL'],
 ['raw reason',n=>n.stage_diagnostic.observations[0].reason='SYNTHETIC_PRIVATE_SENTINEL'],
 ['wrong stage order',n=>n.stage_diagnostic.observations.reverse()],
 ['false attribution',n=>n.stage_diagnostic.observations[1].attributed=false],
 ['false aggregate',n=>n.stage_diagnostic.first='HTTP_RESPONSE'],
 ['HTTP disagreement',n=>{n.checks.bytes=false;n.reject_changed_response=false;n.byte_diagnostic={reason:'HASH_MISMATCH',marker_control:'BLOCKED_BY_BASELINE',content_control:'BLOCKED_BY_BASELINE'};}],
 ['missing baseline proof',n=>n.visible_expected=false],
 ['unknown gap',n=>n.stage_diagnostic={...stageGap(),gap:'SYNTHETIC_PRIVATE_SENTINEL'}],
])test('stage projection CLI rejects '+name,()=>{
 const report=reportFixture(),n=report.natural_diagnostic.observation;n.stage_diagnostic=localizeNaturalStages(stageFixture());mutate(n);
 const actual=runProjection(report);assert.equal(actual.report.stage_diagnostic.status,'NOT_PROVEN');assert.equal(actual.report.stage_diagnostic.attribution,'NOT_PROVEN');assert.deepEqual(actual.report.stage_diagnostic.observations,[]);
});
test('stage projection blocks incomplete cleanup without weakening existing verdict',()=>{
 const report=reportFixture();report.natural_diagnostic.observation.stage_diagnostic=localizeNaturalStages(stageFixture());report.cleanup='NOT_PROVEN';
 const actual=runProjection(report);assert.equal(actual.status,1);assert.equal(actual.report.stage_diagnostic.gap,'BASELINE_OR_CLEANUP_NOT_PROVEN');
});
