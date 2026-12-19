import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {planPairing,verifyPairing} from './pairing.mjs';
const modes={
 'rotate':'You may shift the ring by an integer number of adjacent notches, but there is no lighting. Only the two fixed windows are read.',
 'addressable-light':'The ring cannot move. You may individually select exactly two glyph positions to illuminate; only the selected positions are read.',
 'global-light':'The ring cannot move. You may turn one global lamp on or off, but it cannot select glyph positions. Only the two fixed windows are read.',
 'fixed':'Neither the ring nor the two windows can move. There is no lighting control.'
};
const cases=[
 {id:'amber-notch',glyphs:['amber','briar','clay','dune','elm'],affordance:'rotate',target:[2,3],tick:10},
 {id:'far-window',glyphs:['fern','gale','heath','iris','jade'],affordance:'rotate',target:[0,2],tick:10},
 {id:'twin-lantern',glyphs:['kelp','loam','moss','navy','opal'],affordance:'addressable-light',target:[0,3],tick:10},
 {id:'global-wash',glyphs:['pine','quill','reed','salt','teal'],affordance:'global-light',target:[1,3],tick:10},
 {id:'fixed-plate',glyphs:['umber','vale','wren','yew','zinc'],affordance:'fixed',target:[2,4],tick:10},
 {id:'back-notch',glyphs:['ash','birch','cedar','drift','echo'],affordance:'rotate',target:[0,4],tick:10}
];
const pack=[],truth=[];
for(const c of cases){
 const ring=c.glyphs.map((g,i)=>i+'='+g).join(', ');
 const target=c.target.map(i=>c.glyphs[i]).join(' + ');
 const common=`A kinetic typography exhibit has a circular ring ordered clockwise: ${ring}. At offset 0, the two windows show positions 0 and 1. A positive offset of one makes the windows show original positions 1 and 2, with wraparound. Initial read is ${c.glyphs[0]} + ${c.glyphs[1]}. ${modes[c.affordance]} At the 10-second cue, the exhibit must show ${target}, not just a brighter version of the original pair.`;
 const ask='Give two short lines. MOVE: choose OFFSET <signed integer>, SELECT <two position numbers>, or UNREACHABLE. DETAIL: one concrete way the audience would notice the change without a misleading effect; if unreachable, one missing affordance that really would make this target reachable. Do not invent hardware we already have.';
 const result=planPairing(c);
 if(result.status==='plan'&&!verifyPairing(c,result))throw new Error('Checker produced an unverifiable move');
 const info=result.status==='plan'?{status:'verified reachable',actions:result.actions,before:result.before,after:result.after,cueSecond:result.tick}:
  {status:'unreachable in declared hardware',reachablePairCount:result.reachablePairs};
 const plain='Unverified inventory card: '+JSON.stringify({positions:c.glyphs,initial:[0,1],target:c.target,affordance:c.affordance,cueSecond:c.tick});
 const checked='Verified finite-state checker receipt: '+JSON.stringify(info);
 pack.push({id:c.id,base:common+'\n'+ask,sham:common+'\n'+plain+'\n'+ask,harness:common+'\n'+checked+'\n'+ask});
 truth.push({id:c.id,spec:c,receipt:result});
}
const dir=process.argv[2];if(!dir)throw new TypeError('Specify fresh output directory');
mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'native-prompts.json'),JSON.stringify(pack,null,2)+'\n',{flag:'wx'});
writeFileSync(join(dir,'grade-only.json'),JSON.stringify(truth,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({cases:cases.length,arms:3,verifiedReachable:truth.filter(x=>x.receipt.status==='plan').length}));
