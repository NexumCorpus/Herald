import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecallHandoff} from './recall-handoff.mjs';

const row=(id,quote,role='user')=>({id,content:quote,role});
const edge=(a,b)=>({corrected:true,originalSource:{messageId:a.id,quote:a.content},source:{messageId:b.id,quote:b.content}});
const snap=(sequence,history,ownerMemories,options)=>({sequence,history,ownerMemories,options});
const namespaces=['Aster','Boreal','Clovis','Dorian','Elgin','Fjord','Galena','Haven','Ilex','Juno','Kauri','Lumen',
 'Morrow','Nacre','Orchid','Plover','Quartz','Rowan','Sable','Tamar','Umber','Vale','Wren','Yarrow'];
const ids=r=>r.records?.map(x=>x.messageId);
const blocked=r=>assert.ok(r.status==='abstain'&&!Object.hasOwn(r,'records'));
function data(name,i=0){
 const topic=`${name} dock reopening`;
 const a=row(1,`North ${topic}: Monday.`), b=row(3,`North ${topic}: Thursday.`);
 const unrelated1=row(4,`South ${name} lantern shutters: linen.`);
 const unrelated2=row(5,`South ${name} lantern shutters: cork.`);
 const competing1=row(6,`South ${topic}: Monday.`),competing2=row(7,`South ${topic}: Thursday.`);
 const decoy=row(8,b.content,'assistant');
 const update=row(9,`North ${topic}: Saturday.`);
 const [h,e]=i%2?[[b,a],[edge(a,b)]]:[[a,b],[edge(a,b)]];
 return {a,b,update,decoy,competing1,competing2,unrelated1,unrelated2,h,e,
  q:`What is current for ${topic}?`,origin:`What did I originally say about ${topic}?`,
  creative:`Invent a scene near the ${name} dock without quoting a past decision.`};
}
test('Leviathan: 24 independent lexical families × 8 closed-world mutations',()=>{
 const totals={verified:0,abstained:0};
 for(const [i,n] of namespaces.entries()){
  const {a,b,update,decoy,competing1:c,competing2:d,unrelated1:u,unrelated2:v,h,e,q,origin,creative}=data(n,i);
  const competitors=[...h,c,d]; const competingEdges=[...e,edge(c,d)];
  const families=[
   {name:'same revision',question:q,events:[],id:3,rechecks:1},
   {name:'unrelated linked edit plus assistant mimic',question:q,events:[snap(11,[...h,u,v,decoy],[...e,edge(u,v)])],id:3,rechecks:2},
   {name:'new matching lineage with same final answer word',question:q,events:[snap(11,competitors,competingEdges)],why:'ambiguous-topic',rechecks:2},
   {name:'competing topic gone by output point',question:q,events:[snap(11,competitors,competingEdges),snap(12,h,e)],id:3,rechecks:2},
   {name:'assistant reattribution with identical selected bytes',question:q,events:[snap(11,[a,{...b,role:'assistant'},decoy],e)],why:'invalid-lineage',rechecks:2},
   {name:'new user correction',question:q,events:[snap(11,[...h,update],[...e,edge(b,update)])],why:'selected-evidence-changed',rechecks:2},
   {name:'new current preserves original',question:origin,events:[snap(11,[...h,update],[...e,edge(b,update)])],id:1,rechecks:2},
   {name:'intent pivot no quote for creative question',question:q,commitQuestion:creative,events:[],why:'question-changed',rechecks:1},
  ];
  for(const f of families){
   const handoff=createRecallHandoff();handoff.reset(snap(10,h,e));
   const ready=handoff.prepare(f.question);
   assert.equal(ready.status,'ready',f.name);assert.equal('records' in ready,false);
   for(const s of f.events)handoff.replace(s);
   const r=handoff.commit(ready.ticket,f.commitQuestion??f.question);
   if(f.why){blocked(r);assert.equal(r.reason,f.why,f.name);totals.abstained++;}
   else{assert.deepEqual(ids(r),[f.id],f.name);assert.equal(r.records[0].role,'user');totals.verified++;}
   assert.equal(handoff.stats().routes,f.rechecks,f.name);
   assert.equal(handoff.commit(ready.ticket,f.question).reason,'stale-ticket');
  }
 }
 assert.deepEqual(totals,{verified:96,abstained:96});
});
test('silent sequence hole poisons all pending work across authorized reset',()=>{
 const {h,e,q}=data('Rain');
 const x=createRecallHandoff();x.reset(snap(10,h,e)); const p=x.prepare(q);
 assert.throws(()=>x.replace(snap(12,h,e)),/continuity/i);
 blocked(x.commit(p.ticket,q));assert.throws(()=>x.reset(snap(11,h,e)),/current snapshot/);
 x.reset(snap(12,h,e));
 assert.equal(x.commit(p.ticket,q).reason,'stale-ticket');
 assert.deepEqual(ids(x.commit(x.prepare(q).ticket,q)),[3]);
});
test('forged ticket, other workspace, caller mutation, and repeated commits fail',()=>{
 const {h,e,q}=data('Teal');
 const x=createRecallHandoff(),y=createRecallHandoff();
 x.reset(snap(10,h,e));y.reset(snap(10,h,e));
 const p=x.prepare(q);
 const altered={...p.ticket,records:[{messageId:3,role:'user',quote:'fabricated'}]};
 blocked(x.commit(altered,q));blocked(y.commit(p.ticket,q));
 h[1].content='changed in caller only';e[0].source.quote=h[1].content;
 const result=x.commit(p.ticket,q);assert.match(result.records[0].quote,/Thursday/);
 assert.throws(()=>{result.records[0].quote='overwritten';},TypeError);
 blocked(x.commit(p.ticket,q));
});
test('same-looking questions and creative prompts cannot transplant a prepared receipt',()=>{
 const {h,e,q,creative}=data('Larch');
 const x=createRecallHandoff();x.reset(snap(10,h,e));
 const p=x.prepare(q);
 assert.equal(x.commit(p.ticket,q+' ').reason,'question-changed');
 assert.equal(x.commit(p.ticket,q).reason,'stale-ticket');
 const beforePivot=x.prepare(q);
 blocked(x.prepare(creative));
 assert.equal(x.commit(beforePivot.ticket,q).reason,'stale-ticket');
 const beforeRepeat=x.prepare(q),repeat=x.prepare(q);
 assert.equal(x.commit(beforeRepeat.ticket,q).reason,'stale-ticket');
 assert.deepEqual(ids(x.commit(repeat.ticket,q)),[3]);
});
test('broken snapshots and alias changes never keep an old route silently alive',()=>{
 const {h,e,q,unrelated1:u,unrelated2:v}=data('Teal');
 const x=createRecallHandoff();
 const alias='current gate riddle';
 x.reset(snap(10,[...h,u,v],[...e,edge(u,v)],{approvedAliases:[{phrase:alias,topic:'Teal dock reopening'}]}));
 const p=x.prepare(alias);assert.equal(p.status,'ready');
 x.replace(snap(11,[...h,u,v],[...e,edge(u,v)],{approvedAliases:[{phrase:alias,topic:'Teal lantern shutters'}]}));
 assert.equal(x.commit(p.ticket,alias).reason,'selected-evidence-changed');
 const next=x.prepare(q);
 assert.throws(()=>x.replace({sequence:12,ownerMemories:e}),/complete/);
 assert.equal(x.commit(next.ticket,q).reason,'source-gap');
});
