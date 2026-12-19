import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyCorrection,correctionAnswer,emptyLedger} from './correction-ledger.mjs';
const fixture=JSON.parse(readFileSync(new URL('./correction-ledger-parity.json',import.meta.url),'utf8'));
let state=emptyLedger(fixture.thread);
for(const step of fixture.steps){
 const out=applyCorrection(state,step.event,step.turn);
 if(step.reject){assert.deepEqual(out,{ok:false,reason:step.reject});continue;}
 assert.equal(out.ok,true);
 state=out.state;
 assert.deepEqual(correctionAnswer(state,step.event.field),step.expected);
}
for(const [field,expected] of Object.entries(fixture.final))assert.deepEqual(correctionAnswer(state,field),expected);
console.log(JSON.stringify({schema:fixture.schema,steps:fixture.steps.length,finalFields:Object.keys(fixture.final).length,status:'passed'}));
