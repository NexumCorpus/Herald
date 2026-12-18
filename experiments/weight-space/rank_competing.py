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
grouped=collections.defaultdict(lambda:collections.defaultdict(list))
for i,r in enumerate(test):
 grouped[key(r['sentence1'])][key(r['sentence2'])].append(i)
groups=[]
for candidates in grouped.values():
 unique=[ids[0] for ids in candidates.values() if len({test[i]['label'] for i in ids})==1]
 if {test[i]['label'] for i in unique}=={0,1}:groups.append(unique)
ids=sorted({i for g in groups for i in g});rowpos={i:j for j,i in enumerate(ids)}
rows=[test[i] for i in ids]
label=np.array([r['label'] for r in rows])
def score(values):
 hit,win=[],[]
 for group in groups:
  i=np.array([rowpos[id] for id in group]);s=values[i];l=label[i]
  top=(s>=s.max()-1e-12)
  hit.append(float(l[top].mean()))
  margin=s[l==1,None]-s[None,l==0]
  win.append(float((margin>1e-12).mean()+0.5*(abs(margin)<=1e-12).mean()))
 return {'macro_top1':float(np.mean(hit)),'macro_pair_win':float(np.mean(win))}
tok=BertWordPieceTokenizer(str(root/'model'/'vocab.txt'),lowercase=True)
assert tok.get_vocab_size()==30522
tok.enable_truncation(max_length=96);tok.enable_padding(length=96)
enc=tok.encode_batch([(r['sentence1'],r['sentence2']) for r in rows])
pack={'input_ids':torch.tensor([z.ids for z in enc]),'token_type_ids':torch.tensor([z.type_ids for z in enc]),'attention_mask':torch.tensor([z.attention_mask for z in enc])}
def predict(arm,zero=False):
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
out={'groups':len(groups),'unique_candidate_rows':len(rows),'scores':{'trained-lexical':score(lex(rows)@lexfit)}}
for arm in ['frozen-head','attention-lora','shuffled-lora','full-finetune']:
 if (root/a.run/(arm+'.safetensors')).is_file():out['scores'][arm]=score(predict(arm))
if 'attention-lora' in out['scores']:out['scores']['attention-lora-zeroed']=score(predict('attention-lora',zero=True))
(root/a.run/'same-anchor-ranking.json').write_text(json.dumps(out,indent=2),encoding='utf-8')
print(json.dumps(out,indent=2),flush=True)
