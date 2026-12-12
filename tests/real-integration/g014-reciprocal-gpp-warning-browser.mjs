/**
 * Focused real-browser reciprocal GPP warning contract (NOT a Grid harness).
 * WordPress 6.8.3, GF 3.1.1.1, Flow 3.1.0, GPP PR #174 pinned source.
 * Tests only authentic Settings saves and read-only integration outcomes.
 * Report contains synthetic enums; no passwords, cookies, user data or HTML.
 */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {chromium} from 'playwright';

const expectedGpp='c8cf9fd7bb615075402b78eaa1f01dd33d855d28';
const required=['WU008_WP_CLI','WU008_WP_PATH','WU008_BASE_URL','WU008_ADMIN_PASSWORD','WU008_PGR_SHA','WU008_ARTIFACT_DIR','PGR_G014_GPP_REF'];
for(const k of required)if(!process.env[k])throw Error('ENVIRONMENT_MISSING_'+k);
if(process.env.PGR_G014_GPP_REF!==expectedGpp)throw Error('GPP_SOURCE_IDENTITY_MISMATCH');
const origin=new URL(process.env.WU008_BASE_URL).origin;
const output=path.join(process.env.WU008_ARTIFACT_DIR,'g014-reciprocal-warning-evidence');
fs.mkdirSync(output,{recursive:true});
const report={schema:'pgr-g014-reciprocal-warning-v1',source_pgr:process.env.WU008_PGR_SHA,
 source_gpp:expectedGpp,wordpress:'6.8.3',gravityforms:'3.1.1.1',gravityflow:'3.1.0',
 test_class:'REAL_WORDPRESS_SETTINGS_BROWSER',data_class:'SYNTHETIC_NON_PII',cases:[],status:'NOT_PROVEN'};
const requireTrue=(v,msg)=>{if(!v)throw Error(msg)};
function wp(...args){
 const v=spawnSync('php',[process.env.WU008_WP_CLI,'--path='+process.env.WU008_WP_PATH,...args],{encoding:'utf8',env:process.env,timeout:30000});
 if(v.status!==0||v.error)throw Error('WP_CLI_FAILED_'+args[0]+'_exit_'+v.status);
 return v.stdout.trim();
}
const evaluate=code=>wp('eval',code);
const snapshot=()=>JSON.parse(evaluate(`echo wp_json_encode(['pgr'=>pgr_gravity_flow_inbox_rtl_status(),'gpp'=>function_exists('gpp_gravity_flow_inbox_axis_status')?gpp_gravity_flow_inbox_axis_status():null,'site'=>get_locale()]);`));
const checks=(id,expected,actual)=>{requireTrue(actual===expected,'ASSERT_'+id+'_'+JSON.stringify({expected,actual})); report.cases.push({id,status:'PASS',observed:actual});};

