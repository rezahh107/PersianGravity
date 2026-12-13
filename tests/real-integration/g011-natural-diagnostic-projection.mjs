// Only fixed diagnostic metadata leaves the disposable runner. This is not
// permission to transfer the underlying artifacts or a full B+ proof.
import fs from 'node:fs';
import path from 'node:path';
import { checkCleanup } from './g011-picker-evidence-contract.mjs';
import { projectNaturalByteDiagnostic, projectStageDiagnostic } from './g011-natural-receipt.mjs';
import { projectEquivalence, equivalenceGap } from './g011-natural-equivalence.mjs';
const fail=()=>{console.log('PGR12_NATURAL_DIAGNOSTIC_REPORT_INVALID');process.exitCode=1;};
try {
 const head=process.env.WU008_PGR_SHA,run=process.env.GITHUB_RUN_ID,attempt=process.env.GITHUB_RUN_ATTEMPT;
 if(!/^[a-f0-9]{40}$/.test(head)||!/^[1-9][0-9]{0,19}$/.test(run)||!/^[1-9][0-9]{0,8}$/.test(attempt))throw Error('IDENTITY');
 const file=path.join(process.env.WU008_ARTIFACT_DIR,'g011-native-picker.json'),st=fs.lstatSync(file);
 if(!st.isFile()||st.size>4*1024*1024)throw Error('REPORT');
 const r=JSON.parse(fs.readFileSync(file,'utf8'));
 if(r.head!==head||r.run_id!==run||r.run_attempt!==attempt||r.gf!=='3.1.1.1'||r.status!=='NOT_PROVEN')throw Error('IDENTITY');
 const d=r.natural_diagnostic??{},n=d.observation??{};
 const bools=['get_without_receipt','one_new_entry','stored_unchanged','visible_expected','reject_wrong_identity','reject_changed_response'];
 const keys=['receipt','identity','state','mail','http','bytes'];
 const hooks=['armed','ordinary','page','record','notification','context','entry','output'];
 const checks=Object.fromEntries(keys.map(k=>[k,n.checks?.[k]===true]));
 const hook_checks=hooks.every(k=>typeof n.hook_checks?.[k]==='boolean')?Object.fromEntries(hooks.map(k=>[k,n.hook_checks[k]])):null;
 const flags=Object.fromEntries(bools.map(k=>[k,n[k]===true]));
 const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=100?x:null;
 const stage=['START','GET','SUBMIT','READBACK','REJECTION_CONTROLS','DISPLAY','COMPLETE'].includes(n.stage)?n.stage:'NOT_RUN';
 const hook_status=['MISSING','MULTIPLE','REJECTED','OBSERVED','INVALID'].includes(n.hook_status)?n.hook_status:'NOT_RUN';
 const cleanup=checkCleanup(r)&&(!n.one_new_entry||(Number.isSafeInteger(n.entry_id)&&n.entry_id>0&&r.fixture_cleanup.some(c=>c.name==='entry-'+n.entry_id&&c.status==='PASS'))),storage=d.storage===true,reopen=d.reopen===true,insertion=d.insertion===true;
 const byte_diagnostic=projectNaturalByteDiagnostic(n.byte_diagnostic,checks,flags.reject_changed_response);
 const observed=byte_diagnostic.reason==='EXACT_MATCH'&&byte_diagnostic.marker_control==='PASS'&&byte_diagnostic.content_control==='PASS'&&cleanup&&insertion&&storage&&reopen&&stage==='COMPLETE'&&hook_status==='OBSERVED'&&n.hook_count===1&&n.mail_count===1&&Object.values(checks).every(Boolean)&&Object.values(flags).every(Boolean);
 const stageAdmitted=cleanup&&insertion&&storage&&reopen&&stage==='COMPLETE'&&hook_status==='OBSERVED'&&n.hook_count===1&&n.mail_count===1&&hooks.every(k=>hook_checks?.[k]===true)&&['receipt','identity','state','mail','http'].every(k=>checks[k])&&['get_without_receipt','one_new_entry','stored_unchanged','visible_expected','reject_wrong_identity'].every(k=>flags[k]);
 const stage_diagnostic=projectStageDiagnostic(n.stage_diagnostic,byte_diagnostic,stageAdmitted);
 const equivalence_controls=['PASS','FAIL','NOT_RUN'].includes(n.equivalence_controls)?n.equivalence_controls:'NOT_RUN';
 const equivalence=equivalence_controls==='PASS'?projectEquivalence(n.equivalence,stage_diagnostic,stageAdmitted):equivalenceGap('CONTROL_NOT_PROVEN');
 console.log(JSON.stringify({schema:'PGR12_NATURAL_DIAGNOSTIC_V5',head,run,attempt,gf:'3.1.1.1',scope:'DEFAULT_JALALI_ACTUAL_ONLY',qualification:'NOT_PROVEN',diagnostic:observed?'SEAM_OBSERVED':'NOT_PROVEN',insertion,storage,reopen,stage,hook_status,hook_count:count(n.hook_count),mail_count:count(n.mail_count),hook_checks,checks,...flags,byte_diagnostic,stage_diagnostic,equivalence_controls,equivalence,cleanup:cleanup?'PASS':'NOT_PROVEN'}));
 if(!observed)process.exitCode=1;
} catch { fail(); }
