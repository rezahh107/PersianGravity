// Native decode only; this helper does not establish scene identity or visual truth.
// Evidence is supplied as JPEG bytes, not a path, URL, shell expression or coder.
import {spawnSync} from 'node:child_process';

export function decodeJpeg(bytes){
  if(!Buffer.isBuffer(bytes)||bytes.length<100||bytes.length>4000000||
    bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)
    throw Error('G013_JPEG_REJECTED: invalid JPEG envelope');
  const args=['-regard-warnings','-limit','thread','2','-limit','memory','128MiB',
    '-limit','map','128MiB','-limit','disk','256MiB','-limit','width','20000',
    '-limit','height','20000','JPEG:-','-format','%w %h\n','-write','info:','null:'];
  const env={PATH:process.env.PATH||'/usr/bin:/bin',LC_ALL:'C'};
  let result=spawnSync('magick',args,{input:bytes,env,timeout:15000,maxBuffer:16384});
  // ImageMagick 6 packages expose convert; absence alone allows this fallback.
  if(result.error?.code==='ENOENT')result=spawnSync('convert',args,{input:bytes,env,timeout:15000,maxBuffer:16384});
  if(result.error)throw Error('G013_JPEG_REJECTED: decoder unavailable or incomplete');
  // Some corrupt scans produce warnings with a zero exit status. Never admit them.
  // Never echo decoder output, which may contain attacker-controlled metadata.
  if(result.status!==0||result.signal||result.stderr.length!==0)
    throw Error('G013_JPEG_REJECTED: corrupt or incomplete decode');
  const dims=/^([1-9][0-9]{0,4}) ([1-9][0-9]{0,4})\n$/.exec(result.stdout.toString('ascii'));
  if(!dims)throw Error('G013_JPEG_REJECTED: ambiguous dimensions');
  return {width:Number(dims[1]),height:Number(dims[2])};
}
