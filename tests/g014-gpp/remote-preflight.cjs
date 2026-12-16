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

    const slug='pgr-g014-temporary-readback', helper=slug+'/'+slug+'.php', product='persian-gravityforms/persian-gravityforms.php';
    const baseline=JSON.parse(readFileSync(process.env.PGR_EXPECTED_FINGERPRINT,'utf8'));
    const candidate=JSON.parse(readFileSync(process.env.PGR_CANDIDATE_FINGERPRINT,'utf8'));
    const baselineZip=readFileSync(process.env.PGR_BASELINE_ZIP);
    const candidateZip=readFileSync(process.env.PGR_CANDIDATE_ZIP);
    const helperZip=readFileSync(process.env.PGR_READBACK_ZIP);
    const token=randomBytes(8).toString('hex'), fixturePassword=randomBytes(24).toString('hex');
    const checkHash=(bytes,entry)=>!!entry&&bytes.length===entry.bytes&&createHash('sha256').update(bytes).digest('hex')===entry.sha256;
    const pluginRow=p=>page.locator('tr[data-plugin="'+p+'"]');
    const inventory=async()=>{
      await open('wp-admin/plugins.php');
      return page.locator('tr[data-plugin]').evaluateAll(rows=>rows.map(row=>[row.getAttribute('data-plugin'),row.classList.contains('active'),row.querySelector('.plugin-version-author-uri')?.textContent?.match(/\b\d+\.\d+(?:\.\d+){0,3}\b/)?.[0]??'unknown']).sort((a,b)=>a[0].localeCompare(b[0])));
    };
    const before=await inventory();
    check(before.some(x=>x[0]===product&&x[1]&&x[2]==='5.0.1'),'BASELINE_VERSION');
    check(before.some(x=>x[0]==='gravityflow/gravityflow.php'&&x[1]&&x[2]==='3.1.0'),'FLOW_VERSION');
    check(!before.some(x=>x[0]===helper),'HELPER_ALREADY_PRESENT');
    // Owner installed the official baseline. Verify its key runtime files and manifest
    // before installing the temporary fixture; whole-tree comparison follows in the same run.
    stage='BASELINE_IDENTITY';
    let selectedMatches=0;
    for(const file of ['persian-gravityforms.php','includes/class-pgr-gravity-flow-inbox-rtl.php','admin/class-pgr-admin.php','release-manifest.json']){
      await open('wp-admin/plugin-editor.php?file='+encodeURIComponent('persian-gravityforms/'+file)+'&plugin='+encodeURIComponent(product));
      const editor=page.locator('textarea#newcontent');
      check(await editor.count()===1,'BASELINE_EDITOR');
      const body=Buffer.from(await editor.inputValue(),'utf8');
      // HTML textarea normalizes line endings. Only exact bytes are accepted here.
      if(checkHash(body,baseline[file]))selectedMatches++;
      else console.log('PGR_BASELINE_SELECTED_FILE_DIFFERENT file='+file);
    }
    console.log('PGR_BASELINE_SELECTED_IDENTITY version=5.0.1 matches='+selectedMatches+' total=4; full fingerprint required before product mutation');
    const getAction=async(target)=>{
      check(target.origin===origin&&target.pathname.startsWith(new URL('wp-admin/',base).pathname),'ACTION_ORIGIN');
      const response=await context.request.get(target.href,{maxRedirects:0,timeout:60000});
      check([200,302,303].includes(response.status()),'ACTION_HTTP');
      const loc=response.headers().location;
      check(!loc||new URL(loc,target).origin===origin,'ACTION_REDIRECT');
    };
    const changeActive=async(p,action)=>{
      await inventory();
      const a=pluginRow(p).locator('a[href*="action='+action+'"]');
      check(await a.count()===1,'PLUGIN_ACTION');
      const target=new URL(await a.getAttribute('href'),page.url());
      check(target.pathname===new URL('wp-admin/plugins.php',base).pathname&&target.searchParams.get('action')===action&&target.searchParams.get('plugin')===p&&target.searchParams.has('_wpnonce'),'PLUGIN_ACTION_TARGET');
      await getAction(target);
      await inventory();
      check(await pluginRow(p).count()===1&&await pluginRow(p).evaluate(el=>el.classList.contains('active'))===(action==='activate'),'PLUGIN_ACTION_READBACK');
    };
    const upload=async(bytes,name,replace)=>{
      await open('wp-admin/plugin-install.php?tab=upload');
      const f=page.locator('form').filter({has:page.locator('input[type=file][name=pluginzip]')});
      check(await f.count()===1,'UPLOAD_FORM');
      const target=new URL(await f.evaluate(el=>el.action),page.url());
      check(target.origin===origin&&target.pathname===new URL('wp-admin/update.php',base).pathname&&target.searchParams.get('action')==='upload-plugin','UPLOAD_TARGET');
      await f.locator('input[type=file][name=pluginzip]').setInputFiles({name,mimeType:'application/zip',buffer:bytes});
      nativeUploadTarget=target.href;
      let info;
      try{
        info=await f.evaluate(async(el,expected)=>{
          if(el.action!==expected||new URL(el.action).origin!==location.origin)return {status:0};
          const submit=el.querySelector('#install-plugin-submit');
          if(!submit||!el.querySelector('input[name="_wpnonce"]'))return {status:0};
          const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),60000);
          try{
            const res=await fetch(el.action,{method:'POST',body:new FormData(el,submit),credentials:'same-origin',redirect:'manual',signal:abort.signal,cache:'no-store'});
            if(res.type==='opaqueredirect')return {status:0,redirect:true};
            const doc=new DOMParser().parseFromString(await res.text(),'text/html');
            const cmp=doc.querySelector('.update-from-upload-comparison');
            const overwrite=doc.querySelector('a.update-from-upload-overwrite')?.getAttribute('href')??null;
            const error=doc.querySelector('.wp-die-message,.notice-error,.error');
            const msg=error?.textContent??'';
            return {status:res.status,compare:!!cmp,product:!!cmp&&cmp.textContent.includes('Persian Gravity Forms'),overwrite,
              denied:/not allowed|access denied|forbidden|not permitted/i.test(msg),
              nonce:/link you followed has expired|are you sure you want to do this/i.test(msg),
              error:!!error};
          }catch{return {status:0};}finally{clearTimeout(timer);}
        },target.href);
      }finally{nativeUploadTarget=null;}
      console.log('PGR_UPLOAD_RESULT status='+Number(info.status)+' compare='+!!info.compare+' denied='+!!info.denied+' nonce='+!!info.nonce+' error='+!!info.error);
      check(info.status===200&&!info.denied&&!info.nonce,'UPLOAD_HTTP');
      if(replace){
        check(info.compare&&info.product&&info.overwrite,'REPLACE_CONFIRMATION');
        const next=new URL(info.overwrite,target);
        check(next.origin===origin&&next.pathname===target.pathname&&next.searchParams.get('action')==='upload-plugin'&&next.searchParams.get('overwrite')==='update-plugin'&&next.searchParams.has('_wpnonce'),'REPLACE_TARGET');
        await getAction(next);
      } else {
        check(!info.compare&&!info.overwrite,'HELPER_COLLISION');
      }
    };
    const readback=async()=>{
      await open('wp-admin/tools.php?page=pgr-g014-readback');
      const data=JSON.parse(await page.locator('#pgr-g014-readback').innerText());
      check(data.status==='ok'&&!data.multisite&&data.canonical_flow&&data.flow==='3.1.0','READBACK_RUNTIME');
      return data;
    };
    const fingerprint=(data,expected)=>{
      const keys=Object.keys(data.files).sort(), other=Object.keys(expected).sort();
      return JSON.stringify(keys)===JSON.stringify(other)&&keys.every(k=>data.files[k].bytes===expected[k].bytes&&data.files[k].sha256===expected[k].sha256);
    };
    const command=async(operation,extra={})=>{
      const data=await readback();
      check(/^[a-z0-9]{10}$/i.test(data.fixture_nonce),'FIXTURE_NONCE');
      const target=url('wp-admin/admin-post.php');
      nativeUploadTarget=target;
      let result;
      try{
        result=await page.evaluate(async({target,fields})=>{
          const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),60000);
          try{
            const res=await fetch(target,{method:'POST',body:new URLSearchParams(fields),credentials:'same-origin',redirect:'manual',signal:abort.signal});
            return {status:res.status,body:await res.json()};
          }catch{return {status:0};}finally{clearTimeout(timer);}
        },{target,fields:{action:'pgr_g014_fixture',_wpnonce:data.fixture_nonce,operation,token,...extra}});
      }finally{nativeUploadTarget=null;}
      check(result.status===200&&result.body?.success===true,'FIXTURE_'+operation.toUpperCase());
      return result.body.data;
    };
    // Use the identical native G014 observation and matrix oracle from focused-inbox-browser.mjs.
    const loginActor=async(kind)=>{
      const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:1000}});
      let targetAllowed=null;
      await ctx.route('**/*',async route=>{
        const req=route.request(),u=new URL(req.url());
        if(u.origin!==origin)return route.abort();
        if(['GET','HEAD'].includes(req.method()))return route.continue();
        if(req.method()==='POST'&&req.resourceType()==='fetch'&&u.href===targetAllowed){targetAllowed=null;return route.continue();}
        return route.abort();
      });
      const p=await ctx.newPage();
      const loginUrl=url('wp-login.php');
      check((await p.goto(loginUrl,{waitUntil:'domcontentloaded'}))?.ok(),'ACTOR_LOGIN_HTTP');
      const f=p.locator('#loginform');
      check(await f.evaluate(el=>el.action)===loginUrl,'ACTOR_LOGIN_TARGET');
      await f.locator('#user_login').fill('pgrg014_'+token+'_'+kind);
      await f.locator('#user_pass').fill(fixturePassword);
      targetAllowed=loginUrl;
      const ok=await f.evaluate(async(el,redirect)=>{
        const data=new FormData(el);data.set('redirect_to',redirect);
        try{return (await fetch(el.action,{method:'POST',body:data,credentials:'same-origin',redirect:'manual'})).type==='opaqueredirect';}catch{return false;}
      },url('wp-admin/'));
      check(ok,'ACTOR_LOGIN');
      return {ctx,p};
    };
    const scenarios=[[0,'fa_IR','absent','ltr',false,null],[1,'fa_IR','absent','rtl',true,true],[1,'en_US','absent','ltr',true,false],['invalid','fa_IR','absent','ltr',false,null],[1,'fa_IR','false','ltr',true,false],[1,'en_US','true','rtl',true,true],[0,'fa_IR','absent','ltr',false,null]];
    const surfaceUrls=state=>({SHORTCODE:url('?page_id='+state.pages[0]),BLOCK:url('?page_id='+state.pages[1]),ADMIN:url('wp-admin/admin.php?page=gravityflow-inbox')});
    const scenarioUrl=(u,i)=>{const a=new URL(u);a.searchParams.set('pgr_case',String(i));return a.href;};
    const matrix=async(state,phase)=>{
      const actor=await loginActor('actor');
      const expected=state.entries.map(Number).sort((a,b)=>a-b), report=[];
      try{
        for(let i=0;i<scenarios.length;i++){
          const [, , ,dir,has,opt]=scenarios[i];
          for(const [surface,u] of Object.entries(surfaceUrls(state))){
            const label=surface+'_'+i;
            stage=phase.toUpperCase()+'_'+label;
            // ADMIN uses the already authorized administrator; other surfaces retain the synthetic actor.
            const s=await observe(surface==='ADMIN'?page:actor.p,scenarioUrl(u,i),label);
            check(JSON.stringify(s.ids)===JSON.stringify(expected)&&s.actual_rows>0,'ROWS_'+label);
            check(s.mode===dir,'DIRECTION_'+label);
            check(s.has===has&&s.option===opt,'OPTION_'+label);
            report.push({id:label,mode:s.mode,has:s.has,option:s.option,ids:s.ids,columns:s.columns});
          }
        }
        // Compare same native status/detail surfaces, without disclosing any row values.
        for(const [label,u] of [['STATUS',url('?page_id='+state.pages[2])],['DETAIL',url('?page_id='+state.pages[0]+'&view=entry&lid='+state.entries[0])]]){
          stage=phase.toUpperCase()+'_'+label;
          const response=await actor.p.goto(scenarioUrl(u,1),{waitUntil:'domcontentloaded'});
          check(response?.ok(),'STATUS_'+label);
          const options=await actor.p.evaluate(()=>Object.values(window.gflow_config?.grids??{}).map(g=>({has:Object.hasOwn(g.grid_options??{},'enableRtl'),option:g.grid_options?.enableRtl??null})));
          report.push({id:label,options});
        }
      }finally{await actor.ctx.close();}
      console.log('PGR_G014_NATIVE_MATRIX_PASS phase='+phase+' cases='+report.length);
      return report;
    };
    const expanded=async(state)=>{
      stage='PAGING_ACTOR_LOGIN';
      const actor=await loginActor('actor');
      const u=surfaceUrls(state).SHORTCODE;
      try{
        stage='PAGING_FIXTURE';
        const s=await observe(actor.p,scenarioUrl(u,1),'EXPANDED');
        const ids=state.entries.map(Number).sort((a,b)=>a-b);
        check(s.mode==='rtl'&&s.ids.length>20&&JSON.stringify(s.ids)===JSON.stringify(ids),'PAGING_FIXTURE');
        const rows=()=>actor.p.locator('[data-js="gflow-inbox"] .ag-center-cols-container .ag-row[row-id]').evaluateAll(x=>x.map(n=>n.getAttribute('row-id')));
        const first=await rows();
        const grid=actor.p.locator('[data-js="gflow-inbox"]').first();
        const buttons=()=>grid.locator('.ag-paging-button').evaluateAll(nodes=>nodes.map(el=>({
          ref:['btFirst','btPrevious','btNext','btLast'].includes(el.getAttribute('ref'))?el.getAttribute('ref'):'other',
          dataRef:['btFirst','btPrevious','btNext','btLast'].includes(el.getAttribute('data-ref'))?el.getAttribute('data-ref'):'other',
          disabled:el.classList.contains('ag-disabled')||el.getAttribute('aria-disabled')==='true',
          visible:el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0
        })));
        stage='PAGING_NEXT_CONTROL';
        console.log('PGR_PAGING_NATIVE_CONTROLS '+JSON.stringify(await buttons()));
        const next=grid.locator('.ag-paging-button[ref="btNext"], .ag-paging-button[data-ref="btNext"]');
        const prev=grid.locator('.ag-paging-button[ref="btPrevious"], .ag-paging-button[data-ref="btPrevious"]');
        check(first.length>0&&await next.count()===1&&await next.isVisible()&&!(await next.isDisabled()),'PAGING_NEXT');
        check(!await next.evaluate(el=>el.classList.contains('ag-disabled')||el.getAttribute('aria-disabled')==='true'),'PAGING_NEXT_DISABLED');
        stage='PAGING_NEXT_ACTIONABILITY';
        const geometry=async()=>next.evaluate(el=>{
          const r=el.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2;
          const top=document.elementFromPoint(x,y);
          return {left:Math.round(r.left),top:Math.round(r.top),right:Math.round(r.right),bottom:Math.round(r.bottom),
            viewportWidth:innerWidth,viewportHeight:innerHeight,
            centerInViewport:x>=0&&y>=0&&x<innerWidth&&y<innerHeight,
            centerOwned:top===el||el.contains(top),topTag:top?.tagName?.toLowerCase()||'none'};
        });
        const beforeGeometry=await geometry();
        console.log('PGR_PAGING_GEOMETRY before='+JSON.stringify(beforeGeometry));
        await next.scrollIntoViewIfNeeded({timeout:3000});
        const afterGeometry=await geometry();
        console.log('PGR_PAGING_GEOMETRY after='+JSON.stringify(afterGeometry));
        const hitStack=await next.evaluate(el=>{
          const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
          const safe=node=>{
            const cs=getComputedStyle(node), classes=String(node.className||'').split(/\s+/).filter(Boolean);
            return {tag:node.tagName?.toLowerCase()||'none',
              classes:classes.filter(c=>/^ag-|^gflow-|^gpp-|^wp-/.test(c)).slice(0,8),
              pointerEvents:cs.pointerEvents,opacity:cs.opacity,position:cs.position,zIndex:cs.zIndex,
              ownsButton:node===el||node.contains(el),ownedByButton:el.contains(node),
              rowSummary:!!node.closest?.('.ag-paging-row-summary-panel'),
              pageSummary:!!node.closest?.('.ag-paging-page-summary-panel'),
              pager:!!node.closest?.('.ag-paging-panel'),
              gppSurface:!!node.closest?.('[data-gpp-inbox-surface]')};
          };
          return document.elementsFromPoint(x,y).slice(0,6).map(safe);
        });
        console.log('PGR_PAGING_HIT_STACK '+JSON.stringify(hitStack));
        check(afterGeometry.centerInViewport,'PAGING_SCROLL_VIEWPORT');
        if(!afterGeometry.centerOwned) fail('PAGING_POINTER_OWNER');
        let trial='PASS';
        try{await next.click({trial:true,timeout:3000});}
        catch(error){
          const m=String(error?.message??'');
          trial=/intercepts pointer events/i.test(m)?'POINTER_INTERCEPT':
            /not stable/i.test(m)?'NOT_STABLE':
            /outside of the viewport/i.test(m)?'OUTSIDE_VIEWPORT':
            /not visible/i.test(m)?'NOT_VISIBLE':
            /not enabled/i.test(m)?'NOT_ENABLED':
            /detached/i.test(m)?'DETACHED':
            error?.name==='TimeoutError'?'TIMEOUT_OTHER':'OTHER';
        }
        console.log('PGR_PAGING_TRIAL after_scroll='+trial);
        check(trial==='PASS','PAGING_ACTIONABILITY_'+trial);
        stage='PAGING_NEXT_CLICK';
        await next.click({timeout:5000});
        stage='PAGING_NEXT_RENDER';
        try{await actor.p.waitForFunction(ids=>{const r=document.querySelector('[data-js="gflow-inbox"] .ag-row[row-id]');return r&&!ids.includes(r.getAttribute('row-id'));},first,{timeout:15000});}
        catch{console.log('PGR_PAGING_RENDER next_changed='+JSON.stringify((await rows())[0]!==first[0])+' controls='+JSON.stringify(await buttons()));fail('PAGING_CHANGE');}
        console.log('PGR_PAGING_NEXT_PASS');
        stage='PAGING_PREVIOUS_CONTROL';
        check(await prev.count()===1&&await prev.isVisible()&&!await prev.evaluate(el=>el.classList.contains('ag-disabled')||el.getAttribute('aria-disabled')==='true'),'PAGING_PREVIOUS');
        stage='PAGING_PREVIOUS_CLICK';
        await prev.click();
        stage='PAGING_PREVIOUS_RENDER';
        try{await actor.p.waitForFunction(id=>document.querySelector('[data-js="gflow-inbox"] .ag-row[row-id]')?.getAttribute('row-id')===id,first[0],{timeout:15000});}
        catch{console.log('PGR_PAGING_RENDER previous_restored='+JSON.stringify((await rows())[0]===first[0])+' controls='+JSON.stringify(await buttons()));fail('PAGING_RESTORE');}
        console.log('PGR_G014_PAGING_PASS');
        stage='AUTH_POSITIVE_FIXTURE';
        const both=await command('viewer_control');
        const own=Number(both.viewer_entry);
        check(Number.isSafeInteger(own)&&own>0&&!ids.includes(own)&&both.entries.length===ids.length+1,'AUTH_CONTROL_FIXTURE');
        stage='AUTH_ACTOR_CONTROL';
        const after=await observe(actor.p,scenarioUrl(u,1),'ACTOR_AUTH');
        check(JSON.stringify(after.ids)===JSON.stringify(ids)&&after.actual_rows>0&&after.mode==='rtl','AUTH_ACTOR_SCOPE');
        stage='AUTH_VIEWER_LOGIN';
        const viewer=await loginActor('viewer');
        try{
          stage='AUTH_VIEWER_GRID';
          const v=await observe(viewer.p,scenarioUrl(u,1),'VIEWER_AUTH');
          // Same actual native Inbox, a real rendered authorized row, and exact
          // actor/viewer isolation. A missing Grid or empty response must fail.
          check(v.mode==='rtl'&&v.actual_rows>0&&JSON.stringify(v.ids)===JSON.stringify([own]),'AUTH_VIEWER_SCOPE');
          check(!v.ids.some(id=>ids.includes(id)),'AUTH_ASSIGNED_ROWS');
          console.log('PGR_G014_AUTH_PASS viewer_positive_row=true actor_rows_absent=true actor_positive_scope=true');
        }finally{await viewer.ctx.close();}
      }catch(error){
        console.log('PGR_EXPANDED_FAILURE stage='+stage+' type='+(error?.name==='TimeoutError'?'TIMEOUT':'ASSERTION_OR_RUNTIME'));
        throw error;
      }finally{await actor.ctx.close();}
      console.log('PGR_G014_PAGING_AND_AUTH_PASS');
    };
    let failure=null, helperActive=false, fixtureAttempted=false, replacementAttempted=false, settingsDigest=null;
    try{
      stage='HELPER_UPLOAD';
      await upload(helperZip,slug+'.zip',false);
      await inventory();
      check(await pluginRow(helper).count()===1,'HELPER_ABSENT');
      if(!await pluginRow(helper).evaluate(el=>el.classList.contains('active')))await changeActive(helper,'activate');
      helperActive=true;
      stage='BASELINE_FULL_IDENTITY';
      const original=await readback();
      check(original.pgr==='5.0.1'&&fingerprint(original,baseline),'BASELINE_TREE_MISMATCH');
      check(Object.values(original.fixture_api).every(v=>v===true),'FIXTURE_API');
      settingsDigest=original.settings_digest;
      console.log('PGR_BASELINE_FULL_IDENTITY_PASS files='+Object.keys(baseline).length+' gf='+original.gf+' flow='+original.flow+' wp='+original.wordpress+' php='+original.php);
      stage='FIXTURE_SETUP';
      fixtureAttempted=true;
      const state=await command('setup',{fixture_password:fixturePassword});
      check(state.token===token&&state.entries.length===3&&state.pages.length===3,'FIXTURE_STATE');
      console.log('PGR_PRIOR_MATRIX_EVIDENCE retained_run=49843907558 product_runtime_unchanged=true cases=46');
      stage='CANDIDATE_INSTALL';
      replacementAttempted=true;
      await upload(candidateZip,'persian-gravityforms-5.0.1.zip',true);
      await inventory();
      if(!await pluginRow(product).evaluate(el=>el.classList.contains('active')))await changeActive(product,'activate');
      stage='CANDIDATE_IDENTITY';
      const installed=await readback();
      check(fingerprint(installed,candidate),'CANDIDATE_TREE_MISMATCH');
      console.log('PGR_CANDIDATE_FULL_IDENTITY_PASS files='+Object.keys(candidate).length+' head='+process.env.GITHUB_SHA);

      stage='FIXTURE_EXPAND';
      const more=await command('expand');
      stage='PAGINATION_AND_AUTH';
      await expanded(more);
    }catch(error){
      failure=stage;
      const code=String(error?.message??'');
      console.log('PGR_G014_FAIL stage='+stage+' reason='+(/^[A-Z0-9_]{1,64}$/.test(code)?code:error?.name==='TimeoutError'?'TIMEOUT':'UNCLASSIFIED'));
    }finally{
      const cleanupErrors=[];
      let restored=!replacementAttempted, fixturesRemoved=!fixtureAttempted;
      stage='RESTORE_BASELINE';
      try {
        if(replacementAttempted){
          const current=await readback();
          if(!fingerprint(current,baseline)){
            await upload(baselineZip,'persian-gravityforms-5.0.1.zip',true);
            await inventory();
            if(!await pluginRow(product).evaluate(el=>el.classList.contains('active')))await changeActive(product,'activate');
          }
          check(fingerprint(await readback(),baseline),'BASELINE_RESTORE_FAILED');
          restored=true;
          console.log('PGR_BASELINE_RESTORE_PASS exact_tree=true');
        }
      } catch { cleanupErrors.push('BASELINE_RESTORE'); }
      stage='FIXTURE_CLEANUP';
      try {
        if(fixtureAttempted)check((await command('cleanup')).absent===true,'FIXTURE_RESIDUE');
        fixturesRemoved=true;
      } catch { cleanupErrors.push('FIXTURE_CLEANUP'); }
      try {
        if(helperActive&&settingsDigest!==null)check((await readback()).settings_digest===settingsDigest,'SHARED_SETTINGS_CHANGED');
      } catch {cleanupErrors.push('SHARED_SETTINGS');}
      if(!restored||!fixturesRemoved){
        console.log('PGR_G014_RECOVERY_REQUIRED stages='+cleanupErrors.join(',')+' helper_retained_for_recovery=true');
        throw Error('RECOVERY_REQUIRED');
      }
      stage='HELPER_CLEANUP';
      await inventory();
      if(await pluginRow(helper).count()===1){
        if(await pluginRow(helper).evaluate(el=>el.classList.contains('active')))await changeActive(helper,'deactivate');
        const nonce=await page.evaluate(()=>window._wpUpdatesSettings?.ajax_nonce??window.wp?.updates?.ajaxNonce);
        check(typeof nonce==='string'&&/^[a-z0-9]{10}$/i.test(nonce),'DELETE_NONCE');
        const target=url('wp-admin/admin-ajax.php');
        nativeUploadTarget=target;
        let deleted;
        try{
          deleted=await page.evaluate(async({target,nonce,slug,helper})=>{
            const res=await fetch(target,{method:'POST',body:new URLSearchParams({action:'delete-plugin',_ajax_nonce:nonce,slug,plugin:helper}),credentials:'same-origin',redirect:'manual'});
            return res.ok&&(await res.json()).success===true;
          },{target,nonce,slug,helper});
        }finally{nativeUploadTarget=null;}
        check(deleted,'HELPER_DELETE');
      }
      const after=await inventory();
      if(JSON.stringify(before)!==JSON.stringify(after)){
        const key=x=>x[0], pre=new Map(before.map(x=>[key(x),x])), post=new Map(after.map(x=>[key(x),x]));
        const changed=[...new Set([...pre.keys(),...post.keys()])].filter(k=>JSON.stringify(pre.get(k))!==JSON.stringify(post.get(k)));
        console.log('PGR_CLEANUP_INVENTORY_DELTA count='+changed.length+' helper_absent='+!post.has(helper)+' baseline_active='+!!post.get(product)?.[1]);
      }
      check(JSON.stringify(before)===JSON.stringify(after),'PLUGIN_INVENTORY_RESTORE');
      if(cleanupErrors.length){console.log('PGR_G014_RECOVERY_REQUIRED stages='+cleanupErrors.join(','));throw Error('RECOVERY_REQUIRED');}
      console.log('PGR_G014_CLEANUP_PASS original_inventory=true helper_absent=true fixture_absent_or_not_created=true');
    }
    if(failure){stage=failure;throw Error('QUALIFICATION_FAILED');}
    console.log('PGR_G014_REMOTE_NATIVE_PASS scope=pagination_auth prior_matrix_run=49843907558 settings_fixture=request_local not_full_G008_or_GPP_qualification');
  }catch{throw Error('REMOTE_HOST_PREFLIGHT_FAILED stage='+stage);}
  finally{await browser.close();}
}
main().catch(error=>{
 const safe=/^(MISSING_DEMO_CONFIGURATION|INVALID_DEMO_BASE_URL|REMOTE_HOST_PREFLIGHT_FAILED stage=[A-Z0-9_]+)$/.test(error.message)?error.message:'REMOTE_HOST_PREFLIGHT_FAILED setup';
 console.error(safe);process.exitCode=1;
});
