import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewRevision} from './review.mjs';
const fixture=()=>JSON.parse(readFileSync(new URL('./ava-synthetic-example.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
test('directional gain does not buy a critical formatting regression',()=>{
 const {docket,baseline,candidate}=fixture(); const a=reviewRevision(docket,baseline,candidate);
 assert.equal(a.holdoutGain,2); assert.deepEqual(a.reasons,['protected:missing-name']);
 assert.equal(a.verdict,'WITHHOLD'); assert.equal(a.authority,'none');
});
test('repair accepts replication only, never execution authority',()=>{
 const {docket,baseline,candidate}=fixture(); candidate.rows[3].passed=true;
 assert.equal(reviewRevision(docket,baseline,candidate).verdict,'ELIGIBLE_FOR_INDEPENDENT_REPLICATION');
 assert.equal(reviewRevision(docket,baseline,candidate).authority,'none');
});
test('reject duplicated, omitted and extra observations, synthetic claims of deployment, or self-comparison',()=>{
 for(const change of [x=>x.candidate.rows.pop(),x=>x.candidate.rows.push(x.candidate.rows[0]),
 x=>x.candidate.rows[3].id=x.candidate.rows[0].id,x=>x.candidate.authority='deploy',
 x=>x.candidate.candidate=x.baseline.candidate]){
  const x=fixture(); change(x); assert.throws(()=>reviewRevision(x.docket,x.baseline,x.candidate),TypeError);
 }
});
test('do not count development-only wins or erase a newly lost holdout',()=>{
 const {docket,baseline,candidate}=fixture();
 candidate.rows[3].passed=true;
 docket.cases[0].group='development'; docket.cases[2].group='development';
 assert.ok(reviewRevision(docket,baseline,candidate).reasons.includes('insufficient-holdout-gain'));
 candidate.rows[1].passed=false; docket.cases[1].required=false;
 assert.ok(reviewRevision(docket,baseline,candidate).reasons.includes('holdout-regression:distraction'));
});
test('expected rubric must be frozen explicitly and case keys unique',()=>{
 const x=fixture(); x.docket.cases[1].id=x.docket.cases[0].id;
 assert.throws(()=>reviewRevision(x.docket,x.baseline,x.candidate),TypeError);
});
