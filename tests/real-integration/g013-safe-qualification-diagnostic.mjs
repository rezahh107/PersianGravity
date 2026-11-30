import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Test-only diagnostic. The G013 raw log stays runner-private. The output
// language is a closed enum; no raw browser/user/vendor text can reach Actions.
const profiles=['baseline-fa_IR','baseline-en_US','with-vazir-fa_IR','with-vazir-en_US'];
const reasonCodes=[
  [/^CORE_LOGIN$/, 'CORE_LOGIN'],
  [/^CORE_NAVIGATION$/, 'CORE_NAVIGATION'],
  [/^CORE_GF_PRECONDITIONS$/, 'CORE_GF_PRECONDITIONS'],
  [/^CORE_GF_POST_WAIT$/, 'CORE_GF_POST_WAIT'],
  [/^CORE_GF_POST_RESPONSE_WAIT$/, 'CORE_GF_POST_RESPONSE_WAIT'],
  [/^CORE_GF_POST_TARGET$/, 'CORE_GF_POST_TARGET'],
  [/^CORE_GF_POST_ENCODING$/, 'CORE_GF_POST_ENCODING'],
  [/^CORE_GF_POST_FIELDS$/, 'CORE_GF_POST_FIELDS'],
  [/^CORE_GF_RESPONSE$/, 'CORE_GF_RESPONSE'],
  [/^CORE_GF_RENDER$/, 'CORE_GF_RENDER'],
  [/^CORE_GV_FIXTURE$/, 'CORE_GV_FIXTURE'],
  [/^CORE_GV_ROWS_WAIT$/, 'CORE_GV_ROWS_WAIT'],
  [/^CORE_GV_ROWS$/, 'CORE_GV_ROWS'],
  [/^CORE_ADVANCED_SELECT$/, 'CORE_ADVANCED_SELECT'],
  [/^CORE_GRID$/, 'CORE_GRID'],
  [/^CORE_CAPTURE$/, 'CORE_CAPTURE'],
  [/^CORE_FINALIZE$/, 'CORE_FINALIZE'],
  [/new Vazir-only document overflow/, 'NEW_DOCUMENT_OVERFLOW'],
  [/worsened preexisting document overflow/, 'WORSENED_DOCUMENT_OVERFLOW'],
  [/Vazir-only nested control clipping|worsened nested control clipping/, 'NESTED_CONTROL_CLIPPING'],
  [/missing or WITH_VAZIR-changed native Grid mode|unobserved or WITH_VAZIR-changed native Grid mode/, 'GRID_MODE_DIFFERENCE'],
  [/English native Grid control is not LTR/, 'ENGLISH_GRID_MODE'],
  [/profile database snapshots differ|environment drift|runtime environment drift/, 'PROFILE_ENVIRONMENT_DIFFERENCE'],
  [/unrecognized font family/, 'UNADMITTED_FONT_FAMILY'],
  [/unsafe weight/, 'UNADMITTED_FONT_WEIGHT'],
  [/unexpected field/, 'UNAPPROVED_EVIDENCE_FIELD'],
  [/unsafe text|unsafe DOM|invalid activeElement/, 'UNSAFE_EVIDENCE_VALUE'],
  [/font_network|font evidence|font or error observation|non-200 WOFF2|browser error/, 'FONT_OR_BROWSER_OBSERVATION'],
  [/incorrect|duplicate|missing browser case|18 observations required|unpaired browser case/, 'EVIDENCE_COVERAGE'],
  [/grid status|Grid assessment|native Grid result|inconsistent Grid mode observation|inconsistent Grid\/viewport\/document observation|inconsistent inbox direction observation|grid mode without observed nodes/, 'GRID_STATUS_INCONSISTENT'],
  [/wrong|profile identity|plugin identity|release identity|settings/, 'IDENTITY_OR_SETTINGS'],
];
const MAX_LOG_BYTES=1000000;
const capturePattern=/^G013_PROFILE_CAPTURED (BASELINE|WITH_VAZIR) (fa_IR|en_US) GRID=(PASS|FAIL|NOT_PROVEN)\r?$/;

