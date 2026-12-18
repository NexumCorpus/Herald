import test from 'node:test';
import assert from 'node:assert/strict';
import {createLineageIndex,createRecallSession} from './lineage.mjs';

const row=(id,content,role='user')=>({id,role,content});
const ref=r=>({messageId:r.id,quote:r.content});
const edge=(a,b)=>({corrected:true,originalSource:ref(a),source:ref(b)});
const a=row(1,'North cargo pickup station 4: Monday.');
const b=row(3,'North cargo pickup station 4: Friday.');
const c=row(5,'North cargo pickup station 5: Saturday.');
const d=row(7,'North cargo pickup station 5: Sunday.');
const s=row(8,'North cargo pickup station 4: Tuesday.','assistant');
const rows=[a,b,c,d,s], links=[edge(a,b),edge(c,d)];
const initial='Before I changed my mind, which North cargo collection station 4 had I picked?';
const last='Which North cargo collection station 5 did I ultimately go with?';

test('routing understands bounded question frames and equivalent terms without replacing exact text',()=>{
 const old=createLineageIndex(rows,links,{semantic:false});
 assert.equal(old.recall(initial).status,'abstain');
 const index=createLineageIndex(rows,links);
 assert.deepEqual(index.recall(initial),{status:'verified',intent:'original',
  records:[{messageId:1,role:'user',quote:a.content}]});
 assert.equal(index.recall(last).records?.[0]?.messageId,7);
 const session=createRecallSession();
 assert.equal(session.ask(initial,index).records?.[0]?.messageId,1);
 assert.equal(session.ask('And now?',index).records?.[0]?.messageId,3);
});
test('do not drop numeric scope, negation, entity, or unrelated qualifier',()=>{
 const index=createLineageIndex(rows,links);
 for(const q of ['What is current for North cargo collection station 9?',
  'What is current for North cargo collection station 4, not 5?',
  'What is current for South cargo collection station 4?',
  'What is current for North cargo collection station 4 inspection?',
  'What is current for North cargo collection station?',
  'What is current for collection?'])assert.equal(index.recall(q).status,'abstain',q);
});
test('a discovered equivalent cannot bypass corrupt or wrong-speaker evidence',()=>{
 const bad=[a,{...b,role:'assistant'},c,d,s];
 const index=createLineageIndex(bad,links);
 const q='What is current for North cargo collection station 4?';
 assert.equal(index.recall(q).reason,'invalid-lineage');
 assert.equal(index.recall(last).records?.[0]?.messageId,7);
});
test('caller-defined equivalences route locally and cannot silently overwrite existing groups',()=>{
 const a=row(1,'Orchard trellis anchor: cedar.'), b=row(2,'Orchard trellis anchor: stone.');
 const q='What is current for the Orchard trellis footing?';
 assert.equal(createLineageIndex([a,b],[edge(a,b)]).recall(q).status,'abstain');
 assert.equal(createLineageIndex([a,b],[edge(a,b)],{conceptGroups:[['anchor','footing']]}).recall(q).records?.[0]?.messageId,2);
 assert.throws(()=>createLineageIndex([a,b],[edge(a,b)],{conceptGroups:[['booking','footing']]}),/Overlapping/);
});
test('ambiguous routes offer labels, not quotes, until a one-time choice is confirmed',()=>{
 const i=createLineageIndex(rows,links);
 const q='What is current for North cargo pickup station?';
 const suggestion=i.suggestRecall(q);
 assert.equal(suggestion.status,'clarification');
 assert.equal(suggestion.records,undefined);
 assert.deepEqual(suggestion.choices.map(choice=>choice.label),[
  'north cargo pickup station 4','north cargo pickup station 5',
 ]);
 const foreign=createLineageIndex(rows,links);
 assert.equal(foreign.confirmRecall(suggestion.ticket,'choice-2').reason,'stale-clarification');
 assert.equal(i.confirmRecall({},'choice-2').reason,'stale-clarification');
 assert.deepEqual(i.confirmRecall(suggestion.ticket,'choice-2').records,[{messageId:7,role:'user',quote:d.content}]);
 assert.equal(i.confirmRecall(suggestion.ticket,'choice-1').reason,'stale-clarification');
 const later=i.suggestRecall(q);
 assert.equal(i.cancelClarification(later.ticket),true);
 assert.equal(i.confirmRecall(later.ticket,'choice-1').reason,'stale-clarification');
});
test('clarification does not steer around a numeric mismatch or a broken nearest chain',()=>{
 const i=createLineageIndex(rows,links);
 assert.equal(i.suggestRecall('What is current for North cargo pickup station 9?').status,'abstain');
 const broken=createLineageIndex([a,{...b,role:'assistant'},c,d,s],links);
 assert.equal(broken.suggestRecall('What is current for North cargo pickup station?').status,'abstain');
});


test('a contrast resolves both subjects before returning only the named positive subject',()=>{
 const i=createLineageIndex(rows,links);
 assert.equal(i.recall('What is my current North cargo pickup station 4, not my North cargo pickup station 5?').records?.[0]?.messageId,3);
 assert.equal(i.recall('What is my current North cargo pickup station 4, not my North cargo pickup station 9?').reason,'unresolved-exclusion');
 assert.equal(i.recall('What is my current North cargo pickup station 4, not my North cargo pickup station 4?').reason,'unresolved-exclusion');
 assert.equal(i.recall('What is not my current North cargo pickup station 4?').status,'abstain');
});
