import {createKernel} from './kernel.mjs';

const key=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,96}$/.test(s);
const ordinal=n=>Number.isSafeInteger(n)&&n>=0;
const res=(ok,code)=>Object.freeze({ok,code});
const own=(x,k)=>Object.hasOwn(x,k);
const exact=(x,fields)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>fields.includes(k));
const record=(r)=>exact(r,['id','role','content'])&&Number.isSafeInteger(r.id)&&r.id>0&&['user','assistant'].includes(r.role)&&
 typeof r.content==='string'&&r.content.length>0&&r.content.length<=64000;
const link=(r)=>exact(r,['corrected','originalSource','source'])&&r.corrected===true&&[r.originalSource,r.source].every(s=>
 exact(s,['messageId','quote'])&&Number.isSafeInteger(s.messageId)&&s.messageId>0&&typeof s.quote==='string'&&s.quote.length<=64000);
const MAX_ROWS=4096;
function validArrays(h,m){
 return Array.isArray(h)&&Array.isArray(m)&&h.length<=MAX_ROWS&&m.length<=MAX_ROWS&&h.every(record)&&m.every(link)&&
  new Set(h.map(x=>x.id)).size===h.length;
}
function snapshotCopy(h,m){
 const source=s=>({messageId:s.messageId,quote:s.quote});
 return {h:h.map(r=>({id:r.id,role:r.role,content:r.content})),
  m:m.map(r=>({corrected:true,originalSource:source(r.originalSource),source:source(r.source)}))};
}

/**
 * Demonstration adapter for one caller-authorized event source and a local
 * sink. Its recovery handle belongs to the independently authorized snapshot
 * reader, not to a planner, transport event, or source text.
 */
export function createOrderedRecallIngress({stream, initial}){
 if(!key(stream)||!ordinal(initial?.epoch)||!ordinal(initial?.seq)||!validArrays(initial.history,initial.ownerMemories))
  throw new TypeError('An authorized complete initial snapshot is required');
 const kernel=createKernel(), sink=[];
 let {h,m}=snapshotCopy(initial.history,initial.ownerMemories);
 let epoch=initial.epoch, observed=initial.seq, sequence=initial.seq, blocked=false;
 function dispatch(op,fields){return kernel.dispatch({v:1,op,stream,...fields});}
 const first=dispatch('reset',{seq:sequence,history:h,ownerMemories:m});
 if(!first.ok)throw new TypeError('Initial snapshot was not accepted');
 function poison(n){
  if(ordinal(n))observed=Math.max(observed,n);
  dispatch('gap',{seq:observed});blocked=true;
 }
 function ingest(event){
  if(!event||typeof event!=='object'||Array.isArray(event)||event.stream!==stream)
   return res(false,'WRONG_STREAM_OR_FORMAT');
  if(ordinal(event.epoch)&&event.epoch<epoch)return res(false,'WRONG_EPOCH');
  if(event.v!==1||event.epoch!==epoch){poison();return res(false,'INVALID_EVENT_EPOCH_OR_VERSION');}
  if(blocked){poison(event.seq);return res(false,'RECOVERY_REQUIRED');}
  if(sequence===Number.MAX_SAFE_INTEGER){poison();return res(false,'NEW_STREAM_REQUIRED');}
  if(!ordinal(event.seq)||event.seq!==sequence+1){
   poison(event.seq);
   return res(false,'MISSING_OR_REORDERED_EVENT');
  }
  if(Object.keys(event).some(k=>!['v','stream','epoch','seq','row','correction'].includes(k))||!record(event.row)||
   h.some(x=>x.id===event.row.id)||h.length>=MAX_ROWS||
   (own(event,'correction')&&(!link(event.correction)||event.row.role!=='user'||
    event.correction.source.messageId!==event.row.id||event.correction.source.quote!==event.row.content))){
    poison(event.seq);return res(false,'INVALID_EVENT');
   }
  const next=snapshotCopy([...h,event.row],own(event,'correction')?[...m,event.correction]:m);
  const result=dispatch('snapshot',{seq:event.seq,history:next.h,ownerMemories:next.m});
  if(!result.ok){poison(event.seq);return res(false,'INVALID_EVENT');}
  h=next.h;m=next.m;sequence=event.seq;observed=sequence;
  return res(true,'APPLIED');
 }
 function recover(snapshot){
  if(!blocked||!ordinal(snapshot?.epoch)||snapshot.epoch<=epoch||
   !ordinal(snapshot.seq)||snapshot.seq<observed||!validArrays(snapshot.history,snapshot.ownerMemories))
   return res(false,'CURRENT_AUTHORIZED_SNAPSHOT_REQUIRED');
  const next=snapshotCopy(snapshot.history,snapshot.ownerMemories);
  const result=dispatch('reset',{seq:snapshot.seq,history:next.h,ownerMemories:next.m});
  if(!result.ok)return res(false,'INVALID_SNAPSHOT');
  h=next.h;m=next.m;sequence=snapshot.seq;observed=sequence;epoch=snapshot.epoch;blocked=false;
  return res(true,'RECOVERED');
 }
 function release({turn,ticket,query}={}){
  const result=dispatch('commit',{turn,ticket,...(query===undefined?{}:{query})});
  if(!result.ok||result.status!=='verified')return res(false,result.code??result.reason);
  // No caller callback, await, or network send between the gate and sink.
  sink.push(Object.freeze({turn,epoch,sequence,intent:result.intent,records:result.records}));
  return res(true,'RELEASED');
 }
 const head=()=>Object.freeze({epoch,sequence,observed,blocked});
 return Object.freeze({
  observations:Object.freeze({ingest,head}),
  authorizedRecovery:Object.freeze({recover}),
  consumer:Object.freeze({
   prepare:({turn,query}={})=>dispatch('prepare',{turn,query}),
   release,
   emitted:()=>Object.freeze([...sink]),
  }),
 });
}
