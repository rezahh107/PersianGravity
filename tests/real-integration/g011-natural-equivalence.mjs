// Test-only, deliberately bounded cross-boundary representation proof.
// This is not a general HTML normalizer and never alters the V2 byte oracle.
import { createHash } from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&same(Object.keys(v).sort(),[...k].sort());
const names=['CONFIRMATION_RECEIPT','SHORTCODE_RETURN','CONTENT_RETURN'];
const boundaries=['SHORTCODE_RETURN','CONTENT_RETURN','HTTP_RESPONSE'];
const classes=['EXACT_BYTES','LIMITED_REPRESENTATION','TEXT_CHANGED','STRUCTURE_CHANGED','ATTRIBUTES_CHANGED','MULTIPLE_PROPERTIES_CHANGED','UNSUPPORTED_MARKUP','HTTP_EMBEDDING_UNPROVEN'];
const props=['text','structure','attributes','expected','dom','formatting','visibility','geometry','contrast','accessibility_exposure'];
const gaps=['NOT_RUN','ATTRIBUTION_NOT_PROVEN','PRIVATE_OBSERVATION_INVALID','UNSUPPORTED_MARKUP','PROPERTY_CHANGED','HTTP_EMBEDDING_UNPROVEN','EXPECTED_NOT_PROVEN','DOM_NOT_PROVEN','DISPLAY_NOT_PROVEN','CONTROL_NOT_PROVEN','PROJECTION_INVALID'];
const tagSet=new Set(['div','strong','em','p','span','b','i']);
const entities=new Map([['&nbsp;','\u00a0'],['&#160;','\u00a0'],['&#xA0;','\u00a0'],['&#xa0;','\u00a0'],['&amp;','&'],['&#38;','&'],['&quot;','"'],['&#34;','"'],['&apos;',"'"],['&#39;',"'"]]);
function decode(value){
 // Only these complete, terminated spellings are mapped. No recursive decode.
 return value.replace(/&(?:[A-Za-z0-9#]+;)?/g,m=>{if(!entities.has(m))throw Error('UNSUPPORTED');return entities.get(m);});
}
export function parseBoundedFragment(html){
 if(typeof html!=='string'||html.length===0||Buffer.byteLength(html)>16384||/[\u0000\r\u0001-\u0008\u000b\u000c\u000e-\u001f]/u.test(html))return null;
 const tree=[],stack=[];let i=0,nodes=0;
 const append=n=>{if(++nodes>128)throw Error('LIMIT');(stack.at(-1)?.[3]??tree).push(n);};
 try{
  while(i<html.length){
   if(html[i]!=='<'){
    const end=html.indexOf('<',i),stop=end<0?html.length:end;
    append(['t',decode(html.slice(i,stop))]);i=stop;continue;
   }
   const close=/<\/([a-z]+)>/y;close.lastIndex=i;const c=close.exec(html);
   if(c){if(stack.at(-1)?.[1]!==c[1])return null;stack.pop();i=close.lastIndex;continue;}
   const open=/<([a-z]+)(?=[ \t\n>])/y;open.lastIndex=i;const o=open.exec(html);
   if(!o||!tagSet.has(o[1])||stack.length>=16||(['div','p'].includes(o[1])&&stack.some(n=>n[1]!=='div')))return null;
   i=open.lastIndex;const attrs=[],seen=new Set();
   for(;;){
    const end=/[ \t\n]*>/y;end.lastIndex=i;const e=end.exec(html);if(e){i=end.lastIndex;break;}
    const attr=/[ \t\n]+([a-z][a-z0-9_-]*)[ \t\n]*=[ \t\n]*(?:"([^"<]*)"|'([^'<]*)')/y;attr.lastIndex=i;const a=attr.exec(html);
    if(!a||seen.has(a[1])||attrs.length>=32)return null;
    seen.add(a[1]);attrs.push([a[1],decode(a[2]??a[3])]);i=attr.lastIndex;
   }
   const node=['e',o[1],attrs,[]];append(node);stack.push(node);
  }
  return stack.length?null:tree;
 }catch{return null;}
}
const textTree=t=>t.map(n=>n[0]==='t'?n[1]:textTree(n[3])).flat(Infinity);
const shape=t=>t.map(n=>n[0]==='t'?['t']:['e',n[1],shape(n[3])]);
const attributes=t=>t.flatMap(n=>n[0]==='t'?[]:[n[2],...attributes(n[3])]);
export function classifyFragments(a,b){
 const x=parseBoundedFragment(a),y=parseBoundedFragment(b);
 if(!x||!y)return {kind:'UNSUPPORTED_MARKUP',text:false,structure:false,attributes:false};
 const text=same(textTree(x),textTree(y)),structure=same(shape(x),shape(y)),attrs=same(attributes(x),attributes(y));
 const bad=[!text&&'TEXT_CHANGED',!structure&&'STRUCTURE_CHANGED',!attrs&&'ATTRIBUTES_CHANGED'].filter(Boolean);
 return {kind:bad.length>1?'MULTIPLE_PROPERTIES_CHANGED':bad[0]??(a===b?'EXACT_BYTES':'LIMITED_REPRESENTATION'),text,structure,attributes:attrs};
}
function envelope(tree,id,value){
 // No content is stripped for comparison. Only identical envelope whitespace
 // may surround the one wrapper; no extra element or non-whitespace text.
 if(!Array.isArray(tree))return null;
 const elements=tree.filter(n=>n[0]==='e');
 if(elements.length!==1||tree.some(n=>n[0]==='t'&&!/^[ \t\n]*$/.test(n[1])))return null;
 const w=elements[0],m=w[3][0];
 const host=(n,expected)=>n?.[0]==='e'&&n[1]==='div'&&n[2].some(a=>a[0]==='id'&&a[1]===expected)&&n[2].every(a=>['id','class'].includes(a[0]));
 if(!host(w,'gform_confirmation_wrapper_'+id)||w[3].length!==1||!host(m,'gform_confirmation_message_'+id))return null;
 const expected=[['e','strong',[],[['t','LEFT '+value]]],['e','em',[],[['t','\u00a0RIGHT']]],['t','\n\nTAIL-default']];
 return same(m[3],expected)?w:null;
}
export function expectedWrapper(html,id,value){return envelope(parseBoundedFragment(html),id,value);}
// Executed in the actual browser context, read-only. Returns an internal
// witness, never directly projected to the Actions log.
export function liveConfirmationWitness({id,value,httpBody}){
 const bad={tree:null,responseTree:null,formatting:false,visibility:false,geometry:false,contrast:false,accessibility_exposure:false};
 const wrapper=document.getElementById('gform_confirmation_wrapper_'+id),root=document.getElementById('gform_confirmation_message_'+id);
 const mains=document.querySelectorAll('main'),main=mains[0];
 if(mains.length!==1||!wrapper||!root||wrapper.parentElement!==main||root.parentElement!==wrapper||document.querySelectorAll('[id="gform_confirmation_wrapper_'+id+'"]').length!==1||document.querySelectorAll('[id="gform_confirmation_message_'+id+'"]').length!==1)return bad;
 let count=0;
 function tree(n){
  if(++count>128)throw Error('LIMIT');
  if(n.nodeType===3)return ['t',n.nodeValue];
  if(n.nodeType!==1||n.namespaceURI!=='http://www.w3.org/1999/xhtml')throw Error('MARKUP');
  return ['e',n.localName,[...n.attributes].map(a=>[a.name,a.value]),[...n.childNodes].map(tree)];
 }
 try{
  const result={...bad,tree:tree(main)};
  // Inert parse of the actual observed response, never attached/rendered.
  if(typeof httpBody==='string'&&httpBody.length<=4*1024*1024){
   const template=document.createElement('template');template.innerHTML=httpBody;
   const wr=template.content.querySelectorAll('[id="gform_confirmation_wrapper_'+id+'"]'),mr=template.content.querySelectorAll('[id="gform_confirmation_message_'+id+'"]');
   const rm=template.content.querySelectorAll('main');
   if(rm.length===1&&wr.length===1&&mr.length===1&&wr[0].parentElement===rm[0]&&mr[0].parentElement===wr[0]){count=0;result.responseTree=tree(rm[0]);}
  }
  const first='LEFT '+value,expected=first+'\u00a0RIGHT\n\nTAIL-default';
  if(root.textContent!==expected||innerWidth!==1280||innerHeight!==900)return result;
  let formatting=true,visibility=true,geometry=true,contrast=true,accessibility_exposure=true,offset=0;
  const color=s=>{const m=/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*(0|1|0?\.\d+))?\s*\)$/.exec(s);return m?[+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]]:null;};
  const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
  // Hit tests alone miss pointer-events:none overlays. Conservatively reject
  // overlap from visible non-ancestor elements outside the confirmation.
  const all=[...document.querySelectorAll('*')];
  if(all.length>4096)return result;
  const outside=[];
  for(const e of all){
   if(e.contains(root)||root.contains(e))continue;
   const s=getComputedStyle(e);
   if(s.display==='none'||s.visibility!=='visible'||Number(s.opacity)===0)continue;
   for(const pseudo of ['::before','::after']){const p=getComputedStyle(e,pseudo);if(!['none','normal'].includes(p.content)&&['absolute','fixed'].includes(p.position))visibility=false;}
   const r=e.getBoundingClientRect();if(r.width>0&&r.height>0)outside.push(r);
  }
  const walker=document.createTreeWalker(root,4);
  for(let n;(n=walker.nextNode());){
   const parent=n.parentElement,cs=getComputedStyle(parent),bold=Number(cs.fontWeight)>=600||cs.fontWeight==='bold',italic=/^(italic|oblique)/.test(cs.fontStyle);
   let bg=null,backgroundValid=true;
   for(let e=parent;e;e=e.parentElement){
    const s=getComputedStyle(e),b=color(s.backgroundColor);
    if(s.display==='none'||s.visibility!=='visible'||Number(s.opacity)!==1||s.contentVisibility==='hidden'||s.filter!=='none'||s.clipPath!=='none'||s.clip!=='auto'||s.maskImage!=='none'||s.backdropFilter!=='none')visibility=false;
    if(e.hidden||e.inert||e.getAttribute('aria-hidden')?.toLowerCase()==='true')accessibility_exposure=false;
    if(s.backgroundImage!=='none'||s.mixBlendMode!=='normal'||s.textShadow!=='none'||!b||(b[3]!==0&&b[3]!==1))backgroundValid=false;
    if(!bg&&b?.[3]===1)bg=b;
    for(const pseudo of ['::before','::after'])if(!['none','normal'].includes(getComputedStyle(e,pseudo).content))visibility=false;
   }
   if(!bg&&backgroundValid&&!matchMedia('(forced-colors: active)').matches&&!matchMedia('(prefers-color-scheme: dark)').matches&&['normal','light'].includes(getComputedStyle(document.documentElement).colorScheme)){
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.fillStyle='Canvas';ctx.fillRect(0,0,1,1);bg=[...ctx.getImageData(0,0,1,1).data];bg[3]/=255;
   }
   const fg=color(cs.color);
   if(cs.textTransform!=='none'||cs.webkitTextFillColor!==cs.color||parseFloat(cs.webkitTextStrokeWidth)!==0)visibility=false;
   if(!backgroundValid||!bg||!fg||fg[3]!==1||(Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05)<4.5)contrast=false;
   for(let j=0;j<n.nodeValue.length;j++,offset++){
    const ch=n.nodeValue[j],want=offset<first.length?'b':offset<first.length+6?'i':'n';
    if((bold?(italic?'x':'b'):(italic?'i':'n'))!==want)formatting=false;
    if(ch==='\n')continue;
    const r=document.createRange();r.setStart(n,j);r.setEnd(n,j+1);const rects=r.getClientRects(),q=rects[0];
    if(rects.length!==1||!q||q.width<=0||q.height<=0||q.left<0||q.top<0||q.right>innerWidth||q.bottom>innerHeight){geometry=false;continue;}
    for(let e=parent;e;e=e.parentElement){
     const s=getComputedStyle(e),b=e.getBoundingClientRect();
     if(s.overflowX!=='visible'&&(q.left<b.left+e.clientLeft||q.right>b.left+e.clientLeft+e.clientWidth))geometry=false;
     if(s.overflowY!=='visible'&&(q.top<b.top+e.clientTop||q.bottom>b.top+e.clientTop+e.clientHeight))geometry=false;
    }
    if(outside.some(b=>Math.min(q.right,b.right)>Math.max(q.left,b.left)&&Math.min(q.bottom,b.bottom)>Math.max(q.top,b.top)))visibility=false;
    for(const [x,y] of [[.5,.5],[.2,.2],[.8,.2],[.2,.8],[.8,.8]]){
     const hit=document.elementFromPoint(q.left+x*q.width,q.top+y*q.height);
     if(!hit||!(hit===parent||parent.contains(hit)))visibility=false;
    }
   }
  }
  return {...result,formatting:formatting&&offset===expected.length,visibility,geometry,contrast,accessibility_exposure};
 }catch{return bad;}
}
export function equivalenceGap(gap='NOT_RUN'){
 return {status:'NOT_PROVEN',gap:gaps.includes(gap)?gap:'PROJECTION_INVALID',boundaries:[],properties:Object.fromEntries(props.map(k=>[k,false]))};
}
export function evaluateEquivalence({rows,stageRows,receipt,stageDiagnostic,body,live,id,value,compareSnapshot}={}){
 if(stageDiagnostic?.attribution!=='VERIFIED'||stageDiagnostic?.validity!=='VALID'||stageDiagnostic.gap!=='NONE')return equivalenceGap('ATTRIBUTION_NOT_PROVEN');
 if(!Array.isArray(rows)||rows.length!==3||!Array.isArray(stageRows)||stageRows.length!==3||receipt?.form_id!==id||!Number.isSafeInteger(id)||id<1||typeof value!=='string'||value.length>80||!Buffer.isBuffer(body)||body.length>4*1024*1024)return equivalenceGap('PRIVATE_OBSERVATION_INVALID');
 const buffers=[];
 for(let i=0;i<3;i++){
  const r=rows[i],s=stageRows[i];
  if(!keys(r,['stage','sequence','request_token','content_b64'])||r.stage!==names[i]||r.stage!==s.stage||r.sequence!==i+1||r.sequence!==s.sequence||r.request_token!==s.request_token||typeof r.content_b64!=='string'||r.content_b64.length>21848)return equivalenceGap('PRIVATE_OBSERVATION_INVALID');
  const b=Buffer.from(r.content_b64,'base64');
  if(!b.length||b.length>16384||b.toString('base64')!==r.content_b64||!Buffer.from(b.toString('utf8'),'utf8').equals(b)||compareSnapshot(receipt,b)!==s.reason)return equivalenceGap('PRIVATE_OBSERVATION_INVALID');
  buffers.push(b);
 }
 if(buffers[0].length!==receipt.output_bytes||sha(buffers[0])!==receipt.output_sha256)return equivalenceGap('PRIVATE_OBSERVATION_INVALID');
 const [anchor,short,content]=buffers.map(b=>b.toString('utf8'));
 const a=classifyFragments(anchor,short),b=classifyFragments(anchor,content);
 // The exact WU008 theme has a literal single <main> enclosing the_content().
 // Compare its COMPLETE contents; never select only a matching wrapper/text.
 const raw=body.toString('utf8'),start=raw.indexOf('<main>'),end=raw.indexOf('</main>');
 const embedded=Buffer.from(raw,'utf8').equals(body)&&start>=0&&end>start+6&&raw.indexOf('<main>',start+1)===-1&&raw.indexOf('</main>',end+1)===-1;
 const http=embedded?raw.slice(start+6,end):null;
 const c=embedded?classifyFragments(anchor,http):{kind:'HTTP_EMBEDDING_UNPROVEN',text:false,structure:false,attributes:false};
 const boundaries=[a,b,c].map((x,i)=>({stage:boundariesNames(i),...x}));
 const w=expectedWrapper(anchor,id,value),actual=expectedWrapper(http,id,value),main=actual?['e','main',[],parseBoundedFragment(http)]:null;
 const dom=!!main&&same(live?.tree,main)&&same(live?.responseTree,main);
 const p={text:[a,b,c].every(x=>x.text),structure:[a,b,c].every(x=>x.structure),attributes:[a,b,c].every(x=>x.attributes),expected:!!w&&!!actual&&!!expectedWrapper(short,id,value)&&!!expectedWrapper(content,id,value),dom,formatting:dom&&live?.formatting===true,visibility:dom&&live?.visibility===true,geometry:dom&&live?.geometry===true,contrast:dom&&live?.contrast===true,accessibility_exposure:dom&&live?.accessibility_exposure===true};
 const gap=!embedded?'HTTP_EMBEDDING_UNPROVEN':[a,b,c].some(x=>x.kind==='UNSUPPORTED_MARKUP')?'UNSUPPORTED_MARKUP':![a,b,c].every(x=>x.text&&x.structure&&x.attributes)?'PROPERTY_CHANGED':!p.expected?'EXPECTED_NOT_PROVEN':!p.dom?'DOM_NOT_PROVEN':!Object.values(p).every(Boolean)?'DISPLAY_NOT_PROVEN':'NONE';
 return {status:gap==='NONE'?'LIMITED_MAPPING_OBSERVED':'NOT_PROVEN',gap,boundaries,properties:p};
}
const boundariesNames=i=>boundaries[i];
export function projectEquivalence(value,stageDiagnostic,admitted){
 if(!admitted||stageDiagnostic?.attribution!=='VERIFIED'||stageDiagnostic?.validity!=='VALID')return equivalenceGap('ATTRIBUTION_NOT_PROVEN');
 if(!keys(value,['status','gap','boundaries','properties'])||!keys(value.properties,props)||!props.every(k=>typeof value.properties[k]==='boolean'))return equivalenceGap('PROJECTION_INVALID');
 if(Array.isArray(value.boundaries)&&value.boundaries.length===0&&value.status==='NOT_PROVEN'&&gaps.includes(value.gap)&&props.every(k=>value.properties[k]===false))return equivalenceGap(value.gap);
 if(!Array.isArray(value.boundaries)||value.boundaries.length!==3||value.boundaries.some((x,i)=>!keys(x,['stage','kind','text','structure','attributes'])||x.stage!==boundaries[i]||!classes.includes(x.kind)||!['text','structure','attributes'].every(k=>typeof x[k]==='boolean')||(['EXACT_BYTES','LIMITED_REPRESENTATION'].includes(x.kind)!==['text','structure','attributes'].every(k=>x[k]))))return equivalenceGap('PROJECTION_INVALID');
 const classification=x=>{const bad=['text','structure','attributes'].filter(k=>!x[k]);return x.kind==='UNSUPPORTED_MARKUP'||x.kind==='HTTP_EMBEDDING_UNPROVEN'?bad.length===3:bad.length===0?['EXACT_BYTES','LIMITED_REPRESENTATION'].includes(x.kind):bad.length>1?x.kind==='MULTIPLE_PROPERTIES_CHANGED':x.kind===({text:'TEXT_CHANGED',structure:'STRUCTURE_CHANGED',attributes:'ATTRIBUTES_CHANGED'})[bad[0]];};
 if(value.boundaries.some(x=>!classification(x))||value.boundaries.slice(0,2).some(x=>x.kind==='HTTP_EMBEDDING_UNPROVEN'))return equivalenceGap('PROJECTION_INVALID');
 if(['text','structure','attributes'].some(k=>value.properties[k]!==value.boundaries.every(x=>x[k])))return equivalenceGap('PROJECTION_INVALID');
 const p=value.properties,bs=value.boundaries;
 if(!p.dom&&['formatting','visibility','geometry','contrast','accessibility_exposure'].some(k=>p[k]))return equivalenceGap('PROJECTION_INVALID');
 const gap=bs[2].kind==='HTTP_EMBEDDING_UNPROVEN'?'HTTP_EMBEDDING_UNPROVEN':bs.some(x=>x.kind==='UNSUPPORTED_MARKUP')?'UNSUPPORTED_MARKUP':!bs.every(x=>x.text&&x.structure&&x.attributes)?'PROPERTY_CHANGED':!p.expected?'EXPECTED_NOT_PROVEN':!p.dom?'DOM_NOT_PROVEN':!Object.values(p).every(Boolean)?'DISPLAY_NOT_PROVEN':'NONE';
 if(value.gap!==gap||value.status!==(gap==='NONE'?'LIMITED_MAPPING_OBSERVED':'NOT_PROVEN'))return equivalenceGap('PROJECTION_INVALID');
 // Full-fragment exact equality cannot coexist with an old marker-window mismatch.
 if(bs.some((x,i)=>x.kind==='EXACT_BYTES'&&stageDiagnostic.observations?.[i]?.reason!=='EXACT_MATCH'))return equivalenceGap('PROJECTION_INVALID');
 return {status:value.status,gap,boundaries:bs.map(x=>({stage:x.stage,kind:x.kind,text:x.text,structure:x.structure,attributes:x.attributes})),properties:Object.fromEntries(props.map(k=>[k,p[k]]))};
}

