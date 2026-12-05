import fs from 'node:fs';
import path from 'node:path';
import {pageErrorOwners} from './vazir-page-events.mjs';
import {decodeJpeg} from './g013-jpeg-decode.mjs';

export const profiles=['baseline-fa_IR','baseline-en_US','with-vazir-fa_IR','with-vazir-en_US'];
export const names=['perks-admin'];
export const widths=[1280,390];
const allowedEditorStages=new Set(["EDITOR_NAVIGATE","EDITOR_BLOCK_WAIT","EDITOR_BLOCK_FOUND","EDITOR_BLOCK_SELECT","EDITOR_CANVAS_LOCATE","EDITOR_CANVAS_CLICK","EDITOR_DIALOG_DISMISS","EDITOR_LIST_OPEN","EDITOR_LIST_ITEM","EDITOR_LIST_CLICK","EDITOR_BLOCK_SELECTED","EDITOR_SIDEBAR_OPEN","EDITOR_SELECT_LOOKUP","EDITOR_SELECT_FOCUS","EDITOR_DROPDOWN_WAIT","EDITOR_OPTION_WAIT","EDITOR_VIEW_COMMIT","EDITOR_DATEPICKER_LOOKUP","EDITOR_DATEPICKER_CLICK","EDITOR_DATEPICKER_CLOSE","EDITOR_COMPLETE"]);
const caseStages=new Set([...allowedEditorStages,'LOGIN','INTERACTION','PAGE_CHECK','FONT_CHECK','SCREENSHOT']);
const errorKinds=['TypeError','ReferenceError','SyntaxError','RangeError','OtherError'];
const errorSubtypes=['UNDEFINED_READ','NULL_READ','NOT_FUNCTION','OTHER'];

function boundedGravityViewCase(entry){
  const phase=value=>caseStages.has(value)?value:'UNKNOWN';
  const bounded=(value,allowed)=>allowed.includes(value)?value:'UNKNOWN';
  const error=entry?.firstPageError;
  const failure=entry?.status==='PASS'?'NONE':phase(entry?.failureStage||entry?.stage);
  const observed=error?[phase(error.observedAt),bounded(error.owner,pageErrorOwners),
    bounded(error.name,errorKinds),bounded(error.subtype,errorSubtypes)]:Array(4).fill(entry?.firstPageError===null?'NONE':'UNKNOWN');
  const control=bounded(entry?.editorControl,['SAME_EXCEPTION','OTHER_EXCEPTION','NONE_OBSERVED','SIGNATURE_UNAVAILABLE','CONTROL_NOT_READY']);
  return [failure,...observed,control].join('/');
}

export const claims={
  'perks-admin':['REAL_PERKS_STANDALONE_SETTINGS','KEYBOARD_TAB_TOGGLE','MANAGE_RESTORED','FORMER_PANEL_HIDDEN']
};
const must=(yes,message)=>{if(!yes)throw Error('G013_EXTENDED_EVIDENCE_REJECTED: '+message);};
const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const caseKey=c=>c.name+'/'+c.width;
// A PASS is a positive observation of no page exception, not missing evidence.
const cleanPass=c=>c?.status==='PASS'&&c.firstPageError===null&&
  !Object.hasOwn(c,'failureStage')&&!Object.hasOwn(c,'failure_class');
const profileIdentity=(doc,key,head)=>isObj(doc)&&doc.schema==='g013-extended-browser-v3'&&
  doc.head===head&&doc.profile===(key.startsWith('baseline-')?'BASELINE':'WITH_VAZIR')&&
  doc.locale===(key.endsWith('fa_IR')?'fa_IR':'en_US');
// WU008 pins PHP 8.2, Playwright 1.55.0 and its Chromium 140.0.7339.16.
// Compare the actual PHP patch version across lanes, without freezing that patch.
const runtimeKeys=['wordpress','php','chromium','playwright'];
const gravityKeys=['persiangravity','gravityforms','gravityflow','gravityview','gravityperks','gpadvancedselect'];
function validateEnvironment(doc){
  const env=doc.environment;
  must(isObj(env)&&env.wordpress==='6.8.3'&&
    typeof env.php==='string'&&/^8\.2\.[0-9]+$/.test(env.php)&&
    env.chromium==='140.0.7339.16'&&env.playwright==='1.55.0'&&
    /^[a-f0-9]{64}$/.test(env.snapshot||''),'runtime snapshot identity');
  must(isObj(env.gravity)&&typeof env.gravity.persiangravity==='string'&&
    env.gravity.persiangravity.length>0&&
    env.gravity.gravityforms==='3.1.1.1'&&
    env.gravity.gravityflow==='3.1.0'&&
    env.gravity.gravityview==='3.3.4'&&
    env.gravity.gravityperks==='2.3.16'&&
    env.gravity.gpadvancedselect==='1.1.21',
    'required exact licensed version identities');
}
const sameRuntime=(a,b)=>isObj(a)&&isObj(b)&&
  runtimeKeys.every(k=>a[k]===b[k])&&isObj(a.gravity)&&isObj(b.gravity)&&
  gravityKeys.every(k=>a.gravity[k]===b.gravity[k]);
