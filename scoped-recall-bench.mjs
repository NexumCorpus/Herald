import assert from 'node:assert/strict';
import {createLineageIndex} from './lineage.mjs';
import {createScopedRecallCache} from './scoped-recall.mjs';

const cache=createScopedRecallCache();
const snapshots=Array.from({length:32},(_,i)=>({key:'topic-'+i,topic:'Haven index '+i,history:[],ownerMemories:[]}));
const coldCache=new Map();
const counts={scopedWrong:0,globalRefills:0,staleSourceOnlyWrong:0,queries:0,writes:0};
const sourceOnly=new Map();
let ids=0,seed=21977;
const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/2**32);};
const ref=m=>({messageId:m.id,quote:m.content});
function add(s,role){
 const row={id:++ids,role,content:s.topic+': select option '+ids+'.'};
 if(role==='user'){
  const prior=s.history.findLast(r=>r.role==='user');
  if(prior)s.ownerMemories.push({corrected:true,originalSource:ref(prior),source:ref(row)});
 }
 s.history.push(row);
}
function sync(s){
 cache.replaceTopic({...s,expectedRevision:cache.revision(s.key)});
}
for(const s of snapshots){add(s,'user');add(s,'user');sync(s);}
for(let i=0;i<10000;i++){
 const s=snapshots[rng(32)];
 const intent=i%7===0?'original':'current';
 if(i%4===0){add(s,rng(5)<2?'assistant':'user');sync(s);coldCache.clear();counts.writes++;}
 const expected=createLineageIndex(s.history,s.ownerMemories).lookup({topic:s.topic,intent});
 assert.equal(expected.status,'verified');
 const actual=cache.lookup({key:s.key,intent});
 if(JSON.stringify(actual)!==JSON.stringify(expected))counts.scopedWrong++;
 const k=s.key+'/'+intent;
 if(!coldCache.has(k)){counts.globalRefills++;coldCache.set(k,expected);}
 assert.deepEqual(coldCache.get(k),expected);
 if(!sourceOnly.has(k))sourceOnly.set(k,expected);
 if(JSON.stringify(sourceOnly.get(k))!==JSON.stringify(expected))counts.staleSourceOnlyWrong++;
 counts.queries++;
}
assert.equal(counts.scopedWrong,0);
const stats=cache.stats();
console.log(JSON.stringify({...counts,...stats,
  verificationReductionVsGlobal:1-stats.verifies/counts.globalRefills,
  scope:'Synthetic explicit-topic churn using the real deterministic Herald source verifier. No wall-clock claim.'
},null,2));
