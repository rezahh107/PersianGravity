import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareTarget} from './g013-native-font-comparison.mjs';
const wrong={text:'a'.repeat(64),native:true,eligible:2,glyph:'WRONG'};
const official={...wrong,native:false,glyph:'OFFICIAL'};
for(const [name,on,off,expected] of [
 ['same native mismatch',wrong,wrong,'BOTH_WRONG_NATIVE_SIGNATURE'],
 ['mismatch without signature',wrong,{...wrong,native:false},'BOTH_WRONG'],
 ['both official',official,official,'BOTH_OFFICIAL'],
 ['PGR-on adverse',wrong,official,'PGR_ON_WRONG'],
 ['PGR-off adverse',official,wrong,'PGR_OFF_WRONG'],
 ['text changed',wrong,{...wrong,text:'b'.repeat(64)},'TEXT_CHANGED'],
 ['eligible count drift',wrong,{...wrong,eligible:1},'NOT_PROVEN'],
 ['missing owner',wrong,null,'NOT_PROVEN'],
 ['empty glyph',wrong,{...wrong,eligible:0},'NOT_PROVEN'],
 ['unknown outcome',wrong,{...wrong,glyph:'PASS'},'NOT_PROVEN'],
 ['unbounded content',wrong,{...wrong,text:'secret'},'NOT_PROVEN'],
])test(name,()=>assert.equal(compareTarget(on,off),expected));
