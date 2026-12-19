import test from 'node:test';
import assert from 'node:assert/strict';
import {judgeSustainedDialogue as judge} from './sustained-dialogue.mjs';
const plan=Array.from({length:7},(_,i)=>['amber','rehearsal'].map(thread=>({thread,turn:i+1,room:'synthetic',parent:thread+':'+i,action:i===6?'silence':'reply',corrected:i===5}))).flat();
const good=plan.map(p=>({...p,grounded:true,clean:true,foreign:false}));
test('accepts two interleaved full trajectories and a stop per thread',()=>assert.equal(judge(plan,good).decision,'ELIGIBLE_FOR_CANARY'));
test('one good answer is not a sustained conversation',()=>assert.equal(judge(plan,good.slice(0,1)).decision,'WITHHOLD'));
test('all silence and the old corrected value fail',()=>{
 assert.equal(judge(plan,good.map(x=>({...x,action:'silence'}))).decision,'WITHHOLD');
 assert.ok(judge(plan,good.map(x=>({...x,corrected:false}))).flags.some(x=>x.endsWith('missed-correction')));
});
test('routing and ground truth must be proved independently',()=>{
 for(const patch of [{parent:'another parent'},{room:'another room'},{foreign:true},{foreign:undefined},{grounded:undefined},{clean:false}]){
  assert.equal(judge(plan,[{...good[0],...patch},...good.slice(1)]).decision,'WITHHOLD');
 }
 assert.equal(judge(plan,[...good,good[0]]).decision,'WITHHOLD');
});
