import {observeInboxInteraction} from './g013-inbox-live.mjs';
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

test('native search interaction must isolate two distinct live row identities and restore the original set',async()=>{
  const browser=await chromium.launch({headless:true,
    ...(process.env.PGR_TEST_CHROMIUM_EXECUTABLE?{executablePath:process.env.PGR_TEST_CHROMIUM_EXECUTABLE}:{})});
  try{
    for(const surface of ['gravity-flow','flow-frontend'])for(const width of [1280,390]){
      const page=await browser.newPage({viewport:{width,height:width===1280?900:844}});
      await page.setContent('<input data-js="gflow-inbox-search">'+owner(grid('ag-ltr')));
      await page.evaluate(surface=>{
        const host=document.querySelector('[data-js="gflow-inbox"]');
        const center=host.querySelector('.ag-center-cols-container');
        const render=ids=>{center.replaceChildren(...ids.map(id=>{
          const el=document.createElement('div');el.className='ag-row';el.setAttribute('row-id',String(id));el.textContent='Synthetic fixture';return el;
        }));};
        const search=document.querySelector('[data-js="gflow-inbox-search"]');
        const field=surface==='gravity-flow'?'date_created':'due_date';
        const beta=surface==='gravity-flow'?1773864000:1900275300;
        window.gflow_config={grids:{inbox_default:{grid_options:{columnDefs:[{field}],rowData:[{id:26,[field]:1774044900},{id:27,[field]:beta},{id:28,[field]:0}]}}}};
        search.addEventListener('input',()=>render(search.value==='1774044900'?[26]:search.value===String(beta)?[27]:search.value===''?[26,27,28]:[]));
        render([26,27,28]);
      },surface);
      const ref={fixtures:{alpha:{id:26,due:1774044900,created:1774044900},beta:{id:27,due:1900275300,created:1773864000}}};
      const initial=await page.evaluate(readOwnedInboxGrid);
      assert.deepEqual(initial.row_ids,[26,27,28]);
      assert.equal(await page.evaluate(readOwnedInboxGrid,[26,27,99]),null,'same count wrong identity cannot pass');
      const observed=await observeInboxInteraction(page,ref,initial,surface,width);
      assert.equal(observed.status,'PASS');
      assert.equal(observed.field,surface==='gravity-flow'?'date_created':'due_date');
      assert.equal(observed.filtered[1].query,surface==='gravity-flow'?'1773864000':'1900275300');
      if(surface==='gravity-flow'){
        await page.evaluate(()=>{window.gflow_config.grids.inbox_default.grid_options.rowData[1].date_created++;});
        const wrong=await observeInboxInteraction(page,ref,initial,surface,width);
        assert.equal(wrong.status,'NOT_PROVEN');assert.equal(wrong.reason,'INITIAL_STATE');
        await page.evaluate(()=>{window.gflow_config.grids.inbox_default.grid_options.rowData[1].date_created--;});
      }
      assert.deepEqual(observed.filtered.map(x=>x.ids),[[26],[27]]);
      assert.deepEqual(observed.restored,[26,27,28]);
      await page.evaluate(()=>document.body.appendChild(document.querySelector('[data-js="gflow-inbox-search"]').cloneNode()));
      const ambiguous=await observeInboxInteraction(page,ref,initial,'gravity-flow',width);
      assert.equal(ambiguous.status,'NOT_PROVEN');assert.equal(ambiguous.reason,'SEARCH_MULTIPLE');
      await page.locator('[data-js="gflow-inbox-search"]').last().evaluate(el=>el.remove());
      const search=page.locator('[data-js="gflow-inbox-search"]');
      await search.evaluate(el=>el.style.display='none');
      assert.equal((await observeInboxInteraction(page,ref,initial,'gravity-flow',width)).reason,'SEARCH_HIDDEN');
      await search.evaluate(el=>{el.style.display='';el.value='prefilled';});
      assert.equal((await observeInboxInteraction(page,ref,initial,'gravity-flow',width)).reason,'SEARCH_NONEMPTY');
      await search.evaluate(el=>el.remove());
      assert.equal((await observeInboxInteraction(page,ref,initial,'gravity-flow',width)).reason,'SEARCH_MISSING');
      assert.equal((await observeInboxInteraction(page,ref,{rows:0,empty:1,row_ids:[],mode:'ltr'},'gravity-flow',width)).reason,'EMPTY');
      assert.equal((await observeInboxInteraction(page,ref,{...initial,row_ids:null},'gravity-flow',width)).reason,'ROW_ID');
      await page.close();
    }
  }finally{await browser.close();}
});
