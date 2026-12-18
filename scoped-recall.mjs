import {createLineageIndex} from './lineage.mjs';

const intents=new Set(['original','current','both','timeline']);
const keyOk=s=>typeof s==='string' && s.length>0 && s.length<=240;
const freezeResult=r=>Object.freeze({...r, ...(r.records?{records:Object.freeze(r.records.map(x=>Object.freeze({...x})))}:{})});

/**
 * A receipt cache for one already-authorized owner and explicitly resolved topic IDs.
 * The caller must feed complete snapshots through replaceTopic or invalidateAll
 * on an uncertain source update. Never use this for open-ended topic routing.
 */
export function createScopedRecallCache() {
 const scopes=new Map(), idOwners=new Map();
 let epoch=0, hits=0, verifies=0;
 function revision(key) { return scopes.get(key)?.revision ?? 0; }
 function replaceTopic({key,topic,history,ownerMemories,expectedRevision}={}) {
  if(!keyOk(key)||!keyOk(topic)||!Array.isArray(history)||!Array.isArray(ownerMemories)
    ||!Number.isSafeInteger(expectedRevision)||expectedRevision<0) throw new TypeError('Invalid snapshot');
  if(expectedRevision!==revision(key)) throw new Error('Stale snapshot revision');
  const frozen=structuredClone({history,ownerMemories});
  const ids=new Set(frozen.history.map(x=>x?.id).filter(Number.isSafeInteger));
  // Corrections can name an absent source; reserve edge endpoints too. A row in
  // another scope must not silently acquire authority inside this one.
  for(const edge of frozen.ownerMemories) for(const id of [edge?.source?.messageId,edge?.originalSource?.messageId])
   if(Number.isSafeInteger(id))ids.add(id);
  for(const id of ids)if(idOwners.has(id)&&idOwners.get(id)!==key)
   throw new Error('Source ID appears in multiple topic snapshots');
  // Keep tombstoned IDs bound to their original scope. New revisions are never reused.
  for(const id of ids)idOwners.set(id,key);
  const n=++epoch;
  scopes.set(key,{revision:n,topic,...frozen,answers:new Map(),index:null});
  return n;
 }
 function lookup({key,intent}={}) {
  if(!keyOk(key)||!intents.has(intent))throw new TypeError('Expected explicit topic key and exact recall intent');
  const s=scopes.get(key);
  if(!s||!s.topic)return Object.freeze({status:'abstain',reason:'unverified-topic-snapshot'});
  if(s.answers.has(intent)){hits++;return s.answers.get(intent);}
  if(!s.index)s.index=createLineageIndex(s.history,s.ownerMemories);
  verifies++;
  const r=freezeResult(s.index.lookup({topic:s.topic,intent}));
  s.answers.set(intent,r);return r;
 }
 function invalidateAll(){
  // A source gap cannot safely be patched with an old receipt.
  for(const key of scopes.keys())scopes.set(key,{revision:++epoch});
 }
 return Object.freeze({replaceTopic,lookup,revision,invalidateAll,stats:()=>Object.freeze({hits,verifies})});
}
