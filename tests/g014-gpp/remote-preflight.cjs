'use strict';
// Authorized synthetic fixture only; never emit target URL, account, page HTML or raw errors.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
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
    // Native WP login, but never follow a redirect carrying the credential POST.
    const actionUrl = new URL(action);
    if (actionUrl.href !== url('wp-login.php')) throw Error('UNEXPECTED_LOGIN_ACTION');
    const hidden = await form.locator('input[type="hidden"][name]').evaluateAll(nodes =>
      Object.fromEntries(nodes.map(el => [el.name, el.value])));
    const response = await context.request.post(actionUrl.href, {
      form: {...hidden, log:user, pwd:password, 'wp-submit':'Log In', redirect_to:url('wp-admin/'), testcookie:'1'},
      maxRedirects:0, timeout:25000
    });
    if (![302,303].includes(response.status())) throw Error('LOGIN_REJECTED');
    const location = response.headers().location;
    if (!location) throw Error('LOGIN_REDIRECT_MISSING');
    const redirect = new URL(location, actionUrl);
    if (redirect.origin !== base.origin || !redirect.pathname.startsWith(new URL('wp-admin/',base).pathname)) throw Error('WRONG_LOGIN_REDIRECT');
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
    // The existing access probe succeeded on the previous run. The next bounded
    // operation verifies rollback source and actual PHP fixture APIs without changing PGR.
    stage = 'READBACK_PRECONDITIONS';
    const slug = 'pgr-g014-temporary-readback';
    const plugin = slug + '/' + slug + '.php';
    const expected = JSON.parse(readFileSync(process.env.PGR_EXPECTED_FINGERPRINT,'utf8'));
    const helperZip = readFileSync(process.env.PGR_READBACK_ZIP);
    const list = async () => {
      await open('wp-admin/plugins.php');
      return page.locator('tr[data-plugin]').evaluateAll(rows => rows.map(row =>
        [row.getAttribute('data-plugin'),row.classList.contains('active')]).sort((a,b)=>a[0].localeCompare(b[0])));
    };
    const row = () => page.locator('tr[data-plugin="'+plugin+'"]');
    const before = await list();
    if (before.some(x=>x[0]===plugin)) throw Error('READBACK_PLUGIN_ALREADY_PRESENT');
    const nonce = async () => page.evaluate(() => {
      const n = window._wpUpdatesSettings?.ajax_nonce ?? window.wp?.updates?.ajaxNonce;
      return typeof n === 'string' && /^[a-z0-9]{10}$/i.test(n) ? n : null;
    });
    if (!await nonce()) throw Error('NATIVE_DELETE_NONCE_UNAVAILABLE');
    async function pluginAction(action) {
      const a = row().locator('a[href*="action='+action+'"]');
      if (await a.count() !== 1) throw Error('NATIVE_ACTION_UNAVAILABLE');
      const target = new URL(await a.getAttribute('href'),page.url());
      if (target.origin !== base.origin || target.pathname !== new URL('wp-admin/plugins.php',base).pathname ||
          target.searchParams.get('action') !== action || target.searchParams.get('plugin') !== plugin ||
          !target.searchParams.has('_wpnonce')) throw Error('NATIVE_ACTION_TARGET_MISMATCH');
      const reply = await context.request.get(target.href,{maxRedirects:0,timeout:30000});
      if (![200,302,303].includes(reply.status())) throw Error('NATIVE_ACTION_FAILED');
      const redirect = reply.headers().location;
      if (redirect && new URL(redirect,target).origin !== base.origin) throw Error('NATIVE_ACTION_REDIRECT');
      await list();
    }
    let failure = null, result = null;
    try {
      stage = 'TEMP_READBACK_UPLOAD';
      await open('wp-admin/plugin-install.php?tab=upload');
      const form = page.locator('form').filter({has:page.locator('input[type=file][name=pluginzip]')});
      if (await form.count() !== 1) throw Error('UPLOAD_FORM_UNAVAILABLE');
      const target = new URL(await form.evaluate(el=>el.action),page.url());
      if (target.origin !== base.origin || target.pathname !== new URL('wp-admin/update.php',base).pathname ||
          target.searchParams.get('action') !== 'upload-plugin') throw Error('UPLOAD_TARGET_MISMATCH');
      const fields = await form.locator('input[type=hidden][name]').evaluateAll(nodes=>Object.fromEntries(nodes.map(el=>[el.name,el.value])));
      if (!fields._wpnonce) throw Error('UPLOAD_NONCE_MISSING');
      // Distinguish the prior APIRequest/route.fetch transport failures from a host refusal.
      // Browser-owned FormData retains native form fields and same-origin cookies.
      // Manual redirect mode never forwards the multipart request to a second URL.
      const fileInput=form.locator('input[type=file][name=pluginzip]');
      const submit=form.locator('#install-plugin-submit');
      if (await fileInput.count()!==1 || await submit.count()!==1) throw Error('UPLOAD_CONTROL_MISSING');
      await fileInput.setInputFiles({name:slug+'.zip',mimeType:'application/zip',buffer:helperZip});
      nativeUploadTarget=target.href;
      try {
        const response=await form.evaluate(async (el,expectedUrl)=>{
          if(el.action!==expectedUrl || new URL(el.action).origin!==location.origin) return {status:0,kind:'TARGET_MISMATCH'};
          const submitter=el.querySelector('#install-plugin-submit');
          if(!submitter) return {status:0,kind:'SUBMIT_MISSING'};
          const abort=new AbortController(), timer=setTimeout(()=>abort.abort(),60000);
          try {
            const res=await fetch(el.action,{method:'POST',body:new FormData(el,submitter),credentials:'same-origin',redirect:'manual',signal:abort.signal,cache:'no-store'});
            if(res.type==='opaqueredirect') return {status:0,kind:'REDIRECT_NOT_FOLLOWED'};
            const status=res.status;
            const html=await res.text();
            const doc=new DOMParser().parseFromString(html,'text/html');
            const msg=(doc.body?.textContent??'').toLowerCase();
            const kind=/sorry, you are not allowed|not have sufficient permissions|access denied|forbidden|not permitted/i.test(msg)?'DENIED':
              /are you sure you want to do this|link you followed has expired|nonce/i.test(msg)?'NONCE_OR_SESSION':
              /destination folder already exists|already installed/i.test(msg)?'EXISTING':
              /could not create directory|could not copy file|unable to locate wordpress|filesystem/i.test(msg)?'FILESYSTEM':
              /no valid plugins were found|incompatible archive|not a valid plugin/i.test(msg)?'INVALID_PACKAGE':
              /plugin installed successfully|successfully installed/i.test(msg)?'INSTALLED':
              status>=400?'HTTP_ERROR':'UNCLASSIFIED';
            return {status,kind};
          } catch {return {status:0,kind:'BROWSER_FETCH_FAILED'};}
          finally {clearTimeout(timer);}
        },target.href);
        sameOrigin();
        const kinds=new Set(['TARGET_MISMATCH','SUBMIT_MISSING','REDIRECT_NOT_FOLLOWED','DENIED','NONCE_OR_SESSION','EXISTING','FILESYSTEM','INVALID_PACKAGE','INSTALLED','HTTP_ERROR','UNCLASSIFIED','BROWSER_FETCH_FAILED']);
        console.log('PGR_NATIVE_UPLOAD_HTTP status='+(Number.isInteger(response.status)?response.status:0)+' kind='+(kinds.has(response.kind)?response.kind:'OTHER'));
        if(response.status!==200 || response.kind==='DENIED' || response.kind==='NONCE_OR_SESSION') throw Error('UPLOAD_HTTP_FAILED');
      } finally {nativeUploadTarget=null;}
      stage = 'TEMP_READBACK_ACTIVATE';
      await list();
      if (await row().count() !== 1) throw Error('UPLOAD_NOT_OBSERVED');
      if (!await row().evaluate(el=>el.classList.contains('active'))) await pluginAction('activate');
      if (!await row().evaluate(el=>el.classList.contains('active'))) throw Error('ACTIVATION_NOT_OBSERVED');
      stage = 'TEMP_READBACK_COMPARE';
      await open('wp-admin/tools.php?page=pgr-g014-readback');
      const payload = JSON.parse(await page.locator('#pgr-g014-readback').innerText());
      if (payload.status !== 'ok' || !payload.files || typeof payload.files !== 'object') throw Error('FINGERPRINT_UNAVAILABLE');
      const actualKeys = Object.keys(payload.files).sort(), expectedKeys = Object.keys(expected).sort();
      const different = [...new Set([...actualKeys,...expectedKeys])].filter(key=>
        !Object.hasOwn(payload.files,key) || !Object.hasOwn(expected,key) ||
        payload.files[key].sha256 !== expected[key].sha256 || payload.files[key].bytes !== expected[key].bytes);
      const safeVersion = v => typeof v==='string' && /^[0-9]+(?:\.[0-9]+){1,3}(?:[-+][A-Za-z0-9.-]+)?$/.test(v) ? v : 'unknown';
      console.log('PGR_HOST_EXACT_RUNTIME wp='+safeVersion(payload.wordpress)+' php='+safeVersion(payload.php)+' gf='+safeVersion(payload.gf)+' flow='+safeVersion(payload.flow)+' pgr='+safeVersion(payload.pgr));
      const methods=['add_form','add_entry','delete_form','delete_entry','add_step','process_workflow','get_inbox_entries'];
      const available=methods.filter(k=>payload.fixture_api?.[k]===true).length;
      console.log('PGR_HOST_FIXTURE_API available='+available+' required='+methods.length+' canonical_flow='+(payload.canonical_flow===true)+' pgr_status='+(payload.status_api===true)+' gpp_status='+(payload.gpp_status_api===true)+' multisite='+(payload.multisite===true));
      result = {match:different.length===0,actual:actualKeys.length,expected:expectedKeys.length,different:different.length,api:available===methods.length&&payload.canonical_flow===true};
      console.log('PGR_RESTORE_FINGERPRINT match='+result.match+' actual_files='+result.actual+' expected_files='+result.expected+' different_files='+result.different);
    } catch (error) {
      failure=stage;
      const permitted=new Set(['UPLOAD_FORM_UNAVAILABLE','UPLOAD_TARGET_MISMATCH','UPLOAD_NONCE_MISSING',
        'UPLOAD_CONTROL_MISSING','UPLOAD_HTTP_FAILED','UPLOAD_NOT_OBSERVED','NATIVE_ACTION_UNAVAILABLE',
        'NATIVE_ACTION_TARGET_MISMATCH','NATIVE_ACTION_FAILED','NATIVE_ACTION_REDIRECT',
        'ACTIVATION_NOT_OBSERVED','FINGERPRINT_UNAVAILABLE']);
      const reason=permitted.has(error?.message)?error.message:error?.name==='TimeoutError'?'TIMEOUT':'OTHER';
      console.log('PGR_TEMP_READBACK_FAIL_REASON stage='+stage+' reason='+reason);
    }
    finally {
      stage='TEMP_READBACK_CLEANUP';
      await list();
      if (await row().count()===1) {
        if (await row().evaluate(el=>el.classList.contains('active'))) await pluginAction('deactivate');
        if (await row().evaluate(el=>el.classList.contains('active'))) throw Error('HELPER_STILL_ACTIVE');
        const n=await nonce();
        if (!n) throw Error('DELETE_NONCE_MISSING');
        const response=await context.request.post(url('wp-admin/admin-ajax.php'),{
          form:{action:'delete-plugin',_ajax_nonce:n,slug,plugin},maxRedirects:0,timeout:45000
        });
        if (!response.ok() || (await response.json()).success!==true) throw Error('HELPER_DELETE_FAILED');
      }
      const after=await list();
      if (after.some(x=>x[0]===plugin)||JSON.stringify(after)!==JSON.stringify(before)) throw Error('PLUGIN_LIST_RESTORE_MISMATCH');
      console.log('PGR_TEMP_READBACK_CLEANUP_PASS plugin_absent=true original_plugin_list_preserved=true');
    }
    if (failure) {stage=failure;throw Error('READBACK_FAILED');}
    stage='RESTORE_FINGERPRINT';
    if (!result?.match || !result?.api) throw Error('RESTORE_OR_FIXTURE_API_NOT_READY');
    console.log('PGR_G014_RESTORE_PREFLIGHT_PASS exact_original_tree=true fixture_api=true no_pgr_install no_data_fixture no_qualification');
  } catch { throw Error('REMOTE_HOST_PREFLIGHT_FAILED stage=' + stage); }
  finally { await browser.close(); }
}
main().catch(error => {
  const safe = /^(MISSING_DEMO_CONFIGURATION|INVALID_DEMO_BASE_URL|REMOTE_HOST_PREFLIGHT_FAILED stage=[A-Z_]+)$/.test(error.message) ? error.message : 'REMOTE_HOST_PREFLIGHT_FAILED setup';
  console.error(safe); process.exitCode = 1;
});
