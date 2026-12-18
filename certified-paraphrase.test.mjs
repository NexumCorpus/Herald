import test from 'node:test';
import assert from 'node:assert/strict';
import {boundParaphrase,canonicalPair,certifiedParaphrase,ORDER_POLICIES} from './certified-paraphrase.mjs';

test('equality is positive; a reachable cutoff must not certify negative',()=>{
 assert.equal(boundParaphrase(.6).candidate,true);
 assert.equal(boundParaphrase(.5999999999999999).candidate,null);
 assert.equal(boundParaphrase(.5,{cutoff:.75}).candidate,null);
 assert.equal(boundParaphrase(.49,{cutoff:.75}).candidate,false);
 assert.equal(boundParaphrase(1).candidate,true);
 assert.equal(boundParaphrase(0).candidate,null);
});
test('all orders reduce swaps to the exact same input with no text alteration',()=>{
 for(const policy of ORDER_POLICIES) for(const [a,b] of [['x?','X!'],['  a','a '],['😀','Ａ'],['abc','xyz']])
  assert.deepEqual(canonicalPair(a,b,policy),canonicalPair(b,a,policy));
});
test('exhaustive score grid certifies only decisions preserved by every reverse score',()=>{
 for(const cutoff of [.01,.30,.50,.63,.99]) for(let i=0;i<=100;i++) {
  const first=i/100, {candidate,lower,upper}=boundParaphrase(first,{cutoff});
  for(let j=0;j<=100;j++){
   const mean=(first+j/100)/2;
   assert(mean>=lower&&mean<=upper);
   if(candidate!==null)assert.equal(candidate,mean>=cutoff);
  }
 }
});
test('the real entry point skips calls, handles identical inputs, and preserves unknown intervals',async()=>{
 let calls=[];
 const score=async(a,b)=>{calls.push([a,b]);return a==='a'?.92:.22};
 const r=await certifiedParaphrase('bbbb','a',score);
 assert.deepEqual(calls,[['a','bbbb']]);
 assert.equal(r.candidate,true);
 assert.equal(r.score,null);
 assert.equal(r.verifiedEvidence,false);
 calls=[];
 assert.deepEqual(await certifiedParaphrase('a','bbbb',score),r);
 assert.deepEqual(calls,[['a','bbbb']]);
 calls=[];
 assert.equal((await certifiedParaphrase('bbbb','bbbb',score)).passes,1);
 assert.equal(calls.length,1);
});
test('required reverse failures cannot become votes or certainties',async()=>{
 let n=0;
 await assert.rejects(()=>certifiedParaphrase('a','b',async()=>++n===1?.44:NaN),/probability/);
 assert.equal(n,2);
});
