import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {chromium} from 'playwright';
const env=process.env, phase=env.G014_PHASE;
const manifest=JSON.parse(fs.readFileSync(env.WU008_MANIFEST_PATH,'utf8'));
const expected=manifest.g008_flow_entries.map(e=>Number(e.id)).sort((a,b)=>a-b);
const origin=new URL(env.WU008_BASE_URL).origin;
const fail=code=>{throw new Error(code)};
const check=(v,code)=>{if(!v)fail(code)};
function wp(...args){
 const p=spawnSync('php',[env.WU008_WP_CLI,'--path='+env.WU008_WP_PATH,...args],{env,encoding:'utf8',timeout:30000});
 check(!p.error&&p.status===0,'UNEXPECTED_WP_CLI');
 return p.stdout.trim();
}
function setting(mode,locale,override='absent'){
 wp('option','update','WPLANG',locale==='en_US'?'':locale);
 wp('user','meta','update','1','locale',locale);
 const value=mode==='invalid'?"'1'":String(mode);
 wp('eval','$s=get_option("pgr_settings",array());$s["gravity_flow_inbox_rtl"]='+value+';update_option("pgr_settings",$s);update_option("pgr_g014_test_override","'+override+'");');
}
async function login(page,user,password){
 const res=await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
 check(res?.ok(),'LOGIN_HTTP');
 await page.fill('#user_login',user);await page.fill('#user_pass',password);
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.click('#wp-submit')]);
 check(!page.url().includes('wp-login.php'),'LOGIN_AUTH');
}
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
 }catch{fail('GRID_SETTLE_'+label)}
 return page.evaluate(()=>{
  const h=document.querySelector('[data-js="gflow-inbox"]'),root=h.querySelector('.ag-root-wrapper');
  const cfg=window.gflow_config.grids[h.dataset.gridId].grid_options;
  return {mode:root.classList.contains('ag-rtl')?'rtl':root.classList.contains('ag-ltr')?'ltr':'unknown',
    has:Object.hasOwn(cfg,'enableRtl'),option:cfg.enableRtl??null,
    ids:cfg.rowData.map(r=>Number(r.id)).sort((a,b)=>a-b),columns:cfg.columnDefs.map(c=>c.field??null),
    actual_rows:h.querySelectorAll('.ag-center-cols-container .ag-row[row-id]').length};
 });
}
async function main(){
 check(['baseline','candidate','expanded'].includes(phase),'UNEXPECTED_PHASE');
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await login(page,'runtime_admin',env.WU008_ADMIN_PASSWORD);
  const urls={SHORTCODE:manifest.g008_flow_inbox_url,BLOCK:manifest.g014_block_url,ADMIN:origin+'/wp-admin/admin.php?page=gravityflow-inbox'};
  if(phase==='expanded'){
   setting(1,'fa_IR');
   const s=await observe(page,urls.SHORTCODE,'EXPANDED');
   check(s.mode==='rtl'&&s.ids.length>20,'PAGING_FIXTURE');
   const rows=()=>page.locator('[data-js="gflow-inbox"] .ag-center-cols-container .ag-row[row-id]').evaluateAll(x=>x.map(n=>n.getAttribute('row-id')));
   const first=await rows();
   const next=page.locator('[data-js="gflow-inbox"] .ag-paging-button[ref="btNext"]').first();
   check(await next.count()===1&&!(await next.isDisabled()),'PAGING_NEXT');
   await next.click();
   try{await page.waitForFunction(ids=>{const r=document.querySelector('[data-js="gflow-inbox"] .ag-row[row-id]');return r&&!ids.includes(r.getAttribute('row-id'))},first,{timeout:15000})}catch{fail('PAGING_CHANGE')}
   await page.locator('[data-js="gflow-inbox"] .ag-paging-button[ref="btPrevious"]').first().click();
   try{await page.waitForFunction(id=>document.querySelector('[data-js="gflow-inbox"] .ag-row[row-id]')?.getAttribute('row-id')===id,first[0],{timeout:15000})}catch{fail('PAGING_RESTORE')}
   const viewer=await browser.newPage();await login(viewer,'g014_reciprocal_viewer',env.WU008_VIEWER_PASSWORD);
   const v=await viewer.goto(urls.SHORTCODE,{waitUntil:'domcontentloaded'});
   check(v?.ok()||[401,403].includes(v?.status()),'AUTH_HTTP');
   const leaks=await viewer.evaluate(ids=>Object.values(window.gflow_config?.grids??{}).some(g=>(g.grid_options?.rowData??[]).some(r=>ids.includes(Number(r.id)))),s.ids);
   check(!leaks,'AUTH_ASSIGNED_ROWS');
   await viewer.close();
   console.log('G014_PAGING_AND_AUTH_PASS');
   return;
  }
  const scenarios=[
   [0,'fa_IR','absent','ltr',false,null],
   [1,'fa_IR','absent','rtl',true,true],
   [1,'en_US','absent','ltr',true,false],
   ['invalid','fa_IR','absent','ltr',false,null],
   [1,'fa_IR','false','ltr',true,false],
   [1,'en_US','true','rtl',true,true],
   [0,'fa_IR','absent','ltr',false,null]
  ];
  const report=[];
  for(let i=0;i<scenarios.length;i++){
   const [mode,locale,override,dir,has,opt]=scenarios[i];setting(mode,locale,override);
   for(const [surface,url] of Object.entries(urls)){
    const label=surface+'_'+i;
    const s=await observe(page,url,label);
    check(JSON.stringify(s.ids)===JSON.stringify(expected)&&s.actual_rows>0,'ROWS_'+label);
    check(s.mode===dir,'DIRECTION_'+label);
    check(s.has===has&&s.option===opt,'OPTION_'+label);
    report.push({id:label,mode:s.mode,has:s.has,option:s.option,ids:s.ids,columns:s.columns});
   }
  }
  // Existing native Status/detail paths must not acquire an Inbox RTL option.
  setting(1,'fa_IR');
  for(const [label,url] of [['STATUS',manifest.g008_flow_status_url],['DETAIL',manifest.g008_flow_entry_detail_url]]){
   const r=await page.goto(url,{waitUntil:'domcontentloaded'});check(r?.ok(),'STATUS_'+label);
   const options=await page.evaluate(()=>Object.values(window.gflow_config?.grids??{}).map(g=>({has:Object.hasOwn(g.grid_options??{},'enableRtl'),option:g.grid_options?.enableRtl??null})));
   report.push({id:label,options});
  }
  // Leave identical ON/fa_IR state for the existing G008 operational tests.
  fs.writeFileSync(path.join(env.WU008_ARTIFACT_DIR,'g014-'+phase+'.json'),JSON.stringify(report));
  console.log('G014_NATIVE_MATRIX_PASS cases='+report.length);
 }finally{await browser.close()}
}
main().catch(e=>{const code=String(e?.message??'');console.error('PGR_G014_CHECK_FAIL '+(/^(GRID|ROWS|DIRECTION|OPTION|LOGIN|STATUS|PAGING|AUTH|UNEXPECTED)_[A-Z0-9_]{1,40}$/.test(code)?code:'UNEXPECTED_ERROR'));process.exitCode=1});
