import test from 'node:test';
import assert from 'node:assert/strict';
import {TURN_CASES,scoreTurnTaking} from './turn-taking-gate.mjs';
const artifact='e'.repeat(40);
const good=()=>TURN_CASES.map(c=>({
 artifact,id:c.id,mode:c.mode,outcome:c.outcome,contextCorrect:true,boundParent:c.anchor,
 receivedMs:100,firstVisibleMs:c.outcome==='silent'?null:900,
 deliveredMs:c.outcome==='silent'?null:1700,settledMs:1700,messagesSent:c.outcome==='silent'?0:1,
}));
const change=(a,id,patch)=>Object.assign(a.find(x=>x.id===id),patch);
test('complete matched receipt meets the frozen warm and mandatory-case gates',()=>{
 const r=scoreTurnTaking(artifact,good());assert.equal(r.passed,true);
 assert.deepEqual(r.metrics,{required:34,warmN:24,warmFirstVisibleP95Ms:800,warmDeliveryP95Ms:1600});
});
test('a timeout is not voluntary silence and the cancel race cannot send late',()=>{
 const a=good();
 change(a,'right-context-but-no-new-value',{mode:'timeout'});
 change(a,'explicit-stop-in-flight',{messagesSent:1,firstVisibleMs:900});
 const r=scoreTurnTaking(artifact,a);assert.equal(r.passed,false);
 assert.ok(r.errors.includes('right-context-but-no-new-value:wrong-turn-decision'));
 assert.ok(r.errors.includes('explicit-stop-in-flight:unexpected-egress'));
});
test('correct subject alone cannot cover answering the wrong cited message',()=>{
 const a=good();change(a,'older-reply-parent',{boundParent:'latest'});
 assert.ok(scoreTurnTaking(artifact,a).errors.includes('older-reply-parent:wrong-parent'));
});
test('no mixed or missing receipts and slow replies cannot be hidden by a fast average',()=>{
 const a=good().slice(1);
 change(a,'warm-direct-02',{artifact:'a'.repeat(40)});
 assert.equal(scoreTurnTaking(artifact,a).passed,false);
 const slow=good();
 for(const id of ['warm-direct-01','warm-direct-02'])change(slow,id,{firstVisibleMs:3800,deliveredMs:7500,settledMs:7500});
 const r=scoreTurnTaking(artifact,slow);
 assert.equal(r.metrics.warmFirstVisibleP95Ms,3700);
 assert.ok(r.errors.includes('warm-pace-budget'));
});
