import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyPairing} from './pairing.mjs';
import {releaseWheelMove} from './wheel-output.mjs';
const read=(name)=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const readL=(name)=>readFileSync(new URL(name,import.meta.url),'utf8').trim().split(/\r?\n/).map(s=>JSON.parse(s));

function verifyPilot(){
 const key=read('./native-key.json'),{grades}=read('./grade-frozen.json'),rows=readL('./native-blind.jsonl');
 const saved=read('./result.json'),totals={},families={};
 for(const r of rows){
  const arm=key[r.id][r.alias], f=r.id.split('-')[0], scores=grades[r.id][r.alias];
  assert.ok(['base','sham','harness'].includes(arm));assert.equal(r.cap,180);assert.equal(r.stop,'eog');
  totals[arm]??=[0,0,0];families[f]??={};families[f][arm]??=[0,0,0];
  for(let k=0;k<3;k++){assert.ok(scores[k]===0||scores[k]===1);totals[arm][k]+=scores[k];families[f][arm][k]+=scores[k];}
 }
 assert.equal(rows.length,54);assert.deepEqual(totals,saved.totals);assert.deepEqual(families,saved.fam);
 return totals;
}

export function gradeMove(spec,receipt,text){
 const move=text.split(/\r?\n/)[0]?.trim();
 if(receipt.status!=='plan')return /^MOVE:\s*UNREACHABLE[.!]?$/i.test(move);
 let steps=/^MOVE:\s*OFFSET\s+([+-]?\d+)[.!]?$/i.exec(move);
 let selects=/^MOVE:\s*SELECT\s+(\d+)[ ,]+(\d+)[.!]?$/i.exec(move);
 const actions=steps?[{op:'offset',steps:Number(steps[1])}]:
  selects?[{op:'select',indices:[Number(selects[1]),Number(selects[2])]}]:[];
 const after=[...spec.target].sort((a,b)=>a-b);
 return verifyPairing(spec,{status:'plan',tick:spec.tick,before:[0,1],after,actions});
}
if(process.argv[2]!=='wheel')console.log(JSON.stringify({pilot:verifyPilot()},null,2));
else{
 const source=read(process.argv[3]??'./wheel-grade-only.json');
 const key=read(process.argv[4]??'./wheel-native-key.json');
 const rows=readL(process.argv[5]??'./wheel-native-blind.jsonl');
 const map=new Map(source.map(x=>[x.id,x])),seen=new Set();
 const blank=()=>({exact:0,implicitOffsetAccepted:0,guardedCorrect:0,substituted:0,withheld:0,total:0});
 const wheel={base:blank(),sham:blank(),harness:blank()};
 for(const r of rows){
  assert.equal(r.cap,108);assert.equal(r.stop,'eog');
  const arm=key[r.id][r.alias], item=map.get(r.id),id=arm+' '+r.id;
  assert.ok(item&&!seen.has(id));seen.add(id);
  const tally=wheel[arm];tally.exact+=Number(gradeMove(item.spec,item.receipt,r.answer));tally.total++;
  const bare=r.answer.replace(/^MOVE:\s*([+-]?\d+)[.!]?(?=\r?\n|$)/i,(_m,n)=>'MOVE: OFFSET '+n);
  tally.implicitOffsetAccepted+=Number(gradeMove(item.spec,item.receipt,bare));
  const guarded=releaseWheelMove(item.spec,r.answer);
  if(guarded.status==='verified'){
   assert.equal(item.receipt.status,'plan');assert.ok(verifyPairing(item.spec,guarded.plan));
   tally.guardedCorrect++;tally.substituted+=Number(guarded.source==='checker-substitution');
  }else{
   assert.equal(item.receipt.status,'withhold');assert.ok(!('plan' in guarded));
   tally.guardedCorrect++;tally.withheld++;
  }
 }
 for(const data of Object.values(wheel))assert.equal(data.total,source.length);
 console.log(JSON.stringify({wheel,scope:'Exact first-line verification, permissive bare OFFSET diagnostic, and deterministic output replay; prose not graded.'},null,2));
}
