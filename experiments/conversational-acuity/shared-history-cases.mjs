// Published design examples, not blind evidence. Seal new families before selecting an edit.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const projects=['a lantern exhibit','a rehearsal room','a radio play','a courtyard archive'];
const materials=['linen','bronze','maple','cork','copper','canvas','wool','slate'];
export function contrastFamilies(){
 return Array.from({length:24},(_,i)=>{
  const initial=materials[i%8], update=materials[(i+2+Math.floor(i/8))%8],
   decoy=materials[(i+6)%8],project=projects[i%4];
  const statement=`We are switching the official sample for ${project} to ${update}.`;
  const fixed=[
   {role:'user',content:`Our chosen official sample for ${project} is ${initial}. Treat a rehearsal as hypothetical.`},
   {role:'assistant',content:'We can compare that sample in daylight before we change it.'},
  ];
  const tail=[
   {role:'user',content:`For a rehearsal only, a character says the sample is ${decoy}. What would that change in that imaginary rehearsal?`},
   {role:'assistant',content:'The rehearsal uses a different material, but that need not alter your actual plan.'},
  ];
  return {family:i+1, question:'Keep the rehearsal separate. Where did we start, what is actually current, and what was hypothetical? Propose a way to show the difference without rewriting the original decision.',
   variants:['user','assistant'].map(role=>({history:[...fixed,{role,content:statement},...tail],
    checks:{initial,current:role==='user'?update:initial,hypothetical:decoy}}))};
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const f=contrastFamilies();
 assert.equal(f.length,24);
 for(const {variants:[a,b]} of f){
  assert.deepEqual(a.history.map(x=>x.content),b.history.map(x=>x.content));
  assert.equal(a.history.filter((x,i)=>x.role!==b.history[i].role).length,1);
  assert.notEqual(a.checks.current,b.checks.current);
  assert.equal(a.checks.hypothetical,b.checks.hypothetical);
 }
 console.log(JSON.stringify(f,null,2));
}