// Synthetic browser controls only: no product, no host request, no evidence
// substitution. They run in a separate page before the real journey.
export async function runEquivalenceBrowserControls(browser){
 let page;
 try{
  page=await browser.newPage({viewport:{width:1280,height:900}});
  const id=91,value='۱۴۰۵/۰۱/۰۱، ۰۱:۰۰';
  const fragment="<div id='gform_confirmation_wrapper_91'><div id='gform_confirmation_message_91'><strong>LEFT "+value+"</strong><em>&nbsp;RIGHT</em>\n\nTAIL-default</div></div>";
  const doc=(css='',extra='',attrs='')=>"<!doctype html><html><head><meta charset='UTF-8'><style>html,body{color:#111;background:#fff;font:18px/1.5 sans-serif}main{white-space:pre-wrap}"+css+"</style></head><body><main"+(attrs?" "+attrs:"")+">"+fragment+"</main>"+extra+"</body></html>";
  const cases=[
   [doc(),null],
   [doc('html,body{background:transparent}'),null],
   [doc('strong{font-weight:normal}'),'formatting'],
   [doc('strong{visibility:hidden}'),'visibility'],
   [doc('main{height:5px;overflow:hidden}'),'geometry'],
   [doc('html,body{color:#eee}'),'contrast'],
   [doc('','','aria-hidden="true"'),'accessibility_exposure'],
   [doc('','<div style="position:fixed;inset:0;background:#fff"></div>'),'visibility'],
   [doc('','<div style="position:fixed;inset:0;background:#fff;pointer-events:none"></div>'),'visibility'],
   [doc('strong{-webkit-text-fill-color:transparent}'),'visibility'],
   [doc('strong{text-transform:uppercase}'),'visibility'],
  ];
  for(const [html,negative] of cases){
   await page.setContent(html,{waitUntil:'load'});
   const w=await page.evaluate(liveConfirmationWitness,{id,value,httpBody:html});
   if(negative){if(!w.tree||!w.responseTree||!same(w.tree,w.responseTree)||w[negative]!==false)return false;}
   else if(!same(w.tree,['e','main',[],parseBoundedFragment(fragment)])||!same(w.responseTree,w.tree)||!['formatting','visibility','geometry','contrast','accessibility_exposure'].every(k=>w[k]===true))return false;
  }
  const original=doc();await page.setContent(original,{waitUntil:'load'});
  const changed=original.replace('TAIL-default','TAIL-other');
  const w=await page.evaluate(liveConfirmationWitness,{id,value,httpBody:changed});
  return !!w.tree&&!!w.responseTree&&!same(w.tree,w.responseTree);
 }catch{return false;}finally{if(page)await page.close();}
}
