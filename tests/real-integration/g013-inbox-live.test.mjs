import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {validateInboxWitness,checkMatrix,loadInboxReference,writeInboxWitness} from './g013-inbox-live.mjs';
const head='a'.repeat(40),snapshot='b'.repeat(64);
const ref=(profile='BASELINE',locale='fa_IR')=>({schema:'g013-inbox-reference-v2',head,snapshot,profile,locale,actor:1,form:15,fixtures:{alpha:{id:26,due:1774044900},beta:{id:27,due:1900275300},gamma:{id:28,due:0}},additional:[],query_ids:[26,27,28]});
const cases=()=>['gravity-flow','flow-frontend'].flatMap(surface=>[1280,390].map(width=>({surface,width,initial:[26,27,28,40],filtered:[{fixture:'alpha',query:'1774044900',ids:[26]},{fixture:'beta',query:'1900275300',ids:[27]}],restored:[40,28,27,26],status:'PASS'})));
const doc=()=>({schema:'g013-inbox-live-v1',head,snapshot,profile:'BASELINE',locale:'fa_IR',cases:cases()});
test('exact fresh reference admits two actual distinct filtered identities and restoration',()=>assert.equal(validateInboxWitness(doc(),ref()),true));
for(const [name,mutate] of [
 ['foreign head',d=>d.head='c'.repeat(40)],['stale snapshot',d=>d.snapshot='c'.repeat(64)],
 ['borrowed locale',d=>d.locale='en_US'],['missing case',d=>d.cases.pop()],
 ['duplicate case',d=>d.cases[1]=d.cases[0]],['empty initial',d=>d.cases[0].initial=[]],
 ['duplicate initial',d=>d.cases[0].initial=[26,26]],['wrong row same count',d=>d.cases[0].filtered[0].ids=[99]],
 ['extra result',d=>d.cases[0].filtered[0].ids=[26,27]],['stale filter',d=>d.cases[0].filtered[1].ids=[26]],
 ['query mismatch',d=>d.cases[0].filtered[0].query='1900275300'],['wrong restored same count',d=>d.cases[0].restored=[26,27,28,99]],
 ['missing restoration',d=>d.cases[0].restored=null],['unproven status',d=>d.cases[0].status='NOT_PROVEN'],
 ['fractional id',d=>d.cases[0].initial=[26.1]],['wrong viewport',d=>d.cases[0].width=320]
])test('reject '+name,()=>{const d=doc();mutate(d);assert.throws(()=>validateInboxWitness(d,ref()),/G013_INBOX_LIVE_NOT_PROVEN/);});
test('matrix independent reader requires all four profiles and rejects wrong reference actor',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'g013-grid-matrix-'));
 try{
  const write=(r)=>writeFileSync(path.join(dir,'g013-inbox-reference-'+r.profile.toLowerCase().replace('_','-')+'-'+r.locale+'.json'),JSON.stringify(r));
  for(const p of ['BASELINE','WITH_VAZIR'])for(const l of ['fa_IR','en_US']){const r=ref(p,l);write(r);writeInboxWitness(dir,r,cases());}
  assert.equal(checkMatrix(dir,head,snapshot),16);
  write({...ref(),actor:2});assert.throws(()=>loadInboxReference(dir,head,snapshot,'BASELINE','fa_IR'));
  write(ref());
  const different=ref('WITH_VAZIR','en_US');different.fixtures.gamma.id=88;different.query_ids=[26,27,88];write(different);assert.throws(()=>checkMatrix(dir,head,snapshot));
  const withExtra={...ref('WITH_VAZIR','en_US'),additional:[{id:29,due:1900269180}],query_ids:[26,27,28,29]};
  write(withExtra);assert.throws(()=>checkMatrix(dir,head,snapshot),'profile-specific extra membership cannot pass');
  write({...withExtra,query_ids:[26,27,28,99]});assert.throws(()=>loadInboxReference(dir,head,snapshot,'WITH_VAZIR','en_US'),'unaccounted extra ID');
  write({...withExtra,additional:[{id:26,due:1900269180}]});assert.throws(()=>loadInboxReference(dir,head,snapshot,'WITH_VAZIR','en_US'),'duplicate reference ID');
  write({...withExtra,additional:[{id:29,due:1900275300}]});assert.throws(()=>loadInboxReference(dir,head,snapshot,'WITH_VAZIR','en_US'),'conflicting target due');
  for(const p of ['BASELINE','WITH_VAZIR'])for(const l of ['fa_IR','en_US']){write({...ref(p,l),additional:[{id:29,due:1900269180}],query_ids:[26,27,28,29]});}
  assert.equal(checkMatrix(dir,head,snapshot),16,'same validated extra across all profiles');
  write({...withExtra,additional:[{id:29,due:1900269181}]});assert.throws(()=>checkMatrix(dir,head,snapshot),'extra due drift');
  write(ref('WITH_VAZIR','en_US'));rmSync(path.join(dir,'g013-inbox-live-with-vazir-en_US.json'));assert.throws(()=>checkMatrix(dir,head,snapshot));
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('actual PHP reference checks actor, pending state, exact form and query identities',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'g013-grid-php-'));
 try{
  const manifest={persiangravity_source_commit:head,g008_flow_form_id:15,g008_flow_entry_detail_candidate_entry_id:29,g008_flow_entry_detail_range_entry_id:30,g008_flow_entry_detail_candidate_step_id:5,g008_flow_entry_detail_candidate_entries:[{id:29,date_created:'2030-03-20 20:29:00',workflow_timestamp:1900269060,workflow_step:5,workflow_final_status:'pending',due_timestamp:1900269180},{id:30,date_created:'2124-03-20 00:00:00',workflow_timestamp:4866580800,workflow_step:5,workflow_final_status:'pending',due_timestamp:4866584400}],g008_flow_entries:Object.entries(ref().fixtures).map(([key,f])=>({key,id:f.id,expected_due_timestamp:f.due}))};
  const shim=path.join(dir,'shim.php'),manifestPath=path.join(dir,'manifest.json'),target=path.join(dir,'g013-inbox-reference-baseline-fa_IR.json');
  writeFileSync(manifestPath,JSON.stringify(manifest));
  writeFileSync(shim,`<?php
define('ABSPATH',__DIR__); define('GRAVITY_FLOW_VERSION','3.1.0');
$stub_manifest=json_decode(file_get_contents(getenv('WU008_MANIFEST_PATH')),true);
$stub_fixtures=[];foreach($stub_manifest['g008_flow_entries'] as $f)$stub_fixtures[$f['id']]=$f;
foreach($stub_manifest['g008_flow_entry_detail_candidate_entries'] as $f){$f['key']=$f['id']===29?'entry-detail-candidate':'entry-detail-range-fallback';$f['expected_due_timestamp']=$f['due_timestamp'];$stub_fixtures[$f['id']]=$f;}
$bad=getenv('BAD');
function get_user_by($k,$v){global $bad;return (object)['ID'=>$bad==='actor'?2:1];}
function get_locale(){global $bad;return $bad==='locale'?'en_US':'fa_IR';}
function get_user_locale($u){return 'fa_IR';}
function wp_set_current_user($id){if($id!==1)throw new Exception('wrong actor');}
function is_wp_error($v){return false;}
function gform_get_meta($id,$key){global $bad,$stub_fixtures;if($id<=28)return $bad==='pending'?'approved':'pending';if($key==='workflow_final_status')return $bad==='extra-status'?'approved':'pending';if($key==='workflow_step')return $bad==='extra-step-meta'?6:5;if($key==='workflow_timestamp')return $stub_fixtures[$id]['workflow_timestamp']+($bad==='extra-timestamp'?1:0);return false;}
function wp_list_pluck($rows,$k){return array_column($rows,$k);}
function wp_json_encode($v,$flags){global $bad;return $bad==='encode'?false:json_encode($v,$flags);}
class GFAPI{static function get_entry($id){global $stub_fixtures,$stub_manifest,$bad;$f=$stub_fixtures[$id];return ['id'=>$id,'form_id'=>($bad==='form'||($bad==='extra-form'&&$id>28))?999:$stub_manifest['g008_flow_form_id'],'1'=>($bad==='marker'||($bad==='extra-marker'&&$id>28))?'wrong':$f['key'],'date_created'=>$id>28&&$bad==='extra-date'?'changed':($f['date_created']??'')];}}
class Step{public $due_date;function __construct(public $id){global $stub_fixtures;$this->due_date=$stub_fixtures[$id]['expected_due_timestamp']>0;} function get_due_date_timestamp(){global $stub_fixtures,$bad;return $stub_fixtures[$this->id]['expected_due_timestamp']+(($bad==='due'||($bad==='extra-due'&&$this->id>28))?1:0);} function get_assignees(){return [new class($this->id){function __construct(public $id){} function get_key(){global $bad;return ($bad==='assignee'||($bad==='extra-assignee'&&$this->id>28))?'user_id|2':'user_id|1';}}];}}
class Gravity_Flow_API{function __construct($id){} function get_current_step($e){global $bad;return ($bad==='step'||($bad==='extra-step'&&$e['id']>28))?false:new Step($e['id']);} static function get_inbox_entries($args,&$total){global $stub_fixtures,$stub_manifest,$bad;if($args!==['form_id'=>$stub_manifest['g008_flow_form_id'],'user_id'=>1,'filter_key'=>'workflow_user_id_1','paging'=>['page_size'=>50]])throw new Exception('wrong scope');$total=$bad==='total'?4:3;$ids=[26,27,28];if($bad==='wrong-row')$ids[0]=999;if($bad==='duplicate')$ids[0]=$ids[1];if($bad==='extra-known'||str_starts_with($bad,'extra-')&&$bad!=='extra-unknown'&&$bad!=='extra-both'){$ids[]=29;$total++;}if($bad==='extra-both'){$ids[]=29;$ids[]=30;$total+=2;}if($bad==='extra-unknown'){$ids[]=999;$total++;}return array_map(fn($id)=>['id'=>$id],$ids);}}
require $argv[1];
`);
  const phases={none:'WRITE',actor:'ACTOR',locale:'ACTOR',pending:'PENDING',form:'ENTRY',marker:'ENTRY',due:'DUE',assignee:'ASSIGNEE',step:'STEP',total:'QUERY_SHAPE','wrong-row':'QUERY_MISSING',duplicate:'QUERY_SHAPE','extra-known':'WRITE','extra-both':'WRITE','extra-unknown':'QUERY_EXTRA_UNKNOWN','extra-form':'QUERY_EXTRA_KNOWN','extra-marker':'QUERY_EXTRA_KNOWN','extra-date':'QUERY_EXTRA_KNOWN','extra-status':'QUERY_EXTRA_KNOWN','extra-step-meta':'QUERY_EXTRA_KNOWN','extra-timestamp':'QUERY_EXTRA_KNOWN','extra-step':'QUERY_EXTRA_KNOWN','extra-assignee':'QUERY_EXTRA_KNOWN','extra-due':'QUERY_EXTRA_KNOWN',encode:'WRITE'};
  for(const [bad,phase] of Object.entries(phases)){
   rmSync(target,{force:true});
   writeFileSync(path.join(dir,'g013-stage'),'BASELINE_fa_IR_INBOX_REF_ENV\n');
   const r=spawnSync('php',[shim,new URL('./g013-inbox-reference.php',import.meta.url).pathname],{encoding:'utf8',env:{...process.env,BAD:bad,WU008_MANIFEST_PATH:manifestPath,WU008_PGR_SHA:head,WU008_G013_DB_SNAPSHOT_SHA:snapshot,WU008_PACKAGE_DIR:dir,G013_INBOX_PROFILE:'BASELINE',G013_INBOX_LOCALE:'fa_IR'}});
   const accepted=['none','extra-known','extra-both'].includes(bad);
   assert.equal(r.status===0,accepted,bad+': '+r.stderr);
   assert.equal(readFileSync(path.join(dir,'g013-stage'),'utf8'),'BASELINE_fa_IR_INBOX_REF_'+phase+'\n',bad);
   if(accepted){
    const result=loadInboxReference(dir,head,snapshot,'BASELINE','fa_IR');
    const expectedAdditional=bad==='none'?[]:bad==='extra-known'?[{id:29,due:1900269180}]:[{id:29,due:1900269180},{id:30,due:4866584400}];
    assert.deepEqual(result.fixtures,ref().fixtures);
    assert.deepEqual(result.additional,expectedAdditional);
    assert.deepEqual(result.query_ids,[26,27,28,...expectedAdditional.map(x=>x.id)]);
   }else assert.throws(()=>readFileSync(target),'rejected input must not create witness');
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});
