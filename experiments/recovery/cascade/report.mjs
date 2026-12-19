import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyAnswer} from '../slot-witness/verify.mjs';
const read=n=>JSON.parse(readFileSync(new URL(n,import.meta.url),'utf8'));
const rows=readFileSync(new URL('./native-blind.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x));
const key=read('./native-key.json'),truth=read('./truth.json'),scores=[];
assert.equal(rows.length,truth.length*2);
for(const f of truth){
 const answers=rows.filter(r=>r.id===f.id),r={id:f.id,kind:f.kind};
 assert.equal(answers.length,2);assert.equal(verifyAnswer(f.spec,f.existing).ok,false);
 for(const a of answers){
  const arm=key[f.id][a.alias];
  assert.ok(['base','harness'].includes(arm)&&!(arm in r));
  assert.equal(a.cap,110);
  const grade=verifyAnswer(f.spec,a.answer);
  r[arm]={valid:grade.ok,code:grade.code};
 }
 scores.push(r);
}
const fresh=scores.filter(x=>x.kind==='authored-invalid-draft');
console.log(JSON.stringify({fresh:{n:fresh.length,neutral:fresh.filter(x=>x.base.valid).length,
 witness:fresh.filter(x=>x.harness.valid).length},reused:scores.filter(x=>x.kind==='reused-native-residual'),scores},null,2));
