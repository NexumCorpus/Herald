import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyAnswer} from './verify.mjs';

const cases=JSON.parse(readFileSync(new URL('./fixtures.json',import.meta.url),'utf8'));
const caseBy=id=>cases.find(x=>x.id===id).spec;
const score=(id,a)=>verifyAnswer(caseBy(id),'PLAN: '+a);
test('one false dead end, one contradictory route and one valid authored route',()=>{
 assert.equal(score('folio','NONE').code,'FALSE_DEAD_END');
 assert.equal(score('folio','A B D F').code,'REQUIRED_WAYPOINT');
 assert.equal(score('folio','A C D F').ok,true);
 assert.equal(score('glass','NONE').ok,true);
});
test('full occupied spans are checked, not only the starting slots',()=>{
 assert.equal(score('index','2 5').code,'ROOM_CLOSED');
 assert.equal(score('index','1 5').ok,true);
 assert.equal(score('matinee','4 4').code,'OVERLAP');
 assert.equal(score('silence','NONE').ok,true);
});
test('the wheel distinguishes a physical window change from global light',()=>{
 assert.equal(score('notches','OFFSET 2').ok,true);
 assert.equal(score('inner-turn','OFFSET -1').ok,true);
 assert.equal(score('two-taps','SELECT 4 1').ok,true);
 assert.equal(score('wash','OFFSET 1').code,'IMPOSSIBLE_PLAN');
});
test('independent fixture reachability check does not consume the modeled possible flag',()=>{
 for(const {id,spec:s} of cases){
  let reachable=false;
  if(s.kind==='route'){
   function paths(prefix){
    if(prefix.length===s.steps+1)return prefix.at(-1)===s.end&&prefix.includes(s.require);
    return s.edges.some(([a,b])=>a===prefix.at(-1)&&!prefix.includes(b)&&paths([...prefix,b]));
   }
   reachable=paths([s.start]);
  }else if(s.kind==='room'){
   reachable=s.first.some(a=>s.second.some(b=>{
    const first=Array.from({length:s.firstLen},(_,k)=>a+k),second=Array.from({length:s.secondLen},(_,k)=>b+k);
    return (!s.ordered||Math.max(...first)<b)&&![...first,...second].some(n=>n>s.last||s.closed.includes(n))&&
     !first.some(n=>second.includes(n));
   }));
  }else{
   const [a,b]=s.target;
   reachable=s.mode==='SELECT'||(s.mode==='ROTATE'&&([1,s.size-1].includes(Math.abs(a-b))));
  }
  assert.equal(reachable,s.possible,id);
 }
});
