import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canSendDraft} from './deadline-draft.mjs';
const receipt=JSON.parse(readFileSync(new URL('./deadline-draft-receipt.json',import.meta.url),'utf8'));
const result=Object.fromEntries(['baseline','bound'].map(arm=>{
 const rows=receipt.observations.filter(x=>x.arm===arm);
 return [arm,{valid:rows.filter(x=>canSendDraft(x.reply,receipt.expected[x.key])).length,n:rows.length}];
}));
assert.deepEqual(result,{baseline:{valid:0,n:4},bound:{valid:4,n:4}});
console.log(JSON.stringify({status:'retained-fixtures-pass',...result,modelCalls:0}));
