// Pure predicates for the retained exact WU008 interaction fixtures.
export function isRequiredFixturePost({url,method,mainNavigation,postData},action,id){
  if(!Number.isSafeInteger(id)||id<1||method!=='POST'||mainNavigation!==true||
    typeof postData!=='string')return false;
  let target,actual;
  try{target=new URL(action);actual=new URL(url);}catch{return false;}
  target.hash='';actual.hash='';
  if(target.href!==actual.href)return false;
  const params=new URLSearchParams(postData);
  const exactly=(key,value)=>params.getAll(key).length===1&&params.get(key)===value;
  return exactly('gform_submit',String(id))&&exactly('input_1','');
}
export function matchesGravityViewRows(tables,tokens){
  if(!Array.isArray(tokens)||tokens.length!==3||new Set(tokens).size!==3||
    tokens.some(t=>typeof t!=='string'||!t.trim())||!Array.isArray(tables))return false;
  const matching=tables.filter(rows=>Array.isArray(rows)&&rows.length===3&&
    rows.every(cells=>Array.isArray(cells)&&cells.filter(c=>tokens.includes(c)).length===1)&&
    tokens.every(token=>rows.filter(cells=>cells.includes(token)).length===1));
  return matching.length===1;
}
