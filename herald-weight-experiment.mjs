// Synthetic, CPU-only candidate routing; scores are NOT evidence or generated answers.
// Train/dev/test topics are disjoint. English alias table and question templates are shared;
// this tests transfer to new topics, not open-domain semantic understanding.
const splits={train:['cabin','workshop','concert','clinic'],dev:['museum','garden'],test:['harbor','library','orchard','theater']};
const attrs={location:['location','where','venue'],price:['price','cost','fee'],duration:['duration','length','long']};
const words=s=>new Set(s.toLowerCase().match(/[a-z]+/g)||[]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function dataset(entities){
 const candidates=entities.flatMap(e=>Object.keys(attrs).map(a=>({id:e+' '+a,e,a})));
 const qs=[];
 for(const e of entities){
 for(const [a,forms] of Object.entries(attrs))for(const f of forms)
 qs.push({q:'remind me '+f+' for the '+e,id:e+' '+a});
 for(const q of ['remind me about the '+e,'what color was the '+e,'compare price and duration for '+e,'where was the '+e+' or '+entities[(entities.indexOf(e)+1)%entities.length]])qs.push({q,id:null});
 }
 return {candidates,qs};
}
function features(q,c){
 const tokens=words(q),ct=words(c.id),hit=[...ct].filter(w=>tokens.has(w)).length;
 const entity=+tokens.has(c.e),concept=+attrs[c.a].some(w=>tokens.has(w));
 return [1,entity,concept,entity*concept,hit/new Set([...tokens,...ct]).size];
}
function pairs(ds){return ds.qs.flatMap(q=>ds.candidates.map(c=>[features(q.q,c),+(q.id===c.id)]));}
function fit(rows,sham){
 const ys=rows.map(r=>r[1]);let seed=73;
 if(sham)for(let i=ys.length-1;i>0;i--){seed=(1664525*seed+1013904223)>>>0;const j=seed%(i+1);[ys[i],ys[j]]=[ys[j],ys[i]];}
 const w=Array(5).fill(0);
 for(let e=0;e<600;e++){let g=w.map(()=>0);rows.forEach(([x],i)=>{const d=ys[i]-1/(1+Math.exp(-dot(x,w)));x.forEach((v,k)=>g[k]+=d*v);});w.forEach((v,k)=>w[k]+=0.75*(g[k]/rows.length-0.001*v));}
 return w;
}
const train=dataset(splits.train),dev=dataset(splits.dev),test=dataset(splits.test);
const rows=pairs(train);
const arms={lexical:x=>x[4],equal:x=>(x[1]+x[2]+x[3]+x[4])/4};
for(const [name,sham] of [['trained',false],['permutedLabels',true]]){
 const w=fit(rows,sham);arms[name]=x=>1/(1+Math.exp(-dot(x,w)));
}
function rank(ds,score){return ds.qs.map(({q,id})=>({id,rank:ds.candidates.map(c=>[c.id,score(features(q,c))]).sort((a,b)=>b[1]-a[1])}));}
function counts(r,t,m){let correct=0,wrong=0,abstain=0,answerable=0;
 for(const {id,rank} of r){if(id)answerable++;if(rank[0][1]<t||rank[0][1]-rank[1][1]<=m)abstain++;else if(id===rank[0][0])correct++;else wrong++;}
 return {correct,wrong,abstain,total:r.length,answerable,precision:correct+wrong?correct/(correct+wrong):null,coverage:correct/answerable};}
for(const [arm,score] of Object.entries(arms)){const dr=rank(dev,score);let chosen={t:2,m:0,correct:0};
 for(let i=0;i<=100;i++)for(const m of [0,.01,.05,.1]){const t=i/100,c=counts(dr,t,m);if(!c.wrong&&c.correct>chosen.correct)chosen={t,m,correct:c.correct};}
 console.log(JSON.stringify({arm,devThreshold:chosen.t,devMargin:chosen.m,...counts(rank(test,score),chosen.t,chosen.m)}));
}
