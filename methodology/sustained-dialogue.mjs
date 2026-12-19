// Adjudicates receipts, not prose. Derive rows from transport logs and independent scoring.
export function judgeSustainedDialogue(plan, rows) {
 const flags=[];
 const want=new Map();
 for(const item of plan){
  const key=item.thread+':'+item.turn;
  if(want.has(key))throw Error('duplicate planned turn');
  want.set(key,item);
 }
 if(new Set(plan.map(x=>x.thread)).size<2)throw Error('need two threads');
 for(const thread of new Set(plan.map(x=>x.thread))){
  const p=plan.filter(x=>x.thread===thread);
  if(p.filter(x=>x.action==='reply').length<6||!p.some(x=>x.action==='silence'))throw Error('need six replies and a stop per thread');
 }
 const seen=new Set();
 for(const row of rows){
  const key=row.thread+':'+row.turn,p=want.get(key);
  if(!p||seen.has(key)){flags.push(key+':unexpected-or-duplicate');continue;}
  seen.add(key);
  if(row.parent!==p.parent||row.room!==p.room) flags.push(key+':wrong-address');
  if(row.action!==p.action) flags.push(key+':wrong-action');
  if(row.foreign===true || row.foreign!==false) flags.push(key+':isolation-unproven');
  if(p.action==='reply'){
   if(row.grounded!==true || row.clean!==true)flags.push(key+':answer-unproven');
   if(p.corrected && row.corrected!==true)flags.push(key+':missed-correction');
  }
 }
 for(const key of want.keys()) if(!seen.has(key))flags.push(key+':missing');
 return {decision:flags.length?'WITHHOLD':'ELIGIBLE_FOR_CANARY',flags};
}
