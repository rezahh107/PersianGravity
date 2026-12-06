// Local proof candidate. A caller must derive expected identities from the
// exact authenticated bytes and verify each selected response URL. This
// predicate cannot establish visibility, painting, or the real host inventory.
const failure=reason=>({status:'NOT_PROVEN',reason,allowed:[]});
const desc=(f,event)=>event?[f.fontFamily,f.fontWeight,f.fontStyle,f.fontStretch,f.unicodeRange]:[f.family,f.weight,f.style,f.stretch,f.unicodeRange];
const descriptor=(f,event)=>{const a=desc(f,event);return a.every(x=>typeof x==='string'&&x.length>0)?JSON.stringify(a):null;};
export function classifyFaceInventory(events,loaded,expected,verified){
  if(!Array.isArray(events)||!Array.isArray(loaded)||!Array.isArray(expected)||!(verified instanceof Set)||!expected.length||events.length>128||loaded.length>128)return failure('INPUT');
  const expectedSources=new Map(),platforms=new Set(),families=new Set();
  for(const f of expected){
    if(!f||!descriptor(f,false)||typeof f.source!=='string'||!f.source||typeof f.familyName!=='string'||!f.familyName||typeof f.postScriptName!=='string'||!f.postScriptName||expectedSources.has(f.source))return failure('EXPECTED_IDENTITY');
    expectedSources.set(f.source,f);platforms.add(f.familyName);families.add(f.family);
  }
  const observed=new Map();
  for(const e of events){
    if(!e||!descriptor(e,true)||typeof e.platformFontFamily!=='string'||!e.platformFontFamily)return failure('EVENT_IDENTITY');
    const k=descriptor(e,true);
    // Duplicate indistinguishable faces/events are not usable proof. Retain
    // this conservative ceiling rather than guessing which face rendered.
    if(observed.has(k))return failure('AMBIGUOUS_EVENT');
    observed.set(k,e);
  }
  const current=new Set();
  for(const f of loaded){
    const k=f&&descriptor(f,false);
    if(!k||current.has(k)||!observed.has(k))return failure('UNACCOUNTED_LOADED_FACE');
    current.add(k);
  }
  if(current.size!==observed.size)return failure('UNACCOUNTED_EVENT');
  const allowed=[];
  for(const e of observed.values()){
    const ref=expectedSources.get(e.src);
    const relevant=families.has(e.fontFamily)||platforms.has(e.platformFontFamily)||Boolean(ref);
    if(!relevant)continue;
    if(!ref||!verified.has(e.src)||descriptor(ref,false)!==descriptor(e,true)||e.platformFontFamily!==ref.familyName)return failure('RIVAL_OR_UNVERIFIED_SOURCE');
    allowed.push({familyName:ref.familyName,postScriptName:ref.postScriptName});
  }
  if(!allowed.length)return failure('NO_OFFICIAL_FACE');
  return {status:'SOURCE_INVENTORY_PASS',reason:'EXACT_LOADED_FACE_INVENTORY',allowed};
}
