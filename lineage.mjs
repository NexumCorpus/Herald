import {compileConcepts,semanticIntent,parseRecallFrame} from './semantic.mjs';

/** Conservative, model-free lookup over explicit owner correction links.
 * Input must already be scoped to one authorized archive. IDs are increasing
 * message ordinals; links do not imply that unlinked statements are obsolete.
 */
const scaffold=new Set((
 'the and for with that this about what originally original initial first ' +
 'initially before said say wrote did use using should now current currently ' +
 'latest presently changed change correction corrections corrected ' +
 'over time history timeline originally instead please quote exact exactly ' +
 'owner version tell want wanted after anymore supposed decision decide decided choice pick picked ' +
 'was were are been being can could would how show all go going went end ended settle settled land landed please remind remember ' +
 'today final presently where which compared compare choose chosen originally started start everything took replaced ' +
 'one give deciding decide put scheduled schedule set picked'
).split(' '));
const terms=s=>new Set((s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[])
 .filter(w=>(w.length>2||/^\p{N}+$/u.test(w))&&!scaffold.has(w)));
const ordinal=n=>Number.isSafeInteger(n)&&n>0;
const timelines=/\b(?:timeline|history|over time|sequence of corrections)\b/i;
const original=/\b(?:original(?:ly)?|initial(?:ly)?|first|at the start|started with)\b/i;
const current=/\b(?:current(?:ly)?|now|latest|final|as of today|settle(?:d)? on|land(?:ed)? on|end(?:ed)? up)\b/i;

