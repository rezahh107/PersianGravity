import test from 'node:test';
import assert from 'node:assert/strict';
import { correctedCreateState, correctedEditState } from './scanner-save-state-oracle.mjs';
const gf='f'.repeat(64), clone=structuredClone;
const row=(id, token, revision=1)=>({id,label:'Original '+id,enabled:true,kind:'custom',read_only:false,
  parser:{type:'segments_v1',separator:'newline',trim:true,normalize_digits:true},
  outputs:[{key:'example_key',label:'Old output',required:true}],incarnation_id:token.repeat(32),revision});
const before={schema_version:2,profiles:[row('target','a',5),row('sibling','b',3)]};
const create={id:'created',label:'Exact create label',outputKey:'example_key',outputLabel:'Exact create output'};
const edit={id:'target',label:'Exact edit label',outputKey:'example_key',outputLabel:'Exact edit output'};
const created=()=>({schema_version:2,profiles:[...clone(before.profiles),{...row(create.id,'c'),label:create.label,
  outputs:[{key:create.outputKey,label:create.outputLabel,required:true}]}]});
const edited=()=>{const result=clone(before);Object.assign(result.profiles[0],{label:edit.label,revision:6});result.profiles[0].outputs[0].label=edit.outputLabel;return result;};
test('corrected create: exact new profile, unchanged siblings, one stored record',()=>{
  const w=correctedCreateState(before,created(),create,gf,gf);assert.equal(w.after_count,w.before_count+1);assert.equal(w.revision,1);assert.equal(w.new_incarnation,true);
});
test('corrected edit: only exact intended changes and revision advance',()=>{
  const w=correctedEditState(before,edited(),edit,gf,gf);assert.equal(w.after_count,w.before_count);assert.equal(w.revision_before,5);assert.equal(w.revision,6);assert.equal(w.incarnation_preserved,true);
});
for(const [name,mutate] of [
  ['extra profile',s=>s.profiles.push(row('extra','d'))],
  ['duplicate ID',s=>s.profiles.push(clone(s.profiles.at(-1)))],
  ['substring-only label',s=>s.profiles.at(-1).label+=' unexpected'],
  ['wrong revision',s=>s.profiles.at(-1).revision=2],
  ['reused incarnation',s=>s.profiles.at(-1).incarnation_id='a'.repeat(32)],
  ['changed sibling',s=>s.profiles[0].label='drift'],
  ['wrong output key',s=>s.profiles.at(-1).outputs[0].key='other'],
  ['wrong output label',s=>s.profiles.at(-1).outputs[0].label='Other'],
  ['extra output',s=>s.profiles.at(-1).outputs.push({key:'other',label:'Other',required:false})],
  ['unexpected disabled profile',s=>s.profiles.at(-1).enabled=false],
  ['wrong parser flag',s=>s.profiles.at(-1).parser.trim=false],
  ['wrong required flag',s=>s.profiles.at(-1).outputs[0].required=false],
  ['wrong schema',s=>s.schema_version=1],
])test('create rejects '+name,()=>{const s=created();mutate(s);assert.throws(()=>correctedCreateState(before,s,create,gf,gf),/SCANNER_SAVE_STATE_/);});
for(const [name,mutate] of [
  ['extra profile',s=>s.profiles.push(row('extra','d'))],
  ['substring-only label',s=>s.profiles[0].label+=' unexpected'],
  ['wrong revision',s=>s.profiles[0].revision=7],
  ['recreated incarnation',s=>s.profiles[0].incarnation_id='c'.repeat(32)],
  ['wrong output label',s=>s.profiles[0].outputs[0].label='Other'],
  ['immutable key changed',s=>s.profiles[0].outputs[0].key='wrong'],
  ['parser flag changed',s=>s.profiles[0].parser.trim=false],
  ['changed sibling',s=>s.profiles[1].revision+=1],
  ['wrong identity',s=>s.profiles[0].id='other'],
])test('edit rejects '+name,()=>{const s=edited();mutate(s);assert.throws(()=>correctedEditState(before,s,edit,gf,gf),/SCANNER_SAVE_STATE_/);});
test('both operations reject changed GF mapping',()=>{
  assert.throws(()=>correctedCreateState(before,created(),create,gf,'e'.repeat(64)),/GF_MAPPING/);
  assert.throws(()=>correctedEditState(before,edited(),edit,gf,'e'.repeat(64)),/GF_MAPPING/);
});
