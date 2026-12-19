import test from 'node:test';import assert from 'node:assert/strict';import {releaseWheelMove} from './wheel-output.mjs';
const caseOf=(affordance,target)=>({affordance,target,tick:10,glyphs:['A','B','C','D','E']});
test('false operation is replaced by a verified and executable-in-the-model plan',()=>{
 const proof=releaseWheelMove(caseOf('rotate',[0,4]),'MOVE: SELECT 0 4\nDETAIL: invented lamps');
 assert.equal(proof.source,'checker-substitution');assert.deepEqual(proof.plan.actions,[{op:'offset',steps:-1}]);
 assert.ok(!('detail' in proof));
 const valid=releaseWheelMove(caseOf('rotate',[0,4]),'MOVE: OFFSET +4');
 assert.equal(valid.source,'verified-model-proposal');assert.deepEqual(valid.plan.actions,[{op:'offset',steps:4}]);
});
test('unreachable outputs never carry an invented action, but give a usable lead',()=>{
 const r=releaseWheelMove(caseOf('global-light',[0,2]),'MOVE: OFFSET 2\nDETAIL: invented rotation');
 assert.equal(r.status,'withhold');assert.deepEqual(r.possibleWith,['addressable-light']);assert.ok(!('plan' in r));
});
