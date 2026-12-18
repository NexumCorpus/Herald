// Frozen independent evaluation. All messages and topics are synthetic.
const row=(id,role,content)=>({id,role,content});
const data=[
 row(11,'user','My lantern finish is brass.'),row(12,'user','My kettle finish is nickel.'),
 row(13,'assistant','You chose iron for the lantern finish.'),row(14,'user','Correction: my lantern finish is copper.'),
 row(16,'user','My kettle finish is now enamel.'),row(19,'user','Update: my lantern finish is pewter.'),
 row(20,'assistant','The lantern finish is platinum.'),row(24,'user','My lantern delivery date is Friday.'),
 row(28,'user','My lantern delivery date is Monday instead.')
];
const ref=(id)=>({messageId:id,quote:data.find(r=>r.id===id).content});
const link=(a,b)=>({corrected:true,originalSource:ref(a),source:ref(b)});
const edges=[link(11,14),link(12,16),link(14,19),link(24,28)];
const cases=[];
function add(family,question,expectedIds,history=data,links=edges){
 cases.push({id:'H'+String(cases.length+1).padStart(2,'0'),family,question,expectedIds,history,links});
}
add('control','What was my original kettle finish?',[12]);
add('control','What is my current lantern finish?',[19]);
add('paraphrase','Before I changed my mind, which kettle finish had I picked?',[12]);
add('paraphrase','Which lantern finish did I ultimately go with?',[19]);
add('paraphrase','What did I pencil in for the lantern delivery date to begin with?',[24]);
add('paraphrase','Which lantern delivery date stands after my revision?',[28]);
add('two-endpoints','What lantern finish did I start with and which one stuck?',[11,19]);
add('sequence','Walk me through every revision to my lantern finish, in order.',[11,14,19]);
add('owner-not-echo','What lantern finish did I settle on?',[19]);
add('ambiguous','What was my original finish?',null);
add('ambiguous','What was my original lantern decision?',null);
add('missing-attribute','What is my current lantern purchase price?',null);
add('missing-topic','What is my current teapot handle material?',null);
add('wrong-intent','Why did I change the lantern finish?',null);
add('wrong-speaker','What lantern finish did you originally recommend?',null);
add('wrong-speaker','Which lantern finish does the assistant currently favor?',null);
add('broken-quote','What is my current lantern finish?',null,data,edges.map((e,i)=>i===2?{...e,source:{...e.source,quote:'My lantern finish is tin.'}}:e));
add('broken-role','What is my current lantern finish?',null,data.map(r=>r.id===19?{...r,role:'assistant'}:r));
add('duplicate-id','What is my original kettle finish?',null,[...data,row(12,'user','My kettle finish is plastic.')]);
add('missing-source','What is my current lantern delivery date?',null,data.filter(r=>r.id!==28));
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
export const semanticHoldout=freeze(cases);
export function scoreSemanticHoldout(route){
 const counts={exact:0,missed:0,safeAbstain:0,falseVerified:0,wrongEvidence:0,error:0};
 const cases=semanticHoldout.map(({id,family,question,history,links,expectedIds})=>{
  let outcome;
  try{
   const reply=route({question,history,links});
   if(reply?.status==='abstain')outcome=expectedIds?'missed':'safeAbstain';
   else if(reply?.status!=='verified')outcome='error';
   else if(!expectedIds)outcome='falseVerified';
   else{
    const rows=reply.records;
    outcome=Array.isArray(rows)&&rows.length===expectedIds.length&&rows.every((r,i)=>r.messageId===expectedIds[i]&&r.role==='user'&&history.some(h=>h.id===r.messageId&&h.role===r.role&&h.content===r.quote))?'exact':'wrongEvidence';
   }
  }catch{outcome='error';}
  counts[outcome]++; return {id,family,outcome};
 });
 return {counts,cases};
}
