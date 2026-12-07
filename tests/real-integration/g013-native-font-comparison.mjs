// Supplemental diagnostic only. Native reference is not a PersianGravity screen.
// Never alter CSS or return a qualification PASS from this diagnostic.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const cases=[['heading',1280],['heading',390],['perks',1280],['perks',390]];
const sha=s=>createHash('sha256').update(s).digest('hex');
const valid=x=>x&&/^[a-f0-9]{64}$/.test(x.text)&&typeof x.native==='boolean'&&Number.isInteger(x.eligible)&&x.eligible>0&&['OFFICIAL','WRONG'].includes(x.glyph);
export function compareTarget(on,off){
  if(!valid(on)||!valid(off))return 'NOT_PROVEN';
  if(on.text!==off.text)return 'TEXT_CHANGED';
  if(on.eligible!==off.eligible)return 'NOT_PROVEN';
  if(on.glyph==='WRONG'&&off.glyph==='WRONG')return on.native&&off.native?'BOTH_WRONG_NATIVE_SIGNATURE':'BOTH_WRONG';
  if(on.glyph===off.glyph)return 'BOTH_OFFICIAL';
  return on.glyph==='WRONG'?'PGR_ON_WRONG':'PGR_OFF_WRONG';
}
// Executed in the browser. Snapshot only the exact owner and visible text.
export function snapshotTarget(kind){
  if(document.documentElement.lang.toLowerCase()!=='fa-ir'||getComputedStyle(document.body).direction!=='rtl')return null;
  const selector=kind==='heading'?'.wrap h1':kind==='perks'?'h2.nav-tab-wrapper':null;
  if(!selector)return null;
  const nodes=document.querySelectorAll(selector);
  if(nodes.length!==1)return null;
  const target=nodes[0];
  const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return e.isConnected&&e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true})&&r.width>0&&r.height>0&&r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&s.visibility==='visible';};
  if(!visible(target))return null;
  let leaves=[target];
  if(kind==='perks'){
    const links=[...target.querySelectorAll('a')];
    if(links.length!==2||links[0].getAttribute('href')!=='#manage'||links[1].getAttribute('href')!=='#install'||!links.every(visible)||!links[0].classList.contains('nav-tab-active')||links[1].classList.contains('nav-tab-active'))return null;
    leaves=links;
  }
  const text=leaves.map(e=>e.innerText.trim());
  if(!text.every(Boolean)||!text.some(s=>/[\p{Script=Arabic}]/u.test(s)))return null;
  const normalize=s=>s.toLowerCase().replace(/["']/g,'').split(',').map(x=>x.trim()).join(',');
  const fonts=leaves.map(e=>normalize(getComputedStyle(e).fontFamily));
  let nativeRule=false;
  for(const sheet of document.styleSheets){
    if(!sheet.href||sheet.disabled||(sheet.media.mediaText&&!matchMedia(sheet.media.mediaText).matches))continue;
    const u=new URL(sheet.href,location.href);
    if(u.origin!==location.origin)continue;
    const nativePath=/^\/wp-admin\/css\/l10n-rtl(?:\.min)?\.css$/.test(u.pathname)||(/\/wp-admin\/load-styles\.php$/.test(u.pathname)&&u.searchParams.get('dir')==='rtl'&&[...u.searchParams].some(([k,v])=>k.startsWith('load')&&v.split(',').includes('l10n')));
    if(!nativePath)continue;
    try{for(const r of sheet.cssRules){
      if(r.type===1&&r.selectorText.split(',').map(s=>s.trim()).sort().join(',')==='.rtl h1,.rtl h2,.rtl h3,.rtl h4,.rtl h5,.rtl h6'&&target.matches(r.selectorText)&&normalize(r.style.fontFamily)==='arial,sans-serif')nativeRule=true;
    }}catch{/* CSSOM unavailable: no native signature. */}
  }
  const parentFont=normalize(getComputedStyle(target.parentElement).fontFamily);
  const native=nativeRule&&fonts.every(f=>f==='arial,sans-serif')&&parentFont.split(',').includes('vazirmatn');
  return {selector,text,fonts,parentFont,native};
}
async function capture(mode){
  const {chromium}=await import('playwright');
  const {officialVazirFaces,beginOfficialTargetObservation}=await import('./g013-official-glyph-adapter.mjs');
  const {verifiedVazirFontDigests,observeVazirFontSources}=await import('./g013-font-origin.mjs');
  const env=process.env,head=env.WU008_PGR_SHA,snapshot=env.WU008_G013_DB_SNAPSHOT_SHA;
  if(typeof head!=='string'||typeof snapshot!=='string'||!/^[a-f0-9]{40}$/.test(head)||!/^[a-f0-9]{64}$/.test(snapshot))throw Error('Missing exact lab identity');
  const manifest=JSON.parse(fs.readFileSync(env.WU008_MANIFEST_PATH,'utf8'));
  const fixture=JSON.parse(fs.readFileSync(path.join(env.WU008_ARTIFACT_DIR,'g013-extended-fixture.json'),'utf8'));
  if(manifest.persiangravity_source_commit!==head||fixture.head!==head||fixture.schema!=='g013-real-extended-fixture-v3')throw Error('Fixture identity mismatch');
  const origin=new URL(manifest.admin_url).origin;
  const urls={heading:new URL('profile.php',manifest.admin_url).href,perks:fixture.perks_admin_url};
  if(!Object.values(urls).concat(manifest.login_url).every(u=>new URL(u).origin===origin))throw Error('Unexpected origin');
  const expected=verifiedVazirFontDigests(env.WU008_PACKAGE_DIR,'WITH_VAZIR');
  const browser=await chromium.launch({headless:true});
  const rows=[];
  try{
    const faces=await officialVazirFaces(browser,env.WU008_PACKAGE_DIR,env.WU008_WP_PATH,origin);
    for(const [kind,width] of cases){
      const context=await browser.newContext({viewport:{width,height:width===1280?900:844},deviceScaleFactor:1});
      let witness=null,sources,observer;
      try{
        const page=await context.newPage();
        let errors=0;
        page.on('pageerror',()=>errors++);
        if(!(await page.goto(manifest.login_url,{waitUntil:'domcontentloaded'}))?.ok())throw Error('Login failed');
        await page.locator('#user_login').fill('runtime_admin');
        await page.locator('#user_pass').fill(env.WU008_ADMIN_PASSWORD);
        await Promise.all([page.waitForURL(u=>!u.pathname.includes('wp-login.php'),{timeout:20000}),page.locator('#wp-submit').click()]);
        sources=observeVazirFontSources(page,origin,expected);
        if(!(await page.goto(urls[kind],{waitUntil:'load'}))?.ok()||page.url()!==urls[kind])throw Error('Wrong native page');
        await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
        const before=await page.evaluate(snapshotTarget,kind);
        if(!before)throw Error('Native owner not established');
        observer=await beginOfficialTargetObservation(page,faces,sources);
        const result=await observer.observe(before.selector);
        const after=await page.evaluate(snapshotTarget,kind);
        if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Target changed');
        const glyph=result.status==='SOURCE_AND_TEXT_RUN_PASS'?'OFFICIAL':result.status==='FAIL'&&result.reason==='WRONG_FONT'?'WRONG':null;
        await observer.stop();observer=null;
        await page.close();await sources.finish({requireFont:true});sources=null;
        if(!errors&&glyph&&result.glyph?.eligible>0)witness={text:sha(JSON.stringify(before.text)),native:before.native,eligible:result.glyph.eligible,glyph};
      }catch{/* No incomplete witness may be interpreted as positive evidence. */}
      finally{if(observer)await observer.stop();if(sources)sources.stop();await context.close();}
      rows.push({kind,width,witness});
    }
  }finally{await browser.close();}
  fs.writeFileSync(path.join(env.WU008_PACKAGE_DIR,'g013-native-'+mode+'.json'),JSON.stringify({head,snapshot,mode,rows}),{mode:0o600});
}
function report(){
  const env=process.env;
  const read=mode=>JSON.parse(fs.readFileSync(path.join(env.WU008_PACKAGE_DIR,'g013-native-'+mode+'.json'),'utf8'));
  const on=read('ON'),off=read('OFF');
  if(![[on,'ON'],[off,'OFF']].every(([x,m])=>x.mode===m&&x.head===env.WU008_PGR_SHA&&x.snapshot===env.WU008_G013_DB_SNAPSHOT_SHA&&Array.isArray(x.rows)&&x.rows.length===cases.length&&cases.every(([kind,width],i)=>x.rows[i]?.kind===kind&&x.rows[i]?.width===width)))throw Error('Mismatched comparison identity');
  console.log('G013 native_font '+on.rows.map((v,i)=>compareTarget(v.witness,off.rows[i].witness)).join(','));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const arg=process.argv[2];
  if(['ON','OFF'].includes(arg))await capture(arg);
  else if(arg==='compare')report();
  else throw Error('Invalid diagnostic mode');
}
