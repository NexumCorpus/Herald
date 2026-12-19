import {readFileSync} from 'node:fs';

const catalog={
 'source choices':{key:'sourceChoices',direction:'high'},
 'dialogue checks':{key:'dialogueChecks',direction:'high'},
 'usable synthesis':{key:'usableSynthesis',direction:'high'},
 'final loops':{key:'finalLoops',direction:'low'}
};
const rex=/^(Improve|Preserve) (source choices|dialogue checks|usable synthesis|final loops) (?:over|against) base and sham(?: by (\d+))?\.$/;

/** Deliberately finite language: claims become numeric obligations, not executable text. */
export function compileWeightTerms(lines){
 if(!Array.isArray(lines)||lines.length!==4)throw new TypeError('Expected all four evidence obligations');
 const terms=lines.map(line=>{
  const m=typeof line==='string'?rex.exec(line):null;
  if(!m||!['Improve','Preserve'].includes(m[1]))throw new TypeError('Unrecognized weight obligation');
  const better=m[1]==='Improve';
  const margin=m[3]===undefined?(better?1:0):Number(m[3]);
  if(!Number.isSafeInteger(margin)||margin>100||margin<(better?1:0)||(!better&&margin!==0))
   throw new TypeError('Invalid obligation margin');
  return {...catalog[m[2]],margin};
 });
 if(new Set(terms.map(x=>x.key)).size!==4||
   !terms.some(x=>x.margin>0&&['dialogueChecks','usableSynthesis'].includes(x.key)))
   throw new TypeError('Require distinct obligations and a real dialogue gain');
 return terms;
}
export function compareWeightTerms(lines,Arms){
 const terms=compileWeightTerms(lines);
 const checks=terms.map(({key,direction,margin})=>{
  const vals=['base','edit','sham'].map(arm=>Arms?.[arm]?.[key]);
  if(vals.some(v=>!Array.isArray(v)||v.length!==2||v.some(x=>!Number.isSafeInteger(x))||v[0]<0||v[1]<1||v[0]>v[1])||
    !vals.every(v=>v[1]===vals[0][1]))throw new TypeError('Missing aligned evidence denominators');
  const [base,edit,sham]=vals.map(v=>v[0]);
  return {key,denominator:vals[0][1],base,edit,sham,margin,
   pass:direction==='high'?edit>=base+margin&&edit>=sham+margin:edit<=base-margin&&edit<=sham-margin};
 });
 const accepted=checks.every(x=>x.pass);
 return {v:1,kind:'leviathan-weight-review',verdict:accepted?'eligible-for-blind-replication':'reject',
  accepted,permitsDeployment:false,checks};
}
const read=(parent,name)=>JSON.parse(readFileSync(new URL(parent+name,import.meta.url),'utf8'));
export function reviewArchivedWeight(){
 const lab='../experiments/conversational-acuity/';
 const exact=read(lab,'frozen-907-receipt.json');
 const dialogue=read(lab,'conversation-verdict.json').summary;
 const spec=read('./','weight-contract.json');
 const arms=Object.fromEntries(['base','edit','sham'].map(arm=>{
   const {correct,n}=exact[arm];
   const r=dialogue[arm];
   return [arm,{sourceChoices:[correct,n],dialogueChecks:r.checks,usableSynthesis:r.usableSynthesis,finalLoops:r.finalLoops}];
 }));
 return {...compareWeightTerms(spec.obligations,arms),hypothesis:spec.hypothesis,evidence:spec.evidence,
  interpretation:'Retrospective replay of an already rejected candidate, not a newly preregistered native experiment.'};
}
