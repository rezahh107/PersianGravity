// PGR-12 candidate: real host picker -> native save -> independent GFAPI readback -> native consumption.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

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
const report = { head, gf: manifest.versions.gravityforms, cases: [], cleanup: 'NOT_RUN', status: 'NOT_PROVEN' };
const check = (condition, reason) => { if (!condition) throw Error(reason); };
const wpcli = (args, env = {}) => execFileSync('php', [cli, '--path=' + wp, ...args], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000, env: { ...process.env, ...env }
}).trim();
const php = code => wpcli(['eval', code]);
const runtime = (mode, id = 0) => JSON.parse(wpcli(['eval-file', path.resolve('tests/real-integration/g011-picker-runtime.php')], {
  PGR12_MODE: mode, PGR12_FORM_ID: String(id)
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
const other = [...system, ['تاریخ جلالی فیلد «Other visit» (شناسه 7)','{pgr_jdate_field_7}']];
const records = ['notification', 'default', 'conditional'];
const native = '{Probe name:1}';
const tokens = expected.map(x => x[1]).concat(native);
const marker = kind => 'PGR12_' + kind.toUpperCase();
const body = kind => marker(kind) + '|' + tokens.join('|') + '|END';
const plain = async (page, html) => page.evaluate(s => new DOMParser().parseFromString(s,'text/html').body.textContent.trim(), html);
let fixture, browser, page, context, stage = 'SETUP', failure = false;
const observer = path.join(wp,'wp-content/mu-plugins/pgr12-picker-locale-observer.php');
let observerInstalled = false;
const record = (name, detail = {}) => report.cases.push({ name, status: 'PASS', ...detail });
const setModule = enabled => php('PGR_Module_Registry::set_enabled("jalali_presentation",' + (enabled ? 'true' : 'false') + ');');
const setSite = value => value ? wpcli(['option','update','WPLANG',value]) : wpcli(['option','delete','WPLANG']);
const setUser = value => wpcli(['user','meta','update',String(fixture.admin),'locale',value || '']);
const selectText = async (textarea, start, end) => textarea.evaluate((el, bounds) => { el.focus(); el.setSelectionRange(bounds[0],bounds[1]); }, [start,end]);
const selector = 'button[data-value]';
const nativeValues = async dropdown => (await dropdown.locator(selector).evaluateAll(els => els.map(e => e.getAttribute('data-value')))).filter(v => !v.startsWith('{pgr_jdate_'));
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
  await ui.trigger.click();
  const menu = ui.dropdown;
  if (list.length) {
    await menu.getByText(group,{exact:true}).waitFor({state:'visible'});
    const actual = await menu.locator(selector).evaluateAll(els => els.filter(e => e.getAttribute('data-value').startsWith('{pgr_jdate_')).map(e => [e.innerText.trim(),e.getAttribute('data-value')]));
    check(JSON.stringify(actual) === JSON.stringify(list),'INVENTORY_LABEL_TOKEN_ORDER');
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
  const values = await nativeValues(menu);
  await ui.trigger.click();
  return values;
}
async function choose(ui,label,token,keyboard = false) {
  await ui.trigger.click();
  const search = ui.dropdown.locator('input[id^="gform-dropdown-mt-search-"]');
  await search.fill(label);
  const option = ui.dropdown.getByRole('button',{name:label,exact:true});
  await option.waitFor({state:'visible'});
  check(await option.count() === 1 && await option.getAttribute('data-value') === token,'SEARCH_LABEL_TOKEN');
  if (keyboard) { await option.focus(); await option.press('Enter'); }
  else await option.click();
}
async function save(kind, expectedText, caseName) {
  const save = page.locator('#gform-settings-save');
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),save.click()]);
  const read = runtime('read',fixture.id);
  check(read.id === fixture.id && await plain(page,read[kind]) === expectedText,'NATIVE_SAVE_READBACK');
  check(read.notification_inactive && read.confirmation_type === 'message' && read.conditional_type === 'message','FIXTURE_RECORD_PRESERVATION');
  check(read.conditional_logic?.rules?.[0]?.fieldId == 1 && read.conditional_logic?.rules?.[0]?.value === 'special','CONDITIONAL_LOGIC_PRESERVATION');
  record(caseName,{editor:kind,form_id:fixture.id,saved:expectedText});
  return read;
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
  const matches = text.match(new RegExp(marker(kind) + '\\|[^\\n]*?\\|END','g')) || [];
  check(matches.length === 1,'RENDER_RECORD_IDENTITY');
  const actual = matches[0].split('|').slice(1,-1);
  check(actual.length === 15,'RENDER_VALUE_COUNT');
  check(actual.slice(0,9).every((x,i)=>x===source[i]),'DISTINCT_SOURCE_VALUE');
  const todayBefore = dateParts(t0), todayAfter = dateParts(t1);
  check(actual.slice(9,12).every((x,i)=>x===todayBefore[i]||x===todayAfter[i]),'TODAY_BOUNDED_ORACLE');
  check(actual[12] === '۱۴۰۴/۱۲/۲۹' && actual[13] === '۱۴۰۵/۰۱/۰۳' && actual[14] === expectedName,'FIELD_ID_AND_NATIVE_VALUE');
  return actual;
}
try {
  fixture = runtime('setup');
  // Read-only observation of the actual admin request; no picker substitution.
  fs.mkdirSync(path.dirname(observer),{recursive:true});
  fs.writeFileSync(observer,"<?php\nadd_action('admin_head',static function(){if(!in_array((int)rgget('id'),array("+fixture.id+","+fixture.other+"),true)||!in_array(GFForms::get_page(),array('notification_edit','confirmation'),true))return;echo '<meta name=\"pgr12-effective-locales\" content=\"'.esc_attr(get_locale().'/'.determine_locale()).'\">';});\n",{flag:'wx'});
  observerInstalled = true;
  report.form_id = fixture.id;
  report.other_form_id = fixture.other;
  browser = await chromium.launch({headless:true});
  report.chromium = browser.version();
  context = await browser.newContext({viewport:{width:1280,height:900}});
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(manifest.login_url,{waitUntil:'domcontentloaded'});
  await page.locator('#user_login').fill('runtime_admin');
  await page.locator('#user_pass').fill(process.env.WU008_ADMIN_PASSWORD);
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#wp-submit').click()]);
  const baseline = {};
  stage = 'DISABLED_NATIVE_CONTROL';
  setModule(false);
  for (const kind of records) {
    const ui = await open(kind);
    baseline[kind] = await inventory(ui,[]);
    check(baseline[kind].includes(native),'NATIVE_BASELINE');
    await ui.textarea.fill('LEFT xx RIGHT');
    await selectText(ui.textarea,5,7);
    await ui.trigger.click();
    await ui.dropdown.locator('button[data-value="' + native + '"]').click();
    check(await ui.textarea.inputValue() === 'LEFT '+native+' RIGHT','NATIVE_SELECTION');
    record('disabled-native-'+kind,{native_count:baseline[kind].length});
  }
  setModule(true);
  stage = 'ENABLED_PICKER_SAVE';
  for (const kind of records) {
    const ui = await open(kind);
    check(JSON.stringify(await inventory(ui,expected)) === JSON.stringify(baseline[kind]),'NATIVE_ORDER_CHANGE');
    record('inventory-'+kind,{editor:kind,form_id:fixture.id,group,options:expected,native_count:baseline[kind].length});
    // Visual mode is a real editable iframe on this locked host.
    const visual = page.locator('#'+editor+'-tmce');
    await visual.click();
    const frame = page.frameLocator('#'+editor+'_ifr');
    const editable = frame.locator('body');
    await editable.waitFor({state:'visible'});
    await editable.fill('LEFT xx RIGHT');
    await editable.evaluate(el=>{ const range=el.ownerDocument.createRange();const node=el.ownerDocument.createTreeWalker(el,4).nextNode();range.setStart(node,5);range.setEnd(node,7);const s=el.ownerDocument.getSelection();s.removeAllRanges();s.addRange(range); });
    await choose(ui,expected[0][0],expected[0][1]);
    check((await editable.innerText()).trim() === 'LEFT '+expected[0][1]+' RIGHT','VISUAL_SELECTION');
    await save(kind,'LEFT '+expected[0][1]+' RIGHT','visual-save-'+kind);
    const textUI = await open(kind);
    check(await plain(page,await textUI.textarea.inputValue()) === 'LEFT '+expected[0][1]+' RIGHT','VISUAL_REOPEN');
    // Every token must originate from a real native option selection.
    let value = marker(kind)+'|'+Array(tokens.length).fill('xx').join('|')+'|END';
    await textUI.textarea.fill(value);
    for (let i=0;i<expected.length;i++) {
      const [label,token]=expected[i];
      const start=value.indexOf('xx');
      await selectText(textUI.textarea,start,start+2);
      await choose(textUI,label,token,i===1);
      value=value.slice(0,start)+token+value.slice(start+2);
      check(await textUI.textarea.inputValue() === value,'TEXT_SELECTION');
      record('select-'+kind+'-'+i,{editor:kind,label,token});
    }
    const start=value.indexOf('xx');
    await selectText(textUI.textarea,start,start+2);
    await textUI.trigger.click();
    await textUI.dropdown.locator('button[data-value="' + native + '"]').click();
    check(await textUI.textarea.inputValue() === body(kind),'NATIVE_FINAL_INSERTION');
    await save(kind,body(kind),'text-save-'+kind);
    const reopened=await open(kind);
    check(await plain(page,await reopened.textarea.inputValue()) === body(kind),'TEXT_REOPEN');
  }
  stage = 'FORM_ISOLATION';
  await inventory(await open('notification',fixture.other),other);
  await inventory(await open('default',fixture.other),other);
  await inventory(await open('notification'),expected);
  record('form-switch');
  stage = 'LOCALE_CONTROLS';
  // The accepted processor uses get_locale(), not the administrator's display language.
  // Observe that distinction in the real admin and fresh non-admin CLI requests.
  setUser('fa_IR'); setSite('en_US');
  check(php('echo get_locale();') === 'en_US','ENGLISH_RENDER_LOCALE');
  for (const kind of ['notification','default']) {
    const ui=await open(kind);
    check(ui.locales==='en_US/fa_IR','MIXED_ADMIN_LOCALE');
    await inventory(ui,[]);
    record('english-site-persian-admin-'+kind,{locales:ui.locales});
  }
  setUser('en_US');
  for (const kind of ['notification','default']) {
    const ui=await open(kind);
    check(ui.locales==='en_US/en_US','ENGLISH_ADMIN_LOCALE');
    await inventory(ui,[]);
    record('english-site-english-admin-'+kind,{locales:ui.locales});
  }
  setSite('fa_IR');
  check(php('echo get_locale();') === 'fa_IR','PERSIAN_RENDER_LOCALE');
  for (const kind of ['notification','default']) {
    const ui=await open(kind);
    check(ui.locales==='fa_IR/en_US','MIXED_PERSIAN_SITE_LOCALE');
    await inventory(ui,expected);
    record('persian-site-english-admin-'+kind,{locales:ui.locales});
  }
  setUser(fixture.admin_locale);
  stage = 'SAVED_NATIVE_RENDER';
  const saved = runtime('read',fixture.id);
  for (const kind of records) check(await plain(page,saved[kind]) === body(kind),'SAVED_RECORD_STABILITY');
  const t0=Date.now();
  const rendered=runtime('render',fixture.id);
  const t1=Date.now();
  check(rendered.locale === 'fa_IR' && rendered.timezone === 'Asia/Tehran' && rendered.aborted === 1 && rendered.unchanged,'RENDER_HOST_AND_STATE');
  for (const kind of records) {
    const name=kind==='conditional'?'special':'ordinary';
    const actual=renderedValues(kind,await plain(page,rendered[kind]),fixed,t0,t1,name);
    record('saved-render-'+kind,{entry_id:rendered.entry_id,expected_fixed:fixed,actual,stored_unchanged:true});
  }
  stage = 'ACTUAL_SUBMISSIONS';
  check(runtime('read',fixture.id).notification_inactive,'NO_OUTBOUND_MAIL');
  for (const scenario of [{mode:'ordinary',name:'ordinary',kind:'default'},{mode:'ordinary',name:'special',kind:'conditional'},{mode:'ajax',name:'special',kind:'conditional'}]) {
    const publicPage=await browser.newPage();
    try {
      await publicPage.goto(fixture.pages[scenario.mode].url,{waitUntil:'domcontentloaded'});
      const id=fixture.id;
      await publicPage.locator('#input_'+id+'_1').fill(scenario.name);
      await publicPage.locator('#input_'+id+'_2').fill('03/20/2026');
      await publicPage.locator('#input_'+id+'_4').fill('03/23/2026');
      const start=Date.now();
      await publicPage.locator('#gform_submit_button_'+id).click();
      const confirmation=publicPage.locator('#gform_confirmation_message_'+id);
      await confirmation.waitFor({timeout:30000});
      const end=Date.now(), text=await confirmation.innerText();
      const latest=runtime('entries',id)[0];
      check(latest && latest['1']===scenario.name && latest['2']==='03/20/2026' && latest['4']==='03/23/2026' && !latest.payment_date && Number(latest.id)!==rendered.entry_id,'SUBMISSION_PERSISTED_ENTRY');
      const instant=raw=>dateParts(Date.parse(raw.replace(' ','T')+'Z'));
      const source=[...instant(latest.date_created),...instant(latest.date_updated),'','',''];
      const actual=renderedValues(scenario.kind,text,source,start,end,scenario.name);
      check(!text.includes(marker(scenario.kind==='default'?'conditional':'default')),'WRONG_CONFIRMATION');
      record('submit-'+scenario.mode+'-'+scenario.name,{entry_id:latest.id,actual});
    } finally { await publicPage.close(); }
  }
  report.status='PASS';
} catch (error) {
  failure=true;
  report.status='NOT_PROVEN';
  report.cases.push({name:stage,status:'NOT_PROVEN',reason:/^[A-Z0-9_]+$/.test(error.message)?error.message:'BROWSER_OR_FIXTURE_FAILURE'});
} finally {
  try {
    if(browser)await browser.close();
    if(observerInstalled)fs.unlinkSync(observer);
    if(fixture) {
      setSite(fixture.site_locale);
      setUser(fixture.admin_locale);
      setModule(true);
      for (const p of Object.values(fixture.pages)) wpcli(['post','delete',String(p.id),'--force']);
      for (const id of [fixture.id,fixture.other]) php('$r=GFAPI::delete_form('+id+');if(is_wp_error($r)||!$r)throw new Exception("PGR12_CLEANUP");');
    }
    report.cleanup='PASS';
  } catch {
    report.cleanup='NOT_PROVEN';report.status='NOT_PROVEN';failure=true;
  }
  fs.writeFileSync(out,JSON.stringify(report,null,2));
}
console.log('PGR12 native picker: '+report.status+'; completed cases='+report.cases.filter(x=>x.status==='PASS').length+'; cleanup='+report.cleanup);
if(failure || report.status!=='PASS')process.exitCode=1;
