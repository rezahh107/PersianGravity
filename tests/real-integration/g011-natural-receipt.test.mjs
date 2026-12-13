import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { assessNaturalReceipt } from './g011-natural-receipt.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const flags=['armed','ordinary','page','record','notification','context','entry','output'];
const candidate=()=>{
 const segment=Buffer.from("<div id='gform_confirmation_wrapper_21'><div id='gform_confirmation_message_21'>synthetic</div></div>");
 const created='2026-03-20 21:30:00',updated='2026-03-20 21:30:00',bodyHash=sha('independent synthetic body');
 return {rows:[{schema:'PGR12_NATURAL_RECEIPT_V1',status:'OBSERVED',checks:Object.fromEntries(flags.map(x=>[x,true])),form_id:21,page_id:55,record_id:'pgr12default',entry_id:42,created,updated,body_sha256:bodyHash,settings_sha256:sha('fixture settings'),output_sha256:sha(segment),output_bytes:segment.length,marker_offset:5}],mail:[{mail_attempts:0}],entry:{id:'42',form_id:'21','1':'ordinary','2':'2026-03-20','4':'2026-03-23',date_created:created,date_updated:updated,payment_date:null},expected:{formId:21,pageId:55,bodyHash},body:Buffer.concat([Buffer.from('<html><body>'),segment,Buffer.from('</body></html>')]),http:true,roots:{root:1,wrapper:1,native:0}};
};
const pass=x=>Object.values(assessNaturalReceipt(x)).every(v=>v===true);
test('synthetic matching observation passes only the six narrow predicates',()=>assert.equal(pass(candidate()),true));
const cases=[
 ['missing receipt',c=>c.rows=[]],['duplicate receipt',c=>c.rows.push(c.rows[0])],['rejected hook',c=>c.rows[0].status='REJECTED'],['unknown receipt key',c=>c.rows[0].raw='synthetic'],['wrong page',c=>c.expected.pageId++],['wrong form',c=>c.expected.formId++],['wrong entry',c=>c.entry.id='43'],['wrong record',c=>c.rows[0].record_id='pgr12conditional'],['changed saved body',c=>c.expected.bodyHash=sha('different')],['changed state',c=>c.entry.date_updated='2026-03-21 21:30:00'],['wrong date field',c=>c.entry['2']='2026-03-21'],['payment present',c=>c.entry.payment_date='2026-03-21'],['mail attempt',c=>c.mail[0].mail_attempts=1],['missing mail observation',c=>c.mail=[]],['duplicate mail observation',c=>c.mail.push(c.mail[0])],['non POST navigation',c=>c.http=false],['duplicate DOM root',c=>c.roots.root=2],['native form remains',c=>c.roots.native=1],['different response bytes',c=>c.body=Buffer.from(c.body.toString().replace('synthetic','different'))],['duplicate response wrapper',c=>c.body=Buffer.concat([c.body,c.body])],['invalid offset',c=>c.rows[0].marker_offset=9999],['unknown check',c=>c.rows[0].checks.extra=true],...flags.map(k=>['failed '+k,c=>c.rows[0].checks[k]=false])
];
for(const [name,mutate] of cases)test('reject '+name,()=>{const c=candidate();mutate(c);assert.equal(pass(c),false);});
