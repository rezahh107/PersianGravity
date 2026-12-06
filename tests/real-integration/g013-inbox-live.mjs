// Runner-private observation and independent matrix check. No new public fields.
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
export function loadInboxReference(dir,head,snapshot,profile,locale){
  const ref=read(path.join(dir,'g013-inbox-reference-'+key(profile,locale)+'.json'));
  need(profiles.includes(profile)&&locales.includes(locale)&&/^[a-f0-9]{40}$/.test(head)&&/^[a-f0-9]{64}$/.test(snapshot));
  need(ref.schema==='g013-inbox-reference-v2'&&ref.head===head&&ref.snapshot===snapshot&&ref.profile===profile&&ref.locale===locale&&ref.actor===1&&pos(ref.form));
  const f=ref.fixtures;
  need(f&&Object.keys(f).length===3&&['alpha','beta','gamma'].every(k=>f[k]&&pos(f[k].id))&&ids(Object.values(f).map(x=>x.id))&&pos(f.alpha.due)&&pos(f.beta.due)&&f.gamma.due===0&&f.alpha.due!==f.beta.due);
  const additional=ref.additional;
  need(Array.isArray(additional)&&additional.length<=2&&additional.every(x=>x&&pos(x.id)&&pos(x.due)&&![f.alpha.due,f.beta.due].includes(x.due)));
  need(same(ref.query_ids,[...Object.values(f),...additional].map(x=>x.id)));
  return ref;
}
// Read from the actual owned rendered center-row DOM, not initial rowData.
// A positive filtered witness must name two different fresh server identities.
export async function observeInboxInteraction(page,ref,initial,surface,width){
  const record={surface,width,initial:initial?.row_ids??null,filtered:[],restored:null,status:'NOT_PROVEN'};
  if(!ids(record.initial)||initial.empty!==0||!['rtl','ltr'].includes(initial.mode))return record;
  const search=page.locator('[data-js="gflow-inbox-search"]');
  if(await search.count()!==1||!await search.isVisible()||await search.inputValue()!=='')return record;
  const wait=async expected=>{
    await page.waitForFunction(readOwnedInboxGrid,expected,{timeout:10000,polling:150});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const observed=await page.evaluate(readOwnedInboxGrid,expected);
    need(observed&&observed.mode===initial.mode&&same(observed.row_ids,expected));
    return observed.row_ids;
  };
  const clear=async()=>{await search.press('Control+A');await search.press('Backspace');need(await search.inputValue()==='');};
  try{
    await search.focus();
    need(await search.evaluate(el=>document.activeElement===el));
    for(const fixture of ['alpha','beta']){
      const target=ref.fixtures[fixture],query=String(target.due);
      await clear();
      await search.pressSequentially(query);
      need(await search.inputValue()===query);
      record.filtered.push({fixture,query,ids:await wait([target.id])});
    }
    record.status='PASS';
  }catch{record.status='NOT_PROVEN';}
  finally{
    // Do not continue capturing a modified view if native restoration fails.
    await clear();
    record.restored=await wait(record.initial);
    need(await search.inputValue()==='');
  }
  return record;
}
export function validateInboxWitness(doc,ref){
  need(doc&&doc.schema==='g013-inbox-live-v1'&&['head','snapshot','profile','locale'].every(k=>doc[k]===ref[k])&&Array.isArray(doc.cases)&&doc.cases.length===4);
  const seen=new Set();
  for(const c of doc.cases){
    need(c&&surfaces.includes(c.surface)&&widths.includes(c.width)&&c.status==='PASS');
    const k=c.surface+'/'+c.width;need(!seen.has(k));seen.add(k);
    need(ids(c.initial)&&same(c.initial,c.restored)&&Array.isArray(c.filtered)&&c.filtered.length===2);
    for(const [i,name] of ['alpha','beta'].entries()){
      const f=c.filtered[i],target=ref.fixtures[name];
      need(f&&f.fixture===name&&f.query===String(target.due)&&same(f.ids,[target.id]));
    }
  }
  return true;
}
export function writeInboxWitness(dir,ref,cases){
  const doc={schema:'g013-inbox-live-v1',head:ref.head,snapshot:ref.snapshot,profile:ref.profile,locale:ref.locale,cases};
  fs.writeFileSync(path.join(dir,'g013-inbox-live-'+key(ref.profile,ref.locale)+'.json'),JSON.stringify(doc)+'\n');
}
export function checkMatrix(dir,head,snapshot){
  let count=0,baseline=null;
  for(const profile of profiles)for(const locale of locales){
    const ref=loadInboxReference(dir,head,snapshot,profile,locale);
    if(baseline)need(ref.form===baseline.form&&['alpha','beta','gamma'].every(k=>ref.fixtures[k].id===baseline.fixtures[k].id&&ref.fixtures[k].due===baseline.fixtures[k].due)&&same(ref.query_ids,baseline.query_ids)&&ref.additional.length===baseline.additional.length&&ref.additional.every(x=>baseline.additional.some(y=>y.id===x.id&&y.due===x.due)));
    else baseline=ref;
    validateInboxWitness(read(path.join(dir,'g013-inbox-live-'+key(profile,locale)+'.json')),ref);
    count+=4;
  }
  return count;
}
if(process.argv[2]==='check'&&process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){
  try{need(checkMatrix(process.argv[3],process.argv[4],process.argv[5])===16);console.log('G013_INBOX_LIVE_PASS');}
  catch{console.error('G013_INBOX_LIVE_NOT_PROVEN');process.exitCode=1;}
}
