import assert from 'node:assert/strict';
import {selectProvenance,replayProvenance} from './herald.mjs';
const history=[
 {id:1,role:'user',content:'Use walnut for the Severn cabinet handle.'},
 {id:2,role:'user',content:'Correction: use maple for the Severn cabinet handle.'},
 {id:3,role:'assistant',content:'I infer the Severn cabinet handle is intended to evoke spring.'},
];
const ownerMemories=[{corrected:true,
 originalSource:{messageId:1,quote:history[0].content},
 source:{messageId:2,quote:history[1].content}}];
const question='What did I originally say about the Severn cabinet handle, what did I correct, and what did you infer?';
const exact=selectProvenance(question,history,ownerMemories);
assert.ok(exact?.original&&exact.correction&&exact.assistantInterpretation);
console.log('Exact evidence receipt:',JSON.stringify(exact,null,2));
const attempts=[];
await replayProvenance(question,exact,async ({messages,max_tokens})=>{
 const packet=JSON.parse(messages[1].content);
 assert.deepEqual(packet,{question,receipt:exact});
 attempts.push({prompt:JSON.stringify(messages),budget:max_tokens});
 if(attempts.length===1){
  // Simulate an adapter shortening its request after a capped reply.
  messages[1].content=JSON.stringify({question});
  console.log(`Mock first attempt (limit ${max_tokens}): capped. Adapter removed its copy of the receipt.`);
  return {finish:'length',content:'partial'};
 }
 assert.equal(attempts[1].prompt,attempts[0].prompt);
 assert.ok(attempts[1].budget<attempts[0].budget);
 console.log(`Mock retry (limit ${max_tokens}): identical prompt. Correction #${packet.receipt.correction.messageId} is intact.`);
 return {finish:'stop',content:'Mock response; no real inference.'};
});
assert.equal(attempts.length,2);

// Same words, IDs and correction link. Change only the speaker of message 2.
const wrongSpeaker=history.map(row=>row.id===2?{...row,role:'assistant'}:row);
const unverified=selectProvenance(question,wrongSpeaker,ownerMemories);
assert.equal(unverified.correction,null);
const refusal=await replayProvenance(question,unverified,()=>assert.fail('Unexpected completion'));
assert.match(refusal,/No verified/);
console.log('Message #2 attributed to the assistant: no completion called.',refusal);
