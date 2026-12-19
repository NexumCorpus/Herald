import test from 'node:test';
import assert from 'node:assert/strict';
import {createOrderedRecallIngress} from './ordered-ingress.mjs';
const a={id:1,role:'user',content:'For the north dock repainting, use violet.'};
const b={id:2,role:'user',content:'For the north dock repainting, use copper.'};
const c={id:3,role:'user',content:'For the north dock repainting, use lime.'};
const unrelated={id:4,role:'assistant',content:'A tangerine left the kitchen.'};
const link=(a,b)=>({corrected:true,originalSource:{messageId:a.id,quote:a.content},source:{messageId:b.id,quote:b.content}});
const q='What is current for the north dock repainting?';
const start=()=>createOrderedRecallIngress({stream:'work',initial:{epoch:1,seq:10,history:[a,b],ownerMemories:[link(a,b)]}});
const event=(seq,row,extra={})=>({v:1,stream:'work',epoch:1,seq,row,...extra});
const open=(app,turn='one',query=q)=>app.consumer.prepare({turn,query}).ticket;
const emit=(app,ticket,turn='one')=>app.consumer.release({turn,ticket});
const records=app=>app.consumer.emitted().flatMap(p=>p.records);

test('a valid intervening correction withholds the old draft at the actual sink',()=>{
 const app=start(),old=open(app);
 assert.equal(app.observations.ingest(event(11,c,{correction:link(b,c)})).ok,true);
 assert.equal(emit(app,old).code,'selected-evidence-changed');assert.deepEqual(records(app),[]);
 assert.equal(emit(app,open(app,'two'),'two').ok,true);
 assert.deepEqual(records(app).map(x=>x.messageId),[3]);
});
test('an unrelated observation preserves valid work; a replay never emits twice',()=>{
 const app=start(),t=open(app);
 assert.equal(app.observations.ingest(event(11,unrelated)).ok,true);
 assert.equal(emit(app,t).ok,true);
 assert.equal(emit(app,t).ok,false);
 assert.deepEqual(records(app).map(x=>x.quote),[b.content]);
 const emitted=app.consumer.emitted();
 assert.throws(()=>{emitted[0].records[0].quote='mutated';},TypeError);
});
test('recovery requires its separate handle, a fresh epoch, and at least the observed sequence',()=>{
 const app=start(),t=open(app);
 assert.equal(app.observations.ingest(event(12,c)).code,'MISSING_OR_REORDERED_EVENT');
 assert.equal(app.observations.ingest(event(13,c)).code,'RECOVERY_REQUIRED');
 assert.equal(emit(app,t).code,'SOURCE_GAP');assert.deepEqual(records(app),[]);
 const snapshot={epoch:2,seq:13,history:[a,b,c],ownerMemories:[link(a,b),link(b,c)]};
 assert.equal(typeof app.observations.recover,'undefined');
 assert.equal(app.observations.ingest({stream:'work',epoch:1,v:1,op:'reset',seq:14,...{history:[a,b]}}).ok,false);
 assert.equal(app.authorizedRecovery.recover({...snapshot,seq:13}).ok,false);
 assert.equal(app.authorizedRecovery.recover({...snapshot,seq:14}).ok,true);
 assert.equal(emit(app,t).code,'STALE_TICKET');
 assert.equal(app.observations.ingest(event(15,unrelated)).code,'WRONG_EPOCH');
 assert.equal(emit(app,open(app,'two'),'two').ok,true);assert.deepEqual(records(app).map(x=>x.messageId),[3]);
});
test('duplicates and malformed same-stream events poison before release',()=>{
 for(const bad of [event(10,unrelated),event(11,{...unrelated,id:2}),{...event(11,unrelated),v:2}]){
  const app=start(),t=open(app);
  assert.equal(app.observations.ingest(bad).ok,false);
  assert.equal(emit(app,t).code,'SOURCE_GAP');assert.deepEqual(records(app),[]);
 }
});
test('wrong streams cannot move the verified stream, and the creative pivot remains outside recall',()=>{
 const app=start(),t=open(app);
 assert.equal(app.observations.ingest({...event(99,c),stream:'other'}).ok,false);
 assert.equal(app.observations.head().sequence,10);
 assert.equal(app.consumer.prepare({turn:'fiction',query:'Invent a strange new lantern for a fictional dock.'}).status,'abstain');
 assert.equal(emit(app,t).ok,false);assert.deepEqual(records(app),[]);
});


test('new competing lineage with equal words prevents any old answer from reaching the sink',()=>{
 const otherOriginal={id:5,role:'user',content:'For the north dock repainting, use white.'};
 const otherFinal={id:6,role:'user',content:b.content};
 const app=createOrderedRecallIngress({stream:'work',initial:{epoch:1,seq:10,history:[a,b,otherOriginal],ownerMemories:[link(a,b)]}});
 const t=open(app);
 assert.equal(app.observations.ingest(event(11,otherFinal,{correction:link(otherOriginal,otherFinal)})).ok,true);
 assert.equal(emit(app,t).code,'ambiguous-topic');assert.deepEqual(records(app),[]);
});


test('uncloneable nested fields cannot break the observation gate and leave an old quote live',()=>{
 const app=start(),t=open(app);
 assert.equal(app.observations.ingest(event(11,{...unrelated,extra:()=>{}})).code,'INVALID_EVENT');
 assert.equal(app.observations.head().blocked,true);
 assert.equal(emit(app,t).code,'SOURCE_GAP');assert.deepEqual(records(app),[]);
});
