import test from 'node:test';
import assert from 'node:assert/strict';
import {createKernel} from './kernel.mjs';
const row=(id,content,role='user')=>({id,content,role});
const link=(a,b)=>({corrected:true,originalSource:{messageId:a.id,quote:a.content},source:{messageId:b.id,quote:b.content}});
const a=row(1,'North Aster dock reopening: Monday.');
const b=row(2,'North Aster dock reopening: Thursday.');
const c=row(3,'South Aster dock reopening: Saturday.');
const d=row(4,'South Aster dock reopening: Thursday.');
const q='What is current for Aster dock reopening?';
const args=(op,rest={})=>({v:1,op,stream:'owner-A',...rest});
const data=(op,seq,history=[a,b],ownerMemories=[link(a,b)])=>args(op,{seq,history,ownerMemories});
const prep=(turn='u1',query=q)=>args('prepare',{turn,query});
const commit=(ticket,turn='u1',extra={})=>args('commit',{turn,ticket,...extra});
function start(){const k=createKernel(); assert.equal(k.dispatch(data('reset',10)).status,'ready');return k;}
test('JSON round trip, sequential unrelated insert retains exact output, one use',()=>{
 const k=start(); const p=k.dispatch(prep());assert.equal(p.status,'pending');assert.equal('records' in p,false);
 const unrelated=row(8,'User chose walnut for the wardrobe.');
 assert.equal(k.dispatch(data('snapshot',11,[a,b,unrelated])).status,'ready');
 const r=k.dispatch(JSON.parse(JSON.stringify(commit(p.ticket))));
 assert.equal(r.status,'verified');assert.equal(r.seq,11);assert.equal(r.records.length,1);assert.equal(r.records[0].quote,b.content);
 assert.equal(k.dispatch(commit(p.ticket)).code,'STALE_TICKET');
 assert.equal(k.dispatch(prep()).code,'TURN_REUSED');
});
test('new equally matching branch defeats unchanged quote',()=>{
 const k=start();const p=k.dispatch(prep());
 k.dispatch(data('snapshot',11,[a,b,c,d],[link(a,b),link(c,d)]));
 const r=k.dispatch(commit(p.ticket));assert.equal(r.status,'abstain');assert.equal(r.reason,'ambiguous-topic');assert.equal('records' in r,false);
});
test('missing sequence and explicit gap fail closed until complete reset',()=>{
 const k=start();const p=k.dispatch(prep());
 assert.equal(k.dispatch(data('snapshot',12)).code,'SEQUENCE_GAP');
 assert.equal(k.dispatch(commit(p.ticket)).code,'SOURCE_GAP');
 assert.equal(k.dispatch(data('reset',11)).code,'SEQUENCE_ROLLBACK');
 assert.equal(k.dispatch(data('reset',12)).status,'ready');
 assert.equal(k.dispatch(commit(p.ticket)).code,'STALE_TICKET');
 assert.equal(k.dispatch(args('gap',{seq:15})).status,'blocked');
 assert.equal(k.dispatch(data('snapshot',16)).code,'RESET_REQUIRED');
 assert.equal(k.dispatch(data('reset',15)).code,'SEQUENCE_ROLLBACK');
});
test('wrong stream/turn/query cannot borrow proof, arbitrary pivots supersede',()=>{
 const k=start();const p=k.dispatch(prep());
 assert.equal(k.dispatch({...commit(p.ticket),stream:'owner-B'}).code,'STREAM_MISMATCH');
 assert.equal(k.dispatch(commit(p.ticket,'u2')).code,'TURN_CHANGED');
 const q2=k.dispatch(prep('query2'));
 assert.equal(k.dispatch(commit(q2.ticket,'query2',{query:'Invent a scene.'})).code,'QUERY_CHANGED');
 assert.equal(k.dispatch(commit(p.ticket)).code,'STALE_TICKET');
 const p2=k.dispatch(prep('u3'));
 assert.equal(k.dispatch(prep('u4','Invent a scene made of copper.')).status,'abstain');
 assert.equal(k.dispatch(commit(p2.ticket,'u3')).code,'STALE_TICKET');
});
test('strict protocol blocks malformed snapshots and never exposes raw input',()=>{
 const k=start(); assert.deepEqual(k.dispatch({v:99,op:'reset'}),{v:1,ok:false,op:null,code:'INVALID_VERSION'});
 const p=k.dispatch(prep());
 assert.equal(k.dispatch({...data('snapshot',11),ignored:42}).code,'UNEXPECTED_FIELD');
 assert.equal(k.dispatch(commit(p.ticket)).code,'SOURCE_GAP');
 assert.equal(k.dispatch(data('reset',11)).status,'ready');
 assert.equal(k.dispatch({...data('snapshot',12),history:null}).code,'INVALID_SNAPSHOT');
 assert.equal(k.dispatch(prep('u5')).code,'SOURCE_GAP');
});

test('foreign replay ticket never authorizes even where stream revision and text coincide',()=>{
 const left=start(), right=createKernel();
 const a2=row(10,a.content),b2=row(11,b.content);
 right.dispatch(data('reset',10,[a2,b2],[link(a2,b2)]));
 const l=left.dispatch(prep()),r=right.dispatch(prep());
 assert.notEqual(l.ticket,r.ticket);
 assert.equal(right.dispatch(commit(l.ticket)).code,'STALE_TICKET');
 assert.equal(right.dispatch(commit(r.ticket)).records[0].messageId,11);
 assert.equal(left.dispatch(commit(l.ticket)).records[0].messageId,2);
});
test('a late report of an earlier gap still invalidates a current receipt',()=>{
 const k=start(); const p=k.dispatch(prep());
 assert.equal(k.dispatch(data('snapshot',11)).status,'ready');
 assert.equal(k.dispatch(args('gap',{seq:10})).code,'SEQUENCE_ROLLBACK');
 assert.equal(k.dispatch(commit(p.ticket)).code,'SOURCE_GAP');
 assert.equal(k.dispatch(data('reset',11)).status,'ready');
});
