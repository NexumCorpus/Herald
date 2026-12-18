import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {countercheck, POLICIES, reviewQueue, symmetricParaphrase} from '../../countercheck.mjs';

const input = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const budgets = [.05, .10, .20];
function run(rows, rate, policy) {
 const pool = rows.map(([label,parent,parentReversed,overlay,overlayReversed], i) => ({
  id: String(i).padStart(8,'0'), label,
  scores: {parent,parentReversed,overlay,overlayReversed}
 }));
 const errors = new Set(pool.filter(x => Number(countercheck(x.scores, {policy:'confidence'}).candidate) !== x.label).map(x => x.id));
 const queue = reviewQueue(pool,{budget:Math.floor(rate*pool.length),policy});
 assert(queue.every(x => x.verifiedEvidence === false));
 const caught = queue.filter(x=>errors.has(x.id)).length;
 return {n:rows.length,review_n:queue.length,n_errors:errors.size,errors_referred:caught,
  review_yield:caught/queue.length,error_capture:caught/errors.size,
  error_rate_without_review:(errors.size-caught)/(rows.length-queue.length),
  flip_count:pool.filter(x=>countercheck(x.scores,{policy}).priority===1).length};
}
const gate = Object.fromEntries(POLICIES.map(p=>[p,run(input.gate,.10,p)]));
const choose = [...POLICIES].sort((a,b)=>gate[b].errors_referred-gate[a].errors_referred)[0];
const panels = {};
for (const key of ['lockedQQP','officialQQP','officialPAWS']) {
 panels[key] = Object.fromEntries(budgets.map(b=>[b,Object.fromEntries(POLICIES.map(p=>[p,run(input[key],b,p)]))]));
}

function symmetry(rows) {
 let base=0, average=0, flips=0, fixed=0, newlyWrong=0;
 for (const [label,, ,overlay,overlayReversed] of rows) {
  const s = symmetricParaphrase({overlay,overlayReversed});
  assert.deepEqual(s,symmetricParaphrase({overlay:overlayReversed,overlayReversed:overlay}));
  const before=Number(overlay>=.30)===label, after=Number(s.candidate)===label;
  base+=before; average+=after;
  flips+=Number((overlay>=.30)!==(overlayReversed>=.30));
  fixed+=Number(!before&&after);newlyWrong+=Number(before&&!after);
 }
 return {n:rows.length,forwardAccuracy:base/rows.length,symmetricAccuracy:average/rows.length,
  forwardSwapFlips:flips,symmetricSwapFlips:0,corrected:fixed,newlyWrong};
}

console.log(JSON.stringify({method:'Rank candidates for review, not auto-correction. All policies use the same overlay forward predictions and review budgets.',
 policyTieBreak:'Prefer confidence, then swap, then weight, then joint; gate only at 10%.',
 primaryReviewFraction:.10,gate,selected:choose,source:input.receipt,panels,exploratorySymmetry:Object.fromEntries(Object.keys(panels).map(key=>[key,symmetry(input[key])]))},null,2));
