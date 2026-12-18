"""Same-anchor ranking: can the learned weights choose the right neighbor?
A group must have at least one positive and one negative in the official test.
Scores are not used to modify the benchmark or train the model.
"""
import argparse,collections,json,pathlib,re
from difflib import SequenceMatcher
import numpy as np
import pyarrow.parquet as pq
import torch
from torch import nn
from scipy.optimize import minimize
from scipy.special import expit
from transformers import AutoModel
from tokenizers import BertWordPieceTokenizer
from safetensors.torch import load_file
p=argparse.ArgumentParser()
p.add_argument('--run',default='run-743-pinned')
p.add_argument('--seed',type=int,default=743)
p.add_argument('--train',type=int,default=8192)
a=p.parse_args()
root=pathlib.Path(__file__).resolve().parent
torch.set_num_threads(4)
def read(name):
 return pq.read_table(root/f'paws-{name}.parquet').to_pylist()
train,test=read('train'),read('test')
train=[train[int(i)] for i in np.random.default_rng(a.seed).choice(len(train),a.train,replace=False)]
def tokens(s):return re.findall(r'\w+',s.lower())
def key(s):return ' '.join(tokens(s))
def lex(rows):
 out=[]
 for row in rows:
  x,y=map(tokens,[row['sentence1'],row['sentence2']])
  A=set(x);B=set(y);C=set(zip(x,x[1:]));D=set(zip(y,y[1:]))
  j=lambda x,y:len(x&y)/max(1,len(x|y))
  out.append([1,j(A,B),j(C,D),SequenceMatcher(None,x,y,autojunk=False).ratio(),
    min(len(x),len(y))/max(1,len(x),len(y))])
 return np.array(out)
x=lex(train); y=np.array([r['label'] for r in train])
def loss(w):
 z=x@w
 return np.logaddexp(0,z).mean()-(z*y).mean()+1e-3*(w[1:]@w[1:])/2, x.T@(expit(z)-y)/len(y)+np.r_[0,1e-3*w[1:]]
lexfit=minimize(loss,np.zeros(5),jac=True,method='L-BFGS-B').x
def prepare(data):
 grouped=collections.defaultdict(lambda:collections.defaultdict(list))
 for i,r in enumerate(data):
  grouped[key(r['sentence1'])][key(r['sentence2'])].append(i)
 groups=[]
 for candidates in grouped.values():
  unique=[ids[0] for ids in candidates.values() if len({data[i]['label'] for i in ids})==1]
  if {data[i]['label'] for i in unique}=={0,1}:groups.append(unique)
 ids=sorted({i for g in groups for i in g});pos={i:j for j,i in enumerate(ids)}
 rows=[data[i] for i in ids]
 return rows,[[pos[id] for id in g] for g in groups],np.array([r['label'] for r in rows])
tok=BertWordPieceTokenizer(str(root/'model'/'vocab.txt'),lowercase=True)
assert tok.get_vocab_size()==30522
tok.enable_truncation(max_length=96);tok.enable_padding(length=96)
def predict(arm,rows,zero=False):
 enc=tok.encode_batch([(r['sentence1'],r['sentence2']) for r in rows])
 pack={'input_ids':torch.tensor([z.ids for z in enc]),'token_type_ids':torch.tensor([z.type_ids for z in enc]),'attention_mask':torch.tensor([z.attention_mask for z in enc])}
 overlay=load_file(str(root/a.run/(arm+'.safetensors')))
 model=AutoModel.from_pretrained(str(root/'model'),local_files_only=True,use_safetensors=True).eval()
 head=nn.Linear(model.config.hidden_size,1).eval()
 head.load_state_dict({'weight':overlay['head.weight'],'bias':overlay['head.bias']})
 mods=dict(model.named_modules())
 with torch.no_grad():
  for n,w in model.named_parameters():
   if 'enc.'+n in overlay:w.copy_(overlay['enc.'+n])
  if not zero:
   for n in overlay:
    if not n.endswith('.A.weight'):continue
    pre=n.removesuffix('.A.weight')
    mods[pre.removeprefix('enc.')].weight.add_(2*(overlay[pre+'.B.weight'] @ overlay[n]))
  values=[]
  for off in range(0,len(rows),128):
   stop=off+128
   cut=int(pack['attention_mask'][off:stop].sum(1).max())
   x={k:v[off:stop,:cut] for k,v in pack.items()}
   values.extend(head(model(**x).last_hidden_state[:,0]).squeeze(1).tolist())
 return np.array(values)
def score(values,groups,label):
 maxima, wins=[],[]
 for g in groups:
  i=np.array(g);s=values[i];l=label[i]
  top=s>=s.max()-1e-12
  maxima.append(float(l[top].mean()))
  d=s[l==1,None]-s[None,l==0]
  wins.append(float((d>1e-12).mean()+.5*(abs(d)<=1e-12).mean()))
 return np.array(maxima),np.array(wins)
def fit(x,groups,labels):
 blocks=[]
 for g in groups:
  i=np.array(g);l=labels[i];a=x[i][l==1];b=x[i][l==0]
  blocks.extend((a[:,None,:]-b[None,:,:]).reshape(-1,x.shape[1]))
 d=np.array(blocks)
 def objective(w):
  z=d@w
  return np.logaddexp(0,-z).mean()+.005*(w@w)/2, -(d.T@expit(-z))/len(z)+.005*w
 return minimize(objective,np.zeros(x.shape[1]),jac=True,method='L-BFGS-B').x
dr,dg,dy=prepare(read('validation'))
tr,tg,ty=prepare(test)
dx,tx=lex(dr)[:,1:],lex(tr)[:,1:]
d_lora,t_lora=predict('attention-lora',dr),predict('attention-lora',tr)
d_ablate,t_ablate=predict('attention-lora',dr,True),predict('attention-lora',tr,True)
alphas={
 'lexical_dev_rank':(dx,tx),
 'lexical_plus_same_head_zeroed':(np.c_[dx,d_ablate],np.c_[tx,t_ablate]),
 'lexical_plus_edited_weights':(np.c_[dx,d_lora],np.c_[tx,t_lora]),
}
result={'dev_groups':len(dg),'test_groups':len(tg),'arms':{}}
top={}
for arm,(x,z) in alphas.items():
 weights=fit(x,dg,dy)
 top[arm],win=score(z@weights,tg,ty)
 result['arms'][arm]={'top1':float(top[arm].mean()),'pair_win':float(win.mean()),'weights':weights.tolist()}
result['paired_comparisons']={}
for cmp in ['lexical_dev_rank','lexical_plus_same_head_zeroed']:
 d=top['lexical_plus_edited_weights']-top[cmp]
 rr=np.random.default_rng(854)
 boot=np.concatenate([d[rr.integers(0,len(d),size=(100,len(d)))].mean(1) for _ in range(50)])
 result['paired_comparisons'][cmp]={'delta':float(d.mean()),'ci95':np.quantile(boot,[.025,.975]).tolist()}
(root/a.run/'hybrid-ranking.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
print(json.dumps(result,indent=2),flush=True)
