// Runner-private scoped first target witnesses. Not a complete G013 glyph or visual verdict.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {beginOfficialTargetObservation} from './g013-official-glyph-adapter.mjs';
const targets=['overview','gravity-form'];
const widths=[1280,390];
const cases=targets.flatMap(surface=>widths.map(width=>({surface,width})));
const pos=x=>Number.isSafeInteger(x)&&x>0;
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const need=x=>{if(!x)throw Error('G013_SCOPED_GLYPH_WITNESS_NOT_PROVEN');};
const reasons=new Set(['INPUT','EXPECTED_IDENTITY','EVENT_IDENTITY','AMBIGUOUS_EVENT','UNACCOUNTED_LOADED_FACE','UNACCOUNTED_EVENT','SOURCE_UNKNOWN','SOURCE_UNVERIFIED','DESCRIPTOR_MISMATCH','PLATFORM_NAME_MISMATCH','FACE_COUNT_MISMATCH','RIVAL_OR_UNVERIFIED_SOURCE','NO_OFFICIAL_FACE','EVENT_OVERFLOW','FONT_INVENTORY_CHANGED','OWNER_NOT_UNIQUE','OWNER_UNAVAILABLE','OWNER_SCAN_UNAVAILABLE','NO_VISIBLE_PERSIAN_TEXT_OR_DIGITS','WRONG_FONT','MIXED_OR_MISSING_FONT_RUN','ALL_TARGET_TEXT_RUNS','OBSERVATION_ERROR','INSTALL_IDENTITY','REFERENCE_SETUP','REFERENCE_LOAD','REFERENCE_EVENT','REFERENCE_GLYPH']);
export function targetSelector(surface,formId){
  if(surface==='overview')return '.wrap.pgr-admin .pgr-admin__header .pgr-admin__lead';
  if(surface==='gravity-form'&&pos(formId))return '#gform_wrapper_'+formId+' #field_'+formId+'_1.gfield_error';
  return null;
}
export async function captureOwnedGlyph(page,{surface,width,formId,imageDir,image,expected,fontSources,setupReason}){
  const selector=targetSelector(surface,formId);
  need(selector&&widths.includes(width)&&page.viewportSize()?.width===width&&image==='with-vazir-fa_IR-'+surface+'-'+width+'.jpg');
  // This function owns the actual target-scene capture; a pre-existing JPEG
  // cannot be supplied as an observation of a different scene.
  await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
  await page.screenshot({path:path.join(imageDir,image),type:'jpeg',quality:76,fullPage:true});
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
  // Raw font events, URLs, text and font files are never serialized here.
  const out={surface,width,image,formId:surface==='gravity-form'?formId:null,imageSha256:sha(path.join(imageDir,image)),status:result.status,reason:result.reason};
  if(result.glyph){const {eligible,proven,ambiguous,wrong}=result.glyph;out.counts={eligible,proven,ambiguous,wrong};}
  return out;
}
export function writeOwnedGlyphWitness(dir,{head,snapshot,formId,observations}){
  need(hex(head,40)&&hex(snapshot,64)&&pos(formId)&&Array.isArray(observations));
  fs.writeFileSync(path.join(dir,'g013-owned-glyph-witness.json'),JSON.stringify({schema:'g013-owned-glyph-witness-v1',head,snapshot,profile:'WITH_VAZIR',locale:'fa_IR',formId,observations})+'\n',{mode:0o600});
}
export function inspectOwnedGlyphWitness(doc,{head,snapshot,formId,imageDir}){
  need(hex(head,40)&&hex(snapshot,64)&&pos(formId));
  need(doc?.schema==='g013-owned-glyph-witness-v1'&&doc.head===head&&doc.snapshot===snapshot&&doc.profile==='WITH_VAZIR'&&doc.locale==='fa_IR'&&doc.formId===formId&&Array.isArray(doc.observations)&&doc.observations.length===4);
  need(new Set(doc.observations.map(x=>x?.surface+'/'+x?.width)).size===4);
  const codes=cases.map(({surface,width})=>{
    const c=doc.observations.find(x=>x?.surface===surface&&x.width===width);
    if(!c||c.formId!==(surface==='gravity-form'?formId:null)||c.image!=='with-vazir-fa_IR-'+surface+'-'+width+'.jpg'||!hex(c.imageSha256,64)||!reasons.has(c.reason))return 'INVALID';
    try{if(sha(path.join(imageDir,c.image))!==c.imageSha256)return 'INVALID';}catch{return 'INVALID';}
    if(c.status!=='SOURCE_AND_TEXT_RUN_PASS'){
      if(c.status==='FAIL')return c.reason==='WRONG_FONT'?'FAIL_WRONG_FONT':'INVALID';
      if(c.status==='NOT_PROVEN'&&!['ALL_TARGET_TEXT_RUNS','WRONG_FONT'].includes(c.reason))return c.reason;
      return 'INVALID';
    }
    const n=c.counts;
    if(c.reason!=='ALL_TARGET_TEXT_RUNS'||!n||!pos(n.eligible)||n.eligible>128||n.proven!==n.eligible||n.ambiguous!==0||n.wrong!==0)return 'INVALID';
    return 'PASS';
  });
  return {codes,complete:codes.every(c=>c==='PASS')};
}
// Exact private reader; independent core image decoder still applies. Do not
// mistake the four initial target observations for all retained scene coverage.
export function checkOwnedGlyphFiles(dir,head,snapshot,manifestPath,imageDir){
  const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  need(manifest.persiangravity_source_commit===head);
  const doc=JSON.parse(fs.readFileSync(path.join(dir,'g013-owned-glyph-witness.json'),'utf8'));
  return inspectOwnedGlyphWitness(doc,{head,snapshot,formId:Number(manifest.form_id),imageDir});
}
if(process.argv[2]==='check'&&process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){
  let report;
  try{report=checkOwnedGlyphFiles(...process.argv.slice(3));}catch{report={codes:Array(4).fill('INVALID'),complete:false};}
  console.log('G013 scoped_glyph '+report.codes.join(','));
  if(!report.complete)process.exitCode=1;
}
