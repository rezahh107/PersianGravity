const optionSelectors=[
  '[role="option"]','[class$="-option"]','[class*="-option "]',
  '[class$="__option"]','[class*="__option "]',
];
export const gravityViewOptionElements=optionSelectors.join(',');
export const gravityViewOptionSelector=optionSelectors.map(selector=>selector+':visible').join(',');

// Playwright serializes this function into the owning combobox document.
export function gravityViewTargetLabel(viewId, views=globalThis.gkGravityViewBlocks?.views){
  if(!/^[1-9][0-9]*$/.test(viewId)||!Array.isArray(views))return null;
  const normalize=label=>typeof label==='string'?label.replace(/\s+/g,' ').trim():'';
  const targets=views.filter(view=>view?.value===viewId);
  if(targets.length!==1)return null;
  const label=normalize(targets[0].label);
  if(!label.endsWith(' (#'+viewId+')')||views.filter(view=>normalize(view?.label)===label).length!==1)
    return null;
  return label;
}

export function exactGravityViewLabel(label){
  const escape=part=>part.replace(/[.*+?^$()|[\]\\{}]/g,'\\$&');
  return new RegExp('^\\s*'+label.split(' ').map(escape).join('\\s+')+'\\s*$');
}

// These selectors are available on the pinned WordPress 6.8.3 editor.
export function nativeEditorControlReady(postId, data=globalThis.wp?.data){
  const editor=data?.select('core/editor');
  const blocks=data?.select('core/block-editor')?.getBlocks();
  return String(editor?.getCurrentPostId())===String(postId)&&editor.getCurrentPostType()==='page'&&
    blocks?.length===1&&blocks[0].name==='core/paragraph';
}
