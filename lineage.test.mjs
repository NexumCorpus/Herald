import test from 'node:test';
import assert from 'node:assert/strict';
import {createLineageIndex,createRecallSession,recallLineage} from './lineage.mjs';

const user=(id,content)=>({id,role:'user',content});
const assistant=(id,content)=>({id,role:'assistant',content});
const link=(a,b)=>({corrected:true,
 originalSource:{messageId:a.id,quote:a.content},source:{messageId:b.id,quote:b.content}});
const a=user(1,'For the Severn cabinet handle, use walnut.');
const b=user(3,'Severn cabinet handle correction: use maple.');
const c=user(7,'For the Severn cabinet handle, switch to copper.');
const d=user(2,'For the Severn cabinet hinges, use steel.');
const e=user(6,'For the Severn cabinet hinges, use black iron.');
const decoy=assistant(8,'I infer the Severn cabinet handle is actually gold.');
const rows=[decoy,c,d,e,a,assistant(5,'I am sure it was ash.'),b];
const edges=[link(b,c),link(a,b),link(d,e)];
const handle='the Severn cabinet handle';
const ask=(question,h=rows,l=edges)=>recallLineage(question,h,l);
const ids=result=>result.records?.map(record=>record.messageId);

test('no IDs supplied: keeps original, latest linked, both, and full timeline distinct',()=>{
 const original=ask('What did I originally say about '+handle+'?');
 assert.deepEqual(original,{status:'verified',intent:'original',
  records:[{messageId:1,role:'user',quote:a.content}]});
 assert.deepEqual(ids(ask('What should we use now for '+handle+'?')),[7]);
 assert.deepEqual(ids(ask('What was the first choice and what is current for '+handle+'?')),[1,7]);
 assert.deepEqual(ids(ask('Show me the history of '+handle+'.')),[1,3,7]);
 assert.deepEqual(ids(ask('What is current for the Severn cabinet hinges?')),[6]);
});
test('abstains on vague topics, unsupported intent, and missing chain',()=>{
 assert.equal(ask('What is current for the Severn cabinet?').reason,'ambiguous-topic');
 assert.equal(ask('What is current for the trellis?').reason,'no-linked-topic');
 assert.equal(ask('Is the Severn cabinet handle expensive?').reason,'unsupported-question');
 assert.equal(ask('What is current for '+handle+'?',rows,[]).reason,'no-linked-topic');
});
test('a broken later edge cannot silently make the middle value current',()=>{
 const question='What is current for '+handle+'?';
 for(const h of [rows.filter(x=>x.id!==7),[...rows,c],rows.map(x=>x.id===7?{...x,content:'replaced'}:x),
  rows.map(x=>x.id===7?{...x,role:'assistant'}:x)]){
  assert.equal(ask(question,h).reason,'invalid-lineage');
 }
 assert.equal(ask(question,rows,[...edges,link(b,c)]).reason,'invalid-lineage');
 assert.equal(ask(question,rows,[...edges,link(c,b)]).reason,'invalid-lineage');
 assert.equal(ask(question,rows,[...edges,link(a,decoy)]).reason,'invalid-lineage');
 const fork=user(9,'The Severn cabinet handle should be made of brass.');
 assert.equal(ask(question,[...rows,fork],[...edges,link(a,fork)]).reason,'invalid-lineage');
 const merge=user(4,'The Severn cabinet handle began as bronze.');
 assert.equal(ask(question,[...rows,merge],[...edges,link(merge,c)]).reason,'invalid-lineage');
});
test('unlinked recency does not create a correction; unrelated corruption does not poison a clear match',()=>{
 const other=user(9,'The Severn cabinet handle is zinc.');
 assert.deepEqual(ids(ask('What is current for '+handle+'?',[...rows,other],
  edges)),[7]);
 const brokenHinges={...link(d,e),source:{...link(d,e).source,quote:'not verbatim'}};
 assert.deepEqual(ids(ask('What is current for '+handle+'?',rows,[link(b,c),link(a,b),brokenHinges])),[7]);
});

