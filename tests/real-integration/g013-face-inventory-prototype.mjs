// Runner-private proof predicate. Expected names come only from verified font
// bytes; all loaded copies must be accounted for and source-verified.
const failure=reason=>({status:'NOT_PROVEN',reason,allowed:[]});
const desc=(f,event)=>event?[f.fontFamily,f.fontWeight,f.fontStyle,f.fontStretch,f.unicodeRange]:[f.family,f.weight,f.style,f.stretch,f.unicodeRange];
const descriptor=(f,event)=>{const a=desc(f,event);return a.every(x=>typeof x==='string'&&x.length>0)?JSON.stringify(a):null;};
const names=f=>f.familyNames??[f.familyName];
const validNames=f=>Array.isArray(names(f))&&names(f).length>0&&names(f).length<=16&&names(f).every(n=>typeof n==='string'&&n.length>0&&n.length<=128)&&new Set(names(f)).size===names(f).length&&names(f).includes(f.familyName);
export function classifyFaceInventory(events,loaded,expected,verified){
  if(!Array.isArray(events)||!Array.isArray(loaded)||!Array.isArray(expected)||!(verified instanceof Set)||!expected.length||events.length>128||loaded.length>128)return failure('INPUT');
  const expectedSources=new Map(),platforms=new Set(),families=new Set();
  for(const f of expected){
    if(!f||!descriptor(f,false)||typeof f.source!=='string'||!f.source||typeof f.familyName!=='string'||!validNames(f)||typeof f.platformFamilyName!=='string'||!names(f).includes(f.platformFamilyName)||typeof f.postScriptName!=='string'||!f.postScriptName||expectedSources.has(f.source))return failure('EXPECTED_IDENTITY');
    expectedSources.set(f.source,f);for(const n of names(f))platforms.add(n);families.add(f.family);
  }
  const observed=new Map(),allowed=[];
  for(const e of events){
    if(!e||!descriptor(e,true)||typeof e.platformFontFamily!=='string'||!e.platformFontFamily)return failure('EVENT_IDENTITY');
    const k=descriptor(e,true),ref=expectedSources.get(e.src);
    const relevant=families.has(e.fontFamily)||platforms.has(e.platformFontFamily)||Boolean(ref);
    if(relevant){
      if(!ref)return failure('SOURCE_UNKNOWN');
      if(!verified.has(e.src))return failure('SOURCE_UNVERIFIED');
      if(descriptor(ref,false)!==k)return failure('DESCRIPTOR_MISMATCH');
      if(e.platformFontFamily!==ref.platformFamilyName)return failure('PLATFORM_NAME_MISMATCH');
      // Use the independent browser's glyph identity, not its event name.
      // The exact observed event name was checked separately above.
      allowed.push({familyName:ref.familyName,postScriptName:ref.postScriptName});
    }
    const prev=observed.get(k);
    if(prev){
      // Identical declarations can emit multiple events. Do not deduplicate
      // counts or accept ambiguous distinct sources under one descriptor.
      if(typeof e.src!=='string'||!e.src||prev.source!==e.src||prev.platform!==e.platformFontFamily)return failure('AMBIGUOUS_EVENT');
      prev.count++;
    }else observed.set(k,{source:e.src,platform:e.platformFontFamily,count:1});
  }
  const current=new Map();
  for(const f of loaded){
    const k=f&&descriptor(f,false);
    if(!k||!observed.has(k))return failure('UNACCOUNTED_LOADED_FACE');
    current.set(k,(current.get(k)??0)+1);
  }
  if(current.size!==observed.size)return failure('UNACCOUNTED_EVENT');
  for(const [k,e] of observed)if(current.get(k)!==e.count)return failure('FACE_COUNT_MISMATCH');
  if(!allowed.length)return failure('NO_OFFICIAL_FACE');
  return {status:'SOURCE_INVENTORY_PASS',reason:'EXACT_LOADED_FACE_INVENTORY',allowed};
}