/** Source-qualified option snapshots; serialized values never enter artifacts. */
function storedState(){
 const php=String.raw`
if(!class_exists('GFAddOn',false)||!class_exists('GravityPresentationProfiles\\GravityForms\\AddOn'))throw new RuntimeException('Required GF/GPP provider missing');
$addon=\GravityPresentationProfiles\GravityForms\AddOn::get_instance();
if($addon->get_slug()!=='gravity-presentation-profiles')throw new RuntimeException('Unexpected GPP slug');
$source=realpath(WP_PLUGIN_DIR.'/gravityforms/includes/addon/class-gf-addon.php');
if(!$source)throw new RuntimeException('Licensed GFAddOn source missing');
$lines=file($source);
foreach(['get_plugin_settings'=>'get_option','update_plugin_settings'=>'update_option'] as $method=>$operation){
 $r=new ReflectionMethod('GFAddOn',$method);
 if(realpath($r->getFileName())!==$source)throw new RuntimeException('GFAddOn settings owner mismatch');
 $body=implode('',array_slice($lines,$r->getStartLine()-1,$r->getEndLine()-$r->getStartLine()+1));
 if(strpos($body,$operation)===false||strpos($body,'gravityformsaddon_')===false||
   strpos($body,'_settings')===false||strpos($body,'get_slug()')===false)
   throw new RuntimeException('Unverified licensed GFAddOn persistence: '.$method);
}
require_once ABSPATH.'wp-admin/includes/plugin.php';
global $wpdb;
$keys=['pgr'=>'pgr_settings','gpp'=>'gravityformsaddon_'.$addon->get_slug().'_settings','site'=>'WPLANG'];
$options=[];
foreach($keys as $type=>$name){
 $row=$wpdb->get_row($wpdb->prepare("SELECT option_value,autoload FROM {$wpdb->options} WHERE option_name=%s LIMIT 1",$name),ARRAY_A);
 $options[$type]=$row===null?['exists'=>false]:[
  'exists'=>true,'value'=>base64_encode(serialize(get_option($name))),
  'raw'=>base64_encode($row['option_value']),'autoload'=>$row['autoload'],
 ];
}
$u=get_user_by('login','runtime_admin');if(!$u)throw new RuntimeException('Synthetic admin missing');
echo wp_json_encode([
 'keys'=>$keys,'options'=>$options,
 'locale'=>['exists'=>metadata_exists('user',$u->ID,'locale'),'values'=>base64_encode(serialize(get_user_meta($u->ID,'locale',false)))],
 'plugins'=>['gpp'=>is_plugin_active('gravity-presentation-profiles/gravity-presentation-profiles.php'),
  'flow'=>is_plugin_active('gravityflow/gravityflow.php')],
]);
`;
 return JSON.parse(evaluate(php));
}
function pluginState(){
 return JSON.parse(evaluate(String.raw`
require_once ABSPATH.'wp-admin/includes/plugin.php';
echo wp_json_encode(['gpp'=>is_plugin_active('gravity-presentation-profiles/gravity-presentation-profiles.php'),
 'flow'=>is_plugin_active('gravityflow/gravityflow.php')]);
`));
}
function restorePlugins(initial){
 for(const [key,name] of [['gpp','gravity-presentation-profiles'],['flow','gravityflow']]){
  if(pluginState()[key]!==initial.plugins[key])wp('plugin',initial.plugins[key]?'activate':'deactivate',name);
 }
 requireTrue(JSON.stringify(pluginState())===JSON.stringify(initial.plugins),'PLUGIN_RESTORATION_FAILED');
}
/** WordPress APIs restore exact existing/missing states without foreign writes. */
function restoreStored(initial){
 const encoded=Buffer.from(JSON.stringify(initial),'utf8').toString('base64');
 const php=String.raw`
$initial=json_decode(base64_decode('INITIAL_STATE_B64',true),true,512,JSON_THROW_ON_ERROR);
if(!isset($initial['options'],$initial['keys'],$initial['locale']))throw new RuntimeException('Invalid initial state');
global $wpdb;
foreach(['pgr','gpp','site'] as $type){
 $name=$initial['keys'][$type];$saved=$initial['options'][$type];
 if(!$saved['exists']){delete_option($name);continue;}
 $value=unserialize(base64_decode($saved['value'],true),['allowed_classes'=>false]);
 $row=$wpdb->get_var($wpdb->prepare("SELECT option_name FROM {$wpdb->options} WHERE option_name=%s LIMIT 1",$name));
 if($row===null){if(!add_option($name,$value))throw new RuntimeException('Option recreation failed: '.$type);}
 else update_option($name,$value);
}
$u=get_user_by('login','runtime_admin');if(!$u)throw new RuntimeException('Admin missing on restore');
$values=unserialize(base64_decode($initial['locale']['values'],true),['allowed_classes'=>false]);
if(!is_array($values))throw new RuntimeException('Invalid saved locale values');
delete_user_meta($u->ID,'locale');
if($initial['locale']['exists'])foreach($values as $value)add_user_meta($u->ID,'locale',$value,false);
`;
 evaluate(php.replace('INITIAL_STATE_B64',encoded));
}
/** Native WP nonce in the Subscriber's ACTUAL logged-in browser session. */
function cookiePartsValid(value){return value.split('|').length===4;}
async function subscriberNonce(context,action){
 const cookies=await context.cookies(); // Include wp-admin-scoped auth cookies.
 const candidates=cookies.filter(c=>c.name.startsWith('wordpress_logged_in_')||
  c.name.startsWith('wordpress_sec_')||
  (c.name.startsWith('wordpress_')&&c.name!=='wordpress_test_cookie'));
 // PHP setcookie URL-encodes pipe delimiters. Browser cookie APIs expose
 // the wire value; PHP's $_COOKIE normally gives WordPress the decoded value.
 const parsed=candidates.map(c=>({name:c.name,value:decodeURIComponent(c.value)}));
 const cookie=parsed.find(c=>cookiePartsValid(c.value));
 // Never expose cookie values, tokens or hashed cookie names in evidence.
 requireTrue(cookie,
  'SUBSCRIBER_AUTH_COOKIE_UNAVAILABLE_'+candidates.length+'_encoded_'+
  candidates.some(c=>/%7C/i.test(c.value)));
 const encoded=Buffer.from(cookie.value,'utf8').toString('base64');
 const php=String.raw`
$u=get_user_by('login','g014_reciprocal_viewer');
if(!$u)throw new RuntimeException('Synthetic Subscriber missing');
$_COOKIE[LOGGED_IN_COOKIE]=base64_decode('SESSION_COOKIE_B64',true);
wp_set_current_user($u->ID);
if(current_user_can('manage_options')||\GFCommon::current_user_can_any('gravityforms_edit_settings'))
 throw new RuntimeException('Subscriber unexpectedly authorized');
$nonce=wp_create_nonce('NATIVE_NONCE_ACTION');
if(!wp_verify_nonce($nonce,'NATIVE_NONCE_ACTION'))throw new RuntimeException('Own nonce not valid');
echo $nonce;
`;
 const nonce=evaluate(php.replace('SESSION_COOKIE_B64',encoded).replaceAll('NATIVE_NONCE_ACTION',action));
 requireTrue(/^[a-z0-9]{10}$/i.test(nonce),'NATIVE_SUBSCRIBER_NONCE_MISSING');
 return nonce;
}
async function subscriberPost(context,url,fields,privateMarkup){
 const response=await context.request.post(url,{form:fields,maxRedirects:0,timeout:30000});
 const body=await response.text();
 requireTrue(!body.includes(privateMarkup),'SUBSCRIBER_SETTINGS_UI_EXPOSED');
 const denied=response.status()>=300||/access denied|not allowed|not have sufficient permissions|do not have permission|sorry, you are not allowed/i.test(body);
 requireTrue(denied,'SUBSCRIBER_POST_NOT_EXPLICITLY_DENIED_HTTP_'+response.status());
 return response.status();
}

