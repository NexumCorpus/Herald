const nonempty=(x,n)=>typeof x==='string'&&x.trim().length>0&&Buffer.byteLength(x,'utf8')<=n;
const keyOk=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,39}$/.test(x);
const reviewIdOk=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(x);
const revOk=x=>Number.isSafeInteger(x)&&x>=1;
const shape=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const no=code=>({ok:false,code});
const localKey=k=>'p-'+k;
const logicalReceipt=(result,key)=>result.ok?{ok:true,code:result.code,key,revision:result.revision}:result;
const valid=(x)=>shape(x,['version','title','draft','why','decision'])&&x.version===1&&
  nonempty(x.title,140)&&nonempty(x.draft,2000)&&nonempty(x.why,1000)&&
  (x.decision===null || (shape(x.decision,['reviewId','reviewRevision','excerpt','objection','choice','reason'])&&reviewIdOk(x.decision.reviewId)&&
    revOk(x.decision.reviewRevision)&&nonempty(x.decision.excerpt,400)&&nonempty(x.decision.objection,1200)&&
    ['revise','keep','defer'].includes(x.decision.choice)&&nonempty(x.decision.reason,1000)));

/**
 * One project's draft and authorship rationale share a revision, so restarting
 * cannot pair the new draft with an unrelated old reason. The host provides a
 * review of a seen revision; the model supplies its disposition, not authority.
 */
export function connectProjectContinuity(workshop){
  if(!workshop||typeof workshop.act!=='function')throw new TypeError('Missing workshop capability');
  async function read(key){
    if(!keyOk(key))return no('invalid');
    const found=await workshop.act({op:'read',key:localKey(key)});
    if(!found.ok)return found;
    try{
      const project=JSON.parse(found.text);
      if(valid(project))return {ok:true,code:'found',revision:found.revision,project};
    }catch{}
    return no('invalid-project');
  }
  return {
    async list(){
      const result=await workshop.act({op:'list'});
      return result.ok?{ok:true,projects:result.cards.filter(x=>x.key.startsWith('p-')).map(x=>({key:x.key.slice(2),revision:x.revision}))}:result;
    },
    read,
    async create({key,title,draft,why}={}){
      const project={version:1,title,draft,why,decision:null};
      if(!keyOk(key)||!valid(project))return no('invalid');
      return logicalReceipt(await workshop.act({op:'create',key:localKey(key),text:JSON.stringify(project)}),key);
    },
    async respond(review, response){
      if(!shape(review,['id','key','revision','excerpt','objection'])||!reviewIdOk(review.id)||
          !keyOk(review.key)||!revOk(review.revision)||!nonempty(review.excerpt,400)||!nonempty(review.objection,1200)||
          !shape(response,['choice','reason','draft'])||!['revise','keep','defer'].includes(response.choice)||
          !nonempty(response.reason,1000)||(response.choice==='revise'?!nonempty(response.draft,2000):response.draft!==null))
        return no('invalid');
      const found=await read(review.key);
      if(!found.ok)return found;
      if(found.revision!==review.revision||!found.project.draft.includes(review.excerpt))return no('stale-review');
      if(response.choice==='revise'&&response.draft===found.project.draft)return no('unchanged-revision');
      const project={...found.project,draft:response.choice==='revise'?response.draft:found.project.draft,
        decision:{reviewId:review.id,reviewRevision:review.revision,excerpt:review.excerpt,objection:review.objection,choice:response.choice,reason:response.reason}};
      return logicalReceipt(await workshop.act({op:'edit',key:localKey(review.key),expectedRevision:found.revision,text:JSON.stringify(project)}),review.key);
    }
  };
}
