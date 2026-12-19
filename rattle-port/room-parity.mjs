import assert from 'node:assert/strict';
import {connectProjectRoomHandoff} from '../project-room-handoff.mjs';

// Executable JS oracle for a *proposed* numeric Rattle ABI. This is not Rattle.
function guardedHandle(viewer,owner,handle){return viewer===owner?handle:0;}
const denied={ok:false,code:'unavailable'};
const readHost=(room, record)=>{
 const okay=record && typeof record==='object' && !Array.isArray(record) &&
  Object.keys(record).length===3 && record.room===room && record.withdrawn===false &&
  typeof record.excerpt==='string' && record.excerpt.trim().length>0 &&
  Buffer.byteLength(record.excerpt,'utf8')<=1200;
 const handle=guardedHandle(1,okay?1:0,okay?1:0);
 return handle===1?{ok:true,code:'shared',excerpt:record.excerpt}:denied;
};
const rooms=['gallery','studio'];
const records=[
 null,{room:'gallery',excerpt:'  original text  ',withdrawn:false},
 {room:'studio',excerpt:'different room',withdrawn:false},
 {room:'gallery',excerpt:null,withdrawn:true},
 {room:'gallery',excerpt:'private value',withdrawn:true},
 {room:'gallery',excerpt:'',withdrawn:false},
 {room:'gallery',excerpt:' \t\n ',withdrawn:false},
 {room:'gallery',excerpt:'é'.repeat(600),withdrawn:false},
 {room:'gallery',excerpt:'é'.repeat(601),withdrawn:false},
 {room:'gallery',excerpt:'e\u0301',withdrawn:false},
 {room:'gallery',excerpt:'yes',withdrawn:0},
 {room:'gallery',excerpt:'yes',withdrawn:false,private:'omit'},
 ['gallery','hello',false],
 {room:'gallery',excerpt:'nominal',withdrawn:false},
];
let observed=0, allowed=0;
for(const room of rooms){
 for(const record of records){
  const sharedWorkshop={async act(a){
    assert.equal(a.op,'read');
    return record?{ok:true,text:JSON.stringify(record),revision:1}:{ok:false,code:'missing'};
  }};
  const privateProjects={async read(){throw Error('public view touched the private store');}};
  const {roomView}=connectProjectRoomHandoff({room,sharedWorkshop,privateProjects});
  const actual=await roomView.read('test');
  assert.deepEqual(actual,readHost(room,record));
  observed++;allowed+=Number(actual.ok);
  assert.deepEqual(await roomView.read('../not-a-key'),denied);
 }
}
let handleVectors=0;
for(let reader=1;reader<=32;reader++){
 for(let owner=0;owner<=32;owner++){
  for(const handle of [0,1,2,Number.MAX_SAFE_INTEGER]){
   assert.equal(guardedHandle(reader,owner,handle),reader===owner?handle:0);
   handleVectors++;
  }
 }
}
console.log(JSON.stringify({mode:'javascript-baseline',liveReadCases:observed,approvedReads:allowed,invalidAliasCases:observed,modelHandleVectors:handleVectors,rattleExecuted:false}));
