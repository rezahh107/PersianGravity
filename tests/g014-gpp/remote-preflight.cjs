'use strict';
// Authorized synthetic fixture only; never emit target URL, account, page HTML or raw errors.
const { chromium } = require('playwright');
async function main() {
  const raw = process.env.PGR_DEMO_URL;
  const user = process.env.PGR_DEMO_USERNAME;
  const password = process.env.PGR_DEMO_PASSWORD;
  if (!raw || !user || !password) throw Error('MISSING_DEMO_CONFIGURATION');
  let base;
  try { base = new URL(raw); } catch { throw Error('INVALID_DEMO_BASE_URL'); }
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || base.port ||
      !/^[a-z0-9.-]+$/i.test(base.hostname) || !/[a-z]/i.test(base.hostname) || !base.hostname.includes('.') ||
      base.hostname.endsWith('.localhost') || base.hostname.endsWith('.local')) throw Error('INVALID_DEMO_BASE_URL');
  base.pathname = base.pathname.replace(/\/+$/, '') + '/';
  // Accept the ordinary site root, wp-admin/ or wp-login.php URL without changing the origin.
  for (const suffix of ['wp-admin/', 'wp-login.php/']) {
    if (base.pathname.endsWith('/' + suffix)) {
      base.pathname = base.pathname.slice(0, -suffix.length);
      console.log('DEMO_BASE_NORMALIZED_FROM_ADMIN_OR_LOGIN');
      break;
    }
  }
  const url = path => new URL(path, base).href;
  const browser = await chromium.launch({headless:true});
  let stage = 'NETWORK_OR_LOGIN_PAGE';
  try {
    const context = await browser.newContext({serviceWorkers:'block'});
    // Credentials must never be sent to a different origin, including redirected login forms.
    await context.route('**/*', route => {
      try { return new URL(route.request().url()).origin === base.origin && ['GET','HEAD'].includes(route.request().method()) ? route.continue() : route.abort(); }
      catch { return route.abort(); }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const sameOrigin = () => { if (new URL(page.url()).origin !== base.origin) throw Error('WRONG_ORIGIN'); };
    async function open(path) {
      let response;
      try {
        response = await page.goto(url(path), {waitUntil:'commit',timeout:25000});
      } catch (error) {
        const match = String(error.message).match(/net::(ERR_[A-Z_]+)/);
        const permitted = new Set(['ERR_NAME_NOT_RESOLVED','ERR_CONNECTION_TIMED_OUT','ERR_CONNECTION_REFUSED','ERR_CONNECTION_RESET','ERR_CERT_AUTHORITY_INVALID','ERR_CERT_COMMON_NAME_INVALID','ERR_ABORTED','ERR_TIMED_OUT','ERR_BLOCKED_BY_CLIENT','ERR_TOO_MANY_REDIRECTS','ERR_HTTP_RESPONSE_CODE_FAILURE']);
        console.log('DEMO_BROWSER_NAVIGATION stage=' + stage + ' error=' + (match && permitted.has(match[1]) ? match[1] : error.name === 'TimeoutError' ? 'TIMEOUT' : 'OTHER'));
        throw Error('NAVIGATION_FAILED');
      }
      sameOrigin();
      console.log('DEMO_BROWSER_HTTP stage=' + stage + ' status=' + (response ? response.status() : 0));
      if (!response || !response.ok()) throw Error('HTTP_NOT_OK');
      await page.waitForLoadState('domcontentloaded',{timeout:15000});
    }
    await open('wp-login.php');
    stage = 'NATIVE_LOGIN_FORM';
    const form = page.locator('#loginform');
    await form.waitFor({state:'visible'});
    const action = await form.evaluate(el => el.action);
    if (new URL(action).origin !== base.origin) throw Error('WRONG_LOGIN_ORIGIN');
    // Native WP login, but never follow a redirect carrying the credential POST.
    const actionUrl = new URL(action);
    if (actionUrl.href !== url('wp-login.php')) throw Error('UNEXPECTED_LOGIN_ACTION');
    const hidden = await form.locator('input[type="hidden"][name]').evaluateAll(nodes =>
      Object.fromEntries(nodes.map(el => [el.name, el.value])));
    const response = await context.request.post(actionUrl.href, {
      form: {...hidden, log:user, pwd:password, 'wp-submit':'Log In', redirect_to:url('wp-admin/'), testcookie:'1'},
      maxRedirects:0, timeout:25000
    });
    if (![302,303].includes(response.status())) throw Error('LOGIN_REJECTED');
    const location = response.headers().location;
    if (!location) throw Error('LOGIN_REDIRECT_MISSING');
    const redirect = new URL(location, actionUrl);
    if (redirect.origin !== base.origin || !redirect.pathname.startsWith(new URL('wp-admin/',base).pathname)) throw Error('WRONG_LOGIN_REDIRECT');
    stage = 'AUTHENTICATED_ADMIN';
    await open('wp-admin/');
    await page.locator('#wpadminbar').waitFor({state:'visible'});
    stage = 'GRAVITY_FORMS_ACTIVE';
    await open('wp-admin/plugins.php');
    const gf = page.locator('tr[data-plugin="gravityforms/gravityforms.php"].active');
    await gf.waitFor({state:'visible'});
    const info = await gf.locator('.plugin-version-author-uri').innerText();
    const version = info.match(/\b\d+\.\d+(?:\.\d+){0,3}\b/);
    if (!version) throw Error('GF_VERSION_UNREADABLE');
    console.log('REMOTE_HOST_AUTHENTICATED gravityforms=' + version[0] + ' chromium=' + browser.version());
    stage = 'PLUGIN_INVENTORY';
    const plugins = [
      ['FLOW','gravityflow/gravityflow.php'],
      ['PGR','persian-gravityforms/persian-gravityforms.php'],
      ['GPP','gravity-presentation-profiles/gravity-presentation-profiles.php']
    ];
    for (const [label,slug] of plugins) {
      const row = page.locator('tr[data-plugin="'+slug+'"]');
      const count = await row.count();
      if (count > 1) throw Error('AMBIGUOUS_PLUGIN_ROW');
      if (!count) { console.log('PGR_HOST_PLUGIN '+label+' present=false'); continue; }
      const active = await row.evaluate(el=>el.classList.contains('active'));
      const info = await row.locator('.plugin-version-author-uri').innerText();
      const version = info.match(/\b\d+\.\d+(?:\.\d+){0,3}\b/)?.[0] ?? 'unknown';
      console.log('PGR_HOST_PLUGIN '+label+' present=true active='+active+' version='+version);
    }
    const wpVersion = (await page.locator('#footer-upgrade').innerText().catch(()=> '')).match(/\b\d+\.\d+(?:\.\d+)?\b/)?.[0] ?? 'unknown';
    console.log('PGR_HOST_WORDPRESS version='+wpVersion);
    stage = 'NATIVE_UPLOAD_CAPABILITY';
    await open('wp-admin/plugin-install.php?tab=upload');
    const upload = page.locator('input[type=file][name=pluginzip]');
    console.log('PGR_HOST_UPLOAD_CONTROL present='+((await upload.count())===1));
    stage = 'NATIVE_EDITOR_CAPABILITY';
    await open('wp-admin/plugin-editor.php?file=persian-gravityforms%2Fpersian-gravityforms.php&plugin=persian-gravityforms%2Fpersian-gravityforms.php');
    console.log('PGR_HOST_EDITOR_CONTROL present='+((await page.locator('textarea#newcontent').count())===1));
    console.log('PGR_G014_HOST_PREFLIGHT_PASS scope=read-only no_install no_fixture no_qualification');
  } catch { throw Error('REMOTE_HOST_PREFLIGHT_FAILED stage=' + stage); }
  finally { await browser.close(); }
}
main().catch(error => {
  const safe = /^(MISSING_DEMO_CONFIGURATION|INVALID_DEMO_BASE_URL|REMOTE_HOST_PREFLIGHT_FAILED stage=[A-Z_]+)$/.test(error.message) ? error.message : 'REMOTE_HOST_PREFLIGHT_FAILED setup';
  console.error(safe); process.exitCode = 1;
});