export function createLineageIndex(history,ownerMemories,{
 maxTimelineRecords=64,approvedAliases=[],semantic=true,conceptGroups=[],
}={}) {
 const facets=semantic?compileConcepts(conceptGroups):null;
 if(!Number.isSafeInteger(maxTimelineRecords)||maxTimelineRecords<2)
  throw new RangeError('maxTimelineRecords must be an integer of at least two');
 const byId=new Map();
 for(const row of history){
  if(!ordinal(row?.id))continue;
  byId.set(row.id,byId.has(row.id)?null:{id:row.id,role:row.role,content:row.content});
 }
 const read=id=>{
  const row=byId.get(id);
  return row?.role==='user'&&typeof row.content==='string'&&row.content.trim()
   ?{messageId:id,role:'user',quote:row.content}:null;
 };
 const neighbors=new Map(), outgoing=new Map(), incoming=new Map(), invalid=new Set();
 const append=(map,key,value)=>{
  if(!map.has(key))map.set(key,[]);
  map.get(key).push(value);
 };
 for(const link of ownerMemories){
  if(link?.corrected!==true)continue;
  const a=link.originalSource?.messageId, b=link.source?.messageId;
  for(const id of [a,b]){
   if(ordinal(id)&&!neighbors.has(id))neighbors.set(id,[]);
  }
  if(ordinal(a)&&ordinal(b)){
   append(neighbors,a,b);append(neighbors,b,a);
  }
  const ar=read(a), br=read(b);
  if(!(ar&&br&&a<b&&ar.quote===link.originalSource.quote&&br.quote===link.source.quote)){
   for(const id of [a,b])if(ordinal(id))invalid.add(id);
   continue;
  }
  append(outgoing,a,b);append(incoming,b,a);
 }
 const visited=new Set(), components=[];
 for(const start of neighbors.keys()){
  if(visited.has(start))continue;
  const group=[], todo=[start];visited.add(start);
  for(let i=0;i<todo.length;i++){
   const id=todo[i]; group.push(id);
   for(const peer of neighbors.get(id)){
    if(!visited.has(peer)){visited.add(peer);todo.push(peer);}
   }
  }
  const records=group.map(read).filter(Boolean);
  const keys=records.map(r=>terms(r.quote));
  const [first,...rest]=keys;
  const shared=new Set(first?[...first].filter(term=>rest.every(t=>t.has(term))):[]);
  const sorted=[...group].sort((a,b)=>a-b);
  const valid=sorted.length>=2&&sorted.every((id,i)=>
   !invalid.has(id)&&read(id)&&
   (incoming.get(id)?.length??0)===(i===0?0:1)&&
   (outgoing.get(id)?.length??0)===(i===sorted.length-1?0:1)&&
   (i===sorted.length-1||outgoing.get(id)[0]===sorted[i+1]));
  // If a later record is corrupt, score only the intact links in this
  // component. Corruption must not drown out a previously verified topic.
  const signatures=[shared];
  if(!valid){
   for(const id of sorted){
    const from=read(id);
    if(!from)continue;
    for(const next of outgoing.get(id)??[]){
     const target=terms(read(next).quote);
     signatures.push(new Set([...terms(from.quote)].filter(term=>target.has(term))));
    }
   }
  }
  const semanticSignatures=[];
  if(facets){
   const semanticKeys=records.map(r=>facets(r.quote,scaffold));
   const first=semanticKeys[0];
   if(first)semanticSignatures.push({
    facets:new Set([...first.facets].filter(k=>semanticKeys.every(s=>s.facets.has(k)))),
    literal:new Set([...first.literal].filter(k=>semanticKeys.every(s=>s.literal.has(k)))),
   });
   if(!valid)for(const id of sorted){
    for(const next of outgoing.get(id)??[]){
     const a=facets(read(id).quote,scaffold), b=facets(read(next).quote,scaffold);
     semanticSignatures.push({
      facets:new Set([...a.facets].filter(k=>b.facets.has(k))),
      literal:new Set([...a.literal].filter(k=>b.literal.has(k))),
     });
    }
   }
  }
  components.push({signatures,semanticSignatures,valid,sorted});
 }
 const search=new Map(), semanticSearch=new Map();
 for(const component of components){
  for(const sig of component.semanticSignatures)for(const key of sig.facets){
   if(!semanticSearch.has(key))semanticSearch.set(key,new Set());
   semanticSearch.get(key).add(component);
  }
  const keys=new Set();
  for(const signature of component.signatures)for(const key of signature)keys.add(key);
  for(const key of keys){
   if(!search.has(key))search.set(key,new Set());
   search.get(key).add(component);
  }
 }
 const miss=reason=>({status:'abstain',reason});
 const allowed=new Set(['original','current','both','timeline']);
 function findDirect(topic){
  if(typeof topic!=='string')return miss('unsupported-question');
  const q=terms(topic);
  if(q.size<2)return miss('no-linked-topic');
  const postings=[...q].map(key=>search.get(key));
  if(postings.some(p=>!p))return miss('no-linked-topic');
  postings.sort((a,b)=>a.size-b.size);
  const [rarest,...other]=postings;
  const keys=[...q];
  let best=null;
  for(const component of rarest){
   if(!other.every(p=>p.has(component)))continue;
   if(!component.signatures.some(s=>keys.every(key=>s.has(key))))continue;
   if(best)return miss('ambiguous-topic');
   best=component;
  }
  if(!best)return miss('no-linked-topic');
  if(!best.valid)return miss('invalid-lineage');
  return {component:best};
 }
 // Alias rules are navigation metadata from the caller, not evidence.
 // Exact normalized phrase only; never recursively resolve an alias target.
 const phrase=text=>[...terms(text)].join(' ');
 const aliases=new Map();
 for(const rule of approvedAliases){
  if(typeof rule?.phrase!=='string'||typeof rule.topic!=='string')
   throw new TypeError('Each approved alias needs a phrase and topic');
  const key=phrase(rule.phrase);
  if(!key)throw new TypeError('Approved alias needs a nonempty phrase');
  if(!aliases.has(key))aliases.set(key,new Map());
  aliases.get(key).set(phrase(rule.topic),rule.topic);
 }
 function find(topic){
  const direct=findDirect(topic);
  if(typeof topic!=='string')return direct;
  const alias=aliases.get(phrase(topic));
  if(!alias)return direct;
  if(alias.size!==1)return miss('ambiguous-alias');
  const target=findDirect(alias.values().next().value);
  if(direct.component){
   return target.component===direct.component?direct:miss('ambiguous-alias');
  }
  // A routing alias cannot override existing ambiguous or broken evidence.
  return direct.reason==='no-linked-topic'?target:direct;
 }
 function findSemantic(topic){
  if(!facets||typeof topic!=='string'||topic.length>600)return miss('no-linked-topic');
  const query=facets(topic,scaffold,{query:true});
  if(query.facets.size<2||!query.literal.size)return miss('no-linked-topic');
  const postings=[...query.facets].map(key=>semanticSearch.get(key));
  if(postings.some(p=>!p))return miss('no-linked-topic');
  postings.sort((a,b)=>a.size-b.size);
  let best=null;
  for(const component of postings[0]){
   if(!postings.every(p=>p.has(component)))continue;
   if(!component.semanticSignatures.some(sig=>
    [...query.facets].every(key=>sig.facets.has(key))&&
    [...query.literal].some(key=>sig.literal.has(key))))continue;
   if(best)return miss('ambiguous-topic');
   best=component;
  }
  if(!best)return miss('no-linked-topic');
  return best.valid?{component:best}:miss('invalid-lineage');
 }
 function resolve(topic){
  const exact=find(topic);
  return exact.reason==='no-linked-topic'?findSemantic(topic):exact;
 }
 function project(best,intent){
  if(intent==='timeline'&&best.sorted.length>maxTimelineRecords)
   return miss('timeline-too-long');
  const ids=intent==='original'?best.sorted.slice(0,1):intent==='current'?best.sorted.slice(-1):
   intent==='both'?[best.sorted[0],best.sorted.at(-1)]:best.sorted;
  return {status:'verified',intent,records:ids.map(read)};
 }
 function lookup({topic,intent}={}){
  if(!allowed.has(intent))return miss('unsupported-question');
  const found=resolve(topic);
  return found.component?project(found.component,intent):found;
 }
 function intentFor(question){
  if(facets)return semanticIntent(question);
  if(typeof question!=='string'||/^\s*(?:why|who|when)\b/i.test(question))return null;
  const wantsOriginal=original.test(question), wantsCurrent=current.test(question);
  const intent=timelines.test(question)?'timeline':wantsOriginal&&wantsCurrent?'both':
   wantsOriginal?'original':wantsCurrent?'current':null;
  return intent;
 }
 function requestFor(question){
  return (facets&&parseRecallFrame(question))||{topic:question,intent:intentFor(question)};
 }
 function findRequest({topic,excluded}){
  const main=resolve(topic);
  if(!main.component||!excluded)return main;
  const contrast=resolve(excluded);
  return contrast.component&&contrast.component!==main.component?main:miss('unresolved-exclusion');
 }
 function recall(question){
  const request=requestFor(question);
  if(!request.intent)return miss('unsupported-question');
  const found=findRequest(request);
  return found.component?project(found.component,request.intent):found;
 }

 // Optional same-topic dialogue, only for explicitly listed short follow-ups.
 // The caller supplies the cursor only from the immediately preceding successful
 // memory answer in the same conversation. It is not a persistent identifier.
 const cursors=new WeakMap();
 const noCursor=reply=>({reply,cursor:null});
 const conversation=(component,intent)=>{
  const reply=project(component,intent);
  if(reply.status!=='verified')return noCursor(reply);
  const cursor=Object.freeze(Object.create(null));
  cursors.set(cursor,component);
  return {reply,cursor};
 };
 function beginRecall(question){
  const request=requestFor(question);
  if(!request.intent)return noCursor(miss('unsupported-question'));
  const found=findRequest(request);
  return found.component?conversation(found.component,request.intent):noCursor(found);
 }
 function continueRecall(cursor,question){
  const component=cursors.get(cursor);
  if(!component)return noCursor(miss('stale-cursor'));
  cursors.delete(cursor);
  if(typeof question!=='string')return noCursor(miss('unsupported-followup'));
  const wording=question.normalize('NFKC').toLowerCase().trim().replace(/[?.!]+$/,'').trim();
  const followups={
   original:/^(?:and )?(?:originally|before that|what was the original|what did i say first)$/,
   current:/^(?:and )?(?:now|what about now|what is current|what's current)$/,
   both:/^(?:show me )?(?:both|original and current)$/,
   timeline:/^(?:(?:and )?the |show me the )?(?:whole timeline|full history|full timeline)$/,
  };
  const intent=Object.keys(followups).find(key=>followups[key].test(wording));
  return intent?conversation(component,intent):noCursor(miss('unsupported-followup'));
 }
 // An uncertain route can offer choices, but it cannot emit evidence until
 // the owner selects one. Tickets are snapshot-bound and strictly single-use.
 const tickets=new WeakMap();
 function suggestRecall(question){
  const request=requestFor(question);
  const {topic,intent,excluded}=request;
  if(!intent)return miss('unsupported-question');
  const found=findRequest(request);
  if(found.component)return project(found.component,intent);
  if(excluded||!['no-linked-topic','ambiguous-topic'].includes(found.reason))return found;
  const q=terms(topic);
  if(q.size<2)return found;
  const pool=new Set();
  for(const key of q)for(const entry of search.get(key)??[])pool.add(entry);
  const matches=[];
  const numeric=[...q].filter(key=>/^\p{N}+$/u.test(key));
  for(const component of pool){
   let hits=0;
   for(const sig of component.signatures){
    if(!numeric.every(key=>sig.has(key)))continue;
    hits=Math.max(hits,[...q].filter(key=>sig.has(key)).length);
   }
   if(hits>=2)matches.push({component,hits});
  }
  matches.sort((a,b)=>b.hits-a.hits||a.component.sorted[0]-b.component.sorted[0]);
  if(!matches.length||!matches[0].component.valid)return found;
  // If the nearest candidates include invalid chains or too many ties, do
  // not hide them by steering the owner toward another intact chain.
  const nearest=matches.filter(entry=>entry.hits===matches[0].hits);
  if(nearest.length>3||nearest.some(entry=>!entry.component.valid))return found;
  const choices=nearest.map(({component},i)=>({
   id:'choice-'+(i+1),
   label:[...component.signatures[0]].slice(0,10).join(' '),
  }));
  if(new Set(choices.map(choice=>choice.label)).size!==choices.length)return found;
  const ticket=Object.freeze(Object.create(null));
  tickets.set(ticket,{nearest,intent});
  return {status:'clarification',choices,ticket};
 }
 function confirmRecall(ticket,choiceId){
  const pending=tickets.get(ticket);
  if(!pending)return miss('stale-clarification');
  tickets.delete(ticket);
  const i=typeof choiceId==='string'?/^choice-([1-3])$/.exec(choiceId):null;
  const selected=i?pending.nearest[Number(i[1])-1]:null;
  return selected?project(selected.component,pending.intent):miss('unrecognized-choice');
 }

 function cancelClarification(ticket){return tickets.delete(ticket);}
 return Object.freeze({recall,lookup,beginRecall,continueRecall,suggestRecall,confirmRecall,cancelClarification});
}
export function recallLineage(question,history,ownerMemories){
 return createLineageIndex(history,ownerMemories).recall(question);
}

/** Give each conversation its own session. Call on every user turn, even
 * ones handled by the ordinary model, so a topic pivot clears its antecedent.
 * Pass the current index each time; rebuilding an index breaks old cursors.
 */
export function createRecallSession(){
 let cursor=null;
 return Object.freeze({
  ask(question,index){
   let result=cursor?index.continueRecall(cursor,question):null;
   if(result?.reply.status!=='verified')result=index.beginRecall(question);
   cursor=result.cursor;
   return result.reply;
  },
  clear(){cursor=null;},
 });
}
