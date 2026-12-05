import { classifyPageErrorOwner, pageErrorSignature } from './vazir-page-events.mjs';
import { exactGravityViewLabel, gravityViewTargetLabel, nativeEditorControlReady } from './g013-gravityview-option.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateReport,validateAll,claims,names,safeSummary} from './g013-expanded-check.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {inflateSync} from 'node:zlib';

const head='a'.repeat(40),snapshot='b'.repeat(64),key='baseline-fa_IR';
const images={
      1280:inflateSync(Buffer.from('eNrtzL0JgEAYg+EcIhxYqKDzWAgHOpdDOI6FQ/jTuMnnaaetjcX7pAshttihog9dkHOSi5HtamVfTcp8MqTxtpTNqu//hyTWVfFuZZv8tW00CgAAAAAAAH+Q23oCLaZRng==','base64')),
      390:inflateSync(Buffer.from('eNr7f+P/AwYBLzdPNwZGRgYGRiBk+H+bwZnhP6XgAAM3B7MPYxsjoyDD/yMMomDzUQAzUFhEAF2U4f8tBg6QWnuGGQyjYBSMglEwCmCF400AMn9R2Q==','base64')),
    };
function writeCaseScreenshots(dir,d){
  for(const c of d.cases)fs.writeFileSync(path.join(dir,c.screenshot),images[c.width]);
}
function valid(){
  const cases=[];
  for(const name of names)for(const width of [1280,390]){
    const ids=['manage_tab','install_tab'];
    cases.push({name,width,status:'PASS',firstPageError:null,font:{loadedFace:false,hasVazir:false,documentWidth:width},
      observed:[...claims[name]],
      geometry:ids.map(id=>({id,left:5,right:width-5,width:width-10,height:38,viewport:width,
        scrollWidth:width-10,clientWidth:width-10,top:50,bottom:88,
        viewportHeight:width===1280?900:844,scrollHeight:38,clientHeight:38})),
      screenshot:key+'-'+name+'-'+width+'.jpg'});
  }
  for(const c of cases)c.initialGeometry=structuredClone(c.geometry);
  return {schema:'g013-extended-browser-v3',head,profile:'BASELINE',locale:'fa_IR',
    environment:{wordpress:'6.8.3',php:'8.2.36',chromium:'140.0.7339.16',playwright:'1.55.0',snapshot,
      gravity:{persiangravity:'4.10.0',gravityforms:'3.1.1.1',gravityflow:'3.1.0',gravityview:'3.3.4',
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
  ['PASS with actual page error',d=>d.cases[0].firstPageError={name:'TypeError',owner:'GRAVITY_FORMS'}],
  ['PASS without positive no-error evidence',d=>{delete d.cases[0].firstPageError;}],
  ['PASS with failure stage',d=>d.cases[0].failureStage='SCREENSHOT'],
  ['PASS with failure class',d=>d.cases[0].failure_class='UNSATISFIED_REAL_BEHAVIOR'],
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
    writeCaseScreenshots(tmp,d);
    const summary=()=>{fs.writeFileSync(file,JSON.stringify(d));return safeSummary(tmp,head);};
    assert.match(summary(),/baseline-fa_IR=PASS,cases=PP,deferred=DEFERRED_BY_OWNER\/NOT_PROVEN/);
    d.cases[0].firstPageError={name:'TypeError',owner:'GRAVITY_FORMS'};
    assert.match(summary(),/baseline-fa_IR=NOT_PROVEN,cases=NP/);
    d.cases[0].firstPageError=null;
    d.status='NOT_PROVEN';d.cases[0].status='NOT_PROVEN';d.cases[1].status='FAIL';
    d.cases[0].observed=['private-canary'];d.cases[0].stage='UNTRUSTED_VALUE';
    const line=summary();
    assert.match(line,/baseline-fa_IR=FAIL,cases=NF/);
    assert.ok(!line.includes('private-canary')&&!line.includes('UNTRUSTED_VALUE'));
    d.status='PASS';d.cases[0].status='PASS';d.cases[1].status='PASS';
    // Restore the valid retained record before testing the unrelated extra case.
    d.cases[0]=valid().cases[0];
    d.cases.push({...d.cases[0],name:'gv-block-editor'});
    assert.match(summary(),/baseline-fa_IR=NOT_PROVEN,cases=PP/);
    d.cases.pop();d.cases[0].name='gv-block-editor';
    assert.match(summary(),/baseline-fa_IR=NOT_PROVEN,cases=UP/);
    d.head='c'.repeat(40);
    assert.match(summary(),/baseline-fa_IR=NOT_PROVEN,cases=UU/);
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('eight retained scenes require matching Core identity and reject new or worsened overflow',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-pair-overflow-'));
  try{
    const coreDir=path.join(dir,'core');fs.mkdirSync(coreDir);
    for(const locale of ['fa_IR','en_US'])for(const withFont of [false,true]){
      const k=(withFont?'with-vazir-':'baseline-')+locale;
      const d=valid();d.profile=withFont?'WITH_VAZIR':'BASELINE';d.locale=locale;
      for(const c of d.cases){
        c.screenshot=k+'-'+c.name+'-'+c.width+'.jpg';
        if(withFont&&locale==='fa_IR'){c.font.hasVazir=true;c.font.loadedFace=true;}
      }
      fs.writeFileSync(path.join(dir,k+'.json'),JSON.stringify(d));
      fs.writeFileSync(path.join(coreDir,k+'.json'),JSON.stringify({
        schema:'g013-vazir-coexistence-v1',exact_head:head,status:'PASS',
        profile:d.profile,locale,persiangravity_version:d.environment.gravity.persiangravity,
        environment:{...d.environment,db_snapshot_sha256:snapshot}}));
    }
    const opts={files:false,coreDir};
    assert.deepEqual(validateAll(dir,head,opts),{profiles:4,scenarios:8});
    assert.throws(()=>validateAll(dir,head,{files:false}),/missing validated Core evidence directory/);
    const coreFile=path.join(coreDir,'baseline-fa_IR.json');
    const original=fs.readFileSync(coreFile,'utf8');
    for(const mutate of [
      x=>{x.environment.db_snapshot_sha256='c'.repeat(64);},
      x=>{x.exact_head='c'.repeat(40);},
      x=>{x.locale='en_US';},
    ]){
      const wrong=JSON.parse(original);mutate(wrong);
      fs.writeFileSync(coreFile,JSON.stringify(wrong));
      assert.throws(()=>validateAll(dir,head,opts),/Core\/Expanded runtime environment drift/);
    }
    fs.writeFileSync(coreFile,original);
    // Each inventory remains internally consistent but the two inventories differ.
    const corePaths=['baseline-fa_IR','baseline-en_US','with-vazir-fa_IR','with-vazir-en_US']
      .map(k=>path.join(coreDir,k+'.json'));
    const originalCore=corePaths.map(file=>fs.readFileSync(file,'utf8'));
    for(let i=0;i<corePaths.length;i++){
      const changed=JSON.parse(originalCore[i]);changed.environment.db_snapshot_sha256='d'.repeat(64);
      fs.writeFileSync(corePaths[i],JSON.stringify(changed));
    }
    assert.throws(()=>validateAll(dir,head,opts),/Core\/Expanded runtime environment drift/);
    for(let i=0;i<corePaths.length;i++)fs.writeFileSync(corePaths[i],originalCore[i]);
    assert.deepEqual(validateAll(dir,head,opts),{profiles:4,scenarios:8});
    const p=path.join(dir,'with-vazir-fa_IR.json'),d=JSON.parse(fs.readFileSync(p,'utf8'));
    d.cases.find(c=>c.name==='perks-admin'&&c.width===390).font.documentWidth=405;
    fs.writeFileSync(p,JSON.stringify(d));
    assert.throws(()=>validateAll(dir,head,opts),/WITH_VAZIR-only document overflow/);
    const baselinePath=path.join(dir,'baseline-fa_IR.json'),b=JSON.parse(fs.readFileSync(baselinePath,'utf8'));
    const mobile=x=>x.cases.find(c=>c.width===390);
    mobile(b).font.documentWidth=405;
    fs.writeFileSync(baselinePath,JSON.stringify(b));
    assert.deepEqual(validateAll(dir,head,opts),{profiles:4,scenarios:8});
    mobile(d).font.documentWidth=406;fs.writeFileSync(p,JSON.stringify(d));
    assert.throws(()=>validateAll(dir,head,opts),/worsened preexisting document overflow/);
    mobile(d).font.documentWidth=404;
    const before=mobile(b).geometry[0],after=mobile(d).geometry[0];
    before.scrollWidth=before.clientWidth+2;after.scrollWidth=after.clientWidth+2;
    fs.writeFileSync(baselinePath,JSON.stringify(b));fs.writeFileSync(p,JSON.stringify(d));
    assert.deepEqual(validateAll(dir,head,opts),{profiles:4,scenarios:8});
    after.scrollWidth+=1;fs.writeFileSync(p,JSON.stringify(d));
    assert.throws(()=>validateAll(dir,head,opts),/worsened nested control clipping/);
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

// Counterexamples exercise the complete production verifier, not a copied predicate.
for(const [name,mutate] of [
  ['contradictory horizontal width',d=>{d.cases[0].geometry[0].width=2;}],
  ['reversed horizontal edges',d=>{d.cases[0].geometry[0].left=110;d.cases[0].geometry[0].right=10;}],
  ['missing observed PHP identity',d=>{delete d.environment.php;}],
  ['wrong PHP series',d=>{d.environment.php='8.3.1';}],
  ['missing observed Chromium identity',d=>{delete d.environment.chromium;}],
  ['wrong pinned Chromium',d=>{d.environment.chromium='141.0.0.0';}],
  ['missing PGR identity',d=>{delete d.environment.gravity.persiangravity;}],
])test('recovery rejects '+name,()=>{
  const d=valid();mutate(d);
  assert.throws(()=>validateReport(d,key,head),/G013_EXTENDED_EVIDENCE_REJECTED/);
});
test('measured horizontal rounding remains admissible',()=>{
  const d=valid();d.cases[0].geometry[0].width+=1;
  assert.doesNotThrow(()=>validateReport(d,key,head));
  d.cases[0].geometry[0].width-=2;
  assert.doesNotThrow(()=>validateReport(d,key,head));
});
for(const [name,mutate,status,codes] of [
  ['valid',()=>{},'PASS','PP'],
  ['geometry contradiction',d=>{d.cases[0].geometry[0].width=2;},'NOT_PROVEN','NP'],
  ['missing actual interaction claim',d=>{d.cases[0].observed.pop();},'NOT_PROVEN','NP'],
  ['unsafe image name',d=>{d.cases[0].screenshot='private-canary';},'NOT_PROVEN','NP'],
  ['duplicate case',d=>{d.cases.push(structuredClone(d.cases[0]));},'NOT_PROVEN','NP'],
  ['conflicting duplicate failure',d=>{d.cases.push({...d.cases[0],status:'FAIL'});},'FAIL','NP'],
  ['wrong locale',d=>{d.locale='en_US';},'NOT_PROVEN','UU'],
  ['wrong profile',d=>{d.profile='WITH_VAZIR';},'NOT_PROVEN','UU'],
  ['unqualified environment',d=>{d.environment.chromium='141.0.0.0';},'NOT_PROVEN','NN'],
  ['one case absent',d=>{d.cases.pop();},'NOT_PROVEN','PU'],
  ['one genuine failure',d=>{d.cases[1].status='FAIL';},'FAIL','PF'],
  ['one unproven case',d=>{d.cases[1].status='NOT_PROVEN';},'NOT_PROVEN','PN'],
  ['unrelated extra case',d=>{d.cases.push({...d.cases[0],name:'gv-block-editor'});},'NOT_PROVEN','PP'],
])test('safe summary recovery: '+name,()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'g013-safe-case-'));
  try{
    const d=valid();writeCaseScreenshots(tmp,d);mutate(d);fs.writeFileSync(path.join(tmp,key+'.json'),JSON.stringify(d));
    const summary=safeSummary(tmp,head);
    assert.equal(summary.split(' ')[0],`${key}=${status},cases=${codes},deferred=DEFERRED_BY_OWNER/NOT_PROVEN`);
    assert.ok(!summary.includes('private-canary'));
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('safe summary recovery: oversize and absent files remain distinct',()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'g013-safe-case-'));
  try{
    const file=path.join(tmp,key+'.json');fs.writeFileSync(file,' '.repeat(2000001));
    assert.match(safeSummary(tmp,head),/^baseline-fa_IR=NOT_PROVEN,cases=UU,/);
    fs.rmSync(file);assert.match(safeSummary(tmp,head),/^baseline-fa_IR=NOT_CAPTURED,cases=UU,/);
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
function withPairFixture(run){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-env-binding-'));
  try{
    const coreDir=path.join(dir,'core');fs.mkdirSync(coreDir);
    for(const k of ['baseline-fa_IR','baseline-en_US','with-vazir-fa_IR','with-vazir-en_US']){
      const d=valid();d.profile=k.startsWith('baseline')?'BASELINE':'WITH_VAZIR';d.locale=k.endsWith('fa_IR')?'fa_IR':'en_US';
      for(const c of d.cases){c.screenshot=k+'-'+c.name+'-'+c.width+'.jpg';
        if(d.profile==='WITH_VAZIR'&&d.locale==='fa_IR'){c.font.hasVazir=true;c.font.loadedFace=true;}}
      fs.writeFileSync(path.join(dir,k+'.json'),JSON.stringify(d));
      const {snapshot:db_snapshot_sha256,...env}=d.environment;
      fs.writeFileSync(path.join(coreDir,k+'.json'),JSON.stringify({schema:'g013-vazir-coexistence-v1',
        exact_head:head,status:'PASS',profile:d.profile,locale:d.locale,
        persiangravity_version:'4.10.0',environment:{...env,db_snapshot_sha256}}));
    }
    const change=(folder,k,mutate)=>{const file=path.join(folder,k+'.json');
      const d=JSON.parse(fs.readFileSync(file,'utf8'));mutate(d);fs.writeFileSync(file,JSON.stringify(d));};
    run({dir,coreDir,change,check:()=>validateAll(dir,head,{files:false,coreDir})});
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
for(const [name,mutate] of [
  ['PHP mismatch',d=>{d.environment.php='8.2.35';}],
  ['Chromium mismatch',d=>{d.environment.chromium='141.0.0.0';}],
  ['WordPress mismatch',d=>{d.environment.wordpress='6.8.4';}],
  ['Playwright mismatch',d=>{d.environment.playwright='1.56.0';}],
  ['missing Core PHP',d=>{delete d.environment.php;}],
  ['Gravity Forms mismatch',d=>{d.environment.gravity.gravityforms='3.1.1.2';}],
  ['PGR mismatch',d=>{d.persiangravity_version='4.10.1';}],
])test('recovery rejects Core/Expanded '+name,()=>withPairFixture(({coreDir,change,check})=>{
  assert.deepEqual(check(),{profiles:4,scenarios:8});
  change(coreDir,key,mutate);assert.throws(check,/Core\/Expanded runtime environment drift/);
}));
test('recovery rejects cross-profile drift even when paired records agree',()=>withPairFixture(({dir,coreDir,change,check})=>{
  for(const folder of [dir,coreDir])change(folder,'with-vazir-fa_IR',d=>{d.environment.php='8.2.35';});
  assert.throws(check,/different BASELINE\/WITH_VAZIR runtime environment/);
}));
test('recovery preserves FUP exclusion and ignores optional baseline metadata',()=>withPairFixture(({coreDir,change,check})=>{
  change(coreDir,key,d=>{d.environment.gravity.gpfileuploadpro='1.5.13';});
  assert.deepEqual(check(),{profiles:4,scenarios:8});
}));

// Vertical geometry controls use the real retained-case validator and summary.
for(const [name,mutate] of [
  ['missing top',g=>{delete g.top;}],
  ['wrong viewport height',g=>{g.viewportHeight=844;}],
  ['above viewport',g=>{g.top=-2;g.bottom=36;}],
  ['below viewport',g=>{g.top=901;g.bottom=939;}],
  ['reversed vertical edges',g=>{g.top=88;g.bottom=50;}],
  ['contradictory height',g=>{g.height=2;}],
  ['negative nested height',g=>{g.scrollHeight=-1;}],
])test('vertical recovery rejects '+name,()=>{
  const d=valid();mutate(d.cases[0].geometry[0]);
  assert.throws(()=>validateReport(d,key,head),/G013_EXTENDED_EVIDENCE_REJECTED/);
});
test('vertical recovery admits independent rounding and real viewport edges',()=>{
  const d=valid(),g=d.cases[0].geometry[0];g.top=-1;g.bottom=37;g.height=37;
  assert.doesNotThrow(()=>validateReport(d,key,head));
  g.top=863;g.bottom=901;g.height=39;
  assert.doesNotThrow(()=>validateReport(d,key,head));
});
test('vertical recovery rejects new and worsened nested overflow while preserving equal preexisting overflow',()=>withPairFixture(({dir,change,check})=>{
  assert.deepEqual(check(),{profiles:4,scenarios:8});
  change(dir,'with-vazir-fa_IR',d=>{d.cases[0].geometry[0].scrollHeight=40;});
  assert.throws(check,/worsened vertical nested control clipping/);
  change(dir,'baseline-fa_IR',d=>{d.cases[0].geometry[0].scrollHeight=40;});
  assert.deepEqual(check(),{profiles:4,scenarios:8});
  change(dir,'with-vazir-fa_IR',d=>{d.cases[0].geometry[0].scrollHeight=41;});
  assert.throws(check,/worsened vertical nested control clipping/);
}));
test('vertical recovery safe summary cannot promote an offscreen scene',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-vertical-safe-'));
  try{
    const d=valid(),g=d.cases[0].geometry[0];g.top=901;g.bottom=939;
    writeCaseScreenshots(dir,d);
    fs.writeFileSync(path.join(dir,key+'.json'),JSON.stringify(d));
    assert.match(safeSummary(dir,head),/^baseline-fa_IR=NOT_PROVEN,cases=NP,/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('initial horizontal evidence cannot disappear when focus repairs clipping',()=>withPairFixture(({dir,change,check})=>{
  assert.deepEqual(check(),{profiles:4,scenarios:8});
  change(dir,'with-vazir-fa_IR',d=>{d.cases[0].initialGeometry[0].scrollWidth+=5;});
  assert.throws(check,/nested control clipping/);
}));
test('initial controls may be naturally offscreen vertically before focus, but cannot be missing',()=>{
  const d=valid(),g=d.cases[0].initialGeometry[0];g.top=1500;g.bottom=1538;
  assert.doesNotThrow(()=>validateReport(d,key,head));
  delete d.cases[0].initialGeometry;
  assert.throws(()=>validateReport(d,key,head),/missing nested geometry/);
});
test('initial horizontal rect consistency still independently checked',()=>{
  const d=valid();d.cases[0].initialGeometry[0].width=2;
  assert.throws(()=>validateReport(d,key,head),/inconsistent horizontal geometry/);
});

test('expanded screenshot gate decodes actual bytes and checks the declared viewport',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-decoded-'));
  try{
    const d=valid();writeCaseScreenshots(dir,d);
    const check=()=>validateReport(d,key,head,{files:true,dir});
    assert.doesNotThrow(check);
    const file=path.join(dir,d.cases[0].screenshot),b=images[1280];
    const scan=b.indexOf(Buffer.from([255,218]));const start=scan+2+b.readUInt16BE(scan+2);
    fs.writeFileSync(file,Buffer.concat([b.subarray(0,start+4),Buffer.from([255,217])]));
    assert.throws(check,/corrupt genuine screenshot/);
    fs.writeFileSync(file,images[390]);assert.throws(check,/wrong screenshot viewport geometry/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('safe CLI cannot report a missing or corrupted screenshot as a passing case',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'g013-safe-image-'));
  try{
    const d=valid();writeCaseScreenshots(dir,d);fs.writeFileSync(path.join(dir,key+'.json'),JSON.stringify(d));
    const exe=new URL('./g013-expanded-check.mjs',import.meta.url);
    const summary=()=>{const r=spawnSync(process.execPath,[exe.pathname,'safe',dir,head],{encoding:'utf8'});
      assert.equal(r.status,0);assert.equal(r.stderr,'');return r.stdout;};
    assert.match(summary(),/baseline-fa_IR=PASS,cases=PP/);
    const file=path.join(dir,d.cases[0].screenshot);fs.rmSync(file);
    assert.match(summary(),/baseline-fa_IR=NOT_PROVEN,cases=NP/);
    const b=images[1280],scan=b.indexOf(Buffer.from([255,218])),start=scan+2+b.readUInt16BE(scan+2);
    fs.writeFileSync(file,Buffer.concat([b.subarray(0,start+4),Buffer.from([255,217])]));
    assert.match(summary(),/baseline-fa_IR=NOT_PROVEN,cases=NP/);
    d.cases[1].status='FAIL';fs.writeFileSync(path.join(dir,key+'.json'),JSON.stringify(d));
    assert.match(summary(),/baseline-fa_IR=FAIL,cases=NF/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