function validateCase(c,key,{files=false,dir=null}={}){
  must(isObj(c)&&names.includes(c.name)&&widths.includes(c.width),'unknown scenario');
  const k=caseKey(c);
  must(c.status==='PASS','scenario did not genuinely pass '+key+'/'+k);
  must(cleanPass(c),'PASS contradicts browser error or failure evidence '+key+'/'+k);
  must(Array.isArray(c.observed)&&claims[c.name].every(x=>c.observed.includes(x)),
    'missing authentic interaction proof '+key+'/'+k);
  must(isObj(c.font)&&Number.isFinite(c.font.documentWidth)&&c.font.documentWidth>=1&&c.font.documentWidth<=200000&&
    typeof c.font.loadedFace==='boolean'&&typeof c.font.hasVazir==='boolean',
    'missing measured font '+key+'/'+k);
  if(key.startsWith('baseline-'))must(!c.font.loadedFace&&!c.font.hasVazir,
    'contaminated baseline font '+key+'/'+k);
  if(key.startsWith('with-vazir-')&&key.endsWith('fa_IR'))
    must(c.font.loadedFace&&c.font.hasVazir,
      'missing authentic WITH_VAZIR Persian font '+key+'/'+k);
  function validateGeometry(list,focused){
    must(Array.isArray(list)&&list.length===2&&
      ['manage_tab','install_tab'].every(id=>list.filter(g=>g?.id===id).length===1),
      'missing nested geometry '+key+'/'+k);
    for(const g of list){
      must(isObj(g)&&typeof g.id==='string'&&
        ['manage_tab','install_tab']
          .includes(g.id),'unexpected geometry id');
      for(const num of ['left','right','width','height','viewport','scrollWidth','clientWidth',
        'top','bottom','viewportHeight','scrollHeight','clientHeight'])
        must(Number.isFinite(g[num]),'missing numeric geometry');
      must(g.viewport===c.width&&g.width>0&&g.height>0,
        'wrong real owning viewport geometry');
      must(g.left>=-1&&g.right<=c.width+1,'inaccessible actual control');
      // left, right and width are independently rounded by the real producer.
      must(g.right>=g.left&&Math.abs((g.right-g.left)-g.width)<=1,
        'inconsistent horizontal geometry '+key+'/'+k);
      must(g.viewportHeight===(c.width===1280?900:844)&&
        (!focused||(g.top>=-1&&g.bottom<=g.viewportHeight+1)),
        'inaccessible vertical control '+key+'/'+k);
      must(g.bottom>=g.top&&Math.abs((g.bottom-g.top)-g.height)<=1,
        'inconsistent vertical geometry '+key+'/'+k);
      must(g.scrollWidth>=0&&g.clientWidth>=0&&g.scrollHeight>=0&&g.clientHeight>=0,
        'broken nested dimensions');
    }
  }
  validateGeometry(c.initialGeometry,false);
  validateGeometry(c.geometry,true);
  const file=key+'-'+c.name+'-'+c.width+'.jpg';
  must(c.screenshot===file,'untrusted image path '+k);
  if(files){
    const image=path.join(dir,file);
    const stat=fs.lstatSync(image);
    must(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=4000000,'corrupt genuine screenshot');
    let decoded;
    try{decoded=decodeJpeg(fs.readFileSync(image));}catch{must(false,'corrupt genuine screenshot');}
    must(decoded.width>=c.width&&decoded.height>=(c.width===1280?900:844),'wrong screenshot viewport geometry');
  }

}
export function validateReport(doc,key,head,{files=false,dir=null}={}){
  must(profileIdentity(doc,key,head),'profile identity '+key);
  validateEnvironment(doc);
  must(Array.isArray(doc.deferred)&&doc.deferred.length===2&&widths.every(width=>
    doc.deferred.filter(x=>isObj(x)&&x.name==='gv-block-editor'&&x.width===width&&
      x.status==='DEFERRED_BY_OWNER'&&x.qualification==='NOT_PROVEN'&&Object.keys(x).length===4).length===1),
    'missing or misrepresented Owner-deferred inventory');
  must(Array.isArray(doc.cases)&&doc.cases.length===2,'missing true executed retained scenarios');
  const seen=new Set();
  for(const c of doc.cases){
    must(isObj(c)&&names.includes(c.name)&&widths.includes(c.width),'unknown scenario');
    const k=caseKey(c);
    must(!seen.has(k),'duplicate scenario '+k);
    seen.add(k);
    validateCase(c,key,{files,dir});
  }
  must(seen.size===2&&doc.status==='PASS','expanded run aggregate not PASS');
}
export function validateAll(dir,head,{files=true,coreDir}={}){
  must(typeof coreDir==='string'&&coreDir.length>0,'missing validated Core evidence directory');
  must(/^[a-f0-9]{40}$/.test(head),'missing source Head');
  const data=new Map();
  for(const key of profiles){
    const file=path.join(dir,key+'.json');
    must(fs.existsSync(file),'missing required browser profile '+key);
    const doc=JSON.parse(fs.readFileSync(file,'utf8'));
    validateReport(doc,key,head,{files,dir});
    // Core has already passed its own complete gate in the licensed runner.
    // Bind the corresponding private Expanded observation to that exact capture.
    const coreFile=path.join(coreDir,key+'.json');
    must(fs.existsSync(coreFile)&&fs.statSync(coreFile).size<=1800000,'missing bounded Core profile '+key);
    const core=JSON.parse(fs.readFileSync(coreFile,'utf8'));
    must(core?.schema==='g013-vazir-coexistence-v1'&&core.exact_head===head&&
      core.status==='PASS'&&core.profile===doc.profile&&core.locale===doc.locale&&
      core.environment?.db_snapshot_sha256===doc.environment.snapshot&&
      sameRuntime(core.environment,doc.environment)&&
      core.persiangravity_version===doc.environment.gravity.persiangravity,
      'Core/Expanded runtime environment drift '+key);
    data.set(key,doc);
  }
  const snapshots=new Set([...data.values()].map(x=>x.environment.snapshot));
  must(snapshots.size===1,'different BASELINE/WITH_VAZIR DB identity');
  const first=data.get(profiles[0]).environment;
  must([...data.values()].every(d=>sameRuntime(first,d.environment)),
    'different BASELINE/WITH_VAZIR runtime environment');
  // Independently recompute every actual nested position, never accept a
  // producer's own descriptive PASS without checking the paired metrics.
  for(const locale of ['fa_IR','en_US']){
    const b=data.get('baseline-'+locale),v=data.get('with-vazir-'+locale);
    for(const c of b.cases){
      const other=v.cases.find(x=>caseKey(x)===caseKey(c));
      must(other,'missing paired browser scene');
      must(!(other.font.documentWidth>c.width&&c.font.documentWidth<=c.width),
        'WITH_VAZIR-only document overflow '+locale+'/'+caseKey(c));
      must(!(c.font.documentWidth>c.width&&other.font.documentWidth>c.font.documentWidth),
        'worsened preexisting document overflow '+locale+'/'+caseKey(c));
      for(const lane of ['initialGeometry','geometry']){
        const o=new Map(other[lane].map(x=>[x.id,x]));
        for(const old of c[lane]){
          const now=o.get(old.id);
          must(now,'missing paired nested control');
          const previouslyReachable=old.left>=-1&&old.right<=c.width+1;
          const nowClipped=now.left < -1||now.right > c.width+1 ||
            now.scrollWidth>now.clientWidth&&old.scrollWidth<=old.clientWidth;
          must(!(previouslyReachable&&nowClipped),
            'Vazir-only nested control clipping '+locale+'/'+caseKey(c));
          const before=Math.max(0,old.scrollWidth-old.clientWidth);
          const after=Math.max(0,now.scrollWidth-now.clientWidth);
          must(after<=before,'worsened nested control clipping '+locale+'/'+caseKey(c));
          const beforeVertical=Math.max(0,old.scrollHeight-old.clientHeight);
          const afterVertical=Math.max(0,now.scrollHeight-now.clientHeight);
          must(afterVertical<=beforeVertical,'worsened vertical nested control clipping '+locale+'/'+caseKey(c));
        }
      }
    }
  }
  return {profiles:4,scenarios:8};
}
// No raw DOM, IDs or free-form strings leave the private runner. Only the
// fixed diagnostic schema and bounded integer/enum values may reach Actions.
function safeSelectionDiagnostic(value){
  if(!isObj(value)||value.schema!=='g013-gutenberg-selection-v1')return '';
  const count=x=>Number.isSafeInteger(x)&&x>=0?String(Math.min(x,20))+(x>20?'+':''):'?';
  const cat=(x,allowed)=>allowed.includes(x)?x:'?';
  const sel=x=>cat(x,['TARGET','OTHER','NONE','UNAVAILABLE']);
  const click=x=>cat(x,['NOT_ATTEMPTED','COMPLETED','TIMEOUT','ERROR']);
  return '[blocks='+count(value.rootCount)+'/'+count(value.targetCount)+
    ',ready='+cat(value.ready,['YES','NO','UNKNOWN'])+
    ',editor='+cat(value.postType,['PAGE','OTHER','UNKNOWN'])+
    ',id='+String(value.clientIdValidated===true?'VALID':'UNKNOWN')+
    ',frames='+count(value.candidateFrames)+
    ',canvas='+count(value.canvasMatches)+'/'+count(value.canvasVisible)+'/'+count(value.canvasPointerHit)+
    ',canvasClick='+click(value.canvasClick)+
    ',list='+String(value.listVisible===true?'VISIBLE':'NOT_VISIBLE')+
    ',items='+count(value.listItems)+
    ',roles='+count(value.listRoleTreeitem)+'/'+count(value.listRoleButton)+'/'+count(value.listRoleGroup)+
    ',classItems='+count(value.listClassItems)+
    ',identity='+count(value.listExactTargetMatches)+'/'+count(value.listTargetTreeitems)+
    ',selection='+sel(value.selectionBefore)+'/'+sel(value.selectionAfterCanvas)+'/'+sel(value.selectionAfterList)+
    ',listClick='+click(value.listClick)+
    ',probe='+cat(value.targetVisible,['YES','NO','UNKNOWN'])+'/'+
    cat(value.targetBox,['ZERO','OFFSCREEN','PARTIAL','IN_VIEW','UNKNOWN'])+'/'+
    cat(value.targetHit,['SELF','CHILD','OTHER','NONE','UNKNOWN'])+'/'+
    cat(value.targetHidden,['YES','NO','UNKNOWN'])+'/'+
    cat(value.targetInteractive,['SELF','PARENT','CHILD','NONE','UNKNOWN'])+
    ',ui='+count(value.allFrames)+'/'+count(value.canvasLayouts)+'/'+count(value.pageErrors)+
    ',frame='+cat(value.frameKind,['NONE','ABOUT','OWN_BLOB','OWN_HTTP','FOREIGN_BLOB','FOREIGN'])+'/'+
      cat(value.frameEvaluation,['NONE','OK','ERROR'])+'/'+
      count(value.frameLayouts)+'/'+count(value.frameTargets)+'/'+count(value.frameVisibleTargets)+
    ',hiddenWhy='+cat(value.targetHiddenReason,['NONE','HTML','ARIA','CSS','UNKNOWN'])+
    ',error='+cat(value.pageErrorKind,['NONE','TypeError','ReferenceError','SyntaxError','RangeError','OtherError'])+'/'+
    cat(value.pageErrorSubtype,['NONE','UNDEFINED_READ','NULL_READ','NOT_FUNCTION','OTHER'])+
    ',action='+cat(value.canvasAction,['UNKNOWN','INTERCEPTED','UNSTABLE','NOT_VISIBLE','OFFSCREEN','DETACHED','SCROLL','UNCLASSIFIED','OTHER'])+'/'+
    cat(value.listAction,['UNKNOWN','INTERCEPTED','UNSTABLE','NOT_VISIBLE','OFFSCREEN','DETACHED','SCROLL','UNCLASSIFIED','OTHER'])+
    ',parent='+cat(value.frameParentHit,['UNKNOWN','NONE','FRAME','OTHER'])+'/'+
    cat(value.frameParentBox,['UNKNOWN','ZERO','OFFSCREEN','PARTIAL','IN_VIEW'])+
    ',blocker='+cat(value.frameBlocker,['UNKNOWN','NONE','IFRAME','DIALOG','POPOVER','NOTICE','HEADER','SIDEBAR','ADMINBAR','EDITOR','OTHER'])+'/'+
    cat(value.framePointer,['UNKNOWN','BLOCKED','ENABLED'])+
    ',owner='+cat(value.pageErrorOwner,['NONE',...pageErrorOwners])+
    ',dismiss='+cat(value.dialogDismiss,['NOT_ATTEMPTED','ESC_SENT','BLOCKED','CLEARED'])+'/'+
    cat(value.dialogAfter,['UNKNOWN','DIALOG','FRAME','OTHER','NONE'])+
    ',select='+cat(value.selectScope,['MAIN','FRAME','UNKNOWN'])+'/'+
    cat(value.selectInspector,['YES','NO','UNKNOWN'])+'/'+
    cat(value.selectExpandedFocus,['TRUE','FALSE','MISSING','OTHER','UNKNOWN'])+'/'+
    cat(value.selectExpandedClick,['TRUE','FALSE','MISSING','OTHER','UNKNOWN'])+'/'+
    cat(value.selectExpandedTimeout,['TRUE','FALSE','MISSING','OTHER','UNKNOWN'])+
    ',menuFocus='+count(value.selectMenusAtFocusPage)+'/'+count(value.selectMenusAtFocusFrame)+'/'+
    count(value.selectVisibleAtFocusPage)+'/'+count(value.selectVisibleAtFocusFrame)+
    ',menuClick='+count(value.selectMenusAfterPage)+'/'+count(value.selectMenusAfterFrame)+'/'+
    count(value.selectVisibleAfterPage)+'/'+count(value.selectVisibleAfterFrame)+
    ',menuEnd='+count(value.selectVisibleTimeoutPage)+'/'+count(value.selectVisibleTimeoutFrame)+'/'+
    count(value.selectTargetOptionsPage)+'/'+count(value.selectTargetOptionsFrame)+'/'+
    cat(value.selectFirstVisible,['YES','NO','UNKNOWN'])+
    ',link='+cat(value.selectLinkVia,['CONTROLS','OWNS','MISSING','INVALID'])+'/'+
    count(value.selectLinkCount)+'/'+cat(value.selectLinkRole,['LISTBOX','OTHER','MISSING'])+'/'+
    cat(value.selectLinkVisible,['YES','NO','UNKNOWN'])+'/'+
    count(value.selectLinkOptions)+'/'+count(value.selectLinkTarget)+']';
}
// A03 summary is diagnostic only; excluded records cannot supply a successful case.
export function safeSummary(dir,head){
  return profiles.map(key=>{
    let kind='NOT_CAPTURED',d=null;
    try{
      const file=path.join(dir,key+'.json');
      if(fs.existsSync(file)){
        kind='NOT_PROVEN';
        if(fs.statSync(file).size<=2000000)d=JSON.parse(fs.readFileSync(file,'utf8'));
        if(profileIdentity(d,key,head)&&Array.isArray(d.cases)){
          if(d.cases.some(c=>c?.name==='perks-admin'&&widths.includes(c.width)&&c.status==='FAIL'))kind='FAIL';
          try{validateReport(d,key,head,{files:true,dir});kind='PASS';}catch{}
        }else d=null;
      }
    }catch{kind='NOT_PROVEN';d=null;}
    // P requires an admitted record and clean image; paired-runtime proof stays separate.
    // Reuse the complete individual-case check, without requiring the other
    // case to pass. Ambiguous duplicate observations are not missing records.
    const codes=widths.map(width=>{
      const rows=Array.isArray(d?.cases)?d.cases.filter(c=>c?.name==='perks-admin'&&c.width===width):[];
      if(rows.length===0)return 'U';
      if(rows.length!==1)return 'N';
      const c=rows[0];
      if(c.status==='FAIL')return 'F';
      try{validateEnvironment(d);validateCase(c,key,{files:true,dir});return 'P';}catch{return 'N';}
    }).join('');
    return key+'='+kind+',cases='+codes+',deferred=DEFERRED_BY_OWNER/NOT_PROVEN';
  }).join(' ');
}
if(import.meta.url===new URL('file://'+process.argv[1]).href){
  const action=process.argv[2],dir=process.argv[3],head=process.argv[4];
  if(action==='safe'){
    console.log('G013 expanded '+safeSummary(dir,head));
  }else if(action==='check'){
    const result=validateAll(dir,head,{coreDir:process.argv[5]});
    console.log('G013_EXPANDED_INDEPENDENT_GATE_PASS exact Head '+result.scenarios+' authentic cases');
  }else process.exitCode=2;
}
