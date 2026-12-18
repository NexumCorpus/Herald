import {reviewQueue} from './countercheck.mjs';
import {collectProvenance} from './herald.mjs';

/** Worked example: an unstable match gets attention, not provenance. */
export function demo() {
 const history = [
  {id:1,role:'user',content:'Use violet for the label.'},
  {id:2,role:'assistant',content:'I guess you switched the label to silver.'},
  {id:3,role:'user',content:'Actually, use copper for the label.'}
 ];
 const ownerMemories = [{
  corrected:true,originalSource:{messageId:1,quote:history[0].content},
  source:{messageId:3,quote:history[2].content}
 }];
 // Illustrative model scores. The GPU efficacy benchmark is separate.
 const rows = [
  {id:'assistant-guess', active:2, scores:{overlay:.78,overlayReversed:.15,parent:.22,parentReversed:.18}},
  {id:'owner-correction',active:3,scores:{overlay:.84,overlayReversed:.80,parent:.78,parentReversed:.82}}
 ];
 const queue=reviewQueue(rows,{budget:1,policy:'joint'});
 const sourceChecks=rows.map(row=>({id:row.id,
  correction:collectProvenance({older:1,active:row.active},history,ownerMemories).correction}));
 return {queue,sourceChecks};
}
console.log(JSON.stringify(demo(),null,2));