const pgrUrl=origin+'/wp-admin/admin.php?page=persian-gravityforms-settings';
const gppUrl=origin+'/wp-admin/admin.php?page=gf_settings&subview=gravity-presentation-profiles';
async function login(page,user,password){
 const rsp=await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
 requireTrue(rsp?.ok(),'LOGIN_FORM_MISSING');
 await page.locator('#user_login').fill(user);
 await page.locator('#user_pass').fill(password);
 await Promise.all([page.waitForURL(u=>!u.pathname.includes('wp-login.php'),{waitUntil:'domcontentloaded',timeout:30000}),page.locator('#wp-submit').click()]);
}
function locales(site,user){
 requireTrue(['fa_IR','en_US'].includes(site)&&['fa_IR','en_US','ar','he_IL'].includes(user),'UNSUPPORTED_LOCALE');
 if(site==='fa_IR')wp('option','update','WPLANG','fa_IR');
 else wp('option','delete','WPLANG');
 evaluate(`$u=get_user_by('login','runtime_admin');if(!$u)throw new RuntimeException('Admin unavailable');update_user_meta($u->ID,'locale','${user}');`);
 const r=JSON.parse(evaluate(`$u=get_user_by('login','runtime_admin');echo wp_json_encode(['site'=>get_locale(),'user'=>get_user_locale($u)]);`));
 requireTrue(r.site===site&&r.user===user,'LOCALE_READBACK_MISMATCH');
}
async function pgrSave(page,mode){
 const rsp=await page.goto(pgrUrl,{waitUntil:'domcontentloaded'});
 requireTrue(rsp?.ok(),'PGR_SETTINGS_UNAVAILABLE');
 const toggle=page.locator('input[name="pgr_settings[gravity_flow_inbox_rtl]"]');
 requireTrue(await toggle.count()===1,'PGR_CHECKBOX_MISSING');
 const before=snapshot().gpp?.effective;
 await toggle.setChecked(mode==='on');
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('form[action="options.php"] input[type="submit"]').first().click()]);
 await page.goto(pgrUrl,{waitUntil:'domcontentloaded'});
 requireTrue(await toggle.isChecked()===(mode==='on'),'PGR_SAVE_NOT_RESTORED');
 requireTrue(snapshot().pgr.requested===mode,'PGR_SAVE_NOT_PERSISTED');
 requireTrue(snapshot().gpp?.effective===before,'PGR_SAVE_CHANGED_GPP_SETTING');
}
async function gppSave(page,mode){
 const prior=snapshot().pgr.requested;
 const rsp=await page.goto(gppUrl,{waitUntil:'domcontentloaded'});
 requireTrue(rsp?.ok(),'GPP_SETTINGS_UNAVAILABLE');
 const select=page.locator('select[name="_gform_setting_inbox_axis_ltr"]');
 requireTrue(await select.count()===1,'GPP_SWITCH_NOT_VISIBLE');
 await select.selectOption(mode);
 const submit=page.locator('#gform-settings button[type="submit"], #gform-settings input[type="submit"]').last();
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),submit.click()]);
 await page.goto(gppUrl,{waitUntil:'domcontentloaded'});
 requireTrue(await select.inputValue()===mode&&snapshot().gpp?.effective===mode,'GPP_SAVE_NOT_RESTORED');
 requireTrue(snapshot().pgr.requested===prior,'GPP_SAVE_CHANGED_PGR_SETTING');
}
async function warning(page,expected,problem){
 const rsp=await page.goto(pgrUrl,{waitUntil:'domcontentloaded'});
 requireTrue(rsp?.ok(),'PGR_SETTINGS_NOT_READABLE');
 const box=page.locator('#pgr-g014-gpp-warning');
 requireTrue(await box.count()===1,'RECIPROCAL_WARNING_MISSING');
 const actual=await box.getAttribute('data-pgr-gpp-compatibility');
 const issue=await box.getAttribute('data-pgr-gpp-problem');
 requireTrue(actual===expected&&issue===problem,'RECIPROCAL_WARNING_WRONG_'+JSON.stringify({actual,issue,expected,problem}));
 requireTrue(await box.isVisible(),'RECIPROCAL_WARNING_NOT_VISIBLE');
 const heading=box.locator(':scope > p').first(), message=box.locator(':scope > p').nth(1);
 requireTrue(await heading.isVisible()&&(await heading.innerText()).includes('Inbox 1')&&
  await message.isVisible()&&(await message.innerText()).trim().length>0,'VISIBLE_WARNING_TEXT_MISSING');
 const details=box.locator('details'), summary=details.locator('summary');
 requireTrue(await details.count()===1&&await summary.count()===1&&await summary.isVisible(),'ACCESSIBLE_EVIDENCE_DETAIL_MISSING');
 requireTrue(!(await details.evaluate(el=>el.open)),'EVIDENCE_DETAIL_EXPECTED_COLLAPSED');
 await summary.scrollIntoViewIfNeeded();
 await summary.focus();
 requireTrue(await summary.evaluate(el=>el===document.activeElement),'EVIDENCE_DETAIL_FOCUS_MISSING');
 await summary.press('Enter');
 requireTrue(await details.evaluate(el=>el.open),'EVIDENCE_DETAIL_KEYBOARD_EXPANSION_FAILED');
 const paragraphs=details.locator(':scope > p');
 requireTrue(await paragraphs.count()===2&&await paragraphs.nth(0).isVisible()&&await paragraphs.nth(1).isVisible(),'EXPANDED_EVIDENCE_NOT_VISIBLE');
 const copy=await details.innerText();
 requireTrue(copy.includes('Inbox 1')&&copy.includes('Inbox 2'),'INBOX1_INBOX2_DISTINCTION_MISSING');
 await summary.press('Enter');
 requireTrue(!(await details.evaluate(el=>el.open)),'EVIDENCE_DETAIL_KEYBOARD_COLLAPSE_FAILED');
 const groups=page.locator('#pgr-g014-compatibility [role="group"][aria-label]');
 requireTrue(await groups.count()===2,'ORIGINAL_MODE_SCHEMATICS_MISSING');
 for(const group of await groups.all()) requireTrue(await group.isVisible()&&(await group.innerText()).trim().length>0,'ORIGINAL_MODE_SCHEMATIC_NOT_VISIBLE');
 report.cases.push({id:'warning-'+problem+'-'+report.cases.length,status:'PASS',verdict:actual,issue,
  visible_warning:true,keyboard_details:true,visible_schematics:true});
}