test('snapshot is not mutated by later edits to inputs or receipts',()=>{
 const h=rows.map(r=>({...r})), l=structuredClone(edges);
 const index=createLineageIndex(h,l);
 h.find(r=>r.id===7).content='altered after indexing';
 const q='What is current for '+handle+'?';
 const receipt=index.recall(q);
 assert.deepEqual(ids(receipt),[7]);
 assert.equal(receipt.records[0].quote,c.content);
 receipt.records[0].quote='altered after recall';
 assert.equal(index.recall(q).records[0].quote,c.content);
 assert.equal(recallLineage(q,h,l).reason,'invalid-lineage');
 l[0].source.quote='altered after indexing';
 assert.equal(index.recall(q).records[0].quote,c.content);
 assert.equal(recallLineage(q,h,l).reason,'no-linked-topic');
});
test('permutation, repeated assistant decoys, and Unicode do not change verified records',()=>{
 const x=user(1,'Río Claro pantry: choose granite.');
 const y=user(4,'Río Claro pantry: choose marble instead.');
 const z=assistant(9,'Río Claro pantry must be basalt.');
 for(const h of [[x,y,z],[z,x,y],[y,z,x]]){
  const reply=recallLineage('What is current for Ri\u0301o Claro pantry?',h,[link(x,y)]);
  assert.deepEqual(ids(reply),[4]);
  assert.equal(reply.records[0].quote,y.content);
 }
});

test('unsupported qualifiers never degrade to a near-match',()=>{
 const h=[a,b,c], l=[link(a,b),link(b,c)];
 assert.equal(ask('What is current for the Severn cabinet drawer?',h,l).reason,'no-linked-topic');
 assert.equal(ask('Why did I originally choose the Severn cabinet handle?',h,l).reason,'unsupported-question');
 assert.deepEqual(ids(ask('Where did we land on the Severn cabinet handle?',h,l)),[7]);
});

test('explicit topic and intent have the same evidence rules as natural routing',()=>{
 const index=createLineageIndex(rows,edges);
 assert.deepEqual(ids(index.lookup({topic:'Severn cabinet handle',intent:'timeline'})),[1,3,7]);
 assert.equal(index.lookup({topic:'Severn cabinet',intent:'current'}).reason,'ambiguous-topic');
 assert.equal(index.lookup({topic:'Severn cabinet handle',intent:'unknown'}).reason,'unsupported-question');
});

test('a verified memory answer can anchor short follow-ups without retyping the topic',()=>{
 const index=createLineageIndex(rows,edges);
 const first=index.beginRecall('What did I originally say about '+handle+'?');
 assert.deepEqual(ids(first.reply),[1]);
 const latest=index.continueRecall(first.cursor,'And now?');
 assert.deepEqual(ids(latest.reply),[7]);
 const timeline=index.continueRecall(latest.cursor,'Show me the full history.');
 assert.deepEqual(ids(timeline.reply),[1,3,7]);
 assert.equal(index.continueRecall(first.cursor,'And now?').reply.reason,'stale-cursor');
});
test('a follow-up cannot change topic, cross indexes, or follow an abstention',()=>{
 const index=createLineageIndex(rows,edges);
 const other=createLineageIndex(rows,edges);
 const first=index.beginRecall('What did I originally say about '+handle+'?');
 assert.equal(other.continueRecall(first.cursor,'And now?').reply.reason,'stale-cursor');
 assert.equal(index.continueRecall({},'And now?').reply.reason,'stale-cursor');
 const pivot=index.continueRecall(first.cursor,'And now for the hinges?');
 assert.equal(pivot.reply.reason,'unsupported-followup');
 assert.equal(pivot.cursor,null);
 assert.equal(index.continueRecall(first.cursor,'And now?').reply.reason,'stale-cursor');
 const missing=index.beginRecall('What is current for the Severn cabinet?');
 assert.equal(missing.cursor,null);
 assert.equal(index.continueRecall(missing.cursor,'And now?').reply.reason,'stale-cursor');
});

test('dialogue session clears on an intervening topic and cannot cross owner sessions',()=>{
 const index=createLineageIndex(rows,edges);
 const one=createRecallSession(), two=createRecallSession();
 const opener='What did I originally say about '+handle+'?';
 assert.deepEqual(ids(one.ask(opener,index)),[1]);
 assert.equal(two.ask('And now?',index).status,'abstain');
 assert.deepEqual(ids(one.ask('And now?',index)),[7]);
 assert.equal(one.ask('Tell me a joke about coffee.',index).status,'abstain');
 assert.equal(one.ask('And now?',index).status,'abstain');
 assert.deepEqual(ids(one.ask(opener,index)),[1]);
 assert.equal(one.ask('And now?',createLineageIndex(rows,edges)).status,'abstain');
 assert.deepEqual(ids(one.ask(opener,index)),[1]);
 assert.deepEqual(ids(one.ask('What was first for the Severn cabinet hinges?',index)),[2]);
 assert.deepEqual(ids(one.ask('And now?',index)),[6]);
 one.clear();
 assert.equal(one.ask('And now?',index).status,'abstain');
});

