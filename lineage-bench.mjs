/** Run with node lineage-bench.mjs. Synthetic retrieval only; no model. */
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {createLineageIndex,recallLineage} from './lineage.mjs';

const history=[], links=[];
const record=(role,content)=>{
 const row={id:history.length+1,role,content};
 history.push(row);
 return row;
};
const source=r=>({messageId:r.id,quote:r.content});
const cases=new Map();

for(let i=0;i<1200;i++){
 const topic='Harbor inventory cabinet '+String(1000+i);
 const first=record('user',topic+': use walnut.');
 const middle=record('user',topic+': correction, use maple.');
 const last=record('user',topic+': correction, use copper.');
 cases.set(i,{topic,first,middle,last});
 for(const [a,b] of [[first,middle],[middle,last]]){
  links.push({corrected:true,originalSource:source(a),source:source(b)});
 }
 for(let j=0;j<12;j++)record('assistant',topic+': the owner definitely said brass.');
}

const checks=[];
for(const i of [0,1,97,200,599,994,1199]){
 const {topic,first,middle,last}=cases.get(i);
 checks.push(
  ['What did I originally say about '+topic+'?', [first.id]],
  ['What should we use now for '+topic+'?', [last.id]],
  ['Show me the history of '+topic+'.', [first.id,middle.id,last.id]],
 );
}
checks.push(
 ['What is current for Harbor inventory cabinet?', 'ambiguous-topic'],
 ['What was the original plan for Spaceport alpha?', 'no-linked-topic'],
);
const buildStart=performance.now();
const index=createLineageIndex(history,links);
const buildMs=performance.now()-buildStart;
const times=[];
for(const [question,expected] of checks){
 const start=performance.now();
 const output=index.recall(question);
 times.push(performance.now()-start);
 assert.deepEqual(output.records?.map(row=>row.messageId)??output.reason,expected);
}
const {topic,last}=cases.get(599);
const broken=history.map(line=>line.id===last.id?{...line,role:'assistant'}:line);
assert.equal(recallLineage('What is current for '+topic+'?',broken,links).reason,'invalid-lineage');
times.sort((a,b)=>a-b);
console.log(JSON.stringify({
 scope:'synthetic retrieval only',
 historyRows:history.length,
 buildMs:Number(buildMs.toFixed(2)),
 correctionLinks:links.length,
 casesPassed:checks.length+1,
 medianQueryMs:Number(times[Math.floor(times.length/2)].toFixed(2)),
 maxQueryMs:Number(times.at(-1).toFixed(2)),
},null,2));
