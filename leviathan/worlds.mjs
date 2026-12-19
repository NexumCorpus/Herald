// Synthetic public examples. Expectations are written independently of replies.
const names=['alder','beech','cedar','elm','fir','gorse','hazel','juniper'];
const w=(op,options)=>({v:1,op,stream:'shared-name',...options});
const step=(world,op,options,expect={ok:true},extra={})=>({world,packet:w(op,options),expect,...extra});
const row=(id,content,role='user')=>({id,role,content});
const edge=(a,b)=>({corrected:true,originalSource:{messageId:a.id,quote:a.content},source:{messageId:b.id,quote:b.content}});
const snap=(seq,history,ownerMemories)=>({seq,history,ownerMemories});
const proof=b=>({ok:true,ids:[b.id],roles:[b.role],quotes:[b.content]});
const fail=code=>({ok:false,code});
const ask=n=>`What is current for ${n} dock repainting?`;
const start=(world,seq,a,b)=>step(world,'reset',snap(seq,[a,b],[edge(a,b)]));
const prepare=(world,query,bind)=>step(world,'prepare',{turn:'turn-one',query},{ok:true},{bind});
const done=(world,ref,expect)=>step(world,'commit',{turn:'turn-one'},expect,{ref});
function fixtures(n,offset=0){
 return [row(offset+1,`${n} dock repainting: choose violet.`),row(offset+2,`${n} dock repainting: choose copper.`)];
}
export function counterworlds(codes){
 return {v:1,kind:'leviathan-program',id:'leviathan-counterworlds',cases:names.flatMap(n=>{
  const [a,b]=fixtures(n),[c,d]=fixtures(n,50);
  const x=row(8,`${n} locker fittings: switch to felt.`),y=row(9,`${n} locker fittings: switch to wool.`);
  const role={...b,role:'assistant'};
  const later=row(11,`${n} dock repainting: choose lime.`);
  const variants=[
   ['no-change',[],proof(b)],
   ['unrelated-plus-echo',[step('live','snapshot',snap(11,[a,b,x,y,row(10,b.content,'assistant')],[edge(a,b),edge(x,y)]))],proof(b)],
   ['same-words-new-candidate',[step('live','snapshot',snap(11,[a,b,c,d],[edge(a,b),edge(c,d)]))],fail(codes.ambiguity)],
   ['same-words-wrong-speaker',[step('live','snapshot',snap(11,[a,role],[edge(a,b)]))],fail(codes.invalid)],
   ['changed-current',[step('live','snapshot',snap(11,[a,b,later],[edge(a,b),edge(b,later)]))],fail(codes.changed)],
   ['source-gap',[step('live','gap',{seq:12})],fail(codes.gap)],
  ];
  return variants.map(([name,between,expect])=>({id:n+'-'+name,steps:[start('live',10,a,b),
   prepare('live',ask(n),'issued'),...between,done('live','issued',expect)]}));
 })};
}
export function mergedHistories(codes){
 return {v:1,kind:'leviathan-program',id:'leviathan-crossworlds',cases:names.map(n=>{
  const [a,b]=fixtures(n),[c,d]=fixtures(n,50);
  return {id:n+'-indistinguishable-text',steps:[
   start('left',10,a,b), start('right',10,c,d),prepare('left',ask(n),'left-proof'),prepare('right',ask(n),'right-proof'),
   done('right','left-proof',fail(codes.foreign)),done('left','right-proof',fail(codes.foreign)),
   done('left','left-proof',proof(b)),done('right','right-proof',proof(d)),
   done('left','left-proof',fail(codes.foreign)),done('right','right-proof',fail(codes.foreign)),
  ]};
 })};
}


/** Binary history tree. Bits change snapshots, not just labels on equal requests. */
export function binaryHistories(codes,{depth=8,gapMode=false}={}){
 if(!Number.isSafeInteger(depth)||depth<1||depth>8)throw new RangeError('Fixture depth must be 1..8');
 const n='larch',[a,b]=fixtures(n),[c,d]=fixtures(n,50);
 const cases=Array.from({length:2**depth},(_,mask)=>{
  const bits=mask.toString(2).padStart(depth,'0');
  const seq=10;
  let competitor=false, gap=false;
  const steps=[start('live',seq,a,b),prepare('live',ask(n),'issued')];
  for(const [i,bit] of [...bits].entries()){
   const clock=seq+i+1;
   if(gapMode&&i===Math.floor(depth/2)&&bit==='1'){
    gap=true;steps.push(step('live','gap',{seq:clock}));continue;
   }
   if(bit==='1')competitor=!competitor;
   // Every path carries a visible but irrelevant history stamp. Do not
   // collapse distinct paths merely because their final answer matches.
   const stamp=row(100+i,`Archive sample ${i+1} is ${bit==='1'?'rimward':'inward'}.`);
   const h=competitor?[a,b,c,d,stamp]:[a,b,stamp];
   const links=competitor?[edge(a,b),edge(c,d)]:[edge(a,b)];
   steps.push(step('live','snapshot',snap(clock,h,links),gap?fail(codes.resetRequired):{ok:true}));
  }
  steps.push(done('live','issued',gap?fail(codes.gap):competitor?fail(codes.ambiguity):proof(b)));
  return {id:'path-'+bits,steps};
 });
 return {v:1,kind:'leviathan-program',id:gapMode?'leviathan-binary-gaps':'leviathan-binary-routing',cases};
}
