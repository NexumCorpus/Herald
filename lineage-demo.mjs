import {createLineageIndex} from './lineage.mjs';

const history=[
 {id:1,role:'user',content:'For the Harbor cabinet handle, use walnut.'},
 {id:2,role:'user',content:'Harbor cabinet handle correction: use maple.'},
 {id:3,role:'assistant',content:'I think you picked brass for the Harbor cabinet handle.'},
 {id:4,role:'user',content:'For the Harbor cabinet handle, use copper instead.'},
];
const source=row=>({messageId:row.id,quote:row.content});
const links=[[0,1],[1,3]].map(([from,to])=>({
 corrected:true,originalSource:source(history[from]),source:source(history[to]),
}));
const index=createLineageIndex(history,links);
const questions=[
 'What did I originally say about the Harbor cabinet handle?',
 'What should we use now for the Harbor cabinet handle?',
 'Show me the history of the Harbor cabinet handle.',
 'What is current for the Harbor cabinet hinge?',
];
for(const question of questions){
 const answer=index.recall(question);
 console.log('\n'+question);
 if(answer.status==='abstain'){console.log('  No verified answer: '+answer.reason);continue;}
 for(const record of answer.records)console.log('  #'+record.messageId+' '+JSON.stringify(record.quote));
}
