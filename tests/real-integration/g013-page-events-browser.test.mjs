import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {observePageEvents,finishPageObservation} from './vazir-page-events.mjs';

// Real Chromium with synthetic documents: proves the observation lifecycle,
// not licensed WordPress behavior or the absence of future asynchronous errors.
test('case teardown retains late errors and never attributes them to the next Page',async()=>{
  const browser=await chromium.launch({headless:true,
    ...(process.env.PGR_TEST_CHROMIUM_EXECUTABLE?{executablePath:process.env.PGR_TEST_CHROMIUM_EXECUTABLE}:{})});
  try{
    const context=await browser.newContext({viewport:{width:390,height:844}});
    const origin='http://127.0.0.1:8080';
    const first=await context.newPage(),events=observePageEvents(first,origin);
    await first.setContent('<p>First case</p>');
    const errorEvent=first.waitForEvent('pageerror');
    await first.evaluate(()=>setTimeout(()=>{throw Error('synthetic-late');},100));
    assert.deepEqual(events.snapshot().page_errors,[],'the old early snapshot misses the late error');
    await first.screenshot({type:'jpeg'});
    await errorEvent;
    const captured=await finishPageObservation(first,events);
    assert.equal(first.isClosed(),true);
    assert.equal(captured.page_errors.length,1);
    assert.match(captured.page_errors[0],/synthetic-late/);
    const second=await context.newPage(),next=observePageEvents(second,origin);
    await second.setContent('<p>Second case</p>');
    assert.deepEqual(await finishPageObservation(second,next),{font_network:[],page_errors:[],console_errors:[]});
    await context.close();
  }finally{await browser.close();}
});
