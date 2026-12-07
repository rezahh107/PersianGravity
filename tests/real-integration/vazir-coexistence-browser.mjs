import {collectSupplementalGlyph} from './g013-supplemental-glyph.mjs';
import {officialVazirFaces} from './g013-official-glyph-adapter.mjs';
import {captureOwnedGlyph,targetSelector,writeOwnedGlyphWitness,glyphImageDirectory} from './g013-owned-glyph-witness.mjs';
import {loadInboxReference,observeInboxInteraction,writeInboxWitness} from './g013-inbox-live.mjs';
import {verifiedVazirFontDigests,observeVazirFontSources} from './g013-font-origin.mjs';
import { observePageEvents,finishPageObservation } from './vazir-page-events.mjs';
import {classifyRequiredFixturePost,matchesGravityViewRows,readOwnedInboxGrid} from './g013-interaction-oracles.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const profile = process.argv[2];
const locale = process.argv[3];
const allowed = ['BASELINE', 'WITH_VAZIR'];
if (!allowed.includes(profile) || !['fa_IR','en_US'].includes(locale)) {
  throw Error('Explicit BASELINE/WITH_VAZIR and fa_IR/en_US required');
}
for (const key of ['WU008_ARTIFACT_DIR','WU008_MANIFEST_PATH','WU008_ADMIN_PASSWORD','WU008_PGR_SHA','WU008_PGR_VERSION']) {
  if (!process.env[key]) throw Error('Missing authentic WU008 environment: ' + key);
}
const manifest = JSON.parse(fs.readFileSync(process.env.WU008_MANIFEST_PATH, 'utf8'));
if (manifest.persiangravity_source_commit !== process.env.WU008_PGR_SHA ||
  manifest.versions?.persiangravity !== process.env.WU008_PGR_VERSION) {
  throw Error('Incorrect installed PersianGravity exact Head or version');
}
const root = path.join(process.env.WU008_ARTIFACT_DIR, 'vazir-coexistence-evidence');
fs.mkdirSync(root, {recursive:true});
const normalized = profile.toLowerCase().replace('_','-');
const prefix = normalized + '-' + locale;
const origin = new URL(manifest.admin_url).origin;
for (const value of [manifest.page_url,manifest.login_url,manifest.gravityflow_inbox_url,
  manifest.gravityflow_frontend_inbox_url, manifest.gravityperks_frontend_url, manifest.g008_gravityview?.page_url]) {
  if(!value)throw Error('Missing existing authenticated Gravity fixture URL');
  if (new URL(value).origin !== origin) throw Error('Untrusted WU008 application origin');
}
const adminPage = (slug) => new URL('admin.php?page=' + slug, manifest.admin_url).href;
const pages = [
  {name:'overview',url:adminPage('persian-gravityforms'),selector:'.pgr-module-card'},
  {name:'settings',url:adminPage('persian-gravityforms-settings'),selector:'.pgr-panel'},
  {name:'scanner',url:adminPage('persian-gravityforms-scanner-profiles'),selector:'.pgr-admin'},
  {name:'system-status',url:adminPage('persian-gravityforms-system-status'),selector:'.pgr-compatibility-status'},
  {name:'gravity-form',url:manifest.page_url,selector:'.gform_wrapper'},
  {name:'gravity-flow',url:manifest.gravityflow_inbox_url,selector:'body'},
  {name:'flow-frontend',url:manifest.gravityflow_frontend_inbox_url,selector:'body'},
  {name:'gravityview',url:manifest.g008_gravityview.page_url,selector:'body'},
  {name:'gravityperks',url:manifest.gravityperks_frontend_url,selector:'body'},
];
const expectedVazirFonts=verifiedVazirFontDigests(process.env.WU008_PACKAGE_DIR,profile);
const inboxReference=loadInboxReference(process.env.WU008_PACKAGE_DIR,process.env.WU008_PGR_SHA,process.env.WU008_G013_DB_SNAPSHOT_SHA,profile,locale);
const inboxCases=[];
// Owned Persian-text proof for the retained selected targets, not visual acceptance.
const glyphRequired=profile==='WITH_VAZIR'&&locale==='fa_IR';
let glyphFaces=[],glyphSetupReason='INSTALL_IDENTITY';
const glyphCases=[];
const browser = await chromium.launch({headless:true});
if(glyphRequired){
  try{glyphFaces=await officialVazirFaces(browser,process.env.WU008_PACKAGE_DIR,process.env.WU008_WP_PATH,origin);}
  catch(e){if(['REFERENCE_SETUP','REFERENCE_LOAD','REFERENCE_EVENT','REFERENCE_GLYPH'].includes(e?.code))glyphSetupReason=e.code;}
}
const result = {schema:'g013-vazir-coexistence-v1',exact_head:process.env.WU008_PGR_SHA,
  persiangravity_version:process.env.WU008_PGR_VERSION,
  profile,locale,vazir_version:profile==='WITH_VAZIR'?'1.5.0':null,
  expected_vazir_sha256:profile==='WITH_VAZIR'?
    '95fdc3774d6079c34c04331bb8acf980a699e02a215e322742dccbc4109802f5':null,
  environment:{wordpress:'6.8.3',php:manifest.php_version,gravity:manifest.versions,
    chromium:browser.version(),playwright:'1.55.0',db_snapshot_sha256:process.env.WU008_G013_DB_SNAPSHOT_SHA||null},
  status:'INCOMPLETE',grid_acceptance:'NOT_PROVEN',pages:[],known_preexisting:['PR #96 historical six System Status overflow findings'],
  limitations:['Same disposable WordPress host; profiles run sequentially with plugin activation and state restoration.',
    'Not proof of Owner deployed Vazir settings, screen-reader speech, all possible GravityView editor portals or third-party frontends.']};
