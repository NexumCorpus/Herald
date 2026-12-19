import test from 'node:test';import assert from 'node:assert/strict';import {correctionAtom as e,checkAtom as check} from './correction-atoms.mjs';
const packet=text=>({audience:'owner-backstage',text});
test('requires named time and explicit meridiem',()=>{
 assert.deepEqual(e(packet('The new start time is 4:15 p.m. Draft a message.')),{field:'start time',value:'4:15 p.m.'});
 assert.equal(e(packet('The new start time is 4:15. Draft a message.')),null);
});
test('requires one explicit place, no competing correction or uncertainty',()=>{
 assert.deepEqual(e(packet('The updated meeting location is Cedar Room. Draft a message.')),{field:'meeting location',value:'Cedar Room'});
 assert.equal(e(packet('The updated meeting location is Cedar Room or Pine Hall. Draft a message.')),null);
 assert.equal(e(packet('If the updated meeting location is Cedar Room, draft a message.')),null);
});
test('blocks stale or negated material facts and keeps other audiences unchanged',()=>{
 const f=e(packet('The updated meeting location is Cedar Room. Draft a message.'));
 for(const s of ['The meeting location is now Pine Hall.','The meeting location is not Cedar Room.','The meeting location changed from Pine Hall to Cedar Room.'])assert.equal(check(s,f),false);
 assert.equal(check('The meeting location is now Cedar Room.',f),true);
 for(const audience of ['public','guest-dm'])assert.equal(e({...packet('The updated meeting location is Cedar Room. Draft a message.'),audience}),null);
});
