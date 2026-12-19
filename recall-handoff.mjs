import {createLineageIndex} from './lineage.mjs';

const abstain=reason=>Object.freeze({status:'abstain',reason});
const seqOk=n=>Number.isSafeInteger(n)&&n>=0;
const qOk=q=>typeof q==='string'&&q.trim().length>0&&q.length<=600;
function sameProof(a,b){
 return b.status==='verified'&&a.intent===b.intent&&a.records.length===b.records.length
  &&a.records.every((r,i)=>r.messageId===b.records[i].messageId&&r.role===b.records[i].role&&r.quote===b.records[i].quote);
}
function sealProof(reply){
 return Object.freeze({status:'verified',intent:reply.intent,records:Object.freeze(reply.records.map(r=>Object.freeze({...r})))});
}

/**
 * A one-owner, in-memory rendering gate for existing lineage recall semantics.
 * A trusted caller supplies complete scoped snapshots and notices ingestion gaps.
 * Neither a model nor a caller-supplied quote can mint a valid token.
 */
export function createRecallHandoff(){
 let index=null, sequence=null, floor=-1;
 let tickets=new WeakMap();
 let routes=0;
 const routing=q=>{routes++;return index.recall(q);};
 function block(observedSequence){
  if(seqOk(observedSequence))floor=Math.max(floor,observedSequence);
  index=null;
  tickets=new WeakMap();
 }
 function build(snapshot){
  if(!Array.isArray(snapshot?.history)||!Array.isArray(snapshot?.ownerMemories))
   throw new TypeError('Expected complete history and owner correction links');
  if(snapshot.options!==undefined&&(!snapshot.options||typeof snapshot.options!=='object'||Array.isArray(snapshot.options)))
   throw new TypeError('Expected a lineage options object');
  const copy=structuredClone(snapshot);
  return createLineageIndex(copy.history,copy.ownerMemories,copy.options);
 }
 // An initial or resynchronized snapshot must be independently attested by the caller.
 function reset(snapshot){
  const n=snapshot?.sequence;
  if(index||!seqOk(n)||n<floor)throw new Error('Require a complete current snapshot for a blocked stream');
  try{
   index=build(snapshot);
   sequence=n;floor=n;
   return n;
  }catch(e){block(n);throw e;}
 }
 function replace(snapshot){
  const n=snapshot?.sequence;
  if(!index)throw new Error('Source gap requires a complete reset');
  if(!seqOk(n)||n!==sequence+1){block(n);throw new Error('Unverified source continuity');}
  try{
   index=build(snapshot);
   sequence=n;floor=n;
   return n;
  }catch(e){block(n);throw e;}
 }
 function prepare(question){
  // Call once on every conversational turn, including creative pivots.
  tickets=new WeakMap();
  if(!index)return abstain('source-gap');
  if(!qOk(question))return abstain('unsupported-question');
  const proof=routing(question);
  if(proof.status!=='verified')return abstain(proof.reason);
  const ticket=Object.freeze(Object.create(null));
  tickets.set(ticket,{question,sequence,proof:sealProof(proof)});
  return Object.freeze({status:'ready',ticket});
 }
 function commit(ticket,question){
  if(!index)return abstain('source-gap');
  const pending=tickets.get(ticket);
  if(!pending)return abstain('stale-ticket');
  tickets.delete(ticket);
  if(question!==pending.question)return abstain('question-changed');
  if(sequence===pending.sequence)return pending.proof;
  const fresh=routing(question);
  if(fresh.status!=='verified')return abstain(fresh.reason);
  return sameProof(pending.proof,fresh)?sealProof(fresh):abstain('selected-evidence-changed');
 }
 return Object.freeze({reset,replace,markGap:block,prepare,commit,
  stats:()=>Object.freeze({ready:index!==null,sequence:index?sequence:null,routes})});
}
