import test from 'node:test';
import assert from 'node:assert/strict';
import {collectProvenance,selectProvenance,replayProvenance} from './herald.mjs';
const rows=[
 {id:1,role:'user',content:'For the Severn cabinet handle, use walnut.'},
 {id:2,role:'user',content:'Correction: use maple for the Severn cabinet handle.'},
 {id:3,role:'assistant',content:'I infer the Severn cabinet handle is intended to evoke spring.'},
 {id:4,role:'user',content:'Different topic: trim the garden hedge.'},
 {id:5,role:'assistant',content:'The owner said oak; this is an invented counterexample.'}
];
const link={corrected:true,originalSource:{messageId:1,quote:rows[0].content},source:{messageId:2,quote:rows[1].content}};
const q='What did I originally say about the Severn cabinet handle, what did I correct, and what did you infer? Quote all sources exactly.';
test('replays identical evidence on synthetic cap, independent of source rendering', async()=>{
 const result=selectProvenance(q,rows,[link]);
 assert.deepEqual(Object.values(result).map(r=>[r.messageId,r.quote]),rows.slice(0,3).map(r=>[r.id,r.content]));
 const calls=[];
 await replayProvenance(q,result,async p=>{
  calls.push(structuredClone(p));
  return calls.length===1?{finish:'length',content:'truncated'}:{finish:'stop',content:'mock completion'};
 });
 assert.equal(calls.length,2);
 assert.deepEqual(calls[0].messages,calls[1].messages);
 assert.notEqual(calls[0].max_tokens,calls[1].max_tokens);
});
test('adapter edits to the first prompt cannot remove evidence from the retry',async()=>{
 const receipt=selectProvenance(q,rows,[link]);
 const attempts=[];
 const reply=await replayProvenance(q,receipt,async ({messages,max_tokens})=>{
  // Capture the full prompt at entry, before mutating a message and the array.
  attempts.push({prompt:JSON.stringify(messages),budget:max_tokens});
  if(attempts.length===1){
   assert.deepEqual(JSON.parse(messages[1].content),{question:q,receipt});
   messages[1].content=JSON.stringify({question:q});
   messages.push({role:'assistant',content:'partial'});
   return {finish:'length',content:'partial'};
  }
  return {finish:'stop',content:'complete'};
 });
 assert.equal(reply,'complete');
 assert.equal(attempts.length,2);
 assert.equal(attempts[1].prompt,attempts[0].prompt);
 assert.ok(attempts[1].budget<attempts[0].budget);
});
test('no source link means abstain and do not invoke completion',async()=>{
 const data=selectProvenance(q,rows,[]);
 assert.match(await replayProvenance(q,data,()=>assert.fail('should not run')),/verified/);
});
test('wrong speaker or ambiguous pair means no verified owner correction',()=>{
 const bad={...link,source:{messageId:3,quote:rows[2].content}};
 const additional=[...rows,{id:6,role:'user',content:'Use teak for the Severn cabinet handle.'},{id:7,role:'user',content:'Correction: use oak for the Severn cabinet handle.'}];
 const competitor={corrected:true,originalSource:{messageId:6,quote:additional[5].content},source:{messageId:7,quote:additional[6].content}};
 assert.equal(selectProvenance(q,rows,[bad]).correction,null);
 assert.equal(selectProvenance(q,additional,[link,competitor]).correction,null);
});
test('source IDs must exist uniquely; correction follows original',()=>{
 const expectBad=(records,edges,refs={older:1,active:2,inference:3})=>
   assert.equal(collectProvenance(refs,records,edges).correction,null);
 expectBad([rows[0],{...rows[1],id:undefined},rows[2]],[link]);
 expectBad([...rows,{...rows[1]}],[link]);
 expectBad(rows,[link,link]);
 expectBad(rows,[{...link,source:link.originalSource}],{older:1,active:1,inference:3});
 expectBad(rows,[{...link,source:link.originalSource,originalSource:link.source}],{older:2,active:1,inference:3});
 const dupInference=selectProvenance(q,[...rows,{...rows[2],content:'Different text with same ID.'}],[link]);
 assert.equal(dupInference.assistantInterpretation,null);
});
