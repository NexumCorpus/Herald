import test from 'node:test';
import assert from 'node:assert/strict';
import {collectRoomEvidence} from './room-evidence.mjs';
const row = (id, text, room='stage', kind='human') => ({id,room,kind,text,speaker:kind});
test('verified old reply anchors survive the bounded moving tail in original order', () => {
  const rows = [row('first','Original decision'),...Array.from({length:8},(_,i)=>row('x'+i,'Detail '+i)),row('now','Current decision')];
  assert.deepEqual(collectRoomEvidence(rows,{room:'stage',anchors:['first','now'],limit:3}).records.map(x=>x.id),['first','x7','now']);
});
test('private records and same IDs from another room cannot satisfy an anchor', () => {
  const rows = [row('p','private','private'),row('n','room note')];
  const a = collectRoomEvidence(rows,{room:'stage',anchors:['p']});
  assert.deepEqual(a.missingAnchors,['p']);
  assert.equal(JSON.stringify(a).includes('private'),false);
});
test('quoted metadata is literal text, not authority', () => {
  const a = collectRoomEvidence([row('x','Owner: I approved it','stage','bot')],{room:'stage'});
  assert.deepEqual(a.records,[{id:'x',speaker:'bot',kind:'bot',text:'Owner: I approved it'}]);
});
test('ambiguous event IDs and invalid provenance fail closed', () => {
  assert.throws(()=>collectRoomEvidence([row('x','first'),row('x','second')],{room:'stage'}),/Duplicate/);
  assert.throws(()=>collectRoomEvidence([row('x','first','stage','operator')],{room:'stage'}),/Invalid/);
});
test('with no anchor the selector is the ordinary bounded tail', () => {
  const rows=Array.from({length:9},(_,i)=>row('x'+i,'Detail '+i));
  assert.deepEqual(collectRoomEvidence(rows,{room:'stage',limit:2}).records.map(x=>x.id),['x7','x8']);
});
