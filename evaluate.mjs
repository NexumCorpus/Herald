import assert from 'node:assert/strict';
import {createLineageIndex} from './lineage.mjs';
import {scoreSemanticHoldout as scoreFirst} from './semantic-holdout.mjs';
import {scoreSemanticHoldout as scoreSecond} from './semantic-holdout-round2.mjs';
import {scoreSemanticHoldout as scoreThird,semanticHoldout} from './semantic-holdout-round3.mjs';

const route=semantic=>({history,links,question})=>
 createLineageIndex(history,links,{semantic}).recall(question);
const scoreBoth=score=>({lexical:score(route(false)).counts,layered:score(route(true)).counts});
const diagnostic=scoreBoth(scoreFirst), diagnostic2=scoreBoth(scoreSecond), heldOut=scoreBoth(scoreThird);
for(const result of [diagnostic,diagnostic2,heldOut])for(const run of Object.values(result)){
 assert.equal(run.error,0);
 assert.equal(run.falseVerified,0);
 assert.equal(run.wrongEvidence,0);
}

const assisted={needed:0,offered:0,correctChoicePresent:0,unsupportedOffered:0};
for(const {history,links,question,expectedIds} of semanticHoldout){
 const index=createLineageIndex(history,links);
 const auto=index.recall(question);
 if(auto.status==='verified')continue;
 const proposal=index.suggestRecall(question);
 if(!expectedIds){if(proposal.status==='clarification')assisted.unsupportedOffered++;continue;}
 assisted.needed++;
 if(proposal.status!=='clarification')continue;
 assisted.offered++;
 const right=proposal.choices.some(choice=>{
  const {ticket}=index.suggestRecall(question);
  const selected=index.confirmRecall(ticket,choice.id);
  return JSON.stringify(selected.records?.map(row=>row.messageId))===JSON.stringify(expectedIds);
 });
 if(right)assisted.correctChoicePresent++;
 index.cancelClarification(proposal.ticket);
}
console.log(JSON.stringify({diagnostic,diagnostic2,heldOut,assisted},null,2));
