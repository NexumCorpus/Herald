const day='(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)';
const explicit=new RegExp(String.raw`\b(?:the )?(?:(?:new|updated|corrected|actual) deadline is|deadline (?:is now|moved to))\s+(${day})(?=[\s,.!?]|$)`,'gi');
const preciseAsk=/\b(?:what should (?:I|we) say first|draft (?:a|the) (?:message|update)|write (?:a|the) (?:message|update))\b/i;
export function deadlineEvidence(packet){
 if(packet?.audience!=='owner-backstage'||packet.scene||packet.turnCue||packet.replyContext)return null;
 const t=packet.text;
 if(typeof t!=='string'||t.length>600||!preciseAsk.test(t)||/["`]|\b(?:if|maybe|whether|not sure|hypothetical|quote|private|backstage|roleplay)\b/i.test(t))return null;
 const matches=[...t.matchAll(explicit)];if(matches.length!==1)return null;
 const v=matches[0][1];return v[0].toUpperCase()+v.slice(1).toLowerCase();
}
export function canSendDraft(draft,value){
 if(typeof draft!=='string'||!value||/[\uFFFD]|\b(?:Ava:|as an AI|remind (?:them|everyone) that)\b/i.test(draft))return false;
 const days=[...draft.matchAll(new RegExp(String.raw`\b${day}\b`,'gi'))].map(m=>m[0].toLowerCase());
  if(days.length!==1||days[0]!==value.toLowerCase()||/[?]|\b(?:not|never|might|could|maybe|tentative|unless|cancelled|canceled)\b/i.test(draft))return false;
 const statement=new RegExp('\\bdeadline (?:is (?:now |set for )?|(?:has )?(?:been )?moved to |will be |is on )'+value+'\\b','i');
 return statement.test(draft);
}
export function draftMessages(value){
 return [{role:'system',content:'You are Ava. Write one short, usable message that a person can send to announce a changed deadline. Lead with the new deadline stated exactly. No advice about what to write, no added reason, time, or speaker label. Natural wording.'},{role:'user',content:JSON.stringify({newDeadline:value})}];
}
