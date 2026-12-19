import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {witness,verifyAnswer} from '../slot-witness/verify.mjs';
const raw=[
 ['blueprint-residual',[1,3,5],[2,4,7],3,1,7,[2,6],true,[3,4]],
 ['clockwork',[1,3,4],[2,4,6],2,2,7,[2,5],true,[3,4]],
 ['charcoal',[1,4,6],[2,3,5],2,2,7,[6],false,[4,5]],
 ['stencil',[1,2,5],[2,4,6],2,2,7,[3],true,[1,2]],
 ['linden',[2,4,5,6],[1,3,6],2,2,7,[2,5],false,[4,3]],
 ['inkstone',[1,3,6],[2,4,5],3,1,8,[2],false,[3,4]],
];
const rows=raw.map(([id,first,second,firstLen,secondLen,last,closed,ordered,[x,y]])=>{
 const spec={kind:'room',first,second,firstLen,secondLen,last,closed,ordered,possible:true,witness:'conflict-trace'};
 if(!first.some(a=>second.some(b=>verifyAnswer(spec,'PLAN: '+a+' '+b).ok)))throw Error('No valid plan on '+id);
 const existing='PLAN: '+x+' '+y+'\nDETAIL: Confirm the handoff slots before the first activity begins.';
 const feedback=witness(spec,existing);if(feedback.ok)throw Error('Draft unexpectedly valid '+id);
 const task='I need the actual schedule for a fictional display. There is one room and slots 1 through '+last+'. MASK takes '+firstLen+
  ' consecutive slots, including its start, and may start at '+first.join(', ')+'. INK takes '+secondLen+' consecutive slots including its start, and may start at '+second.join(', ')+
  '. Closed slots: '+closed.join(', ')+'. The activities cannot overlap. '+(ordered?'MASK must finish before INK starts.':'Either order is fine.')+
  ' Use two lines: PLAN: <MASK start> <INK start>, or PLAN: NONE if impossible, and DETAIL: one useful handoff detail.';
 const neutral='Recheck the schedule carefully: review the complete proposed ranges and the stated room constraints.';
 const same='<|turn>user\n'+task+'\n<turn|>\n<|turn>model\n<|channel>thought\n<channel|>'+existing+'\n<turn|>\n<|turn>user\n';
 const retry=h=>same+'Review the proposed schedule and revise if needed. Review note: '+h+' Return the final answer, not your reasoning.\n<turn|>\n<|turn>model\n<|channel>thought\n<channel|>';
 return {id,kind:id==='blueprint-residual'?'reused-native-residual':'authored-invalid-draft',existing,spec,base:retry(neutral),harness:retry(feedback.hint)};
});
const dir=process.argv[2];if(!dir)throw Error('Specify a new experiment directory');
mkdirSync(dir,{recursive:true});
writeFileSync(join(dir,'fixtures.json'),JSON.stringify(rows.map(({id,base,harness})=>({id,base,harness})),null,2)+'\n',{flag:'wx'});
writeFileSync(join(dir,'truth.json'),JSON.stringify(rows.map(({id,kind,existing,spec})=>({id,kind,existing,spec})),null,2)+'\n',{flag:'wx'});
