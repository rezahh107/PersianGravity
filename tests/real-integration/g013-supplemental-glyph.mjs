// Supplemental evidence on already exercised retained scenes. Never inject text,
// change a fixture or treat missing eligible text as positive glyph proof.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {beginOfficialTargetObservation} from './g013-official-glyph-adapter.mjs';
import {decodeJpeg} from './g013-jpeg-decode.mjs';
const surfaces=['gravityview','gravityperks','perks-admin'];
const cases=surfaces.flatMap(surface=>[1280,390].map(width=>({surface,width})));
const codes=new Set(['PASS','FAIL_WRONG_FONT','NO_VISIBLE_PERSIAN_TEXT_OR_DIGITS','OWNER_NOT_PROVEN','NOT_PROVEN','INVALID']);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const imageName=(surface,width)=>`with-vazir-fa_IR-${surface}-${width}.jpg`;
const recordName=(surface,width)=>`g013-supplemental-${surface}-${width}.json`;
// Self-contained read-only DOM predicate. A path is computed only after the
// exact native owner and expected content are established, and checked again
// after observing the font. No generic body/heading fallback.
export function resolveSupplementalOwner({surface,fixture}){
  const norm=s=>s.replace(/\s+/g,' ').trim();
  const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden';};
  const unique=(selector)=>{const a=document.querySelectorAll(selector);return a.length===1&&visible(a[0])?a[0]:null;};
  if(surface==='gravityview'){
    const entries=fixture?.entries;
    if(!Array.isArray(entries)||entries.length!==3||new Set(entries.map(e=>e.token)).size!==3||entries.some(e=>typeof e.token!=='string'||!e.token||!/[\u06f0-\u06f9]/.test(e.expected_created_jalali??'')||!/[\u06f0-\u06f9]/.test(e.expected_updated_jalali??'')))return null;
    const tables=[...document.querySelectorAll('table')].filter(visible).filter(table=>{
      const rows=[...table.tBodies].flatMap(b=>[...b.rows]).filter(visible);
      if(rows.length!==3)return false;
      return entries.every(e=>rows.filter(r=>{
        const cells=[...r.cells].filter(c=>c.tagName==='TD').map(c=>norm(c.textContent));
        return cells.length===3&&cells[0]===e.token&&cells[1]===e.expected_created_jalali&&cells[2]===e.expected_updated_jalali;
      }).length===1);
    });
    if(tables.length!==1)return null;
    const alpha=entries.filter(e=>e.key==='alpha');if(alpha.length!==1)return null;
    const rows=[...tables[0].tBodies].flatMap(b=>[...b.rows]).filter(visible);
    const row=rows.find(r=>norm(r.cells[0]?.textContent??'')===alpha[0].token);
    const owner=row?.cells[1];if(!owner||norm(owner.textContent)!==alpha[0].expected_created_jalali||!visible(owner))return null;
    let node=owner,parts=[];
    while(node&&node!==document.body&&parts.length<32){
      const parent=node.parentElement;if(!parent)return null;
      parts.unshift(`${node.tagName.toLowerCase()}:nth-child(${[...parent.children].indexOf(node)+1})`);node=parent;
    }
    if(node!==document.body)return null;
    const selector='body > '+parts.join(' > ');
    return unique(selector)===owner?selector:null;
  }
  if(surface==='gravityperks'){
    const formId=fixture?.formId,fieldId=fixture?.fieldId;
    if(!Number.isSafeInteger(formId)||formId<1||!Number.isSafeInteger(fieldId)||fieldId<1)return null;
    const selector=`#gform_wrapper_${formId} #field_${formId}_${fieldId}`;
    const owner=unique(selector),native=owner?.querySelectorAll(`#input_${formId}_${fieldId}`),selected=owner?.querySelectorAll('.ts-control .item[data-value="beta-email"]');
    return owner&&native?.length===1&&native[0].value==='beta-email'&&selected?.length===1&&visible(selected[0])&&norm(selected[0].textContent)==='Beta user@example.invalid'?selector:null;
  }
  if(surface==='perks-admin'){
    const selector='h2.nav-tab-wrapper',owner=unique(selector);
    return owner&&unique(selector+' a[href="#manage"]')&&unique(selector+' a[href="#install"]')?selector:null;
  }
  return null;
}
export function supplementalFixture(surface,manifest){
  return surface==='gravityview'?manifest.g008_gravityview:surface==='gravityperks'?{formId:Number(manifest.gravityperks_form_id),fieldId:Number(manifest.gravityperks_advanced_select_field_id)}:null;
}
export async function collectSupplementalGlyph(page,{surface,width,manifest,head,snapshot,packageDir,imageDir,expected,fontSources}){
  if(!cases.some(x=>x.surface===surface&&x.width===width)||!hex(head,40)||!hex(snapshot,64)||manifest.persiangravity_source_commit!==head||page.viewportSize()?.width!==width)throw Error('G013 supplemental scene identity');
  const image=imageName(surface,width),file=path.join(imageDir,image),imageSha256=digest(fs.readFileSync(file));
  const args={surface,fixture:supplementalFixture(surface,manifest)};
  let code='NOT_PROVEN',counts=null,observer;
  try{
    const selector=await page.evaluate(resolveSupplementalOwner,args);
    if(!selector)code='OWNER_NOT_PROVEN';
    else if(Array.isArray(expected)&&expected.length){
      observer=await beginOfficialTargetObservation(page,expected,fontSources);
      const result=await observer.observe(selector);
      const stable=await page.evaluate(resolveSupplementalOwner,args)===selector;
      if(stable){
        if(result.glyph){const {eligible,proven,ambiguous,wrong}=result.glyph;counts={eligible,proven,ambiguous,wrong};}
        if(result.status==='SOURCE_AND_TEXT_RUN_PASS')code='PASS';
        else if(result.status==='FAIL'&&result.reason==='WRONG_FONT')code='FAIL_WRONG_FONT';
        else if(result.reason==='NO_VISIBLE_PERSIAN_TEXT_OR_DIGITS')code=result.reason;
      }
    }
  }catch{code='NOT_PROVEN';counts=null;}
  finally{if(observer)await observer.stop();}
  fs.writeFileSync(path.join(packageDir,recordName(surface,width)),JSON.stringify({schema:'g013-supplemental-glyph-v1',head,snapshot,profile:'WITH_VAZIR',locale:'fa_IR',surface,width,image,imageSha256,code,counts})+'\n',{mode:0o600});
}
export function readSupplementalGlyph(packageDir,head,snapshot,coreDir,expandedDir){
  return cases.map(({surface,width})=>{
    try{
      const record=path.join(packageDir,recordName(surface,width));
      if(!fs.lstatSync(record).isFile()||fs.statSync(record).size>4096)return 'INVALID';
      const c=JSON.parse(fs.readFileSync(record,'utf8'));
      if(c.schema!=='g013-supplemental-glyph-v1'||!hex(head,40)||!hex(snapshot,64)||c.head!==head||c.snapshot!==snapshot||c.profile!=='WITH_VAZIR'||c.locale!=='fa_IR'||c.surface!==surface||c.width!==width||c.image!==imageName(surface,width)||!hex(c.imageSha256,64)||!codes.has(c.code))return 'INVALID';
      const file=path.join(surface==='perks-admin'?expandedDir:coreDir,c.image);
      if(!fs.lstatSync(file).isFile())return 'INVALID';
      const bytes=fs.readFileSync(file);if(digest(bytes)!==c.imageSha256)return 'INVALID';
      const dims=decodeJpeg(bytes);if(dims.width<width||dims.height<1)return 'INVALID';
      const n=c.counts;
      if(c.code==='PASS'&&(!n||!positive(n.eligible)||n.eligible>128||n.proven!==n.eligible||n.ambiguous!==0||n.wrong!==0))return 'INVALID';
      if(c.code==='FAIL_WRONG_FONT'&&(!n||!positive(n.eligible)||n.eligible>128||!positive(n.wrong)||!Number.isSafeInteger(n.proven)||n.proven<0||!Number.isSafeInteger(n.ambiguous)||n.ambiguous<0||n.wrong+n.proven+n.ambiguous!==n.eligible))return 'INVALID';
      if(c.code==='NO_VISIBLE_PERSIAN_TEXT_OR_DIGITS'&&(!n||n.eligible!==0||n.proven!==0||n.ambiguous!==0||n.wrong!==0))return 'INVALID';
      return c.code;
    }catch{return 'INVALID';}
  });
}
// A separate diagnostic summary, not a new acceptance criterion. Missing
// eligibility/proof stays explicit; actual wrong-font and corrupt evidence
// are adverse, never a successful qualification. The existing 14-case gate
// remains unchanged. EDR adjudicates applicability before final acceptance.
if(process.argv[2]==='check'&&process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){
  const result=readSupplementalGlyph(...process.argv.slice(3));
  console.log('G013 supplemental_glyph '+result.join(','));
  if(result.some(x=>x==='INVALID'||x==='FAIL_WRONG_FONT'))process.exitCode=1;
}
