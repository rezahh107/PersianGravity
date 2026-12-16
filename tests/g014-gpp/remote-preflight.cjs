'use strict';
// Authorized synthetic fixture only; never emit target URL, account, page HTML or raw errors.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
async function main() {
  const raw = process.env.PGR_DEMO_URL;
  const user = process.env.PGR_DEMO_USERNAME;
  const password = process.env.PGR_DEMO_PASSWORD;
  if (!raw || !user || !password) throw Error('MISSING_DEMO_CONFIGURATION');
  let base;
  try { base = new URL(raw); } catch { throw Error('INVALID_DEMO_BASE_URL'); }
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || base.port ||
      !/^[a-z0-9.-]+$/i.test(base.hostname) || !/[a-z]/i.test(base.hostname) || !base.hostname.includes('.') ||
      base.hostname.endsWith('.localhost') || base.hostname.endsWith('.local')) throw Error('INVALID_DEMO_BASE_URL');
  base.pathname = base.pathname.replace(/\/+$/, '') + '/';
  // Accept the ordinary site root, wp-admin/ or wp-login.php URL without changing the origin.
  for (const suffix of ['wp-admin/', 'wp-login.php/']) {
    if (base.pathname.endsWith('/' + suffix)) {
      base.pathname = base.pathname.slice(0, -suffix.length);
      console.log('DEMO_BASE_NORMALIZED_FROM_ADMIN_OR_LOGIN');
      break;
    }
  }
  const url = path => new URL(path, base).href;
  const browser = await chromium.launch({headless:true});
  let stage = 'NETWORK_OR_LOGIN_PAGE';
  try {
    const context = await browser.newContext({serviceWorkers:'block'});
    // Credentials must never be sent to a different origin, including redirected login forms.
    let nativeUploadTarget = null;
    await context.route('**/*', async route => {
      try {
        const request=route.request(), target=new URL(request.url());
        if (target.origin !== base.origin) return route.abort();
        if (['GET','HEAD'].includes(request.method())) return route.continue();
        if (request.method()==='POST' && request.resourceType()==='fetch' && target.href===nativeUploadTarget) {
          nativeUploadTarget=null; // permit exactly one browser-generated request
          return route.continue();
        }
        return route.abort();
      } catch { return route.abort(); }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const sameOrigin = () => { if (new URL(page.url()).origin !== base.origin) throw Error('WRONG_ORIGIN'); };
    async function open(path) {
      let response;
      try {
        response = await page.goto(url(path), {waitUntil:'commit',timeout:25000});
      } catch (error) {
        const match = String(error.message).match(/net::(ERR_[A-Z_]+)/);
        const permitted = new Set(['ERR_NAME_NOT_RESOLVED','ERR_CONNECTION_TIMED_OUT','ERR_CONNECTION_REFUSED','ERR_CONNECTION_RESET','ERR_CERT_AUTHORITY_INVALID','ERR_CERT_COMMON_NAME_INVALID','ERR_ABORTED','ERR_TIMED_OUT','ERR_BLOCKED_BY_CLIENT','ERR_TOO_MANY_REDIRECTS','ERR_HTTP_RESPONSE_CODE_FAILURE']);
        console.log('DEMO_BROWSER_NAVIGATION stage=' + stage + ' error=' + (match && permitted.has(match[1]) ? match[1] : error.name === 'TimeoutError' ? 'TIMEOUT' : 'OTHER'));
        throw Error('NAVIGATION_FAILED');
      }
      sameOrigin();
      console.log('DEMO_BROWSER_HTTP stage=' + stage + ' status=' + (response ? response.status() : 0));
      if (!response || !response.ok()) throw Error('HTTP_NOT_OK');
      await page.waitForLoadState('domcontentloaded',{timeout:15000});
    }
    await open('wp-login.php');
    stage = 'NATIVE_LOGIN_FORM';
    const form = page.locator('#loginform');
    await form.waitFor({state:'visible'});
    const action = await form.evaluate(el => el.action);
    if (new URL(action).origin !== base.origin) throw Error('WRONG_LOGIN_ORIGIN');
    // Real browser session: native fields, cookie handling and no credential redirect.
    const actionUrl=new URL(action);
    if(actionUrl.href!==url('wp-login.php')) throw Error('UNEXPECTED_LOGIN_ACTION');
    await form.locator('#user_login').fill(user);
    await form.locator('#user_pass').fill(password);
    nativeUploadTarget=actionUrl.href;
    const logged=await form.evaluate(async(el,adminUrl)=>{
      const data=new FormData(el);
      data.set('redirect_to',adminUrl);
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
      try {
        const res=await fetch(el.action,{method:'POST',body:data,credentials:'same-origin',redirect:'manual',signal:controller.signal});
        return res.type==='opaqueredirect';
      } catch {return false;}
      finally {clearTimeout(timer);}
    },url('wp-admin/'));
    nativeUploadTarget=null;
    if(!logged) throw Error('NATIVE_BROWSER_LOGIN_NOT_REDIRECTED');
    stage = 'AUTHENTICATED_ADMIN';
    await open('wp-admin/');
    await page.locator('#wpadminbar').waitFor({state:'visible'});
    stage = 'GRAVITY_FORMS_ACTIVE';
    await open('wp-admin/plugins.php');
    const gf = page.locator('tr[data-plugin="gravityforms/gravityforms.php"].active');
    await gf.waitFor({state:'visible'});
    const info = await gf.locator('.plugin-version-author-uri').innerText();
    const version = info.match(/\b\d+\.\d+(?:\.\d+){0,3}\b/);
    if (!version) throw Error('GF_VERSION_UNREADABLE');
    console.log('REMOTE_HOST_AUTHENTICATED gravityforms=' + version[0] + ' chromium=' + browser.version());
    stage = 'PLUGIN_INVENTORY';
    const plugins = [
      ['FLOW','gravityflow/gravityflow.php'],
      ['PGR','persian-gravityforms/persian-gravityforms.php'],
      ['GPP','gravity-presentation-profiles/gravity-presentation-profiles.php']
    ];
    for (const [label,slug] of plugins) {
      const row = page.locator('tr[data-plugin="'+slug+'"]');
      const count = await row.count();
      if (count > 1) throw Error('AMBIGUOUS_PLUGIN_ROW');
      if (!count) { console.log('PGR_HOST_PLUGIN '+label+' present=false'); continue; }
      const active = await row.evaluate(el=>el.classList.contains('active'));
      const info = await row.locator('.plugin-version-author-uri').innerText();
      const version = info.match(/\b\d+\.\d+(?:\.\d+){0,3}\b/)?.[0] ?? 'unknown';
      console.log('PGR_HOST_PLUGIN '+label+' present=true active='+active+' version='+version);
    }
    const wpVersion = (await page.locator('#footer-upgrade').innerText().catch(()=> '')).match(/\b\d+\.\d+(?:\.\d+)?\b/)?.[0] ?? 'unknown';
    console.log('PGR_HOST_WORDPRESS version='+wpVersion);
    stage = 'NATIVE_UPLOAD_CAPABILITY';
    await open('wp-admin/plugin-install.php?tab=upload');
    const upload = page.locator('input[type=file][name=pluginzip]');
    console.log('PGR_HOST_UPLOAD_CONTROL present='+((await upload.count())===1));
    stage = 'NATIVE_EDITOR_CAPABILITY';
    await open('wp-admin/plugin-editor.php?file=persian-gravityforms%2Fpersian-gravityforms.php&plugin=persian-gravityforms%2Fpersian-gravityforms.php');
    console.log('PGR_HOST_EDITOR_CONTROL present='+((await page.locator('textarea#newcontent').count())===1));
    stage='NATIVE_SESSION_STABILITY';
    const inventory=async()=>{
      await open('wp-admin/plugins.php?pgr-readonly='+Math.random().toString(36).slice(2));
      return page.evaluate(()=>{
        const slugs=['gravityforms/gravityforms.php','gravityflow/gravityflow.php','persian-gravityforms/persian-gravityforms.php','gravity-presentation-profiles/gravity-presentation-profiles.php'];
        return slugs.map(slug=>{
          const row=document.querySelector('tr[data-plugin="'+slug+'"]');
          return {active:!!row?.classList.contains('active'),version:row?.querySelector('.plugin-version-author-uri')?.textContent?.match(/\b\d+\.\d+(?:\.\d+){0,3}\b/)?.[0]??'unknown'};
        });
      });
    };
    const observations=[];
    for(let i=0;i<3;i++){
      const state=await inventory();
      observations.push(state);
      console.log('PGR_HOST_INVENTORY_SAMPLE '+(i+1)+' versions='+state.map(x=>x.version).join(',')+' all_active='+state.every(x=>x.active));
    }
    const stable=observations.every(x=>JSON.stringify(x)===JSON.stringify(observations[0]));
    console.log('PGR_HOST_INVENTORY_STABILITY stable='+stable+' samples=3');
    stage='NATIVE_REST_SESSION';
    const session=await page.evaluate(async({nonceUrl,meUrl})=>{
      try{
        const n=await fetch(nonceUrl,{credentials:'same-origin',redirect:'manual',cache:'no-store'});
        const token=(await n.text()).trim();
        if(!n.ok||!(/^[a-z0-9]{10}$/i.test(token)))return {nonce:false,rest:false,status:n.status};
        const me=await fetch(meUrl,{headers:{'X-WP-Nonce':token},credentials:'same-origin',redirect:'manual',cache:'no-store'});
        let data;try{data=await me.json()}catch{}
        return {nonce:true,rest:me.ok&&Number.isSafeInteger(data?.id)&&data.id>0,status:me.status};
      }catch{return {nonce:false,rest:false,status:0};}
    },{nonceUrl:url('wp-admin/admin-ajax.php?action=rest-nonce'),meUrl:url('wp-json/wp/v2/users/me?_fields=id')});
    console.log('PGR_NATIVE_REST_SESSION nonce='+session.nonce+' authenticated='+session.rest+' http='+session.status);
    stage='NATIVE_SOURCE_READBACK';
    const expected=JSON.parse(readFileSync(process.env.PGR_EXPECTED_FINGERPRINT,'utf8'));
    const files=['persian-gravityforms.php','includes/class-pgr-gravity-flow-inbox-rtl.php','includes/pgr-gravity-flow-inbox-rtl-status.php','admin/class-pgr-admin.php','release-manifest.json'];
    let matches=0,unavailable=0;
    for(const file of files){
      try{
        const plugin='persian-gravityforms/persian-gravityforms.php';
        await open('wp-admin/plugin-editor.php?file='+encodeURIComponent('persian-gravityforms/'+file)+'&plugin='+encodeURIComponent(plugin));
        const editor=page.locator('textarea#newcontent');
        if(await editor.count()!==1 || !expected[file]){unavailable++;continue;}
        const body=await editor.inputValue();
        const digest=createHash('sha256').update(body,'utf8').digest('hex');
        if(digest===expected[file].sha256&&Buffer.byteLength(body,'utf8')===expected[file].bytes)matches++;
      }catch{unavailable++;}
    }
    console.log('PGR_NATIVE_SOURCE_READBACK matches='+matches+' total='+files.length+' unavailable='+unavailable+' scope=selected_text_files_only');
    stage='SESSION_OR_INVENTORY_UNSTABLE';
    if(!stable||!session.rest)throw Error('READONLY_DISCRIMINATOR_FAILED');
    console.log('PGR_NATIVE_SESSION_PROBE_PASS no_install no_fixture no_qualification');
  } catch { throw Error('REMOTE_HOST_PREFLIGHT_FAILED stage=' + stage); }
  finally { await browser.close(); }
}
main().catch(error => {
  const safe = /^(MISSING_DEMO_CONFIGURATION|INVALID_DEMO_BASE_URL|REMOTE_HOST_PREFLIGHT_FAILED stage=[A-Z_]+)$/.test(error.message) ? error.message : 'REMOTE_HOST_PREFLIGHT_FAILED setup';
  console.error(safe); process.exitCode = 1;
});
