import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {decodeJpeg} from './g013-jpeg-decode.mjs';

// Source-owned independently decodable baseline fixture also used by the existing
// Core tests. No licensed screenshot or raw captured metadata is committed.
const jpeg=inflateSync(Buffer.from('eNr7f+P/AwYBLzdPNwZGRgYGRiBk+H+bwZnhP6XgAAM3B7MPYxsjoyDD/yMMomDzUQAzUFhEAF2U4f8tBg6QWnuGGQyjYBSMglEwCmCF400AMn9R2Q==','base64'));
const scan=jpeg.indexOf(Buffer.from([255,218]));
const scanData=scan+2+jpeg.readUInt16BE(scan+2);
const early=Buffer.concat([jpeg.subarray(0,scanData+4),Buffer.from([255,217])]);
// Correct markers and dimensions, but most compressed pixels are absent.
test('native JPEG decode rejects an early end marker with intact header',()=>{
  assert.ok(early.length>100&&early.length<jpeg.length);
  assert.deepEqual(decodeJpeg(jpeg),{width:390,height:844});
  assert.throws(()=>decodeJpeg(early),/G013_JPEG_REJECTED/);
});
test('decoder rejects missing EOI, trailing data and non-JPEG input',()=>{
  for(const bytes of [jpeg.subarray(0,jpeg.length-2),Buffer.concat([jpeg,Buffer.from('x')]),Buffer.from('not JPEG')])
    assert.throws(()=>decodeJpeg(bytes),/G013_JPEG_REJECTED/);
});
