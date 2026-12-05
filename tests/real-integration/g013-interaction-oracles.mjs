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

// A self-contained page.evaluate/waitForFunction predicate. Bind the readiness
// and native direction to the same actual Inbox owner, not any AG Grid on the
// page. Missing/ambiguous ownership or a busy grid cannot produce a PASS.
export function readOwnedInboxGrid(){
  const visible=e=>{if(!e)return false;const r=e.getBoundingClientRect(),s=getComputedStyle(e);
    return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden';};
  const hosts=[...document.querySelectorAll('[data-js="gflow-inbox"]')];
  if(hosts.length!==1)return null;
  const host=hosts[0];
  let roots=[...host.querySelectorAll('.ag-root-wrapper')].filter(visible);
  if(!roots.length)roots=[...host.querySelectorAll('.ag-root')].filter(visible);
  if(roots.length!==1)return null;
  const root=roots[0];
  const nodes=[root,...root.querySelectorAll('.ag-root-wrapper,.ag-root,.ag-theme-alpine')].filter(visible);
  const directions=new Set();
  for(const node of nodes){
    if(node.classList.contains('ag-rtl'))directions.add('rtl');
    if(node.classList.contains('ag-ltr'))directions.add('ltr');
  }
  const count=selector=>[...root.querySelectorAll(selector)].filter(visible).length;
  const headers=count('.ag-header-cell');
  const rows=count('.ag-center-cols-container .ag-row');
  const empty=count('.ag-overlay-no-rows-center,.ag-overlay-no-rows-wrapper');
  const loading=[...host.querySelectorAll('.ag-overlay-loading-center,.ag-overlay-loading-wrapper,[aria-busy="true"]')].filter(visible).length;
  const id=host.dataset?.gridId||'inbox_default';
  const cfg=window.gflow_config?.grids?.[id]?.grid_options;
  // Preserve the admitted existing empty-overlay readiness condition. Initial
  // config rowData alone is not a live row-model witness (separate evidence gap).
  if(!headers||loading||!(rows||(empty&&Array.isArray(cfg?.rowData)&&cfg.rowData.length===0)))return null;
  return {rows,headers,empty,loading,mode:directions.size===1?[...directions][0]:null,
    enableRtl:typeof cfg?.enableRtl==='boolean'?cfg.enableRtl:null,grid_nodes:nodes.length};
}
