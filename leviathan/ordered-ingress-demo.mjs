import {createOrderedRecallIngress} from './ordered-ingress.mjs';

const stream='rain-archive', epoch=1;
const a={id:1,role:'user',content:'For the north dock repainting, choose violet.'};
const b={id:2,role:'user',content:'For the north dock repainting, choose copper.'};
const c={id:3,role:'user',content:'For the north dock repainting, choose lime.'};
const edge=(a,b)=>({corrected:true,originalSource:{messageId:a.id,quote:a.content},source:{messageId:b.id,quote:b.content}});
const query='What is current for the north dock repainting?';
const app=createOrderedRecallIngress({stream,initial:{epoch,seq:40,history:[a,b],ownerMemories:[edge(a,b)]}});
// Simulate the app receiving an owner-authenticated event while composing a draft.
const prepared=app.consumer.prepare({turn:'old',query});
const response=app.observations.ingest({v:1,stream,epoch,seq:41,row:c,correction:edge(b,c)});
const obsolete=app.consumer.release({turn:'old',ticket:prepared.ticket});
const afterOld=app.consumer.emitted().length;
const fresh=app.consumer.prepare({turn:'fresh',query});
const delivered=app.consumer.release({turn:'fresh',ticket:fresh.ticket});
console.log(JSON.stringify({kind:'leviathan-local-ingress-demo',response,obsolete,afterOld,delivered,emitted:app.consumer.emitted()},null,2));
