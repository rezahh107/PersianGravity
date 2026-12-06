// Fast CI controls for the new private reader; no synthetic browser runtime or vendor substitute.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {writeOwnedGlyphWitness,checkOwnedGlyphFiles,inspectOwnedGlyphWitness,glyphImageDirectory,nativeHeadingCascade} from './g013-owned-glyph-witness.mjs';
const head='a'.repeat(40),snapshot='b'.repeat(64),formId=15;
const surfaces=['overview','gravity-form','settings','scanner','system-status','gravity-flow','flow-frontend'];
const count=surfaces.length*2;
const firstFour=values=>[...values,...Array(count-4).fill('PASS')];
function jpeg(width){
 const args=['-size',width+'x'+(width===1280?900:844),'xc:white','jpeg:-'];
 let r=spawnSync('magick',args);if(r.error?.code==='ENOENT')r=spawnSync('convert',args);
 assert.equal(r.status,0);return r.stdout;
}
test('exact scoped inventory, actual file hashes and counts are mandatory; no raw payload in CLI summary',()=>{
 const dir=fs.mkdtempSync(path.join(tmpdir(),'g013-glyph-reader-'));
 try{
  const observations=surfaces.flatMap(surface=>[1280,390].map(width=>{
   const image='with-vazir-fa_IR-'+surface+'-'+width+'.jpg';
   // File-identity-only fixtures; separate existing decoder tests enforce JPEG.
   const imageDir=glyphImageDirectory(surface,dir,dir);fs.mkdirSync(imageDir,{recursive:true});
   const bytes=surfaces.indexOf(surface)<2?Buffer.from(image):jpeg(width);fs.writeFileSync(path.join(imageDir,image),bytes);
   return {surface,width,image,formId:surface==='gravity-form'?formId:null,imageSha256:crypto.createHash('sha256').update(bytes).digest('hex'),status:'SOURCE_AND_TEXT_RUN_PASS',reason:'ALL_TARGET_TEXT_RUNS',counts:{eligible:1,proven:1,ambiguous:0,wrong:0}};
  }));
  const manifest=path.join(dir,'manifest.json');fs.writeFileSync(manifest,JSON.stringify({persiangravity_source_commit:head,form_id:formId}));
  writeOwnedGlyphWitness(dir,{head,snapshot,formId,observations});
  assert.deepEqual(checkOwnedGlyphFiles(dir,head,snapshot,manifest,dir),{codes:Array(count).fill('PASS'),complete:true});
  const doc=JSON.parse(fs.readFileSync(path.join(dir,'g013-owned-glyph-witness.json'),'utf8'));
  const check=x=>inspectOwnedGlyphWitness(x,{head,snapshot,formId,imageDir:dir,packageDir:dir});
  for(const mutate of [d=>d.head='c'.repeat(40),d=>d.snapshot='c'.repeat(64),d=>d.locale='en_US',d=>d.observations.pop(),d=>d.observations[1]=d.observations[0]]){const d=structuredClone(doc);mutate(d);assert.throws(()=>check(d));}
  for(const mutate of [d=>d.observations[0].counts.eligible=0,d=>d.observations[0].counts.ambiguous=1,d=>d.observations[0].counts.wrong=1,d=>d.observations[0].image='../private.jpg',d=>d.observations[2].formId=99,d=>d.observations[0].reason='PRIVATE_CANARY',d=>d.observations[0].status='PASS']){const d=structuredClone(doc);mutate(d);assert.equal(check(d).complete,false);}
  const partial=structuredClone(doc);partial.observations[0].status='NOT_PROVEN';partial.observations[0].reason='NO_VISIBLE_PERSIAN_TEXT_OR_DIGITS';assert.deepEqual(check(partial).codes,firstFour(['NO_VISIBLE_PERSIAN_TEXT_OR_DIGITS','PASS','PASS','PASS']));
  for(const reason of ['SOURCE_UNKNOWN','SOURCE_UNVERIFIED','DESCRIPTOR_MISMATCH','PLATFORM_NAME_MISMATCH','FACE_COUNT_MISMATCH','REFERENCE_SETUP','REFERENCE_LOAD','REFERENCE_EVENT','REFERENCE_GLYPH']){partial.observations[0].reason=reason;assert.deepEqual(check(partial).codes,firstFour([reason,'PASS','PASS','PASS']));}
  const native=structuredClone(doc);
  Object.assign(native.observations[4],{status:'FAIL',reason:'WRONG_FONT_NATIVE_RTL_HEADING',counts:{eligible:1,proven:0,ambiguous:0,wrong:1}});
  assert.equal(check(native).codes[4],'FAIL_NATIVE_RTL_HEADING_RULE');assert.equal(check(native).complete,false);
  const wrongCounts=structuredClone(native);wrongCounts.observations[4].counts.wrong=0;assert.equal(check(wrongCounts).codes[4],'INVALID');
  const wrongSurface=structuredClone(doc);Object.assign(wrongSurface.observations[0],{status:'FAIL',reason:'WRONG_FONT_NATIVE_RTL_HEADING',counts:{eligible:1,proven:0,ambiguous:0,wrong:1}});assert.equal(check(wrongSurface).codes[0],'INVALID');
  native.observations[4].status='NOT_PROVEN';assert.equal(check(native).codes[4],'INVALID');
  const extra=doc.observations[4],extraFile=path.join(glyphImageDirectory(extra.surface,dir,dir),extra.image);
  for(const bytes of [Buffer.from('not a jpeg'),jpeg(390)]){
   const d=structuredClone(doc);fs.writeFileSync(extraFile,bytes);d.observations[4].imageSha256=crypto.createHash('sha256').update(bytes).digest('hex');assert.equal(check(d).codes[4],'INVALID');
  }
  fs.unlinkSync(extraFile);assert.equal(check(doc).codes[4],'INVALID');
  fs.appendFileSync(path.join(dir,observations[0].image),'stale');assert.equal(check(doc).codes[0],'INVALID');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

// Exercise the actual shared publication consumer and exact new closed grammar.
test('actual workflow scoped glyph consumer preserves the qualification verdict and rejects unvalidated bytes',()=>{
 const workflow=fs.readFileSync(new URL('../../.github/workflows/wu008-real-integration.yml',import.meta.url),'utf8');
 const start=workflow.indexOf('          # Validate the entire bounded byte sequence');
 const end=workflow.indexOf('          # Private G013 scenes never enter public artifacts.',start);
 assert.ok(start>=0&&end>start);
 const block=workflow.slice(start,end).replace(/^          /gm,'');
 const dir=fs.mkdtempSync(path.join(tmpdir(),'g013-glyph-publication-'));
 try{
  const packages=path.join(dir,'packages'),file=path.join(packages,'g013-glyph-safe.txt'),summary=path.join(dir,'summary');
  fs.mkdirSync(packages);
  const good='G013 scoped_glyph '+firstFour(['PASS','OWNER_NOT_UNIQUE','FAIL_WRONG_FONT','INVALID']).join(',')+'\n';
  const run=(bytes,want,rc,sink=summary)=>{
   fs.rmSync(file,{force:true});fs.writeFileSync(summary,'');if(bytes!==null)fs.writeFileSync(file,bytes);
   const r=spawnSync('bash',['-c','set -euo pipefail\nprivate_dir="$1"; GITHUB_STEP_SUMMARY="$2"; qualification_rc="$3"\n'+block+'\nexit "$qualification_rc"','fixture',dir,sink,String(rc)],{encoding:'utf8'});
   assert.equal(r.status,rc);assert.equal(r.stdout,want);assert.equal(r.stderr,'');
   assert.equal(fs.readFileSync(summary,'utf8'),sink===summary?want:'');
  };
  for(const rc of [0,7]){
   run(good,good,rc);run(good,good,rc,dir);
   const native=good.replace('FAIL_WRONG_FONT','FAIL_NATIVE_RTL_HEADING_RULE');run(native,native,rc);run(native.replace('FAIL_NATIVE_RTL_HEADING_RULE','FAIL_NATIVE_RTL_HEADING_RULE_PRIVATE_CANARY'),'',rc);
   for(const reason of ['SOURCE_UNKNOWN','SOURCE_UNVERIFIED','DESCRIPTOR_MISMATCH','PLATFORM_NAME_MISMATCH','FACE_COUNT_MISMATCH','REFERENCE_SETUP','REFERENCE_LOAD','REFERENCE_EVENT','REFERENCE_GLYPH']){
    const line=good.replace('OWNER_NOT_UNIQUE',reason);run(line,line,rc);run(line.replace(reason,reason+'_PRIVATE_CANARY'),'',rc);
   }
   for(const bad of [null,'',good.trimEnd(),good+'PRIVATE_CANARY\n',good+'\n',good.replace('\n','\r\n'),good.replace('\n','\0\n'),good.replace('INVALID','PRIVATE_CANARY'),good.replace(',INVALID',''),good.replace('INVALID','INVALID,PASS'),good+'x'.repeat(16386)])run(bad,'',rc);
  }
  fs.rmSync(file,{force:true});fs.writeFileSync(path.join(dir,'target'),good);fs.symlinkSync(path.join(dir,'target'),file);
  const symlink=spawnSync('bash',['-c','set -euo pipefail\nprivate_dir="$1"; GITHUB_STEP_SUMMARY="$2"\n'+block+'\nexit 7','fixture',dir,summary],{encoding:'utf8'});
  assert.equal(symlink.status,7);assert.equal(symlink.stdout,'');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('exact loaded-face multiset admits identical official copies and byte-derived family aliases only',async()=>{
 const {classifyFaceInventory}=await import('./g013-face-inventory-prototype.mjs');
 const face={family:'Vazirmatn',weight:'700',style:'normal',stretch:'normal',unicodeRange:'U+0-10FFFF',source:'https://fixture.invalid/font.woff2',familyName:'ProbePersian',platformFamilyName:'ProbePersian Bold',familyNames:['ProbePersian','ProbePersian Bold'],postScriptName:'ProbePersian-Bold'};
 const loaded={family:face.family,weight:face.weight,style:face.style,stretch:face.stretch,unicodeRange:face.unicodeRange};
 const event={fontFamily:face.family,fontWeight:face.weight,fontStyle:face.style,fontStretch:face.stretch,unicodeRange:face.unicodeRange,src:face.source,platformFontFamily:'ProbePersian Bold'};
 const check=(e,l,v=new Set([face.source]))=>classifyFaceInventory(e,l,[face],v);
 for(const count of [1,2,3]){
  const good=check(Array(count).fill(event),Array(count).fill(loaded));assert.equal(good.status,'SOURCE_INVENTORY_PASS');
  assert.ok(good.allowed.every(x=>x.familyName==='ProbePersian'&&x.postScriptName===face.postScriptName));
 }
 assert.equal(check([event,event],[loaded]).reason,'FACE_COUNT_MISMATCH');
 assert.equal(check([event],[loaded,loaded]).reason,'FACE_COUNT_MISMATCH');
 assert.equal(check([event,{...event,src:'https://fixture.invalid/rival.woff2'}],[loaded,loaded]).reason,'SOURCE_UNKNOWN');
 assert.equal(check([event],[loaded],new Set()).reason,'SOURCE_UNVERIFIED');
 assert.equal(check([{...event,fontWeight:'400'}],[{...loaded,weight:'400'}]).reason,'DESCRIPTOR_MISMATCH');
 assert.equal(check([{...event,platformFontFamily:'Unrelated'}],[loaded]).reason,'PLATFORM_NAME_MISMATCH');
 assert.equal(check([event,{...event,platformFontFamily:'ProbePersian'}],[loaded,loaded]).reason,'PLATFORM_NAME_MISMATCH');
 assert.equal(check([event,{...event,fontFamily:'Rival',src:'data:font/woff2;base64,AAAA'}],[loaded,{...loaded,family:'Rival'}]).reason,'SOURCE_UNKNOWN');
});

// Synthetic CSSOM source/ownership controls, not a real WordPress observation.
test('native RTL heading diagnostic requires exact owner, active native rule and observed computed cascade',async()=>{
 const {runInNewContext}=await import('node:vm');
 const native='https://fixture.invalid/wp-admin/css/l10n-rtl.min.css';
 const check=(options={})=>{
  const wrap={fontFamily:'Vazirmatn, sans-serif'},parent={fontFamily:'Vazirmatn, sans-serif'};
  const h={tagName:'H1',childElementCount:0,fontFamily:'Arial, sans-serif',parentElement:parent,closest:()=>wrap,matches:()=>true};
  Object.assign(h,options.heading??{});Object.assign(parent,options.parent??{});
  const rule={type:1,selectorText:'.rtl h1,.rtl h2,.rtl h3,.rtl h4,.rtl h5,.rtl h6',style:{getPropertyValue:()=>options.value??'Arial, sans-serif',getPropertyPriority:()=>options.priority??''}};
  const sheet={href:options.href??native,ownerNode:{tagName:options.tag??'LINK'},disabled:options.disabled??false,media:{mediaText:options.media??''},cssRules:options.rules??[rule]};
  const sandbox={document:{querySelectorAll:()=>options.duplicate?[h,h]:[h],styleSheets:options.sheets??[sheet]},location:{origin:'https://fixture.invalid'},getComputedStyle:e=>e,matchMedia:()=>({matches:false}),URL};
  return runInNewContext('('+nativeHeadingCascade.toString()+')(".wrap.pgr-admin > h1")',sandbox);
 };
 assert.equal(check(),true);
 assert.equal(check({href:'https://fixture.invalid/wp-admin/load-styles.php?dir=rtl&load%5Bchunk_0%5D=common,l10n'}),true);
 for(const o of [{href:'https://other.invalid/wp-admin/css/l10n-rtl.css'},{href:'https://fixture.invalid/wp-admin/load-styles.php?dir=rtl&load=common'},{href:'https://fixture.invalid/wp-content/plugins/other/l10n-rtl.css'},{tag:'STYLE'},{disabled:true},{media:'print'},{rules:[]},{value:'serif'},{priority:'important'},{duplicate:true},{heading:{tagName:'P'}},{heading:{childElementCount:1}},{heading:{fontFamily:'Vazirmatn, sans-serif'}},{parent:{fontFamily:'Arial, sans-serif'}}])assert.equal(check(o),false,JSON.stringify(o));
});

// Actual supplemental reader and publication consumer. English-only selected
// targets are not positive glyph evidence; invalid/observed wrong font fails.
test('supplemental diagnostic preserves six scene identities, negative proof and bounded publication',async()=>{
 const {readSupplementalGlyph}=await import('./g013-supplemental-glyph.mjs');
 const dir=fs.mkdtempSync(path.join(tmpdir(),'g013-supplemental-record-'));
 try{
  const packages=path.join(dir,'packages'),core=path.join(dir,'core'),expanded=path.join(dir,'expanded');
  for(const d of [packages,core,expanded])fs.mkdirSync(d);
  const cases=['gravityview','gravityperks','perks-admin'].flatMap(surface=>[1280,390].map(width=>({surface,width})));
  const records=cases.map(({surface,width},i)=>{
   const image='with-vazir-fa_IR-'+surface+'-'+width+'.jpg',bytes=jpeg(width),imageDir=surface==='perks-admin'?expanded:core;
   fs.writeFileSync(path.join(imageDir,image),bytes);
   const c={schema:'g013-supplemental-glyph-v1',head,snapshot,profile:'WITH_VAZIR',locale:'fa_IR',surface,width,image,imageSha256:crypto.createHash('sha256').update(bytes).digest('hex'),code:i<2?'PASS':'NO_VISIBLE_PERSIAN_TEXT_OR_DIGITS',counts:i<2?{eligible:1,proven:1,ambiguous:0,wrong:0}:{eligible:0,proven:0,ambiguous:0,wrong:0}};
   fs.writeFileSync(path.join(packages,'g013-supplemental-'+surface+'-'+width+'.json'),JSON.stringify(c));return c;
  });
  const read=()=>readSupplementalGlyph(packages,head,snapshot,core,expanded);
  const expected=['PASS','PASS',...Array(4).fill('NO_VISIBLE_PERSIAN_TEXT_OR_DIGITS')];assert.deepEqual(read(),expected);
  const cli=()=>spawnSync(process.execPath,[new URL('./g013-supplemental-glyph.mjs',import.meta.url).pathname,'check',packages,head,snapshot,core,expanded],{encoding:'utf8'});
  let r=cli();assert.equal(r.status,0);assert.equal(r.stdout,'G013 supplemental_glyph '+expected.join(',')+'\n');
  const record=path.join(packages,'g013-supplemental-gravityview-1280.json'),base=records[0];
  const write=c=>fs.writeFileSync(record,JSON.stringify(c));
  write({...base,code:'FAIL_WRONG_FONT',counts:{eligible:1,proven:0,ambiguous:0,wrong:1}});assert.equal(read()[0],'FAIL_WRONG_FONT');assert.equal(cli().status,1);
  for(const c of [{...base,head:'c'.repeat(40)},{...base,code:'PASS',counts:{eligible:0,proven:0,ambiguous:0,wrong:0}},{...base,code:'PRIVATE_CANARY'},{...base,image:'../wrong.jpg'}]){write(c);assert.equal(read()[0],'INVALID');assert.equal(cli().status,1);}
  write(base);
  const workflow=fs.readFileSync(new URL('../../.github/workflows/wu008-real-integration.yml',import.meta.url),'utf8');
  const start=workflow.indexOf('          # Validate the entire bounded byte sequence'),end=workflow.indexOf('          # Private G013 scenes never enter public artifacts.',start);assert.ok(start>=0&&end>start);
  const block=workflow.slice(start,end).replace(/^          /gm,'');
  const file=path.join(packages,'g013-supplemental-glyph-safe.txt'),summary=path.join(dir,'summary'),good='G013 supplemental_glyph '+expected.join(',')+'\n';
  for(const rc of [0,7])for(const bytes of [good,good.trimEnd(),good+'PRIVATE_CANARY\n',good.replace('PASS','UNKNOWN'),good.replace('PASS,PASS','PASS'),good.replace('PASS,PASS','PASS,PASS,PASS'),good.replace('\n','\r\n'),good.replace('\n','\0\n')]){
   fs.writeFileSync(file,bytes);fs.writeFileSync(summary,'');
   const res=spawnSync('bash',['-c','set -euo pipefail\nprivate_dir="$1"; GITHUB_STEP_SUMMARY="$2"; qualification_rc="$3"\n'+block+'\nexit "$qualification_rc"','fixture',dir,summary,String(rc)],{encoding:'utf8'});
   assert.equal(res.status,rc);assert.equal(res.stdout,bytes===good?good:'');assert.equal(fs.readFileSync(summary,'utf8'),bytes===good?good:'');
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
