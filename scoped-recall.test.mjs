import test from 'node:test';
import assert from 'node:assert/strict';
import {createScopedRecallCache} from './scoped-recall.mjs';
const row=(id,role,content)=>({id,role,content});
const ref=r=>({messageId:r.id,quote:r.content});
const edge=(a,b)=>({corrected:true,originalSource:ref(a),source:ref(b)});
const pair=(topic,start)=>[row(start,'user',topic+': violet.'),row(start+1,'user',topic+': copper.')];
const update=(c,key,topic,h,links)=>c.replaceTopic({key,topic,history:h,ownerMemories:links,expectedRevision:c.revision(key)});
test('an authentic old source must not survive as the current answer after a correction',()=>{
 const c=createScopedRecallCache();
 const [a,b]=pair('agora frame',1),d=row(5,'user','agora frame: blue.');
 update(c,'frame','agora frame',[a,b],[edge(a,b)]);
 const get=intent=>c.lookup({key:'frame',intent});
 const previous=get('current');
 assert.equal(previous.records[0].messageId,2);
 assert.strictEqual(get('current'),previous);
 update(c,'frame','agora frame',[a,b,d],[edge(a,b),edge(b,d)]);
 assert.equal(get('current').records[0].messageId,5);
 assert.equal(get('original').records[0].messageId,1);
});
test('unrelated updates preserve receipts, but bad source and gaps fail closed',()=>{
 const c=createScopedRecallCache();
 const [a,b]=pair('agora frame',1),[x,y]=pair('haven arch',3);
 update(c,'frame','agora frame',[a,b],[edge(a,b)]);
 const get=()=>c.lookup({key:'frame',intent:'current'});
 const previous=get();
 update(c,'arch','haven arch',[x,y],[edge(x,y)]);
 assert.strictEqual(get(),previous);
 update(c,'frame','agora frame',[a,{...b,role:'assistant'}],[edge(a,b)]);
 assert.equal(get().reason,'invalid-lineage');
 c.invalidateAll();assert.equal(get().reason,'unverified-topic-snapshot');
 assert.throws(()=>c.replaceTopic({key:'frame',topic:'agora frame',history:[a,b],
  ownerMemories:[edge(a,b)],expectedRevision:1}),/Stale/);
});
test('IDs cannot migrate across topics and caller mutation cannot rewrite quotations',()=>{
 const c=createScopedRecallCache();
 const [a,b]=pair('agora frame',1),[x,y]=pair('haven arch',3);
 update(c,'frame','agora frame',[a,b],[edge(a,b)]);
 assert.throws(()=>update(c,'arch','haven arch',[x,y,a],[edge(x,y)]),/multiple/);
 b.content='overwritten';
 const r=c.lookup({key:'frame',intent:'current'});
 assert.equal(r.records[0].quote,'agora frame: copper.');
 assert(Object.isFrozen(r.records[0]));
});