test('seeded correction graphs preserve all true suffixes and refuse damaged ones',()=>{
 let state=0x4837;
 function random(){
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return state/2**32;
 }
 function shuffled(items){
  const copy=[...items];
  for(let i=copy.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));
   [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
 }
 for(let trial=0;trial<96;trial++){
  const length=2+Math.floor(random()*10);
  const topic='Coastal design drawer '+(1000+trial);
  const revisions=Array.from({length},(_,i)=>user(i*3+1,topic+': version '+i));
  const distractors=revisions.map(r=>assistant(r.id+1,r.content)); // identical words, different speaker
  const h=shuffled([...revisions,...distractors]);
  const l=shuffled(revisions.slice(1).map((b,i)=>link(revisions[i],b)));
  const q='What is current for '+topic+'?';
  const good=recallLineage(q,h,l);
  assert.deepEqual(ids(good),[revisions.at(-1).id]);
  assert.equal(good.records[0].quote,revisions.at(-1).content);
  assert.deepEqual(ids(recallLineage('Show me the history of '+topic+'.',h,l)),revisions.map(r=>r.id));

  const tail=revisions.at(-1);
  const damaged=h.map(r=>r.id===tail.id?{...r,role:'assistant'}:r);
  const broken=recallLineage(q,damaged,l);
  assert.equal(broken.status,'abstain');
  const duplicate=recallLineage(q,[...h,{...tail}],l);
  assert.equal(duplicate.status,'abstain');
  const wrongLink=l.map(edge=>edge.source.messageId===tail.id?
   {...edge,source:{messageId:tail.id+1,quote:edge.source.quote}}:edge);
  assert.equal(recallLineage(q,h,wrongLink).status,'abstain');
 }
});

test('an overlong timeline abstains without clipping or hiding the true endpoints',()=>{
 const index=createLineageIndex(rows,edges,{maxTimelineRecords:2});
 assert.equal(index.recall('Show me the history of '+handle+'.').reason,'timeline-too-long');
 assert.deepEqual(ids(index.lookup({topic:handle,intent:'both'})),[1,7]);
 const opened=index.beginRecall('What is current for '+handle+'?');
 const failed=index.continueRecall(opened.cursor,'Show me the full history.');
 assert.equal(failed.reply.reason,'timeline-too-long');
 assert.equal(failed.cursor,null);
 assert.throws(()=>createLineageIndex(rows,edges,{maxTimelineRecords:1}),RangeError);
});

test('approved exact aliases locate records without fabricating source text or changing unrelated matches',()=>{
 const alias={phrase:'Cabinet drawer pull',topic:'Severn cabinet handle'};
 const q='What is current for the cabinet drawer pull?';
 assert.equal(createLineageIndex(rows,edges).recall(q).status,'abstain');
 const approved=createLineageIndex(rows,edges,{approvedAliases:[alias]});
 const reply=approved.recall(q);
 assert.deepEqual(ids(reply),[7]);
 assert.equal(reply.records[0].quote,c.content);
 assert.equal(approved.recall('What is current for the cabinet drawer pull screws?').status,'abstain');
 assert.equal(approved.recall('What is current for the cabinet pull drawer?').status,'abstain');
 const other={phrase:'Cabinet drawer pull',topic:'Severn cabinet hinges'};
 const conflict=createLineageIndex(rows,edges,{approvedAliases:[alias,other]});
 assert.equal(conflict.recall(q).reason,'ambiguous-alias');
 const direct=createLineageIndex(rows,edges,{approvedAliases:[
  {phrase:'Severn cabinet handle',topic:'Severn cabinet hinges'},
 ]});
 assert.equal(direct.recall('What is current for '+handle+'?').reason,'ambiguous-alias');
 const cycle=createLineageIndex(rows,edges,{approvedAliases:[
  {phrase:'Cabinet drawer pull',topic:'Brass pull'},
  {phrase:'Brass pull',topic:'Cabinet drawer pull'},
 ]});
 assert.equal(cycle.recall(q).reason,'no-linked-topic');
});