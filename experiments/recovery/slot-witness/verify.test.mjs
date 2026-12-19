import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {witness} from './verify.mjs';
const rows=JSON.parse(readFileSync(new URL('./fixtures.json',import.meta.url),'utf8'));
test('every room fixture admits a complete nonoverlapping pair',()=>{
 for(const {id,spec:s} of rows)assert.ok(s.first.some(a=>s.second.some(b=>{
  const f=Array.from({length:s.firstLen},(_,k)=>a+k),g=Array.from({length:s.secondLen},(_,k)=>b+k);
  return (!s.ordered||f.at(-1)<b)&&![...f,...g].some(z=>s.closed.includes(z)||z>s.last)&&!f.some(z=>g.includes(z));
 })),id);
});
test('a trace reports the draft’s conflicting slot without returning a replacement pair',()=>{
 const r=witness(rows[0].spec,'PLAN: 2 6');
 assert.equal(r.code,'ROOM_CLOSED');assert.equal(r.ok,false);assert.match(r.hint,/MASK span includes slot 3/);
 assert.ok(!Object.hasOwn(r,'plan'));assert.ok(!Object.hasOwn(r,'suggestedStart'));
});
