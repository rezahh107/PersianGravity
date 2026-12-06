// Local integration candidate for the existing runner-private font source observer.
// A positive result is source + target-text-run attribution, NOT visual acceptance.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {verifiedVazirFontDigests} from './g013-font-origin.mjs';
import {classifyFaceInventory} from './g013-face-inventory-prototype.mjs';
import {observeTargetPersianGlyphs} from './g013-target-glyphs.mjs';
const weights=['300','400','500','700','900'];
const prefix='/wp-content/plugins/vazir-font-wp/assets/fonts/';
const fail=()=>Error('G013_OFFICIAL_GLYPH_IDENTITY_NOT_PROVEN');
const need=ok=>{if(!ok)throw fail();};
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
// Digest-only seam for synthetic negative controls. The production wrapper
// below must derive its digest map from the pinned official release verifier.
export function facesFromVerifiedInstall(wpRoot,origin,digests){
  need(path.isAbsolute(wpRoot)&&new URL(origin).origin===origin&&/^https?:/.test(origin)&&digests instanceof Map&&digests.size===weights.length);
  return weights.map(weight=>{
    const pathname=prefix+'vazirmatn-'+weight+'.woff2';
    const expected=digests.get(pathname),file=path.join(wpRoot,pathname.slice(1));
    need(typeof expected==='string'&&/^[a-f0-9]{64}$/.test(expected));
    const stat=fs.lstatSync(file);
    need(stat.isFile()&&stat.size>=48&&stat.size<=1048576);
    const bytes=fs.readFileSync(file);
    need(bytes.subarray(0,4).toString('ascii')==='wOF2'&&digest(bytes)===expected);
    // Derive internal platform names from exactly the verified installed bytes.
    // The pinned plugin's real loader declares normal, static weight faces.
    const raw=execFileSync('fc-scan',['--format','%{family}\t%{postscriptname}\n',file],{encoding:'utf8',timeout:5000,maxBuffer:16384});
    need(digest(fs.readFileSync(file))===expected);
    const match=raw.match(/^([^\x00-\x1f\x7f]+)\t([^\x00-\x1f\x7f]+)\n$/);
    need(match&&match[2].length<=128);
    // Fontconfig can prefer the typographic family while Chromium reports the
    // legacy family. Keep only the bounded aliases reported for these bytes.
    const familyNames=[...new Set(match[1].split(','))];
    need(familyNames.length>0&&familyNames.length<=16&&familyNames.every(n=>n.length>0&&n.length<=128&&n.trim()===n));
    return {family:'Vazirmatn',weight,style:'normal',stretch:'normal',unicodeRange:'U+0-10FFFF',source:new URL(pathname,origin).href,familyName:familyNames[0],familyNames,postScriptName:match[2]};
  });
}
// Browser-local independent reference: no WordPress DOM, no network, one
// digest-verified font per fresh document. CDP event and glyph names are
// different observations; do not assume either equals a Fontconfig alias.
export async function browserFacesFromVerifiedInstall(browser,wpRoot,origin,digests){
  const installed=facesFromVerifiedInstall(wpRoot,origin,digests);
  let phase='REFERENCE_SETUP',context;
  try{
    context=await browser.newContext({offline:true});
    const result=[];
    for(const f of installed){
      phase='REFERENCE_SETUP';
      const pathname=new URL(f.source).pathname;
      const bytes=fs.readFileSync(path.join(wpRoot,pathname.slice(1)));
      need(digest(bytes)===digests.get(pathname));
      const src='data:font/woff2;base64,'+bytes.toString('base64');
      const page=await context.newPage();
      let cdp;
      try{
        phase='REFERENCE_LOAD';
        await page.setContent(`<style>@font-face{font-family:Vazirmatn;font-style:normal;font-weight:${f.weight};font-display:swap;src:url('${src}') format('woff2')}#target{font-family:Vazirmatn;font-weight:${f.weight};font-size:24px}</style><p id="target" lang="fa" dir="rtl">سلام فارسی ۱۲۳۴۵</p>`);
        const loaded=await page.evaluate(async weight=>{
          const faces=await document.fonts.load(weight+' 24px Vazirmatn','سلام فارسی ۱۲۳۴۵');
          await document.fonts.ready;
          return {selected:faces.length,all:[...document.fonts].map(x=>({family:x.family,weight:x.weight,style:x.style,stretch:x.stretch,unicodeRange:x.unicodeRange,status:x.status}))};
        },f.weight);
        need(loaded.selected===1&&loaded.all.length===1&&loaded.all[0].status==='loaded'&&['family','weight','style','stretch','unicodeRange'].every(k=>loaded.all[0][k]===f[k]));
        phase='REFERENCE_EVENT';
        cdp=await context.newCDPSession(page);
        const events=[];
        cdp.on('CSS.fontsUpdated',({font})=>{if(font)events.push(font);});
        await cdp.send('DOM.enable');await cdp.send('CSS.enable');
        const {root}=await cdp.send('DOM.getDocument',{depth:0});
        const {nodeIds}=await cdp.send('DOM.querySelectorAll',{nodeId:root.nodeId,selector:'#target'});
        need(nodeIds.length===1);
        const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId:nodeIds[0]});
        need(events.length===1&&events[0].src===src&&events[0].fontFamily===f.family&&events[0].fontWeight===f.weight&&events[0].fontStyle===f.style&&events[0].fontStretch===f.stretch&&events[0].unicodeRange===f.unicodeRange);
        phase='REFERENCE_GLYPH';
        need(fonts.length===1&&fonts[0].isCustomFont===true&&Number.isSafeInteger(fonts[0].glyphCount)&&fonts[0].glyphCount>0);
        const platformFamilyName=events[0].platformFontFamily,{familyName,postScriptName}=fonts[0];
        need([platformFamilyName,familyName,postScriptName].every(n=>typeof n==='string'&&n.length>0&&n.length<=128));
        const familyNames=[...new Set([...f.familyNames,f.postScriptName,platformFamilyName,familyName,postScriptName])];
        need(familyNames.length<=16);
        result.push({...f,familyName,postScriptName,platformFamilyName,familyNames});
      }finally{if(cdp)await cdp.detach().catch(()=>{});await page.close();}
    }
    return result;
  }catch{const e=fail();e.code=phase;throw e;}
  finally{if(context)await context.close();}
}
export async function officialVazirFaces(browser,packageDir,wpRoot,origin){
  return browserFacesFromVerifiedInstall(browser,wpRoot,origin,verifiedVazirFontDigests(packageDir,'WITH_VAZIR'));
}
export async function beginOfficialTargetObservation(page,expected,fontSources){
  const cdp=await page.context().newCDPSession(page),events=[];
  let overflow=false;
  const onFont=({font})=>{if(!font)return;if(events.length>=128){overflow=true;return;}events.push(font);};
  cdp.on('CSS.fontsUpdated',onFont);
  try{await cdp.send('DOM.enable');await cdp.send('CSS.enable');}catch(e){await cdp.detach().catch(()=>{});throw e;}
  const snapshot=async()=>{
    await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
    const loaded=await page.evaluate(()=>[...document.fonts].filter(f=>f.status==='loaded').slice(0,129).map(f=>({family:f.family,weight:f.weight,style:f.style,stretch:f.stretch,unicodeRange:f.unicodeRange})));
    const verified=await fontSources.verifiedSources();
    const inventory=overflow?{status:'NOT_PROVEN',reason:'EVENT_OVERFLOW',allowed:[]}:classifyFaceInventory(events,loaded,expected,verified);
    return {inventory,signature:JSON.stringify([events,loaded,[...verified].sort()])};
  };
  return {
    async observe(selector){
      const before=await snapshot();
      if(before.inventory.status!=='SOURCE_INVENTORY_PASS')return {status:'NOT_PROVEN',reason:before.inventory.reason};
      const glyph=await observeTargetPersianGlyphs(page,selector,before.inventory.allowed);
      const after=await snapshot();
      if(after.inventory.status!=='SOURCE_INVENTORY_PASS'||after.signature!==before.signature)return {status:'NOT_PROVEN',reason:'FONT_INVENTORY_CHANGED'};
      return {status:glyph.status==='PASS'?'SOURCE_AND_TEXT_RUN_PASS':glyph.status,reason:glyph.reason,glyph};
    },
    async stop(){cdp.off('CSS.fontsUpdated',onFont);await cdp.detach().catch(()=>{});}
  };
}
