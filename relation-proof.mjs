/** Explicit, bounded text relations. No model, storage, connector, or tool calls. */
const LIMIT=2**40;
const LABEL='[A-Za-z][A-Za-z0-9_-]{0,23}';
const command=new RegExp('^!relation (points|precedes|watches|touches) (out|in) ('+LABEL+') ([1-9][0-9]{0,12})$');
const forms={
 points:[[' points to ',false],[' is pointed to by ',true]],
 precedes:[[' precedes ',false],[' follows ',true],[' is followed by ',false],[' is preceded by ',true]],
 watches:[[' watches ',false],[' is watched by ',true]],
 touches:[[' touches ',false]],
};
const stop=(reason)=>({status:'abstain',reason});
function parse(text){
 if(typeof text!=='string'||!/^!relation(?:[ \r\n\t]|$)/.test(text))return null;
 if(text.length>12000)return stop('input-too-large');
 const lines=text.split('\n');
 const clean=s=>s.endsWith('\r')?s.slice(0,-1):s;
 const header=command.exec(clean(lines[0]));
 if(!header||lines.length<2||lines.length>131)return stop('invalid-command');
 const [_,type,dir,start,hopsText]=header;
 const hops=Number(hopsText);
 if(hops>LIMIT)return stop('hop-limit');
 if(lines.at(-1)==='')lines.pop();
 const rules=forms[type].map(([f,invert])=>[new RegExp('^('+LABEL+')'+f+'('+LABEL+')[.;]?$'),invert]);
 const adjacency=new Map();
 const byLine=new Map();
 const add=(u,v,ref)=>{
  if(!adjacency.has(u))adjacency.set(u,new Map());
  const out=adjacency.get(u);
  if(!out.has(v))out.set(v,[]);
  out.get(v).push(ref);
 };
 let offset=lines[0].length+1;
 for(let i=1;i<lines.length;i++){
  const txt=clean(lines[i]);
  let found=false;
  for(const [rule,invert] of rules){
   const m=rule.exec(txt);
   if(!m)continue;
   const [u,v]=invert!== (dir==='in')?[m[2],m[1]]:[m[1],m[2]];
   const ref={line:i+1,start:offset,end:offset+txt.length};
   byLine.set(ref.line,{ref,u,v});
   add(u,v,ref);
   if(type==='touches'&&u!==v)add(v,u,ref);
   found=true;break;
  }
  if(!found)return stop('unsupported-fact');
  offset+=lines[i].length+1;
 }
 return {type,dir,start,hops,adjacency,byLine};
}

function one(adj,n){
 const out=adj.get(n);
 if(!out?.size)throw new Error('missing-edge');
 if(out.size!==1)throw new Error('ambiguous-edge');
 return out.entries().next().value;
}

function sameQuestion(g,p){
 return g.type===p.relation&&g.dir===p.direction&&g.start===p.start&&g.hops===p.hops;
}

function indexReusable(g,prior){
 const bank=new Map();
 const valid=[];
 let guards=0,changed=0;
 if(prior?.status!=='proved'||!sameQuestion(g,prior))return {bank,valid,guards,changed};
 for(const [i,s] of prior.proof.nodes.entries()){
  if(s.power===0){
   guards++;
   const choices=g.adjacency.get(s.from);
   const refs=choices?.size===1?choices.get(s.to):null;
   if(!refs?.length){changed++;continue;}
   valid[i]={...s,source:refs[0]};
  }else if(valid[s.left]&&valid[s.right]){
   // This composition was verified in the previous snapshot; keeping both
   // endpoints and both lengths fixes its conclusion in the new one.
   valid[i]=s;
  }
  if(valid[i])bank.set(s.from+':'+s.power,i);
 }
 return {bank,valid,guards,changed};
}

