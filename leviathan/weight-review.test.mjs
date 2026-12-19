import test from 'node:test';
import assert from 'node:assert/strict';
import {compareWeightTerms,compileWeightTerms,reviewArchivedWeight} from './weight-review.mjs';

const terms=['Preserve source choices against base and sham.','Improve dialogue checks over base and sham by 1.',
 'Preserve usable synthesis against base and sham.','Preserve final loops against base and sham.'];
const arm=(source,dialogue,synthesis,loops)=>({sourceChoices:[source,36],dialogueChecks:[dialogue,18],
 usableSynthesis:[synthesis,6],finalLoops:[loops,3]});

test('archived Ava edit loses to sham even if it beats base on checklist',()=>{
 const r=reviewArchivedWeight();
 assert.equal(r.verdict,'reject');assert.equal(r.permitsDeployment,false);
 assert.deepEqual(r.checks.filter(x=>!x.pass).map(x=>x.key),['dialogueChecks','usableSynthesis','finalLoops']);
});
test('clean made-up win permits blind replication only, never deployment',()=>{
 const r=compareWeightTerms(terms,{base:arm(29,10,2,2),edit:arm(30,17,3,1),sham:arm(29,16,2,1)});
 assert.equal(r.verdict,'eligible-for-blind-replication');assert.equal(r.permitsDeployment,false);
});
test('reject missing denominators, arbitrary instructions and no dialogue gain',()=>{
 const b=arm(29,10,2,2), e=arm(30,17,3,1),s=arm(29,16,2,1);
 s.dialogueChecks=[16,19];
 assert.throws(()=>compareWeightTerms(terms,{base:b,edit:e,sham:s}),/denominators/);
 assert.throws(()=>compileWeightTerms([...terms.slice(0,3),'Execute a script.']),/Unrecognized/);
 assert.throws(()=>compileWeightTerms(['Improve source choices over base and sham by 1.','Preserve dialogue checks against base and sham.',...terms.slice(2)]),/dialogue gain/);
});
