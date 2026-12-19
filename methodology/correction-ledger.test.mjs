import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyLedger,applyCorrection,correctionAnswer} from './correction-ledger.mjs';
const make=(seq,text)=>({id:'turn-'+seq,thread:'room-A',seq,role:'user',text});
const put=(t,field,value,previous=null)=>({thread:t.thread,source:t.id,field,value,previous,kind:'set',span:[t.text.indexOf(value),t.text.indexOf(value)+value.length]});
test('changing one field preserves an independent field and the former state',()=>{
 const a=make(1,'The date is June 9.'), b=make(2,'The venue is Arbor.'), c=make(3,'Correction: June 19.');
 const s1=applyCorrection(emptyLedger('room-A'),put(a,'date','June 9'),a).state;
 const s2=applyCorrection(s1,put(b,'venue','Arbor'),b).state;
 const s3=applyCorrection(s2,put(c,'date','June 19',a.id),c).state;
 assert.equal(correctionAnswer(s2,'date').value,'June 9');
 assert.deepEqual(correctionAnswer(s3,'date'),{action:'use-literal',field:'date',value:'June 19',source:c.id});
 assert.equal(correctionAnswer(s3,'venue').value,'Arbor');
});
test('missing information stays missing and the relay cannot invent an answer',()=>{
 let s=emptyLedger('room-A'); const a=make(1,'Receipt is missing.');
 const e={thread:a.thread,source:a.id,field:'date',value:null,previous:null,kind:'unknown',span:[11,18]};
 s=applyCorrection(s,e,a).state;
 assert.deepEqual(correctionAnswer(s,'date'),{action:'ask-for-field',field:'date'});
});
test('foreign, replayed, invented and stale claims do not replace facts',()=>{
 const a=make(1,'June 9'),b=make(2,'June 19'),s=applyCorrection(emptyLedger('room-A'),put(a,'date','June 9'),a).state;
 const e=put(b,'date','June 19',a.id);
 for(const [candidate,turn,reason] of [
  [{...e,thread:'room-B'},b,'thread'],[e,{...b,role:'assistant'},'source'],[e,{...b,seq:1},'sequence'],
  [{...e,value:'June 21'},b,'evidence'],[{...e,span:[0,1000]},b,'evidence'],[{...e,previous:null},b,'predecessor'],
 ])assert.deepEqual(applyCorrection(s,candidate,turn),{ok:false,reason});
 assert.equal(correctionAnswer(s,'date').value,'June 9');
});
test('offsets count UTF-16 units, not Unicode characters or bytes',()=>{
 const t=make(1,'🌒 amber'),e=put(t,'signal','amber');
 assert.deepEqual(e.span,[3,8]);
 assert.equal(applyCorrection(emptyLedger(t.thread),e,t).ok,true);
});
