// Each retained case owns a distinct authenticated Page. Raw diagnostics stay
// private; only the existing allowed font filename/status records are emitted.
export function observePageEvents(page,siteOrigin) {
  const errors=[],consoleErrors=[],fonts=[];
  if(typeof siteOrigin!=='string'||new URL(siteOrigin).origin!==siteOrigin)
    throw Error('Exact font origin required');
  const onError=error=>errors.push(String(error).slice(0,170));
  const onConsole=msg=>{
    if(msg.type()==='error')consoleErrors.push(String(msg.text()).slice(0,170));
  };
  function recordFont(raw,status){
    let url;
    try{url=new URL(raw);}catch{
      if(/vazirmatn.*\.woff2|\/vazir-font-wp\/.*\.woff2/i.test(String(raw)))
        consoleErrors.push('Unadmitted Vazir font source');
      return;
    }
    const name=url.pathname.split('/').pop();
    const candidate=/vazirmatn.*\.woff2$/i.test(name)||
      /\/vazir-font-wp\/.*\.woff2$/i.test(url.pathname);
    if(!candidate)return;
    if(url.origin!==siteOrigin||url.username||url.password||
      !url.pathname.startsWith('/wp-content/plugins/vazir-font-wp/')||
      !/^vazirmatn-(?:300|400|500|700|900)\.woff2$/i.test(name)){
      // Do not collapse a foreign source into a trusted basename, and never
      // expose its URL/query or fabricate an allowed filename.
      consoleErrors.push('Unadmitted Vazir font source');
      return;
    }
    fonts.push({status,url:name});
  }
  const onFailed=request=>recordFont(request.url(),'FAILED');
  const onResponse=response=>recordFont(response.url(),response.status());
  page.on('pageerror',onError);
  page.on('console',onConsole);
  page.on('requestfailed',onFailed);
  page.on('response',onResponse);
  return {
    snapshot:()=>({font_network:fonts.slice(),page_errors:errors.slice(),console_errors:consoleErrors.slice()}),
    stop:()=>{
      page.off('pageerror',onError);
      page.off('console',onConsole);
      page.off('requestfailed',onFailed);
      page.off('response',onResponse);
    },
  };
}

// Freeze only after all consumer actions (including screenshot) and Page
// teardown. A close failure is a failed observation, never an admitted PASS.
export async function finishPageObservation(page,events){
  try{
    await page.close();
    return events.snapshot();
  }finally{events.stop();}
}

const knownPlugins=new Map([
  ['gravityview','GRAVITYVIEW'],
  ['persian-gravityforms','PERSIANGRAVITY'],
  ['gravityforms','GRAVITY_FORMS'],
  ['gravityflow','GRAVITY_FLOW'],
  ['gravityperks','GRAVITY_PERKS'],
  ['gp-advanced-select','ADVANCED_SELECT'],
  ['vazir-font-wp','VAZIR'],
]);
export const pageErrorOwners=[...knownPlugins.values(),'WP_CORE','WP_ADMIN','UNKNOWN'];

function firstSameOriginFrame(stack,siteOrigin) {
  const frame=String(stack||'').split('\n')
    .find(line=>/^\s*at\s/.test(line));
  const location=frame?.match(/(?:^|[\s(])(https?:\/\/[^\s)]+)/i)?.[1];
  if(!location)return null;
  const offset=location.match(/:(\d+):(\d+)$/);
  let url;
  try{url=new URL(offset?location.slice(0,offset.index):location);}
  catch{return null;}
  return url.origin===siteOrigin?{path:url.pathname,offset:offset?.[0]}:null;
}

export function pageErrorSignature(error,siteOrigin) {
  const frame=firstSameOriginFrame(error?.stack,siteOrigin);
  if(!frame?.offset||typeof error?.message!=='string')return null;
  // Compare privately within one runner. Never serialize this value or a hash of it.
  return JSON.stringify([frame.path,frame.offset,error.name,error.message]);
}

export function classifyPageErrorOwner(stack,siteOrigin) {
  const frame=firstSameOriginFrame(stack,siteOrigin);
  if(!frame)return 'UNKNOWN';
  const plugin=frame.path.match(/^\/wp-content\/plugins\/([^/]+)\//)?.[1];
  if(plugin)return knownPlugins.get(plugin)||'UNKNOWN';
  if(frame.path.startsWith('/wp-includes/'))return 'WP_CORE';
  if(frame.path.startsWith('/wp-admin/'))return 'WP_ADMIN';
  return 'UNKNOWN';
}
