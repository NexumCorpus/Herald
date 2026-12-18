/** A second opinion allocates review effort. It never authorizes a claim. */
export const DEFAULT_CUTOFF = 0.30;
export const POLICIES = Object.freeze(['confidence', 'swap', 'weight', 'joint']);
export function countercheck(scores, options = {}) {
 const {policy = 'joint', cutoff = DEFAULT_CUTOFF} = options;
 if (!POLICIES.includes(policy) || !Number.isFinite(cutoff) || cutoff <= 0 || cutoff >= 1)
  throw new RangeError('Invalid countercheck policy or cutoff');
 const keys = {
  confidence: ['overlay'],
  swap: ['overlay', 'overlayReversed'],
  weight: ['overlay', 'parent'],
  joint: ['overlay', 'overlayReversed', 'parent', 'parentReversed']
 }[policy];
 const positive = x => x >= cutoff;
 // Missing alternatives trigger review, never synthetic consensus.
 if (keys.some(k => !Number.isFinite(scores?.[k]) || scores[k] < 0 || scores[k] > 1))
  return Object.freeze({priority: 2, distance: 0, candidate: null,
   reasons: Object.freeze(['incomplete-probe']), verifiedEvidence: false});
 const initial = scores.overlay;
 const candidate = positive(initial);
 const reasons = [];
 if (keys.includes('overlayReversed') && positive(scores.overlayReversed) !== candidate)
  reasons.push('input-order-flip');
 if (keys.includes('parent') && positive(scores.parent) !== candidate)
  reasons.push('weight-flip');
 if (keys.includes('parentReversed') && positive(scores.parentReversed) !== positive(scores.parent))
  reasons.push('parent-order-flip');
 // Rank flips before merely marginal candidates; avoid double-counting
 // multiple correlated flips as independent evidence.
 return Object.freeze({priority: reasons.length ? 1 : 0,
  distance: Math.abs(initial - cutoff), candidate, reasons: Object.freeze(reasons),
  verifiedEvidence: false});
}
export function reviewQueue(rows, {budget, ...options} = {}) {
 if (!Array.isArray(rows) || !Number.isSafeInteger(budget) || budget < 0)
  throw new RangeError('A finite review budget is required');
 const ids = new Set();
 return Object.freeze(rows.map(({id, scores}) => {
  if (typeof id !== 'string' || !id || ids.has(id)) throw new RangeError('Unique candidate IDs required');
  ids.add(id);
  return Object.freeze({id, ...countercheck(scores, options)});
 }).sort((a,b) => b.priority-a.priority || a.distance-b.distance ||
  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, budget));
}


/** Paraphrase is symmetric. Do not reuse this rule for entailment or corrections. */
export function symmetricParaphrase(scores, cutoff = DEFAULT_CUTOFF) {
 if (!Number.isFinite(cutoff) || cutoff <= 0 || cutoff >= 1) throw new RangeError('Invalid cutoff');
 const values = [scores?.overlay, scores?.overlayReversed];
 if (values.some(x=>!Number.isFinite(x)||x<0||x>1))
  return Object.freeze({score:null, candidate:null, verifiedEvidence:false});
 const score=(values[0]+values[1])/2;
 return Object.freeze({score, candidate:score>=cutoff, verifiedEvidence:false});
}
