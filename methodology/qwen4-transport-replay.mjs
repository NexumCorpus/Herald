import assert from 'node:assert/strict';
import {qwen4Delivery} from './qwen4-transport.mjs';

// Sanitized reproductions of observed generated wire shapes, not live chat logs.
const coldEcho=JSON.stringify({boundedChat:[{name:'Tester',kind:'owner',text:'synthetic'}],latestMessage:'follow-up'});
const line='Try the oldest file in the new reader.';
const trials=[
 {case:'echo-only',input:coldEcho,want:null},
 {case:'echo-and-prose',input:coldEcho+'\nA correct answer.',want:null},
 {case:'echo-after-self-label',input:'Ava: '+coldEcho,want:null},
 {case:'string-envelope',input:JSON.stringify({回复:line,角色:'Ava'}),want:line},
 {case:'single-row-envelope',input:JSON.stringify({回复:[{text:line,kind:'ava'}]}),want:line},
 {case:'speaker-row-envelope',input:JSON.stringify({name:'Ava',kind:'ava',text:line}),want:line},
 {case:'plain-reply',input:line,want:line},
 {case:'explicit-json-example',request:'Return a JSON object',input:'{"回复":"sample"}',want:'{"回复":"sample"}'},
 {case:'uncertain-speaker',input:'{"回复":"sample","角色":"guest"}',want:null},
 {case:'nested-echo',input:JSON.stringify({回复:coldEcho}),want:null},
];
for (const {case:name,input,request,want} of trials) assert.equal(qwen4Delivery(input,request).content,want,name);
console.log('Qwen4 delivery: 6 observed failure-shape replays and 4 neighboring controls passed');
