// Local candidate: target-bound CDP glyph observation, no DOM or font mutation.
// This helper is not a standalone font-origin proof. The caller must bind the
// expected internal identities to the verified release bytes and retain the
// existing same-page network/source checks. Call only on a known owning target.
const MAX_NODES = 128;
const identity = (f) => `${f.familyName}\u0000${f.postScriptName}`;
const empty = (reason) => ({status:'NOT_PROVEN',reason,eligible:0,proven:0,ambiguous:0,wrong:0});

// Export the pure predicate so independent evidence consumers can reject an
// incomplete or contradictory observation, without asking CDP a second time.
export function classifyFontRuns(fonts, allowed) {
  if (!Array.isArray(fonts) || !fonts.length || !fonts.every(f => f &&
      typeof f.familyName === 'string' && typeof f.postScriptName === 'string' &&
      typeof f.isCustomFont === 'boolean' && Number.isSafeInteger(f.glyphCount) && f.glyphCount > 0))
    return 'NOT_PROVEN';
  const matched = fonts.filter(f => f.isCustomFont && allowed.has(identity(f))).length;
  if (matched === fonts.length) return 'PASS';
  if (matched === 0) return 'FAIL';
  // CDP gives per-node font usage counts, not a character→font mapping.
  // A mixture can mean fallback for whitespace, Latin or Persian. Never PASS.
  return 'NOT_PROVEN';
}

export async function observeTargetPersianGlyphs(page, selector, expectedFonts) {
  const allowed = new Set(expectedFonts.map(identity));
  if (!allowed.size || expectedFonts.some(f => !f.familyName || !f.postScriptName))
    throw Error('Missing exact expected font identities');
  if (typeof selector !== 'string' || !selector) throw Error('Missing owning target selector');
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const {root} = await cdp.send('DOM.getDocument', {depth:0});
    const {nodeIds} = await cdp.send('DOM.querySelectorAll', {nodeId:root.nodeId,selector});
    if (nodeIds.length !== 1) return empty('OWNER_NOT_UNIQUE');
    // Bind collection to the actual DOM owner, not to an arbitrary visible node.
    const {object} = await cdp.send('DOM.resolveNode', {nodeId:nodeIds[0],objectGroup:'g013-glyph-observation'});
    if (!object.objectId) return empty('OWNER_UNAVAILABLE');
    const {result,exceptionDetails} = await cdp.send('Runtime.callFunctionOn', {
      objectId:object.objectId,
      functionDeclaration:`function(limit) {
        const result=[];
        const walk=document.createTreeWalker(this,NodeFilter.SHOW_TEXT);
        let n, count=0;
        while(n=walk.nextNode()) {
          if(++count>limit) return null;
          if(!/(?=\\p{Script=Arabic})\\p{Letter}|[\\u06F0-\\u06F9\\u0660-\\u0669]/u.test(n.data)) continue;
          const el=n.parentElement;
          if(!el || !el.isConnected || !el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true})) continue;
          const r=document.createRange(); r.selectNodeContents(n);
          const visible=[...r.getClientRects()].some(b=>b.width>0&&b.height>0&&b.right>0&&b.bottom>0&&b.left<innerWidth&&b.top<innerHeight);
          if(visible) result.push(n);
        }
        return result;
      }`, arguments:[{value:MAX_NODES}], objectGroup:'g013-glyph-observation'
    });
    if (exceptionDetails || result.subtype === 'null' || !result.objectId) return empty('OWNER_SCAN_UNAVAILABLE');
    const {result:properties} = await cdp.send('Runtime.getProperties',{objectId:result.objectId,ownProperties:true});
    const ids=properties.filter(p=>/^\d+$/.test(p.name)&&p.value?.objectId).map(p=>p.value.objectId);
    if (!ids.length) return empty('NO_VISIBLE_PERSIAN_TEXT_OR_DIGITS');
    const summary={status:'NOT_PROVEN',reason:'UNCLASSIFIED',eligible:ids.length,proven:0,ambiguous:0,wrong:0};
    for (const objectId of ids) {
      const {nodeId} = await cdp.send('DOM.requestNode',{objectId});
      if(!nodeId){summary.ambiguous++;continue;}
      const {fonts} = await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
      const classification=classifyFontRuns(fonts,allowed);
      if(classification==='PASS')summary.proven++;
      else if(classification==='FAIL')summary.wrong++;
      else summary.ambiguous++;
    }
    if(summary.wrong) {summary.status='FAIL';summary.reason='WRONG_FONT';}
    else if(summary.ambiguous) summary.reason='MIXED_OR_MISSING_FONT_RUN';
    else if(summary.proven===summary.eligible) {summary.status='PASS';summary.reason='ALL_TARGET_TEXT_RUNS';}
    return summary;
  } finally {
    await cdp.send('Runtime.releaseObjectGroup',{objectGroup:'g013-glyph-observation'}).catch(()=>{});
    await cdp.detach();
  }
}