function proveParsed(g,reusable=indexReusable(g,null)){
 const nodes=[], memo=new Map(), roots=[];
 let reusedNodes=0,builtNodes=0;
 const work=()=>({guardsChecked:reusable.guards,changedGuards:reusable.changed,
  reusableNodes:reusable.bank.size,reusedNodes,builtNodes});
 function save(p,key){
  const id=nodes.push(p)-1;
  memo.set(key,id);
  return id;
 }
 function emit(old){
  const n=reusable.valid[old];
  const key=n.from+':'+n.power;
  if(memo.has(key))return memo.get(key);
  const copy=n.power?{...n,left:emit(n.left),right:emit(n.right)}:{...n,source:{...n.source}};
  reusedNodes++;
  return save(copy,key);
 }
 function jump(from,k){
  const key=from+':'+k;
  if(memo.has(key))return memo.get(key);
  if(reusable.bank.has(key))return emit(reusable.bank.get(key));
  let node;
  if(k===0){
   const [to,refs]=one(g.adjacency,from);
   node={from,to,power:0,source:refs[0]};
  }else{
   const left=jump(from,k-1);
   const right=jump(nodes[left].to,k-1);
   node={from,to:nodes[right].to,power:k,left,right};
  }
  builtNodes++;
  return save(node,key);
 }
 try{
  let n=g.start, remaining=g.hops,k=0;
  while(remaining){
   if(remaining%2===1){const id=jump(n,k);roots.push(id);n=nodes[id].to;}
   remaining=Math.floor(remaining/2);k++;
  }
  return {proof:{status:'proved',relation:g.type,direction:g.dir,start:g.start,hops:g.hops,
   answer:n,proof:{nodes,roots}},work:work()};
 }catch(e){
  if(e.message==='missing-edge'||e.message==='ambiguous-edge')return {proof:stop(e.message),work:work()};
  throw e;
 }
}

export function solveRelation(text){
 const g=parse(text);
 if(!g||g.status==='abstain')return g;
 return proveParsed(g).proof;
}

/**
 * Two explicitly supplied snapshots, not chat history or an incremental
 * world state. The prior proof is computed and verified from priorText,
 * never accepted from caller-supplied JSON.
 */
export function createRelationCheckpoint(priorText){
 const prior=solveRelation(priorText);
 const earlier=prior?.status==='proved'&&verifyRelation(priorText,prior)?prior:null;
 const was=earlier?.answer??null;
 return Object.freeze({check(currentText){
  const g=parse(currentText);
  if(!g||g.status==='abstain')return {status:'withheld',priorAnswer:was,current:g??stop('invalid-current-command'),work:null};
  const {proof,work}=proveParsed(g,indexReusable(g,earlier));
  if(proof.status!=='proved')return {status:'withheld',priorAnswer:was,current:proof,work};
  if(!verifyRelation(currentText,proof))return {status:'withheld',priorAnswer:was,current:stop('invalid-current-proof'),work};
  const comparable=earlier!==null&&sameQuestion(g,earlier);
  return {status:!comparable?'fresh':proof.answer===was?'unchanged':'changed',
   priorAnswer:was,current:proof,work};
 }});
}
export function compareRelationSnapshots(priorText,currentText){
 return createRelationCheckpoint(priorText).check(currentText);
}

