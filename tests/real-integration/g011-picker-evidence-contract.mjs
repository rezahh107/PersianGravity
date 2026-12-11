import { createHash } from 'node:crypto';
// Independent required observations for the approved G-011 Addendum + D10.
// The producer's declared case list and status cannot define sufficiency.
const kinds=['notification','default','conditional'];
const labels=['تاریخ و ساعت ثبت','تاریخ ثبت','ساعت ثبت','تاریخ و ساعت آخرین ویرایش','تاریخ آخرین ویرایش','ساعت آخرین ویرایش','تاریخ و ساعت پرداخت','تاریخ پرداخت','ساعت پرداخت','تاریخ و ساعت فعلی','تاریخ امروز','ساعت فعلی','تاریخ جلالی فیلد «Visit» (شناسه 2)','تاریخ جلالی فیلد «Visit» (شناسه 4)'];
const suffixes=['created','created_date','created_time','updated','updated_date','updated_time','payment','payment_date','payment_time','today','today_date','today_time','field_2','field_4'];
const tokens=suffixes.map(s=>`{pgr_jdate_${s}}`);
const native='{Probe name:1}';
const fixed=['۱۴۰۵/۰۱/۰۱، ۰۱:۰۰','۱۴۰۵/۰۱/۰۱','۰۱:۰۰','۱۴۰۵/۰۱/۰۲، ۱۲:۳۰','۱۴۰۵/۰۱/۰۲','۱۲:۳۰','۱۴۰۵/۰۱/۰۳، ۱۳:۴۵','۱۴۰۵/۰۱/۰۳','۱۳:۴۵'];
const locales={'english-site-persian-admin':'en_US/fa_IR','english-site-english-admin':'en_US/en_US','persian-site-english-admin':'fa_IR/en_US'};
const records={notification:'pgr12notify',default:'pgr12default',conditional:'pgr12conditional'};
const pairs=labels.map((l,i)=>[l,tokens[i]]);
export const requiredObservations=[...kinds.flatMap(k=>[
 ...['disabled-native','inventory','native-order','visual-save','visual-reopen','rtl','visual-render','visual-native','keyboard-text-native','keyboard-text-jalali','keyboard-text-affected','keyboard-visual-native','keyboard-visual-jalali','text-setup'].map(p=>`${p}-${k}`),
 ...Array.from({length:14},(_,i)=>`select-${k}-${i}`),
 ...['native-final-insertion','text-save','text-reopen','saved-render'].map(p=>`${p}-${k}`)
]),'other-native-notification','other-native-default','other-form-notification','other-form-default','label-probe-notification','label-probe-default','form-switch-back','confirmation-type-default','confirmation-type-conditional',
 ...Object.keys(locales).flatMap(s=>[`locale-setup-${s}`,`${s}-notification`,`${s}-default`]),'submit-ordinary-ordinary','submit-ordinary-special','submit-ajax-special'];
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const id=x=>Number.isSafeInteger(Number(x))&&Number(x)>0;
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const marker=k=>`PGR12_${k.toUpperCase()}`;
const full=(k,v)=>`${marker(k)}|${v.join('|')}|END`;
const body=k=>full(k,[...tokens,native]);
const richOK=(k,value,style,projection)=>{
 const first='LEFT '+value+' RIGHT',last='TAIL-'+k;
 return ['n','b','i','x'].includes(style)&&eq(projection?.paragraphs,[first,last])&&projection?.text===first+last&&eq(projection?.invalid,[])&&
 Array.isArray(projection?.styles)&&projection.styles.length===2&&projection.styles[0]?.length===first.length&&
 projection.styles[0].slice(0,5)==='bbbbb'&&projection.styles[0].slice(5,5+value.length)===style.repeat(value.length)&&
 projection.styles[0].slice(5+value.length)==='iiiiii'&&projection.styles[1]==='n'.repeat(last.length);
};
// Independent expected representations derived from the fixed synthetic
// fixture and the authentic pinned native bold-token serialization, not from
// either observed consumer's output. Each stage has its own oracle.
const digest=s=>createHash('sha256').update(s,'utf8').digest('hex');
const expectedStage=(k,token)=>({
 editor:`<p><strong>LEFT ${token}</strong><em>&nbsp;RIGHT</em></p><p>TAIL-${k}</p>`,
 stored:`<strong>LEFT ${token}</strong><em>\u00a0RIGHT</em>\r\n\r\nTAIL-${k}`,
 text:`<strong>LEFT ${token}</strong><em>\u00a0RIGHT</em>\n\nTAIL-${k}`
});
const rawOK=(b,w)=>b?.status==='OBSERVED'&&b.text_safe===true&&b.synthetic_html===w&&b.sha256===digest(w)&&b.bytes===Buffer.byteLength(w,'utf8');
const tokenFor=which=>which==='native'?native:tokens[0];
const resultFor=(k,which)=>which==='native'?(k==='conditional'?'special':'ordinary'):fixed[0];
const traceIdentity=(t,k,which,formId,style)=>t?.editor===k&&t.form_id===formId&&t.record_id===records[k]&&t.which===which&&t.token===tokenFor(which)&&t.style===style&&style==='b'&&t.module===(which==='jalali');
export function checkVisualStorage(t,k,which,formId,style){
 const value=tokenFor(which),w=expectedStage(k,value),s=t?.stored,q=t?.requests;
 return traceIdentity(t,k,which,formId,style)&&t.request_scope==='OWNED_MESSAGE_FORM'&&t.post_count===1&&Array.isArray(q)&&q.length===1&&q[0].status==='OBSERVED'&&q[0].exact_action===true&&q[0].navigation_request===true&&q[0].response_status===200&&t.navigation?.status==='OBSERVED'&&t.navigation.http_status===200&&
 rawOK(t.editor_dom,w.editor)&&richOK(k,value,style,t.editor_dom.projection)&&rawOK(q[0].body,w.stored)&&s?.identity===true&&s.form_id===formId&&s.record_id===records[k]&&rawOK(s.body,w.stored);
}
export function checkVisualReopen(t,k,which,formId,style){
 const value=tokenFor(which),w=expectedStage(k,value),o=t?.reopen;
 return checkVisualStorage(t,k,which,formId,style)&&o?.identity===true&&o.stored_sha256===digest(w.stored)&&rawOK(o.text,w.text)&&rawOK(o.visual,w.editor)&&richOK(k,value,style,o.visual.projection);
}
function semanticOK(p,k,value,formId){
 const first='LEFT '+value,last='TAIL-'+k;
 const expectedText=first+'\u00a0RIGHT\n\n'+last;
 return p?.status==='OBSERVED'&&p.text===expectedText&&p.styles==='b'.repeat(first.length)+'i'.repeat(6)+'n'.repeat(2+last.length)&&eq(p.invalid,[])&&
 eq(p.tags,k==='notification'?['STRONG','EM','BR','BR']:['STRONG','EM'])&&Array.isArray(p.head)&&p.head.every(t=>['META','TITLE'].includes(t))&&
 Array.isArray(p.breaks)&&(k==='notification'?p.breaks.length===2&&p.breaks.every(x=>Number.isInteger(x)&&x>=first.length+6&&x<=first.length+8):p.breaks.length===0)&&
 p.root===(k==='notification'?'notification-body':'gform_confirmation_message_'+formId)&&p.wrapper===(k==='notification'?null:'gform_confirmation_wrapper_'+formId)&&(k==='notification'||p.head.length===0);
}
function consumerCallOK(c,k,which,formId,entryId,inputHash,outputHash){
 return c?.consumer===(k==='notification'?'GFAPI::send_notification':'GFFormDisplay::handle_confirmation')&&c.form_id===formId&&c.record_id===records[k]&&c.entry_id===entryId&&
 c.input_sha256===inputHash&&c.output_sha256===outputHash&&hash(c.settings_sha256)&&c.disable_autoformat===(k==='notification'?null:true)&&c.aborted===(k==='notification'?1:0)&&c.mail_attempts===0&&c.locale==='fa_IR'&&c.timezone==='Asia/Tehran'&&c.module===(which==='jalali');
}
function displayOK(d,k,which,formId,entryId,inputHash,outputHash,settingsHash,pageId,value,mode){
 const proof=d?.proof,p=d?.visible,first='LEFT '+value,tail='TAIL-'+k,text=first+'\u00a0RIGHT\n\n'+tail;
 if(!consumerCallOK(proof,k,which,formId,entryId,inputHash,outputHash)||proof.settings_sha256!==settingsHash||proof.page_id!==pageId||proof.mode!==mode||proof.theme!=='wu008-runtime'||proof.unchanged!==true||d.http_status!==200||d.page_id!==pageId||d.status!=='OBSERVED'||d.marker_count!==1||d.root_count!==1||d.wrapper_count!==1)return false;
 if(p?.status!=='OBSERVED'||p.text!==text||typeof p.visible_text!=='string'||p.visible_text.replace(/\s+/gu,' ').trim()!==first+' RIGHT '+tail||!eq(p.invalid,[])||p.root!=='gform_confirmation_message_'+formId||p.wrapper!=='gform_confirmation_wrapper_'+formId||!eq(p.viewport,[1280,900])||typeof p.whitespace!=='string'||!['rtl','ltr'].includes(p.direction)||!Array.isArray(p.box)||p.box.length!==4||!p.box.every(Number.isFinite)||p.box[2]<=0||p.box[3]<=0||typeof p.different_line!=='boolean'||!Number.isInteger(p.style_sheets?.total)||p.style_sheets.total<0||!Number.isInteger(p.style_sheets.gravity_forms)||p.style_sheets.gravity_forms<0||p.style_sheets.gravity_forms>p.style_sheets.total)return false;
 const expectedChars=Array.from(text,(c,i)=>({c,i})).filter(x=>x.c!=='\n'&&x.c!=='\r');
 if(!Array.isArray(p.chars)||p.chars.length!==expectedChars.length)return false;
 if(!p.chars.every((c,i)=>{
  const x=expectedChars[i],style=x.i<first.length?'b':x.i<first.length+6?'i':'n';
  return c?.offset===x.i&&c.style===style&&c.visible===true&&Array.isArray(c.rect)&&c.rect.length===4&&c.rect.every(Number.isFinite)&&c.rect[3]>0&&(/\s/u.test(x.c)||c.rect[2]>0&&c.rect[0]>=0&&c.rect[1]>=0&&c.rect[0]+c.rect[2]<=p.viewport[0]+1&&c.rect[1]+c.rect[3]<=p.viewport[1]+1&&c.rect[0]>=p.box[0]-1&&c.rect[0]+c.rect[2]<=p.box[0]+p.box[2]+1);
 }))return false;
 const a=p.chars[0],b=p.chars.find(c=>c.offset===first.length+8);
 return !!b&&p.different_line===(Math.abs(b.rect[1]-a.rect[1])>Math.max(a.rect[3],b.rect[3])/2);
}
export function checkVisualConsumerBody(t,k,which,formId,style){
 if(!checkVisualReopen(t,k,which,formId,style))return false;
 const r=t.render,saved=t.stored.body.sha256,w=expectedStage(k,tokenFor(which)),value=resultFor(k,which),a=r?.actual,m=r?.manual;
 if(!(r?.form_id===formId&&r.record_id===records[k]&&id(r.entry_id)&&r.saved_sha256===saved&&r.locale==='fa_IR'&&r.timezone==='Asia/Tehran'&&r.aborted===(k==='notification'?1:0)&&r.unchanged===true&&r.manual_input===w.stored&&
  a?.status==='OBSERVED'&&m?.status==='OBSERVED'&&hash(a.sha256)&&a.sha256===m.sha256&&Number.isInteger(a.bytes)&&a.bytes>0&&a.bytes===m.bytes&&
  semanticOK(a.semantic,k,value,formId)&&semanticOK(m.semantic,k,value,formId)&&eq(a.semantic,m.semantic)&&
  consumerCallOK(r.actual_consumer,k,which,formId,r.entry_id,saved,a.sha256)&&consumerCallOK(r.manual_consumer,k,which,formId,r.entry_id,digest(w.stored),m.sha256)&&r.actual_consumer.settings_sha256===r.manual_consumer.settings_sha256))return false;
 return true;
}
export function checkVisualConsumer(t,k,which,formId,style,pageId){
 if(!checkVisualConsumerBody(t,k,which,formId,style))return false;
 const r=t.render,saved=t.stored.body.sha256,w=expectedStage(k,tokenFor(which)),value=resultFor(k,which),a=r.actual,m=r.manual;
 if(k==='notification')return r.display===null;
 const d=r.display;
 return id(pageId)&&displayOK(d?.actual,k,which,formId,r.entry_id,saved,a.sha256,r.actual_consumer.settings_sha256,pageId,value,'actual')&&displayOK(d?.manual,k,which,formId,r.entry_id,digest(w.stored),m.sha256,r.manual_consumer.settings_sha256,pageId,value,'manual')&&eq(d.actual.visible,d.manual.visible);
}
function visualTraceOK(t,k,which,formId,style,pageId){
 return t?.status==='OBSERVED'&&checkVisualConsumer(t,k,which,formId,style,pageId);
}
const selectionOK=(s,start,end)=>s?.start===start&&s?.end===end;
const nativeText='LEFT '+native+' RIGHT';
const exactNames=a=>Array.isArray(a)&&a.length===requiredObservations.length&&new Set(a).size===a.length&&requiredObservations.every(n=>a.includes(n));
const validCatalog=a=>Array.isArray(a)&&a.length>0&&a.every(x=>x&&typeof x.value==='string'&&typeof x.label==='string'&&typeof x.group==='string')&&a.some(x=>x.value===native);
function dateParts(t){const p=Object.fromEntries(new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',calendar:'persian',numberingSystem:'arabext',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));const d=`${p.year}/${p.month}/${p.day}`,h=`${p.hour}:${p.minute}`;return [`${d}، ${h}`,d,h];}
function clockOK(values,window){if(!Array.isArray(window)||window.length!==2||!window.every(Number.isSafeInteger)||window[0]>window[1]||window[1]-window[0]>120000)return false;const c=[];for(let t=Math.floor(window[0]/60000)*60000;t<=window[1];t+=60000)c.push(dateParts(t));return values.every((v,i)=>c.some(x=>x[i]===v));}
function outputOK(k,actual,text,first,window,name){return Array.isArray(actual)&&actual.length===15&&eq(actual.slice(0,9),first)&&clockOK(actual.slice(9,12),window)&&eq(actual.slice(12),['۱۴۰۴/۱۲/۲۹','۱۴۰۵/۰۱/۰۳',name])&&text===full(k,actual);}
function keyboardOK(c,k,mode,which){
 const idx=which==='affected'?1:0,token=which==='native'?native:tokens[idx],label=which==='native'?'Probe name':labels[idx],start={text:'LEFT xx RIGHT',start:5,end:7},caret=5+token.length;
 const identity=x=>x&&['document','editor-frame'].includes(x.owner)&&typeof x.tag==='string'&&Number.isInteger(x.ordinal)&&typeof x.id==='string';
 const eventOK=x=>x?.key==='type-search'?eq(x.observed_keys,[]):Array.isArray(x?.observed_keys)&&x.observed_keys.some(e=>e.trusted===true&&['document','editor-frame'].includes(e.owner)&&typeof e.key==='string'&&e.key.toLowerCase()===x.key.split('+').at(-1).toLowerCase());
 const focusOK=x=>x.focus==='editor'?x.identity.owner===(mode==='visual'?'editor-frame':'document')&&x.identity.tag===(mode==='visual'?'BODY':'TEXTAREA'):['trigger','option'].includes(x.focus)?x.identity.owner==='document'&&x.identity.tag==='BUTTON':x.focus==='search'?x.identity.owner==='document'&&x.identity.tag==='INPUT':x.focus==='other';
 const trace=a=>Array.isArray(a)&&a.length>0&&a.every(x=>x&&typeof x.key==='string'&&identity(x.identity)&&focusOK(x)&&eventOK(x));
 const routes=c?.phase?.exploration;
 return c?.mode===mode&&c?.which===which&&c.module===(which!=='native')&&c.native_only===(which==='native')&&eq(c.cancel_start,start)&&eq(c.select_start,start)&&eq(c.cancel_after,start)&&c.cancel_edit?.text==='LEFT ! RIGHT'&&selectionOK(c.cancel_edit,6,6)&&
 c.search_value===label&&c.option_token===token&&c.option_label===label&&eq(c.select_after,{text:'LEFT '+token+' RIGHT',start:caret,end:caret})&&c.select_edit?.text==='LEFT '+token+'! RIGHT'&&selectionOK(c.select_edit,caret+1,caret+1)&&
 c.before_enter?.focus==='option'&&identity(c.before_enter.identity)&&eq(c.before_enter.selection,start)&&identity(c.after_enter?.identity)&&typeof c.after_enter.menu_visible==='boolean'&&c.menu_closed===true&&
 ['editor','trigger','search','option','other'].includes(c.cancel_immediate_focus)&&['editor','trigger','search','option','other'].includes(c.select_immediate_focus)&&
 Array.isArray(routes)&&routes.filter(x=>x?.reached===true).length===2&&routes.every(x=>Array.isArray(x.route)&&x.route.length===2&&trace(x.trace)&&typeof x.reached==='boolean'&&(!x.reached||x.trace.at(-1).focus==='trigger'))&&
 trace(c.phase?.cancel)&&trace(c.phase?.select)&&c.phase.cancel.some(x=>x.focus==='trigger')&&c.phase.cancel.some(x=>x.focus==='search')&&c.phase.cancel.some(x=>x.key==='Escape')&&c.phase.select.some(x=>x.focus==='trigger')&&c.phase.select.some(x=>x.focus==='option')&&c.phase.select.some(x=>x.key==='type-search')&&c.phase.select.some(x=>x.key==='Enter')&&c.phase.cancel.at(-1).focus==='editor'&&c.phase.select.at(-1).focus==='editor';
}
export function checkCleanup(r){
 const required=['browser-close','observer-absent','owned-resources-and-state','fresh-state-readback'];
 const checks=r?.cleanup_checks;
 const inner=r?.fixture_cleanup;
 const valid=a=>Array.isArray(a)&&a.length>0&&new Set(a.map(c=>c?.name)).size===a.length&&a.every(c=>typeof c?.name==='string'&&c.status==='PASS');
 const names=new Set(Array.isArray(inner)?inner.map(c=>c?.name):[]);
 const known=[r?.form_id,r?.other_form_id].filter(id).every(i=>names.has('form-'+i)&&names.has('entries-discover-'+i)&&names.has('entries-empty-'+i))&&[r?.page_ids?.ordinary,r?.page_ids?.ajax].filter(id).every(i=>names.has('page-'+i))&&(Array.isArray(r?.cases)?r.cases:[]).filter(c=>id(c?.entry_id)).every(c=>names.has('entry-'+c.entry_id));
 const traceKnown=(Array.isArray(r?.visual_roundtrips)?r.visual_roundtrips:[]).filter(t=>id(t?.render?.entry_id)).every(t=>names.has('entry-'+t.render.entry_id));
 return known&&traceKnown&& r?.cleanup==='PASS'&&valid(checks)&&checks.length===required.length&&required.every(n=>checks.some(c=>c.name===n))&&valid(inner)&&['discover-forms','discover-pages','pages-absent','forms-absent','baseline-identity','restore-site','restore-user','restore-module'].every(n=>inner.some(c=>c.name===n))&&r.baseline_state?.effective_locale==='fa_IR'&&r.baseline_state?.module===true&&eq(r.baseline_state,r.restored_state);
}
export function checkQualification(r,head,producerExit,runId,runAttempt){
 const issues=[];const req=(ok,code)=>{if(!ok)issues.push(code);};
 const cases=Array.isArray(r?.cases)?r.cases:[];const by=new Map(cases.map(c=>[c?.name,c]));
 req(r?.head===head&&r?.gf==='3.1.1.1'&&r?.run_id===runId&&r?.run_attempt===runAttempt&&typeof r?.chromium==='string'&&r.chromium.length>0,'RUN_IDENTITY');
 req(r?.status==='PASS'&&producerExit===0,'PRODUCER_STATUS_OR_EXIT');
 req(checkCleanup(r),'CLEANUP_STATUS');
 req(exactNames(r?.required_cases)&&exactNames(cases.map(c=>c?.name)),'INDEPENDENT_COVERAGE');
 req(cases.every(c=>c?.status==='PASS'&&typeof c.operation==='string'&&c.operation.length>0),'CASE_STATUS_OR_PHASE');
 req(id(r?.form_id)&&id(r?.other_form_id)&&r.form_id!==r.other_form_id&&id(r?.page_ids?.ordinary)&&id(r?.page_ids?.ajax)&&r.page_ids.ordinary!==r.page_ids.ajax,'FIXTURE_IDENTITY');
 const formRecord=(c,k)=>c?.editor===k&&c?.form_id===r.form_id&&c?.record_id===records[k];
 const traces=Array.isArray(r?.visual_roundtrips)?r.visual_roundtrips:[];
 req(traces.length===6&&new Set(traces.map(t=>t?.editor+':'+t?.which)).size===6,'VISUAL_TRACE_COVERAGE');
 const seenEntries=[];
 const entry=c=>{if(id(c?.entry_id))seenEntries.push(Number(c.entry_id));else req(false,'ENTRY_IDENTITY');};
 for(const k of kinds){
  const disabled=by.get('disabled-native-'+k),inv=by.get('inventory-'+k),order=by.get('native-order-'+k),rtl=by.get('rtl-'+k);
  req(disabled?.editor===k&&disabled.actual_text===nativeText&&validCatalog(disabled.native_catalog),'DISABLED_NATIVE:'+k);
  req(inv?.editor===k&&inv.form_id===r.form_id&&inv.group==='تاریخ‌های جلالی'&&eq(inv.options,pairs)&&validCatalog(inv.native_catalog),'INVENTORY:'+k);
  req(order?.editor===k&&validCatalog(order.before)&&eq(order.before,disabled?.native_catalog)&&eq(order.after,inv?.native_catalog)&&eq(order.before,order.after),'NATIVE_CATALOG:'+k);
  req(rtl?.editor===k&&rtl.rtl?.group_direction==='rtl'&&eq(rtl.rtl?.labels?.map(x=>x.text),['تاریخ‌های جلالی',...labels])&&rtl.rtl.labels.every(x=>x.direction==='rtl'&&x.clipped===false&&x.width>0&&x.height>0&&x.font_size>0),'RTL:'+k);
  const n=by.get('visual-native-'+k),v=by.get('visual-save-'+k),vr=by.get('visual-reopen-'+k),vc=by.get('visual-render-'+k),style=n?.style;
  req(formRecord(n,k)&&n.module===false&&n.token===native&&richOK(k,'xx','n',n.before)&&selectionOK(n.selection,5,7)&&richOK(k,native,style,n.after)&&selectionOK(n.caret,5+native.length,5+native.length),'NATIVE_VISUAL_CONTROL:'+k);
  const nt=traces.find(t=>t?.editor===k&&t.which==='native'),jt=traces.find(t=>t?.editor===k&&t.which==='jalali');
  req(checkVisualConsumerBody(nt,k,'native',r.form_id,style),'NATIVE_VISUAL_CONSUMER_BODY:'+k);
  req(checkVisualConsumerBody(jt,k,'jalali',r.form_id,style),'JALALI_VISUAL_CONSUMER_BODY:'+k);
  req(visualTraceOK(nt,k,'native',r.form_id,style,r.page_ids?.ordinary),'NATIVE_VISUAL_ROUNDTRIP:'+k);
  req(visualTraceOK(jt,k,'jalali',r.form_id,style,r.page_ids?.ordinary)&&jt?.stored?.body?.sha256===v?.saved_sha256&&jt?.render?.entry_id===vc?.entry_id,'JALALI_VISUAL_ROUNDTRIP:'+k);
  entry(nt?.render);
  req(formRecord(v,k)&&hash(v.saved_sha256)&&v.style===style&&richOK(k,'xx','n',v.before)&&selectionOK(v.selection,5,7)&&richOK(k,tokens[0],style,v.after)&&selectionOK(v.caret,5+tokens[0].length,5+tokens[0].length)&&checkVisualStorage(jt,k,'jalali',r.form_id,style)&&v.saved_sha256===jt.stored.body.sha256&&v.saved===expectedStage(k,tokens[0]).stored&&eq(v.stored,jt.stored.body),'VISUAL_SAVE:'+k);
  req(formRecord(vr,k)&&hash(vr.saved_sha256)&&vr.saved_sha256===v?.saved_sha256&&checkVisualReopen(jt,k,'jalali',r.form_id,style)&&eq(vr.text,jt.reopen.text)&&richOK(k,tokens[0],style,vr.reopenedVisual)&&eq(vr.reopenedVisual,jt.reopen.visual.projection),'VISUAL_REOPEN:'+k);
  req(formRecord(vc,k)&&hash(vc.saved_sha256)&&vc.saved_sha256===vr?.saved_sha256&&checkVisualConsumer(jt,k,'jalali',r.form_id,style,r.page_ids?.ordinary)&&eq(vc.actual,jt.render.actual.semantic)&&eq(vc.manual,jt.render.manual.semantic)&&vc.stored_unchanged===true&&vc.aborted===(k==='notification'?1:0),'VISUAL_CONSUMPTION:'+k);entry(vc);
  for(const [mode,which] of [['text','native'],['text','jalali'],['text','affected'],['visual','native'],['visual','jalali']]){const c=by.get(`keyboard-${mode}-${which}-${k}`);req(formRecord(c,k)&&keyboardOK(c,k,mode,which),'KEYBOARD:'+mode+':'+which+':'+k);}
  let before=full(k,Array(15).fill('xx'));
  const setup=by.get('text-setup-'+k);req(formRecord(setup,k)&&setup.actual_text===before,'TEXT_SETUP:'+k);
  for(let i=0;i<14;i++){const c=by.get(`select-${k}-${i}`),start=before.indexOf('xx'),want=before.slice(0,start)+tokens[i]+before.slice(start+2);req(c?.editor===k&&c.mode==='JOINED'&&c.label===labels[i]&&c.token===tokens[i]&&c.before===before&&c.start===start&&c.actual_text===want&&c.actual_matches===true,'SELECTION:'+k+':'+i);before=want;}
  const final=by.get('native-final-insertion-'+k),saved=by.get('text-save-'+k),reopen=by.get('text-reopen-'+k),render=by.get('saved-render-'+k);
  req(formRecord(final,k)&&final.actual_text===body(k),'NATIVE_FINAL:'+k);
  req(formRecord(saved,k)&&saved.saved===body(k)&&hash(saved.saved_sha256),'TEXT_SAVE:'+k);
  req(formRecord(reopen,k)&&reopen.saved===body(k)&&hash(reopen.saved_sha256)&&reopen.saved_sha256===saved?.saved_sha256,'TEXT_REOPEN:'+k);
  req(formRecord(render,k)&&hash(render.saved_sha256)&&render.saved_sha256===reopen?.saved_sha256&&render.stored_unchanged===true&&render.aborted===(k==='notification'?1:0)&&render.manual_invalid==='Invalid={pgr_jdate_updated}|Date={pgr_jdate_field_2}|Missing=[]','TEXT_RENDER_IDENTITY:'+k);
  req(outputOK(k,render?.actual,render?.full_actual,fixed,render?.clock,k==='conditional'?'special':'ordinary')&&outputOK(k,render?.manual,render?.full_manual,fixed,render?.clock,k==='conditional'?'special':'ordinary'),'FULL_RENDER:'+k);entry(render);
 }
 const fields=r?.other_fields;
 const fixtureLabels=['Other visit','مسیر A\\B','مسیر AB','زمان / تاریخ',`R&D "Q" 'A'`,'C\\\\D','<b>Literal</b>'];
 const validFields=Array.isArray(fields)&&eq(fields.map(f=>f.id),[7,8,9,10,11,12,13])&&fields.every((f,i)=>f.label===fixtureLabels[i]||(f.id===13&&f.label==='Literal'));
 req(validFields,'PERSISTED_LABEL_IDENTITY');
 const logical=fixtureLabels.map((v,i)=>i===6?'Literal':v);
 const other=[...pairs.slice(0,12),...logical.map((label,i)=>[`تاریخ جلالی فیلد «${label}» (شناسه ${i+7})`,`{pgr_jdate_field_${i+7}}`])];
 // Decode only the expected literal slash-pair transport representation.
 const decoded=values=>Array.isArray(values)?values.map(x=>Array.isArray(x)&&typeof x[0]==='string'?[x[0].replace(/\\\\/g,'\\'),x[1]]:null):null;
 const transport=other.map(([label,token])=>[label.split('\\').join('\\\\'),token]);
 for(const k of ['notification','default']){
  const c=by.get('other-form-'+k),l=by.get('label-probe-'+k),n=by.get('other-native-'+k);
  req(n?.editor===k&&n.form_id===r.other_form_id&&validCatalog(n.native_catalog),'OTHER_NATIVE_CONTROL:'+k);
  req(c?.editor===k&&c.form_id===r.other_form_id&&eq(c.fields,fields)&&eq(c.options,other)&&eq(c.catalog,transport)&&eq(decoded(c.catalog),other)&&eq(c.logical_catalog,other)&&validCatalog(c.native_catalog)&&eq(c.native_catalog,n?.native_catalog)&&[7,8,9,10,11,12,13].every(i=>c.native_catalog.some(x=>x.value.endsWith(':'+i+'}'))),'OTHER_CATALOG:'+k);
  const witnesses=l?.witnesses;
  req(l?.editor===k&&l.form_id===r.other_form_id&&eq(l.fields,fields)&&eq(l.readback,fields)&&Array.isArray(witnesses)&&witnesses.length===logical.length&&other.slice(12).every(([label,token],i)=>{
    const w=witnesses[i],sibling=i===1?'{pgr_jdate_field_9}':i===2?'{pgr_jdate_field_8}':null;
    return w?.status==='PASS'&&w.label===label&&w.token===token&&w.display===label&&w.search===logical[i]&&w.actual==='LEFT '+token+' RIGHT'&&w.menu_closed===true&&w.negative_hidden===true&&w.negative!==token&&other.some(([l,t])=>t===w.negative&&!l.toLowerCase().includes(logical[i].toLowerCase()))&&(!sibling||w.negative===sibling);
  }),'LABEL_SEARCH:'+k);
 }
 req(by.get('form-switch-back')?.form_id===r?.form_id&&eq(by.get('form-switch-back')?.options,pairs),'FORM_SWITCH');
 for(const k of ['default','conditional']){const c=by.get('confirmation-type-'+k);req(c?.editor===k&&c.stored_unchanged===true&&eq(c.types,['message','page','redirect','message']),'CONFIRMATION_TYPE:'+k);}
 for(const [s,loc] of Object.entries(locales)){const c=by.get('locale-setup-'+s),[site,user]=loc.split('/');req(c?.site===site&&c.user===user&&c.observed?.site===site&&c.observed?.user===user,'LOCALE_SETUP:'+s);for(const k of ['notification','default']){const w=by.get(s+'-'+k);req(w?.editor===k&&w.locales===loc&&w.actual_text===nativeText&&eq(w.options,site==='fa_IR'?pairs:[]),'LOCALE_EDITOR:'+s+':'+k);}}
 for(const [name,k,student] of [['submit-ordinary-ordinary','default','ordinary'],['submit-ordinary-special','conditional','special'],['submit-ajax-special','conditional','special']]){const c=by.get(name),e=c?.persisted;let first=[];const valid=e&&Number(e.id)===Number(c.entry_id)&&Number(e.form_id)===r.form_id&&e['1']===student&&e['2']==='2026-03-20'&&e['4']==='2026-03-23'&&(e.payment_date==null||e.payment_date==='')&&[e.date_created,e.date_updated].every(x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(x)&&Number.isFinite(Date.parse(x.replace(' ','T')+'Z')));if(valid)first=[...dateParts(Date.parse(e.date_created.replace(' ','T')+'Z')),...dateParts(Date.parse(e.date_updated.replace(' ','T')+'Z')),'','',''];req(formRecord(c,k)&&hash(c.saved_sha256)&&c.saved_sha256===by.get('text-reopen-'+k)?.saved_sha256&&valid&&outputOK(k,c.actual,c.full_actual,first,c.clock,student),'SUBMISSION:'+name);entry(c);}
 req(new Set(seenEntries).size===seenEntries.length&&seenEntries.length===12,'DISTINCT_ENTRIES');
 const clean=new Set((r?.fixture_cleanup??[]).filter(c=>c.status==='PASS').map(c=>c.name));
 req([r?.form_id,r?.other_form_id].every(i=>clean.has('form-'+i)&&clean.has('entries-discover-'+i)&&clean.has('entries-empty-'+i))&&[r?.page_ids?.ordinary,r?.page_ids?.ajax].every(i=>clean.has('page-'+i))&&seenEntries.every(i=>clean.has('entry-'+i)),'CLEANUP_RESOURCE_READBACK');
 return {status:issues.length?'NOT_PROVEN':'PASS',issues};
}
