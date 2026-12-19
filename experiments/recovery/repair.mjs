import {verifyAnswer} from './verify.mjs';

/**
 * Pure local repair protocol. Re-use the caller's original history out of band.
 * This never generates or substitutes an answer; the caller supplies one draft
 * and at most one model-written revision. No live tool invocation takes place.
 */
export function beginRepair(spec,draft){
 const check=verifyAnswer(spec,draft);
 if(check.ok)return Object.freeze({status:'verified-draft',verifiedScope:'PLAN-line-only',answer:draft});
 const fixed=structuredClone(spec);
 let used=false;
 return Object.freeze({
  status:'needs-one-revision',diagnostic:check,
  finish(revision){
   if(used)return Object.freeze({status:'closed'});
   used=true;
   const next=verifyAnswer(fixed,revision);
   if(next.ok)return Object.freeze({status:'verified-model-revision',verifiedScope:'PLAN-line-only',answer:revision});
   return Object.freeze({status:'unresolved',diagnostic:next});
  },
 });
}


/** Optional second branch, for a still-unresolved draft. Fixed order and hard two-candidate cap. */
export function beginDiverseRepair(spec,draft){
 const first=verifyAnswer(spec,draft);
 if(first.ok)return Object.freeze({status:'verified-draft',verifiedScope:'PLAN-line-only',answer:draft,attempts:0});
 const fixed=structuredClone(spec);
 let used=0,closed=false;
 return Object.freeze({status:'needs-revision',diagnostic:first,
  offer(arm,revision){
   if(closed)return Object.freeze({status:'closed',attempts:used});
   if(arm!==(used===0?'diagnostic':'ordinary'))return Object.freeze({status:'out-of-order',attempts:used});
   used++;
   const r=verifyAnswer(fixed,revision);
   if(r.ok){closed=true;return Object.freeze({status:'verified-model-revision',verifiedScope:'PLAN-line-only',answer:revision,arm,attempts:used});}
   if(used===2){closed=true;return Object.freeze({status:'unresolved',diagnostic:r,attempts:used});}
   return Object.freeze({status:'needs-independent-alternative',diagnostic:r,attempts:used});
  }
 });
}
