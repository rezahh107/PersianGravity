'use strict';
// Authorized synthetic fixture only; never emit target URL, account, page HTML or raw errors.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { createHash, randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
const fail=code=>{throw new Error(code)};
const check=(v,code)=>{if(!v)fail(code)};
let origin;
async function observe(page,url,label){
 check(new URL(url).origin===origin,'UNEXPECTED_ORIGIN');
 const res=await page.goto(url,{waitUntil:'domcontentloaded'});check(res?.ok(),'GRID_HTTP_'+label);
 try{
  await page.locator('[data-js="gflow-inbox"] .ag-root-wrapper').first().waitFor({state:'visible',timeout:20000});
  await page.waitForFunction(()=>{
   const h=document.querySelector('[data-js="gflow-inbox"]');
   const cfg=window.gflow_config?.grids?.[h?.dataset.gridId]?.grid_options;
   return h?.querySelector('.ag-header-cell[col-id]')&&Array.isArray(cfg?.rowData)&&cfg.rowData.length>0&&h.querySelector('.ag-row[row-id]');
  },null,{timeout:20000});
 }catch{
  const landed=new URL(page.url()), intended=new URL(url);
  const d=await page.evaluate(()=>{
   const h=document.querySelector('[data-js="gflow-inbox"]');
   const root=h?.querySelector('.ag-root-wrapper');
   const cfg=window.gflow_config?.grids?.[h?.dataset.gridId]?.grid_options;
   const box=root?.getBoundingClientRect();
   const style=root?getComputedStyle(root):null;
   return {adminBody:document.body?.classList.contains('wp-admin')??false,
    adminMenu:!!document.querySelector('#adminmenu'),loginForm:!!document.querySelector('#loginform'),
    profileForm:!!document.querySelector('#your-profile'),
    inboxMenu:!!document.querySelector('#adminmenu a[href*="page=gravityflow-inbox"]'),
    host:!!h,gridId:!!h?.dataset.gridId,root:!!root,
    visible:!!box&&box.width>0&&box.height>0&&style?.visibility!=='hidden'&&style?.display!=='none',
    header:!!h?.querySelector('.ag-header-cell[col-id]'),
    globalConfig:!!window.gflow_config,matchedConfig:!!cfg,
    rowArray:Array.isArray(cfg?.rowData),nonempty:Array.isArray(cfg?.rowData)&&cfg.rowData.length>0,
    row:!!h?.querySelector('.ag-row[row-id]')};
  });
  const destination=landed.origin!==origin?'OTHER_ORIGIN':landed.pathname===intended.pathname&&landed.searchParams.get('page')===intended.searchParams.get('page')?'REQUESTED':landed.pathname.endsWith('/wp-admin/profile.php')?'PROFILE':landed.pathname.endsWith('/wp-login.php')?'LOGIN':landed.pathname.includes('/wp-admin/')?'OTHER_ADMIN':'FRONTEND';
  console.log('PGR_GRID_DISCRIMINATOR label='+label+' destination='+destination+' '+JSON.stringify(d));
  fail('GRID_SETTLE_'+label);
 }
 return page.evaluate(()=>{
  const h=document.querySelector('[data-js="gflow-inbox"]'),root=h.querySelector('.ag-root-wrapper');
  const cfg=window.gflow_config.grids[h.dataset.gridId].grid_options;
  return {mode:root.classList.contains('ag-rtl')?'rtl':root.classList.contains('ag-ltr')?'ltr':'unknown',
    has:Object.hasOwn(cfg,'enableRtl'),option:cfg.enableRtl??null,
    ids:cfg.rowData.map(r=>Number(r.id)).sort((a,b)=>a-b),columns:cfg.columnDefs.map(c=>c.field??null),
    actual_rows:h.querySelectorAll('.ag-center-cols-container .ag-row[row-id]').length};
 });
}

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
  origin=base.origin;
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


    const slug='pgr-g014-temporary-readback', helper=slug+'/'+slug+'.php';
    const product='persian-gravityforms/persian-gravityforms.php';
    const row=p=>page.locator('tr[data-plugin="'+p+'"]');
    const inventory=async()=>{
      await open('wp-admin/plugins.php');
      return page.locator('tr[data-plugin]').evaluateAll(rows=>rows.map(r=>[r.getAttribute('data-plugin'),r.classList.contains('active'),r.querySelector('.plugin-version-author-uri')?.textContent?.match(/\b\d+\.\d+(?:\.\d+){0,3}\b/)?.[0]??'unknown']).sort((a,b)=>a[0].localeCompare(b[0])));
    };
    stage='RECOVERY_INVENTORY';
    const before=await inventory();
    check(before.some(x=>x[0]===product&&x[1]&&x[2]==='5.0.1'),'BASELINE_VERSION');
    const existing=before.filter(x=>x[0]===helper);
    check(existing.length<=1,'HELPER_AMBIGUOUS');
    console.log('PGR_RECOVERY_HELPER present='+!!existing.length+' active='+!!existing[0]?.[1]);
    if(existing.length){
      // Previous execution reached HELPER_CLEANUP only after successful fixture cleanup.
      // Delete only the exact, known temporary plugin; never reinstall or touch others.
      stage='RECOVERY_HELPER_IDENTITY';
      await open('wp-admin/plugin-editor.php?file='+encodeURIComponent(helper)+'&plugin='+encodeURIComponent(helper));
      const editor=page.locator('textarea#newcontent');
      check(await editor.count()===1,'HELPER_EDITOR');
      const installed=Buffer.from(await editor.inputValue(),'utf8');
      const known=readFileSync('tests/g014-gpp/remote-readback.php');
      check(installed.equals(known),'HELPER_IDENTITY_MISMATCH');
      await inventory();
      if(await row(helper).evaluate(el=>el.classList.contains('active'))){
        stage='RECOVERY_DEACTIVATE';
        const a=row(helper).locator('a[href*="action=deactivate"]');
        check(await a.count()===1,'HELPER_DEACTIVATE_LINK');
        const target=new URL(await a.getAttribute('href'),page.url());
        check(target.origin===origin&&target.pathname===new URL('wp-admin/plugins.php',base).pathname&&target.searchParams.get('plugin')===helper&&target.searchParams.get('action')==='deactivate'&&target.searchParams.has('_wpnonce'),'HELPER_DEACTIVATE_TARGET');
        const reply=await context.request.get(target.href,{maxRedirects:0,timeout:30000});
        check([200,302,303].includes(reply.status()),'HELPER_DEACTIVATE_HTTP');
        await inventory();
        check(await row(helper).count()===1&&!await row(helper).evaluate(el=>el.classList.contains('active')),'HELPER_DEACTIVATE_READBACK');
      }
      stage='RECOVERY_DELETE';
      // Native confirmation link, when available, is authoritative. Otherwise use
      // the same native Ajax action used by the earlier successful cleanup.
      const nonce=await page.evaluate(()=>window._wpUpdatesSettings?.ajax_nonce??window.wp?.updates?.ajaxNonce);
      check(typeof nonce==='string'&&/^[a-z0-9]{10}$/i.test(nonce),'DELETE_NONCE');
      const target=url('wp-admin/admin-ajax.php');
      const reply=await context.request.post(target,{
        form:{action:'delete-plugin',_ajax_nonce:nonce,slug,plugin:helper},
        maxRedirects:0,timeout:45000
      });
      console.log('PGR_RECOVERY_DELETE_HTTP status='+reply.status());
      // Readback takes precedence over an ambiguous HTTP result; no blind retry.
      const afterDelete=await inventory();
      check(!afterDelete.some(x=>x[0]===helper),'HELPER_REMAINS');
    }
    stage='RECOVERY_VERIFY';
    const after=await inventory();
    check(JSON.stringify(before.filter(x=>x[0]!==helper))===JSON.stringify(after),'OTHER_PLUGIN_INVENTORY_CHANGED');
    console.log('PGR_RECOVERY_PASS helper_absent=true baseline_active=true other_inventory_preserved_during_recovery=true');
    // Legitimate existing administrator is a positive control for the native page;
    // no settings or task data is modified or logged.
    stage='ADMIN_POSITIVE_CONTROL';
    const requested=url('wp-admin/admin.php?page=gravityflow-inbox');
    const response=await page.goto(requested,{waitUntil:'domcontentloaded'});
    const landed=new URL(page.url()), intended=new URL(requested);
    const destination=landed.origin!==origin?'OTHER_ORIGIN':landed.pathname===intended.pathname&&landed.searchParams.get('page')===intended.searchParams.get('page')?'REQUESTED':landed.pathname.includes('/wp-admin/')?'OTHER_ADMIN':'FRONTEND';
    const d=await page.evaluate(()=>({adminBody:document.body?.classList.contains('wp-admin')??false,host:!!document.querySelector('[data-js="gflow-inbox"]'),inboxMenu:!!document.querySelector('#adminmenu a[href*="page=gravityflow-inbox"]')}));
    console.log('PGR_ADMIN_POSITIVE_CONTROL status='+Number(response?.status()??0)+' destination='+destination+' '+JSON.stringify(d));
    console.log('PGR_RECOVERY_CONTROL_COMPLETE no_candidate_install no_fixture_creation');
  }catch(error){
    const reason=String(error?.message??'');
    console.log('PGR_RECOVERY_FAILURE stage='+stage+' reason='+(/^[A-Z0-9_]{1,60}$/.test(reason)?reason:'UNCLASSIFIED'));
    throw Error('REMOTE_HOST_PREFLIGHT_FAILED stage='+stage);
  }finally{await browser.close();}
}
main().catch(error=>{
 const safe=/^(MISSING_DEMO_CONFIGURATION|INVALID_DEMO_BASE_URL|REMOTE_HOST_PREFLIGHT_FAILED stage=[A-Z0-9_]+)$/.test(error.message)?error.message:'REMOTE_HOST_PREFLIGHT_FAILED setup';
 console.error(safe);process.exitCode=1;
});
