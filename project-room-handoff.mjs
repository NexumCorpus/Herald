const own=(obj,keys)=>obj!==null&&typeof obj==='object'&&Object.getPrototypeOf(obj)===Object.prototype&&
  Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
const label=(x,max)=>typeof x==='string'&&x.length<=max&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x);
const revision=x=>Number.isSafeInteger(x)&&x>=1;
const fits=x=>typeof x==='string'&&x.trim().length>0&&Buffer.byteLength(x,'utf8')<=1200;
const no=code=>({ok:false,code});
const hidden=()=>no('unavailable');

/**
 * Only the host constructs scope-bound capabilities. For a model, expose roomView
 * alone. owner.publish is for an explicitly approved revision and exact excerpt,
 * never an instruction embedded in a room message. sharedWorkshop must be a
 * distinct store; this adapter neither posts nor shows private project metadata.
 */
export function connectProjectRoomHandoff({privateProjects,sharedWorkshop,room}={}){
  if(!label(room,14)||typeof privateProjects?.read!=='function'||typeof sharedWorkshop?.act!=='function')
    throw new TypeError('Invalid project room handoff');
  const storageKey=alias=>'share-'+room+'--'+alias;
  const validAlias=x=>label(x,24);
  function unpack(found){
    if(!found?.ok)return null;
    try{
      const x=JSON.parse(found.text);
      if(!own(x,['room','excerpt','withdrawn'])||x.room!==room||
        !(x.withdrawn===false&&fits(x.excerpt)||x.withdrawn===true&&x.excerpt===null))return null;
      return x;
    }catch{return null;}
  }
  const roomView=Object.freeze({
    async read(alias){
      if(!validAlias(alias))return hidden();
      const found=await sharedWorkshop.act({op:'read',key:storageKey(alias)});
      const record=unpack(found);
      return record?.withdrawn===false?{ok:true,code:'shared',excerpt:record.excerpt}:hidden();
    },
  });
  const owner=Object.freeze({
    async publish(input){
      if(!own(input,['projectKey','revision','alias','excerpt'])||!label(input.projectKey,40)||
        !revision(input.revision)||!validAlias(input.alias)||!fits(input.excerpt))return no('invalid');
      const {projectKey,revision:approvedRevision,alias,excerpt}=input;
      const found=await privateProjects.read(projectKey);
      if(!found?.ok)return no('source-unavailable');
      if(found.revision!==approvedRevision||typeof found.project?.draft!=='string'||
          !found.project.draft.includes(excerpt))return no('stale-source');
      return sharedWorkshop.act({op:'create',key:storageKey(alias),
        text:JSON.stringify({room,excerpt,withdrawn:false})});
    },
    async withdraw(input){
      if(!own(input,['alias','expectedRevision'])||!validAlias(input.alias)||!revision(input.expectedRevision))return no('invalid');
      const {alias,expectedRevision}=input;
      const found=await sharedWorkshop.act({op:'read',key:storageKey(alias)});
      const record=unpack(found);
      if(!record||record.withdrawn)return hidden();
      if(found.revision!==expectedRevision)return no('conflict');
      return sharedWorkshop.act({op:'edit',key:storageKey(alias),expectedRevision,
        text:JSON.stringify({room,excerpt:null,withdrawn:true})});
    },
  });
  return {owner,roomView};
}
