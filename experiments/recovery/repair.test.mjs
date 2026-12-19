import test from 'node:test';
import assert from 'node:assert/strict';
import {beginRepair,beginDiverseRepair} from './repair.mjs';
const spec={kind:'room',first:[1,2,4],second:[2,3,5],firstLen:2,secondLen:2,last:6,closed:[3],ordered:true,possible:true};
test('correct drafts are never sent down the repair branch',()=>{
 const r=beginRepair(spec,'PLAN: 1 5');
 assert.equal(r.status,'verified-draft');assert.equal(r.answer,'PLAN: 1 5');assert.equal(r.finish,undefined);
});
test('a failed plan gets a diagnostic, not an answer; model revision is independently checked',()=>{
 const r=beginRepair(spec,'PLAN: 2 5');
 assert.equal(r.status,'needs-one-revision');assert.equal(r.diagnostic.code,'ROOM_CLOSED');assert.equal(r.answer,undefined);
 assert.equal(r.finish('PLAN: 1 5').status,'verified-model-revision');
 assert.equal(r.finish('PLAN: 1 5').status,'closed');
});
test('a second bad plan remains unresolved and never substitutes a plan',()=>{
 const r=beginRepair(spec,'PLAN: 2 5');
 const next=r.finish('PLAN: NONE');
 assert.equal(next.status,'unresolved');assert.equal(next.answer,undefined);
});


test('an incorrect diagnostic revision cannot block a valid independently proposed ordinary revision',()=>{
 const r=beginDiverseRepair(spec,'PLAN: 2 5');
 assert.equal(r.offer('ordinary','PLAN: 1 5').status,'out-of-order');
 assert.equal(r.offer('diagnostic','PLAN: 2 5').status,'needs-independent-alternative');
 const result=r.offer('ordinary','PLAN: 1 5');
 assert.equal(result.status,'verified-model-revision');
 assert.equal(result.attempts,2);
 assert.equal(r.offer('diagnostic','PLAN: 1 5').status,'closed');
});
test('a successful first correction stops without consuming the alternative call',()=>{
 const r=beginDiverseRepair(spec,'PLAN: 2 5');
 assert.equal(r.offer('diagnostic','PLAN: 1 5').attempts,1);
 assert.equal(r.offer('ordinary','PLAN: 1 5').status,'closed');
});
