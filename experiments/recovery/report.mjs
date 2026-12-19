import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyAnswer} from './verify.mjs';

const read=n=>JSON.parse(readFileSync(new URL(n,import.meta.url),'utf8'));
const lines=n=>readFileSync(new URL(n,import.meta.url),'utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x));
const fixtures=read('./fixtures.json');
const cases=new Map(fixtures.map(f=>[f.id,f.spec]));
const drafts=lines('./drafts.jsonl');
const rows=lines('./native-blind.jsonl');
const key=read('./native-key.json');
assert.equal(rows.length,2*fixtures.length);assert.equal(drafts.length,fixtures.length);
const dry=new Map(drafts.map(r=>[r.id,r]));
const counts={};
const pairOutcomes=[];
for(const [id,spec] of cases){
 const trial=rows.filter(r=>r.id===id),draft=dry.get(id);
 assert.equal(trial.length,2);assert.ok(draft);
 assert.equal(new Set(trial.map(r=>r.shared_history_sha256)).size,1);
 const first=verifyAnswer(spec,draft.answer).ok;
 const cell={id,kind:spec.kind,possible:spec.possible,initial:first};
 for(const r of trial){
  assert.equal(r.draft_sha256,draft.draft_sha256);assert.equal(r.cap,draft.cap);
  assert.equal(r.dataset_sha256,draft.dataset_sha256);
  const end=verifyAnswer(spec,r.answer).ok;
  const arm=key[id][r.alias];
  assert.ok(typeof arm==='string'&&!Object.hasOwn(cell,arm));
  cell[arm]=end;
  counts[arm]??={n:0,before:0,after:0,wrongToRight:0,rightToWrong:0,constructiveRepairs:0,validDeadEndRepairs:0,truncated:0,maxInput:0};
  const s=counts[arm];
  s.n++;s.before+=Number(first);s.after+=Number(end);s.wrongToRight+=Number(!first&&end);
  s.rightToWrong+=Number(first&&!end);s.constructiveRepairs+=Number(!first&&end&&spec.possible);
  s.validDeadEndRepairs+=Number(!first&&end&&!spec.possible);
  s.truncated+=Number(r.stop==='limit');s.maxInput=Math.max(s.maxInput,r.prompt_tokens);
 }
 pairOutcomes.push(cell);
}
console.log(JSON.stringify({counts,pairOutcomes},null,2));