let corePhase='CORE_LOGIN';
try {
  for (const width of [1280,390]) {
    corePhase='CORE_LOGIN';
    const context = await browser.newContext({viewport:{width,height:width===1280?900:844},deviceScaleFactor:1});
    const loginPage = await context.newPage();
    const response = await loginPage.goto(manifest.login_url,{waitUntil:'domcontentloaded'});
    if (!response?.ok()) throw Error('Real WordPress login page inaccessible');
    await loginPage.locator('#user_login').fill('runtime_admin');
    await loginPage.locator('#user_pass').fill(process.env.WU008_ADMIN_PASSWORD);
    await Promise.all([loginPage.waitForURL(u=>!u.pathname.includes('wp-login.php')),
      loginPage.locator('#wp-submit').click()]);
    await loginPage.close();
    for (const spec of pages) {
      corePhase='CORE_NAVIGATION';
      const page=await context.newPage();
      const events=observePageEvents(page,origin);
      const fontSources=observeVazirFontSources(page,origin,expectedVazirFonts);
      const call = await page.goto(spec.url,{waitUntil:'domcontentloaded'});
      if (!call?.ok()) throw Error('Authenticated page unavailable: ' + spec.name + ' ' + call?.status());
      await page.locator(spec.selector).first().waitFor({state:'attached',timeout:12000});
      // Existing exact-vendor fixtures are already created by earlier WU008 steps.
      // Exercise their actual dynamic controls rather than asserting static CSS only.
      let interaction=null;
      if(spec.name==='gravity-form'){
        corePhase='CORE_GF_PRECONDITIONS';
        // Actual GF 3.1.1.1 server validation on the same page used for
        // BASELINE/WITH_VAZIR captures. This is not a synthetic DOM error.
        const id=Number(manifest.form_id);
        if(!Number.isSafeInteger(id)||id<1)
          throw Error('Missing real Gravity Forms required-field fixture');
        const field=page.locator('#input_'+id+'_1');
        const submit=page.locator('#gform_submit_button_'+id);
        await field.waitFor({state:'visible',timeout:15000});
        await submit.waitFor({state:'visible',timeout:15000});
        if(await field.inputValue()!=='')
          throw Error('GF required-field negative control was not empty');
        await field.focus();
        if(!await field.evaluate(el=>document.activeElement===el))
          throw Error('GF required field did not receive real keyboard focus');
        await page.keyboard.press('Tab');
        if(!await submit.evaluate(el=>document.activeElement===el))
          throw Error('GF Tab order did not reach the submit control');
        const form=page.locator('#gform_'+id);
        const action=await form.evaluate(el=>({url:el.action,method:el.method}));
        if(action.method.toLowerCase()!=='post'||new URL(action.url).origin!==origin||
          !await field.evaluate((el,id)=>el.form?.id==='gform_'+id,id)||
          !await submit.evaluate((el,id)=>el.form?.id==='gform_'+id,id))
          throw Error('GF exact native POST form ownership not observed');
        const errorSelector='#gform_wrapper_'+id+' #field_'+id+'_1.gfield_error';
        if(await page.locator(errorSelector).count()!==0)
          throw Error('GF negative control already had a validation error');
        corePhase='CORE_GF_POST_WAIT';
        const isMainPost=req=>req.method()==='POST'&&req.isNavigationRequest()&&req.frame()===page.mainFrame();
        const onPost=req=>{if(isMainPost(req))corePhase='CORE_GF_POST_RESPONSE_WAIT';};
        let validation;
        page.on('request',onPost);
        try{
          // Observe the first real main-frame POST response after Enter.
          // Check destination and submitted values separately, fail closed,
          // rather than disguising a mismatched request as an event timeout.
          [validation]=await Promise.all([
            page.waitForResponse(response=>isMainPost(response.request()),{timeout:20000}),
            page.keyboard.press('Enter')
          ]);
        }finally{page.off('request',onPost);}
        const req=validation.request();
        const match=await classifyRequiredFixturePost({url:req.url(),method:req.method(),
          mainNavigation:isMainPost(req),contentType:req.headers()['content-type'],
          postData:req.postDataBuffer()},action.url,id);
        if(match==='TARGET'){
          corePhase='CORE_GF_POST_TARGET';throw Error('GF POST destination mismatch');
        }
        if(match==='ENCODING'){
          corePhase='CORE_GF_POST_ENCODING';throw Error('GF POST encoding not understood');
        }
        if(match==='FIELDS'){
          corePhase='CORE_GF_POST_FIELDS';throw Error('GF POST form identity or empty field mismatch');
        }
        if(!['MATCH_MULTIPART','MATCH_URLENCODED'].includes(match))
          throw Error('GF POST unknown classification');
        corePhase='CORE_GF_RESPONSE';
        if(!validation.ok())throw Error('GF required-field POST did not return successful HTTP response');
        const html=await validation.text();
        await page.waitForLoadState('domcontentloaded');
        // Parse the actual POST response as inert HTML. A client-created error
        // in the live DOM alone cannot supply the server-side witness.
        const serverError=await page.evaluate(({html,id})=>{
          const doc=new DOMParser().parseFromString(html,'text/html');
          const form=doc.getElementById('gform_'+id);
          return Boolean(form?.querySelector('#field_'+id+'_1.gfield_error'));
        },{html,id});
        corePhase='CORE_GF_RENDER';
        const error=page.locator(errorSelector);
        await error.waitFor({state:'visible',timeout:20000});
        if(!serverError||await field.inputValue()!==''||await error.count()!==1)
          throw Error('GF server-side required-field validation not observed');
        interaction={type:'authentic-gf-server-validation',post_verified:true,
          server_error_verified:true,focus_verified:true};
        // No valid submission/entry is created; the page is deliberately
        // captured in its authentic failed-validation state for both profiles.
      }
      if(spec.name==='gravityview'){
        corePhase='CORE_GV_FIXTURE';
        // The exact G008 setup creates three distinct entries in one native
        // default_table View. A token in unrelated body text is not a row.
        const tokens=manifest.g008_gravityview.entries.map(x=>x.token);
        if(tokens.length!==3||new Set(tokens).size!==3||tokens.some(t=>typeof t!=='string'||!t.trim()))
          throw Error('GravityView exact three-entry fixture missing');
        corePhase='CORE_GV_ROWS_WAIT';
        await page.waitForFunction(expected=>expected.every(token=>
          [...document.querySelectorAll('td')].some(cell=>cell.textContent.replace(/\\s+/g,' ').trim()===token)),
          tokens,{timeout:20000});
        corePhase='CORE_GV_ROWS';
        const tables=await page.evaluate(()=>{
          const visible=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);
            return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden';};
          return [...document.querySelectorAll('table')].filter(visible).map(table=>
            [...table.tBodies].flatMap(body=>[...body.rows]).filter(visible).map(row=>
              [...row.cells].filter(cell=>cell.tagName==='TD'&&visible(cell))
                .map(cell=>cell.textContent.replace(/\\s+/g,' ').trim())));
        });
        if(!matchesGravityViewRows(tables,tokens))
          throw Error('GravityView exact distinct visible table rows not observed');
        interaction={type:'authentic-gravityview',tokens_seen:3,distinct_rows:3};
      }
      if(spec.name==='gravityperks'){
        corePhase='CORE_ADVANCED_SELECT';
        const formId=Number(manifest.gravityperks_form_id);
        const selectId=Number(manifest.gravityperks_advanced_select_field_id);
        if(![formId,selectId].every(Number.isInteger))throw Error('Missing genuine GP Advanced Select fixture');
        const selectRoot='#field_'+formId+'_'+selectId;
        await page.locator(selectRoot+' .ts-wrapper').waitFor({state:'visible',timeout:15000});
        const nativeSelect=page.locator('#input_'+formId+'_'+selectId);
        if(await nativeSelect.inputValue()!=='')throw Error('Advanced Select fixture must start empty');
        const search=page.locator(selectRoot+' .ts-control input').first();
        await search.focus();
        // The previous .ts-control count() checked existence, not focus.
        // Verify that an actual editable control received keyboard focus.
        const focusedBefore=await search.evaluate(el=>document.activeElement===el);
        if(!focusedBefore)throw Error('Advanced Select did not receive focus');
        await search.fill('');
        await search.pressSequentially('Beta');
        await page.locator(selectRoot+' .ts-dropdown .option:visible').first().waitFor({timeout:10000});
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        const selected=await nativeSelect.inputValue();
        // Fixed synthetic fixture value from g009-setup-runtime.php, not arbitrary user data.
        if(selected!=='beta-email')throw Error('Advanced Select did not select expected Beta fixture');
        // Pressing ArrowDown/Enter must not strand focus outside Tom Select.
        const focusedAfter=await page.evaluate(selector=>{
          const root=document.querySelector(selector);
          return Boolean(root&&root.contains(document.activeElement)&&
            getComputedStyle(document.activeElement).visibility!=='hidden');
        },selectRoot+' .ts-wrapper');
        if(!focusedAfter)throw Error('Advanced Select lost focus after keyboard selection');
        interaction={type:'authentic-tom-select',previous_value:'EMPTY',
          selected_value:selected,
          focus_verified:focusedBefore&&focusedAfter};
      }
      const flowGrid=['gravity-flow','flow-frontend'].includes(spec.name);
      const sameGrid=(a,b)=>Boolean(a&&b&&
        ['rows','headers','empty','loading','mode','enableRtl','grid_nodes'].every(k=>a[k]===b[k])&&
        JSON.stringify(a.row_ids)===JSON.stringify(b.row_ids));
      let gridSnapshot=null;
      if(flowGrid) {
        corePhase='CORE_GRID';
        // Poll and sample the same owner-scoped predicate used at capture.
        await page.waitForFunction(readOwnedInboxGrid,null,{timeout:30000,polling:250});
        const first=await page.evaluate(readOwnedInboxGrid);
        await page.waitForTimeout(350);
        gridSnapshot=await page.evaluate(readOwnedInboxGrid);
        if(!sameGrid(first,gridSnapshot))
          throw Error('Authentic AG Grid was not stably ready '+spec.name+'/'+width);
        inboxCases.push(await observeInboxInteraction(page,inboxReference,gridSnapshot,spec.name,width));
        writeInboxWitness(process.env.WU008_PACKAGE_DIR,inboxReference,inboxCases);
      }
      corePhase='CORE_CAPTURE';
      const data = await page.evaluate(async flowGrid => {
        await document.fonts.ready;
        const css = (sel) => {
          const el=document.querySelector(sel);
          if(!el) return null;
          const st=getComputedStyle(el);
          const r=el.getBoundingClientRect();
          return {family:st.fontFamily,weight:st.fontWeight,direction:st.direction,
            width:Math.round(r.width),height:Math.round(r.height),overflowX:st.overflowX};
        };
        const faces=Array.from(document.fonts).filter(x=>/vazirmatn/i.test(x.family))
          .map(x=>({family:x.family,weight:x.weight,status:x.status}));
        const el=document.documentElement;
        const gridHost=flowGrid?document.querySelector('[data-js="gflow-inbox"]'):null;
        const visibleInbox=['[data-js="gflow-inbox"]','.gravityflow-inbox','.ag-root-wrapper',
          '.wrap','#wpbody-content'].map(selector=>{
          const node=flowGrid&&selector==='.ag-root-wrapper'
            ? [...(gridHost?.querySelectorAll(selector)||[])].find(el=>{
              const r=el.getBoundingClientRect(),s=getComputedStyle(el);
              return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden';
            })
            : flowGrid&&selector==='.gravityflow-inbox'
              ? (gridHost?.closest(selector)||gridHost?.querySelector(selector))
              : document.querySelector(selector);
          if(!node)return null;
          const rect=node.getBoundingClientRect();
          if(!rect.width||!rect.height)return null;
          const s=getComputedStyle(node);
          return {selector,direction:s.direction,css_direction:s.direction,
            rect:{x:Math.round(rect.x),y:Math.round(rect.y),
              width:Math.round(rect.width),height:Math.round(rect.height)},
            scroll_width:node.scrollWidth,client_width:node.clientWidth};
        }).filter(Boolean);
        const nodes=flowGrid?[]:[...document.querySelectorAll('.ag-root-wrapper,.ag-root,.ag-theme-alpine')];
        const gridNode=nodes.find(n=>n.getBoundingClientRect().width>0 &&
          (n.classList.contains('ag-rtl')||n.classList.contains('ag-ltr')));
        const gridMode=gridNode?(gridNode.classList.contains('ag-rtl')?'rtl':'ltr'):null;
        const rtl_diagnostic={
          html:{lang:el.lang,dir_attr:el.getAttribute('dir'),computed:getComputedStyle(el).direction},
          body:{dir_attr:document.body?.getAttribute('dir'),computed:getComputedStyle(document.body).direction},
          visible_inbox:visibleInbox,grid_mode:gridMode,grid_nodes:nodes.length,
          loaded_stylesheets:[...document.styleSheets].map(sheet=>sheet.href)
            .filter(href=>typeof href==='string' && /gravity|persian|vazir|wp-admin/i.test(href))
            .map(href=>{try{return new URL(href).pathname.split('/').slice(-4).join('/');}catch{return 'unknown';}}),
          viewport:{width:innerWidth,height:innerHeight},
          document_width:el.scrollWidth,body_width:document.body?.scrollWidth||0,
        };
        return {rtl_diagnostic,direction:getComputedStyle(el).direction,viewport:innerWidth,
          document_width:el.scrollWidth,body:css('body'),headline:css('h1'),
          label:css('.gfield_label, .pgr-panel h2, .pgr-module-card h3'),
          input:css('input:not([type=hidden]), textarea, select'),
          button:css('button, input[type=submit]'),icon:css('.dashicons, .dashicons-before'),
          faces,active_control:document.activeElement?.tagName||null};
      },flowGrid);
      if(flowGrid){
        corePhase='CORE_GRID';
        const atCapture=await page.evaluate(readOwnedInboxGrid);
        if(!sameGrid(gridSnapshot,atCapture))
          throw Error('Authentic AG Grid changed between readiness and capture '+spec.name+'/'+width);
        data.rtl_diagnostic.grid_mode=atCapture.mode;
        data.rtl_diagnostic.grid_nodes=atCapture.grid_nodes;
        corePhase='CORE_CAPTURE';
      }
      const observed = {name:spec.name,width, ...data,interaction};
      // Do not infer UI behavior from the HTML root: genuine Gravity Forms
      // admin CSS may set html computed LTR despite a visible RTL Inbox.
      // A wrong native AG Grid mode is an explicit failure, not a successful RTL.
      if (['gravity-flow','flow-frontend'].includes(spec.name)) {
        const expected=locale==='fa_IR'?'rtl':'ltr',actual=data.rtl_diagnostic.grid_mode;
        observed.grid_mode={expected,actual,status:actual===null?'NOT_PROVEN':
          actual===expected?'PASS':'FAIL'};
        if(observed.grid_mode.status!=='PASS')
          console.error('G013_ACTUAL_GRID_MODE_FINDING '+JSON.stringify({
            profile,locale,surface:spec.name,width,...observed.grid_mode,
            html_direction:data.rtl_diagnostic.html.computed}));
      }
      if(locale==='fa_IR'&&data.direction!=='rtl')
        observed.rtl_diagnostic.html_root_ltr_anomaly=true;
      const originalImage=['overview','gravity-form','gravityview','gravityperks'].includes(spec.name);
      const ownedGlyph=glyphRequired&&targetSelector(spec.name,Number(manifest.form_id));
      if(originalImage||ownedGlyph){
        const image=prefix + '-' + spec.name + '-' + width + '.jpg';
        if(ownedGlyph){
          glyphCases.push(await captureOwnedGlyph(page,{surface:spec.name,width,formId:Number(manifest.form_id),
            imageDir:glyphImageDirectory(spec.name,process.env.WU008_PACKAGE_DIR,root),image,
            expected:glyphFaces,fontSources,setupReason:glyphSetupReason}));
          writeOwnedGlyphWitness(process.env.WU008_PACKAGE_DIR,{head:process.env.WU008_PGR_SHA,
            snapshot:process.env.WU008_G013_DB_SNAPSHOT_SHA,formId:Number(manifest.form_id),observations:glyphCases});
        }else await page.screenshot({path:path.join(root,image),type:'jpeg',quality:76,fullPage:true});
        if(originalImage)observed.image=image;
        if(glyphRequired&&['gravityview','gravityperks'].includes(spec.name)){
          try{await collectSupplementalGlyph(page,{surface:spec.name,width,manifest,head:process.env.WU008_PGR_SHA,
            snapshot:process.env.WU008_G013_DB_SNAPSHOT_SHA,packageDir:process.env.WU008_PACKAGE_DIR,
            imageDir:root,expected:glyphFaces,fontSources});}
          catch{ /* Missing/corrupt supplemental evidence is INVALID at the independent reader. */ }
        }
      }
      await fontSources.settle();
      Object.assign(observed,await finishPageObservation(page,events));
      await fontSources.finish();
      if(observed.font_network.some(x=>x.status!==200))
        throw Error('WOFF2 response not HTTP 200 '+spec.name+' '+width);
      if(observed.page_errors.length||observed.console_errors.length)
        throw Error('Real browser JS/console error '+spec.name+' '+width);
      result.pages.push(observed);
    }
    corePhase='CORE_FINALIZE';
    await context.close();
  }
  for (const width of [1280,390]) {
    const cases=result.pages.filter(p=>p.width===width);
    const samePage=cases.some(p=>p.faces?.some(f=>/vazirmatn/i.test(f.family)&&f.status==='loaded')&&
      p.font_network?.some(f=>f.status===200)&&
      [p.body,p.headline,p.label,p.input,p.button].some(x=>x&&/vazirmatn/i.test(x.family)));
    const contaminated=cases.some(p=>p.faces?.some(f=>/vazirmatn/i.test(f.family)&&f.status==='loaded')||
      p.font_network?.some(f=>f.status===200)||
      [p.body,p.headline,p.label,p.input,p.button].some(x=>x&&/vazirmatn/i.test(x.family)));
    if(profile==='WITH_VAZIR'&&locale==='fa_IR'&&!samePage)
      throw Error('Same-page real WOFF2, loaded face and computed family missing at '+width);
    if(profile==='BASELINE'&&contaminated)
      throw Error('BASELINE contaminated at '+width);
  }
  if (result.pages.length!==18) throw Error('Incomplete actual browser case matrix');
  // Capture completeness is separate from native RTL correctness.
  result.grid_acceptance=result.pages.some(p=>p.grid_mode?.status==='FAIL')?'FAIL':
    result.pages.some(p=>p.grid_mode?.status==='NOT_PROVEN')?'NOT_PROVEN':'PASS';
  result.status='PASS';
  console.log('G013_PROFILE_CAPTURED '+profile+' '+locale+' GRID='+result.grid_acceptance);
} catch(error) {
  // Fixed source-owned phase only. The original error stays runner-private.
  console.error('G013_EVIDENCE_REJECTED: '+corePhase);
  result.status='FAIL';
  result.error=String(error).slice(0,450);
  throw error;
} finally {
  fs.writeFileSync(path.join(root,prefix+'.json'),JSON.stringify(result,null,2)+'\n');
  await browser.close();
}
