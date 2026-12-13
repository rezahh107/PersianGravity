// Test-only, private request binding. A deliberately narrow multipart scalar contract.
import { createHash } from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const token=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const nameOK=k=>/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(k);
const limit=65536;
export const bindingCodes=Object.freeze(['NOT_PROVEN','RAW_MATCH','PARSED_MULTIPART_MATCH']);
export const requestGaps=Object.freeze(['SERVER_ATTEMPT_COUNT_INVALID','SERVER_REQUEST_INVALID','SERVER_ATTEMPT_INCOMPLETE','REQUEST_TYPE_MISMATCH','REQUEST_LENGTH_MISMATCH','RAW_REQUEST_MISMATCH','RAW_INPUT_INVALID','RAW_INPUT_UNAVAILABLE','NATIVE_POST_UNSUPPORTED','NATIVE_POST_CHANGED','BROWSER_POST_UNSUPPORTED','PARSED_REQUEST_MISMATCH','SUBMISSION_COUNT_INVALID','STAGE_CONTEXT_INVALID','STAGE_REQUEST_IDENTITY_INVALID']);
export function multipartDigest(body,type) {
 if(!Buffer.isBuffer(body)||body.length<1||body.length>limit||typeof type!=='string')return null;
 const m=/^multipart\/form-data; boundary=([A-Za-z0-9_-]{1,70})$/i.exec(type);
 if(!m||m[0]!==type)return null;
 // Latin1 is a reversible byte view; values must roundtrip UTF-8 exactly.
 const delimiter='--'+m[1],s=body.toString('latin1');
 if(!s.startsWith(delimiter+'\r\n')||!s.endsWith('\r\n'+delimiter+'--\r\n'))return null;
 const pieces=s.slice(delimiter.length+2,-(delimiter.length+6)).split('\r\n'+delimiter+'\r\n');
 if(pieces.length<1||pieces.length>256)return null;
 const fields=new Map();
 for(const part of pieces){
  const i=part.indexOf('\r\n\r\n');if(i<0)return null;
  const h=/^Content-Disposition: form-data; name="([A-Za-z_][A-Za-z0-9_]{0,127})"$/i.exec(part.slice(0,i));
  if(!h||h[0]!==part.slice(0,i)||!nameOK(h[1])||fields.has(h[1]))return null;
  const v=Buffer.from(part.slice(i+4),'latin1');
  if(v.includes(0)||v.includes(Buffer.from('\r\n'+delimiter))||!Buffer.from(v.toString('utf8'),'utf8').equals(v))return null;
  fields.set(h[1],v.toString('base64'));
 }
 return sha(JSON.stringify([...fields].sort(([a],[b])=>a<b?-1:a>b?1:0)));
}
export function bindNaturalRequest({requestRows,posted,contentType}={}) {
 const fail=gap=>({binding:'NOT_PROVEN',gap});
 if(!Array.isArray(requestRows))return fail('SERVER_ATTEMPT_COUNT_INVALID');
 const starts=requestRows.filter(x=>x?.phase==='START'),ends=requestRows.filter(x=>x?.phase==='COMPLETE');
 if(starts.length!==1||ends.length>1)return fail('SERVER_ATTEMPT_COUNT_INVALID');
 if(ends.length!==1||requestRows.length!==2)return fail('SERVER_ATTEMPT_INCOMPLETE');
 const start=requestRows[0],r=requestRows[1];
 if(start?.phase!=='START'||r?.phase!=='COMPLETE'||Object.keys(start).sort().join('|')!=='phase|token'||!token(start.token)||start.token!==r.token)return fail('SERVER_ATTEMPT_INCOMPLETE');
 const shape=['phase','token','type','length','raw_status','raw_sha256','native_sha256','native_status','submission_count'];
 if(!r||Object.keys(r).sort().join('|')!==shape.sort().join('|')||!token(r.token)||typeof r.type!=='string'||!Number.isSafeInteger(r.length)||r.length<1||r.length>limit||!['AVAILABLE','NATURALLY_UNAVAILABLE','INVALID','UNAVAILABLE'].includes(r.raw_status)||!['NOT_NEEDED','UNSUPPORTED','CHANGED','VERIFIED'].includes(r.native_status))return fail('SERVER_REQUEST_INVALID');
 if(r.submission_count!==1)return fail('SUBMISSION_COUNT_INVALID');
 if(typeof contentType!=='string'||r.type!==contentType)return fail('REQUEST_TYPE_MISMATCH');
 if(!Buffer.isBuffer(posted)||posted.length!==r.length)return fail('REQUEST_LENGTH_MISMATCH');
 if(r.raw_status==='AVAILABLE'){
  if(!hash(r.raw_sha256)||r.native_status!=='NOT_NEEDED'||r.native_sha256!==null)return fail('SERVER_REQUEST_INVALID');
  if(sha(posted)!==r.raw_sha256)return fail('RAW_REQUEST_MISMATCH');
  return {binding:'RAW_MATCH',gap:'NONE',request:r};
 }
 if(r.raw_status==='INVALID')return fail('RAW_INPUT_INVALID');
 if(r.raw_status!=='NATURALLY_UNAVAILABLE')return fail('RAW_INPUT_UNAVAILABLE');
 if(r.raw_sha256!==null||!/^multipart\/form-data; boundary=[A-Za-z0-9_-]{1,70}$/i.test(r.type))return fail('SERVER_REQUEST_INVALID');
 if(r.native_status==='CHANGED')return fail('NATIVE_POST_CHANGED');
 if(r.native_status!=='VERIFIED'||!hash(r.native_sha256))return fail('NATIVE_POST_UNSUPPORTED');
 const digest=multipartDigest(posted,contentType);
 if(!digest)return fail('BROWSER_POST_UNSUPPORTED');
 if(digest!==r.native_sha256)return fail('PARSED_REQUEST_MISMATCH');
 return {binding:'PARSED_MULTIPART_MATCH',gap:'NONE',request:r};
}
