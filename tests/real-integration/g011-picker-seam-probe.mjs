// PGR-12 early discriminator only. Not the product picker or its qualification.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const wp = process.env.WU008_WP_PATH;
const cli = process.env.WU008_WP_CLI;
const artifact = process.env.WU008_ARTIFACT_DIR;
const head = process.env.WU008_PGR_SHA;
const manifest = JSON.parse(fs.readFileSync(process.env.WU008_MANIFEST_PATH, 'utf8'));
if (wp !== '/tmp/wu008-wordpress' || !cli || !artifact || !head ||
    manifest.persiangravity_source_commit !== head || manifest.versions?.gravityforms !== '3.1.1.1') {
  throw Error('PGR12 exact disposable host prerequisite missing');
}
const output = path.join(artifact, 'g011-picker-seam-probe.json');
const report = { head, gf: manifest.versions.gravityforms, purpose: 'EARLY_DISCRIMINATOR_ONLY', cases: [], cleanup: 'NOT_RUN' };
const token = '{pgr_jdate_created_date}';
const label = 'آزمایش تاریخ ثبت';
const group = 'آزمایش تاریخ شمسی';
const editor = '_gform_setting_message';
const php = code => execFileSync('php', [cli, '--path=' + wp, 'eval', code], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000
}).trim();
const check = (ok, reason) => { if (!ok) throw Error(reason); };
const mu = path.join(wp, 'wp-content/mu-plugins/pgr12-picker-seam-probe.php');
const pages = ['notification', 'confirmation'];
let formId, browser, installed = false, stage = 'SETUP', failed = false;
try {
  check(!fs.existsSync(mu), 'MU_COLLISION');
  const result = php("if (GFForms::$version !== '3.1.1.1') { throw new Exception('HOST'); } $id = GFAPI::add_form(array('title'=>'PGR12 synthetic picker discriminator','fields'=>array(array('id'=>1,'type'=>'text','label'=>'Probe field')))); if (is_wp_error($id) || !$id) { throw new Exception('FIXTURE'); } echo (int)$id;");
  check(/^[1-9][0-9]*$/.test(result), 'FIXTURE_ID');
  formId = Number(result);
  php("$f=GFAPI::get_form(" + formId + "); $f['notifications']=array('pgr12probe'=>array('id'=>'pgr12probe','name'=>'PGR12 synthetic notification','event'=>'form_submission','isActive'=>false,'toType'=>'email','to'=>'probe@example.invalid','subject'=>'Probe','message'=>'LEFT RIGHT')); $f['confirmations']=array('pgr12probeconf'=>array('id'=>'pgr12probeconf','name'=>'PGR12 synthetic confirmation','isDefault'=>true,'isActive'=>true,'type'=>'message','message'=>'LEFT RIGHT')); $r=GFAPI::update_form($f); if(is_wp_error($r)||!$r) throw new Exception('FIXTURE_UPDATE'); $g=GFAPI::get_form(" + formId + "); if(!isset($g['notifications']['pgr12probe'],$g['confirmations']['pgr12probeconf'])) throw new Exception('FIXTURE_READBACK');");
  browser = await chromium.launch({ headless: true });
  report.chromium = browser.version();
  report.form_id = formId;
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(manifest.login_url, { waitUntil: 'domcontentloaded' });
  await page.locator('#user_login').fill('runtime_admin');
  await page.locator('#user_pass').fill(process.env.WU008_ADMIN_PASSWORD);
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.locator('#wp-submit').click()]);
  const open = async kind => {
    const url = new URL('admin.php', manifest.admin_url);
    url.search = new URLSearchParams({ page: 'gf_edit_forms', view: 'settings', subview: kind, id: String(formId), ...(kind === 'notification' ? { nid: 'pgr12probe' } : { cid: 'pgr12probeconf' }) }).toString();
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    check(response?.ok() && !page.url().includes('wp-login.php'), 'EDITOR_NAVIGATION');
    check(new URL(page.url()).searchParams.get('id') === String(formId), 'FORM_IDENTITY');
    const textarea = page.locator('#' + editor);
    await textarea.waitFor({ state: 'attached' });
    const dropdown = page.locator('[data-js-input-id="' + editor + '"]');
    await dropdown.waitFor({ state: 'attached' });
    check(await dropdown.count() === 1, 'DROPDOWN_IDENTITY');
    const textTab = page.locator('#' + editor + '-html');
    await textTab.click();
    await textarea.waitFor({ state: 'visible' });
    await textarea.fill('LEFT xx RIGHT');
    await textarea.evaluate(el => { el.focus(); el.setSelectionRange(5, 7); });
    const trigger = dropdown.locator('button[id^="mt-dropdown--trigger-"]');
    await trigger.click();
    return { textarea, dropdown };
  };
  const run = async (phase, kind) => {
    stage = phase + ':' + kind;
    const c = { phase, editor: kind, status: 'NOT_PROVEN' };
    report.cases.push(c);
    try {
      const { textarea, dropdown } = await open(kind);
      const native = dropdown.locator('button[data-value="{Probe field:1}"]');
      await native.waitFor({ state: 'visible' });
      const option = dropdown.locator('button[data-value="' + token + '"]');
      if (phase === 'baseline') {
        check(await option.count() === 0, 'UNEXPECTED_PREEXISTING_OPTION');
        await native.click();
        const actual = await textarea.inputValue();
        check(actual.includes('{Probe field:1}') && actual.includes('LEFT') && actual.includes('RIGHT'), 'NATIVE_INSERTION');
        c.insertion = actual === 'LEFT {Probe field:1} RIGHT' ? 'REPLACED_SELECTION' : 'NATIVE_OTHER';
        c.normalized_value = actual.replace('{Probe field:1}', '<SELECTED>');
      } else {
        const header = dropdown.getByText(group, { exact: true });
        await header.waitFor({ state: 'visible' });
        const search = dropdown.locator('input[id^="gform-dropdown-mt-search-"]');
        await search.fill(label);
        await option.waitFor({ state: 'visible' });
        check((await option.innerText()).trim() === label, 'LABEL_MAPPING');
        await option.click();
        const actual = await textarea.inputValue();
        check(actual.includes(token) && actual.includes('LEFT') && actual.includes('RIGHT'), 'PROBE_INSERTION');
        c.insertion = actual === 'LEFT ' + token + ' RIGHT' ? 'REPLACED_SELECTION' : 'NATIVE_OTHER';
        const baseline = report.cases.find(x => x.phase === 'baseline' && x.editor === kind);
        check(baseline?.status === 'PASS' && baseline.normalized_value === actual.replace(token, '<SELECTED>'), 'NATIVE_SELECTION_PARITY');
        c.normalized_value = actual.replace(token, '<SELECTED>');
        c.selected_token = token;
        c.group_visible = true;
        c.search_visible_result = true;
      }
      c.status = 'PASS';
    } catch (error) {
      c.status = 'NOT_PROVEN';
      c.reason = /^[A-Z_]+$/.test(error.message) ? error.message : 'BROWSER_OR_FIXTURE_FAILURE';
      failed = true;
    }
  };
  for (const kind of pages) await run('baseline', kind);
  stage = 'REGISTER_TEST_ONLY_FILTER';
  fs.mkdirSync(path.dirname(mu), { recursive: true });
  const script = "gform.addFilter('gform_merge_tags',function(groups,elementId){if(elementId===" + JSON.stringify(editor) + "){groups.pgr12_probe={label:" + JSON.stringify(group) + ",tags:[{tag:" + JSON.stringify(token) + ",label:" + JSON.stringify(label) + "}]};}return groups;});";
  // Only a synthetic registration in the actual native picker; no editor substitution.
  const source = "<?php\nadd_action('admin_enqueue_scripts',static function(){if(!class_exists('GFForms')||!in_array(GFForms::get_page(),array('notification_edit','confirmation'),true)||(int)($_GET['id']??0)!==" + formId + ")return;wp_add_inline_script('gform_gravityforms_admin'," + "'" + script.replaceAll("\\","\\\\").replaceAll("'","\\'") + "'" + ",'before');},999);\n";
  fs.writeFileSync(mu, source, { flag: 'wx' });
  installed = true;
  for (const kind of pages) await run('registered', kind);
} catch (error) {
  report.setup_or_execution_failure = stage;
  failed = true;
} finally {
  try {
    if (browser) await browser.close();
    if (installed) fs.unlinkSync(mu);
    if (formId) php("$r=GFAPI::delete_form(" + formId + "); if(is_wp_error($r)||!$r)throw new Exception('CLEANUP');");
    report.cleanup = 'PASS';
  } catch {
    report.cleanup = 'NOT_PROVEN';
    failed = true;
  }
  fs.writeFileSync(output, JSON.stringify(report, null, 2));
}
console.log('PGR12 early discriminator: ' + report.cases.map(c => c.phase + '/' + c.editor + '=' + c.status).join(', '));
if (failed || report.cases.length !== 4) process.exitCode = 1;
