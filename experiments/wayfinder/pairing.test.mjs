import test from 'node:test';import assert from 'node:assert/strict';
import {planPairing,verifyPairing} from './pairing.mjs';
const spec=(affordance,target)=>({glyphs:['aleph','bet','gimel','dalet'],affordance,target,tick:10});
test('one physical step changes the pairing; a pulse does not',()=>{
 const s=spec('rotate',[1,2]),p=planPairing(s);
 assert.ok(verifyPairing(s,p));assert.deepEqual(p.actions,[{op:'offset',steps:1}]);
 assert.deepEqual(p.after,[1,2]);
 for(const mode of ['global-light','fixed']){
  const g=spec(mode,[1,2]);assert.equal(planPairing(g).status,'withhold');
  assert.equal(verifyPairing(g,{status:'plan',tick:10,before:[0,1],after:[1,2],actions:[{op:'toggle'},{op:'toggle'}]}),false);
 }
});
test('a static face needs per-position addressing, not mere illumination',()=>{
 const s=spec('addressable-light',[0,2]),p=planPairing(s);
 assert.ok(verifyPairing(s,p));assert.deepEqual(p.actions,[{op:'select',indices:[0,2]}]);
 assert.equal(verifyPairing(spec('global-light',[0,2]),p),false);
 assert.equal(planPairing(spec('rotate',[0,2])).status,'withhold');
 assert.equal(planPairing(spec('addressable-light',[1,0])).reason,'same-pair');
});
test('exhaustively verify output across four affordances and 28 targets on an eight-symbol wheel',()=>{
 const glyphs=Array.from({length:8},(_,i)=>'glyph'+i);
 let n=0,valid=0;
 for(const affordance of ['rotate','addressable-light','global-light','fixed'])for(let a=0;a<8;a++)for(let b=a+1;b<8;b++){
  const s={glyphs,affordance,target:[a,b],tick:10};
  const expect=(a!==0||b!==1)&&(affordance==='addressable-light'||(affordance==='rotate'&&(b===a+1||(a===0&&b===7))));
  const p=planPairing(s);assert.equal(p.status==='plan',expect);
  if(expect){assert.ok(verifyPairing(s,p));valid++;}
  n++;
 }
 assert.equal(n,112);assert.equal(valid,34);
});
