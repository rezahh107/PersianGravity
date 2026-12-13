// A diagnostic discriminator, NOT the complete B+ oracle or a publication gate.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const checkNames=['armed','ordinary','page','record','notification','context','entry','output'];
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const id=v=>Number.isSafeInteger(v)&&v>0;
const keys=(v,k)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...k].sort().join('|');
export function assessNaturalReceipt({rows,mail,entry,expected,body,http,roots}={}) {
 const flags={receipt:false,identity:false,state:false,mail:false,http:false,bytes:false};
 if(!Array.isArray(rows)||rows.length!==1)return flags;
 const r=rows[0];
 flags.receipt=keys(r,['schema','status','checks','form_id','page_id','record_id','entry_id','created','updated','body_sha256','settings_sha256','output_sha256','output_bytes','marker_offset'])&&r.schema==='PGR12_NATURAL_RECEIPT_V1'&&r.status==='OBSERVED'&&keys(r.checks,checkNames)&&checkNames.every(k=>r.checks[k]===true);
 if(!flags.receipt)return flags;
 flags.identity=id(r.form_id)&&id(r.page_id)&&id(r.entry_id)&&r.form_id===expected?.formId&&r.page_id===expected?.pageId&&r.record_id==='pgr12default'&&r.entry_id===Number(entry?.id)&&Number(entry?.form_id)===r.form_id&&hash(r.body_sha256)&&r.body_sha256===expected?.bodyHash&&hash(r.settings_sha256);
 const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)&&Number.isFinite(Date.parse(s.replace(' ','T')+'Z'));
 flags.state=date(r.created)&&date(r.updated)&&r.created===entry?.date_created&&r.updated===entry?.date_updated&&entry?.['1']==='ordinary'&&entry?.['2']==='2026-03-20'&&entry?.['4']==='2026-03-23'&&(entry?.payment_date==null||entry.payment_date==='');
 flags.mail=Array.isArray(mail)&&mail.length===1&&keys(mail[0],['mail_attempts'])&&mail[0].mail_attempts===0;
 flags.http=http===true&&roots?.root===1&&roots?.wrapper===1&&roots?.native===0;
 if(!flags.http||!Buffer.isBuffer(body)||body.length>4*1024*1024||!id(r.output_bytes)||r.output_bytes>4096||!Number.isSafeInteger(r.marker_offset)||r.marker_offset<0||r.marker_offset>=r.output_bytes||!hash(r.output_sha256))return flags;
 const marker=Buffer.from(`id='gform_confirmation_wrapper_${r.form_id}'`);
 const at=body.indexOf(marker),start=at-r.marker_offset;
 flags.bytes=at>=0&&body.indexOf(marker,at+1)===-1&&start>=0&&start+r.output_bytes<=body.length&&sha(body.subarray(start,start+r.output_bytes))===r.output_sha256;
 return flags;
}
function readRows(file){
 if(!fs.existsSync(file))return [];
 const st=fs.lstatSync(file);
 if(!st.isFile()||st.size>16384||(st.mode&0o077)!==0)throw Error('PGR12_NATURAL_RECEIPT_FILE');
 const text=fs.readFileSync(file,'utf8');
 if(!text.endsWith('\n'))throw Error('PGR12_NATURAL_RECEIPT_INCOMPLETE');
 return text.trimEnd().split('\n').map(l=>JSON.parse(l));
}
export async function naturalRichDiagnostic({browser,fixture,runtime,directory,bodyHash,visibleConsumer,dateParts}) {
 const result={stage:'START',get_without_receipt:false,one_new_entry:false,stored_unchanged:false,visible_expected:false,reject_wrong_identity:false,reject_changed_response:false,checks:{receipt:false,identity:false,state:false,mail:false,http:false,bytes:false}};
 result.hook_count=0;result.mail_count=0;result.hook_status='MISSING';result.hook_checks=null;
 const read=()=>readRows(path.join(directory,'receipt.jsonl'));
 const mail=()=>readRows(path.join(directory,'mail.jsonl'));
 let page;
 try {
  const id=fixture.id,pageId=fixture.pages.ordinary.id,url=new URL(fixture.pages.ordinary.url);
  if(url.origin!=='http://127.0.0.1:8080')throw Error('PGR12_NATURAL_ORIGIN');
  const before=runtime('read',id),entries=runtime('entries',id);
  if(!before.notification_inactive||before.record_ids.default!=='pgr12default'||sha(before.default)!==bodyHash||entries.length!==0||read().length!==0||mail().length!==0)throw Error('PGR12_NATURAL_BASELINE');
  result.stage='GET';
  page=await browser.newPage({viewport:{width:1280,height:900}});
  page.setDefaultTimeout(15000);
  const loaded=await page.goto(url.href,{waitUntil:'load'});
  result.get_without_receipt=loaded?.ok()===true&&await page.locator('#gform_'+id).count()===1&&read().length===0&&mail().length===0&&runtime('entries',id).length===0;
  if(!result.get_without_receipt)return result;
  result.stage='SUBMIT';
  await page.locator('#input_'+id+'_1').fill('ordinary');
  await page.locator('#input_'+id+'_2').fill('03/20/2026');
  await page.locator('#input_'+id+'_4').fill('03/23/2026');
  const [response]=await Promise.all([page.waitForNavigation({waitUntil:'load',timeout:30000}),page.locator('#gform_submit_button_'+id).click()]);
  const body=await response?.body(),request=response?.request();
  const target=new URL(page.url()),received=response&&new URL(response.url());
  const http=response?.status()===200&&request?.method()==='POST'&&request?.isNavigationRequest()===true&&request.frame()===page.mainFrame()&&request.redirectedFrom()===null&&received?.origin===url.origin&&received?.pathname===url.pathname&&received?.search===url.search&&target.origin===url.origin;
  const roots={root:await page.locator('#gform_confirmation_message_'+id).count(),wrapper:await page.locator('#gform_confirmation_wrapper_'+id).count(),native:await page.locator('#gform_'+id).count()};
  result.stage='READBACK';
  const afterEntries=runtime('entries',id),entry=afterEntries[0],after=runtime('read',id);
  result.one_new_entry=afterEntries.length===1;
  if(result.one_new_entry&&Number.isSafeInteger(Number(entry?.id))&&Number(entry.id)>0)result.entry_id=Number(entry.id);
  result.stored_unchanged=JSON.stringify(before)===JSON.stringify(after);
  const rows=read(),mailRows=mail();
  result.hook_count=rows.length;result.mail_count=mailRows.length;
  result.hook_status=rows.length===0?'MISSING':rows.length!==1?'MULTIPLE':['OBSERVED','REJECTED'].includes(rows[0]?.status)?rows[0].status:'INVALID';
  if(rows.length===1&&keys(rows[0]?.checks,checkNames)&&checkNames.every(k=>typeof rows[0].checks[k]==='boolean'))result.hook_checks=rows[0].checks;
  const args={rows,mail:mailRows,entry,expected:{formId:id,pageId,bodyHash},body,http,roots};
  result.checks=assessNaturalReceipt(args);
  result.stage='REJECTION_CONTROLS';
  result.reject_wrong_identity=result.checks.identity&&!assessNaturalReceipt({...args,expected:{...args.expected,pageId:pageId+1}}).identity;
  if(Buffer.isBuffer(body)) {
   const changed=Buffer.from(body);const marker=Buffer.from(`id='gform_confirmation_wrapper_${id}'`);const at=changed.indexOf(marker);
   if(at>=0){changed[at]^=1;result.reject_changed_response=result.checks.bytes&&!assessNaturalReceipt({...args,body:changed}).bytes;}
  }
  if(result.checks.state&&roots.root===1){
   result.stage='DISPLAY';
   const value=dateParts(Date.parse(entry.date_created.replace(' ','T')+'Z'))[0];
   const visible=await visibleConsumer(page,'default',id,value);
   result.visible_expected=visible?.status==='OBSERVED'&&visible.text==='LEFT '+value+'\u00a0RIGHT\n\nTAIL-default'&&typeof visible.visible_text==='string'&&visible.visible_text.replace(/\s+/gu,' ').trim()==='LEFT '+value+' RIGHT TAIL-default'&&visible.chars?.length>0&&visible.chars.every(c=>c.visible===true&&c.rect?.[3]>0);
  }
  result.stage='COMPLETE';
 } catch { /* fixed stage indicates the failed boundary; no raw diagnostics */ }
 finally { if(page)await page.close(); }
 return result;
}
