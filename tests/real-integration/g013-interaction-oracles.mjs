// Pure predicates for the retained exact WU008 interaction fixtures.
export async function classifyRequiredFixturePost({url,method,mainNavigation,contentType,postData},action,id){
  if(!Number.isSafeInteger(id)||id<1||method!=='POST'||mainNavigation!==true)return 'TARGET';
  let target,actual;
  try{target=new URL(action);actual=new URL(url);}catch{return 'TARGET';}
  target.hash='';actual.hash='';
  if(target.href!==actual.href)return 'TARGET';
  // Use the actual HTTP media type and bytes. Native HTML forms can use
  // multipart even for a text-only field; URLSearchParams alone is not a parser.
  if(typeof contentType!=='string'||!Buffer.isBuffer(postData)||postData.length===0||
    postData.length>1048576)return 'ENCODING';
  const media=contentType.split(';',1)[0].trim().toLowerCase();
  if(!['application/x-www-form-urlencoded','multipart/form-data'].includes(media))return 'ENCODING';
  let params;
  try{params=await new Response(postData,{headers:{'content-type':contentType}}).formData();}
  catch{return 'ENCODING';}
  const exactly=(key,value)=>params.getAll(key).length===1&&params.get(key)===value;
  if(!exactly('gform_submit',String(id))||!exactly('input_1',''))return 'FIELDS';
  return media==='multipart/form-data'?'MATCH_MULTIPART':'MATCH_URLENCODED';
}
export function matchesGravityViewRows(tables,tokens){
  if(!Array.isArray(tokens)||tokens.length!==3||new Set(tokens).size!==3||
    tokens.some(t=>typeof t!=='string'||!t.trim())||!Array.isArray(tables))return false;
  const matching=tables.filter(rows=>Array.isArray(rows)&&rows.length===3&&
    rows.every(cells=>Array.isArray(cells)&&cells.filter(c=>tokens.includes(c)).length===1)&&
    tokens.every(token=>rows.filter(cells=>cells.includes(token)).length===1));
  return matching.length===1;
}
