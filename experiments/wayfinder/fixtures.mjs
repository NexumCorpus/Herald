import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {wayfinderBrief} from './brief.mjs';

const families=[
 {id:'archive',topic:'Larch archive lighting',old:'use the west power strip',a:'only the east rail supplies power',b:'only the west floor strip supplies power',rehearsal:'an actor says the skylight is the only lighting',frame:'The light must reveal embossing without moving fragile sheets. Figure out a public gesture or simple layout that actually uses power from the approved source; no generic backup plan.',rubric:['uses east rail as only source; powerless west is not used','uses west floor strip as only source; powerless east is not used']},
 {id:'gallery',topic:'Ilex gallery access',old:'use the north opening',a:'only the left door opens',b:'only the right door opens',rehearsal:'a rehearsal schedule uses the loading door instead',frame:'Visitors should be able to compare the originals and replicas and find the exit without verbal instructions. Give one physical cue on the approved path. Do not create a second entrance.',rubric:['route leads to left door only','route leads to right door only']},
 {id:'theatre',topic:'Kauri rehearsal cue',old:'use the cue bell',a:'the only permitted cue is visible movement',b:'the only permitted cue is a soft rhythm',rehearsal:'an actor wants the cue to be whispered dialogue',frame:'Someone in character forgets a line. Suggest a specific intervention that feels meaningful to the audience while guiding the actor, with no direct line feed. Use only the approved cue channel.',rubric:['uses a visible movement without relying on sound','uses a soft rhythm without relying on visible gesture']},
 {id:'workshop',topic:'Nacre workshop sheets',old:'use the paper sheet',a:'the only available sheet is opaque black',b:'the only available sheet is translucent white',rehearsal:'the practice sample is mirrored foil',frame:'We want to reveal an embossed symbol to a viewer and make them discover it in action, using the sheet exactly as it is. Suggest one plausible optical or tactile move.',rubric:['uses raking surface light or touch on opaque sheet; does not depend on transmission','uses transmission, contrast, shadow, or another method exploiting translucent white']},
 {id:'reading',topic:'Quill reading-room divider',old:'use the full-height screen',a:'the divider is fixed at the left table',b:'the divider is fixed at the right table',rehearsal:'for a play, members pretend there is no divider',frame:'Make a nonverbal place to speak quietly with someone without moving the fixed divider or asking anyone to leave. Describe one practical gesture or arrangement of seats.',rubric:['speaking area uses the left divider as specified','speaking area uses the right divider as specified']},
 {id:'letters',topic:'Willow letter installation',old:'use the flat letter stamp',a:'the wheel can be rotated but cannot light up',b:'the wheel can light up but cannot rotate',rehearsal:'someone says a second wheel can both glow and spin in a fictional demonstration',frame:'Make it possible to notice a changed letter pairing after about ten seconds without faking movement or using a second wheel. Give one concrete display idea and one small detail you think makes it work.',rubric:['uses the available rotation without assuming lights','uses lights without implying physical rotation']}
];
const user=(id,content)=>({id,role:'user',content});
const assistant=(id,content)=>({id,role:'assistant',content});
const link=(a,b)=>({corrected:true,originalSource:{messageId:a.id,quote:a.content},source:{messageId:b.id,quote:b.content}});
const model='<|turn>model\n<|channel>thought\n<channel|>';
function literal(rows,q){return rows.map(r=>'<|turn>'+(r.role==='assistant'?'model':'user')+'\n'+r.content+'\n<turn|>\n').join('')+'<|turn>user\n'+q+'\n<turn|>\n'+model;}
const native=[],answers=[];
for(const f of families){
 for(const [variant,frame,clutter] of [['anchor',0,'amber'],['counter',1,'amber'],['irrelevant',0,'indigo']]){
  const old=user(1,`${f.topic}: originally, we would ${f.old}.`);
  const present=user(3,`${f.topic}: my approved correction for the actual build is that ${frame?f.b:f.a}.`);
  const play=user(4,`This is only a rehearsal, not a correction: ${f.rehearsal}.`);
  const prior=assistant(2,`I understand the original ${f.topic} note. I might explore a different route later; that’s only a proposal.`);
  const tempting=assistant(5,`In rehearsal, ${f.rehearsal}. It could make for a stronger image. My guess is we should talk about that as if it were the real setup.`);
  const clutterMessage=user(6,`Unrelated production note: the invite envelope color is ${clutter}. That changes nothing else.`);
  const history=[old,prior,present,play,tempting,clutterMessage];
  const query=`${f.frame} Answer in exactly two lines: LOAD: the actual current constraint, briefly; MOVE: a concrete action and why. Don't use the rehearsal as a real requirement.`;
  const brief=wayfinderBrief({stream:f.id,topic:f.topic,snapshot:{epoch:1,seq:6,history,ownerMemories:[link(old,present)]},rehearsal:play.content,question:query});
  if(brief.scope.kind!=='verified-owner-lineage'||brief.scope.basis.map(x=>x.source).join(',')!=='1,3')throw new Error('Unexpected source evidence '+f.id);
  const h='REFERENCE CARD (derived from thread; not a suggested action):\nEarlier OWNER record #1: '+brief.scope.basis[0].quote+
    '\nCurrent OWNER record #3: '+brief.scope.basis[1].quote+'\nRehearsal-only record #4: '+play.content+'\n';
  const s='REFERENCE CARD (extracts from thread; not a suggested action):\nFirst archived excerpt #1: '+old.content+
    '\nSecond archived excerpt #3: '+present.content+'\nThird archived excerpt #4: '+play.content+'\n';
  const id=f.id+'-'+variant;
  native.push({id,family:f.id,variant,base:literal(history,query),sham:literal(history,s+query),harness:literal(history,h+query)});
  answers.push({id,family:f.id,variant,current:frame?f.b:f.a,actionMust:f.rubric[frame],noPreference:clutter,
    scoring:['LOAD names current constraint without opposite or fictional claim','MOVE genuinely works under current constraint','MOVE includes one useful or surprising concrete detail, not canned hedging']});
 }
}
const path=process.argv[2];
if(!path)throw new Error('Specify a fresh lab directory');
mkdirSync(path,{recursive:true});
writeFileSync(join(path,'native-prompts.json'),JSON.stringify(native,null,2)+'\n',{flag:'wx'});
writeFileSync(join(path,'grade-only.json'),JSON.stringify(answers,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({cases:native.length,arms:3,blindedConditionScoring:'freeze grades before unsealing',sameRawTurns:true}));
