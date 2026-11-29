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
