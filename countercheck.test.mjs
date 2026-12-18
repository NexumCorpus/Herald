import test from 'node:test';
import assert from 'node:assert/strict';
import {countercheck, reviewQueue, symmetricParaphrase} from './countercheck.mjs';

test('weight counterfactual and swapped input cannot turn a prediction into evidence',()=>{
 const row = countercheck({overlay:.89,overlayReversed:.89,parent:.21,parentReversed:.44});
 assert.deepEqual(row.reasons,['weight-flip','parent-order-flip']);
 assert.equal(row.priority,1);
 assert.equal(row.candidate,true);
 assert.equal(row.verifiedEvidence,false);
 assert(Object.isFrozen(row) && Object.isFrozen(row.reasons));
});
test('a stable confident consensus is still not verified evidence',()=>{
 const row = countercheck({overlay:.89,overlayReversed:.89,parent:.79,parentReversed:.91});
 assert.equal(row.priority,0);
 assert.equal(row.candidate,true);
 assert.equal(row.verifiedEvidence,false);
});
test('unsupported or nonfinite probes request review without a candidate',()=>{
 for (const scores of [{overlay:.6},{overlay:.6,overlayReversed:NaN},
  {overlay:Infinity,overlayReversed:.48},{overlay:1.1,overlayReversed:.3}]) {
  const row=countercheck(scores,{policy:'swap'});
  assert.deepEqual(row.reasons,['incomplete-probe']);
  assert.equal(row.candidate,null);
  assert.equal(row.verifiedEvidence,false);
 }
});
test('bounded queue is invariant to input order, and consumes no ground truth',()=>{
 const a={id:'a',scores:{overlay:.299,overlayReversed:.29}};
 const b={id:'b',scores:{overlay:.55,overlayReversed:.01}};
 const c={id:'c',scores:{overlay:.55,overlayReversed:.01}};
 const opts={budget:2,policy:'swap'};
 for (const rows of [[a,b,c],[c,a,b],[b,c,a]]) {
  assert.deepEqual(reviewQueue(rows,opts).map(x=>x.id),['b','c']);
 }
 assert.deepEqual(reviewQueue([a,b,c],{...opts,budget:0}),[]);
 assert.throws(()=>reviewQueue([a,a],opts),/Unique/);
 assert.throws(()=>reviewQueue([a],{...opts,budget:Infinity}),/budget/);
});


test('the paraphrase projection is reversible-order invariant but not proof',()=>{
 assert.deepEqual(symmetricParaphrase({overlay:.99,overlayReversed:.04}),
  symmetricParaphrase({overlay:.04,overlayReversed:.99}));
 assert.equal(symmetricParaphrase({overlay:.99}).candidate,null);
 assert.equal(symmetricParaphrase({overlay:.7,overlayReversed:.9}).verifiedEvidence,false);
});
