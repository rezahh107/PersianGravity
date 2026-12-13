// A diagnostic discriminator, NOT the complete B+ oracle or a publication gate.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { bindNaturalRequest, bindingCodes, requestGaps } from './g011-natural-request.mjs';
import { evaluateEquivalence, equivalenceGap, liveConfirmationWitness, runEquivalenceBrowserControls } from './g011-natural-equivalence.mjs';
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
 flags.bytes=classifyBytes(r,body,flags.http)==='EXACT_MATCH';
 return flags;
}
// Preserve the original byte predicate; only make its false branches observable.
// Return fixed codes, never HTML, hashes, offsets, identifiers or raw exceptions.
function classifyBytes(r,body,http) {
 if(!http)return 'HTTP_NOT_PROVEN';
 if(!Buffer.isBuffer(body)||body.length>4*1024*1024)return 'BODY_INVALID';
 if(!id(r.output_bytes)||r.output_bytes>4096||!Number.isSafeInteger(r.marker_offset)||r.marker_offset<0||r.marker_offset>=r.output_bytes||!hash(r.output_sha256))return 'RECEIPT_METADATA_INVALID';
 const marker=Buffer.from(`id='gform_confirmation_wrapper_${r.form_id}'`);
 const at=body.indexOf(marker),start=at-r.marker_offset;
 if(at<0){
  const alternate=Buffer.from(`id="gform_confirmation_wrapper_${r.form_id}"`);
  return body.indexOf(alternate)>=0?'MARKER_MISSING_DOUBLE_QUOTED_PRESENT':'MARKER_MISSING';
 }
 if(body.indexOf(marker,at+1)!==-1)return 'MARKER_MULTIPLE';
 if(start<0)return 'WINDOW_START_INVALID';
 if(start+r.output_bytes>body.length)return 'WINDOW_END_INVALID';
 return sha(body.subarray(start,start+r.output_bytes))===r.output_sha256?'EXACT_MATCH':'HASH_MISMATCH';
}
export function diagnoseNaturalBytes(args) {
 const flags=assessNaturalReceipt(args);
 if(!flags.receipt)return {reason:'RECEIPT_NOT_PROVEN',marker_control:'BLOCKED_BY_BASELINE',content_control:'BLOCKED_BY_BASELINE'};
 const r=args.rows[0],body=args.body;
 const result={reason:classifyBytes(r,body,flags.http),marker_control:'BLOCKED_BY_BASELINE',content_control:'BLOCKED_BY_BASELINE'};
 if(!flags.bytes)return result;
 const marker=Buffer.from(`id='gform_confirmation_wrapper_${r.form_id}'`);
 const at=body.indexOf(marker),start=at-r.marker_offset,end=start+r.output_bytes;
 const changed=Buffer.from(body);changed[at]^=1;
 result.marker_control=assessNaturalReceipt({...args,body:changed}).bytes?'FAIL':'PASS';
 // Mutate one byte of the known synthetic confirmation text, not its markup.
 // The sentinel must be unique within the exact matched byte window.
 const sentinel=Buffer.from('TAIL-default');
 const index=body.indexOf(sentinel,at+marker.length);
 if(index<at+marker.length||index+sentinel.length>end){result.content_control='NOT_APPLICABLE';return result;}
 const next=body.indexOf(sentinel,index+1);
 if(next>=0&&next+sentinel.length<=end){result.content_control='NOT_APPLICABLE';return result;}
 const changedContent=Buffer.from(body);changedContent[index]^=1;
 if(changedContent.indexOf(marker)!==at||changedContent.indexOf(marker,at+1)!==-1){result.content_control='NOT_APPLICABLE';return result;}
 const reason=classifyBytes(r,changedContent,flags.http);
 result.content_control=reason==='HASH_MISMATCH'&&!assessNaturalReceipt({...args,body:changedContent}).bytes?'PASS':'FAIL';
 return result;
}
// Fixed allowlist for a proposed diagnostic-only projection. No report data
// other than these enumerated strings can cross this boundary.
export function projectNaturalByteDiagnostic(value,checks,markerRejected) {
 const invalid={reason:'NOT_RECORDED_OR_INVALID',marker_control:'NOT_RUN',content_control:'NOT_RUN'};
 const reasons=['RECEIPT_NOT_PROVEN','HTTP_NOT_PROVEN','BODY_INVALID','RECEIPT_METADATA_INVALID','MARKER_MISSING','MARKER_MISSING_DOUBLE_QUOTED_PRESENT','MARKER_MULTIPLE','WINDOW_START_INVALID','WINDOW_END_INVALID','HASH_MISMATCH','EXACT_MATCH'];
 if(!keys(value,['reason','marker_control','content_control'])||!reasons.includes(value.reason))return invalid;
 const {reason,marker_control,content_control}=value;
 if((reason==='EXACT_MATCH')!==(checks?.bytes===true))return invalid;
 if((reason==='RECEIPT_NOT_PROVEN')!==(checks?.receipt!==true))return invalid;
 if(checks?.receipt===true&&(reason==='HTTP_NOT_PROVEN')!==(checks?.http!==true))return invalid;
 if(reason==='EXACT_MATCH'){
  if(marker_control!==(markerRejected===true?'PASS':'FAIL')||!['PASS','FAIL','NOT_APPLICABLE'].includes(content_control))return invalid;
 }else if(marker_control!=='BLOCKED_BY_BASELINE'||content_control!=='BLOCKED_BY_BASELINE'||markerRejected===true)return invalid;
 return {reason,marker_control,content_control};
}
// Stage localization is diagnostic only. Receipt and original byte predicate stay independent.
export const stages = Object.freeze(['SHORTCODE_RETURN', 'CONTENT_RETURN', 'HTTP_RESPONSE']);
const stageReasons = new Set(['EXACT_MATCH','HASH_MISMATCH','MARKER_NOT_UNIQUE','WINDOW_INVALID','INVALID']);
const stageGaps = new Set(['NOT_RUN','REQUEST_NOT_PROVEN','RECEIPT_NOT_PROVEN','STAGE_COUNT_INVALID','STAGE_ORDER_INVALID','STAGE_ATTRIBUTION_INVALID','STAGE_OBSERVATION_INVALID','STAGE_RECORD_INVALID','BASELINE_OR_CLEANUP_NOT_PROVEN','PROJECTION_INVALID',...requestGaps]);
export function compareSnapshot(r, body) {
 if(!id(r?.form_id)||!id(r.output_bytes)||r.output_bytes>4096||!Number.isSafeInteger(r.marker_offset)||r.marker_offset<0||r.marker_offset>=r.output_bytes||!hash(r.output_sha256)||!Buffer.isBuffer(body)||body.length>4*1024*1024)return 'INVALID';
 const marker=Buffer.from(`id='gform_confirmation_wrapper_${r.form_id}'`);
 const at=body.indexOf(marker);
 if(at<0||body.indexOf(marker,at+1)!==-1)return 'MARKER_NOT_UNIQUE';
 const start=at-r.marker_offset;
 if(start<0||start+r.output_bytes>body.length)return 'WINDOW_INVALID';
 return sha(body.subarray(start,start+r.output_bytes))===r.output_sha256?'EXACT_MATCH':'HASH_MISMATCH';
}
export function locateFirstObservedDivergence(observations) {
 if(!Array.isArray(observations)||observations.length!==stages.length||observations.some((o,i)=>!keys(o,['attributed','reason','stage'])||o.stage!==stages[i]||o.attributed!==true||!stageReasons.has(o.reason)||o.reason==='INVALID'))return {status:'NOT_PROVEN',first:'NOT_PROVEN',final:'NOT_PROVEN'};
 const final=observations.at(-1).reason,first=observations.find(o=>o.reason!=='EXACT_MATCH');
 if(!first)return {status:'ALL_OBSERVED_EXACT',first:'NONE',final};
 return {status:first.reason==='HASH_MISMATCH'?'FIRST_OBSERVED_NONEXACT':'FIRST_OBSERVED_BOUNDARY_UNRESOLVED',first:first.stage,final};
}
const contextCodes=['NOT_PROVEN','VERIFIED','INVALID'];
export function stageGap(gap='NOT_RUN',binding='NOT_PROVEN',context='NOT_PROVEN') {
 if(!stageGaps.has(gap)||!bindingCodes.includes(binding)||!contextCodes.includes(context)){gap='PROJECTION_INVALID';binding='NOT_PROVEN';context='NOT_PROVEN';}
 return {status:'NOT_PROVEN',first:'NOT_PROVEN',final:'NOT_PROVEN',attribution:'NOT_PROVEN',validity:'NOT_PROVEN',gap,binding,context,observations:[]};
}
export function localizeNaturalStages({stageRows,receipt,body,requestRows,posted,contentType,requestCount,requestMatched,stageBaseline,checks}={}) {
 if(stageBaseline!==true||requestCount!==1||requestMatched!==true)return stageGap('REQUEST_NOT_PROVEN');
 if(!receipt||!['receipt','identity','state','mail','http'].every(k=>checks?.[k]===true)||!id(receipt.form_id)||!id(receipt.page_id)||!id(receipt.entry_id)||receipt.record_id!=='pgr12default')return stageGap('RECEIPT_NOT_PROVEN');
 const proof=bindNaturalRequest({requestRows,posted,contentType});
 if(!Array.isArray(stageRows)||stageRows.length!==3)return stageGap(proof.gap==='NONE'?'STAGE_COUNT_INVALID':proof.gap,proof.binding);
 const anchor=stageRows[0],expected=['CONFIRMATION_RECEIPT',...stages.slice(0,2)];
 const shape=['stage','sequence','request_token','request_sha256','form_id','page_id','record_id','entry_id','attributed','context_valid','reason'];
 if(stageRows.some((o,i)=>!keys(o,shape)||o.stage!==expected[i]||o.sequence!==i+1||typeof o.context_valid!=='boolean'||typeof o.attributed!=='boolean'))return stageGap('STAGE_ORDER_INVALID');
 const context=stageRows.every(o=>o.context_valid===true)?'VERIFIED':'INVALID';
 const gap=g=>stageGap(g,proof.binding,context);
 if(proof.gap!=='NONE')return gap(proof.gap);
 if(context!=='VERIFIED')return gap('STAGE_CONTEXT_INVALID');
 if(stageRows.some(o=>o.request_token!==proof.request.token||o.request_sha256!==proof.request.raw_sha256))return gap('STAGE_REQUEST_IDENTITY_INVALID');
 if(stageRows.some(o=>o.form_id!==receipt.form_id||o.page_id!==receipt.page_id||o.record_id!==receipt.record_id||o.entry_id!==receipt.entry_id||o.attributed!==true))return gap('STAGE_ATTRIBUTION_INVALID');
 if(anchor.reason!=='EXACT_MATCH'||stageRows.some(o=>!stageReasons.has(o.reason)||o.reason==='INVALID'))return gap('STAGE_OBSERVATION_INVALID');
 const observations=stageRows.slice(1).map(o=>({stage:o.stage,attributed:true,reason:o.reason}));
 observations.push({stage:'HTTP_RESPONSE',attributed:true,reason:compareSnapshot(receipt,body)});
 const located=locateFirstObservedDivergence(observations);
 if(located.status==='NOT_PROVEN')return gap('STAGE_OBSERVATION_INVALID');
 return {...located,attribution:'VERIFIED',validity:'VALID',gap:'NONE',binding:proof.binding,context,observations};
}
export function projectStageDiagnostic(value,byteDiagnostic,admitted) {
 if(!admitted)return stageGap('BASELINE_OR_CLEANUP_NOT_PROVEN');
 if(!keys(value,['status','first','final','attribution','validity','gap','binding','context','observations'])||!bindingCodes.includes(value.binding)||!contextCodes.includes(value.context))return stageGap('PROJECTION_INVALID');
 if(value.status==='NOT_PROVEN'){
  const safe=stageGap(value.gap,value.binding,value.context);
  return value.first===safe.first&&value.final===safe.final&&value.attribution===safe.attribution&&value.validity===safe.validity&&value.gap===safe.gap&&Array.isArray(value.observations)&&value.observations.length===0?safe:stageGap('PROJECTION_INVALID');
 }
 const located=locateFirstObservedDivergence(value.observations);
 const finalMap={EXACT_MATCH:'EXACT_MATCH',HASH_MISMATCH:'HASH_MISMATCH',MARKER_MISSING:'MARKER_NOT_UNIQUE',MARKER_MISSING_DOUBLE_QUOTED_PRESENT:'MARKER_NOT_UNIQUE',MARKER_MULTIPLE:'MARKER_NOT_UNIQUE',WINDOW_START_INVALID:'WINDOW_INVALID',WINDOW_END_INVALID:'WINDOW_INVALID'};
 if(located.status==='NOT_PROVEN'||value.status!==located.status||value.first!==located.first||value.final!==located.final||value.attribution!=='VERIFIED'||value.validity!=='VALID'||value.gap!=='NONE'||value.binding==='NOT_PROVEN'||value.context!=='VERIFIED'||finalMap[byteDiagnostic?.reason]!==located.final)return stageGap('PROJECTION_INVALID');
 return {...located,attribution:'VERIFIED',validity:'VALID',gap:'NONE',binding:value.binding,context:value.context,observations:value.observations.map(o=>({stage:o.stage,attributed:true,reason:o.reason}))};
}
function readRows(file,maxBytes=16384){
 if(!fs.existsSync(file))return [];
 const st=fs.lstatSync(file);
 if(!st.isFile()||st.size>maxBytes||(st.mode&0o077)!==0)throw Error('PGR12_NATURAL_RECEIPT_FILE');
 const text=fs.readFileSync(file,'utf8');
 if(!text.endsWith('\n'))throw Error('PGR12_NATURAL_RECEIPT_INCOMPLETE');
 return text.trimEnd().split('\n').map(l=>JSON.parse(l));
}
export async function naturalRichDiagnostic({browser,fixture,runtime,directory,bodyHash,visibleConsumer,dateParts}) {
 const result={stage:'START',get_without_receipt:false,one_new_entry:false,stored_unchanged:false,visible_expected:false,reject_wrong_identity:false,reject_changed_response:false,checks:{receipt:false,identity:false,state:false,mail:false,http:false,bytes:false}};
 result.hook_count=0;result.mail_count=0;result.hook_status='MISSING';result.hook_checks=null;
 const read=()=>readRows(path.join(directory,'receipt.jsonl'));
 const mail=()=>readRows(path.join(directory,'mail.jsonl'));
 const stageRows=()=>readRows(path.join(directory,'stages.jsonl'));
 const requestRows=()=>readRows(path.join(directory,'requests.jsonl'));
 const representationRows=()=>readRows(path.join(directory,'representations.jsonl'),100000);
 result.stage_diagnostic=stageGap();
 result.equivalence=equivalenceGap();result.equivalence_controls='NOT_RUN';
 let representationBaseline=false,equivalenceValue=null,live=null;
 let stageBaseline=false,postCount=0,postRequest=null,requestObservationValid=true;
 let page;
 try {
  const id=fixture.id,pageId=fixture.pages.ordinary.id,url=new URL(fixture.pages.ordinary.url);
  if(url.origin!=='http://127.0.0.1:8080')throw Error('PGR12_NATURAL_ORIGIN');
  const before=runtime('read',id),entries=runtime('entries',id);
  if(!before.notification_inactive||before.record_ids.default!=='pgr12default'||sha(before.default)!==bodyHash||entries.length!==0||read().length!==0||mail().length!==0)throw Error('PGR12_NATURAL_BASELINE');
  try { stageBaseline=stageRows().length===0&&requestRows().length===0; } catch { stageBaseline=false; }
  try { representationBaseline=representationRows().length===0; } catch { representationBaseline=false; }
  try { result.equivalence_controls=await runEquivalenceBrowserControls(browser)?'PASS':'FAIL'; } catch { result.equivalence_controls='FAIL'; }
  result.stage='GET';
  page=await browser.newPage({viewport:{width:1280,height:900}});
  page.context().on('request',req=>{
   try { if(req.method()!=='POST')return;
    postCount++;if(postCount===1)postRequest=req;
   } catch { requestObservationValid=false; }
  });
  page.setDefaultTimeout(15000);
  const loaded=await page.goto(url.href,{waitUntil:'load'});
  result.get_without_receipt=loaded?.ok()===true&&await page.locator('#gform_'+id).count()===1&&read().length===0&&mail().length===0&&runtime('entries',id).length===0;
  try { stageBaseline=stageBaseline&&stageRows().length===0&&requestRows().length===0; } catch { stageBaseline=false; }
  try { representationBaseline=representationBaseline&&representationRows().length===0; } catch { representationBaseline=false; }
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
  result.byte_diagnostic=diagnoseNaturalBytes(args);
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
   equivalenceValue=value;
   try {
    if(Buffer.isBuffer(body)&&body.length<=4*1024*1024&&Buffer.from(body.toString('utf8'),'utf8').equals(body))live=await page.evaluate(liveConfirmationWitness,{id,value,httpBody:body.toString('utf8')});
   } catch { live=null; }
   result.visible_expected=visible?.status==='OBSERVED'&&visible.text==='LEFT '+value+'\u00a0RIGHT\n\nTAIL-default'&&typeof visible.visible_text==='string'&&visible.visible_text.replace(/\s+/gu,' ').trim()==='LEFT '+value+' RIGHT TAIL-default'&&visible.chars?.length>0&&visible.chars.every(c=>c.visible===true&&c.rect?.[3]>0);
  }
  try {
   const posted=request?.postDataBuffer();
   const contentType=await request?.headerValue('content-type');
   await page.close();page=null;
   const stageRecords=stageRows(),receipt=rows.length===1?rows[0]:null;
   result.stage_diagnostic=localizeNaturalStages({stageRows:stageRecords,receipt,body,requestRows:requestRows(),posted,contentType,requestCount:postCount,requestMatched:requestObservationValid&&request===postRequest,stageBaseline,checks:result.checks});
   try {
    result.equivalence=result.equivalence_controls!=='PASS'?equivalenceGap('CONTROL_NOT_PROVEN'):!representationBaseline?equivalenceGap('PRIVATE_OBSERVATION_INVALID'):evaluateEquivalence({rows:representationRows(),stageRows:stageRecords,receipt,stageDiagnostic:result.stage_diagnostic,body,live,id,value:equivalenceValue,compareSnapshot});
   } catch { result.equivalence=equivalenceGap('PRIVATE_OBSERVATION_INVALID'); }
  } catch { result.stage_diagnostic=stageGap('STAGE_RECORD_INVALID'); }
  result.stage='COMPLETE';
 } catch { /* fixed stage indicates the failed boundary; no raw diagnostics */ }
 finally { if(page)await page.close(); }
 return result;
}
