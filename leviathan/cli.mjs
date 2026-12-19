import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runProgram} from './replay.mjs';
import {reviewArchivedWeight} from './weight-review.mjs';
import {counterworlds,mergedHistories,binaryHistories} from './worlds.mjs';

const codes={ambiguity:'ambiguous-topic',invalid:'invalid-lineage',changed:'selected-evidence-changed',
 gap:'SOURCE_GAP',foreign:'STALE_TICKET',resetRequired:'RESET_REQUIRED'};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=()=>{process.exitCode=1;};
const output=x=>console.log(JSON.stringify(x,null,2));
const load=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const [sub,...args]=process.argv.slice(2);
function summary(p){
 const r=runProgram(p);
 // Each executed path includes its own ordered observations and exact outcome.
 const traceHash=hash(r.trace);
 const terminals=r.trace.map(c=>c.steps.at(-1).outcome);
 const allowed=terminals.filter(x=>x.ok).length;
 const pathBodies=new Set(p.cases.map(c=>JSON.stringify(c.steps)));
 if(pathBodies.size!==p.cases.length)throw new Error('Duplicate executable histories');
 return {id:p.id,cases:r.cases,operations:r.checked,passed:r.ok,failed:r.failed,
  distinctInputPaths:pathBodies.size,distinctTerminalOutcomes:new Set(terminals.map(x=>JSON.stringify(x))).size,
  finalReleased:allowed,finalWithheld:terminals.length-allowed,
  programHash:hash(p),traceHash,
  ...(r.ok?{}:{counterexamples:r.trace.filter(c=>!c.pass).slice(0,3)})};
}
function checkpoint(){
 const depth=8, count=2**depth;
 const seed=summary(counterworlds(codes));
 const crossing=summary(mergedHistories(codes));
 const routing=summary(binaryHistories(codes,{depth}));
 const gaps=summary(binaryHistories(codes,{depth,gapMode:true}));
 // Independent outcome counts: routing is bit parity. A gap in the fixed
 // midpoint bit excludes half the paths; parity splits the remainder.
 const weight=reviewArchivedWeight();
 const ok=weight.verdict==='reject'&&[seed,crossing,routing,gaps].every(r=>r.passed)&&
  routing.cases===count&&routing.finalReleased===count/2&&
  gaps.cases===count&&gaps.finalReleased===count/4;
 const cases=[seed,crossing,routing,gaps];
 return {v:1,kind:'leviathan-checkpoint',id:'leviathan-01',ok,depth,
  histories:cases.reduce((s,r)=>s+r.cases,0),operations:cases.reduce((s,r)=>s+r.operations,0),
  modelCalls:0,weight,loops:[{id:'derive-counterworlds',suites:[seed]},
    {id:'compose-and-cross',suites:[crossing,routing,gaps]}]};
}

try{
 if(sub==='manifest'&&args.length===0)output(load('./manifest.json'));
 else if(sub==='weights'&&args.length===0)output(reviewArchivedWeight());
 else if(sub==='checkpoint'&&args.length===0){const r=checkpoint();output(r);if(!r.ok)fail();}
 else if(sub==='verify'&&args.length===0){
  const expected=load('./checkpoint.json'),fresh=checkpoint();
  const independentlyMatched=hash(expected)===hash(fresh);
  output({v:1,kind:'leviathan-verification',ok:fresh.ok&&independentlyMatched,matchedCheckpoint:independentlyMatched,
   histories:fresh.histories,operations:fresh.operations,modelCalls:fresh.modelCalls});
  if(!fresh.ok||!independentlyMatched)fail();
 }
 else if(sub==='fixture'&&args.length===1){
  const type=args[0];
  if(type==='seed')output(counterworlds(codes));
  else if(type==='cross')output(mergedHistories(codes));
  else if(type==='routing')output(binaryHistories(codes));
  else if(type==='gaps')output(binaryHistories(codes,{gapMode:true}));
  else throw new TypeError('Unknown fixture');
 }
 else if(sub==='replay'&&args.length===1){
  if(statSync(args[0]).size>4_194_304)throw new RangeError('Fixture byte budget exceeded');
  const r=runProgram(JSON.parse(readFileSync(args[0],'utf8')));
  output(r);if(!r.ok)fail();
 }
 else throw new TypeError('Use: manifest | checkpoint | verify | weights | fixture seed|cross|routing|gaps | replay <program.json>');
}catch(e){
 output({v:1,kind:'leviathan-error',ok:false,code:'REPLAY_ERROR',
   ...(e instanceof TypeError||e instanceof RangeError?{detail:e.message}:{})});fail();
}
