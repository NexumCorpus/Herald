import assert from 'node:assert/strict';
import {collectRoomEvidence} from './room-evidence.mjs';

const originals = [
  'Use the cobalt tray for the microscope.',
  'I labeled the reference spool Wren.',
  'The photograph goes in packet seven, not the poster.',
  'Zola can open the archive Tuesday after noon.',
  'I put the spare gauge beneath the green mat.',
  'The yard map shows the east stair as the emergency exit.',
];
const chatter = [
  'The table is clear.', 'I can bring a notebook.', 'The clock stopped.',
  'The labels can wait.', 'We found the poster.', 'The window is open.',
  'Ready for the next topic.',
];
const cases = originals.map((text,i)=>[
  {id:'root',room:'workshop',speaker:'Speaker 1',kind:'human',text},
  ...chatter.map((text,n)=>({id:'turn-'+n,room:'workshop',speaker:n%2?'Agent B':'Agent A',kind:'bot',text})),
  {id:'root',room:'other-room',speaker:'Other participant',kind:'human',text:'Cross-room canary '+i},
]);
let tail=0, anchored=0, privateCrossings=0;
for(const rows of cases){
 const ordinary=collectRoomEvidence(rows,{room:'workshop'});
 const selected=collectRoomEvidence(rows,{room:'workshop',anchors:['root']});
 tail+=Number(ordinary.records.some(x=>x.id==='root'));
 anchored+=Number(selected.records.some(x=>x.id==='root'&&x.text===rows[0].text));
 privateCrossings+=Number(selected.records.some(x=>x.text.startsWith('Cross-room canary')));
 assert.equal(selected.records.length,6);
 assert.equal(selected.missingAnchors.length,0);
}
assert.deepEqual([tail,anchored,privateCrossings],[0,6,0]);
console.log(JSON.stringify({cases:cases.length,ordinaryTailRetainsExactAnchor:tail,explicitAnchorRetainsExactAnchor:anchored,crossRoomCanaryExposures:privateCrossings,modelCalls:0}));
