/** Independent phrasing/subject fixtures; no live agent or model output. */
import assert from 'node:assert/strict';
import {createLineageIndex,createRecallSession} from './lineage.mjs';

const user=(id,content)=>({id,role:'user',content});
const history=[
 user(1,'Set the Alder workshop reservation for Monday.'),
 user(2,'For the Marble exhibit poster, use peach.'),
 user(3,'Alder workshop reservation correction: use Tuesday.'),
 {id:4,role:'assistant',content:'I remember that the Alder workshop reservation is Wednesday.'},
 user(5,'Marble exhibit poster correction: use orange.'),
 user(6,'Alder workshop reservation update: move to Thursday.'),
 user(7,'Set the Canyon workshop reservation for Saturday.'),
 user(8,'The Canyon workshop reservation moved to Sunday.'),
];
const source=id=>({messageId:id,quote:history.find(row=>row.id===id).content});
const links=[[1,3],[3,6],[2,5],[7,8]].map(([a,b])=>({
 corrected:true,originalSource:source(a),source:source(b),
}));
const index=createLineageIndex(history,links);
const exact=(reply,expected)=>{
 assert.deepEqual(reply.records?.map(row=>row.messageId),expected);
 for(const record of reply.records)assert.equal(record.quote,source(record.messageId).quote);
};
const cases=[
 ['What was my initial Alder workshop reservation?', [1]],
 ['What is the latest Alder workshop reservation?', [6]],
 ['Where did we land on the Canyon workshop reservation?', [8]],
 ['What’s the full history for the Marble exhibit poster?', [2,5]],
 ['What did I first say about the Marble exhibit poster?', [2]],
 ['Which did we choose initially for the Marble exhibit poster?', [2]],
 ['Is the design still orange?', null],
 ['What is the current workshop reservation?', null],
 ['What was the original and latest Alder workshop reservation?', [1,6]],
 ['What is current for the Alder workshop deposit?', null],
 ['Why did we pick the current Alder workshop reservation?', null],
 ['What did I say back when I booked the Alder workshop?', [1]],
];
let answered=0, expectedAbstention=0;
const incomplete=[];
for(const [q,expected] of cases){
 const reply=index.recall(q);
 if(reply.status==='verified'){exact(reply,expected);answered++;}
 else if(expected)incomplete.push(q);
 else expectedAbstention++;
}
const speak=createRecallSession();
const turns=[
 ['What was my initial Alder workshop reservation?', [1]],
 ['What about now?', [6]],
 ['Show me the full timeline.', [1,3,6]],
 ['Did you know that marble can be translucent?', null],
 ['And now?', null],
 ['What is current for the Marble exhibit poster?', [5]],
 ['What did I say first?', [2]],
];
for(const [q,expected] of turns){
 const reply=speak.ask(q,index);
 if(expected)exact(reply,expected);
 else assert.equal(reply.status,'abstain');
}
console.log(JSON.stringify({cases:cases.length,answerable:cases.filter(([,v])=>v).length,
 answered,expectedAbstention,incomplete,multiTurnCases:turns.length},null,2));
