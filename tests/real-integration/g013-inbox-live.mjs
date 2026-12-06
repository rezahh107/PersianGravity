// Runner-private raw observations; only fixed enums in the diagnostic summary.
import fs from 'node:fs';
import path from 'node:path';
import {readOwnedInboxGrid} from './g013-interaction-oracles.mjs';
const fail=()=>Error('G013_INBOX_LIVE_NOT_PROVEN');
const need=ok=>{if(!ok)throw fail();};
const profiles=['BASELINE','WITH_VAZIR'],locales=['fa_IR','en_US'];
const surfaces=['gravity-flow','flow-frontend'],widths=[1280,390];
const key=(profile,locale)=>profile.toLowerCase().replace('_','-')+'-'+locale;
const pos=n=>Number.isSafeInteger(n)&&n>0;
const ids=a=>Array.isArray(a)&&a.length>0&&a.every(pos)&&new Set(a).size===a.length;
const same=(a,b)=>ids(a)&&ids(b)&&a.length===b.length&&a.every(x=>b.includes(x));
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
// The retained native surfaces have different column inventories. Keep the
// successfully exercised frontend due-date interaction; do not synthesize a
// missing admin column or silently substitute another scene.
const fieldFor=surface=>surface==='gravity-flow'?'date_created':surface==='flow-frontend'?'due_date':null;
const valueFor=(fixture,field)=>field==='date_created'?fixture.created:field==='due_date'?fixture.due:null;
export function loadInboxReference(dir,head,snapshot,profile,locale){
  const ref=read(path.join(dir,'g013-inbox-reference-'+key(profile,locale)+'.json'));
  need(profiles.includes(profile)&&locales.includes(locale)&&/^[a-f0-9]{40}$/.test(head)&&/^[a-f0-9]{64}$/.test(snapshot));
  need(ref.schema==='g013-inbox-reference-v3'&&ref.head===head&&ref.snapshot===snapshot&&ref.profile===profile&&ref.locale===locale&&ref.actor===1&&pos(ref.form));
  const f=ref.fixtures;
  need(f&&Object.keys(f).length===3&&['alpha','beta','gamma'].every(k=>f[k]&&pos(f[k].id)&&pos(f[k].created))&&ids(Object.values(f).map(x=>x.id))&&ids(Object.values(f).map(x=>x.created))&&pos(f.alpha.due)&&pos(f.beta.due)&&f.gamma.due===0&&f.alpha.due!==f.beta.due);
  const additional=ref.additional;
  need(Array.isArray(additional)&&additional.length<=2&&additional.every(x=>x&&pos(x.id)&&pos(x.due)&&![f.alpha.due,f.beta.due].includes(x.due)));
  need(same(ref.query_ids,[...Object.values(f),...additional].map(x=>x.id)));
  return ref;
}
// Read from the actual owned rendered center-row DOM, not initial rowData.
// A positive filtered witness must name two different fresh server identities.
export async function observeInboxInteraction(page,ref,initial,surface,width){
  const field=fieldFor(surface);
  const record={surface,width,field,initial:initial?.row_ids??null,filtered:[],restored:null,status:'NOT_PROVEN',reason:'INITIAL_STATE'};
  if(initial?.rows===0&&initial.empty>0){record.reason='EMPTY';return record;}
  if(!ids(record.initial)){record.reason='ROW_ID';return record;}
  if(!field||initial.empty!==0||!['rtl','ltr'].includes(initial.mode)||!['alpha','beta'].every(k=>pos(valueFor(ref.fixtures[k],field))))return record;
  const search=page.locator('[data-js="gflow-inbox-search"]');
  const count=await search.count();
  if(count!==1){record.reason=count===0?'SEARCH_MISSING':'SEARCH_MULTIPLE';return record;}
  if(!await search.isVisible()){record.reason='SEARCH_HIDDEN';return record;}
  if(await search.inputValue()!==''){record.reason='SEARCH_NONEMPTY';return record;}
  // Initial embedded data is diagnostic context only, never live proof.
  const configured=await page.evaluate(({alpha,beta,field,alphaValue,betaValue})=>{
    const hosts=[...document.querySelectorAll('[data-js="gflow-inbox"]')];
    if(hosts.length!==1)return null;
    const cfg=window.gflow_config?.grids?.[hosts[0].dataset?.gridId||'inbox_default']?.grid_options;
    if(!Array.isArray(cfg?.rowData)||!Array.isArray(cfg?.columnDefs))return null;
    const rowIds=cfg.rowData.map(r=>Number(r?.id));
    const exactValue=(id,value)=>cfg.rowData.filter(r=>Number(r?.id)===id&&String(r?.[field])===String(value)).length===1;
    return {alpha:rowIds.includes(alpha),beta:rowIds.includes(beta),field:cfg.columnDefs.some(c=>c?.field===field),values:exactValue(alpha,alphaValue)&&exactValue(beta,betaValue)};
  },{alpha:ref.fixtures.alpha.id,beta:ref.fixtures.beta.id,field,alphaValue:valueFor(ref.fixtures.alpha,field),betaValue:valueFor(ref.fixtures.beta,field)});
  // A missing/mismatched admin source field is not an interaction PASS.
  // Initial data is only a precondition; the real keyboard and rendered-row
  // observations below are still mandatory, even when the config matches.
  if(field==='date_created'&&(!configured?.field||!configured.values))return record;
  const wait=async expected=>{
    await page.waitForFunction(readOwnedInboxGrid,expected,{timeout:10000,polling:150});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const observed=await page.evaluate(readOwnedInboxGrid,expected);
    need(observed&&observed.mode===initial.mode&&same(observed.row_ids,expected));
    return observed.row_ids;
  };
  const clear=async()=>{await search.press('Control+A');await search.press('Backspace');need(await search.inputValue()==='');};
  try{
    record.reason='FOCUS';
    await search.focus();
    need(await search.evaluate(el=>document.activeElement===el));
    for(const fixture of ['alpha','beta']){
      const target=ref.fixtures[fixture],query=String(valueFor(target,field));
      record.reason=fixture==='alpha'?'ALPHA_INPUT':'BETA_INPUT';
      await clear();
      await search.pressSequentially(query);
      need(await search.inputValue()===query);
      record.reason=fixture==='alpha'?'ALPHA_ROWS':'BETA_ROWS';
      record.filtered.push({fixture,query,ids:await wait([target.id])});
    }
    record.status='PASS';
    record.reason='PASS';
  }catch{
    record.status='NOT_PROVEN';
    if(configured&&(record.reason==='ALPHA_ROWS'||record.reason==='BETA_ROWS')){
      const target=record.reason==='ALPHA_ROWS'?'alpha':'beta';
      if(!configured[target])record.reason=target==='alpha'?'ALPHA_CONFIG_ABSENT':'BETA_CONFIG_ABSENT';
      else if(field==='due_date'&&!configured.field)record.reason='DUE_COLUMN_ABSENT';
    }
  }
  finally{
    // Do not continue capturing a modified view if native restoration fails.
    await clear();
    record.restored=await wait(record.initial);
    need(await search.inputValue()==='');
  }
  return record;
}
const casesExpected=surfaces.flatMap(surface=>widths.map(width=>({surface,width})));
const observedReasons=new Set(['EMPTY','ROW_ID','INITIAL_STATE','SEARCH_MISSING','SEARCH_MULTIPLE','SEARCH_HIDDEN','SEARCH_NONEMPTY','FOCUS','ALPHA_INPUT','ALPHA_ROWS','BETA_INPUT','BETA_ROWS','ALPHA_CONFIG_ABSENT','BETA_CONFIG_ABSENT','DUE_COLUMN_ABSENT']);
function witnessIdentity(doc,ref){
  return doc&&doc.schema==='g013-inbox-live-v3'&&['head','snapshot','profile','locale'].every(k=>doc[k]===ref[k])&&Array.isArray(doc.cases)&&doc.cases.length===4&&doc.cases.every(c=>c&&surfaces.includes(c.surface)&&widths.includes(c.width))&&new Set(doc.cases.map(c=>c.surface+'/'+c.width)).size===4;
}
function validateCase(c,ref){
  need(c&&c.status==='PASS'&&c.reason==='PASS'&&c.field===fieldFor(c.surface));
  need(ids(c.initial)&&same(c.initial,c.restored)&&Array.isArray(c.filtered)&&c.filtered.length===2);
  for(const [i,name] of ['alpha','beta'].entries()){
    const f=c.filtered[i],target=ref.fixtures[name];
    need(f&&f.fixture===name&&f.query===String(valueFor(target,c.field))&&same(f.ids,[target.id]));
  }
}
export function validateInboxWitness(doc,ref){
  need(witnessIdentity(doc,ref));
  for(const c of doc.cases)validateCase(c,ref);
  return true;
}
export function writeInboxWitness(dir,ref,cases){
  const doc={schema:'g013-inbox-live-v3',head:ref.head,snapshot:ref.snapshot,profile:ref.profile,locale:ref.locale,cases};
  fs.writeFileSync(path.join(dir,'g013-inbox-live-'+key(ref.profile,ref.locale)+'.json'),JSON.stringify(doc)+'\n');
}
function sameReference(ref,baseline){
  return ref.form===baseline.form&&['alpha','beta','gamma'].every(k=>ref.fixtures[k].id===baseline.fixtures[k].id&&ref.fixtures[k].due===baseline.fixtures[k].due&&ref.fixtures[k].created===baseline.fixtures[k].created)&&same(ref.query_ids,baseline.query_ids)&&ref.additional.length===baseline.additional.length&&ref.additional.every(x=>baseline.additional.some(y=>y.id===x.id&&y.due===x.due));
}
// Diagnostics are restricted to fixed case identities and closed categories.
// A malformed or absent record can never synthesize an admitted PASS.
export function inspectInboxMatrix(dir,head,snapshot){
  let baseline=null;
  const groups=[];
  for(const profile of profiles)for(const locale of locales){
    const name=key(profile,locale);
    let ref,doc;
    const invalid=reason=>groups.push({name,codes:casesExpected.map(()=>reason)});
    try{ref=loadInboxReference(dir,head,snapshot,profile,locale);}catch(e){invalid(e?.code==='ENOENT'?'REF_MISSING':'REF_INVALID');continue;}
    if(baseline&&!sameReference(ref,baseline)){invalid('REF_DRIFT');continue;}
    if(!baseline)baseline=ref;
    try{doc=read(path.join(dir,'g013-inbox-live-'+name+'.json'));}catch(e){invalid(e?.code==='ENOENT'?'WITNESS_MISSING':'WITNESS_INVALID');continue;}
    if(!witnessIdentity(doc,ref)){invalid('WITNESS_INVALID');continue;}
    const codes=casesExpected.map(({surface,width})=>{
      const c=doc.cases.find(x=>x.surface===surface&&x.width===width);
      if(c.status==='NOT_PROVEN'&&observedReasons.has(c.reason))return c.reason;
      try{validateCase(c,ref);return 'PASS';}catch{return 'WITNESS_INVALID';}
    });
    groups.push({name,codes});
  }
  return {groups,complete:groups.length===4&&groups.every(g=>g.codes.length===4&&g.codes.every(c=>c==='PASS'))};
}
export function checkMatrix(dir,head,snapshot){
  const report=inspectInboxMatrix(dir,head,snapshot);
  need(report.complete);
  return 16;
}
if(process.argv[2]==='check'&&process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){
  const report=inspectInboxMatrix(process.argv[3],process.argv[4],process.argv[5]);
  console.log('G013 grid '+report.groups.map(g=>g.name+'='+g.codes.join(',')).join(' '));
  if(!report.complete)process.exitCode=1;
}
