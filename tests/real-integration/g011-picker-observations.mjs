// Observation only. Native editor, picker, search and selection own all tested effects.
const assert = (value, reason, observed = false) => { if (!value) {const e=Error(reason);e.productObservation=observed;throw e;} };

export async function richProjection(page, html) {
  return page.evaluate(source => {
    const doc = new DOMParser().parseFromString(source, 'text/html'),body=doc.body;
    const norm = t => t.replaceAll('\u00a0', ' ');
    // Restrict to the fixture's meaningful content. Accept harmless span/div
    // wrappers, but not unrelated content, links, objects or extra styling.
    const invalid=[];
    if(doc.head.children.length||doc.body.attributes.length||doc.documentElement.attributes.length)invalid.push('EXTRA_DOCUMENT_MARKUP');
    for (const e of body.querySelectorAll('*')) {
      if (!['P','STRONG','B','EM','I','SPAN','DIV'].includes(e.tagName)) invalid.push('EXTRA_ELEMENT');
      // Native confirmation wrappers can carry known host identity attributes.
      const wrapper=e.tagName==='DIV'&&/^gform_confirmation_(message|wrapper)_\d+$/.test(e.id);
      for(const a of e.attributes){
        const style=a.name==='style'&&/^(?:(?:font-weight:\s*(?:bold|700)|font-style:\s*italic)\s*;?\s*)+$/i.test(a.value);
        const host=wrapper&&(a.name==='id'||(a.name==='class'&&a.value.split(/\s+/).every(c=>/^gform_confirmation_(message|wrapper)(_\d+)?$/.test(c))));
        if(!style&&!host)invalid.push('EXTRA_ATTRIBUTE');
      }
    }
    const outside = [];
    const walker = body.ownerDocument.createTreeWalker(body, 4);
    for (let node; (node=walker.nextNode());) if (!node.parentElement.closest('p') && norm(node.nodeValue).trim()) outside.push(norm(node.nodeValue));
    if (outside.length || body.querySelector('p p')) invalid.push('EXTRA_CONTENT');
    const paragraphs=[],styles=[];
    for(const p of body.querySelectorAll('p')){
      let text='',style='';const w=body.ownerDocument.createTreeWalker(p,4);
      for(let node;(node=w.nextNode());){
        const t=norm(node.nodeValue);let b=false,i=false;
        for(let e=node.parentElement;e&&e!==body;e=e.parentElement){b ||= ['B','STRONG'].includes(e.tagName)||['bold','700'].includes(e.style.fontWeight);i ||= ['I','EM'].includes(e.tagName)||e.style.fontStyle==='italic';}
        text+=t;style+=(b?(i?'x':'b'):(i?'i':'n')).repeat(t.length);
      }
      paragraphs.push(text);styles.push(style);
    }
    return {paragraphs,styles,text:paragraphs.join(''),invalid:[...new Set(invalid)]};
  },html);
}

