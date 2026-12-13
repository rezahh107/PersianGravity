// PGR-12 candidate: real host picker -> native save -> independent GFAPI readback -> native consumption.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { keyboardPicker, richProjection, expectedRich, visualSelection, focusIdentity, boundedSaveBody, messagePostValue, consumerProjection, visibleConsumer } from './g011-picker-observations.mjs';
import { checkVisualStorage, checkVisualReopen, checkVisualConsumer } from './g011-picker-evidence-contract.mjs';
import { naturalRichDiagnostic } from './g011-natural-receipt.mjs';
import { execFileSync } from 'node:child_process';
// Admission-only entrypoint: no host, browser, evidence, or qualification side effects.
const naturalOnly=process.env.PGR12_NATURAL_DIAGNOSTIC==='1';
if(naturalOnly&&(process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.GITHUB_REF!=='refs/heads/test/pgr12-natural-equivalence-20261213')){
  console.error('PGR12_NATURAL_EVENT');
  process.exit(1);
}
if(process.argv.length===3&&process.argv[2]==='--natural-guard-preflight'){
  console.log('PGR12_NATURAL_GUARD_PASS');
  process.exit(0);
}
const { chromium } = await import('playwright');

const wp = process.env.WU008_WP_PATH;
const cli = process.env.WU008_WP_CLI;
const artifact = process.env.WU008_ARTIFACT_DIR;
const head = process.env.WU008_PGR_SHA;
const manifest = JSON.parse(fs.readFileSync(process.env.WU008_MANIFEST_PATH, 'utf8'));
if (wp !== '/tmp/wu008-wordpress' || !cli || !artifact || !head ||
    manifest.persiangravity_source_commit !== head || manifest.versions?.gravityforms !== '3.1.1.1') {
  throw Error('PGR12_HOST');
}
const out = path.join(artifact, 'g011-native-picker.json');
const report = { head, gf: manifest.versions.gravityforms, run_id:process.env.GITHUB_RUN_ID ?? null, run_attempt:process.env.GITHUB_RUN_ATTEMPT ?? null, cases: [], visual_roundtrips: [], cleanup: 'NOT_RUN', status: 'NOT_PROVEN' };
const check = (condition, reason) => { if (!condition) throw Error(reason); };
const productCheck = (condition, reason) => { if (!condition) {const e=Error(reason);e.productObservation=true;throw e;} };
const wpcli = (args, env = {}) => execFileSync('php', [cli, '--path=' + wp, ...args], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000, env: { ...process.env, ...env }
}).trim();
const php = code => wpcli(['eval', code]);
const fixtureToken = randomUUID().replaceAll('-', '');
let sharedBaseline;
const runtime = (mode, id = 0, kind = '', variant = '') => JSON.parse(wpcli(['eval-file', path.resolve('tests/real-integration/g011-picker-runtime.php')], {
  PGR12_MODE: mode, PGR12_FORM_ID: String(id), PGR12_RECORD_KIND: kind,
  PGR12_FIXTURE_TOKEN: fixtureToken, PGR12_BASELINE: JSON.stringify(sharedBaseline ?? null), PGR12_RENDER_VARIANT: variant
}));
const editor = '_gform_setting_message';
const group = 'تاریخ‌های جلالی';
// Independent, fixed label/token mapping; do not read this from production.
const system = [
  ['تاریخ و ساعت ثبت','{pgr_jdate_created}'], ['تاریخ ثبت','{pgr_jdate_created_date}'], ['ساعت ثبت','{pgr_jdate_created_time}'],
  ['تاریخ و ساعت آخرین ویرایش','{pgr_jdate_updated}'], ['تاریخ آخرین ویرایش','{pgr_jdate_updated_date}'], ['ساعت آخرین ویرایش','{pgr_jdate_updated_time}'],
  ['تاریخ و ساعت پرداخت','{pgr_jdate_payment}'], ['تاریخ پرداخت','{pgr_jdate_payment_date}'], ['ساعت پرداخت','{pgr_jdate_payment_time}'],
  ['تاریخ و ساعت فعلی','{pgr_jdate_today}'], ['تاریخ امروز','{pgr_jdate_today_date}'], ['ساعت فعلی','{pgr_jdate_today_time}']
];
const expected = [...system, ['تاریخ جلالی فیلد «Visit» (شناسه 2)','{pgr_jdate_field_2}'], ['تاریخ جلالی فیلد «Visit» (شناسه 4)','{pgr_jdate_field_4}']];
let other;
let otherFields;
const otherFixture=[{id:7,label:'Other visit'},{id:8,label:'مسیر A\\B'},{id:9,label:'مسیر AB'},
  {id:10,label:'زمان / تاریخ'},{id:11,label:`R&D "Q" 'A'`},{id:12,label:'C\\\\D'},{id:13,label:'<b>Literal</b>'}];
const otherLogical=otherFixture.map(f=>({...f,label:f.id===13?'Literal':f.label}));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Independently specified logical display values, distinct from encoded catalog.
const otherPairs=()=>[...system,...otherLogical.map(f=>['تاریخ جلالی فیلد «'+f.label+'» (شناسه '+f.id+')','{pgr_jdate_field_'+f.id+'}'])];
const decodeCatalog=entries=>entries.map(([label,token])=>[label.replace(/\\\\/g,'\\'),token]);
const records = ['notification', 'default', 'conditional'];
const localeScenarios = [
  {name:'english-site-persian-admin',site:'en_US',user:'fa_IR',locale:'en_US/fa_IR',options:[]},
  {name:'english-site-english-admin',site:'en_US',user:'en_US',locale:'en_US/en_US',options:[]},
  {name:'persian-site-english-admin',site:'fa_IR',user:'en_US',locale:'fa_IR/en_US',options:expected}
];
const submissionScenarios = [{mode:'ordinary',name:'ordinary',kind:'default'},{mode:'ordinary',name:'special',kind:'conditional'},{mode:'ajax',name:'special',kind:'conditional'}];
const requiredCases = [
  ...records.flatMap(kind => [
    'disabled-native-'+kind,'inventory-'+kind,'native-order-'+kind,'visual-save-'+kind,'visual-reopen-'+kind,
    'rtl-'+kind,'visual-render-'+kind,'visual-native-'+kind,'keyboard-text-native-'+kind,'keyboard-text-jalali-'+kind,'keyboard-text-affected-'+kind,
    'keyboard-visual-native-'+kind,'keyboard-visual-jalali-'+kind,'text-setup-'+kind,...expected.map((_,i)=>'select-'+kind+'-'+i),
    'native-final-insertion-'+kind,'text-save-'+kind,'text-reopen-'+kind,'saved-render-'+kind
  ]),
  'other-native-notification','other-native-default','other-form-notification','other-form-default','label-probe-notification','label-probe-default','form-switch-back',
  'confirmation-type-default','confirmation-type-conditional',
  ...localeScenarios.flatMap(s=>['locale-setup-'+s.name,s.name+'-notification',s.name+'-default']),
  ...submissionScenarios.map(s=>'submit-'+s.mode+'-'+s.name)
];
report.required_cases = requiredCases;
const native = '{Probe name:1}';
const tokens = expected.map(x => x[1]).concat(native);
const marker = kind => 'PGR12_' + kind.toUpperCase();
const body = kind => marker(kind) + '|' + tokens.join('|') + '|END';
const plain = async (page, html) => page.evaluate(s => new DOMParser().parseFromString(s,'text/html').body.textContent.trim(), html);
let fixture, browser, page, context, stage = 'SETUP', failure = false;
let operation = 'SETUP', detail = {};
const outcomes = new Map();
const observer = path.join(wp,'wp-content/mu-plugins/pgr12-picker-locale-observer-'+fixtureToken+'.php');
let observerInstalled = false;
let naturalDirectory;
const record = (name, evidence = {}) => report.cases.push({ name, status: 'PASS', operation, ...evidence });
const contentHash = value => createHash('sha256').update(value, 'utf8').digest('hex');
const recordId = kind => ({notification:'pgr12notify',default:'pgr12default',conditional:'pgr12conditional'})[kind];
// Do not echo arbitrary Playwright messages, DOM, URLs, credentials or raw CLI output.
// Record fixed operation names and bounded synthetic control observations instead.
const reason = error => {
  if (/^[A-Z0-9_]+$/.test(error.message)) return error.message;
  if (error.name === 'TimeoutError') return 'TIMEOUT';
  if (/strict mode violation/i.test(error.message)) return 'AMBIGUOUS_LOCATOR';
  if (typeof error.status === 'number') return 'CLI_FAILURE';
  return 'BROWSER_OR_FIXTURE_FAILURE';
};
const attempt = async (name, action, dependencies = []) => {
  if (outcomes.has(name)) throw Error('DUPLICATE_CASE');
  stage = name;
  operation = 'START';
  detail = {};
  const missing = dependencies.filter(key => outcomes.get(key) !== 'PASS');
  if (missing.length) {
    outcomes.set(name,'BLOCKED');
    report.cases.push({name,status:'BLOCKED',dependencies:missing});
    failure = true;
    return false;
  }
  try {
    const evidence = await action();
    outcomes.set(name,'PASS');
    record(name,evidence || {});
    return true;
  } catch (error) {
    const code = reason(error);
    // A harness/identity/setup error is not an observed product defect.
    const status = error.productObservation === true ? 'FAIL' : 'NOT_PROVEN';
    const category = error.productObservation === true ? 'OBSERVED_PREDICATE_MISMATCH' : code === 'TIMEOUT' || code === 'AMBIGUOUS_LOCATOR' ? 'OBSERVATION_INCOMPLETE' : 'HARNESS_OR_CONTRACT_UNRESOLVED';
    outcomes.set(name,status);
    report.cases.push({name,status,operation,category,reason:code,...detail});
    failure = true;
    return false;
  }
};
const setModule = enabled => php('PGR_Module_Registry::set_enabled("jalali_presentation",' + (enabled ? 'true' : 'false') + ');');
const setSite = value => value && value !== 'en_US'
  ? wpcli(['option','update','WPLANG',value])
  : (php('echo false === get_option("WPLANG",false) ? "absent" : "present";') === 'absent'
      ? '' : wpcli(['option','delete','WPLANG']));
