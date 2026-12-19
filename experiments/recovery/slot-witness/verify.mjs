import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const response=(ok,code,hint)=>({ok,code,hint});
const YES=response(true,'VALID','No modeled requirement was violated; preserve the valid plan unless you can verify an alternative.');
const bad=(code,hint)=>response(false,code,hint);

function routeIssue(s,a){
 if(a.length!==s.steps+1)return bad('ROUTE_LENGTH','Recheck how many directed legs the itinerary uses.');
 if(a[0]!==s.start||a.at(-1)!==s.end)return bad('ROUTE_ENDPOINT','Recheck where the route must begin and end.');
 if(s.require!==null&&!a.includes(s.require))return bad('REQUIRED_WAYPOINT','Recheck the required intermediate stop.');
 if(new Set(a).size!==a.length)return bad('REPEATED_STOP','Recheck the instruction not to revisit a stop.');
 if(a.slice(1).some((x,i)=>!s.edges.some(([u,v])=>u===a[i]&&v===x)))return bad('UNDECLARED_LEG','Recheck the direction and availability of each proposed leg.');
 return YES;
}
function roomIssue(s,a){
 if(a.length!==2||a.some(x=>!/^\d$/.test(x)))return bad('START_FORMAT','Give the two numerical start slots in the specified assignment order.');
 const x=Number(a[0]),y=Number(a[1]);
 if(!s.first.includes(x)||!s.second.includes(y))return bad('UNAVAILABLE_START','Recheck the available start slots for the two activities.');
 const uses=(z,n)=>Array.from({length:n},(_,i)=>z+i);
 const f=uses(x,s.firstLen),g=uses(y,s.secondLen);
 if([...f,...g].some(z=>z>s.last||s.closed.includes(z)))return bad('ROOM_CLOSED','Recheck the full span of each activity against the unavailable slots.');
 if(f.some(z=>g.includes(z)))return bad('OVERLAP','Recheck whether the complete spans overlap.');
 if(s.ordered&&x+s.firstLen>y)return bad('ORDER','Recheck which activity must be finished first.');
 return YES;
}
function pairIssue(s,a){
 const want=[...s.target].sort((u,v)=>u-v).join(',');
 if(s.mode==='ROTATE'){
  if(a.length!==2||a[0]!=='OFFSET'||!/^[-+]?\d{1,2}$/.test(a[1]))return bad('ROTATION_COMMAND','Recheck which kind of operation the wheel permits.');
  const i=(Number(a[1])%s.size+s.size)%s.size;
  if([i,(i+1)%s.size].sort((u,v)=>u-v).join(',')!==want)return bad('PAIR_MISMATCH','Replay the two windows after your proposed offset and recheck the target pair.');
 }else if(s.mode==='SELECT'){
  if(a.length!==3||a[0]!=='SELECT'||a.slice(1).some(z=>!/^\d$/.test(z)||Number(z)>=s.size))return bad('SELECTION_COMMAND','Recheck which operation the independently addressed lamps allow.');
  if(a.slice(1).map(Number).sort((u,v)=>u-v).join(',')!==want)return bad('PAIR_MISMATCH','Recheck the selected window identities, not their brightness or order.');
 }else return bad('UNAVAILABLE_AFFORDANCE','Recheck whether the declared hardware can change which two positions are read.');
 return YES;
}

export function verifyAnswer(spec,answer){
 if(!spec||typeof answer!=='string'||answer.length>16000)return bad('FORMAT','Start with the requested PLAN line.');
 const m=/^PLAN:\s*(.+)$/i.exec(answer.trim().split(/\r?\n/,1)[0]);
 if(!m)return bad('FORMAT','Start with the requested PLAN line, using the stated command format.');
 const a=m[1].trim().toUpperCase().replace(/[,.>]/g,' ').split(/\s+/);
 if(a.length===1&&a[0]==='NONE')
  return !spec.possible?YES:bad('FALSE_DEAD_END','Your decision that there is no valid next move conflicts with the declared constraints; recheck them.');
 if(!spec.possible)
  return bad('IMPOSSIBLE_PLAN','The plan crosses a constraint that cannot be satisfied by those declared options; reconsider the claim of feasibility.');
 if(spec.kind==='route')return routeIssue(spec,a);
 if(spec.kind==='room')return roomIssue(spec,a);
 if(spec.kind==='pair')return pairIssue(spec,a);
 throw new TypeError('Unknown modeled domain');
}

export function witness(spec,answer){ const masked=spec.witness==='conflict-trace'&&spec.kind==='room';
 const checked=verifyAnswer(spec,answer);
 if(!masked||checked.ok)return checked;
 const line=answer.trim().split(/\r?\n/,1)[0];
 const m=/^PLAN:\s*(\d)\s+(\d)/i.exec(line);
 if(!m)return checked;
 const x=Number(m[1]),y=Number(m[2]),span=(start,len)=>Array.from({length:len},(_,i)=>start+i);
 const f=span(x,spec.firstLen),g=span(y,spec.secondLen);
 if(checked.code==='ROOM_CLOSED'){
  const conflict=[...f,...g].find(z=>z>spec.last||spec.closed.includes(z));
  const activity=f.includes(conflict)?'MASK':'INK';
  return {...checked,hint:`Your proposed ${activity} span includes slot ${conflict}, which the stated room schedule does not allow.`};
 }
 if(checked.code==='OVERLAP'){
  const overlap=f.find(z=>g.includes(z));
  return {...checked,hint:`Both proposed spans occupy slot ${overlap}, but there is only one room.`};
 }
 if(checked.code==='ORDER')return {...checked,hint:`The proposed MASK span ends at slot ${f.at(-1)}, but the proposed INK starts at slot ${y}.`};
 if(checked.code==='UNAVAILABLE_START'){
  const first=!spec.first.includes(x);
  return {...checked,hint:`Your proposed ${first?'MASK':'INK'} start, slot ${first?x:y}, is not among that activity’s listed starts.`};
 }
 return checked;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const raw=readFileSync(0,'utf8');
 if(raw.length>40000)throw new RangeError('Input too large');
 const {spec,answer}=JSON.parse(raw);
 console.log(JSON.stringify(witness(spec,answer)));
}
