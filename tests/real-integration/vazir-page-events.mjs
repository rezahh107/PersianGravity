// Per-navigation evidence must not outlive the actual page being measured.
export function observePageEvents(page) {
  const errors=[],consoleErrors=[],fonts=[];
  const onError=error=>errors.push(String(error).slice(0,170));
  const onConsole=msg=>{
    if(msg.type()==='error')consoleErrors.push(String(msg.text()).slice(0,170));
  };
  const onFailed=request=>{
    if(/vazirmatn.*\.woff2/i.test(request.url()))
      fonts.push({status:'FAILED',url:request.url().split('/').pop().split('?')[0]});
  };
  const onResponse=response=>{
    if(/\/vazir-font-wp\/.*\.woff2(?:\?|$)/i.test(response.url()))
      fonts.push({status:response.status(),url:response.url().split('/').pop().split('?')[0]});
  };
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
