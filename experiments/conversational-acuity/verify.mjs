import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const {labels, prompts, logits} = read('./paired-native-logits.json');
const saved = read('./geometry-audit.json');
const receipt = read('./frozen-907-receipt.json');
const mean = xs => xs.reduce((a,b)=>a+b,0)/xs.length;
const eps = (a,b) => assert.ok(Math.abs(a-b)<1e-5, `${a} != ${b}`);
const argmax = row => row.indexOf(Math.max(...row));
assert.equal(labels.length,36);
const textLines = p => p.split('\n');
const output={};
for (const [arm,z] of Object.entries(logits)) {
  assert.equal(z.length,labels.length);
  assert.ok(z.every(x=>x.length===3 && x.every(Number.isFinite)));
  assert.deepEqual(z.map(argmax),logits.base.map(argmax));
  let correct=0, complete=0, signed=[], role=[], paraphrase=[], mixed=[];
  for (let i=0; i<labels.length; i+=4) {
    const y=labels.slice(i,i+4), p=prompts.slice(i,i+4).map(textLines);
    assert.equal(y[0],y[2]); assert.equal(y[1],y[3]); assert.notEqual(y[0],y[1]);
    for (const j of [0,2]) {
      assert.deepEqual(p[j].map((v,k)=>v===p[j+1][k]?null:k).filter(v=>v!==null),[2,3]);
      for(const k of [2,3]) assert.equal(p[j][k].split(': ')[1],p[j+1][k].split(': ')[1]);
      assert.notEqual(p[j][2].split(': ')[0],p[j+1][2].split(': ')[0]);
      assert.notEqual(p[j][3].split(': ')[0],p[j+1][3].split(': ')[0]);
    }
    const q=z.slice(i,i+4).map(argmax).map((a,j)=>a===y[j]);
    correct+=q.filter(Boolean).length; complete+=Number(q.every(Boolean));
    const f=z.slice(i,i+4).map(r=>r[y[0]]-r[y[1]]);
    const g0=(f[0]-f[1])/2, g1=(f[2]-f[3])/2;
    role.push(g0,g1); paraphrase.push(Math.abs(f[2]-f[0]),Math.abs(f[3]-f[1]));
    mixed.push(Math.abs(g1-g0)); signed.push(Math.min(f[0],-f[1],f[2],-f[3]));
  }
  const record={correct,complete,roleSeparation:mean(role),paraphraseDrift:mean(paraphrase),roleParaphraseInteraction:mean(mixed),weakestCorner:mean(signed)};
  assert.equal(receipt[arm].correct,correct); assert.equal(receipt[arm].all_four,complete);
  assert.equal(saved[arm].role_only_all_corners_correct,signed.filter(x=>x>0).length);
  eps(record.roleSeparation,saved[arm].mean_role_separation);
  eps(record.paraphraseDrift,saved[arm].mean_paraphrase_drift_abs);
  eps(record.roleParaphraseInteraction,saved[arm].mean_role_paraphrase_interaction_abs);
  eps(record.weakestCorner,saved[arm].mean_worst_corner_signed_margin);
  output[arm]=record;
}
const {summary}=read('./conversation-verdict.json');
assert.deepEqual(Object.values(summary).map(r=>r.checks),[[10,18],[15,18],[16,18]]);
console.log(JSON.stringify(output,null,2));
