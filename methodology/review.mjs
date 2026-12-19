import {isDeepStrictEqual} from 'node:util';
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(x);
const only=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k));
const gateGroups=new Set(['development','holdout','protected']);
function validate(d){
 if(!only(d,['v','id','claim','cases','minimumGain'])||d.v!==1||!id(d.id)||typeof d.claim!=='string'||!d.claim.trim()||d.claim.length>800||!Number.isSafeInteger(d.minimumGain)||d.minimumGain<1||!Array.isArray(d.cases)||d.cases.length<3||d.cases.length>128)throw new TypeError('invalid docket');
 const seen=new Set();
 for(const c of d.cases){
  if(!only(c,['id','group','required','rubric'])||!id(c.id)||seen.has(c.id)||!gateGroups.has(c.group)||typeof c.required!=='boolean'||typeof c.rubric!=='string'||!c.rubric.trim()||c.rubric.length>1000)throw new TypeError('invalid case');
  seen.add(c.id);
 }
 if(!d.cases.some(c=>c.group==='holdout')||!d.cases.some(c=>c.group==='protected'))throw new TypeError('holdout and protected cases required');
 return seen;
}
function resultMap(r,caseIds){
 if(!only(r,['candidate','method','rows'])||!id(r.candidate)||r.method!=='observed-graded'||!Array.isArray(r.rows)||r.rows.length!==caseIds.size)throw new TypeError('invalid observation ledger');
 const map=new Map();
 for(const x of r.rows){
  if(!only(x,['id','passed','evidence'])||!caseIds.has(x.id)||map.has(x.id)||typeof x.passed!=='boolean'||typeof x.evidence!=='string'||!x.evidence.trim()||x.evidence.length>1400)throw new TypeError('invalid grading row');
  map.set(x.id,x);
 }
 return map;
}
/** Pure admission review. Caller is responsible for sealing the docket and independently grading outputs. */
export function reviewRevision(docket,baseline,candidate){
 const ids=validate(docket);
 const b=resultMap(baseline,ids),c=resultMap(candidate,ids);
 if(baseline.candidate===candidate.candidate)throw new TypeError('distinct revisions required');
 let holdoutGain=0;
 const reasons=[];
 if(docket.cases.every(x=>isDeepStrictEqual(b.get(x.id),c.get(x.id))))reasons.push('same-observations');
 const rows=docket.cases.map(x=>{
  const a=b.get(x.id),z=c.get(x.id);
  const gain=Number(z.passed)-Number(a.passed);
  if(x.group==='holdout')holdoutGain+=gain;
  if(x.group==='protected'&&!z.passed)reasons.push('protected:'+x.id);
  else if(x.required&&!z.passed)reasons.push('required:'+x.id);
  else if(x.group==='holdout'&&gain<0)reasons.push('holdout-regression:'+x.id);
  return {id:x.id,group:x.group,baseline:a.passed,candidate:z.passed,evidence:z.evidence};
 });
 if(holdoutGain<docket.minimumGain)reasons.push('insufficient-holdout-gain');
 return {v:1,docket:docket.id,baseline:baseline.candidate,candidate:candidate.candidate,holdoutGain,reasons,rows,
  verdict:reasons.length?'WITHHOLD':'ELIGIBLE_FOR_INDEPENDENT_REPLICATION',authority:'none'};
}
