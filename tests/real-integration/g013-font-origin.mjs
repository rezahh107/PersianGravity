// Runner-private source verification, not glyph attribution or visual acceptance.
import crypto from 'node:crypto';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {VAZIR, validateOfficial} from './vazir-release-verify.mjs';

const weights=['300','400','500','700','900'];
const members=weights.map(w=>`vazir-font-wp/assets/fonts/vazirmatn-${w}.woff2`);
const prefix='/wp-content/plugins/';
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const rejected=()=>Error('G013_VAZIR_FONT_SOURCE_NOT_PROVEN');

// Internal archive-member operation; production callers must use the pinned
// release wrapper below. Exported to exercise real ZIP reads with test data.
export function digestFontMembers(zip){
  const names=execFileSync('unzip',['-Z1',zip],{encoding:'utf8'}).trim().split('\n');
  return new Map(members.map(member=>{
    if(names.filter(n=>n===member).length!==1)throw rejected();
    const bytes=execFileSync('unzip',['-p',zip,member],{maxBuffer:1024*1024});
    if(bytes.length<48||bytes.subarray(0,4).toString('ascii')!=='wOF2')throw rejected();
    return [prefix+member,sha(bytes)];
  }));
}
export function verifiedVazirFontDigests(packageDir,profile){
  if(profile==='BASELINE')return new Map();
  if(profile!=='WITH_VAZIR'||typeof packageDir!=='string'||!path.isAbsolute(packageDir))throw rejected();
  validateOfficial(packageDir);
  return digestFontMembers(path.join(packageDir,VAZIR.zip));
}

// Same existing candidate namespace, but exact canonical URL path + exact
// release bytes are required. No font contents, URLs or hashes enter evidence.
const candidate=raw=>/vazirmatn[^/?#]*\.woff2(?:[?#]|$)|\/vazir-font-wp\/[^?#]*\.woff2(?:[?#]|$)/i.test(String(raw));
function admitted(raw,origin,expected){
  try{
    const url=new URL(raw);
    if(url.origin!==origin||url.username||url.password||url.hash)return null;
    const digest=expected.get(url.pathname);
    return typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest)?digest:null;
  }catch{return null;}
}
async function boundedBody(response){
  let timer;
  try{
    return await Promise.race([Promise.resolve().then(()=>response.body()),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(rejected()),10000);
    })]);
  }finally{clearTimeout(timer);}
}

export function observeVazirFontSources(page,origin,expected){
  if(!(expected instanceof Map)||new URL(origin).origin!==origin)throw rejected();
  const pending=new Set();
  const verifiedUrls=new Set();
  let failed=false,seen=0,verified=0;
  const onResponse=response=>{
    const raw=response.url();
    if(!candidate(raw))return;
    seen++;
    const digest=admitted(raw,origin,expected);
    if(seen>100||!digest||response.status()!==200){failed=true;return;}
    const job=boundedBody(response).then(bytes=>{
      if(!Buffer.isBuffer(bytes)||bytes.length<48||sha(bytes)!==digest)failed=true;
      else {verified++;verifiedUrls.add(raw);}
    }).catch(()=>{failed=true;});
    pending.add(job);
    job.then(()=>pending.delete(job));
  };
  const onFailed=request=>{if(candidate(request.url()))failed=true;};
  page.on('response',onResponse);
  page.on('requestfailed',onFailed);
  const stop=()=>{page.off('response',onResponse);page.off('requestfailed',onFailed);};
  const settle=async()=>{
    while(pending.size)await Promise.all([...pending]);
    if(failed||seen!==verified)throw rejected();
  };
  return {settle,stop,async verifiedSources(){await settle();return new Set(verifiedUrls);},async finish({requireFont=false}={}){
    try{
      if(!page.isClosed())throw rejected();
      await settle();
      if(requireFont&&verified===0)throw rejected();
      return {verified};
    }finally{stop();}
  }};
}
