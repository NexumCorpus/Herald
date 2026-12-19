import test from 'node:test';
import assert from 'node:assert/strict';
import {collectSpeakerRecall as recall, resolveVerbatimRoomRecall as resolve} from './room-speaker-recall.mjs';

const row=(id,authorId,speaker,text,room='stage',kind='human')=>({id,authorId,speaker,text,room,kind});
const req=(currentAuthorId='u1',currentSpeaker='Ren',options={})=>({room:'stage',currentAuthorId,currentSpeaker,topic:'canopy',...options});
const rec=(rows,options=req())=>recall(rows,options).firstPersonRecall.exactRecords;

test('two identical labels resolve to different original authored words',()=>{
 const rows=[row('r1','u1','Ren','Choose copper for the canopy.'),row('r2','u2','Ren','Choose ash for the canopy.')];
 assert.deepEqual(rec(rows),[{id:'r1',author:'Ren',exactText:'Choose copper for the canopy.'}]);
 assert.deepEqual(rec(rows,req('u2')),[{id:'r2',author:'Ren',exactText:'Choose ash for the canopy.'}]);
});
test('rename does not erase authorship, quoted speaker text does not bestow it',()=>{
 const rows=[
  row('r1','u1','Former nickname','Keep the canopy outside.'),
  row('r2','u2','Ren','Ren: the canopy is now inside.'),
  row('r3','u3','Other','Quoted Ren as saying the canopy is beige.'),
 ];
 assert.deepEqual(rec(rows),[{id:'r1',author:'Ren',exactText:'Keep the canopy outside.'}]);
});
test('same author in another room, assistant output and same-label records do not fill a missing result',()=>{
 const rows=[
  row('r1','u1','Ren','A private canopy detail.','other'),
  row('r1','u2','Ren','Canopy under cover.'),
  row('r2','u1','Ren','Canopy should move.','stage','assistant'),
 ];
 const r=recall(rows,req());
 assert.equal(r.authenticatedCurrentSpeaker,'Ren');
 assert.deepEqual(r.firstPersonRecall.exactRecords,[]);
 assert.equal(JSON.stringify(r).includes('private'),false);
});
test('bounds chronological windows without swapping original and newest',()=>{
 const rows=[row('r1','u1','Ren','Canopy in copper.'),row('r2','u1','Ren','Canopy in green.'),row('r3','u1','Ren','Canopy in ash.')];
 assert.equal(rec(rows,req('u1','Ren',{limit:1}))[0].id,'r1');
 const r=recall(rows,req('u1','Ren',{limit:2,window:'last'}));
 assert.deepEqual(r.firstPersonRecall.exactRecords.map(x=>x.id),['r2','r3']);
 assert.equal(r.firstPersonRecall.omittedMatchingRecords,1);
});
test('whole-word phrase matches normalize for lookup but never rewrite exact bytes',()=>{
 const rows=[row('r1','u1','Ren','canopying.'),row('r2','u1','Ren','  CANOPY–frame: copper.  '),row('r3','u1','Ren','Canopy plank and frame.')];
 assert.deepEqual(rec(rows,req('u1','Ren',{topic:'canopy frame'})),[{id:'r2',author:'Ren',exactText:'  CANOPY–frame: copper.  '}]);
});
test('missing trusted identity, duplicate receipt IDs and whitespace topics fail closed',()=>{
 const one=row('r1','u1','Ren','Canopy in copper.');
 assert.throws(()=>recall([one],req('')),/Invalid speaker recall request/);
 assert.throws(()=>recall([one,{...one,authorId:'u2'}],req()),/Duplicate/);
 assert.throws(()=>recall([one],req('u1','Ren',{topic:'[]'})),/Invalid recall topic/);
});

test('differential sweep: randomized order, alias collisions, other rooms and exact bytes',()=>{
 let x=0x3735b;
 const n=m=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)%m;};
 for(let i=0;i<2400;i++){
  const rows=Array.from({length:1+n(50)},(_,j)=>row('r'+j,'u'+n(6),'Ren '+n(2),
   n(3)?'  CANOPY detail '+j+'  ':'Canopying '+j, n(4)?'stage':'other',n(7)?'bot':'assistant'));
  const author='u'+n(6),limit=1+n(8),last=Boolean(n(2));
  const expected=rows.filter(r=>r.room==='stage' && r.authorId===author && r.kind==='bot' && r.text.startsWith('  CANOPY '));
  const chosen=(last?expected.slice(-limit):expected.slice(0,limit)).map(r=>({id:r.id,author:'Ren',exactText:r.text}));
  const got=recall(rows,req(author,'Ren',{limit,window:last?'last':'first'})).firstPersonRecall;
  assert.deepEqual(got.exactRecords,chosen);
  assert.equal(got.omittedMatchingRecords,Math.max(0,expected.length-limit));
 }
});

test('direct verbatim route returns only the stable speaker and never falls back to a model',()=>{
 const rows=[
  row('r1','u1','Sable','For the spool, pull every turn tight.'),
  row('r2','u2','Sable','For the spool, leave one turn loose before cutting.'),
  row('r3','u3','Ember','Sable said: For the spool, pull every turn tight.'),
  row('r4','u4','Reed','A private spool note.','other'),
 ];
 const scope=req('u2','Sable',{topic:'spool'});
 assert.deepEqual(resolve(rows,scope),{status:'found',source:{id:'r2',author:'Sable',exactText:rows[1].text}});
 assert.deepEqual(resolve(rows,req('u4','Reed',{topic:'spool'})),{status:'missing',source:null});
});
test('direct verbatim lookup declines unspecified multiple matches and respects explicit chronology',()=>{
 const rows=[row('r1','u1','Before','Canopy copper.'),row('r2','u1','After','Correction: canopy ash.')];
 assert.deepEqual(resolve(rows,req()),{status:'ambiguous',source:null});
 assert.equal(resolve(rows,{...req(),selection:'original'}).source.exactText,'Canopy copper.');
 assert.equal(resolve(rows,{...req(),selection:'latest'}).source.exactText,'Correction: canopy ash.');
 assert.throws(()=>resolve(rows,{...req(),selection:'model-guess'}),/Invalid verbatim selection/);
});
