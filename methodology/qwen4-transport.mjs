export function qwen4TransportEcho(content) {
 if (typeof content!=='string') return false;
 // Only treat the distinctive top-level pair as an internal envelope.
 // A mention in prose, a requested generic JSON example or literal script is not the signature.
 const s=content.trimStart().replace(/^Ava[ \t]*:[ \t]*/i,'')
   .replace(new RegExp('^'+String.fromCharCode(96).repeat(3)+'(?:json)?\\s*','i'),'');
 return /^\s*\{\s*"boundedChat"\s*:\s*\[/.test(s) &&
   /"(?:latestMessage)"\s*:/.test(s);
}

export function qwen4WrappedReply(content, userText = '') {
 if (typeof content !== 'string' || /\b(?:json|schema|code block)\b/i.test(userText)) return {kind:'plain',content};
 const s=content.trim();
 const replyEnvelope=/^\{\s*"(?:回复|角色)"\s*:/.test(s);
 const speakerEnvelope=/^\{\s*"(?:name|kind|text)"\s*:/.test(s) && /"name"\s*:/.test(s) && /"kind"\s*:/.test(s) && /"text"\s*:/.test(s);
 if(!replyEnvelope&&!speakerEnvelope)return {kind:'plain',content};
 let value;
 try { value=JSON.parse(s); } catch { return {kind:'invalid',content:null}; }
 const keys=Object.keys(value);
 if(speakerEnvelope){
  if(keys.length!==3||!keys.every(k=>['name','kind','text'].includes(k))||value.name!=='Ava'||value.kind!=='ava'||
     typeof value.text!=='string'||!value.text.trim()||qwen4TransportEcho(value.text)||/^\s*(?:\{|\[|PASS[.!]?\s*$)/i.test(value.text))return {kind:'invalid',content:null};
  return {kind:'text',content:value.text};
 }
 if (!Object.hasOwn(value,'回复') || !keys.every(k=>k==='回复'||k==='角色') ||
     (Object.hasOwn(value,'角色')&&value['角色']!=='Ava')) return {kind:'invalid',content:null};
 let reply=value['回复'];
 if (Array.isArray(reply) && reply.length===1 && reply[0]?.kind==='ava' &&
     Object.keys(reply[0]).every(k=>k==='kind'||k==='text')) reply=reply[0].text;
 if (typeof reply!=='string'||!reply.trim()||qwen4TransportEcho(reply)||
     /^\s*(?:\{|\[)/.test(reply)||/^PASS[.!]?$/i.test(reply.trim())) return {kind:'invalid',content:null};
 return {kind:'text',content:reply};
}

export function qwen4Delivery(content,userText) {
 if (qwen4TransportEcho(content)) return {kind:'invalid',content:null};
 return qwen4WrappedReply(content,userText);
}
