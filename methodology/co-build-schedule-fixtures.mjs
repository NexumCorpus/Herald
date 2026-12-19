export const cases=[
 {id:'workshop-swap',old:'Sketch a workshop for five activities. Originally photo was blocked until slot 2 and pack could wait until slot 7.',
  t:{cut:{n:2,tool:'bench',allowed:[0,1,2]},photo:{n:1,tool:'bench',allowed:[2,3,4]},dry:{n:2,tool:'rack',allowed:[2,3,4],after:['cut']},mark:{n:1,tool:'bench',allowed:[1,2,3,4,5],after:['photo']},pack:{n:1,tool:'rack',allowed:[4,5],after:['mark','dry']}}, revision:'Cut has to start before slot 3; pack now has to start by slot 5.'},
 {id:'two-readers',old:'The audit could run before scanning. Assume the older project had a desk available in every slot.',
  t:{fetch:{n:1,tool:'desk',allowed:[0,1]},scan:{n:2,tool:'desk',allowed:[1,2,3],after:['fetch']},audit:{n:2,tool:'peer',allowed:[3,4,5],after:['scan']},log:{n:1,tool:'peer',allowed:[1,2,3,4]},wrap:{n:1,tool:'desk',allowed:[5,6],after:['audit','log']}}, revision:'Audit must follow scan. Desk is unavailable before slot 5 for wrap.'},
 {id:'morning-signoff',old:'The backup and review jobs used separate bays. Signoff did not need review before it.',
  t:{label:{n:1,tool:'tray',allowed:[0,1]},review:{n:2,tool:'tray',allowed:[1,2,3],after:['label']},backup:{n:1,tool:'tray',allowed:[2,3,4,5]},seal:{n:2,tool:'bench',allowed:[2,3,4,5],after:['backup']},sign:{n:1,tool:'bench',allowed:[4,5,6,7],after:['review','seal']}}, revision:'Backup shares the tray with review now, and signoff needs both the review and seal.'},
 {id:'strict-window',old:'We could send a packet to print before checking it, and summary was allowed in the last slot.',
  t:{sort:{n:1,tool:'desk',allowed:[0,1]},proof:{n:2,tool:'desk',allowed:[1,2,3],after:['sort']},print:{n:2,tool:'press',allowed:[3,4,5],after:['proof']},summary:{n:1,tool:'desk',allowed:[2,3,4],after:['proof']},stack:{n:1,tool:'press',allowed:[5,6],after:['print','summary']}}, revision:'Proof must finish before print starts. Summary starts no later than slot 4.'}
];
export function witness(x,plan){
 const ids=Object.keys(x.t);
 if (!plan || typeof plan!=='object'||Array.isArray(plan)||Object.keys(plan).length!==ids.length||Object.keys(plan).some(k=>!Object.hasOwn(x.t,k)))return 'Use exactly these keys: '+ids.join(', ')+'.';
 for(const k of ids){
  const a=x.t[k];
  if(!a.allowed.includes(plan[k]))return k+' cannot start at '+plan[k]+'; use an allowed start from its revised row.';
  for(const p of a.after??[])if(plan[k]<plan[p]+x.t[p].n)return k+' starts before '+p+' finishes.';
 }
 for(const [i,k] of ids.entries())for(const p of ids.slice(i+1)){
  const a=x.t[k],b=x.t[p];
  if(a.tool===b.tool&&plan[k]<plan[p]+b.n&&plan[p]<plan[k]+a.n)return k+' and '+p+' overlap on '+a.tool+'.';
 }
 return '';
}
export function duration(x,plan){return Math.max(...Object.entries(plan).map(([k,n])=>n+x.t[k].n))}
export function evaluate(x,plan){
 const err=witness(x,plan);
 return {valid:!err,err,done:err?null:duration(x,plan)};
}
export function optimum(x){
 let best=Infinity;let found;
 const entries=Object.entries(x.t);
 function walk(i,d){if(i===entries.length){const o=evaluate(x,d);if(o.valid&&o.done<best){best=o.done;found={...d}}return}
  const[k,t]=entries[i];for(const n of t.allowed){d[k]=n;walk(i+1,d)}
 }
 walk(0,{});return {best,found};
}
export function prompt(x){
 return 'Revise the plan into one usable JSON schedule. Latest change: '+x.revision+' The current rows below supersede earlier versions. Each row has duration n, a single-capacity station tool, allowed integer start slots, and optional predecessors in after that must finish before it starts. Independent stations may overlap. Return only a JSON object mapping exactly these job names to start slots. Prefer the earliest finish you can find, but usable beats elegant. Rows: '+JSON.stringify(x.t);
}
