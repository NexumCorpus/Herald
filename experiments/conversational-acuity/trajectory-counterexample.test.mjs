import test from 'node:test';
import assert from 'node:assert/strict';

const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const advance = ([x,y,z]) => [y,x,z];
function run(start, gate, direction, inputs) {
  const history=[start];
  for (const u of inputs) {
    const x=history.at(-1), d=dot(gate,x);
    history.push(advance(x).map((v,i)=>v+direction[i]*d+u[i]));
  }
  return history;
}
const zeros=[[0,0,0],[0,0,0]];
test('a gate orthogonal to the endpoint can still change the endpoint',()=>{
  const start=[1,0,0], gate=[1,0,0];
  const base=run(start,gate,[0,0,0],zeros.slice(0,1));
  const edit=run(start,gate,[0,1,0],zeros.slice(0,1));
  assert.equal(dot(gate,base.at(-1)),0);
  assert.deepEqual(base.at(-1),[0,1,0]);
  assert.deepEqual(edit.at(-1),[0,2,0]);
});
test('a whole protected trajectory is invariant, not every new trajectory',()=>{
  const start=[1,0,0], gate=[0,0,1], direction=[0,1,0];
  const base=run(start,gate,[0,0,0],zeros);
  assert.ok(base.every(x=>dot(gate,x)===0));
  assert.deepEqual(run(start,gate,direction,zeros),base);
  const novel=[[0,0,1],[0,0,0]];
  assert.notDeepEqual(run(start,gate,direction,novel),run(start,gate,[0,0,0],novel));
});
