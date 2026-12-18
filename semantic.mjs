/** Deliberately small English routing lexicon. Equivalences locate a
 * candidate; they never supply a quote, a speaker, or a correction edge. */
const defaults=[
 ['reservation','booking','bookings','reservations'],
 ['launch date','release date','go live date'],
 ['due date','deadline'],
 ['pickup','collection'],
 ['delivery','dropoff','drop off'],
 ['color','colour'],
 ['address','street location'],
 ['quantity','item count'],
 ['price','cost'],
 ['start time','starting time'],
 ['end time','finish time'],
 ['venue','event location'],
 ['budget','spending limit'],
 ['note','notes'],
 ['timezone','time zone'],
];
const wordList=s=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
const queryFiller=/\b(?:full|entire|complete|whole|once|at first|back then|previously|last agreed|last confirmed|as originally recorded)\b/gi;

/** Each group maps interchangeable phrases to one facet ID. Overlapping
 * definitions are rejected rather than silently choosing an interpretation. */
export function compileConcepts(extra=[]){
 if(!Array.isArray(extra)||extra.length>128)throw new TypeError('Expected up to 128 concept groups');
 const root=new Map();
 for(const [n,group] of [...defaults,...extra].entries()){
  if(!Array.isArray(group)||group.length<2||group.length>24)throw new TypeError('Invalid concept group');
  for(const phrase of group){
   if(typeof phrase!=='string'||phrase.length>120)throw new TypeError('Invalid concept phrase');
   const words=wordList(phrase);
   if(!words.length||words.length>8)throw new TypeError('Invalid concept phrase');
   let node=root;
   for(const word of words){
    if(!node.has(word))node.set(word,new Map());
    node=node.get(word);
   }
   if(node.has('')&&node.get('')!==n)throw new TypeError('Overlapping concept definitions: '+phrase);
   node.set('',n);
  }
 }
 return (text,ignore,{query=false}={})=>{
  const words=wordList(query?text.replace(queryFiller,' '):text);
  const facets=new Set(), literal=new Set();
  for(let i=0;i<words.length;){
   let node=root,j=i,match=null;
   while(j<words.length&&node.has(words[j])){
    node=node.get(words[j++]);
    if(node.has(''))match={j,id:node.get('')};
   }
   if(match){facets.add('~'+match.id);i=match.j;continue;}
   const word=words[i++];
   if((word.length>2||/^\p{N}+$/u.test(word))&&!ignore.has(word)){facets.add(word);literal.add(word);}
  }
  return {facets,literal};
 };
}
export function semanticIntent(question){
 if(typeof question!=='string'||question.length>600)return null;
 const q=question.normalize('NFKC').replace(/[’‘]/g,"'");
 if(/^\s*(?:why|who|when|how many|how much)\b/i.test(q))return null;
 // This is memory recall, not forecasting, explanation, writing, or action.
 if(/\b(?:excluding|except|not|never|rather than|hypothetical|hypothetically|predict|explain|recommend|invent|assistant inferred|you infer)\b/i.test(q))return null;
 const hasOriginal=/\b(?:original(?:ly)?|initial(?:ly)?|first|at the start|started with|at the beginning)\b/i.test(q);
 const hasCurrent=/\b(?:current(?:ly)?|now|latest|final|as of today|settle(?:d)? on|land(?:ed)? on|end(?:ed)? up|last (?:agreed|confirmed))\b/i.test(q);
 const hasHistory=/\b(?:timeline|history|over time|sequence of corrections)\b/i.test(q);
 return hasHistory?'timeline':hasOriginal&&hasCurrent?'both':hasOriginal?'original':hasCurrent?'current':null;
}/** Strip whole conversational frames, never arbitrary unknown qualifiers.
 * Captured text is still resolved against a unique correction chain. */
export function parseRecallFrame(question){
 if(typeof question!=='string'||question.length>600)return null;
 const q=question.normalize('NFKC').replace(/[’‘]/g,"'").trim().replace(/[?.!]+$/,'');
 const contrast=q.match(/^what (?:is|was) (?:(?:my|our|the) )?(current|original|initial|latest) (.+?),\s*not (?:(?:my|our|the) )?(.+)$/i);
 if(contrast&&!/[?;:,]/.test(contrast[2]+contrast[3])&&
    !/\b(?:not|except|excluding|rather than)\b/i.test(contrast[2]+' '+contrast[3])){
  return {intent:/original|initial/i.test(contrast[1])?'original':'current',topic:contrast[2],excluded:contrast[3]};
 }
 const grammar=[
  ['original',/^before (?:the |any )?(?:revisions?|corrections?|changes|updates),?\s+what (?:did|had) (?:i|we) (?:write down|written down|record|recorded|choose|chosen) for (.+)$/i],
  ['current',/^what did (?:i|we) (?:finally |ultimately )?(?:land on|settle on|go with|end up choosing) for (.+)$/i],
  ['current',/^(?:what|which) (.+?) (?:option )?did (?:i|we) (?:end up sticking with|stick with|finally settle on)$/i],
  ['both',/^for (.+?),\s*what was (?:my|our|the) (?:starting|initial|first) (?:choice|plan|decision) (?:versus|compared with|and) (?:the one (?:i|we) kept|(?:my|our|the) (?:current|final) (?:choice|plan|decision))$/i],
  ['timeline',/^(?:list|show) (?:(?:my|our|the) )?(?:changes|revisions|corrections) to (.+?) from (?:earliest to (?:most recent|latest)|first to last)(?:,\s*including the starting point)?$/i],
  ['both',/^what (.+?) did (?:i|we) start with and (?:which one|what) (?:stuck|did (?:i|we) end up (?:with|using))$/i],
  ['original',/^before (?:i|we) changed (?:my|our) mind,?\s+(?:what|which) (.+?) (?:had (?:i|we) picked|did (?:i|we) (?:pick|choose|want))$/i],
  ['original',/^what did (?:i|we) (?:pencil in|note down|write down|put down) for (.+?) (?:to begin with|at first|initially)$/i],
  ['current',/^(?:what|which) (.+?) did (?:i|we) (?:ultimately go with|end up choosing|land on|finally choose)$/i],
  ['current',/^(?:what|which) (.+?) stands after (?:my|our|the) (?:latest )?(?:revision|correction|update)$/i],
  ['timeline',/^(?:walk me through|show me|list) (?:every|all) (?:revision|change|correction)s? to (.+?)(?:,\s*in order)?$/i],
 ];
 for(const [intent,re] of grammar){
  const match=q.match(re);
  if(!match)continue;
  // An embedded second question or a negative constraint is not a topic.
  if(/[?;:]/.test(match[1])||/\b(?:not|except|excluding|rather than|versus)\b/i.test(match[1]))return null;
  return {intent,topic:match[1]};
 }
 return null;
}