async function guidance(page,language,id){
 const r=await page.goto(pgrUrl,{waitUntil:'domcontentloaded'});
 requireTrue(r?.ok(),'G014_GUIDANCE_SETTINGS_NOT_LOADED_'+id);
 const warning=await page.locator('#pgr-g014-gpp-warning').textContent();
 // The general safe-action warning is a separate sibling BEFORE the reciprocal
 // notice. Scope to that sibling rather than matching unrelated admin notices.
 const generalWarning=await page.locator('#pgr-g014-gpp-warning')
  .evaluate(el=>el.previousElementSibling?.textContent||'');
 const technical=await page.locator('#pgr-g014-compatibility').textContent();
 const labels=await page.locator('#pgr-g014-compatibility [role="group"][aria-label]')
   .evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')).join(' '));
 const checkbox=await page.locator('label[for="pgr-g014-rtl-checkbox"]').textContent();
 const content=[generalWarning,warning,technical,labels,checkbox].join(' ');
 if(language==='fa_IR'){
  requireTrue(content.includes('هشدار سازگاری')&&content.includes('محدودهٔ شواهد')&&
   content.includes('فعال‌سازی RTL')&&/[؀-ۿ]/.test(labels)&&
   content.includes('اهداف نیازمند آزمون هستند، نه تضمین‌های اثبات‌شده')&&
   content.includes('در همهٔ تنظیمات، اندازه‌های صفحه یا بارگذاری‌های مجدد اثبات نشده‌اند'),'G014_PERSIAN_WARNING_INCOMPLETE_'+id);
 }else{
  const checks=[
   content.includes('RTL compatibility warning:'),
   content.includes('Evidence scope'),
   content.includes('Enable native Inbox RTL'),
   !/[\u0600-\u06ff]/.test(content),
   !/[\u0600-\u06ff]/.test(labels),
   content.includes('goals to verify, not proven guarantees.'),
   content.includes('not verified across all settings, viewports or reloads'),
   !content.includes('Header and rows aligned; saved layout preserved in the qualified GPP mode')
  ];
  requireTrue(checks.every(Boolean),
   'G014_ENGLISH_WARNING_INCOMPLETE_OR_PERSIAN_LEAK_'+id+'_signals_'+checks.map(Number).join(''));
 }
 report.cases.push({id:'g014-safety-copy-'+id,status:'PASS',language});
}
async function main(){
 const original=storedState();
 requireTrue(original.keys?.gpp==='gravityformsaddon_gravity-presentation-profiles_settings'&&original.keys?.pgr==='pgr_settings',
  'GPP_SETTINGS_FORMULA_NOT_QUALIFIED');
 report.cases.push({id:'source-qualified-exact-option-snapshots',status:'PASS',
  pgr_existed:original.options.pgr.exists,gpp_existed:original.options.gpp.exists,
  site_option_existed:original.options.site.exists,locale_existed:original.locale.exists});
 const browser=await chromium.launch({headless:true});
 report.chromium=browser.version();
 const context=await browser.newContext({viewport:{width:1280,height:800}});
 const page=await context.newPage();
 try{
  locales('fa_IR','fa_IR');
  await login(page,'runtime_admin',process.env.WU008_ADMIN_PASSWORD);
  const rows=[
   ['off','off','known_failure','ltr_grid_without_axis'],
   ['off','on','known_failure','native_admin_mobile_scroll'],
   ['on','off','known_failure','rtl_column_order_without_axis'],
   ['on','on','incompatible','rtl_with_ltr_axis']
  ];
  for(const [pgr,gpp,verdict,issue] of rows){
   await gppSave(page,gpp);
   await pgrSave(page,pgr);
   const s=snapshot();
   requireTrue(s.pgr.host==='admitted'&&s.gpp?.api_version===1&&s.gpp?.capability==='supported'&&s.gpp?.scope==='gravity_flow.inbox_1','STATUS_CONTRACT_UNSUPPORTED');
   await warning(page,verdict,issue);
  }
  // Actual site/admin language + accessible text, not PHP-only API assertions.
  await guidance(page,'fa_IR','fa-site-fa-admin');
  locales('en_US','en_US');
  await warning(page,'unknown','none');
  await guidance(page,'en_US','en-site-en-admin');
  locales('en_US','fa_IR');
  await warning(page,'known_failure','native_admin_mobile_touch');
  await guidance(page,'fa_IR','en-site-fa-admin');
  locales('fa_IR','en_US');
  await warning(page,'incompatible','rtl_with_ltr_axis');
  await guidance(page,'en_US','fa-site-en-admin');
  locales('en_US','ar');
  await warning(page,'unknown','none');
  await guidance(page,'en_US','en-site-ar-admin');
  locales('en_US','he_IL');
  await warning(page,'unknown','none');
  await guidance(page,'en_US','en-site-he-admin');
  locales('fa_IR','en_US');

  // GPP's native Add-On settings nonce must also reject a forged request.
  await page.goto(gppUrl,{waitUntil:'domcontentloaded'});
  const axis=page.locator('select[name="_gform_setting_inbox_axis_ltr"]');
  requireTrue(await axis.inputValue()==='on','GPP_NONCE_CONTROL_NEEDS_AXIS_ON');
  const gppNonce=page.locator('#gform-settings input[name="gform_settings_save_nonce"]');
  requireTrue(await gppNonce.count()===1,'GPP_NATIVE_NONCE_MISSING');
  await axis.selectOption('off');
  await gppNonce.evaluate(n=>n.remove());
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#gform-settings button[type="submit"], #gform-settings input[type="submit"]').last().click()]);
  checks('invalid-nonce-no-gpp-write','on',snapshot().gpp?.effective);

  // A missing nonce must never mutate PGR's option.
  await page.goto(pgrUrl,{waitUntil:'domcontentloaded'});
  const toggle=page.locator('input[name="pgr_settings[gravity_flow_inbox_rtl]"]');
  requireTrue(await toggle.isChecked(),'NONCE_CONTROL_NEEDS_PGR_ON');
  const nonce=page.locator('form[action="options.php"] input[name="_wpnonce"]');
  requireTrue(await nonce.count()===1,'NATIVE_SETTINGS_NONCE_MISSING');
  await toggle.uncheck();
  await nonce.evaluate(n=>n.remove());
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('form[action="options.php"] input[type="submit"]').first().click()]);
  checks('invalid-nonce-no-pgr-write','on',snapshot().pgr.requested);

  // Missing/inactive provider must give UNKNOWN without fatal or foreign writes.
  wp('plugin','deactivate','gravity-presentation-profiles');
  checks('inactive-gpp-removed','absent',snapshot().gpp===null?'absent':'present');
  await warning(page,'unknown','none');
  wp('plugin','activate','gravity-presentation-profiles');
  checks('gpp-recovered','supported',snapshot().gpp?.capability);

  // Unsupported Flow version/presence is UNKNOWN even with GPP ON.
  wp('plugin','deactivate','gravityflow');
  await warning(page,'unknown','none');
  wp('plugin','activate','gravityflow');
  checks('flow-host-recovered','admitted',snapshot().pgr.host);

  // WordPress must reject settings for a subscriber, not only an anonymous user.
  const denied=await browser.newContext();
  try{
   const anon=await denied.newPage();
   await anon.goto(pgrUrl,{waitUntil:'domcontentloaded'});
   checks('anonymous-access-denied',true,anon.url().includes('wp-login.php'));
  }finally{await denied.close();}
  // A logged-in subscriber cannot read either plugin settings or trigger UI.
  if(process.env.WU008_VIEWER_PASSWORD){
   const viewerContext=await browser.newContext();
   try{
    const viewer=await viewerContext.newPage();
    await login(viewer,'g014_reciprocal_viewer',process.env.WU008_VIEWER_PASSWORD);
    await viewer.goto(pgrUrl,{waitUntil:'domcontentloaded'});
    checks('subscriber-pgr-settings-denied',0,await viewer.locator('#pgr-g014-gpp-warning, #pgr-g014-rtl-checkbox').count());
    await viewer.goto(gppUrl,{waitUntil:'domcontentloaded'});
    checks('subscriber-gpp-settings-denied',0,await viewer.locator('select[name="_gform_setting_inbox_axis_ltr"]').count());
    // These are REAL Subscriber POSTs with valid nonces for that session.
    // Admin saves above are the positive controls for both endpoints.
    const pgrNonce=await subscriberNonce(viewerContext,'pgr_settings_group-options');
    checks('subscriber-pgr-session-nonce-valid',true,pgrNonce.length===10);
    const beforePgr=storedState().options;
    requireTrue(snapshot().pgr.requested==='on','UNMEANINGFUL_PGR_NEGATIVE_WRITE');
    const pgrHttp=await subscriberPost(viewerContext,origin+'/wp-admin/options.php',{
     action:'update',option_page:'pgr_settings_group',_wpnonce:pgrNonce,
     'pgr_settings[gravity_flow_inbox_rtl]':'0','pgr_settings[default_force_english]':'0',
    },'id="pgr-g014-gpp-warning"');
    requireTrue(JSON.stringify(storedState().options)===JSON.stringify(beforePgr),'SUBSCRIBER_PGR_CHANGED_OPTIONS');
    report.cases.push({id:'subscriber-valid-nonce-pgr-write-denied',status:'PASS',http_status:pgrHttp});
    const gppNonce=await subscriberNonce(viewerContext,'gform_settings_save');
    checks('subscriber-gpp-session-nonce-valid',true,gppNonce.length===10);
    const beforeGpp=storedState().options;
    requireTrue(snapshot().gpp?.effective==='on','UNMEANINGFUL_GPP_NEGATIVE_WRITE');
    const gppHttp=await subscriberPost(viewerContext,gppUrl,{
     'gform-settings-save':'save',gform_settings_save_nonce:gppNonce,
     _gform_setting_inbox_axis_ltr:'off',
    },'name="_gform_setting_inbox_axis_ltr"');
    requireTrue(JSON.stringify(storedState().options)===JSON.stringify(beforeGpp),'SUBSCRIBER_GPP_CHANGED_OPTIONS');
    report.cases.push({id:'subscriber-valid-nonce-gpp-write-denied',status:'PASS',http_status:gppHttp});

   }finally{await viewerContext.close();}
  }else throw Error('ENVIRONMENT_VIEWER_PASSWORD_MISSING');
  report.cases.push({id:'source-read-only-and-independent-switches',status:'PASS'});
  report.status='PASS';
 }catch(e){report.status='FAIL';report.failure=String(e.message||e).slice(0,900);process.exitCode=1;}

 finally{
  const cleanupFailures=[];
  // Never swallow a plugin/option/locale restoration failure.
  try{restorePlugins(original);report.cases.push({id:'original-plugin-activation-restored',status:'PASS'});}
  catch(e){cleanupFailures.push('plugins:'+String(e.message||e).slice(0,130));}
  try{restoreStored(original);}catch(e){cleanupFailures.push('store:'+String(e.message||e).slice(0,130));}
  try{
   const after=storedState();
   requireTrue(JSON.stringify(after.options.pgr)===JSON.stringify(original.options.pgr),'PGR_EXACT_OPTION_READBACK_FAILED');
   report.cases.push({id:'original-pgr-option-existence-value-restored',status:'PASS'});
   requireTrue(JSON.stringify(after.options.gpp)===JSON.stringify(original.options.gpp),'GPP_EXACT_OPTION_READBACK_FAILED');
   report.cases.push({id:'original-gpp-option-existence-value-restored',status:'PASS'});
   requireTrue(JSON.stringify(after.options.site)===JSON.stringify(original.options.site)&&
    JSON.stringify(after.locale)===JSON.stringify(original.locale),'LOCALE_EXACT_READBACK_FAILED');
   report.cases.push({id:'original-admin-locale-and-site-restored',status:'PASS'});
   requireTrue(JSON.stringify(after.plugins)===JSON.stringify(original.plugins),'PLUGIN_EXACT_READBACK_FAILED');
  }catch(e){cleanupFailures.push('readback:'+String(e.message||e).slice(0,140));}
  try{await context.close();await browser.close();}catch(e){cleanupFailures.push('close:'+String(e.message||e).slice(0,100));}
  if(cleanupFailures.length){report.status='FAIL';report.failure='TEST_CLEANUP_NOT_PROVEN: '+cleanupFailures.join(' | ');process.exitCode=1;}
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  if(report.status!=='PASS')console.error('PGR_G014_RECIPROCAL_BROWSER_FAIL '+report.failure);
  else console.log('PGR_G014_RECIPROCAL_BROWSER_PASS cases='+report.cases.length);
 }

}
await main();
