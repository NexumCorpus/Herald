const sha=/^[a-f0-9]{40}$/;
const cases = [
  ...Array.from({length:24},(_,i)=>({id:'warm-direct-'+String(i+1).padStart(2,'0'),outcome:'reply',mode:'required',speed:'warm'})),
  {id:'older-reply-parent',outcome:'reply',mode:'required',anchor:'older'},
  {id:'reply-after-topic-pivot',outcome:'reply',mode:'required',anchor:'earlier'},
  {id:'nested-reply-same-name',outcome:'reply',mode:'required',anchor:'nested'},
  {id:'reply-target-missing',outcome:'clarify',mode:'required'},
  {id:'reply-target-cross-room',outcome:'clarify',mode:'required'},
  {id:'room-banters-without-ava',outcome:'silent',mode:'route-suppressed'},
  {id:'right-context-but-no-new-value',outcome:'silent',mode:'model-pass'},
  {id:'explicit-stop-in-flight',outcome:'silent',mode:'cancelled'},
  {id:'new-correction-supersedes-in-flight',outcome:'silent',mode:'cancelled'},
  {id:'addressed-brief-question-after-quiet',outcome:'reply',mode:'required'},
];
export const TURN_CASES=Object.freeze(cases.map(Object.freeze));
const finite=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const p95=xs=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*.95)-1];

/**
 * A scoring helper for trusted observer receipts. It never sends replies.
 * Manually scored semantic accuracy and transport-level observations must
 * be independently checked before this output is treated as release evidence.
 */
export function scoreTurnTaking(artifact, observations, {warmFirstVisibleMs=3000,warmDeliveryMs=6500}={}){
  if(typeof artifact!=='string'||!sha.test(artifact)||!Array.isArray(observations)||
      !finite(warmFirstVisibleMs)||!finite(warmDeliveryMs)||warmFirstVisibleMs===0||warmDeliveryMs<warmFirstVisibleMs)
    throw new TypeError('Invalid turn-taking scoring request');
  const byId=new Map(), errors=[], allowed=new Set(TURN_CASES.map(x=>x.id));
  for(const row of observations){
    if(!row||row.artifact!==artifact||!allowed.has(row.id)||byId.has(row.id)){
      errors.push('unexpected-or-unpinned-observation');
      continue;
    }
    byId.set(row.id,row);
  }
  const warmFirst=[], warmDone=[];
  for(const c of TURN_CASES){
    const r=byId.get(c.id);
    if(!r){errors.push(c.id+':missing');continue;}
    if(r.outcome!==c.outcome||r.mode!==c.mode)errors.push(c.id+':wrong-turn-decision');
    if(r.contextCorrect!==true)errors.push(c.id+':context-not-verified');
    if(c.anchor&&r.boundParent!==c.anchor)errors.push(c.id+':wrong-parent');
    if(!finite(r.receivedMs)||!finite(r.settledMs)||r.settledMs<r.receivedMs)
      errors.push(c.id+':invalid-clock');
    if(c.outcome==='silent'){
      if(r.messagesSent!==0||r.firstVisibleMs!==null||r.deliveredMs!==null)
        errors.push(c.id+':unexpected-egress');
      continue;
    }
    const timing=finite(r.firstVisibleMs)&&finite(r.deliveredMs)&&
      r.receivedMs<=r.firstVisibleMs&&r.firstVisibleMs<=r.deliveredMs&&r.deliveredMs<=r.settledMs;
    if(!timing||r.messagesSent!==1)errors.push(c.id+':invalid-delivery');
    else if(c.speed==='warm'){
      warmFirst.push(r.firstVisibleMs-r.receivedMs);
      warmDone.push(r.deliveredMs-r.receivedMs);
    }
  }
  const metrics={required:TURN_CASES.length,warmN:warmFirst.length,
    warmFirstVisibleP95Ms:warmFirst.length?p95(warmFirst):null,
    warmDeliveryP95Ms:warmDone.length?p95(warmDone):null};
  if(warmFirst.length!==24||metrics.warmFirstVisibleP95Ms>warmFirstVisibleMs||
      metrics.warmDeliveryP95Ms>warmDeliveryMs) errors.push('warm-pace-budget');
  return {passed:errors.length===0,errors,metrics};
}
