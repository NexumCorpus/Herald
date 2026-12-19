import {createKernel} from './kernel.mjs';

const MAX_STEPS=8192;
const KEY=/^[a-z][a-z0-9_-]{0,63}$/;
const allowed=new Set(['reset','snapshot','gap','prepare','commit']);
const info=(o,x)=>Object.prototype.hasOwnProperty.call(o,x);
function stepProof(answer){
 const r={ok:answer?.ok===true&&answer?.status!=='abstain'};
 if(!r.ok)r.code=answer?.code??answer?.reason??'kernel-contract';
 if(r.ok&&Array.isArray(answer.records)){
  r.ids=answer.records.map(x=>x.messageId);
  r.roles=answer.records.map(x=>x.role);
  r.quotes=answer.records.map(x=>x.quote);
 }
 return r;
}
function equal(a,b){
 return a===b||(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i])));
}

/** Deterministic receipt for synthetic programs. Never restores authority from a receipt. */
export function runProgram(program){
 if(program?.kind!=='leviathan-program'||program.v!==1||!KEY.test(program.id??'')||
  !Array.isArray(program.cases)||program.cases.length<1||program.cases.length>256)
   throw new TypeError('Invalid version-one replay program');
 const caseIds=new Set(), trace=[];
 let checked=0;
 for(const c of program.cases){
  if(!KEY.test(c?.id??'')||caseIds.has(c.id)||!Array.isArray(c.steps)||c.steps.length<1||c.steps.length>64)
   throw new TypeError('Invalid case');
  caseIds.add(c.id);
  const worlds=new Map(), binds=new Map(), traceSteps=[];
  for(const s of c.steps){
   if(++checked>MAX_STEPS)throw new RangeError('Program step budget exceeded');
   const {world,packet,ref,bind,expect}=s;
   if(!KEY.test(world??'')||!packet||packet.v!==1||!allowed.has(packet.op)||
    !expect||typeof expect.ok!=='boolean'||Object.keys(expect).some(k=>!['ok','code','ids','roles','quotes'].includes(k)))
    throw new TypeError('Invalid step');
   if(info(packet,'ticket')||(ref!==undefined&&(!KEY.test(ref)||!binds.has(ref)||packet.op!=='commit'))||
    (packet.op==='commit'&&ref===undefined)||(bind!==undefined&&(!KEY.test(bind)||binds.has(bind)||packet.op!=='prepare')))
    throw new TypeError('Invalid ticket reference; use a prior local alias');
   if(expect.ok&&packet.op==='commit'&&(!Array.isArray(expect.ids)||!Array.isArray(expect.roles)||!Array.isArray(expect.quotes)))
    throw new TypeError('Successful commit assertions must check exact source, role and quote');
   if(!expect.ok&&typeof expect.code!=='string')throw new TypeError('Withheld outcomes require an explicit reason');
   if(!worlds.has(world))worlds.set(world,createKernel());
   const wire=ref===undefined?packet:{...packet,ticket:binds.get(ref)};
   const actual=worlds.get(world).dispatch(wire);
   if(bind!==undefined){
    if(!actual?.ok||typeof actual.ticket!=='string')throw new Error('Kernel did not create the expected live ticket');
    binds.set(bind,actual.ticket);
   }
   const outcome=stepProof(actual);
   const pass=Object.keys(expect).every(k=>equal(outcome[k],expect[k]));
   traceSteps.push({world,op:packet.op,pass,expect,outcome});
  }
  trace.push({id:c.id,pass:traceSteps.every(x=>x.pass),steps:traceSteps});
 }
 return {v:1,kind:'leviathan-receipt',program:program.id,ok:trace.every(x=>x.pass),cases:trace.length,checked,
  failed:trace.flatMap(c=>c.steps.filter(x=>!x.pass)).length,trace};
}
