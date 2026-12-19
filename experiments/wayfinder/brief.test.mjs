import test from 'node:test';
import assert from 'node:assert/strict';
import {wayfinderBrief} from './brief.mjs';
const a={id:1,role:'user',content:'For Larch light board, the source is west.'};
const b={id:2,role:'user',content:'For Larch light board, the source is now east.'};
const link=(a,b)=>({corrected:true,originalSource:{messageId:a.id,quote:a.content},source:{messageId:b.id,quote:b.content}});
const task={stream:'Larch',topic:'Larch light board',rehearsal:'We imagine a completely dark room.',question:'Propose a creative layout.'};
test('verified owner evidence and hypothetical quote remain different fields',()=>{
 const r=wayfinderBrief({...task,snapshot:{epoch:1,seq:2,history:[a,b],ownerMemories:[link(a,b)]}});
 assert.equal(r.scope.kind,'verified-owner-lineage');
 assert.deepEqual(r.scope.basis.map(x=>x.source),[1,2]);
 assert.equal(r.imagined.kind,'rehearsal-only'); assert.equal(r.task,task.question);
 assert.ok(!r.scope.basis.some(x=>x.quote.includes('imagine')));
});
test('wrong speaker cannot supply owner facts yet the creative task is unchanged',()=>{
 const r=wayfinderBrief({...task,snapshot:{epoch:1,seq:2,history:[a,{...b,role:'assistant'}],ownerMemories:[link(a,b)]}});
 assert.equal(r.scope.kind,'unresolved-owner-lineage');
 assert.equal(r.task,task.question);assert.ok(!('basis' in r.scope));
});
