// Observation only. Native editor, picker, search and selection own all tested effects.
const assert = (value, reason, observed = false) => { if (!value) {const e=Error(reason);e.productObservation=observed;throw e;} };

export async function richProjection(page, html) {
  return page.evaluate(source => {
    const body = new DOMParser().parseFromString(source, 'text/html').body;
    const normalize = text => text.replaceAll('\u00a0', ' ').trim();
    const outside = [];
    const walker = body.ownerDocument.createTreeWalker(body, 4);
    for (let node; (node=walker.nextNode());) {
      if (!node.parentElement.closest('p') && normalize(node.nodeValue)) outside.push(normalize(node.nodeValue));
    }
    const paragraphs = [...body.querySelectorAll('p')].map(p=>normalize(p.textContent));
    if (outside.length || body.querySelector('img,video,a,table,ul,ol,hr,script,style,iframe')) throw Error('RICH_EXTRA_CONTENT');
    return {paragraphs,bold:[...body.querySelectorAll('strong,b')].map(e=>normalize(e.textContent)),
      italic:[...body.querySelectorAll('em,i')].map(e=>normalize(e.textContent)),text:paragraphs.join('')};
  },html);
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
  const phase={cancel:[],select:[]};
  let events=phase.cancel;
  const key=async value=>{await page.keyboard.press(value);events.push({key:value,focus:await focus()});progress({phase,...observed});};
  const observed={};
  // Determine natural tab direction using the actual native DOM order.
  const triggerBefore=await ui.trigger.evaluate((trigger,selector)=>{
    const editor=trigger.ownerDocument.querySelector(selector);
    if(!editor)throw Error('KEYBOARD_EDITOR_IDENTITY');
    return !!(trigger.compareDocumentPosition(editor)&Node.DOCUMENT_POSITION_FOLLOWING);
  },mode==='text'?'#'+editorId:'#'+editorId+'_ifr');
  const toTrigger=triggerBefore?'Shift+Tab':'Tab';
  const fromTrigger=triggerBefore?'Tab':'Shift+Tab';
  const reach=async(target,keyName,limit=30)=>{
    for(let i=0;i<=limit;i++){
      if(await focus()===target)return;
      if(i<limit)await key(keyName);
    }
    throw Error('KEYBOARD_'+target.toUpperCase()+'_NOT_REACHED');
  };
  const open=async()=>{
    // TinyMCE may consume ordinary Tab inside its editor. Its native keyboard
    // toolbar shortcut is a measured keyboard action, not a focus injection.
    if(mode==='visual')await key('Alt+F10');
    await reach('trigger',toTrigger);
    await key('Enter');
    await search.waitFor({state:'visible'});
    await reach('search','Tab',12);
  };
  const returnEditor=async()=>{
    const immediate=await focus();
    if(immediate!=='editor')await reach('editor',fromTrigger);
    return immediate;
  };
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
  events.push({key:'type-search',focus:await focus()});
  await key('End');
  observed.search_value=await search.inputValue();
  assert(observed.search_value===label,'KEYBOARD_SEARCH_INPUT');
  await option.waitFor({state:'visible'});
  observed.option_label=(await option.innerText()).trim();
  observed.option_token=await option.getAttribute('data-value');
  assert(observed.option_token===token && observed.option_label.includes(label),'KEYBOARD_OPTION_IDENTITY');
  await reach('option','Tab');
  await key('Enter');
  await search.waitFor({state:'hidden'});
  observed.select_immediate_focus=await returnEditor();
  observed.select_after=await state();progress({phase,...observed});
  const caret=5+token.length;
  assert(observed.select_after.text==='LEFT '+token+' RIGHT'&&observed.select_after.start===caret&&observed.select_after.end===caret,'KEYBOARD_SELECT_CARET',true);
  await key('!');
  observed.select_edit=await state();progress({phase,...observed});
  assert(observed.select_edit.text==='LEFT '+token+'! RIGHT','KEYBOARD_SELECT_CONTINUATION',true);
  return {phase,...observed};
}