// Diagnostic-only snapshots of the owned synthetic message. Never serialize
// arbitrary HTML, attribute values, other inputs, URLs, nonces or request data.
export async function boundedSaveBody(page, html, kind) {
  if (typeof html !== 'string' || html.length > 8192 || !['notification','default','conditional'].includes(kind)) {
    return {status:'UNAVAILABLE',reason:'BODY_TYPE_OR_LIMIT'};
  }
  const safe = await page.evaluate(({source,kind})=>{
    const doc=new DOMParser().parseFromString(source,'text/html'),body=doc.body;
    const known=['LEFT','RIGHT','TAIL-'+kind,'xx','{Probe name:1}','{pgr_jdate_created}',
      'ordinary','special','۱۴۰۵/۰۱/۰۱، ۰۱:۰۰','Original '+kind];
    const synthetic=t=>{for(const v of known)t=t.split(v).join('');return /^\s*$/.test(t.replaceAll('\u00a0',' '));};
    const text=body.textContent;
    // Keep literal HTML only when both markup and text belong to the small
    // fixture language. Unknown markup/attributes get counts, never raw bytes.
    const noTags=source.replace(/<\/?(?:p|strong|b|em|i|span|div|br)\s*\/?\s*>/gi,'');
    const exactSafe=synthetic(noTags.replace(/&(?:nbsp|#160|#x[aA]0);/g,' '));
    const count=tag=>body.querySelectorAll(tag).length;
    const shape={paragraphs:count('p'),line_breaks:count('br'),bold:count('strong,b'),italic:count('em,i'),divs:count('div'),spans:count('span'),
      elements:body.querySelectorAll('*').length,attributes:[...body.querySelectorAll('*')].reduce((n,e)=>n+e.attributes.length,0),
      linefeeds:(source.match(/\n/g)||[]).length,head_elements:doc.head.children.length};
    return {text_safe:synthetic(text),text:synthetic(text)?text:null,synthetic_html:exactSafe?source:null,shape,
      sentinels:{left:text.includes('LEFT'),right:text.includes('RIGHT'),tail:text.includes('TAIL-'+kind),placeholder:text.includes('xx'),native:text.includes('{Probe name:1}'),jalali:text.includes('{pgr_jdate_created}')}};
  },{source:html,kind});
  const projection=safe.text_safe?await richProjection(page,html):null;
  // Projection contains only fixture text after the whole-document allowlist.
  return {status:'OBSERVED',...safe,projection};
}

// Only the actual message field of a bounded native form POST. Both normal
// browser encodings are supported; no other parameters or raw body escape.
export async function messagePostValue(contentType, body, name) {
  if (!['_gform_setting_message','message'].includes(name)) return {status:'UNAVAILABLE',reason:'MESSAGE_FIELD_IDENTITY'};
  if (!(typeof body==='string'||body instanceof Uint8Array)||body.length>1024*1024) return {status:'UNAVAILABLE',reason:'POST_BODY_LIMIT_OR_ABSENT'};
  let values;
  try {
    if (/^application\/x-www-form-urlencoded(?:;|$)/i.test(contentType||'')) {
      const value=typeof body==='string'?body:new TextDecoder('utf-8',{fatal:true}).decode(body);
      values=new URLSearchParams(value).getAll(name);
    } else if (/^multipart\/form-data(?:;|$)/i.test(contentType||'')) {
      values=(await new Response(body,{headers:{'Content-Type':contentType}}).formData()).getAll(name);
    } else return {status:'UNAVAILABLE',reason:'POST_ENCODING'};
  } catch { return {status:'UNAVAILABLE',reason:'POST_PARSE'}; }
  if(values.length!==1)return {status:'UNAVAILABLE',reason:values.length?'DUPLICATE_MESSAGE_FIELD':'NO_MESSAGE_FIELD'};
  return typeof values[0]==='string'?{status:'OBSERVED',value:values[0]}:{status:'UNAVAILABLE',reason:'MESSAGE_NOT_TEXT'};
}

// A fixed fixture expectation. Only the inserted token style is a measured
// native-control parameter; surrounding styles and content never come from it.
export function expectedRich(kind,value,style){
  if(!['n','b','i','x'].includes(style))throw Error('RICH_TOKEN_STYLE');
  const paragraphs=['LEFT '+value+' RIGHT','TAIL-'+kind];
  return {paragraphs,styles:['b'.repeat(5)+style.repeat(value.length)+'i'.repeat(6),'n'.repeat(paragraphs[1].length)],text:paragraphs.join(''),invalid:[]};
}
export async function visualSelection(editable){
  return editable.evaluate(el=>{
    const doc=el.ownerDocument,s=doc.getSelection();
    if(!s||!s.rangeCount||!el.contains(s.anchorNode)||!el.contains(s.focusNode))return {start:null,end:null};
    const offset=(n,v)=>{const r=doc.createRange();r.selectNodeContents(el);r.setEnd(n,v);return r.toString().length;};
    const a=offset(s.anchorNode,s.anchorOffset),b=offset(s.focusNode,s.focusOffset);
    return {start:Math.min(a,b),end:Math.max(a,b)};
  });
}
// Bounded active-element identity, never arbitrary text, URLs or values.
export async function focusIdentity(page,editorId){
  return page.evaluate(id=>{
    const describe=(el,doc,owner)=>{
      if(!el)return {owner,tag:'NONE',ordinal:-1,id:''};
      const raw=el.id||'';
      const safe=[id,id+'-html',id+'-tmce',id+'_ifr'].includes(raw)||/^(mt-dropdown--trigger-|gform-dropdown-mt-search-|mceu_)\d+$/.test(raw)?raw:'';
      return {owner,tag:el.tagName,ordinal:[...doc.querySelectorAll('*')].indexOf(el),id:safe,role:({button:'button',textbox:'textbox',toolbar:'toolbar',menuitem:'menuitem',tab:'tab'})[el.getAttribute('role')]||''};
    };
    const el=document.activeElement,frame=document.getElementById(id+'_ifr');
    if(el===frame&&frame?.contentDocument)return describe(frame.contentDocument.activeElement,frame.contentDocument,'editor-frame');
    return describe(el,document,'document');
  },editorId);
}

// The start editor/selection is prepared outside the measured path. From then
// on, only actual keyboard events are used. No picker focus injection, DOM
// mutation, pointer selection, or simulated host insertion is permitted.
export async function keyboardPicker(page,ui,editorId,mode,[label,token],progress) {
  const original='LEFT xx RIGHT';
  const search=ui.dropdown.locator('input[id^="gform-dropdown-mt-search-"]');
  const option=ui.dropdown.locator('button[data-value="'+token+'"]');
  let editable=ui.textarea;
  const iframe=page.locator('#'+editorId+'_ifr');
  if(mode==='visual') {
    await page.locator('#'+editorId+'-tmce').click();
    editable=page.frameLocator('#'+editorId+'_ifr').locator('body');
    await editable.waitFor({state:'visible'});
  }
  const active=async locator=>await locator.count()===1 && locator.evaluate(el=>el.ownerDocument.hasFocus() && el.ownerDocument.activeElement===el);
  const editorActive=async()=>mode==='text'?active(editable):await active(iframe)&&await editable.evaluate(el=>el.ownerDocument.activeElement===el);
  const state=async()=>editable.evaluate((el,mode)=>{
    if(mode==='text')return {text:el.value,start:el.selectionStart,end:el.selectionEnd};
    const doc=el.ownerDocument,s=doc.getSelection();
    const offset=(node,n)=>{const r=doc.createRange();r.selectNodeContents(el);r.setEnd(node,n);return r.toString().length;};
    if(!s || !s.rangeCount || !el.contains(s.anchorNode) || !el.contains(s.focusNode))return {text:el.textContent,start:null,end:null};
    const a=offset(s.anchorNode,s.anchorOffset),b=offset(s.focusNode,s.focusOffset);
    return {text:el.textContent,start:Math.min(a,b),end:Math.max(a,b)};
  },mode);
  const prepare=async()=>{
    await editable.fill(original);
    await editable.evaluate((el,mode)=>{
      el.focus();
      if(mode==='text'){el.setSelectionRange(5,7);return;}
      const doc=el.ownerDocument,node=doc.createTreeWalker(el,4).nextNode();
      const r=doc.createRange();r.setStart(node,5);r.setEnd(node,7);
      const s=doc.getSelection();s.removeAllRanges();s.addRange(r);
    },mode);
    assert(await editorActive(),'KEYBOARD_START_FOCUS');
    const initial=await state();
    assert(initial.text===original&&initial.start===5&&initial.end===7,'KEYBOARD_START_SELECTION');
    return initial;
  };
  const focus=async()=>await editorActive()?'editor':await active(ui.trigger)?'trigger':await active(search)?'search':await active(option)?'option':'other';
  const phase={cancel:[],select:[],exploration:[]};
  let events=phase.cancel;
  // Observe trusted real keyboard events in the exact document/frame. Only
  // fixed navigation key identities are retained; never arbitrary typed text.
  const documents=[page.locator('html'),...(mode==='visual'?[editable]:[])];
  for(const root of documents)await root.evaluate(el=>{
    const doc=el.ownerDocument,events=[];
    const listener=e=>{if(events.length<32){const k=['Tab','Alt','F10','Control','Meta','Shift','Enter','Escape','End','a','A','!'].includes(e.key)?e.key:'OTHER';events.push({key:k,trusted:e.isTrusted,alt:e.altKey,shift:e.shiftKey,ctrl:e.ctrlKey,meta:e.metaKey});}};
    doc.addEventListener('keydown',listener,true);doc.__pgr12KeyboardWitness={events,listener};
  });
  const readKeys=async(clear=false)=>{
    const seen=[];for(let i=0;i<documents.length;i++){
      const values=await documents[i].evaluate((el,clear)=>{const a=el.ownerDocument.__pgr12KeyboardWitness.events.slice();if(clear)el.ownerDocument.__pgr12KeyboardWitness.events.length=0;return a;},clear);
      seen.push(...values.map(v=>({...v,owner:i===0?'document':'editor-frame'})));
    }return seen;
  };
  const trace=async(keyName,observedKeys=[])=>({key:keyName,focus:await focus(),identity:await focusIdentity(page,editorId),observed_keys:observedKeys});
  const key=async value=>{
    await readKeys(true);await page.keyboard.press(value);const keys=await readKeys(true);
    events.push(await trace(value,keys));progress({phase,...observed});
    const expected=value.split('+').at(-1).toLowerCase();
    assert(keys.some(k=>k.trusted===true&&k.key.toLowerCase()===expected),'KEYBOARD_EVENT_NOT_OBSERVED');
  };
  const observed={};
  const reach=async(target,keyName,limit=40)=>{
    const seen=new Set();
    for(let i=0;i<limit;i++){
      if(await focus()===target)return true;
      const identity=JSON.stringify(await focusIdentity(page,editorId));
      if(seen.has(identity))return false; // actual focus cycle or stationary control
      seen.add(identity);await key(keyName);
    }
    return await focus()===target;
  };
  let route;
  const open=async()=>{
    // Real focus-driven route discovery, with fresh identical selection for
    // each candidate. No picker focus injection or inferred DOM tab order.
    const routes=route?[route]:mode==='visual'?
      [['Alt+F10','Tab'],['Alt+F10','Shift+Tab'],['Shift+Tab','Shift+Tab'],['Tab','Tab']]:
      [['Shift+Tab','Shift+Tab'],['Tab','Tab']];
    const measured=events;
    for(const candidate of routes){
      const trial=[];events=trial;
      await prepare();await key(candidate[0]);
      const reached=await reach('trigger',candidate[1]);
      phase.exploration.push({route:candidate,trace:trial,reached});
      progress({phase,...observed});
      if(!reached)continue;
      route=candidate;events=measured;events.push(...trial);
      await key('Enter');await search.waitFor({state:'visible'});
      observed.native_only=(await ui.dropdown.locator('button[data-value^="{pgr_jdate_"]').count())===0;
      assert(observed.native_only===!token.startsWith('{pgr_jdate_'),'KEYBOARD_NATIVE_CONTROL');
      assert(await reach('search','Tab',12),'KEYBOARD_SEARCH_NOT_REACHED');
      return;
    }
    events=measured;throw Error('KEYBOARD_TRIGGER_NOT_REACHED');
  };
  const returnEditor=async()=>{
    const immediate=await focus();
    if(immediate!=='editor'){
      const back=route?.[1]==='Tab'?'Shift+Tab':'Tab';
      assert(await reach('editor',back)||await reach('editor',back==='Tab'?'Shift+Tab':'Tab'),'KEYBOARD_EDITOR_NOT_REACHED');
    }
    return immediate;
  };
  try {
  observed.cancel_start=await prepare();
  await open();
  await key('Escape');
  await search.waitFor({state:'hidden'});
  observed.cancel_immediate_focus=await returnEditor();
  observed.cancel_after=await state();progress({phase,...observed});
  assert(observed.cancel_after.text===original&&observed.cancel_after.start===5&&observed.cancel_after.end===7,'KEYBOARD_CANCEL_SELECTION',true);
  await key('!');
  observed.cancel_edit=await state();progress({phase,...observed});
  assert(observed.cancel_edit.text==='LEFT ! RIGHT','KEYBOARD_CANCEL_CONTINUATION',true);
  events=phase.select;
  observed.select_start=await prepare();
  await open();
  await key('ControlOrMeta+a');
  await page.keyboard.type(label);
  events.push(await trace('type-search'));
  await key('End');
  observed.search_value=await search.inputValue();
  assert(observed.search_value===label,'KEYBOARD_SEARCH_INPUT');
  await option.waitFor({state:'visible'});
  observed.option_label=(await option.innerText()).trim();
  observed.option_token=await option.getAttribute('data-value');
  assert(observed.option_token===token && observed.option_label===label,'KEYBOARD_OPTION_IDENTITY');
  assert(await reach('option','Tab'),'KEYBOARD_OPTION_NOT_REACHED');
  observed.before_enter={focus:await focus(),identity:await focusIdentity(page,editorId),selection:await state()};progress({phase,...observed});
  await key('Enter');
  observed.after_enter={focus:await focus(),identity:await focusIdentity(page,editorId),menu_visible:await search.isVisible(),selection:await state()};progress({phase,...observed});
  await search.waitFor({state:'hidden'});
  observed.menu_closed=true;
  observed.select_immediate_focus=await returnEditor();
  observed.select_after=await state();progress({phase,...observed});
  const caret=5+token.length;
  assert(observed.select_after.text==='LEFT '+token+' RIGHT'&&observed.select_after.start===caret&&observed.select_after.end===caret,'KEYBOARD_SELECT_CARET',true);
  await key('!');
  observed.select_edit=await state();progress({phase,...observed});
  assert(observed.select_edit.text==='LEFT '+token+'! RIGHT','KEYBOARD_SELECT_CONTINUATION',true);
  return {phase,...observed};
  }finally{
    for(const root of documents)await root.evaluate(el=>{const doc=el.ownerDocument,w=doc.__pgr12KeyboardWitness;if(w){doc.removeEventListener('keydown',w.listener,true);delete doc.__pgr12KeyboardWitness;}});
  }
}

// Full synthetic rich consumer observation. Unlike richProjection this does
// not assume that the final native consumer emits paragraphs. It preserves
// every meaningful character, its formatting ancestry, and the host boundary.
// Only fixed synthetic text, tag names and approved host identities escape.
export async function consumerProjection(page, html, kind, formId, value) {
  if(typeof html!=='string'||html.length>8192)return {status:'UNAVAILABLE',reason:'CONSUMER_BODY_LIMIT'};
  return page.evaluate(({html,kind,formId,value})=>{
    const doc=new DOMParser().parseFromString(html,'text/html');
    const root=kind==='notification'?doc.body:doc.getElementById('gform_confirmation_message_'+formId);
    const wrapper=kind==='notification'?null:doc.getElementById('gform_confirmation_wrapper_'+formId);
    const errors=[];
    const allowedText='LEFT '+value+'\u00a0RIGHT\n\nTAIL-'+kind;
    if(!root||kind!=='notification'&&(!wrapper||root.parentElement!==wrapper||doc.body.children.length!==1||doc.body.firstElementChild!==wrapper||wrapper.children.length!==1))return {status:'NOT_PROVEN',reason:'CONSUMER_ROOT'};
    // Notification envelope metadata is not exported. Inspect element kinds,
    // never vendor markup or attribute values. Unexpected executable markup fails.
    const headKinds=[...doc.head.children].map(e=>e.tagName);
    if(headKinds.some(t=>!['META','TITLE'].includes(t))||kind!=='notification'&&headKinds.length)errors.push('HEAD_MARKUP');
    if([...doc.head.querySelectorAll('*')].some(e=>!['META','TITLE'].includes(e.tagName)||[...e.attributes].some(a=>!['charset','http-equiv','content','name'].includes(a.name))||e.tagName==='TITLE'&&!['','PGR12 synthetic'].includes(e.textContent.trim())||e.tagName==='META'&&e.hasAttribute('http-equiv')&&e.getAttribute('http-equiv').toLowerCase()!=='content-type'))errors.push('HEAD_ATTRIBUTE');
    // Actual observed confirmation envelope is a two-div host wrapper. No
    // unexpected semantic elements, attributes, links or styling are accepted.
    const tagNames=[...root.querySelectorAll('*')].map(e=>e.tagName);
    const expectedTags=kind==='notification'?['STRONG','EM','BR','BR']:['STRONG','EM'];
    if(JSON.stringify(tagNames)!==JSON.stringify(expectedTags))errors.push('BODY_MARKUP');
    if([...root.querySelectorAll('*')].some(e=>e.attributes.length))errors.push('BODY_ATTRIBUTE');
    if(kind!=='notification'){
      for(const e of [wrapper,root]){
        if([...e.attributes].some(a=>!['id','class'].includes(a.name)))errors.push('HOST_ATTRIBUTE');
      }
      if(doc.body.textContent.trim()!==root.textContent.trim())errors.push('OUTSIDE_CONTENT');
    }
    if([...doc.body.attributes,...doc.documentElement.attributes].some(a=>!['dir','lang'].includes(a.name)))errors.push('DOCUMENT_ATTRIBUTE');
    let text='',styles='';const breaks=[];const walker=doc.createTreeWalker(root,5);
    for(let n;(n=walker.nextNode());){
      if(n.nodeType===1){if(n.tagName==='BR')breaks.push(text.length);continue;}
      let b=false,i=false;for(let e=n.parentElement;e&&e!==root;e=e.parentElement){b ||= e.tagName==='STRONG';i ||= e.tagName==='EM';}
      text+=n.nodeValue;styles+=(b?(i?'x':'b'):(i?'i':'n')).repeat(n.nodeValue.length);
    }
    // Only envelope-leading/trailing whitespace is incidental. The interior
    // NBSP, two linefeeds and TAIL remain exact; no general HTML/text stripping.
    const start=text.length-text.trimStart().length,end=text.trimEnd().length;
    text=text.slice(start,end);styles=styles.slice(start,end);
    const safe=text===allowedText;
    if(!safe)errors.push('CONTENT');
    return {status:errors.length?'NOT_PROVEN':'OBSERVED',text:safe?text:null,styles:safe?styles:null,
      tags:tagNames.every(t=>['STRONG','EM','BR'].includes(t))?tagNames:null,
      head:headKinds.every(t=>['TITLE','META'].includes(t))?headKinds:null,breaks:breaks.map(x=>x-start),
      root:kind==='notification'?'notification-body':'gform_confirmation_message_'+formId,
      wrapper:kind==='notification'?null:'gform_confirmation_wrapper_'+formId,invalid:[...new Set(errors)]};
  },{html,kind,formId,value});
}

// Observe the actual message in the loaded WordPress page, with native CSS
// and wrapper intact. Return only fixed fixture content, computed styles and
// geometry, never a page dump or external URL.
export async function visibleConsumer(page, kind, formId, value) {
  const root=page.locator('#gform_confirmation_message_'+formId);
  await root.waitFor({state:'visible'});
  await root.scrollIntoViewIfNeeded();
  await page.evaluate(async()=>{await document.fonts.ready;});
  const result=await root.evaluate((el,{kind,formId,value})=>{
    const expected='LEFT '+value+'\u00a0RIGHT\n\nTAIL-'+kind;
    const wrapper=el.parentElement,invalid=[];
    if(wrapper?.id!=='gform_confirmation_wrapper_'+formId)invalid.push('HOST_WRAPPER');
    if(el.textContent.trim()!==expected)invalid.push('HOST_CONTENT');
    if(JSON.stringify([...el.querySelectorAll('*')].map(e=>e.tagName))!==JSON.stringify(['STRONG','EM'])||[...el.querySelectorAll('*')].some(e=>e.attributes.length))invalid.push('HOST_MARKUP');
    const raw=el.textContent;
    const visibleAncestor=node=>{for(let e=node;e;e=e.parentElement){const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility!=='visible'||Number(cs.opacity)<=0||cs.contentVisibility==='hidden')return false;}return true;};
    const chars=[];let offset=0;const walker=document.createTreeWalker(el,4);
    for(let n;(n=walker.nextNode());){
      const cs=getComputedStyle(n.parentElement);
      for(let j=0;j<n.nodeValue.length;j++,offset++){
        const c=n.nodeValue[j];if(c==='\n'||c==='\r')continue;
        const range=document.createRange();range.setStart(n,j);range.setEnd(n,j+1);
        const rect=range.getBoundingClientRect();
        const bold=Number(cs.fontWeight)>=600||cs.fontWeight==='bold',italic=['italic','oblique'].some(v=>cs.fontStyle.startsWith(v));
        chars.push({offset,style:bold?(italic?'x':'b'):(italic?'i':'n') ,rect:[rect.x,rect.y,rect.width,rect.height].map(v=>Math.round(v*100)/100),visible:visibleAncestor(n.parentElement)});
      }
    }
    const start=raw.indexOf('LEFT '),tail=raw.indexOf('TAIL-'+kind),first=chars.find(c=>c.offset===start),last=chars.find(c=>c.offset===tail);
    const box=el.getBoundingClientRect(),cs=getComputedStyle(el);
    const safe=raw.trim()===expected;
    const inner=el.innerText;
    const normalized=inner.replace(/\s+/gu,' ').trim();
    if(normalized!==('LEFT '+value+' RIGHT TAIL-'+kind))invalid.push('VISIBLE_CONTENT');
    // Record full computed spans (including each visible character), the
    // actual native whitespace policy and line relation. Parity compares
    // the two authentic pages rather than requiring an invented paragraph.
    return {status:invalid.length?'NOT_PROVEN':'OBSERVED',text:safe?raw.trim():null,
      visible_text:normalized===('LEFT '+value+' RIGHT TAIL-'+kind)?inner:null,chars:safe?chars:[],invalid,
      root:el.id,wrapper:wrapper?.id==='gform_confirmation_wrapper_'+formId?wrapper.id:null,
      whitespace:cs.whiteSpace,direction:cs.direction,viewport:[innerWidth,innerHeight],
      style_sheets:{total:document.styleSheets.length,gravity_forms:[...document.styleSheets].filter(s=>s.href&&new URL(s.href,location.href).pathname.includes('/plugins/gravityforms/')).length},
      box:[box.x,box.y,box.width,box.height].map(v=>Math.round(v*100)/100),
      different_line:!!first&&!!last&&Math.abs(last.rect[1]-first.rect[1])>Math.max(first.rect[3],last.rect[3])/2};
  },{kind,formId,value});
  return result;
}
