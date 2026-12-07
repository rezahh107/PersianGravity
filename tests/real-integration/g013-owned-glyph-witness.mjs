// Runner-private owned target witnesses. Not a complete G013 visual verdict.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {beginOfficialTargetObservation} from './g013-official-glyph-adapter.mjs';
import {decodeJpeg} from './g013-jpeg-decode.mjs';
const targets=['overview','gravity-form','settings','scanner','system-status','gravity-flow','flow-frontend'];
const coreImage=surface=>['overview','gravity-form'].includes(surface);
const heightFor=width=>width===1280?900:844;
export function glyphImageDirectory(surface,packageDir,coreDir){
  return coreImage(surface)?coreDir:path.join(packageDir,'g013-owned-glyph-scenes');
}
const widths=[1280,390];
const cases=targets.flatMap(surface=>widths.map(width=>({surface,width})));
const pos=x=>Number.isSafeInteger(x)&&x>0;
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const need=x=>{if(!x)throw Error('G013_SCOPED_GLYPH_WITNESS_NOT_PROVEN');};
const headingSurfaces=new Set(['settings','scanner','system-status']);
const reasons=new Set(['INPUT','EXPECTED_IDENTITY','EVENT_IDENTITY','AMBIGUOUS_EVENT','UNACCOUNTED_LOADED_FACE','UNACCOUNTED_EVENT','SOURCE_UNKNOWN','SOURCE_UNVERIFIED','DESCRIPTOR_MISMATCH','PLATFORM_NAME_MISMATCH','FACE_COUNT_MISMATCH','RIVAL_OR_UNVERIFIED_SOURCE','NO_OFFICIAL_FACE','EVENT_OVERFLOW','FONT_INVENTORY_CHANGED','OWNER_NOT_UNIQUE','OWNER_UNAVAILABLE','OWNER_SCAN_UNAVAILABLE','NO_VISIBLE_PERSIAN_TEXT_OR_DIGITS','WRONG_FONT','WRONG_FONT_NATIVE_RTL_HEADING','MIXED_OR_MISSING_FONT_RUN','ALL_TARGET_TEXT_RUNS','OBSERVATION_ERROR','INSTALL_IDENTITY','REFERENCE_SETUP','REFERENCE_LOAD','REFERENCE_EVENT','REFERENCE_GLYPH']);
export function targetSelector(surface,formId){
  if(surface==='overview')return '.wrap.pgr-admin .pgr-admin__header .pgr-admin__lead';
  if(surface==='settings'||surface==='system-status')return '.wrap.pgr-admin > h1';
  if(surface==='scanner')return '.wrap.pgr-admin .pgr-admin__header h1';
  if(surface==='gravity-flow'||surface==='flow-frontend')return '[data-js="gflow-inbox"] .ag-header-cell[col-id="workflow_step"]';
  if(surface==='gravity-form'&&pos(formId))return '#gform_wrapper_'+formId+' #field_'+formId+'_1.gfield_error';
  return null;
}
// Read-only corroboration of the exact native WP RTL heading declaration.
// This is an observed cascade signature, not proof of exclusive causation.
// Never alter the real scene or use this diagnostic to turn FAIL into PASS.
export function nativeHeadingCascade(selector){
  const nodes=document.querySelectorAll(selector);
  if(nodes.length!==1)return false;
  const h=nodes[0],wrap=h.closest('.wrap.pgr-admin');
  if(h.tagName!=='H1'||h.childElementCount!==0||!wrap||!h.matches('.rtl h1'))return false;
  const normalize=s=>s.toLowerCase().replace(/["']/g,'').split(',').map(x=>x.trim()).join(',');
  const first=e=>normalize(getComputedStyle(e).fontFamily).split(',')[0];
  if(normalize(getComputedStyle(h).fontFamily)!=='arial,sans-serif'||first(h.parentElement)!=='vazirmatn'||first(wrap)!=='vazirmatn')return false;
  let count=0;
  for(const sheet of document.styleSheets){
    if(sheet.disabled||sheet.ownerNode?.tagName!=='LINK'||!sheet.href)continue;
    if(sheet.media?.mediaText&&!matchMedia(sheet.media.mediaText).matches)continue;
    let url;try{url=new URL(sheet.href);}catch{continue;}
    if(url.origin!==location.origin)continue;
    const direct=/^\/wp-admin\/css\/l10n-rtl(?:\.min)?\.css$/.test(url.pathname);
    const aggregate=url.pathname==='/wp-admin/load-styles.php'&&url.searchParams.get('dir')==='rtl'&&
      [...url.searchParams].some(([k,v])=>/^load(?:\[chunk_[0-9]+\])?$/.test(k)&&v.split(',').includes('l10n'));
    if(!direct&&!aggregate)continue;
    let rules;try{rules=sheet.cssRules;}catch{continue;}
    for(const rule of rules){
      if(rule.type!==1||typeof rule.selectorText!=='string')continue;
      if(rule.selectorText.split(',').map(x=>x.trim()).sort().join(',')!=='.rtl h1,.rtl h2,.rtl h3,.rtl h4,.rtl h5,.rtl h6')continue;
      if(h.matches(rule.selectorText)&&normalize(rule.style.getPropertyValue('font-family'))==='arial,sans-serif'&&rule.style.getPropertyPriority('font-family')==='')count++;
    }
  }
  return count===1;
}
function allWrong(n){return n&&pos(n.eligible)&&n.eligible<=128&&n.wrong===n.eligible&&n.proven===0&&n.ambiguous===0;}
export async function captureOwnedGlyph(page,{surface,width,formId,imageDir,image,expected,fontSources,setupReason}){
  const selector=targetSelector(surface,formId);
  need(selector&&widths.includes(width)&&page.viewportSize()?.width===width&&(coreImage(surface)||page.viewportSize()?.height===heightFor(width))&&image==='with-vazir-fa_IR-'+surface+'-'+width+'.jpg');
  // This function owns the actual target-scene capture; a pre-existing JPEG
  // cannot be supplied as an observation of a different scene.
  await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
  fs.mkdirSync(imageDir,{recursive:true,mode:0o700});
  await page.screenshot({path:path.join(imageDir,image),type:'jpeg',quality:76,fullPage:coreImage(surface)});
  let result={status:'NOT_PROVEN',reason:'OBSERVATION_ERROR'};
  let observer;
  try{
    if(!Array.isArray(expected)||!expected.length){result={status:'NOT_PROVEN',reason:['REFERENCE_SETUP','REFERENCE_LOAD','REFERENCE_EVENT','REFERENCE_GLYPH'].includes(setupReason)?setupReason:'INSTALL_IDENTITY'};}else{
    await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
    observer=await beginOfficialTargetObservation(page,expected,fontSources);
    result=await observer.observe(selector);
    }
  }catch{result={status:'NOT_PROVEN',reason:'OBSERVATION_ERROR'};}
  finally{if(observer)await observer.stop();}
  if(headingSurfaces.has(surface)&&result.status==='FAIL'&&result.reason==='WRONG_FONT'&&allWrong(result.glyph)){
    try{if(await page.evaluate(nativeHeadingCascade,selector))result.reason='WRONG_FONT_NATIVE_RTL_HEADING';}catch{ /* Keep the original wrong-font failure. */ }
  }
  // Raw font events, URLs, text and font files are never serialized here.
  const out={surface,width,image,formId:surface==='gravity-form'?formId:null,imageSha256:sha(path.join(imageDir,image)),status:result.status,reason:result.reason};
  if(result.glyph){const {eligible,proven,ambiguous,wrong}=result.glyph;out.counts={eligible,proven,ambiguous,wrong};}
  return out;
}
export function writeOwnedGlyphWitness(dir,{head,snapshot,formId,observations}){
  need(hex(head,40)&&hex(snapshot,64)&&pos(formId)&&Array.isArray(observations));
  fs.writeFileSync(path.join(dir,'g013-owned-glyph-witness.json'),JSON.stringify({schema:'g013-owned-glyph-witness-v2',head,snapshot,profile:'WITH_VAZIR',locale:'fa_IR',formId,observations})+'\n',{mode:0o600});
}
export function inspectOwnedGlyphWitness(doc,{head,snapshot,formId,imageDir,packageDir}){
  need(hex(head,40)&&hex(snapshot,64)&&pos(formId));
  need(doc?.schema==='g013-owned-glyph-witness-v2'&&doc.head===head&&doc.snapshot===snapshot&&doc.profile==='WITH_VAZIR'&&doc.locale==='fa_IR'&&doc.formId===formId&&Array.isArray(doc.observations)&&doc.observations.length===cases.length);
  need(new Set(doc.observations.map(x=>x?.surface+'/'+x?.width)).size===cases.length);
  const codes=cases.map(({surface,width})=>{
    const c=doc.observations.find(x=>x?.surface===surface&&x.width===width);
    if(!c||c.formId!==(surface==='gravity-form'?formId:null)||c.image!=='with-vazir-fa_IR-'+surface+'-'+width+'.jpg'||!hex(c.imageSha256,64)||!reasons.has(c.reason))return 'INVALID';
    try{
      const file=path.join(glyphImageDirectory(surface,packageDir,imageDir),c.image);
      if(!fs.lstatSync(file).isFile()||sha(file)!==c.imageSha256)return 'INVALID';
      if(!coreImage(surface)){
        const dims=decodeJpeg(fs.readFileSync(file));
        if(dims.width!==width||dims.height!==heightFor(width))return 'INVALID';
      }
    }catch{return 'INVALID';}
    if(c.status!=='SOURCE_AND_TEXT_RUN_PASS'){
      if(c.status==='FAIL'){
        if(c.reason==='WRONG_FONT_NATIVE_RTL_HEADING')return headingSurfaces.has(surface)&&allWrong(c.counts)?'FAIL_NATIVE_RTL_HEADING_RULE':'INVALID';
        return c.reason==='WRONG_FONT'?'FAIL_WRONG_FONT':'INVALID';
      }
      if(c.status==='NOT_PROVEN'&&!['ALL_TARGET_TEXT_RUNS','WRONG_FONT','WRONG_FONT_NATIVE_RTL_HEADING'].includes(c.reason))return c.reason;
      return 'INVALID';
    }
    const n=c.counts;
    if(c.reason!=='ALL_TARGET_TEXT_RUNS'||!n||!pos(n.eligible)||n.eligible>128||n.proven!==n.eligible||n.ambiguous!==0||n.wrong!==0)return 'INVALID';
    return 'PASS';
  });
  return {codes,complete:codes.every(c=>c==='PASS')};
}
// Exact private reader; independent core image decoder still applies. The
// extra viewport scenes are checked here and stay out of the Core inventory.
export function checkOwnedGlyphFiles(dir,head,snapshot,manifestPath,imageDir){
  const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  need(manifest.persiangravity_source_commit===head);
  const doc=JSON.parse(fs.readFileSync(path.join(dir,'g013-owned-glyph-witness.json'),'utf8'));
  return inspectOwnedGlyphWitness(doc,{head,snapshot,formId:Number(manifest.form_id),imageDir,packageDir:dir});
}
if(process.argv[2]==='check'&&process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){
  let report;
  try{report=checkOwnedGlyphFiles(...process.argv.slice(3));}catch{report={codes:Array(cases.length).fill('INVALID'),complete:false};}
  console.log('G013 scoped_glyph '+report.codes.join(','));
  if(!report.complete)process.exitCode=1;
}
