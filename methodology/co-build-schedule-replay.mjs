import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cases,optimum} from './co-build-schedule-fixtures.mjs';
// A timeline checker independent of the start/end inequality in the proposer.
function simulate(spec,plan){
 if(!plan||Object.keys(plan).length!==Object.keys(spec.t).length)return false;
 const events=Object.entries(spec.t);
 const done=new Set(),active=new Map();
 for(let slot=0;slot<12;slot++){
  for(const [station,job] of [...active])if(job.finish===slot){active.delete(station);done.add(job.k)}
  for(const [k,row] of events.filter(([k])=>plan[k]===slot)){
   if(!row.allowed.includes(slot)||active.has(row.tool)||
     (row.after??[]).some(p=>!done.has(p)))return false;
   active.set(row.tool,{k,finish:slot+row.n});
  }
 }
 return done.size===events.length && active.size===0;
}
const logged=readFileSync(new URL('./co-build-schedule-receipt.ndjson',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse);
const tally={initial:[0,0],generic:[0,0],witness:[0,0],checkedFallback:[0,0]};
for(const row of logged){
 const item=cases.find(x=>x.id===row.case);assert.ok(item);
 const valid=simulate(item,row.plan);
 assert.equal(valid,row.valid);
 tally[row.arm][1]++;tally[row.arm][0]+=Number(valid);
 if(row.arm==='initial'&&!valid){
  const recovered=optimum(item).found;
  tally.checkedFallback[1]++;tally.checkedFallback[0]+=Number(simulate(item,recovered));
 }
}
for(const item of cases){
 const plan=optimum(item).found;
 assert.equal(simulate(item,plan),true);
 const impossible=structuredClone(item);
 // Updated authority eliminates every allowed start for this job.
 impossible.t[Object.keys(impossible.t)[0]].allowed=[];
 assert.equal(optimum(impossible).found,undefined);
 assert.equal(simulate(impossible,plan),false);
}
console.log(JSON.stringify({tally,impossibleCases:cases.length,modelCalls:0}));
