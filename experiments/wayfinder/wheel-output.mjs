import {planPairing,verifyPairing} from './pairing.mjs';

const pair=(a,b)=>[a,b].sort((x,y)=>x-y);
function parseMove(text){
 const first=typeof text==='string'?text.split(/\r?\n/,1)[0].trim():'';
 const offset=/^MOVE:\s*OFFSET\s+([+-]?\d+)[.!]?$/i.exec(first);
 const select=/^MOVE:\s*SELECT\s+(\d+)[ ,]+(\d+)[.!]?$/i.exec(first);
 if(offset)return [{op:'offset',steps:Number(offset[1])}];
 if(select)return [{op:'select',indices:[Number(select[1]),Number(select[2])]}];
 return null;
}

/** Presentation seam only. No action gets dispatched to any device. */
export function releaseWheelMove(spec,modelDraft){
 const candidate=planPairing(spec);
 if(candidate.status!=='plan'){
  const possibleWith=candidate.reason==='same-pair'?[]:['rotate','addressable-light']
   .filter(affordance=>affordance!==spec.affordance&&planPairing({...spec,affordance}).status==='plan');
  return Object.freeze({status:'withhold',source:'checker',reason:candidate.reason,possibleWith:Object.freeze(possibleWith)});
 }
 const actions=parseMove(modelDraft);
 const draft=actions&&{status:'plan',actions,tick:spec.tick,before:[0,1],after:pair(...spec.target)};
 const valid=draft&&verifyPairing(spec,draft);
 const release=valid?draft:candidate;
 if(!verifyPairing(spec,release))throw new Error('No verifiable move available');
 return Object.freeze({status:'verified',source:valid?'verified-model-proposal':'checker-substitution',
  plan:Object.freeze({...release,before:Object.freeze([...release.before]),after:Object.freeze([...release.after]),
   actions:Object.freeze(release.actions.map(a=>Object.freeze({...a,...(a.indices?{indices:Object.freeze([...a.indices])}:{})})))} )});
}
