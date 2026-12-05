import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readOwnedInboxGrid} from './g013-interaction-oracles.mjs';

// Real browser, synthetic DOM only. These controls prove the observation
// predicate, not compatibility with an installed Gravity Flow version.
const grid=(mode,body='<div class="ag-header-cell">Header</div><div class="ag-center-cols-container"><div class="ag-row">Row</div></div>')=>
  `<div class="ag-root-wrapper ${mode}" style="width:200px;height:80px">${body}</div>`;
const owner=body=>`<div data-js="gflow-inbox">${body}</div>`;
const row='<div class="ag-header-cell">Header</div><div class="ag-center-cols-container"><div class="ag-row">Row</div></div>';
const empty='<div class="ag-header-cell">Header</div><div class="ag-overlay-no-rows-center">Empty</div>';
const busy=row+'<div class="ag-overlay-loading-center">Loading</div>';

test('owned Inbox Grid readiness and direction reject unrelated, ambiguous and busy observations',async()=>{
  const browser=await chromium.launch({headless:true,
    ...(process.env.PGR_TEST_CHROMIUM_EXECUTABLE?{executablePath:process.env.PGR_TEST_CHROMIUM_EXECUTABLE}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    async function observe(html,data=[]){
      await page.setContent(html);
      await page.evaluate(rowData=>{window.gflow_config={grids:{inbox_default:{grid_options:{rowData,enableRtl:true}}}};},data);
      return page.evaluate(readOwnedInboxGrid);
    }
    const ltr=await observe(grid('ag-rtl')+owner(grid('ag-ltr')));
    assert.equal(ltr?.mode,'ltr');assert.equal(ltr?.rows,1);
    const rtl=await observe(grid('ag-ltr')+owner(grid('ag-rtl')));
    assert.equal(rtl?.mode,'rtl');
    assert.equal(await observe(grid('ag-rtl')),null,'unrelated Grid is not an Inbox');
    assert.equal(await observe(owner(grid('ag-rtl'))+owner(grid('ag-ltr'))),null,'ambiguous host');
    assert.equal(await observe(owner(grid('ag-rtl')+grid('ag-ltr'))),null,'ambiguous owned root');
    assert.equal(await observe(owner(grid('ag-rtl',busy))),null,'loading is not ready');
    assert.equal((await observe(owner(grid('ag-rtl ag-ltr'))))?.mode,null,'conflicting classes');
    assert.equal((await observe(owner(grid('ag-rtl',row+grid('ag-ltr'))))),null,'nested independent root is ambiguous');
    assert.equal((await observe(owner(grid(''))))?.mode,null,'missing native mode is not PASS');
    assert.equal((await observe(owner(grid('ag-ltr',empty))))?.rows,0,'observed empty overlay plus empty configured data');
    assert.equal(await observe(owner(grid('ag-ltr',empty)),[{id:1}]),null,'nonempty configured data contradicts empty overlay');
    assert.equal(await observe(owner(grid('ag-ltr','<div class="ag-header-cell">Header</div>'))),null,'shell alone is not readiness');
    // Same observation must change when the actual owner changes after readiness.
    await observe(grid('ag-rtl')+owner(grid('ag-ltr')));
    await page.locator('[data-js="gflow-inbox"] .ag-root-wrapper').evaluate(el=>{el.classList.replace('ag-ltr','ag-rtl');});
    assert.equal((await page.evaluate(readOwnedInboxGrid))?.mode,'rtl');
    await page.close();
  }finally{await browser.close();}
});
