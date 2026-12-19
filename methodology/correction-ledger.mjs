// Host reference for a single conversation. No I/O, inference, or execution authority.
const keyOK=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(x);
const tokenOK=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const evidenceOK=(text,span)=>Array.isArray(span)&&span.length===2&&span.every(Number.isSafeInteger)&&span[0]>=0&&span[1]>span[0]&&span[1]<=text.length;
const fail=reason=>({ok:false,reason});
export const emptyLedger=thread=>Object.freeze({thread,seq:0,fields:Object.freeze({})});

// Event fields are proposed, not trusted: caller binds the trusted speaker and thread.
// UTF-16 offsets are intentional: a Rattle port must preserve the same indexing contract.
export function applyCorrection(state,event,turn){
 if(!state||!turn||!event||!tokenOK(state.thread)||turn.thread!==state.thread||event.thread!==state.thread)return fail('thread');
 if(turn.role!=='user'||event.source!==turn.id||!tokenOK(turn.id)||typeof turn.text!=='string'||turn.text.length>1600)return fail('source');
 if(!Number.isSafeInteger(turn.seq)||turn.seq!==state.seq+1)return fail('sequence');
 if(!keyOK(event.field)||!evidenceOK(turn.text,event.span))return fail('evidence');
 const previous=state.fields[event.field];
 if((previous?.source??null)!==event.previous)return fail('predecessor');
 if(event.kind!=='set'&&event.kind!=='unknown')return fail('kind');
 const evidence=turn.text.slice(...event.span);
 // Literal support only. An event cannot silently normalize, infer, or manufacture a value.
 if(event.kind==='set'&&(!tokenOK(event.value)||event.value!==evidence))return fail('evidence');
 if(event.kind==='unknown'&&event.value!==null)return fail('evidence');
 const field=Object.freeze({kind:event.kind,value:event.value,evidence,source:turn.id,previous:event.previous});
 const next=Object.freeze({thread:state.thread,seq:turn.seq,fields:Object.freeze({...state.fields,[event.field]:field})});
 return {ok:true,state:next};
}

export function correctionAnswer(state,field){
 if(!state||!keyOK(field))return {action:'reject'};
 const v=state.fields[field];
 if(!v||v.kind!=='set')return {action:'ask-for-field',field};
 return {action:'use-literal',field,value:v.value,source:v.source};
}
