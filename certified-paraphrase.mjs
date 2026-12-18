import {DEFAULT_CUTOFF} from './countercheck.mjs';

export const ORDER_POLICIES = Object.freeze(['lexical','short-first','long-first','punctuation-first']);
const validScore = x => Number.isFinite(x) && x >= 0 && x <= 1;
function check(score) {
 if (!validScore(score)) throw new RangeError('Expected a probability score in [0, 1]');
 return score;
}

/** Choose a stable exact argument order. Do not normalize user text. */
export function canonicalPair(a,b,policy='short-first') {
 if (typeof a!=='string'||typeof b!=='string'||!a.length||!b.length||a.length>1200||b.length>1200)
  throw new TypeError('Expected two nonempty texts of at most 1,200 code units');
 if (!ORDER_POLICIES.includes(policy)) throw new RangeError('Unknown canonical order');
 const marks=s=>(s.match(/[?!.;:]/g)||[]).length;
 const cmp=policy==='short-first' ? a.length-b.length :
  policy==='long-first' ? b.length-a.length :
  policy==='punctuation-first' ? marks(a)-marks(b) : 0;
 return cmp<0||(cmp===0&&a<=b)?[a,b]:[b,a];
}

/** Bound the two-pass mean before any reverse-model call. */
export function boundParaphrase(first,{cutoff=DEFAULT_CUTOFF,sameInput=false}={}) {
 check(first);
 if (!Number.isFinite(cutoff)||cutoff<=0||cutoff>=1) throw new RangeError('Invalid cutoff');
 if (typeof sameInput!=='boolean') throw new TypeError('sameInput must be boolean');
 const lower=sameInput?first:first/2;
 const upper=sameInput?first:(first+1)/2;
 const candidate=lower>=cutoff ? true : upper<cutoff ? false : null;
 return Object.freeze({lower,upper,candidate});
}

/**
 * Preserves the two-pass arithmetic-mean decision for deterministic scorers.
 * Scores are not evidence. Do not use on directional relations.
 */
export async function certifiedParaphrase(a,b,score,{policy='short-first',cutoff=DEFAULT_CUTOFF}={}) {
 if (typeof score!=='function') throw new TypeError('Expected a deterministic offline scorer');
 if (!Number.isFinite(cutoff)||cutoff<=0||cutoff>=1) throw new RangeError('Invalid cutoff');
 const [one,two]=canonicalPair(a,b,policy);
 const sameInput=one===two;
 const first=check(await score(one,two));
 const bound=boundParaphrase(first,{cutoff,sameInput});
 if (bound.candidate!==null)
  return Object.freeze({...bound,score:sameInput?first:null,passes:1,verifiedEvidence:false});
 const second=check(await score(two,one));
 const mean=(first+second)/2;
 return Object.freeze({lower:mean,upper:mean,candidate:mean>=cutoff,
  score:mean,passes:2,verifiedEvidence:false});
}
