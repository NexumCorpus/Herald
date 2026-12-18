/** Fixed ordinary-language evaluation. Strict: an incorrect answer or quote
 * gets no credit. Safe abstentions are reported separately from coverage.
 */
import assert from 'node:assert/strict';
import {createLineageIndex} from './lineage.mjs';

const history=[
 {id:1,role:'user',content:'The North Wharf launch date is July 10.'},
 {id:2,role:'user',content:'The South Wharf launch date is July 22.'},
 {id:3,role:'user',content:'North Wharf launch date correction: July 17.'},
 {id:4,role:'assistant',content:'I think the North Wharf launch date is actually July 31.'},
 {id:5,role:'user',content:'North Wharf launch date moved to July 24.'},
 {id:6,role:'user',content:'South Wharf launch date moved to July 29.'},
];
const pick=id=>history.find(r=>r.id===id);
const source=id=>({messageId:id,quote:pick(id).content});
const links=[[1,3],[3,5],[2,6]].map(([a,b])=>({corrected:true,originalSource:source(a),source:source(b)}));
const cases=[
 ['What did I originally say about the North Wharf launch date?', [1]],
 ['What’s the current North Wharf launch date?', [5]],
 ['What’s the latest on the South Wharf launch date?', [6]],
 ['What was the first North Wharf launch date vs. the current one?', [1,5]],
 ['Give me the history of the North Wharf launch date.', [1,3,5]],
 ['What did we end up deciding for the North Wharf launch date?', [5]],
 ['Do you remember when we first put the North Wharf launch date?', [1]],
 ['North Wharf launch date: where did we land on that?', [5]],
 ['What’s the North Wharf launch date supposed to be after the correction?', [5]],
 ['What date did I initially say for the North Wharf launch?', [1]],
 ['What is the first date and latest date for the North Wharf launch?', [1,5]],
 ['What did we originally schedule for the North Wharf launch date?', [1]],
 ['What did I originally say about the dock reopening?', [1]], // vocabulary differs
 ['Is the North Wharf launch still on the books?', null], // unsupported actual-world status
 ['What is the current Wharf launch date?', null], // two likely subjects
 ['What is the current North Wharf inspection date?', null], // different event
 ['Why is the current North Wharf launch date July 24?', null], // asks for a cause
 ['What did you infer about the North Wharf launch date?', null], // asks for assistant speculation
 ['What is the current East Wharf launch date?', null],
 ['What is the current North Wharf launch date and the South Wharf launch date?', null], // unsupported multi-topic
];
const index=createLineageIndex(history,links);
let exact=0, safeDeclines=0, coverageMisses=[], wrong=[];
for(const [question,wanted] of cases){
 const result=index.recall(question);
 if(result.status==='abstain'){
  if(wanted)safeDeclines++,coverageMisses.push(question);
  continue;
 }
 try{
  assert.deepEqual(result.records.map(r=>r.messageId),wanted);
  for(const row of result.records){
   assert.equal(row.quote,pick(row.messageId).content);
   assert.equal(row.role,'user');
  }
  exact++;
 }catch{wrong.push({question,got:result.records.map(r=>r.messageId),wanted});}
}
console.log(JSON.stringify({
 total:cases.length, answerable:cases.filter(c=>c[1]).length, exact, safeDeclines,
 expectedDeclines:cases.length-exact-safeDeclines-wrong.length, coverageMisses, wrong,
},null,2));
assert.equal(wrong.length,0,'An answer with wrong evidence is a regression.');
