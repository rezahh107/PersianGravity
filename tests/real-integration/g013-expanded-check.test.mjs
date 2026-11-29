import { classifyPageErrorOwner, pageErrorSignature } from './vazir-page-events.mjs';
import { exactGravityViewLabel, gravityViewTargetLabel, nativeEditorControlReady } from './g013-gravityview-option.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateReport,validateAll,claims,names,safeSummary} from './g013-expanded-check.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const head='a'.repeat(40),snapshot='b'.repeat(64),key='baseline-fa_IR';
function valid(){
  const cases=[];
  for(const name of names)for(const width of [1280,390]){
    const ids=['manage_tab','install_tab'];
    cases.push({name,width,status:'PASS',font:{loadedFace:false,hasVazir:false,documentWidth:width},
      observed:[...claims[name]],
      geometry:ids.map(id=>({id,left:5,right:width-5,width:width-10,height:38,viewport:width,
        scrollWidth:width-10,clientWidth:width-10})),
      screenshot:key+'-'+name+'-'+width+'.jpg'});
  }
  return {schema:'g013-extended-browser-v3',head,profile:'BASELINE',locale:'fa_IR',
    environment:{wordpress:'6.8.3',playwright:'1.55.0',snapshot,
      gravity:{gravityforms:'3.1.1.1',gravityflow:'3.1.0',gravityview:'3.3.4',
        gravityperks:'2.3.16',gpadvancedselect:'1.1.21'}},
    cases,deferred:[1280,390].map(width=>({name:'gv-block-editor',width,status:'DEFERRED_BY_OWNER',qualification:'NOT_PROVEN'})),status:'PASS'};
}
test('A03 producer keeps only retained Perks cases in the executed inventory',()=>{
  const source=fs.readFileSync(new URL('./g013-expanded-browser.mjs',import.meta.url),'utf8');
  assert.match(source,/await runCase\('perks-admin',width,perks\)/);
  assert.doesNotMatch(source,/await runCase\('gv-block-editor'/);
  assert.match(source,/report\.cases\.length===2/);
  assert.match(source,/await managePanel\.waitFor\(\{state:'hidden'/);
  assert.match(source,/await installPanel\.waitFor\(\{state:'hidden'/);
});
test('approved eight retained Perks cases are complete without FUP or editor admission',()=>{
  assert.deepEqual(names,['perks-admin']);
  const d=valid();
  assert.doesNotThrow(()=>validateReport(d,key,head));
  d.environment.gravity.gpfileuploadpro='1.5.13'; // optional historical WU008 metadata
  assert.doesNotThrow(()=>validateReport(d,key,head));
});
for(const [name,mutate] of [
  ['failed retained Perks scene',d=>d.cases[1].status='FAIL'],
  ['unexecuted retained Perks scene',d=>d.cases[1].status='NOT_PROVEN'],
  ['excluded editor substituted for retained Perks',d=>d.cases[0].name='gv-block-editor'],
  ['excluded editor added as PASS',d=>d.cases.push({...d.cases[0],name:'gv-block-editor'})],
  ['deferral mislabeled PASS',d=>d.deferred[0].status='PASS'],
  ['deferral qualification mislabeled PASS',d=>d.deferred[0].qualification='PASS'],
  ['missing deferred disposition',d=>d.deferred.pop()],
  ['missing Perks keyboard toggle',d=>d.cases[0].observed.pop()],
  ['forged snapshot',d=>d.environment.snapshot=''],
  ['wrong GravityView version',d=>d.environment.gravity.gravityview='3.3.5'],
  ['missing mobile scenario',d=>d.cases.pop()],
  ['duplicate scene',d=>d.cases[0]=d.cases[1]],
  ['clipped retained control',d=>d.cases[1].geometry[0].right=4500],
  ['duplicate geometry',d=>d.cases[1].geometry[1]=d.cases[1].geometry[0]],
  ['unsafe screenshot path',d=>d.cases[1].screenshot='../../secret.txt'],
  ['changed locale',d=>d.locale='en_US'],
  ['obsolete excluded scenario',d=>d.cases[0].name='fup-crop'],
])test('reject '+name,()=>{
  const d=valid();mutate(d);
  assert.throws(()=>validateReport(d,key,head),/G013_EXTENDED_EVIDENCE_REJECTED/);
});
test('real Persian WITH_VAZIR requires computed and loaded Vazirmatn',()=>{
  const d=valid();d.profile='WITH_VAZIR';
  for(const c of d.cases){c.font.hasVazir=true;c.font.loadedFace=true;
    c.screenshot='with-vazir-fa_IR-'+c.name+'-'+c.width+'.jpg';}
  assert.doesNotThrow(()=>validateReport(d,'with-vazir-fa_IR',head));
  d.cases[0].font.loadedFace=false;
  assert.throws(()=>validateReport(d,'with-vazir-fa_IR',head),/G013_EXTENDED_EVIDENCE_REJECTED/);
});
test('safe summary accounts for both retained cases and cannot promote excluded or malformed evidence',()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'g013-safe-'));
  try{
    const d=valid(), file=path.join(tmp,'baseline-fa_IR.json');
    const summary=()=>{fs.writeFileSync(file,JSON.stringify(d));return safeSummary(tmp,head);};
    assert.match(summary(),/baseline-fa_IR=PASS,cases=PP,deferred=DEFERRED_BY_OWNER\/NOT_PROVEN/);
    d.status='NOT_PROVEN';d.cases[0].status='NOT_PROVEN';d.cases[1].status='FAIL';
    d.cases[0].observed=['private-canary'];d.cases[0].stage='UNTRUSTED_VALUE';
    const line=summary();
    assert.match(line,/baseline-fa_IR=FAIL,cases=NF/);
    assert.ok(!line.includes('private-canary')&&!line.includes('UNTRUSTED_VALUE'));
    d.status='PASS';d.cases[0].status='PASS';d.cases[1].status='PASS';
    d.cases.push({...d.cases[0],name:'gv-block-editor'});
    assert.match(summary(),/baseline-fa_IR=NOT_PROVEN,cases=PP/);
    d.cases.pop();d.cases[0].name='gv-block-editor';
    assert.match(summary(),/baseline-fa_IR=NOT_PROVEN,cases=UP/);
    d.head='c'.repeat(40);
    assert.match(summary(),/baseline-fa_IR=NOT_PROVEN,cases=UU/);
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('eight retained scenes reject WITH_VAZIR-only overflow',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-pair-overflow-'));
  try{
    for(const locale of ['fa_IR','en_US'])for(const withFont of [false,true]){
      const k=(withFont?'with-vazir-':'baseline-')+locale;
      const d=valid();d.profile=withFont?'WITH_VAZIR':'BASELINE';d.locale=locale;
      for(const c of d.cases){
        c.screenshot=k+'-'+c.name+'-'+c.width+'.jpg';
        if(withFont&&locale==='fa_IR'){c.font.hasVazir=true;c.font.loadedFace=true;}
      }
      fs.writeFileSync(path.join(dir,k+'.json'),JSON.stringify(d));
    }
    assert.deepEqual(validateAll(dir,head,{files:false}),{profiles:4,scenarios:8});
    const p=path.join(dir,'with-vazir-fa_IR.json'),d=JSON.parse(fs.readFileSync(p,'utf8'));
    d.cases.find(c=>c.name==='perks-admin'&&c.width===390).font.documentWidth=405;
    fs.writeFileSync(p,JSON.stringify(d));
    assert.throws(()=>validateAll(dir,head,{files:false}),/WITH_VAZIR-only document overflow/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('corrupt screenshot bytes fail',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-bytes-'));
  try{
    const d=valid();
    for(const c of d.cases)fs.writeFileSync(path.join(dir,c.screenshot),'not a jpeg');
    assert.throws(()=>validateReport(d,key,head,{files:true,dir}),/corrupt genuine screenshot/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('GravityView option identification uses the exact source View ID and full localized label',()=>{
  const views=[{value:'17',label:'Dates (local) (#17)'},{value:'29',label:'Dates (local) (#29)'}];
  const label=gravityViewTargetLabel('17',views);
  assert.equal(label,'Dates (local) (#17)');
  const match=exactGravityViewLabel(label);
  assert.match('  Dates   (local) (#17)  ',match);
  assert.doesNotMatch(views[1].label,match);
  assert.doesNotMatch('Dates (local)',match);
  assert.doesNotMatch('Other Dates (local) (#17)',match);
  assert.equal(gravityViewTargetLabel('17',[...views,{...views[0]}]),null);
  assert.equal(gravityViewTargetLabel('17',[...views,{value:'42',label:views[0].label}]),null);
  assert.equal(gravityViewTargetLabel('17',[{value:'17',label:'Dates (local) (#29)'}]),null);
  assert.equal(gravityViewTargetLabel('99',views),null);
});

test('Expanded page error provenance uses the installed plugin basename and site origin',()=>{
  const site='http://127.0.0.1:8080';
  const stack=source=>'TypeError: synthetic\n    at callback ('+source+':12:9)';
  assert.equal(classifyPageErrorOwner(stack(site+'/wp-content/plugins/persian-gravityforms/assets/a.js'),site),'PERSIANGRAVITY');
  assert.equal(classifyPageErrorOwner(stack(site+'/wp-content/plugins/gravityview/assets/a.js'),site),'GRAVITYVIEW');
  assert.equal(classifyPageErrorOwner(stack(site+'/wp-content/plugins/gravityview-other/assets/a.js'),site),'UNKNOWN');
  assert.equal(classifyPageErrorOwner(stack(site+'/wp-content/plugins/gravityforms/assets/a.js'),site),'GRAVITY_FORMS');
  assert.equal(classifyPageErrorOwner(stack(site+'/wp-content/plugins/gp-advanced-select/assets/a.js'),site),'ADVANCED_SELECT');
  assert.equal(classifyPageErrorOwner(stack(site+'/wp-includes/js/core.js'),site),'WP_CORE');
  assert.equal(classifyPageErrorOwner(stack('https://unrelated.invalid/wp-content/plugins/gravityview/a.js'),site),'UNKNOWN');
  assert.equal(classifyPageErrorOwner(stack('blob:'+site+'/anonymous')+stack(site+'/wp-content/plugins/gravityview/a.js'),site),'UNKNOWN');
  assert.equal(classifyPageErrorOwner('TypeError: '+site+'/wp-content/plugins/gravityview/a.js',site),'UNKNOWN');
});


test('private exception signature compares the same script and offset without query data',()=>{
  const site='http://127.0.0.1:8080';
  const error=(query,column,message='synthetic')=>({
    name:'TypeError',message,stack:'TypeError\n    at example ('+site+
      '/wp-content/plugins/gravityforms/build/editor.js?'+query+':4:'+column+')',
  });
  const first=pageErrorSignature(error('first',7),site);
  assert.ok(first);
  assert.equal(first,pageErrorSignature(error('second',7),site));
  assert.notEqual(first,pageErrorSignature(error('first',8),site));
  assert.notEqual(first,pageErrorSignature(error('first',7,'other'),site));
  assert.equal(pageErrorSignature(error('first',7),'https://unrelated.invalid'),null);
});


test('native editor control recognises only the exact paragraph page with the pinned selectors',()=>{
  const stores=(id,type,names)=>({select:key=>key==='core/editor'?
    {getCurrentPostId:()=>id,getCurrentPostType:()=>type}:
    {getBlocks:()=>names.map(name=>({name}))}});
  assert.equal(nativeEditorControlReady(17,stores(17,'page',['core/paragraph'])),true);
  assert.equal(nativeEditorControlReady(17,stores(18,'page',['core/paragraph'])),false);
  assert.equal(nativeEditorControlReady(17,stores(17,'post',['core/paragraph'])),false);
  assert.equal(nativeEditorControlReady(17,stores(17,'page',['gk-gravityview-blocks/view'])),false);
  assert.equal(nativeEditorControlReady(17,stores(17,'page',[])),false);
});
