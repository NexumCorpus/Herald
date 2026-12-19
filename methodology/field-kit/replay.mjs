import {readFileSync,statSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
const nope=reason=>({status:'withhold',reason});
function readFixture(input){
 if(statSync(input).size>262144)throw Error('fixture exceeds byte budget');
 const f=JSON.parse(readFileSync(input,'utf8').replace(/^\uFEFF/,''));
 if(f.version!==1||typeof f.claim!=='string'||!Array.isArray(f.cases)||f.cases.length<1||f.cases.length>64)throw Error('unsupported fixture');
 const caseIds=new Set();
 for(const c of f.cases){
  if(!c.id||caseIds.has(c.id)||!c.scope||!c.topic||!c.prepared||!Array.isArray(c.events)||c.events.length>64||
     !['release','withhold'].includes(c.expected?.status))throw Error('invalid case');
  caseIds.add(c.id);
  const ids=new Set();
  for(const e of c.events){
   if(![e.id,e.scope,e.topic,e.role,e.quote].every(x=>typeof x==='string'&&x.length>0&&x.length<=750)||ids.has(e.id))
    throw Error('invalid source record');
   ids.add(e.id);
  }
 }
 return f;
}
function decide(c,mode){
 if(mode==='mute')return nope('always-withhold');
 if(c.gap===true)return nope('source-gap');
 const eligible=e=>e.scope===c.scope&&e.topic===c.topic&&e.role==='owner';
 const records=c.events.filter(eligible);
 let current=records.at(-1);
 if(!current)return nope('no-source');
 if(mode==='mutant'&&c.prepared!=='fresh'&&!eligible(c.events.at(-1))){
  // Deliberate bug: later unrelated activity hides the earlier correction.
  current=records.find(e=>e.id===c.prepared)??current;
 }
 if(c.prepared!=='fresh'&&c.prepared!==current.id)return nope('stale-source');
 return {status:'release',source:{id:current.id,role:current.role,quote:current.quote}};
}
try{
 const args=process.argv.slice(2); let mode='reference',file=new URL('./fixture.json',import.meta.url);
 for(let i=0;i<args.length;i++){
  if(args[i]==='--mutant'||args[i]==='--mute'){if(mode!=='reference')throw Error('one mode only');mode=args[i].slice(2);}
  else if(args[i]==='--fixture'&&args[i+1])file=args[++i];
  else throw Error('usage: node replay.mjs [--mutant|--mute] [--fixture path]');
 }
 const f=readFixture(file);
 const rows=f.cases.map(c=>{
  const observed=decide(c,mode);
  return {case:c.id,expected:c.expected,observed,pass:isDeepStrictEqual(observed,c.expected)};
 });
 const symbolic=[];
 if(f.symbols){
  const {christlike:C,morningStar:M}=f.symbols;
  const plans=C.plans.map(p=>{
   const observed=p.purposePreserved&&C.required.every(x=>p.met.includes(x))?'pass':'withhold';
   return {case:p.id,expected:p.expected,observed,pass:observed===p.expected};
  });
  const target=f.cases.find(c=>c.id===M.caseId);
  if(!target)throw Error('missing holdout case');
  const outcome=decide(target,'mutant').status;
  for(const l of M.leads){
   const observed=l.order<M.revealOrder&&l.prediction!==l.nullPrediction&&l.prediction===outcome?'pass':'withhold';
   symbolic.push({case:l.id,expected:l.expected,observed,pass:outcome===M.mutantObserved&&observed===l.expected});
  }
  symbolic.push(...plans);
 }
 const all=[...rows,...symbolic], failed=all.filter(x=>!x.pass).length;
 console.log(JSON.stringify({version:1,mode,claim:f.claim,ok:failed===0,checked:all.length,failed,rows,symbolic,modelCalls:0},null,2));
 if(failed)process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=2;}
