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
    const ids=name==='perks-admin'?['manage_tab','install_tab']:['react_select','react_portal'];
    cases.push({name,width,status:'PASS',font:{loadedFace:false,hasVazir:false,documentWidth:width},
      observed:[...claims[name]],
      geometry:ids.map(id=>({id,left:5,right:width-5,width:width-10,height:38,viewport:width,
        scrollWidth:width-10,clientWidth:width-10})),
      screenshot:key+'-'+name+'-'+width+'.jpg'});
  }
  return {schema:'g013-extended-browser-v2',head,profile:'BASELINE',locale:'fa_IR',
    environment:{wordpress:'6.8.3',playwright:'1.55.0',snapshot,
      gravity:{gravityforms:'3.1.1.1',gravityflow:'3.1.0',gravityview:'3.3.4',
        gravityperks:'2.3.16',gpadvancedselect:'1.1.21'}},
    cases,status:'PASS'};
}
test('editor activation uses a real block click and checks selected state',()=>{
  const source=fs.readFileSync(new URL('./g013-expanded-browser.mjs',import.meta.url),'utf8');
  assert.ok(source.includes("f.url().startsWith('blob:'+origin+'/')"),'only same-origin blob canvas is admitted');
  assert.match(source,/await realBlock\.click\(\{timeout:5000\}\)/);
  assert.match(source,/selectionDiagnostic\.frameBlocker==='DIALOG'/);
  assert.match(source,/await page\.keyboard\.press\('Escape'\)/);
  assert.match(source,/Real Gutenberg modal not dismissed by Escape/);
  assert.doesNotMatch(source,/wp\.data\.dispatch\('core\/block-editor'\)\.selectBlock/);
  assert.match(source,/keyboard\.press\('Shift\+Alt\+O'\)/);
  assert.match(source,/exactMatches\.count\(\)===1/);
  assert.match(source,/exactMatches\.first\(\)\.click\(\{timeout:8000\}\)/);
  assert.doesNotMatch(source,/items\.count\(\)===1/);
  assert.match(source,/getSelectedBlockClientId\(\)===id/);
  assert.match(source,/getSelectedBlockClientId\(\)===id/);
  assert.match(source,/isEditorSidebarOpened/);
  assert.match(source,/getAttribute\('aria-controls'\)/);
  assert.match(source,/selectLinkCount===1/);
  assert.doesNotMatch(source,/guard\(selectionDiagnostic\.selectLinkRole==='LISTBOX'/);
  assert.match(source,/selectExpandedClick==='TRUE'/);
  assert.match(source,/matchingOptions\.count\(\)===1/);
  assert.doesNotMatch(source,/chosen\.scope\.locator\('\[role="listbox"\],\[class\$="-menu"\]'\)\.first\(\)/);
});
test('safe Gutenberg selection diagnostic is bounded and strips arbitrary data',()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'g013-selection-safe-'));
  try{
    const d=valid();d.status='NOT_PROVEN';d.cases[2].status='NOT_PROVEN';
    d.cases[2].stage='EDITOR_LIST_ITEM';
    d.cases[2].selectionDiagnostic={schema:'g013-gutenberg-selection-v1',
      rootCount:1,targetCount:1,ready:'YES',postType:'PAGE',clientIdValidated:true,
      candidateFrames:2,canvasMatches:1,canvasVisible:1,canvasPointerHit:0,
      canvasClick:'COMPLETED',listVisible:true,listItems:5,listRoleTreeitem:5,
      listRoleButton:1,listRoleGroup:1,listClassItems:5,
      listExactTargetMatches:1,listTargetTreeitems:1,
      selectionBefore:'NONE',selectionAfterCanvas:'NONE',selectionAfterList:'TARGET',
      listClick:'COMPLETED',targetVisible:'NO',targetBox:'ZERO',targetHit:'NONE',
      targetHidden:'YES',targetInteractive:'NONE',allFrames:0,canvasLayouts:0,pageErrors:1,
      frameKind:'OWN_BLOB',frameEvaluation:'OK',frameLayouts:2,frameTargets:1,
      frameVisibleTargets:1,targetHiddenReason:'ARIA',pageErrorKind:'TypeError',
      pageErrorSubtype:'UNDEFINED_READ',canvasAction:'INTERCEPTED',listAction:'UNSTABLE',
      frameParentHit:'OTHER',frameParentBox:'PARTIAL',frameBlocker:'POPOVER',
      framePointer:'ENABLED',pageErrorOwner:'GRAVITYVIEW',
      dialogDismiss:'CLEARED',dialogAfter:'FRAME',
      selectScope:'MAIN',selectInspector:'YES',selectExpandedFocus:'TRUE',
      selectExpandedClick:'FALSE',selectExpandedTimeout:'FALSE',
      selectMenusAtFocusPage:1,selectMenusAtFocusFrame:0,
      selectVisibleAtFocusPage:1,selectVisibleAtFocusFrame:0,
      selectMenusAfterPage:0,selectMenusAfterFrame:0,
      selectVisibleAfterPage:0,selectVisibleAfterFrame:0,
      selectVisibleTimeoutPage:0,selectVisibleTimeoutFrame:0,
      selectTargetOptionsPage:0,selectTargetOptionsFrame:0,
      selectFirstVisible:'NO',selectLinkVia:'CONTROLS',selectLinkCount:1,
      selectLinkRole:'LISTBOX',selectLinkVisible:'YES',selectLinkOptions:3,
      selectLinkTarget:1,
      privateElement:'SECRET_CANARY',clientId:'SECRET_CANARY'};
    fs.writeFileSync(path.join(tmp,'baseline-fa_IR.json'),JSON.stringify(d));
    const safe=safeSummary(tmp);
    assert.match(safe,/items=5,roles=5\/1\/1,classItems=5,identity=1\/1/);
    assert.match(safe,/selection=NONE\/NONE\/TARGET/);
    assert.match(safe,/probe=NO\/ZERO\/NONE\/YES\/NONE,ui=0\/0\/1/);
    assert.match(safe,/frame=OWN_BLOB\/OK\/2\/1\/1,hiddenWhy=ARIA,error=TypeError\/UNDEFINED_READ,action=INTERCEPTED\/UNSTABLE,parent=OTHER\/PARTIAL,blocker=POPOVER\/ENABLED,owner=GRAVITYVIEW/);
    assert.match(safe,/dismiss=CLEARED\/FRAME,select=MAIN\/YES\/TRUE\/FALSE\/FALSE/);
    assert.match(safe,/menuFocus=1\/0\/1\/0,menuClick=0\/0\/0\/0,menuEnd=0\/0\/0\/0\/NO,link=CONTROLS\/1\/LISTBOX\/YES\/3\/1/);
    assert.match(safe,/cases=PPNP/);
    assert.ok(!safe.includes('SECRET_CANARY'));
    d.cases[2].selectionDiagnostic.listItems='private DOM';
    d.cases[2].selectionDiagnostic.selectionAfterCanvas='SECRET_CANARY';
    d.cases[2].selectionDiagnostic.targetInteractive='SECRET_CANARY';
    d.cases[2].selectionDiagnostic.frameKind='PRIVATE_BLOB_URL';
    d.cases[2].selectionDiagnostic.pageErrorKind='PRIVATE_ERROR';
    d.cases[2].selectionDiagnostic.canvasAction='PRIVATE_ACTION';
    d.cases[2].selectionDiagnostic.frameParentHit='PRIVATE_ELEMENT';
    d.cases[2].selectionDiagnostic.frameBlocker='PRIVATE_ELEMENT';
    d.cases[2].selectionDiagnostic.pageErrorOwner='PRIVATE_URL';
    d.cases[2].selectionDiagnostic.dialogDismiss='PRIVATE_EVENT';
    d.cases[2].selectionDiagnostic.selectExpandedClick='PRIVATE_INPUT';
    d.cases[2].selectionDiagnostic.selectLinkVia='PRIVATE_ID';
    d.cases[2].selectionDiagnostic.selectLinkRole='PRIVATE_ROLE';
    fs.writeFileSync(path.join(tmp,'baseline-fa_IR.json'),JSON.stringify(d));
    const negative=safeSummary(tmp);
    assert.match(negative,/items=\?/);
    assert.match(negative,/selection=NONE\/\?\/TARGET/);
    assert.match(negative,/probe=NO\/ZERO\/NONE\/YES\/\?/);
    assert.match(negative,/frame=\?\/OK\/2\/1\/1,hiddenWhy=ARIA,error=\?\/UNDEFINED_READ,action=\?\/UNSTABLE,parent=\?\/PARTIAL,blocker=\?\/ENABLED,owner=\?/);
    assert.match(negative,/dismiss=\?\/FRAME,select=MAIN\/YES\/TRUE\/\?\/FALSE/);
    assert.match(negative,/link=\?\/1\/\?\/YES\/3\/1/);
    assert.ok(!negative.includes('private DOM'));
    assert.ok(!negative.includes('SECRET_CANARY'));
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('WU008 log gate admits fixed closed-schema Gutenberg diagnosis and rejects private text',()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'g013-public-gate-'));
  try{
    const d=valid();d.status='NOT_PROVEN';d.cases[2].status='NOT_PROVEN';
    d.cases[2].stage='EDITOR_LIST_ITEM';
    d.cases[2].selectionDiagnostic={schema:'g013-gutenberg-selection-v1',
      rootCount:1,targetCount:1,ready:'YES',postType:'PAGE',clientIdValidated:true,
      candidateFrames:1,canvasMatches:0,canvasVisible:0,canvasPointerHit:0,
      canvasClick:'NOT_ATTEMPTED',listVisible:true,listItems:3,listRoleTreeitem:3,
      listRoleButton:1,listRoleGroup:2,listClassItems:3,
      listExactTargetMatches:1,listTargetTreeitems:1,
      selectionBefore:'NONE',selectionAfterCanvas:'NONE',selectionAfterList:'NONE',
      listClick:'NOT_ATTEMPTED',targetVisible:'NO',targetBox:'ZERO',
      targetHit:'NONE',targetHidden:'YES',targetInteractive:'NONE',
      allFrames:0,canvasLayouts:0,pageErrors:0,
      frameKind:'ABOUT',frameEvaluation:'OK',frameLayouts:0,frameTargets:0,
      frameVisibleTargets:0,targetHiddenReason:'ARIA',pageErrorKind:'NONE',
      pageErrorSubtype:'NONE',canvasAction:'UNKNOWN',listAction:'UNKNOWN',
      frameParentHit:'UNKNOWN',frameParentBox:'UNKNOWN',
      frameBlocker:'UNKNOWN',framePointer:'UNKNOWN',pageErrorOwner:'NONE',
      dialogDismiss:'CLEARED',dialogAfter:'FRAME',
      selectScope:'FRAME',selectInspector:'YES',
      selectExpandedFocus:'FALSE',selectExpandedClick:'TRUE',selectExpandedTimeout:'TRUE',
      selectMenusAtFocusPage:0,selectMenusAtFocusFrame:0,
      selectVisibleAtFocusPage:0,selectVisibleAtFocusFrame:0,
      selectMenusAfterPage:0,selectMenusAfterFrame:1,
      selectVisibleAfterPage:0,selectVisibleAfterFrame:1,
      selectVisibleTimeoutPage:0,selectVisibleTimeoutFrame:1,
      selectTargetOptionsPage:0,selectTargetOptionsFrame:1,
      selectFirstVisible:'YES',selectLinkVia:'CONTROLS',selectLinkCount:1,
      selectLinkRole:'LISTBOX',selectLinkVisible:'YES',selectLinkOptions:2,
      selectLinkTarget:1};
    fs.writeFileSync(path.join(tmp,'baseline-fa_IR.json'),JSON.stringify(d));
    const summary='G013 expanded '+safeSummary(tmp);
    const source=fs.readFileSync(new URL('../../.github/workflows/wu008-real-integration.yml',import.meta.url),'utf8');
    const start=source.indexOf("            stages='(EDITOR_NAVIGATE");
    const end=source.indexOf('            if node tests/real-integration/g013-expanded-check.mjs safe ',start);
    assert.ok(start>=0&&end>start,'WU008 bounded publish gate missing');
    const declarations=source.slice(start,end);
    const gate='grep -Eq "^G013 expanded baseline-fa_IR=${permitted} baseline-en_US=${permitted} with-vazir-fa_IR=${permitted} with-vazir-en_US=${permitted}$"';
    const admit=line=>spawnSync('bash',['-c',declarations+'\n'+gate],{input:line,encoding:'utf8'}).status===0;
    assert.ok(admit(summary+'\n'),'genuine safe Gutenberg diagnosis must be visible');
    assert.ok(admit(summary.replace(/\[blocks=[^\]]+\]/,'')+'\n'),'legacy fixed-status summary must still be admitted');
    assert.ok(!admit(summary.replace('items=3','items=SECRET_PRIVATE')+'\n'));
    assert.ok(!admit(summary.replace('selection=NONE/NONE/NONE','selection=PRIVATE/NONE/NONE')+'\n'));
    assert.ok(!admit(summary+' PRIVATE_USER_RECORD\\n'));
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('approved Perks/GV cases are complete without FUP admission',()=>{
  assert.deepEqual(names,['perks-admin','gv-block-editor']);
  const d=valid();
  assert.doesNotThrow(()=>validateReport(d,key,head));
  d.environment.gravity.gpfileuploadpro='1.5.13'; // optional historical WU008 metadata
  assert.doesNotThrow(()=>validateReport(d,key,head));
});
for(const [name,mutate] of [
  ['unexecuted GV editor portal',d=>d.cases[2].status='NOT_PROVEN'],
  ['missing Perks keyboard toggle',d=>d.cases[0].observed.pop()],
  ['forged snapshot',d=>d.environment.snapshot=''],
  ['wrong GravityView version',d=>d.environment.gravity.gravityview='3.3.5'],
  ['missing mobile scenario',d=>d.cases.pop()],
  ['duplicate scene',d=>d.cases[0]=d.cases[1]],
  ['clipped editor portal',d=>d.cases[2].geometry[0].right=4500],
  ['unsafe screenshot path',d=>d.cases[2].screenshot='../../secret.txt'],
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
test('safe summary never exposes raw browser errors',()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'g013-safe-'));
  try{
    const d=valid();d.status='NOT_PROVEN';d.cases[0].status='NOT_PROVEN';
    d.cases[0].observed=['private-canary'];d.cases[0].stage='UNTRUSTED_VALUE';
    fs.writeFileSync(path.join(tmp,'baseline-fa_IR.json'),JSON.stringify(d));
    const line=safeSummary(tmp);
    assert.match(line,/baseline-fa_IR=NOT_PROVEN@perks-admin-1280/);
    assert.ok(!line.includes('private-canary')&&!line.includes('UNTRUSTED_VALUE'));
    d.cases[0].name='gv-block-editor';d.cases[0].stage='EDITOR_SELECT_LOOKUP';
    fs.writeFileSync(path.join(tmp,'baseline-fa_IR.json'),JSON.stringify(d));
    assert.match(safeSummary(tmp),/NOT_PROVEN@gv-block-editor-1280:EDITOR_SELECT_LOOKUP/);
    d.cases[0].stage='SECRET_INFORMATION';
    fs.writeFileSync(path.join(tmp,'baseline-fa_IR.json'),JSON.stringify(d));
    assert.ok(!safeSummary(tmp).includes('SECRET_INFORMATION'));
    assert.ok(!safeSummary(tmp).includes('EDITOR_SELECT_LOOKUP'));
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('16 real-scope scenes reject WITH_VAZIR-only overflow',()=>{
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
    assert.deepEqual(validateAll(dir,head,{files:false}),{profiles:4,scenarios:16});
    const p=path.join(dir,'with-vazir-fa_IR.json'),d=JSON.parse(fs.readFileSync(p,'utf8'));
    d.cases.find(c=>c.name==='gv-block-editor'&&c.width===390).font.documentWidth=405;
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
