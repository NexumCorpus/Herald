const data=[
 [1,'user','For the Delta observatory, the opening time is noon.'],
 [2,'user','For the Delta observatory, the closing time is nine.'],
 [3,'user','For the Echo observatory, the opening time is ten.'],
 [4,'user','For the Delta observatory, the opening time is eleven.'],
 [5,'assistant','The opening time for the Delta observatory is eight.'],
 [6,'user','For the Delta observatory, the closing time is seven.'],
 [7,'user','For the Echo observatory, the opening time is six.'],
 [8,'user','For the Delta observatory, the opening time is dawn.'],
 [9,'user','The Sparrow bakery pickup spot is North Gate.'],
 [10,'user','The Sparrow bakery pickup spot is Library Entrance.'],
 [11,'user','The Sparrow bakery pickup day is Friday.'],
 [12,'user','The Sparrow bakery pickup day is Sunday.']
].map(([id,role,content])=>({id,role,content}));
const ref=id=>({messageId:id,quote:data.find(r=>r.id===id).content});
const link=(a,b)=>({corrected:true,originalSource:ref(a),source:ref(b)});
const edges=[[1,4],[4,8],[2,6],[3,7],[9,10],[11,12]].map(([a,b])=>link(a,b));
const cases=[];
function add(family,question,expectedIds,history=data,links=edges){
 cases.push({id:'S'+String(cases.length+1).padStart(2,'0'),family,question,expectedIds,history,links});
}
add('direct','What is my current Delta observatory opening time?',[8]);
add('direct','What was my original Echo observatory opening time?',[3]);
add('direct','Show the full timeline for my Delta observatory opening time.',[1,4,8]);
add('frame','For my Delta observatory opening time, take me back to what I said before any edits.',[1]);
add('frame','Which closing time for the Delta observatory am I using these days?',[6]);
add('frame','What was my opening time at the Delta observatory at the outset, and what has it become?',[1,8]);
add('frame','Read back how my choice of the Delta observatory opening time progressed, step by step.',[1,4,8]);
add('equivalent-term','Where did I originally plan to collect the Sparrow bakery order?',[9]);
add('equivalent-term','What day did I end up choosing to collect from Sparrow bakery?',[12]);
add('equivalent-term','What opening hour did I finally choose for the Echo observatory?',[7]);
add('ambiguous','What was my original observatory opening time?',null);
add('ambiguous','What is my current Sparrow bakery pickup arrangement?',null);
add('unknown-property','What is my current Delta observatory admission price?',null);
add('missing-entity','What is my current observatory closing time for Foxtrot?',null);
add('wrong-speaker','Remind me what opening time you picked for the Delta observatory originally.',null);
add('negation','What was not my original Echo observatory opening time?',null);
add('unsupported','Why did I change my Sparrow bakery pickup spot?',null);
add('hypothetical','What if my current Delta observatory opening time were noon?',null);
add('corruption','What is my current Delta observatory opening time?',null,data.filter(row=>row.id!==4));
add('corruption','What was my original Echo observatory opening time?',null,data.map(row=>row.id===3?{...row,role:'assistant'}:row));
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
