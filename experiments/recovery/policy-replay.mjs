import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {beginDiverseRepair} from './repair.mjs';

const read=n=>JSON.parse(readFileSync(new URL(n,import.meta.url),'utf8'));
const lines=n=>readFileSync(new URL(n,import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse);
const cases=[
 {phase:'first-draft',path:'./',fixtures:'fixtures.json'},
 {phase:'slot-witness',path:'./slot-witness/',fixtures:'fixtures.json'},
 {phase:'cascade',path:'./cascade/',fixtures:'truth.json'},
];
const tally={};
for(const c of cases){
 const specs=read(c.path+c.fixtures),isCascade=c.phase==='cascade';
 const key=read(c.path+'native-key.json'),replies=lines(c.path+'native-blind.jsonl');
 const drafts=isCascade?null:new Map(lines(c.path+'drafts.jsonl').map(d=>[d.id,d.answer]));
 const score={n:specs.length,firstPass:0,verifiedModelRepair:0,unresolved:0,proposalsUsed:0,alternativeUsed:0,checkedDomain:'typed-plan-only'};
 for(const f of specs){
  const rows=replies.filter(r=>r.id===f.id);
  assert.equal(rows.length,2);
  const a=rows.find(r=>key[f.id][r.alias]===(isCascade?'harness':'witness')),
        b=rows.find(r=>key[f.id][r.alias]===(isCascade?'base':'neutral'));
  assert.ok(a&&b);
  const plan=beginDiverseRepair(f.spec,isCascade?f.existing:drafts.get(f.id));
  if(plan.status==='verified-draft'){score.firstPass++;continue;}
  let out=plan.offer('diagnostic',a.answer);score.proposalsUsed++;
  if(out.status==='needs-independent-alternative'){
   out=plan.offer('ordinary',b.answer);score.proposalsUsed++;score.alternativeUsed++;
  }
  if(out.status==='verified-model-revision')score.verifiedModelRepair++;
  else{assert.equal(out.status,'unresolved');score.unresolved++;}
 }
 tally[c.phase]=score;
}
console.log(JSON.stringify(tally,null,2));
