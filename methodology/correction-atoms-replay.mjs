import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkAtom} from './correction-atoms.mjs';
const data=JSON.parse(readFileSync(new URL('./correction-atoms-receipt.json',import.meta.url),'utf8'));
const report={};
for(const arm of ['baseline','bound']){
 const rows=data.observations.filter(row=>row.arm===arm);
 report[arm]={checked:rows.length,passed:rows.filter(row=>checkAtom(row.reply,data.expected[row.key])).length};
}
assert.deepEqual(report,{baseline:{checked:4,passed:0},bound:{checked:4,passed:4}});
console.log(JSON.stringify({modelCalls:0,...report}));
