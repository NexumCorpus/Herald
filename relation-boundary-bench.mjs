import assert from 'node:assert/strict';
import {createRelationCheckpoint,verifyRelation,solveRelation} from './relation-proof.mjs';

let seed=0x21fd6a19;
const pick=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/2**32);};
const N=2**40;
const cmd=(limit,lines)=>['!relation points out Start '+limit,...lines].join('\n');
const at=(u,v)=>[u,v];

function oracle(spec){
 if(spec.unsupported)return null;
 const m=new Map();
 for(const [u,v] of spec.edges){
  if(!m.has(u))m.set(u,new Set());
  m.get(u).add(v);
 }
 let x='Start',remaining=spec.limit;const seen=new Map();
 while(remaining){
  if(seen.has(x)){
   const period=seen.get(x)-remaining;
   if(period){remaining%=period;seen.clear();if(!remaining)break;}
  }
  seen.set(x,remaining);
  const out=m.get(x);
  if(out?.size!==1)return null;
  x=out.values().next().value;remaining--;
 }
 return x;
}
const msg=(v,i,rev)=>rev&&i%2===0?v[1]+' is pointed to by '+v[0]+'.':v[0]+' points to '+v[1]+'.';
const text=s=>{
 const lines=s.edges.map((v,i)=>msg(v,i,s.restyle));
 if(s.restyle)lines.reverse();
 return cmd(s.limit,s.unsupported?[...lines,'A witness says "Start points to Bogus".']:lines);
};
const metrics={families:128,mutations:0,comparedProofs:0,withheld:0,unchanged:0,changed:0,fresh:0,
 oracleDisagreements:0,coldDisagreements:0,expiredWitnesses:0,fullyReused:0,partiallyReused:0,
 coldProofNodes:0,warmProofNodesBuilt:0};
const examples={};
for(let family=0;family<128;family++){
 const period=17+pick(25);
 const n=N-pick(999);
 const cycle=Array.from({length:period},(_,i)=>at('N'+i,'N'+((i+1)%period)));
 const initial=[at('Start','A'),at('A','N0'),...cycle,at('Side','Far'),at('B','D'),at('D','N0')];
 const base=text({edges:initial,limit:n});
 const cp=createRelationCheckpoint(base);
 const variants={
  reordered:{edges:initial,restyle:true,limit:n},
  irrelevant:{edges:[at('Side','New'),...initial.filter(e=>e[0]!=='Side')],restyle:true,limit:n},
  duplication:{edges:[at('A','N0'),...initial],restyle:true,limit:n},
  detour:{edges:[at('Start','B'),...initial.slice(1)],restyle:true,limit:n},
  competing:{edges:[at('Start','B'),...initial],limit:n},
  removed:{edges:initial.filter(e=>e[0]!=='A'),limit:n},
  changedQuery:{edges:initial,limit:n-1},
  quotation:{edges:initial,limit:n,unsupported:true},
 };
 for(const [label,spec] of Object.entries(variants)){
  const source=text(spec), compared=cp.check(source), cold=solveRelation(source);
  const correct=oracle(spec);
  const candidate=compared.current.answer??null;
  const independent=cold.answer??null;
  metrics.mutations++;
  if(candidate!==correct)metrics.oracleDisagreements++;
  if(candidate!==independent || compared.current.status!==cold.status)metrics.coldDisagreements++;
  metrics[compared.status]++;
  if(compared.current.status==='proved'){
   metrics.comparedProofs++;
   if(!verifyRelation(source,compared.current))metrics.expiredWitnesses++;
   if(compared.work.builtNodes===0)metrics.fullyReused++;
   else if(compared.work.reusedNodes>0)metrics.partiallyReused++;
   metrics.coldProofNodes+=cold.proof.nodes.length;
   metrics.warmProofNodesBuilt+=compared.work.builtNodes;
  }
  if(family===0)examples[label]={status:compared.status,prior:compared.priorAnswer,current:candidate,
   coldProofNodes:cold.proof?.nodes.length??0,work:compared.work};
 }
}
assert.equal(metrics.oracleDisagreements+metrics.coldDisagreements+metrics.expiredWitnesses,0);
assert.equal(metrics.fullyReused,384);
assert.equal(metrics.partiallyReused,128);
assert.equal(metrics.withheld,384);
console.log(JSON.stringify({metrics,firstFamily:examples,
 note:'Every baseline proof was made once per family. Node counts exclude parsing, validation, and copying; no latency claim. Mutation families are synthetic positive literal graphs.'},null,2));
