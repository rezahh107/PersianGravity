import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {digestFontMembers,verifiedVazirFontDigests,observeVazirFontSources} from './g013-font-origin.mjs';

// Synthetic independent byte oracle; actual official ZIP is required in WU008.
const origin='http://127.0.0.1:8080';
const prefix='/wp-content/plugins/vazir-font-wp/assets/fonts/';
const url=origin+prefix+'vazirmatn-400.woff2';
const bytes=Buffer.concat([Buffer.from('wOF2'),Buffer.alloc(64,7)]);
const other=Buffer.from(bytes);other[12]^=1;
const digest=b=>createHash('sha256').update(b).digest('hex');
const expected=new Map([[prefix+'vazirmatn-400.woff2',digest(bytes)]]);
class Page extends EventEmitter{closed=false;isClosed(){return this.closed;}close(){this.closed=true;}}
function response({href=url,status=200,body=()=>Promise.resolve(bytes)}={}){
  return {url:()=>href,status:()=>status,body};
}
function start(map=expected){const page=new Page();return {page,observer:observeVazirFontSources(page,origin,map)};}
for(const [name,opts] of [
  ['correct official-path bytes',{}],['version query allowed',{href:url+'?ver=1.5.0'}],
  ['unrelated font is not target proof',{href:origin+'/other/icon.woff2'}]
])test(name,async()=>{
  const {page,observer}=start();page.emit('response',response(opts));await observer.settle();page.close();
  assert.deepEqual(await observer.finish(),{verified:name.startsWith('unrelated')?0:1});
  assert.equal(page.listenerCount('response'),0);
});
for(const [name,opts] of [
  ['same filename HTTP 200 different bytes',{body:async()=>other}],
  ['same name and body wrong origin',{href:'https://example.invalid'+prefix+'vazirmatn-400.woff2'}],
  ['same origin wrong path',{href:origin+'/wp-content/plugins/vazir-font-wp/other/vazirmatn-400.woff2'}],
  ['wrong weight filename',{href:origin+prefix+'vazirmatn-700.woff2'}],
  ['redirect status',{status:302}],['404 status',{status:404}],
  ['missing body',{body:async()=>undefined}],['truncated body',{body:async()=>bytes.subarray(0,40)}],
  ['body unavailable',{body:async()=>{throw Error('private raw message');}}]
])test(name,async()=>{
  const {page,observer}=start();page.emit('response',response(opts));page.close();
  await assert.rejects(observer.finish(),/^Error: G013_VAZIR_FONT_SOURCE_NOT_PROVEN$/);
  assert.equal(page.listenerCount('response'),0);
});
test('baseline rejects even exact official bytes',async()=>{
  const {page,observer}=start(verifiedVazirFontDigests(undefined,'BASELINE'));
  page.emit('response',response());page.close();await assert.rejects(observer.finish());
});
test('failed target request cannot pass',async()=>{
  const {page,observer}=start();page.emit('requestfailed',{url:()=>url});page.close();await assert.rejects(observer.finish());
});
test('late mismatched second response still rejects after initial settle',async()=>{
  const {page,observer}=start();page.emit('response',response());await observer.settle();
  page.emit('response',response({body:async()=>other}));page.close();await assert.rejects(observer.finish());
});
test('body completion is awaited before early success',async()=>{
  const {page,observer}=start();let complete;const body=new Promise(resolve=>{complete=resolve;});
  page.emit('response',response({body:()=>body}));let done=false;const settle=observer.settle().then(()=>{done=true;});
  await new Promise(resolve=>setImmediate(resolve));assert.equal(done,false);complete(bytes);await settle;
  page.close();assert.deepEqual(await observer.finish({requireFont:true}),{verified:1});
});
test('no observed target cannot establish required source witness',async()=>{
  const {page,observer}=start();page.close();await assert.rejects(observer.finish({requireFont:true}));
});
test('final result must be after page close',async()=>{
  const {observer}=start();await assert.rejects(observer.finish());
});
test('archive member bytes map to their exact canonical paths; missing member fails',()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'g013-font-member-'));
  try{
    const names=['300','400','500','700','900'].map(w=>`vazir-font-wp/assets/fonts/vazirmatn-${w}.woff2`);
    mkdirSync(path.join(dir,'vazir-font-wp/assets/fonts'),{recursive:true});
    const independent=new Map();
    names.forEach((name,i)=>{const b=Buffer.concat([Buffer.from('wOF2'),Buffer.alloc(64,i)]);writeFileSync(path.join(dir,name),b);independent.set('/wp-content/plugins/'+name,digest(b));});
    const archive=path.join(dir,'synthetic.zip');
    execFileSync('zip',['-q',archive,...names],{cwd:dir});assert.deepEqual(digestFontMembers(archive),independent);
    const partial=path.join(dir,'partial.zip');execFileSync('zip',['-q',partial,...names.slice(0,4)],{cwd:dir});
    assert.throws(()=>digestFontMembers(partial));
    // Synthetic ZIP must never be treated as official production authority.
    writeFileSync(path.join(dir,'vazir-font-wp-1.5.0.zip'),bytes);
    assert.throws(()=>verifiedVazirFontDigests(dir,'WITH_VAZIR'),/SHA-256 mismatch/);
    assert.throws(()=>verifiedVazirFontDigests(dir,'UNKNOWN'));
  }finally{rmSync(dir,{recursive:true,force:true});}
});