const setUser = value => wpcli(['user','meta','update',String(fixture.admin),'locale',value || '']);
const selectText = async (textarea, start, end) => textarea.evaluate((el, bounds) => { el.focus(); el.setSelectionRange(bounds[0],bounds[1]); }, [start,end]);
const selector = 'button[data-value]';
const nativeCatalog = async dropdown => dropdown.locator(selector).evaluateAll(els => els.filter(e=>!e.getAttribute('data-value').startsWith('{pgr_jdate_')).map(e=>({value:e.getAttribute('data-value'),label:e.innerText.trim(),group:e.closest('li.gform-dropdown__group')?.querySelector('.gform-dropdown__group-text')?.innerText.trim() ?? ''})));
async function open(kind, id = fixture.id) {
  const url = new URL('admin.php', manifest.admin_url);
  url.search = new URLSearchParams({ page:'gf_edit_forms',view:'settings',subview:kind === 'notification' ? 'notification' : 'confirmation',
    id:String(id), ...(kind === 'notification' ? {nid:'pgr12notify'} : {cid:kind === 'default' ? 'pgr12default' : 'pgr12conditional'}) }).toString();
  const response = await page.goto(url.href,{waitUntil:'domcontentloaded'});
  check(response?.ok() && new URL(page.url()).searchParams.get('id') === String(id), 'EDITOR_IDENTITY');
  const textarea = page.locator('#' + editor);
  const dropdown = page.locator('[data-js-input-id="' + editor + '"]');
  await dropdown.waitFor({state:'attached'});
  check(await dropdown.count() === 1,'EDITOR_DROPDOWN_IDENTITY');
  await page.locator('#' + editor + '-html').click();
  await textarea.waitFor({state:'visible'});
  const trigger = dropdown.locator('button[id^="mt-dropdown--trigger-"]');
  const locales = await page.locator('meta[name="pgr12-effective-locales"]').getAttribute('content');
  check(typeof locales === 'string' && /^[a-zA-Z_]+\/[a-zA-Z_]+$/.test(locales),'ADMIN_LOCALE_OBSERVATION');
  return {textarea,dropdown,trigger,locales};
}
async function inventory(ui, list) {
  operation = 'INVENTORY_OPEN';
  await ui.trigger.click();
  const menu = ui.dropdown;
  await menu.locator('input[id^="gform-dropdown-mt-search-"]').waitFor({state:'visible'});
  if (list.length) {
    await menu.getByText(group,{exact:true}).waitFor({state:'visible'});
    const actual = await menu.locator(selector).evaluateAll(els => els.filter(e => e.getAttribute('data-value').startsWith('{pgr_jdate_')).map(e => [e.innerText.trim(),e.getAttribute('data-value')]));
    detail.actual_options=actual;detail.native_catalog=await nativeCatalog(menu);
    productCheck(JSON.stringify(actual) === JSON.stringify(list),'INVENTORY_LABEL_TOKEN_ORDER');
    // Playwright evaluates has relative to each candidate group, not the
    // document. A dropdown-scoped inner locator cannot match its own ancestor.
    const owned = menu.locator('li.gform-dropdown__group').filter({
      has: page.locator('span.gform-dropdown__group-text').filter({hasText:/^تاریخ‌های جلالی$/})
    });
    check(await owned.count() === 1,'GROUP_IDENTITY');
    const ownedItems = await owned.locator(selector).evaluateAll(els => els.map(e => [e.innerText.trim(),e.getAttribute('data-value')]));
    check(JSON.stringify(ownedItems) === JSON.stringify(list),'GROUP_MEMBERSHIP');
    check(await owned.locator('span.gform-dropdown__group-text').isVisible(),'GROUP_LABEL_VISIBLE');
  } else {
    await menu.locator(selector).first().waitFor({state:'visible'});
    check(await menu.getByText(group,{exact:true}).count() === 0 && await menu.locator('button[data-value^="{pgr_jdate_"]').count() === 0,'INELIGIBLE_GROUP_LEAK');
  }
  const catalog = await nativeCatalog(menu);
  const values = catalog.map(x=>x.value);
  ui.nativeCatalog = catalog;
  await ui.trigger.click();
  await menu.locator('input[id^="gform-dropdown-mt-search-"]').waitFor({state:'hidden'});
  return values;
}
async function choose(ui,label,token,query=label,negativeToken=null) {
  operation = 'OPEN_PICKER';
  detail = {...detail,label,expected_token:token,query};
  await ui.trigger.click();
  const search = ui.dropdown.locator('input[id^="gform-dropdown-mt-search-"]');
  await search.waitFor({state:'visible'});
  operation = 'NATIVE_SEARCH';
  // GF 3.1.1.1 binds basic filtering to keyup, not the input event.
  // Fill the Persian query, then perform a genuine keyboard event.
  await search.fill(query);
  await search.press('End');
  const owned = ui.dropdown.locator('li.gform-dropdown__group').filter({
    has: page.locator('span.gform-dropdown__group-text').filter({hasText:/^تاریخ‌های جلالی$/})
  });
  const option = owned.getByRole('button',{name:label,exact:true});
  const candidates=other?.some(x=>x[1]===token)?other:expected;
  const absent = candidates.find(([otherLabel,otherToken]) => otherToken!==token && (negativeToken?otherToken===negativeToken:!otherLabel.toLowerCase().includes(query.toLowerCase())));
  check(absent,'SEARCH_NEGATIVE_IDENTITY');
  // Require actual native filtering, not just a visible matching option.
  if (absent) {
    const nonmatch = owned.locator('button[data-value="'+absent[1]+'"]');
    check(await nonmatch.count() === 1,'SEARCH_NEGATIVE_CONTROL_MISSING');
    await nonmatch.waitFor({state:'hidden'});
    detail.nonmatch_token=absent[1];detail.nonmatch_hidden=!(await nonmatch.isVisible());
  }
  detail.search_value=await search.inputValue();
  operation = 'SEARCH_OPTION_IDENTITY';
  detail.global_visible_label_count = await ui.dropdown.getByRole('button',{name:label,exact:true}).count();
  detail.group_visible_label_count = await option.count();
  check(detail.group_visible_label_count === 1,'SEARCH_LABEL_UNIQUENESS');
  await option.waitFor({state:'visible'});
  detail.actual_token = await option.getAttribute('data-value');
  detail.actual_label = (await option.innerText()).trim();
  check(detail.actual_token === token,'SEARCH_LABEL_TOKEN');
  check(detail.search_value===query&&detail.actual_label===label,'SEARCH_VISIBLE_LABEL');
  operation = 'POINTER_SELECT';
  await option.click();
  await search.waitFor({state:'hidden'});
  detail.menu_closed=true;
}
async function save(kind, expectedText, expectedRich = null) {
  operation = 'NATIVE_SAVE';
  const save = page.locator('#gform-settings-save');
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),save.click()]);
  operation = 'GFAPI_READBACK';
  const read = runtime('read',fixture.id);
  const actualText=expectedRich?(await richProjection(page,read[kind])).text:await plain(page,read[kind]);
  check(read.id === fixture.id && actualText === expectedText,'NATIVE_SAVE_READBACK');
  if(expectedRich)check(JSON.stringify(await richProjection(page,read[kind]))===JSON.stringify(expectedRich),'NATIVE_SAVE_RICH_READBACK');
  check(read.notification_inactive && read.confirmation_type === 'message' && read.conditional_type === 'message','FIXTURE_RECORD_PRESERVATION');
  check(read.conditional_logic?.rules?.[0]?.fieldId == 1 && read.conditional_logic?.rules?.[0]?.value === 'special','CONDITIONAL_LOGIC_PRESERVATION');
  check(read.record_ids[kind]===recordId(kind),'SAVED_RECORD_ID');
  return {editor:kind,form_id:fixture.id,record_id:read.record_ids[kind],saved:actualText,saved_sha256:contentHash(read[kind])};
}
// One actual native save for each control. Read back and consume the SAME
// owned record even when the old strict save predicate fails. The diagnostic
// observations cannot turn a failed qualification predicate into PASS.
async function observeConsumerDisplay(kind, which, entryId, value, mode) {
  const displayPage=await context.newPage();
  const evidence={status:'NOT_PROVEN',http_status:null,page_id:fixture.pages.ordinary.id,marker_count:null,root_count:null,wrapper_count:null,diagnostic_count:null,diagnostic:null};
  try{
    const target=new URL(fixture.pages.ordinary.url);
    check(target.origin===new URL(page.url()).origin,'DISPLAY_OWNED_ORIGIN');
    for(const [key,val] of Object.entries({pgr12_display:fixtureToken,pgr12_kind:kind,pgr12_which:which,pgr12_entry:String(entryId),pgr12_mode:mode}))target.searchParams.set(key,val);
    const response=await displayPage.goto(target.href,{waitUntil:'load'});
    evidence.http_status=response?.status()??null;
    check(evidence.http_status===200&&new URL(displayPage.url()).origin===target.origin,'DISPLAY_HTTP');
    // Compare response HTML with live DOM without persisting either document.
    try{
      evidence.response_counts=await displayPage.evaluate(({html,formId})=>{
        const doc=new DOMParser().parseFromString(html,'text/html');
        return {marker:doc.querySelectorAll('#pgr12-display-witness').length,root:doc.querySelectorAll('#gform_confirmation_message_'+formId).length,wrapper:doc.querySelectorAll('#gform_confirmation_wrapper_'+formId).length,native_form:doc.querySelectorAll('#gform_'+formId).length};
      },{html:await response.text(),formId:fixture.id});
    }catch{evidence.response_counts=null;}
    const marker=displayPage.locator('#pgr12-display-witness');
    const diagnostic=displayPage.locator('#pgr12-display-diagnostic');
    evidence.marker_count=await marker.count();
    evidence.root_count=await displayPage.locator('#gform_confirmation_message_'+fixture.id).count();
    evidence.wrapper_count=await displayPage.locator('#gform_confirmation_wrapper_'+fixture.id).count();
    evidence.diagnostic_count=await diagnostic.count();
    // Only admitted fixed enums and bounded integers; never persist a page dump
    // or an unexpected data attribute. Diagnostic evidence cannot make PASS.
    if(evidence.diagnostic_count===1){
      try{
        const d=JSON.parse(await diagnostic.getAttribute('data-trace'));
        const counts=['filter_calls','matched_calls','emitted','footer_calls','global_before','scoped_before','global_after','scoped_after'];
        if(d?.stage==='ADMITTED'&&d.kind===kind&&d.which===which&&d.mode===mode&&counts.every(k=>Number.isSafeInteger(d[k])&&d[k]>=0&&d[k]<=1000)){
          evidence.diagnostic={stage:d.stage,kind:d.kind,which:d.which,mode:d.mode,...Object.fromEntries(counts.map(k=>[k,d[k]]))};
        }
      }catch{/* A malformed diagnostic is not a substitute for the witness. */}
    }
    check(evidence.marker_count===1,'DISPLAY_PROOF_IDENTITY');
    check(evidence.root_count===1&&evidence.wrapper_count===1,'DISPLAY_WRAPPER_IDENTITY');
    const proof=JSON.parse(await marker.getAttribute('data-proof'));
    // Persist only the owned proof schema, never arbitrary attribute content.
    const strings={consumer:'GFFormDisplay::handle_confirmation',record_id:recordId(kind),locale:'fa_IR',timezone:'Asia/Tehran',mode,theme:'wu008-runtime'};
    const ints={form_id:fixture.id,entry_id:entryId,page_id:fixture.pages.ordinary.id,aborted:0,mail_attempts:0};
    const bools={disable_autoformat:true,module:which==='jalali',unchanged:true};
    const hashes=['input_sha256','output_sha256','settings_sha256'];
    check(proof&&Object.entries({...strings,...ints,...bools}).every(([k,v])=>proof[k]===v)&&hashes.every(k=>typeof proof[k]==='string'&&/^[a-f0-9]{64}$/.test(proof[k])),'DISPLAY_PROOF_SCHEMA');
    evidence.proof={...strings,...ints,...bools,...Object.fromEntries(hashes.map(k=>[k,proof[k]]))};
    evidence.visible=await visibleConsumer(displayPage,kind,fixture.id,value);
    evidence.status='OBSERVED';
  }catch(e){evidence.reason=reason(e);}
  finally{await displayPage.close();}
  return evidence;
}
async function visualRoundtrip(kind, ui, editable, token, style, which, diagnosticOnly=false) {
  const trace={editor:kind,form_id:fixture.id,record_id:recordId(kind),which,token,style,module:which==='jalali',status:'NOT_PROVEN',requests:[]};
  report.visual_roundtrips.push(trace);
  const snapshot=async value=>typeof value==='string'?{sha256:contentHash(value),bytes:Buffer.byteLength(value,'utf8'),...await boundedSaveBody(page,value,kind)}:{status:'UNAVAILABLE',reason:'BODY_NOT_STRING'};
  const observe=async(name,action)=>{try{trace[name]=await action();return true;}catch(e){trace[name]={status:'NOT_PROVEN',reason:reason(e)};return false;}};
  const validRead=read=>read?.id===fixture.id&&read.record_ids?.[kind]===recordId(kind)&&read.notification_inactive===true&&read.confirmation_type==='message'&&read.conditional_type==='message'&&read.conditional_logic?.rules?.[0]?.fieldId==1&&read.conditional_logic?.rules?.[0]?.value==='special';
  let read, reopened, rendered;
  operation='VISUAL_PRE_SAVE_OBSERVATION';
  await observe('previous_storage',async()=>{const before=runtime('read',fixture.id);check(validRead(before),'PRE_SAVE_RECORD_ID');return snapshot(before[kind]);});
  await observe('editor_dom',async()=>snapshot(await editable.innerHTML()));
  await observe('textarea',async()=>snapshot(await ui.textarea.inputValue()));
  let action={name:null,action:null},target=null;const current=new URL(page.url());
  try{action=await ui.textarea.evaluate(el=>({name:el.name,action:el.form?.action??null}));target=action.action?new URL(action.action,page.url()):null;}
  catch{trace.request_observation='FORM_ACTION_UNAVAILABLE';}
  trace.request_scope=target&&target.origin===current.origin&&['_gform_setting_message','message'].includes(action.name)?'OWNED_MESSAGE_FORM':'UNAVAILABLE';
  const observed=[];let postCount=0;
  // Observe normal request/response events, not intercept/modify the request.
  // Store only the exact message value temporarily in process memory.
  const onRequest=req=>{
    try{
      if(req.method()!=='POST'||req.frame()!==page.mainFrame())return;
      const url=new URL(req.url());
      if(url.origin!==current.origin||!target||target.origin!==current.origin||url.pathname!==target.pathname)return;
      postCount++;
      if(observed.length>=4)return;
      observed.push({req,response_status:null,navigation_request:req.isNavigationRequest(),exact_action:url.pathname===target.pathname&&url.search===target.search});
    }catch{ /* observation unavailable; never interfere with the save */ }
  };
  const onResponse=res=>{const item=observed.find(x=>x.req===res.request());if(item)item.response_status=res.status();};
  page.on('request',onRequest);page.on('response',onResponse);
  operation='NATIVE_SAVE';
  try{
    const response=await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#gform-settings-save').click()]);
    trace.navigation={status:response[0]?.ok()?'OBSERVED':'NOT_PROVEN',http_status:response[0]?.status()??null};
  }catch(e){trace.navigation={status:'NOT_PROVEN',reason:reason(e)};}
  finally{page.off('request',onRequest);page.off('response',onResponse);}
  trace.post_count=postCount;
  for(const item of observed){
    const identity={response_status:item.response_status,navigation_request:item.navigation_request,exact_action:item.exact_action};
    try{
      const {status,reason:why,value}=await messagePostValue(item.req.headers()['content-type'],item.req.postDataBuffer(),action.name);
      trace.requests.push({status,reason:why??null,...identity,body:status==='OBSERVED'?await snapshot(value):null});
    }catch(e){trace.requests.push({status:'NOT_PROVEN',reason:reason(e),...identity});}
  }
  operation='GFAPI_READBACK';
  await observe('stored',async()=>{
    read=runtime('read',fixture.id);check(validRead(read),'VISUAL_READ_RECORD_ID');
    return {identity:true,form_id:read.id,record_id:read.record_ids[kind],body:await snapshot(read[kind])};
  });
  if(validRead(read)&&typeof read[kind]==='string'){
    const hash=contentHash(read[kind]);
    operation='REOPEN_VISUAL_SAVE';
    await observe('reopen',async()=>{
      const textUI=await open(kind);const text=await snapshot(await textUI.textarea.inputValue());
      await page.locator('#'+editor+'-tmce').click();const body=page.frameLocator('#'+editor+'_ifr').locator('body');await body.waitFor({state:'visible'});
      const visual=await snapshot(await body.innerHTML()),after=runtime('read',fixture.id);
      reopened={text,visual,identity:validRead(after),stored_sha256:contentHash(after[kind])};
      return reopened;
    });
    // A diagnostic observes the first natural submission, without creating a fixed Entry.
    if(diagnosticOnly)return trace;
    operation='VISUAL_SAME_STATE_RENDER';
    await observe('render',async()=>{
      const before=runtime('read',fixture.id);check(validRead(before)&&contentHash(before[kind])===hash,'VISUAL_TRACE_SAME_STATE');
      const result=runtime('render',fixture.id,kind,(which==='native'?'native-rich:':'rich:')+style);
      const value=which==='native'?(kind==='conditional'?'special':'ordinary'):fixed[0];
      const consumer=async output=>({sha256:contentHash(output),bytes:Buffer.byteLength(output,'utf8'),status:'OBSERVED',semantic:await consumerProjection(page,output,kind,fixture.id,value)});
      rendered={form_id:result.form_id,record_id:result.record_id,entry_id:result.entry_id,saved_sha256:result.saved_sha256,
        locale:result.locale,timezone:result.timezone,aborted:result.aborted,unchanged:result.unchanged,
        actual_consumer:result.actual_consumer,manual_consumer:result.manual_consumer,manual_input:result.manual_input,
        actual:await consumer(result.output),manual:await consumer(result.manual_output),display:null};
      if(kind!=='notification'){
        rendered.display={};
        // Preserve each witness even if the other actual host observation fails.
        for(const mode of ['actual','manual']){
          try{rendered.display[mode]=await observeConsumerDisplay(kind,which,result.entry_id,value,mode);}
          catch(e){rendered.display[mode]={status:'NOT_PROVEN',reason:reason(e)};}
        }
      }
      const after=runtime('read',fixture.id);
      rendered.unchanged=rendered.unchanged===true&&validRead(after)&&contentHash(after[kind])===hash;
      return rendered;
    });
    trace.status=trace.navigation.status==='OBSERVED'&&trace.stored?.identity===true&&reopened?.identity===true&&reopened.stored_sha256===hash&&rendered?.form_id===fixture.id&&rendered.record_id===recordId(kind)&&rendered.saved_sha256===hash&&rendered.unchanged===true&&rendered.locale==='fa_IR'&&rendered.timezone==='Asia/Tehran'&&rendered.aborted===(kind==='notification'?1:0)?'OBSERVED':'NOT_PROVEN';
  }
  return trace;
}
const dateParts = (ms, dateOnly = false, zone = 'Asia/Tehran') => {
  const options = {timeZone:zone,calendar:'persian',numberingSystem:'arabext',year:'numeric',month:'2-digit',day:'2-digit'};
  if (!dateOnly) Object.assign(options,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const parts = Object.fromEntries(new Intl.DateTimeFormat('fa-IR',options).formatToParts(new Date(ms)).map(p=>[p.type,p.value]));
  const d = parts.year + '/' + parts.month + '/' + parts.day;
  return dateOnly ? [d] : [d+'، '+parts.hour+':'+parts.minute,d,parts.hour+':'+parts.minute];
};
const fixed = ['۱۴۰۵/۰۱/۰۱، ۰۱:۰۰','۱۴۰۵/۰۱/۰۱','۰۱:۰۰',
  '۱۴۰۵/۰۱/۰۲، ۱۲:۳۰','۱۴۰۵/۰۱/۰۲','۱۲:۳۰',
  '۱۴۰۵/۰۱/۰۳، ۱۳:۴۵','۱۴۰۵/۰۱/۰۳','۱۳:۴۵'];
function renderedValues(kind,text,source,t0,t1,expectedName) {
  const parts = text.trim().split('|');
  check(parts[0] === marker(kind) && parts.at(-1) === 'END' && parts.length === 17,'RENDER_FULL_RECORD_IDENTITY');
  const actual = parts.slice(1,-1);
  check(actual.length === 15,'RENDER_VALUE_COUNT');
  check(actual.slice(0,9).every((x,i)=>x===source[i]),'DISTINCT_SOURCE_VALUE');
  check(Number.isSafeInteger(t0)&&Number.isSafeInteger(t1)&&t1>=t0&&t1-t0<=120000,'CLOCK_WINDOW');
  const candidates=[];
  for(let t=Math.floor(t0/60000)*60000;t<=t1;t+=60000)candidates.push(dateParts(t));
  check(actual.slice(9,12).every((x,i)=>candidates.some(c=>c[i]===x)),'TODAY_BOUNDED_ORACLE');
  check(actual[12] === '۱۴۰۴/۱۲/۲۹' && actual[13] === '۱۴۰۵/۰۱/۰۳' && actual[14] === expectedName,'FIELD_ID_AND_NATIVE_VALUE');
  return actual;
}
try {
  sharedBaseline = runtime('baseline');
  check(sharedBaseline.effective_locale==='fa_IR' && sharedBaseline.module===true,'BASELINE_STATE');
  fixture = runtime('setup');
  otherFields=runtime('fields',fixture.other);
  report.other_fields=otherFields;
  check(same(otherFields.map(f=>f.id),otherFixture.map(f=>f.id)),'OTHER_FIELD_IDS');
  other=otherPairs();
  // Read-only observation of the actual admin request; no picker substitution.
  fs.mkdirSync(path.dirname(observer),{recursive:true});
  check(!fs.existsSync(observer),'OBSERVER_COLLISION');
  observerInstalled = true; // owns only this invocation's unique path, including partial write
  const phpLiteral=value=>"'"+value.replaceAll('\\','\\\\').replaceAll("'","\\'")+"'";
  const consumerPath=path.resolve('tests/real-integration/g011-picker-consumer.php');
  const ownerPath=path.resolve('tests/real-integration/g011-picker-fixture-ownership.php');
  let displayObserver="\nrequire_once "+phpLiteral(consumerPath)+";\nrequire_once "+phpLiteral(ownerPath)+";\npgr12_register_consumer_display("+phpLiteral(fixtureToken)+","+fixture.id+","+fixture.pages.ordinary.id+","+fixture.admin+");\n";
  if(naturalOnly){
    check(typeof process.env.RUNNER_TEMP==='string'&&path.isAbsolute(process.env.RUNNER_TEMP),'NATURAL_PRIVATE_ROOT');
    const root=fs.realpathSync(process.env.RUNNER_TEMP);
    check(root!==wp&&!root.startsWith(wp+'/'),'NATURAL_PRIVATE_ROOT');
    naturalDirectory=fs.mkdtempSync(path.join(root,'pgr12-natural-receipt-'));
    fs.chmodSync(naturalDirectory,0o700);
    // Local disposable test instrumentation only; no request parameters,
    // rendering override or change to the existing protected observer.
    const naturalPath=path.resolve('tests/real-integration/g011-natural-receipt.php');
    const naturalUrl=new URL(fixture.pages.ordinary.url);
    check(naturalUrl.origin==='http://127.0.0.1:8080'&&!naturalUrl.hash,'NATURAL_PRIVATE_TARGET');
    displayObserver+="\nrequire_once "+phpLiteral(naturalPath)+";\npgr12_register_natural_receipt("+phpLiteral(fixtureToken)+","+fixture.id+","+fixture.pages.ordinary.id+","+phpLiteral(naturalDirectory)+","+phpLiteral(naturalUrl.pathname+naturalUrl.search)+");\n";
  }
  try { fs.writeFileSync(observer,"<?php\nadd_action('admin_head',static function(){if(!in_array((int)rgget('id'),array("+fixture.id+","+fixture.other+"),true)||!in_array(GFForms::get_page(),array('notification_edit','confirmation'),true))return;echo '<meta name=\"pgr12-effective-locales\" content=\"'.esc_attr(get_locale().'/'.determine_locale()).'\">';});\n"+displayObserver,{flag:'wx'}); } catch(e) { if(e.code==='EEXIST')observerInstalled=false; throw e; }
  report.form_id = fixture.id;
  report.other_form_id = fixture.other;
  report.page_ids=Object.fromEntries(Object.entries(fixture.pages).map(([kind,p])=>[kind,p.id]));
  browser = await chromium.launch({headless:true});
  report.chromium = browser.version();
  context = await browser.newContext({viewport:{width:1280,height:900}});
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(manifest.login_url,{waitUntil:'domcontentloaded'});
  await page.locator('#user_login').fill('runtime_admin');
  await page.locator('#user_pass').fill(process.env.WU008_ADMIN_PASSWORD);
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#wp-submit').click()]);
  if(naturalOnly){
    failure=true;
    const d=report.natural_diagnostic={insertion:false,storage:false,reopen:false,observation:null};
    stage='NATURAL_DIAGNOSTIC_DEFAULT_JALALI';
    const kind='default';
    setModule(true);
    const visualFixture=async()=>{
      const ui=await open(kind);
      await ui.textarea.fill('<p><strong>LEFT </strong>xx<em> RIGHT</em></p><p>TAIL-'+kind+'</p>');
      await page.locator('#'+editor+'-tmce').click();
      const editable=page.frameLocator('#'+editor+'_ifr').locator('body');
      await editable.waitFor({state:'visible'});
      await editable.evaluate(el=>{
        const walker=el.ownerDocument.createTreeWalker(el,4);let node;
        while((node=walker.nextNode())&&node.nodeValue!=='xx'){}
        if(!node)throw Error('RICH_SENTINEL_MISSING');
        el.focus();const range=el.ownerDocument.createRange();range.selectNodeContents(node);
        const sel=el.ownerDocument.getSelection();sel.removeAllRanges();sel.addRange(range);
      });
      const before=await richProjection(page,await editable.innerHTML()),selection=await visualSelection(editable);
      detail.initial={before,selection};
      check(same(before,expectedRich(kind,'xx','n'))&&same(selection,{start:5,end:7}),'RICH_INITIAL_FIXTURE');
      return {ui,editable,before,selection};
    };
    const {ui,editable,before,selection}=await visualFixture();
    await choose(ui,expected[0][0],expected[0][1]);
    const after=await richProjection(page,await editable.innerHTML()),caret=await visualSelection(editable);
    // Pinned previous native bold insertion is the diagnostic input oracle.
    // The full qualification still requires fresh actual native controls.
    d.insertion=same(after,expectedRich(kind,expected[0][1],'b'))&&same(caret,{start:5+expected[0][1].length,end:5+expected[0][1].length});
    check(d.insertion,'NATURAL_DIAGNOSTIC_INSERTION');
    const trace=await visualRoundtrip(kind,ui,editable,expected[0][1],'b','jalali',true);
    d.storage=checkVisualStorage(trace,kind,'jalali',fixture.id,'b');
    d.reopen=checkVisualReopen(trace,kind,'jalali',fixture.id,'b');
    check(d.storage&&d.reopen,'NATURAL_DIAGNOSTIC_SAVE_REOPEN');
    d.observation=await naturalRichDiagnostic({browser,fixture,runtime,directory:naturalDirectory,bodyHash:trace.stored.body.sha256,visibleConsumer,dateParts});
    report.status='NOT_PROVEN';
  } else {
  const baseline = {};
  // Independent editor cases continue after a failure. State transitions
  // remain fail-fast because subsequent observations would be invalid.
  stage = 'DISABLE_MODULE';
  setModule(false);
  for (const kind of records) {
    await attempt('disabled-native-'+kind,async()=>{
      operation = 'DISABLED_EDITOR';
      const ui = await open(kind);
      baseline[kind] = await inventory(ui,[]);
      baseline[kind+'-catalog']=ui.nativeCatalog;
      check(baseline[kind].includes(native),'NATIVE_BASELINE');
      await ui.textarea.fill('LEFT xx RIGHT');
      await selectText(ui.textarea,5,7);
      await ui.trigger.click();
      await ui.dropdown.locator('button[data-value="' + native + '"]').click();
      check(await ui.textarea.inputValue() === 'LEFT '+native+' RIGHT','NATIVE_SELECTION');
      return {editor:kind,native_count:baseline[kind].length,native_catalog:baseline[kind+'-catalog'],actual_text:await ui.textarea.inputValue()};
    });
  }
  stage = 'ENABLE_MODULE';
  setModule(true);
  for (const kind of records) {
    await attempt('inventory-'+kind,async()=>{
      operation = 'OPEN_EDITOR';
      const ui = await open(kind);
      const values = await inventory(ui,expected);
      return {editor:kind,form_id:fixture.id,group,options:expected,native_count:values.length,native_values:values,native_catalog:ui.nativeCatalog};
    });
    await attempt('native-order-'+kind,async()=>{
      const witness = report.cases.find(c=>c.name==='inventory-'+kind && c.status==='PASS');
      check(JSON.stringify(witness.native_values) === JSON.stringify(baseline[kind]),'NATIVE_ORDER_CHANGE');
      check(JSON.stringify(witness.native_catalog)===JSON.stringify(baseline[kind+'-catalog']),'NATIVE_CATALOG_CHANGE');
      return {editor:kind,native_count:baseline[kind].length,before:baseline[kind+'-catalog'],after:witness.native_catalog};
    },['inventory-'+kind,'disabled-native-'+kind]);
    await attempt('rtl-'+kind,async()=>{
      operation='RTL_NATIVE_MENU';
      const ui=await open(kind);
      check(ui.locales==='fa_IR/fa_IR','RTL_ADMIN_LOCALE');
      await ui.trigger.click();
      const owned=ui.dropdown.locator('li.gform-dropdown__group').filter({
        has:page.locator('span.gform-dropdown__group-text').filter({hasText:/^تاریخ‌های جلالی$/})
      });
      await owned.waitFor({state:'visible'});
      const witness=await owned.evaluate(el=>{
        const groupLabel=el.querySelector('.gform-dropdown__group-text');
        const items=[groupLabel,...el.querySelectorAll('button[data-value]')];
        return {
          document_direction:getComputedStyle(document.documentElement).direction,
          group_direction:getComputedStyle(el).direction,
          labels:items.map(node=>{
            const style=getComputedStyle(node),rect=node.getBoundingClientRect();
            return {text:node.innerText.trim(),direction:style.direction,font_size:parseFloat(style.fontSize),
              width:Math.round(rect.width),height:Math.round(rect.height),
              clipped:node.scrollWidth>node.clientWidth+1 || node.scrollHeight>node.clientHeight+1};
          })
        };
      });
      detail.rtl=witness;
      // The native host owns document direction; keep it as evidence only.
      // The addendum requires readable RTL labels in the Jalali group.
      check(witness.group_direction==='rtl','RTL_DIRECTION');
      check(JSON.stringify(witness.labels.map(x=>x.text))===JSON.stringify([group,...expected.map(x=>x[0])]),'RTL_LABEL_IDENTITY_ORDER');
      check(witness.labels.every(x=>x.direction==='rtl' &&
        Number.isFinite(x.font_size) && x.font_size>0 &&
        Number.isFinite(x.width) && x.width>0 &&
        Number.isFinite(x.height) && x.height>0 && x.clipped===false),'RTL_LABEL_GEOMETRY');
      await ui.trigger.click();
      return {editor:kind,rtl:witness};
    });
    const visualFixture=async()=>{
      const ui=await open(kind);
      await ui.textarea.fill('<p><strong>LEFT </strong>xx<em> RIGHT</em></p><p>TAIL-'+kind+'</p>');
      await page.locator('#'+editor+'-tmce').click();
      const editable=page.frameLocator('#'+editor+'_ifr').locator('body');
      await editable.waitFor({state:'visible'});
      await editable.evaluate(el=>{
        const walker=el.ownerDocument.createTreeWalker(el,4);let node;
        while((node=walker.nextNode())&&node.nodeValue!=='xx'){}
        if(!node)throw Error('RICH_SENTINEL_MISSING');
        el.focus();const range=el.ownerDocument.createRange();range.selectNodeContents(node);
        const sel=el.ownerDocument.getSelection();sel.removeAllRanges();sel.addRange(range);
      });
      const before=await richProjection(page,await editable.innerHTML()),selection=await visualSelection(editable);
      detail.initial={before,selection};
      check(same(before,expectedRich(kind,'xx','n'))&&same(selection,{start:5,end:7}),'RICH_INITIAL_FIXTURE');
      return {ui,editable,before,selection};
    };
    let nativeStyle;
    // Actual module-off native pointer comparator in each exact editor context.
    stage='VISUAL_NATIVE_MODULE_OFF';setModule(false);
    try{
      await attempt('visual-native-'+kind,async()=>{
        operation='NATIVE_VISUAL_CONTROL';const {ui,editable,before,selection}=await visualFixture();
        await ui.trigger.click();const search=ui.dropdown.locator('input[id^="gform-dropdown-mt-search-"]');
        await search.waitFor({state:'visible'});
        check(await ui.dropdown.locator('button[data-value^="{pgr_jdate_"]').count()===0,'NATIVE_CONTROL_MODULE');
        const option=ui.dropdown.locator('button[data-value="'+native+'"]');
        check(await option.count()===1,'NATIVE_CONTROL_ID');await option.click();await search.waitFor({state:'hidden'});
        const after=await richProjection(page,await editable.innerHTML()),caret=await visualSelection(editable);
        const style=after.styles[0]?.slice(5,5+native.length);
        detail.native={before,selection,after,caret,style};
        check(typeof style==='string'&&/^(n+|b+|i+|x+)$/.test(style)&&same(after,expectedRich(kind,native,style[0]))&&same(caret,{start:5+native.length,end:5+native.length}),'NATIVE_RICH_CONTROL');
        nativeStyle=style[0];
        // Keep independently observed insertion/style evidence even if a later Display fails.
        const insertion={editor:kind,form_id:fixture.id,record_id:recordId(kind),module:false,token:native,before,selection,after,caret,style:nativeStyle};
        Object.assign(detail,insertion);
        const trace=await visualRoundtrip(kind,ui,editable,native,nativeStyle,'native');
        detail.native_roundtrip_status=trace.status;
        check(checkVisualConsumer(trace,kind,'native',fixture.id,nativeStyle,fixture.pages.ordinary.id),'NATIVE_VISUAL_CONSUMER_EQUIVALENCE');
        return insertion;
      });
    }finally{stage='VISUAL_NATIVE_MODULE_RESTORE';setModule(true);}
    let jalaliTrace;
    await attempt('visual-save-'+kind,async()=>{
      operation='OPEN_RICH_VISUAL_EDITOR';const {ui,editable,before,selection}=await visualFixture();
      await choose(ui,expected[0][0],expected[0][1]);operation='VISUAL_SEMANTICS';
      const caret=await visualSelection(editable),after=await richProjection(page,await editable.innerHTML());
      detail.visual={before,selection,caret,after,style:nativeStyle??null};
      check(nativeStyle,'NATIVE_CONTROL_UNAVAILABLE');
      productCheck(same(after,expectedRich(kind,expected[0][1],nativeStyle)),'RICH_SEMANTICS');
      productCheck(same(caret,{start:5+expected[0][1].length,end:5+expected[0][1].length}),'VISUAL_POINTER_CARET');
      jalaliTrace=await visualRoundtrip(kind,ui,editable,expected[0][1],nativeStyle,'jalali');
      detail.visual_roundtrip_status=jalaliTrace.status;
      operation='GFAPI_READBACK';const stored=jalaliTrace.stored;
      check(checkVisualStorage(jalaliTrace,kind,'jalali',fixture.id,nativeStyle),'NATIVE_SAVE_SERIALIZED_READBACK');
      return {editor:kind,form_id:fixture.id,record_id:stored.record_id,saved:stored.body.synthetic_html,saved_sha256:stored.body.sha256,before,selection,after,caret,style:nativeStyle,stored:stored.body};
    });
    await attempt('visual-reopen-'+kind,async()=>{
      operation='REOPEN_VISUAL_SAVE';const observed=jalaliTrace?.reopen;
      check(checkVisualReopen(jalaliTrace,kind,'jalali',fixture.id,nativeStyle)&&observed.stored_sha256===report.cases.find(c=>c.name==='visual-save-'+kind).saved_sha256,'VISUAL_REOPEN_STAGE_IDENTITY');
      return {editor:kind,form_id:fixture.id,record_id:recordId(kind),saved_sha256:observed.stored_sha256,text:observed.text,reopenedVisual:observed.visual.projection};
    },['visual-save-'+kind]);
    await attempt('visual-render-'+kind,async()=>{
      operation='VISUAL_SAME_CONSUMER_RENDER';const rendered=jalaliTrace?.render;
      detail.entry_id=rendered?.entry_id;
      check(checkVisualConsumer(jalaliTrace,kind,'jalali',fixture.id,nativeStyle,fixture.pages.ordinary.id)&&rendered.saved_sha256===report.cases.find(c=>c.name==='visual-reopen-'+kind).saved_sha256,'VISUAL_NATIVE_CONSUMER_EQUIVALENCE');
      return {editor:kind,form_id:fixture.id,record_id:rendered.record_id,saved_sha256:rendered.saved_sha256,entry_id:rendered.entry_id,actual:rendered.actual.semantic,manual:rendered.manual.semantic,aborted:rendered.aborted,stored_unchanged:rendered.unchanged};
    },['visual-reopen-'+kind]);
    for(const [mode,which] of [['text','native'],['text','jalali'],['text','affected'],['visual','native'],['visual','jalali']]){
      const nativeOnly=which==='native';
      if(nativeOnly){stage='KEYBOARD_NATIVE_MODULE_OFF';setModule(false);}
      try{
        await attempt('keyboard-'+mode+'-'+which+'-'+kind,async()=>{
          operation='KEYBOARD_PATH';const ui=await open(kind);
          const pair=nativeOnly?['Probe name',native]:expected[which==='affected'?1:0];
          const witness=await keyboardPicker(page,ui,editor,mode,pair,progress=>{detail.keyboard=progress;});
          return {editor:kind,form_id:fixture.id,record_id:recordId(kind),mode,which,module:!nativeOnly,...witness};
        });
      }finally{if(nativeOnly){stage='KEYBOARD_NATIVE_MODULE_RESTORE';setModule(true);}}
    }
    let textUI, value, joined = false;
    const init = await attempt('text-setup-'+kind,async()=>{
      operation = 'OPEN_TEXT_EDITOR';
      textUI = await open(kind);
      value = marker(kind)+'|'+Array(tokens.length).fill('xx').join('|')+'|END';
      await textUI.textarea.fill(value);
      joined = true;
      return {editor:kind,form_id:fixture.id,record_id:recordId(kind),actual_text:await textUI.textarea.inputValue()};
    });
    const selectionNames = [];
    for (let i=0;i<expected.length;i++) {
      const [label,token]=expected[i];
      const name='select-'+kind+'-'+i;
      selectionNames.push(name);
      const ok = await attempt(name,async()=>{
        // If an earlier selection failed, re-open a clean native editor.
        // Subsequent token checks are still useful, but must never be
        // misrepresented as a completed combined saved message.
        if (!joined) {
          operation = 'INDEPENDENT_SELECTION_SETUP';
          textUI=await open(kind);
          value='LEFT xx RIGHT';
          await textUI.textarea.fill(value);
        }
        const before=value, start=value.indexOf('xx');
        check(start>=0,'SELECTION_PLACEHOLDER');
        await selectText(textUI.textarea,start,start+2);
        await choose(textUI,label,token);
        operation='TEXT_SELECTION';
        const want=before.slice(0,start)+token+before.slice(start+2);
        const actual=await textUI.textarea.inputValue();
        detail.expected_text=want;
        detail.actual_matches=actual===want;
        check(actual===want,'TEXT_SELECTION');
        value=actual;
        return {editor:kind,label,token,mode:joined?'JOINED':'ISOLATED',actual_matches:true,before,start,actual_text:actual};
      });
      if (!ok) joined=false;
    }
    await attempt('native-final-insertion-'+kind,async()=>{
      operation = 'NATIVE_FINAL_INSERTION';
      check(init && joined,'COMBINED_SELECTION_UNAVAILABLE');
      const start=value.indexOf('xx');
      await selectText(textUI.textarea,start,start+2);
      await textUI.trigger.click();
      // Reset native search with its actual keyup lifecycle before selecting
      // the native item; previous Persian search may still filter the list.
      const search=textUI.dropdown.locator('input[id^="gform-dropdown-mt-search-"]');
      await search.fill('');
      await search.press('End');
      await textUI.dropdown.locator('button[data-value="' + native + '"]').click();
      check(await textUI.textarea.inputValue() === body(kind),'NATIVE_FINAL_INSERTION');
      return {editor:kind,form_id:fixture.id,record_id:recordId(kind),actual_text:await textUI.textarea.inputValue()};
    },['text-setup-'+kind,...selectionNames]);
    await attempt('text-save-'+kind,async()=>await save(kind,body(kind)),['native-final-insertion-'+kind]);
    await attempt('text-reopen-'+kind,async()=>{
      operation='TEXT_REOPEN';
      const reopened=await open(kind);
      check(await plain(page,await reopened.textarea.inputValue()) === body(kind),'TEXT_REOPEN');
      const saved=runtime('read',fixture.id);
      const hash=contentHash(saved[kind]);
      check(hash===report.cases.find(c=>c.name==='text-save-'+kind).saved_sha256,'TEXT_SAVED_IDENTITY');
      return {editor:kind,form_id:fixture.id,record_id:saved.record_ids[kind],saved_sha256:hash,saved:await plain(page,await reopened.textarea.inputValue())};
    },['text-save-'+kind]);
  }
  for (const kind of ['notification','default']) {
    let otherNativeBefore;stage='OTHER_FORM_NATIVE_MODULE_OFF';setModule(false);
    try{
      await attempt('other-native-'+kind,async()=>{
        const ui=await open(kind,fixture.other);await inventory(ui,[]);otherNativeBefore=ui.nativeCatalog;
        return {editor:kind,form_id:fixture.other,native_catalog:otherNativeBefore};
      });
    }finally{stage='OTHER_FORM_NATIVE_MODULE_RESTORE';setModule(true);}
    await attempt('other-form-'+kind,async()=>{
      operation='FORM_SWITCH';
      const ui=await open(kind,fixture.other);
      const catalog=await page.locator('script').evaluateAll(scripts=>{const prefix='groups.pgr_jalali_dates=';const matches=scripts.flatMap(s=>{const t=s.textContent;const i=t.indexOf(prefix);if(i<0)return [];const start=i+prefix.length,end=t.indexOf(';}',start);return end>start?[JSON.parse(t.slice(start,end))]:[];});if(matches.length!==1)throw Error('PGR12_CATALOG_IDENTITY');return matches[0];});
      const catalogOptions=catalog.tags.map(t=>[t.label,t.tag]);
      detail.catalog=catalogOptions;
      const logicalCatalog=decodeCatalog(catalogOptions);detail.logical_catalog=logicalCatalog;
      const values=await inventory(ui,other);
      check(catalog.label===group&&same(logicalCatalog,other)&&values.length>0,'PGR12_EMITTED_CATALOG');
      check(same(ui.nativeCatalog,otherNativeBefore),'OTHER_NATIVE_CATALOG_CHANGED');
      return {editor:kind,form_id:fixture.other,options:detail.actual_options,fields:otherFields,catalog:catalogOptions,logical_catalog:logicalCatalog,native_catalog:ui.nativeCatalog};
    });
    await attempt('label-probe-'+kind,async()=>{
      const witnesses=[];let ok=true;
      for(const [label,token] of other.slice(12)){
        operation='PERSISTED_LABEL_SEARCH';detail={witnesses};
        try{
          const ui=await open(kind,fixture.other);await ui.textarea.fill('LEFT xx RIGHT');
          const field=otherLogical.find(f=>token==='{pgr_jdate_field_'+f.id+'}');
          const sibling=field.id===8?'{pgr_jdate_field_9}':field.id===9?'{pgr_jdate_field_8}':null;
          await selectText(ui.textarea,5,7);await choose(ui,label,token,field.label,sibling);
          const actual=await ui.textarea.inputValue();
          check(actual==='LEFT '+token+' RIGHT','LABEL_TOKEN_INSERTION');
          // Explicit sibling negative, not merely a dissimilar system label.
          witnesses.push({label,token,actual,search:detail.search_value,display:detail.actual_label,
            negative:detail.nonmatch_token,negative_hidden:detail.nonmatch_hidden,menu_closed:detail.menu_closed,status:'PASS'});
        }catch(error){ok=false;witnesses.push({label,token,status:'NOT_PROVEN',reason:reason(error),query:detail.query??null,observed:detail.actual_label??null,observed_token:detail.actual_token??null,search:detail.search_value??null,negative:detail.nonmatch_token??null,negative_hidden:detail.nonmatch_hidden??null,menu_closed:detail.menu_closed??null});}
      }
      const readback=runtime('fields',fixture.other);detail={witnesses,fields:readback};
      check(same(readback,otherFields),'PERSISTED_LABEL_MUTATION');
      check(otherFields.every((f,i)=>f.label===otherFixture[i].label||(f.id===13&&f.label==='Literal')),'PERSISTED_LABEL_IDENTITY');
      check(ok,'LABEL_SEARCH_OR_INSERTION');
      return {editor:kind,form_id:fixture.other,fields:otherFields,readback,witnesses};
    });
  }
  await attempt('form-switch-back',async()=>{
    await inventory(await open('notification'),expected);
    return {form_id:fixture.id,options:expected};
  });
  // The actual native type control must hide the message picker on Page/
  // Redirect, keep the Query String picker native, and restore the Text group
  // with no cross-wiring or persisted mutation. This case never saves.
  for(const kind of ['default','conditional']) {
    await attempt('confirmation-type-'+kind,async()=>{
      operation='TYPE_INITIAL_TEXT';
      const before=runtime('read',fixture.id);
      const ui=await open(kind);
      const initial=await ui.textarea.inputValue();
      const type=value=>page.locator('input[type="radio"][name="_gform_setting_type"][value="'+value+'"]');
      // GF Settings Text uses the field name as its id; WP rich Textarea
      // instead prefixes its editor id. Bind to the actual input identity.
      const queryInput=page.locator('input#queryString[name="_gform_setting_queryString"]');
      check(await queryInput.count()===1,'QUERY_STRING_INPUT_IDENTITY');
      const query=page.locator('[data-js-input-id="queryString"]');
      const queryTrigger=query.locator('button[id^="mt-dropdown--trigger-"]');
      check(await type('message').isChecked(),'INITIAL_CONFIRMATION_TYPE');
      for(const value of ['page','redirect']) {
        detail={type:value};
        operation='TYPE_SELECT';
        await type(value).check();
        check(await type(value).isChecked(),'TYPE_RADIO_SELECTION');
        operation='TYPE_MESSAGE_HIDDEN';
        await ui.textarea.waitFor({state:'hidden'});
        await ui.trigger.waitFor({state:'hidden'});
        operation='TYPE_QUERY_VISIBLE';
        await queryInput.waitFor({state:'visible'});
        detail.query_picker_count=await query.count();
        await queryTrigger.waitFor({state:'visible'});
        operation='TYPE_QUERY_NATIVE_MENU';
        await queryTrigger.click();
        await query.locator('button[data-value]').first().waitFor({state:'visible'});
        check(await query.locator('button[data-value^="{pgr_jdate_"]').count()===0,'QUERY_STRING_PICKER_SCOPE');
        check(await query.getByText(group,{exact:true}).count()===0,'QUERY_STRING_GROUP_LEAK');
        check(await query.locator('button[data-value="'+native+'"]').isVisible(),'QUERY_STRING_NATIVE_OPTION');
        await queryTrigger.click();
      }
      operation='TYPE_RESTORE_TEXT';
      await type('message').check();
      await ui.trigger.waitFor({state:'visible'});
      await inventory(ui,expected);
      check(await ui.textarea.inputValue()===initial,'TYPE_SWITCH_MESSAGE_MUTATION');
      const after=runtime('read',fixture.id);
      check(JSON.stringify(before)===JSON.stringify(after),'TYPE_SWITCH_PERSISTED_MUTATION');
      return {editor:kind,types:['message','page','redirect','message'],stored_unchanged:true};
    });
  }
  stage='LOCALE_SETUP';
  // Keep site/user transitions separate from individual checks.
  for (const scenario of localeScenarios) {
    const setup='locale-setup-'+scenario.name;
    await attempt(setup,async()=>{
      operation='SET_SITE_AND_USER_LOCALE';
      setSite(scenario.site);
      setUser(scenario.user);
      const observed=JSON.parse(php('echo wp_json_encode(array("site"=>get_locale(),"option"=>get_option("WPLANG",false),"user"=>get_user_meta('+fixture.admin+',"locale",true)));'));
      detail.observed=observed;
      check(observed.site===scenario.site && observed.user===scenario.user,'RENDER_LOCALE');
      return {site:scenario.site,user:scenario.user,observed};
    });
    for(const kind of ['notification','default']) {
      await attempt(scenario.name+'-'+kind,async()=>{
        operation='ADMIN_LOCALE_OBSERVATION';
        const ui=await open(kind);
        detail.locales=ui.locales;
        check(ui.locales===scenario.locale,'ADMIN_LOCALE_MISMATCH');
        const values=await inventory(ui,scenario.options);
        check(values.includes(native),'LOCALE_NATIVE_MENU');
        await ui.textarea.fill('LEFT xx RIGHT');
        await selectText(ui.textarea,5,7);
        await ui.trigger.click();
        await ui.dropdown.locator('button[data-value="'+native+'"]').click();
        check(await ui.textarea.inputValue()==='LEFT '+native+' RIGHT','LOCALE_NATIVE_INSERTION');
        return {editor:kind,locales:ui.locales,native_count:values.length,actual_text:await ui.textarea.inputValue(),options:scenario.options};
      },[setup]);
    }
  }
  stage='RESTORE_LOCALE_BEFORE_RENDER';
  setSite(fixture.site_locale);
  setUser(fixture.admin_locale);
  check(php('echo get_locale();')==='fa_IR','RESTORE_PERSIAN_RENDER_LOCALE');
  const savedKinds=records.filter(kind=>outcomes.get('text-reopen-'+kind)==='PASS');
  // Every available saved record gets its own joined proof with distinct
  // persisted sources, even when a sibling editor was unable to save.
  for (const kind of records) {
    await attempt('saved-render-'+kind,async()=>{
      operation='SAVED_RECORD_STABILITY';
      const saved=runtime('read',fixture.id);
      check(await plain(page,saved[kind]) === body(kind),'SAVED_RECORD_STABILITY');
      operation='NATIVE_RUNTIME_RENDER';
      const t0=Date.now();
      const rendered=runtime('render',fixture.id,kind);
      const t1=Date.now();
      check(rendered.kind===kind && rendered.locale==='fa_IR' && rendered.timezone==='Asia/Tehran' &&
        rendered.aborted===(kind==='notification'?1:0) && rendered.unchanged,'RENDER_HOST_AND_STATE');
      operation='RENDER_OUTPUT_ORACLE';
      const name=kind==='conditional'?'special':'ordinary';
      const full_actual=await plain(page,rendered.output);
      const actual=renderedValues(kind,full_actual,fixed,t0,t1,name);
      operation='MANUAL_CONTROL_ORACLE';
      const full_manual=await plain(page,rendered.manual_output);
      const manual=renderedValues(kind,full_manual,fixed,t0,t1,name);
      // Today may cross a minute boundary between the two actual renders.
      // Every today component has its own clock oracle; all other components
      // must also be identical between picker-created and literal controls.
      check(actual.every((v,i)=>i>=9&&i<=11 || v===manual[i]),'MANUAL_FIXED_VALUE_PARITY');
      check(rendered.manual_invalid==='Invalid={pgr_jdate_updated}|Date={pgr_jdate_field_2}|Missing=[]','MANUAL_FALLBACK_ORACLE');
      check(rendered.form_id===fixture.id && rendered.record_id===recordId(kind) && rendered.saved_sha256===contentHash(saved[kind]) && rendered.saved_sha256===report.cases.find(c=>c.name==='text-reopen-'+kind).saved_sha256,'TEXT_RENDER_IDENTITY');
      return {editor:kind,form_id:fixture.id,record_id:rendered.record_id,saved_sha256:rendered.saved_sha256,entry_id:rendered.entry_id,expected_fixed:fixed,actual,manual,full_actual,full_manual,clock:[t0,t1],manual_invalid:rendered.manual_invalid,stored_unchanged:true,aborted:rendered.aborted};
    },['text-reopen-'+kind]);
  }
  for (const scenario of submissionScenarios) {
    await attempt('submit-'+scenario.mode+'-'+scenario.name,async()=>{
      operation='NO_OUTBOUND_MAIL';
      check(runtime('read',fixture.id).notification_inactive,'NO_OUTBOUND_MAIL');
      const publicPage=await browser.newPage();
      try {
        operation='PUBLIC_FORM';
        await publicPage.goto(fixture.pages[scenario.mode].url,{waitUntil:'domcontentloaded'});
        const id=fixture.id;
        await publicPage.locator('#input_'+id+'_1').fill(scenario.name);
        await publicPage.locator('#input_'+id+'_2').fill('03/20/2026');
        await publicPage.locator('#input_'+id+'_4').fill('03/23/2026');
        const before=runtime('entries',id).map(e=>Number(e.id));
        const start=Date.now();
        operation='PUBLIC_SUBMISSION';
        await publicPage.locator('#gform_submit_button_'+id).click();
        const confirmation=publicPage.locator('#gform_confirmation_message_'+id);
        await confirmation.waitFor({timeout:30000});
        const end=Date.now(),text=await confirmation.innerText();
        operation='SUBMISSION_READBACK';
        const entries=runtime('entries',id);
        const created=entries.filter(e=>!before.includes(Number(e.id)));
        // Exact readback of the newly submitted synthetic entry, not merely
        // the first result of a host sorting operation.
        detail.new_entry_count=created.length;
        check(created.length===1,'SUBMISSION_NEW_ENTRY_IDENTITY');
        const latest=created[0];
        detail.persisted=latest;
        check(Number(latest.form_id)===id && latest['1']===scenario.name,'SUBMISSION_ENTRY_IDENTITY');
        check(latest['2']==='2026-03-20' && latest['4']==='2026-03-23','SUBMISSION_CANONICAL_DATE_STORAGE');
        check(latest.payment_date===null || latest.payment_date==='' || latest.payment_date===undefined,'SUBMISSION_PAYMENT_ABSENT');
        check(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(latest.date_created) &&
          /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(latest.date_updated),'SUBMISSION_TIMESTAMP_FORMAT');
        const instant=raw=>dateParts(Date.parse(raw.replace(' ','T')+'Z'));
        const source=[...instant(latest.date_created),...instant(latest.date_updated),'','',''];
        operation='SUBMISSION_OUTPUT_ORACLE';
        const actual=renderedValues(scenario.kind,text,source,start,end,scenario.name);
        check(!text.includes(marker(scenario.kind==='default'?'conditional':'default')),'WRONG_CONFIRMATION');
        const persisted=runtime('read',id);
        const saved_sha256=contentHash(persisted[scenario.kind]);
        check(saved_sha256===report.cases.find(c=>c.name==='text-reopen-'+scenario.kind).saved_sha256,'SUBMISSION_SAVED_IDENTITY');
        return {editor:scenario.kind,form_id:id,record_id:persisted.record_ids[scenario.kind],saved_sha256,entry_id:latest.id,persisted:latest,actual,full_actual:text.trim(),clock:[start,end]};
      } finally { await publicPage.close(); }
    },['text-reopen-'+scenario.kind]);
  }
  // A failed isolated check can never be hidden by a later successful case.
  report.saved_kinds=savedKinds;
  if(report.visual_roundtrips.length!==6||report.visual_roundtrips.some(t=>t.status!=='OBSERVED'))failure=true;
  report.status= failure ? 'NOT_PROVEN' : 'PASS';
  }

} catch (error) {
  failure=true;
  report.status='NOT_PROVEN';
  report.cases.push({name:stage,status:'NOT_PROVEN',operation,reason:reason(error),...detail});
} finally {
  report.cleanup_checks=[];
  const cleanup = async (name, action) => {
    try { await action(); report.cleanup_checks.push({name,status:'PASS'}); }
    catch { report.cleanup_checks.push({name,status:'NOT_PROVEN'}); }
  };
  await cleanup('browser-close',async()=>{ if(browser)await browser.close(); });
  await cleanup('observer-absent',async()=>{
    if(observerInstalled && fs.existsSync(observer))fs.unlinkSync(observer);
    check(!fs.existsSync(observer),'CLEANUP_OBSERVER');
    if(naturalDirectory){
      const names=fs.readdirSync(naturalDirectory);
      check(names.every(n=>['receipt.jsonl','mail.jsonl','stages.jsonl','requests.jsonl','representations.jsonl'].includes(n)),'CLEANUP_NATURAL_RECEIPT_OWNERSHIP');
      for(const name of names){
        const owned=path.join(naturalDirectory,name);
        check(fs.lstatSync(owned).isFile(),'CLEANUP_NATURAL_RECEIPT_KIND');
        fs.unlinkSync(owned);
      }
      fs.rmdirSync(naturalDirectory);
      check(!fs.existsSync(naturalDirectory),'CLEANUP_NATURAL_RECEIPT_DIRECTORY');
    }
  });
  await cleanup('owned-resources-and-state',async()=>{
    check(!!sharedBaseline,'CLEANUP_BASELINE_IDENTITY');
    const result=runtime('cleanup');
    report.fixture_cleanup=result.checks;
    check(result.pass===true,'CLEANUP_OWNED_RESOURCES');
  });
  await cleanup('fresh-state-readback',async()=>{
    check(!!sharedBaseline,'CLEANUP_BASELINE_IDENTITY');
    const restored=runtime('state');
    report.baseline_state=sharedBaseline;report.restored_state=restored;
    check(JSON.stringify(restored)===JSON.stringify(sharedBaseline),'CLEANUP_STATE_RESTORE');
  });
  report.cleanup=report.cleanup_checks.every(c=>c.status==='PASS')?'PASS':'NOT_PROVEN';
  if(report.cleanup!=='PASS') { failure=true;report.status='NOT_PROVEN'; }
  for(const name of requiredCases) {
    if(!outcomes.has(name)) {
      report.cases.push({name,status:'NOT_RUN',reason:'UNEXECUTED_REQUIRED_CASE'});
      failure=true;
    }
  }
  const observed=report.cases.map(c=>c.name);
  if(new Set(observed).size!==observed.length ||
     observed.length!==requiredCases.length || report.cases.some(c=>c.status!=='PASS')) failure=true;
  if(failure) report.status='NOT_PROVEN';
  fs.writeFileSync(out,JSON.stringify(report,null,2));
}
console.log('PGR12 native picker: '+report.status+'; completed cases='+report.cases.filter(x=>x.status==='PASS').length+'; cleanup='+report.cleanup);
for(const c of report.cases.filter(x=>x.status!=='PASS')) console.log('PGR12 case '+c.name+' '+c.status+' '+(c.operation||'DEPENDENCY')+' '+(c.reason||'BLOCKED'));
if(failure || report.status!=='PASS')process.exitCode=1;
