const int=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
const pair=(a,b)=>[a,b].sort((x,y)=>x-y);
function setup(spec){
 const {glyphs,affordance,target,tick}=spec??{};
 if(!Array.isArray(glyphs)||!int(glyphs.length,3,32)||
  new Set(glyphs).size!==glyphs.length||glyphs.some(x=>typeof x!=='string'||x.length<1||x.length>16)||
  !['rotate','addressable-light','global-light','fixed'].includes(affordance)||!int(tick,1,60)||
  !Array.isArray(target)||target.length!==2||target[0]===target[1]||
  target.some(i=>!int(i,0,glyphs.length-1)))throw new TypeError('Invalid declared wheel');
 return {glyphs:[...glyphs],affordance,target:pair(...target),tick};
}
const eq=(a,b)=>a[0]===b[0]&&a[1]===b[1];
function reachable(s){
 const n=s.glyphs.length;
 if(s.affordance==='rotate')return Array.from({length:n},(_,i)=>pair(i,(i+1)%n));
 if(s.affordance==='addressable-light')return Array.from({length:n},(_,i)=>
  Array.from({length:n-i-1},(_,j)=>[i,i+j+1])).flat();
 return [[0,1]];
}

export function planPairing(spec){
 const s=setup(spec), possible=reachable(s),initial=[0,1];
 if(eq(initial,s.target))return {status:'withhold',reason:'same-pair',reachablePairs:possible.length};
 if(!possible.some(p=>eq(p,s.target)))
  return {status:'withhold',reason:'target-unreachable-with-declared-affordance',reachablePairs:possible.length};
 if(s.affordance==='rotate'){
  const size=s.glyphs.length, k=possible.findIndex(p=>eq(p,s.target));
  const turns=k<=size/2?k:k-size;
  return {status:'plan',tick:s.tick,actions:[{op:'offset',steps:turns}],before:initial,after:s.target,reachablePairs:possible.length};
 }
 return {status:'plan',tick:s.tick,actions:[{op:'select',indices:s.target}],before:initial,after:s.target,reachablePairs:possible.length};
}

/** Check a physical action trace independently of the planner’s enumerator. */
export function verifyPairing(spec,plan){
 const s=setup(spec),n=s.glyphs.length;
 if(plan?.status!=='plan'||plan.tick!==s.tick||!Array.isArray(plan.actions)||plan.actions.length<1||plan.actions.length>32||
   !Array.isArray(plan.before)||plan.before.length!==2||!eq(plan.before,[0,1])||
   !Array.isArray(plan.after)||plan.after.length!==2)return false;
 let offset=0,selected=[0,1],lit=true;
 for(const a of plan.actions){
  if(s.affordance==='rotate'&&a?.op==='offset'&&int(a.steps,-n,n)&&a.steps!==0){
   offset=(offset+a.steps+n)%n;
  }else if(s.affordance==='addressable-light'&&a?.op==='select'&&Array.isArray(a.indices)&&a.indices.length===2&&
   a.indices[0]!==a.indices[1]&&a.indices.every(i=>int(i,0,n-1))){
   selected=pair(...a.indices);
  }else if(s.affordance==='global-light'&&a?.op==='toggle'){
   lit=!lit;
  }else return false;
 }
 if(!lit)return false;
 const end=s.affordance==='rotate'?pair(offset,(offset+1)%n):selected;
 return !eq(end,[0,1])&&eq(end,s.target)&&eq(end,plan.after);
}
