import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boundParaphrase,ORDER_POLICIES} from '../../certified-paraphrase.mjs';
const data=JSON.parse(readFileSync(process.argv[2],'utf8'));
const cutoff=.30;
function measure(rows,order,mode){
 const pos=3+ORDER_POLICIES.indexOf(order);
 let calls=0,correct=0,teacherCorrect=0,misses=0,falseSkip=0,skipOk=0,mismatch=0;
 for(const row of rows){
  const [label,forward,reverse]=row;
  const identical=row[7];
  const [first,second]=row[pos]?[forward,reverse]:[reverse,forward];
  const teacher=(first+second)/2>=cutoff;
  if(identical) assert.equal(first,second);
  const bounds=boundParaphrase(first,{cutoff,sameInput:identical});
  const skip=mode==='one'||(mode==='certified'&&bounds.candidate!==null)||identical;
  const decision=skip?(mode==='one'?first>=cutoff:bounds.candidate):teacher;
  if(mode==='certified') assert.equal(decision,teacher);
  if(skip&&(decision===teacher))skipOk++;
  if(skip&&(decision!==teacher))falseSkip++;
  correct+=Number(Number(decision)===label);
  teacherCorrect+=Number(Number(teacher)===label);
  mismatch+=Number(decision!==teacher);
  if(!skip)misses++;
  calls+=skip?1:2;
 }
 const n=rows.length;
 return {n,correct,teacherCorrect,accuracy:correct/n,misses,falseSkip,skipOk,
  teacherDecisionMismatches:mismatch,calls,meanCalls:calls/n,reductionVsTwo:1-calls/(2*n)};
}
// Fresh rows remain reserved for one evaluation. Search only the old gate for
// cheapest certified order. Labels do not enter the order-optimization key.
const gateTrials=Object.fromEntries(ORDER_POLICIES.map(p=>[p,measure(data.gate,p,'certified')]));
const chosen=[...ORDER_POLICIES].sort((a,b)=>gateTrials[a].calls-gateTrials[b].calls)[0];
const results={};
for(const panel of ['freshQQP','priorQQP','officialQQP','officialPAWS']){
 const rows=data[panel];
 results[panel]={
  canonicalOnePass:measure(rows,chosen,'one'),
  alwaysTwoPass:measure(rows,chosen,'two'),
  fixedCertifiedPolicy:measure(rows,'lexical','certified'),
  selectedCertifiedPolicy:measure(rows,chosen,'certified'),
 };
 assert.equal(results[panel].alwaysTwoPass.correct,results[panel].selectedCertifiedPolicy.correct);
}
console.log(JSON.stringify({
  goal:'Skip computation only when the unobserved reverse score cannot change the symmetric classification.',
  cutoff,chosen,selection:'Minimum model calls on old 4096-pair gate; tie order is the fixed policy list.',
  gateTrials,results,receipt:data.receipt
},null,2));
