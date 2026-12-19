import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {runProgram} from './replay.mjs';
import {binaryHistories} from './worlds.mjs';

const cli=fileURLToPath(new URL('./cli.mjs',import.meta.url));
const run=(...args)=>execFileSync(process.execPath,[cli,...args],{encoding:'utf8'});
const codes={ambiguity:'ambiguous-topic',gap:'SOURCE_GAP',resetRequired:'RESET_REQUIRED'};

test('fresh processes independently reproduce the pinned receipt',()=>{
 const one=run('checkpoint'),two=run('checkpoint');
 assert.equal(one,two);
 const p=JSON.parse(one);
 assert.equal(p.histories,568); assert.equal(p.operations,5896); assert.equal(p.modelCalls,0);
 assert.equal(p.ok,true);
 assert.equal(JSON.parse(run('verify')).matchedCheckpoint,true);
});

test('a synthetic false expected source is detected by replay, not trusted',()=>{
 const p=JSON.parse(run('fixture','seed'));
 p.cases[0].steps.at(-1).expect.ids=[90001];
 const r=runProgram(p);
 assert.equal(r.ok,false);assert.equal(r.failed,1);assert.deepEqual(r.trace[0].steps.at(-1).outcome.ids,[2]);
});

test('program cannot smuggle raw tickets or a non-verified commit expectation',()=>{
 const p=JSON.parse(run('fixture','seed'));
 const final=p.cases[0].steps.at(-1);
 final.packet.ticket='claimed-in-transcript';
 assert.throws(()=>runProgram(p),/ticket reference/);
 delete final.packet.ticket;
 delete final.expect.quotes;
 assert.throws(()=>runProgram(p),/exact source/);
});

test('independent parity oracle agrees on every terminal, not just aggregates',()=>{
 for (const gapMode of [false,true]){
  const r=runProgram(binaryHistories(codes,{depth:5,gapMode}));
  for(const c of r.trace){
   const bits=c.id.split('-')[1];
   const terminal=c.steps.at(-1).outcome;
   const gap=gapMode&&bits[2]==='1';
   const even=([...bits].reduce((n,b)=>n+(b==='1'),0)%2)===0;
   const wanted=gap?{ok:false,code:'SOURCE_GAP'}:even?{ok:true,ids:[2]}:{ok:false,code:'ambiguous-topic'};
   for (const [k,v] of Object.entries(wanted))assert.deepEqual(terminal[k],v,c.id);
  }
 }
});

test('the checkpoint bundles no ability to execute a program supplied command',()=>{
 const p=JSON.parse(run('fixture','seed'));
 p.cases[0].steps[0].packet.op='exec';
 assert.throws(()=>runProgram(p),/Invalid step/);
 assert.notEqual(spawnSync(process.execPath,[cli,'unsupported-operation']).status,0);
});