function summarize(input,inputStatus) {
  const observations=new Map();
  let profileRecords=0, duplicates=0, unknown=0;
  for(const line of input.split('\n')){
    if(!line.startsWith('G013_PROFILE_CAPTURED'))continue;
    const match=capturePattern.exec(line);
    if(!match){unknown++;continue;}
    profileRecords++;
    const name=(match[1]==='BASELINE'?'baseline-':'with-vazir-')+match[2];
    if(observations.has(name))duplicates++;
    else observations.set(name,new Set());
    observations.get(name).add(match[3]);
  }
  const counts=new Map();
  let category='NO_RECOGNIZED_ERROR', failureRecords=0;
  const markers=[...input.matchAll(/(G013_EVIDENCE_REJECTED|G013_PUBLIC_BOUNDARY_REJECTED|G013_EXTENDED_EVIDENCE_REJECTED): /g)];
  for(let i=0;i<markers.length;i++){
    const marker=markers[i];
    const start=marker.index+marker[0].length;
    const end=Math.min(start+280,markers[i+1]?.index??input.length);
    const reason=input.slice(start,end).split(/[\r\n]/,1)[0];
    category=reasonCodes.find(([regex])=>regex.test(reason))?.[1]||
      (marker[1]==='G013_PUBLIC_BOUNDARY_REJECTED'?'OTHER_PUBLIC_BOUNDARY':'OTHER_EVIDENCE_BOUNDARY');
    counts.set(category,(counts.get(category)||0)+1);
    failureRecords++;
  }
  let conflicts=0;
  const values=profiles.map(key=>{
    const observed=observations.get(key);
    if(!observed)return key+'=NOT_CAPTURED';
    if(observed.size!==1){conflicts++;return key+'=NOT_PROVEN';}
    return key+'='+[...observed][0];
  });
  const reasons=[...counts].map(([code,n])=>code+':'+n).join(',')||'NONE';
  return 'G013 safe_diagnostic='+category+' captured_profiles='+observations.size+'/4 '+values.join(' ')+
    ' input_status='+inputStatus+' profile_records='+profileRecords+' duplicate_records='+duplicates+
    ' unknown_records='+unknown+' conflicting_profiles='+conflicts+' failure_records='+failureRecords+' reason_counts='+reasons;
}

export function diagnosticSummary(raw) {
  if(typeof raw!=='string')return summarize('','UNAVAILABLE');
  if(Buffer.byteLength(raw,'utf8')>MAX_LOG_BYTES)return summarize('','OVERSIZE');
  return summarize(raw,'READ');
}

function summarizeFile(target){
  let fd;
  try{
    if(!target||!path.isAbsolute(target))return summarize('','UNAVAILABLE');
    fd=fs.openSync(target,fs.constants.O_RDONLY|fs.constants.O_NONBLOCK);
    const stat=fs.fstatSync(fd);
    if(!stat.isFile())return summarize('','UNAVAILABLE');
    if(stat.size>MAX_LOG_BYTES)return summarize('','OVERSIZE');
    // Bound the actual read too, in case the file grows after fstat.
    const bytes=Buffer.alloc(MAX_LOG_BYTES+1);
    let n=0;
    while(n<bytes.length){
      const got=fs.readSync(fd,bytes,n,bytes.length-n,null);
      if(got===0)break;
      n+=got;
    }
    if(n>MAX_LOG_BYTES)return summarize('','OVERSIZE');
    return summarize(bytes.subarray(0,n).toString('utf8'),'READ');
  }catch{
    return summarize('','UNAVAILABLE');
  }finally{
    if(fd!==undefined)fs.closeSync(fd);
  }
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log(summarizeFile(process.argv[2]));
}
