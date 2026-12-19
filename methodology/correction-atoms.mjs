const rules=[
 {field:'start time',rx:/\b(?:(?:the )?(?:new|updated|corrected) start time is|(?:the )?start time is now)\s+(1[0-2]:[0-5]\d\s(?:a\.m\.|p\.m\.)|[1-9]:[0-5]\d\s(?:a\.m\.|p\.m\.))(?=\s|$)/g},
 {field:'meeting location',rx:/\b(?:(?:the )?(?:new|updated|corrected) meeting location is|(?:the )?meeting location is now)\s+([A-Z][a-z]{2,24}\s(?:Room|Hall))(?=[\s.!]|$)/g},
];
export function correctionAtom(p){
 if(!p||p.audience!=='owner-backstage'||p.scene||p.replyContext||p.turnCue)return null;
 const t=p.text;
 if(typeof t!=='string'||t.length>550||!/\b(?:draft|write) (?:a|the) (?:message|update)\b/i.test(t)||/[?"`]/.test(t)||/\b(?:if|might|maybe|not sure|tentative|or|instead of|private|backstage)\b/i.test(t))return null;
 const hits=rules.flatMap(({field,rx})=>[...t.matchAll(rx)].map(m=>({field,value:m[1]})));
 return hits.length===1?hits[0]:null;
}
export function checkAtom(draft,fact){
 if(!fact||typeof draft!=='string'||draft.length>150||/[\n?!]|\b(?:not|maybe|tentative|cancelled|canceled|will send)\b/i.test(draft))return false;
 const occurrences=fact.field==='start time'
 ? [...draft.matchAll(/\b(?:1[0-2]|[1-9]):[0-5]\d\s(?:a\.m\.|p\.m\.)/gi)]
 : [...draft.matchAll(/\b[A-Z][a-z]{2,24}\s(?:Room|Hall)\b/g)];
 return occurrences.length===1&&occurrences[0][0]===fact.value&&draft.includes(fact.field);
}
export function atomMessages(fact){
 return [{role:'system',content:'You are Ava. Write one short, usable announcement. State the field and corrected value exactly in a declarative sentence. No other facts, no recommendation to send it, no added location or time. Keep the language natural.'},{role:'user',content:JSON.stringify(fact)}];
}
