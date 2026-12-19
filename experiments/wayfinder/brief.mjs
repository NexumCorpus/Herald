import {createOrderedRecallIngress} from '../../leviathan/ordered-ingress.mjs';

/** Offline I/O-free research seam. Caller authorizes the owner snapshot and labels the rehearsal. */
export function wayfinderBrief({stream,snapshot,topic,rehearsal,question}){
 if(typeof topic!=='string'||topic.length>160||typeof rehearsal!=='string'||rehearsal.length>400||
  typeof question!=='string'||question.length>900)throw new TypeError('Fixture exceeds brief limits');
 const x=createOrderedRecallIngress({stream,initial:snapshot});
 const query='What was the first choice and what is current for '+topic+'?';
 const p=x.consumer.prepare({turn:'evidence',query});
 if(p.status==='pending')x.consumer.release({turn:'evidence',ticket:p.ticket});
 const proof=x.consumer.emitted()[0];
 const scope=proof?{kind:'verified-owner-lineage',basis:proof.records.map(r=>({source:r.messageId,quote:r.quote}))}:
  {kind:'unresolved-owner-lineage',reason:p.reason??'no-current-admissible-source'};
 // No suggested conclusion or creative action comes from the proof layer.
 return {scope,imagined:{kind:'rehearsal-only',quote:rehearsal},task:question};
}
