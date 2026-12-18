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
const calls=[];
await replayProvenance(question,exact,async request=>{
 const packet=JSON.parse(request.messages[1].content);
 assert.deepEqual(packet.receipt,exact);
 calls.push(request);
 console.log(calls.length===1?'Mock first completion: capped.':'Mock retry: same exact evidence received.');
 return calls.length===1?{finish:'length',content:'partial'}:{finish:'stop',content:'Mock response; no real inference.'};
});
assert.equal(calls.length,2);
assert.deepEqual(calls[0].messages,calls[1].messages);