/** Validate the certificate, not just its final answer; never invoke the producer. */
export function verifyRelation(text,result){
 const g=parse(text);
 if(!g||g.status==='abstain'||result?.status!=='proved')return false;
 if(result.relation!==g.type||result.direction!==g.dir||result.start!==g.start||result.hops!==g.hops)return false;
 const {nodes,roots}=result.proof??{};
 if(!Array.isArray(nodes)||!Array.isArray(roots)||!roots.length||nodes.length>11000||roots.length>41)return false;
 const validRef=(r,i)=>Number.isSafeInteger(r)&&r>=0&&r<i;
 const seen=new Set();
 for(let i=0;i<nodes.length;i++){
  const p=nodes[i];
  if(!p||!Number.isSafeInteger(p.power)||p.power<0||p.power>40||seen.has(p.from+':'+p.power))return false;
  seen.add(p.from+':'+p.power);
  if(p.power===0){
   const outs=g.adjacency.get(p.from);
   if(outs?.size!==1||!outs.get(p.to)?.some(s=>s.line===p.source?.line&&s.start===p.source.start&&s.end===p.source.end))
    return false;
  }else{
   if(!validRef(p.left,i)||!validRef(p.right,i))return false;
   const a=nodes[p.left],b=nodes[p.right];
   if(a.from!==p.from||a.to!==b.from||b.to!==p.to||a.power!==p.power-1||b.power!==p.power-1)return false;
  }
 }
 let n=g.start,h=0;
 const reachable=new Set();
 const visit=i=>{
  if(reachable.has(i))return;reachable.add(i);
  const t=nodes[i];if(t.power>0){visit(t.left);visit(t.right);}
 };
 for(const i of roots){
  if(!validRef(i,nodes.length)||nodes[i].from!==n)return false;
  n=nodes[i].to;h+=2**nodes[i].power;visit(i);
 }
 return n===result.answer&&h===g.hops&&reachable.size===nodes.length;
}

function relationDiffCommand(text){
 const prefix=/^!relation-diff\r?\n/.exec(text);
 if(!/^!relation-diff(?:[ \r\n\t]|$)/.test(text))return null;
 if(!prefix||text.length>24200)return {content:'Supply two explicit relation snapshots separated by a line containing only --- after ---.',relationDiff:{status:'withheld'}};
 const snapshots=text.slice(prefix[0].length).split(/\r?\n--- after ---\r?\n/);
 if(snapshots.length!==2)return {content:'Supply exactly two relation snapshots separated by --- after ---.',relationDiff:{status:'withheld'}};
 const result=compareRelationSnapshots(...snapshots);
 if(result.status==='withheld')return {content:'I can’t establish the current answer: '+result.current.reason.replaceAll('-',' ')+'.',
  relationDiff:result};
 const current='**'+result.current.answer+'**';
 const content=result.status==='changed'?'The answer changed from **'+result.priorAnswer+'** to '+current+'.':
  result.status==='unchanged'?'The answer is still '+current+'.':'The answer to the current query is '+current+'.';
 return {content:content+' Verified against the current snapshot; '+result.work.reusedNodes+' proof nodes reused.',
  relationDiff:result};
}

export function relationCommand(text,context){
 if(context?.enabled!==true||context?.discordEvidence!==undefined||context?.discordDelivery!==undefined
    ||context?.discordReadRelay!==undefined)return null;
 if(typeof text==='string'){
  const diff=relationDiffCommand(text);
  if(diff)return diff;
 }
 const result=solveRelation(text);
 if(!result)return null;
 if(result.status==='proved'){
  if(!verifyRelation(text,result))return {content:'I couldn’t verify the relation proof.',relation:stop('invalid-proof')};
  return {content:'**'+result.answer+'** after '+result.hops+' directed step'+(result.hops===1?'':'s')+
    '. Verified from the supplied lines ('+result.proof.nodes.length+' proof nodes).',relation:result};
 }
 return {content:'I can’t establish that relation: '+result.reason.replaceAll('-',' ')+
   '. Specify one relation and a finite count, with one literal fact per line.',relation:result};
}


/** Same local NDJSON envelope as the chat endpoint, without touching chat history. */
export function writeRelationTurn(input,response,now=()=>new Date().toISOString()){
 const r=relationCommand(input.content,input);
 if(!r)return false;
 response.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store'});
 response.end(JSON.stringify({type:'done',requestId:input.requestId,
  message:{role:'assistant',content:r.content,sources:[],createdAt:now()},relation:r.relation,relationDiff:r.relationDiff})+'\n');
 return true;
}
