const data=[
 [101,'user','Bay 7 sump relay is Z9.'],[103,'user','Bay 17 sump relay is H4.'],
 [105,'user','Bay 7 sump relay is Q3.'],[107,'assistant','Bay 7 sump relay is W8.'],
 [109,'user','Bay 17 sump relay is J2.'],[110,'user','Bay 7 sump relay is P5.'],
 [111,'user','Vesper archive delivery is courier.'],[113,'user','Vesper archive delivery is pickup.'],
 [117,'user','Mica exhibit mount is oak.'],[120,'user','Mica exhibit mount is steel.'],
 [121,'user','Mica exhibit access is public.'],[125,'user','Mica exhibit access is invitation only.']
].map(([id,role,content])=>({id,role,content}));
const ref=id=>({messageId:id,quote:data.find(r=>r.id===id).content});
const link=(a,b)=>({corrected:true,originalSource:ref(a),source:ref(b)});
const edges=[[101,105],[105,110],[103,109],[111,113],[117,120],[121,125]].map(([a,b])=>link(a,b));
const cases=[];
function add(family,question,expectedIds,history=data,links=edges){
 cases.push({id:'R'+String(cases.length+1).padStart(2,'0'),family,question,expectedIds,history,links});
}
add('numeric','What is my current Bay 7 sump relay?',[110]);
add('numeric','What is my current Bay 17 sump relay?',[109]);
add('numeric','What is my current Bay 1 sump relay?',null);
add('numeric-omitted','What is my current bay sump relay?',null);
add('numeric-paraphrase','Before revisions, what had I written down for the Bay 7 sump relay?',[101]);
add('rare-paraphrase','Which Vesper archive delivery option did I end up sticking with?',[113]);
add('rare-control','What was my original Vesper archive delivery?',[111]);
add('rare-omitted','What was my original archive insurance?',null);
add('rare-mismatch','What was my original Vespar archive delivery?',null);
add('two-endpoints','For the Mica exhibit mount, what was my starting choice versus the one I kept?',[117,120]);
add('sequence','List my changes to the Bay 7 sump relay from earliest to most recent, including the starting point.',[101,105,110]);
add('paraphrase','What did I finally land on for Mica exhibit access?',[125]);
add('negation','What is my current Mica exhibit access?', [125]);
add('negation','What is not my current Mica exhibit access?',null);
add('negation','What is my current Bay 7 sump relay, not my Bay 17 sump relay?',[110]);
add('wrong-speaker','What did you originally suggest for the Bay 7 sump relay?',null);
add('unsupported','When did I decide on my current Mica exhibit mount?',null);
add('ambiguous','What was my original Mica exhibit choice?',null);
add('omitted','What was my original choice?',null);
add('omitted','What is my current Bay 7 sump hose diameter?',null);
add('corrupt-middle','What is my current Bay 7 sump relay?',null,data.filter(r=>r.id!==105));
add('corrupt-tail','What is my current Bay 7 sump relay?',null,data,edges.map((e,i)=>i===1?{...e,source:{...e.source,quote:'wrong bytes'}}:e));
add('fork','What is my current Bay 7 sump relay?',null,data,[...edges,link(101,110)]);
add('corrupt-speaker','What is my current Mica exhibit access?',null,data.map(r=>r.id===125?{...r,role:'assistant'}:r));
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
