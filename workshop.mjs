import {randomUUID} from 'node:crypto';
import {isAbsolute,join} from 'node:path';
import {lstat,mkdir,open,readFile,realpath,rename,unlink} from 'node:fs/promises';

const shape=(o, fields)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&
  Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k));
const keyOk=k=>typeof k==='string'&&/^[a-z0-9][a-z0-9-]{0,47}$/.test(k);
const bytes=s=>Buffer.byteLength(s,'utf8');
const okayText=s=>typeof s==='string'&&s.trim().length>0&&bytes(s)<=8192;
const integer=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const forms={
  list:['op'], read:['op','key'],create:['op','key','text'],
  edit:['op','key','text','expectedRevision'], restore:['op','key','expectedRevision'], finish:['op'],
};
const reject=code=>({ok:false,code});
const usage=cards=>cards.reduce((n,x)=>n+bytes(x.text)+(x.previous===null?0:bytes(x.previous)),0);

/**
 * A host opens a separate trusted local directory for one principal.
 * Model input chooses note keys and literal content, never a path or executable.
 * This is a durable text workshop, not identity, encryption, or OS isolation.
 */
export async function openWorkshop(path,{maxCards=24,maxBytes=65536,credits=12}={}){
  if(typeof path!=='string'||!isAbsolute(path)||!integer(maxCards,1,128)||
      !integer(maxBytes,1,1048576)||!integer(credits,1,128))throw new TypeError('Invalid workshop configuration');
  await mkdir(path,{recursive:true});
  const home=await realpath(path);
  const store=join(home,'workshop.json'), lock=join(home,'workshop.lock');
  let left=credits,closed=false,last=null,work=Promise.resolve();
  async function load(){
    try{
      const st=await lstat(store);
      if(!st.isFile()||st.size>maxBytes*6+maxCards*300+100)throw Error('Invalid workshop store');
      const v=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readFile(store)));
      if(!shape(v,['version','cards'])||v.version!==1||!Array.isArray(v.cards)||v.cards.length>maxCards||
          !v.cards.every(x=>shape(x,['key','revision','text','previous'])&&keyOk(x.key)&&
            integer(x.revision,1,Number.MAX_SAFE_INTEGER)&&okayText(x.text)&&
            (x.previous===null||okayText(x.previous)))||
          new Set(v.cards.map(x=>x.key)).size!==v.cards.length||usage(v.cards)>maxBytes)throw Error('Invalid workshop store');
      return v;
    }catch(e){if(e.code==='ENOENT')return {version:1,cards:[]};throw e;}
  }
  async function write(value){
    const tmp=join(home,'.workshop-'+randomUUID()+'.tmp');
    let f;
    try{f=await open(tmp,'wx',0o600);await f.writeFile(JSON.stringify(value),'utf8');await f.sync();await f.close();f=null;await rename(tmp,store);}
    finally{if(f)await f.close().catch(()=>{});await unlink(tmp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
  }
  await load();
  const receipt=(result)=>{last={code:result.code,ok:result.ok,...(result.key?{key:result.key}:{}),...(result.revision?{revision:result.revision}:{})};return result;};
  async function handle(a){
    if(closed||left===0)return receipt(reject('closed'));
    left--;
    if(typeof a?.op!=='string'||!Object.hasOwn(forms,a.op)||!shape(a,forms[a.op])||
      (Object.hasOwn(a,'key')&&!keyOk(a.key))||(Object.hasOwn(a,'text')&&!okayText(a.text))||
      (Object.hasOwn(a,'expectedRevision')&&!integer(a.expectedRevision,1,Number.MAX_SAFE_INTEGER)))return receipt(reject('invalid'));
    if(a.op==='finish'){closed=true;return receipt({ok:true,code:'finished'});}
    let f;
    try{
      if(a.op!=='list'&&a.op!=='read'){
        try{f=await open(lock,'wx',0o600);}catch(e){if(e.code==='EEXIST')return receipt(reject('busy'));throw e;}
      }
      const v=await load(), x=v.cards.find(x=>x.key===a.key);
      if(a.op==='list')return receipt({ok:true,code:'listed',cards:v.cards.map(({key,revision,text,previous})=>({key,revision,bytes:bytes(text),canRestore:previous!==null}))});
      if(a.op==='read')return receipt(x?{ok:true,code:'read',key:x.key,revision:x.revision,text:x.text}:reject('missing'));
      if(a.op==='create'){
        if(x)return receipt(reject('exists'));
        if(v.cards.length>=maxCards)return receipt(reject('quota'));
        v.cards.push({key:a.key,revision:1,text:a.text,previous:null});
      }else{
        if(!x)return receipt(reject('missing'));
        if(x.revision!==a.expectedRevision||x.revision===Number.MAX_SAFE_INTEGER)return receipt(reject('conflict'));
        if(a.op==='restore'&&x.previous===null)return receipt(reject('no-previous'));
        const before=x.text;x.text=a.op==='restore'?x.previous:a.text;x.previous=before;x.revision++;
      }
      if(usage(v.cards)>maxBytes)return receipt(reject('quota'));
      await write(v);
      return receipt({ok:true,code:'stored',key:a.key,revision:x?.revision??1});
    }catch{return receipt(reject('storage-error'));}
    finally{if(f){await f.close().catch(()=>{});await unlink(lock).catch(()=>{});}}
  }
  return {
    act(a){const p=work.then(()=>handle(a));work=p.catch(()=>{});return p;},
    state(){return {remaining:left,open:!closed&&left>0,last:last&&{...last}};},
  };
}
