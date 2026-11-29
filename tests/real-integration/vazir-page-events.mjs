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

export function classifyPageErrorOwner(stack,siteOrigin) {
  const frame=String(stack||'').split('\n')
    .find(line=>/^\s*at\s/.test(line));
  const location=frame?.match(/(?:^|[\s(])(https?:\/\/[^\s)]+)/i)?.[1];
  if(!location)return 'UNKNOWN';
  let url;
  try{url=new URL(location.replace(/:\d+:\d+$/,''));}
  catch{return 'UNKNOWN';}
  if(url.origin!==siteOrigin)return 'UNKNOWN';
  const plugin=url.pathname.match(/^\/wp-content\/plugins\/([^/]+)\//)?.[1];
  if(plugin)return knownPlugins.get(plugin)||'UNKNOWN';
  if(url.pathname.startsWith('/wp-includes/'))return 'WP_CORE';
  if(url.pathname.startsWith('/wp-admin/'))return 'WP_ADMIN';
  return 'UNKNOWN';
}
