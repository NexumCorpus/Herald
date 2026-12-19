import {randomUUID} from 'node:crypto';
import {createRecallHandoff} from '../recall-handoff.mjs';

const regex = /^[A-Za-z0-9_.:-]{1,96}$/;
const id = x => typeof x === 'string' && regex.test(x);
const seq = x => Number.isSafeInteger(x) && x >= 0;
const query = x => typeof x === 'string' && x.trim().length > 0 && x.length <= 600;
const map = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const protocols = new Map([
 ['reset',['stream','seq','history','ownerMemories','options']],
 ['snapshot',['stream','seq','history','ownerMemories','options']],
 ['gap',['stream','seq']],
 ['prepare',['stream','turn','query']],
 ['commit',['stream','turn','ticket','query']],
]);
const yes = (op,fields) => ({v:1,ok:true,op,...fields});
const no = (op,code) => ({v:1,ok:false,op,code});
const payload = e => ({sequence:e.seq,history:e.history,ownerMemories:e.ownerMemories,options:e.options});

/**
 * One serial, trusted ingestion stream; no I/O or model invocation.
 * Serialized tickets are scoped to this replay instance, not authentication tokens.
 * A failed/freshly superseded result never exposes previously selected evidence.
 */
export function createKernel() {
 const gate=createRecallHandoff();
 let stream, pending, observed=-1;
 const turns=new Set();
 function poison(n){gate.markGap(n);pending=undefined;if(seq(n))observed=Math.max(observed,n);}
 function dispatch(e){
  if(!map(e) || !Object.hasOwn(e,'v') || e.v!==1) return no(null,'INVALID_VERSION');
  const op=protocols.has(e.op) ? e.op : null;
  if(op===null) return no(null,'INVALID_OP');
  if(!id(e.stream)) return no(op,'INVALID_STREAM');
  if(stream!==undefined && stream!==e.stream) return no(op,'STREAM_MISMATCH');
  if(stream===undefined && op!=='reset') return no(op,'RESET_REQUIRED');
  const validFields=Object.keys(e).every(k=>k==='v'||k==='op'||protocols.get(op).includes(k));
  if(!validFields) {
   if(op==='snapshot'||op==='gap') poison(e.seq);
   return no(op,'UNEXPECTED_FIELD');
  }
  if(op==='reset'||op==='snapshot'||op==='gap'){
   if(!seq(e.seq)){
    if(op!=='reset') poison();
    return no(op,'INVALID_SEQUENCE');
   }
   const state=gate.stats();
   if(op==='gap'){
    if(e.seq<observed){poison();return no(op,'SEQUENCE_ROLLBACK');}
    poison(e.seq);
    return yes(op,{stream,seq:e.seq,status:'blocked'});
   }
   if(op==='reset'){
    if(state.ready) return no(op,'RESET_NOT_ALLOWED');
    if(e.seq<observed) return no(op,'SEQUENCE_ROLLBACK');
    // The initial stream identity is bound even if its first payload is invalid.
    stream=e.stream;
    try{gate.reset(payload(e));}catch{poison(e.seq);return no(op,'INVALID_SNAPSHOT');}
    pending=undefined;observed=e.seq;
    return yes(op,{stream,seq:e.seq,status:'ready'});
   }
   if(!state.ready){poison(e.seq);return no(op,'RESET_REQUIRED');}
   if(e.seq!==state.sequence+1){poison(e.seq);return no(op,'SEQUENCE_GAP');}
   try{gate.replace(payload(e));}catch{poison(e.seq);return no(op,'INVALID_SNAPSHOT');}
   observed=e.seq;
   return yes(op,{stream,seq:e.seq,status:'ready'});
  }
  if(!id(e.turn)){
   if(op==='commit' && pending && e.ticket===pending.ticket)pending=undefined;
   return no(op,'INVALID_TURN');
  }
  if(op==='prepare'){
   if(turns.has(e.turn))return no(op,'TURN_REUSED');
   if(turns.size>=100000)return no(op,'REPLAY_LIMIT');
   turns.add(e.turn);
   pending=undefined; // even a creative/unsupported pivot supersedes old pending work
   if(!query(e.query))return no(op,'INVALID_QUERY');
   if(!gate.stats().ready)return no(op,'SOURCE_GAP');
   try {
    const p=gate.prepare(e.query);
    if(p.status!=='ready')return yes(op,{stream,turn:e.turn,status:'abstain',reason:p.reason});
    const ticket='lv1:'+randomUUID();
    pending={turn:e.turn,ticket,query:e.query,internal:p.ticket};
    return yes(op,{stream,turn:e.turn,status:'pending',ticket,seq:gate.stats().sequence});
   } catch { poison();return no(op,'ROUTING_FAILED'); }
  }
  if(typeof e.ticket!=='string' || e.ticket.length>140) return no(op,'INVALID_TICKET');
  if(!gate.stats().ready)return no(op,'SOURCE_GAP');
  if(!pending || pending.ticket!==e.ticket)return no(op,'STALE_TICKET');
  const p=pending;pending=undefined;
  if(p.turn!==e.turn)return no(op,'TURN_CHANGED');
  if(Object.hasOwn(e,'query') && e.query!==p.query)return no(op,'QUERY_CHANGED');
  try{
   const r=gate.commit(p.internal,p.query);
   if(r.status!=='verified')return yes(op,{stream,turn:e.turn,status:'abstain',reason:r.reason,seq:gate.stats().sequence});
   return yes(op,{stream,turn:e.turn,seq:gate.stats().sequence,status:'verified',intent:r.intent,records:r.records});
  }catch{poison();return no(op,'ROUTING_FAILED');}
 }
 return Object.freeze({dispatch});
}
