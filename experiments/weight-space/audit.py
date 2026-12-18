import argparse,json,pathlib,re
import numpy as np
import pyarrow.parquet as pq
p=argparse.ArgumentParser()
p.add_argument('runs',nargs='*',default=['run-743'])
a=p.parse_args()
root=pathlib.Path(__file__).resolve().parent
def read(split):
 return [(r['sentence1'],r['sentence2'],r['label']) for r in pq.read_table(root/f'paws-{split}.parquet').to_pylist()]
norm=lambda t:' '.join(re.findall(r'\w+',t.lower()))
train=read('train');dev=read('validation');test=read('test')
seen={norm(v) for r in train+dev for v in r[:2]}
clean=np.array([norm(r[0]) not in seen and norm(r[1]) not in seen for r in test])
parent=list(range(len(test)))
def find(i):
 while parent[i]!=i:
  parent[i]=parent[parent[i]];i=parent[i]
 return i
seen_test={}
for i,(s,t,_) in enumerate(test):
 for sent in map(norm,(s,t)):
  if sent in seen_test:parent[find(i)]=find(seen_test[sent])
  else:seen_test[sent]=i
groups=np.unique([find(i) for i in range(len(test))],return_inverse=True)[1]
gc=np.bincount(groups)
for r in a.runs:
 run=root/r
 p=np.load(run/'predictions.npz')
 y=p['labels']; assert len(y)==len(test)
 arms={k:(p[k]==y).astype(np.int8) for k in p.files if k not in ('labels','novel')}
 result={'fully_unseen_sentences':int(clean.sum()),'clusters':len(gc),'largest_cluster':int(gc.max()),
         'clean_accuracy':{k:float(v[clean].mean()) for k,v in arms.items()}, 'after_excluding_smoke_rows':{k:float(v[256:].mean()) for k,v in arms.items()}, 'clustered_deltas':{}}
 for arm in ['attention-lora','full-finetune']:
  for control in ['trained-lexical','frozen-head','attention-lora-zeroed','shuffled-lora']:
   if arm not in arms or control not in arms:continue
   delta=arms[arm]-arms[control]
   sums=np.bincount(groups,weights=delta)
   rng=np.random.default_rng(8164); effects=[]
   for _ in range(40):
    sampled=rng.integers(0,len(gc),size=(100,len(gc)))
    effects.extend(sums[sampled].sum(1)/gc[sampled].sum(1))
   result['clustered_deltas'][arm+' vs '+control]={
    'delta':float(delta.mean()),'cluster_95_ci':list(map(float,np.quantile(effects,[.025,.975]))),
    'clean_delta':float(delta[clean].mean()),
   }
 (run/'cluster-audit.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
 print(json.dumps({'run':r,**result},indent=2))
