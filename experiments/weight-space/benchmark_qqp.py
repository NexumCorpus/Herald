import argparse, copy, hashlib, json, os, pathlib, re, time
from difflib import SequenceMatcher
import numpy as np
import pyarrow.parquet as pq
import torch
from torch import nn
from scipy.optimize import minimize
from scipy.special import expit
from scipy.stats import rankdata
from transformers import AutoModel
from tokenizers import BertWordPieceTokenizer
from safetensors.torch import save_file

p=argparse.ArgumentParser()
p.add_argument('--seed',type=int,default=743)
p.add_argument('--train',type=int,default=8192)
p.add_argument('--epochs',type=int,default=4)
p.add_argument('--threads',type=int,default=6)
p.add_argument('--arms',nargs='+',default=['frozen-head','attention-lora','full-finetune'])
p.add_argument('--smoke',action='store_true')
a=p.parse_args()
torch.set_num_threads(a.threads)
torch.set_num_interop_threads(1)
torch.use_deterministic_algorithms(True)
loc=pathlib.Path(__file__).resolve().parent
os.chdir(loc)
root=pathlib.Path(f"run-{a.seed}-qqp{'-smoke' if a.smoke else ''}")
root.mkdir(exist_ok=True)
def sha(p):
 return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
def read(part):
 file='validation' if part=='test' else 'train'
 t=pq.read_table(f'qqp/{file}.parquet',columns=['question1','question2','label'])
 if part=='validation':t=t.slice(0,6000)
 if part=='train':t=t.slice(6000)
 return [(r['question1'],r['question2'],int(r['label'])) for r in t.to_pylist() if isinstance(r['question1'],str) and isinstance(r['question2'],str) and r['label'] in (0,1)]
train0,dev0=read('train'),read('validation')
rng=np.random.default_rng(a.seed)
train=[train0[int(i)] for i in rng.choice(len(train0),size=a.train,replace=False)]
dev=dev0[:256] if a.smoke else dev0
tokenizer=BertWordPieceTokenizer(str(loc/'model'/'vocab.txt'),lowercase=True)
if tokenizer.get_vocab_size()!=30522 or tokenizer.encode('French fire brigade scores').ids!=[101,2413,2543,4250,7644,102]:
 raise RuntimeError('Tokenizer does not match the pinned BERT checkpoint')
tokenizer.enable_truncation(max_length=96)
tokenizer.enable_padding(length=96)
def encode(data):
 encoded=tokenizer.encode_batch([(r[0],r[1]) for r in data])
 x={'input_ids':torch.tensor([z.ids for z in encoded]),'token_type_ids':torch.tensor([z.type_ids for z in encoded]),'attention_mask':torch.tensor([z.attention_mask for z in encoded])}
 return x,torch.tensor([r[2] for r in data],dtype=torch.float32)
def batches(pack,ids):
 x,y=pack
 for idx in ids.split(128):
  # Crop padding for throughput without changing position IDs.
  stop=int(x['attention_mask'][idx].sum(1).max())
  yield {k:v[idx,:stop] for k,v in x.items()},y[idx]
class LoRA(nn.Module):
 def __init__(self,m,rank=16):
  super().__init__()
  self.base=m
  self.A=nn.Linear(m.in_features,rank,bias=False)
  self.B=nn.Linear(rank,m.out_features,bias=False)
  nn.init.normal_(self.A.weight,std=0.02)
  nn.init.zeros_(self.B.weight)
  self.active=True
 def forward(self,x):
  y=self.base(x)
  return y+2*self.B(self.A(x)) if self.active else y
class Pair(nn.Module):
 def __init__(self,arm):
  super().__init__()
  self.enc=AutoModel.from_pretrained(str(loc/'model'),local_files_only=True,use_safetensors=True)
  self.head=nn.Sequential(nn.Linear(self.enc.config.hidden_size*5,128),nn.GELU(),nn.Dropout(.10),nn.Linear(128,1))
  for z in self.enc.parameters():z.requires_grad_(arm=='full-finetune')
  if arm in ('attention-lora','shuffled-lora'):
   for layer in self.enc.encoder.layer:
    layer.attention.self.query=LoRA(layer.attention.self.query)
    layer.attention.self.value=LoRA(layer.attention.self.value)
 def forward(self,x):
  h=self.enc(**x).last_hidden_state
  def pool(segment):
   mask=((x['token_type_ids']==segment)&x['attention_mask'].bool()&(x['input_ids']!=101)&(x['input_ids']!=102)).unsqueeze(-1)
   return (h*mask).sum(1)/mask.sum(1).clamp(min=1)
  l,r=pool(0),pool(1)
  return self.head(torch.cat([h[:,0],l,r,(l-r).abs(),l*r],dim=1)).squeeze(1)
def scores(m,d):
 m.eval();out=[]
 with torch.no_grad():
  for x,_ in batches(d,torch.arange(len(d[1]))):out.extend(m(x).sigmoid().tolist())
 return np.array(out)
def metrics(s,y,t):
 z=s>=t;n0=(y==0).sum();n1=(y==1).sum()
 ranks=rankdata(s)
 return {'accuracy':float((z==y).mean()),
         'balanced_accuracy':float(((z[y==1]).mean()+(~z[y==0]).mean())/2),
         'auc':float((ranks[y==1].sum()-n1*(n1+1)/2)/(n1*n0)),
         'precision':float((y[z]==1).mean()) if z.any() else None,
         'positive_recall':float(z[y==1].mean()),'false_positive_rate':float(z[y==0].mean()),
         'true_positive':int((z&(y==1)).sum()),'false_positive':int((z&(y==0)).sum()),
         'n':len(y),'threshold':float(t)}
def balanced(s,y,t):
 z=s>=t
 return float((z[y==1].mean()+(~z[y==0]).mean())/2)
def threshold(s,y):
 return max(np.r_[np.linspace(0.01,0.99,99),0.99999,1.01],
            key=lambda t:(balanced(s,y,t),-abs(t-0.5)))
def precision_cut(s,y):
 # Pick by coverage on validation; stable threshold grid, never test labels.
 best=None
 for t in np.linspace(0.01,0.999,300):
  use=s>=t
  n=int(use.sum())
  if n<150:continue
  p=float(y[use].mean());z=1.96
  lower=(p+z*z/(2*n)-z*np.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n)
  if lower>=0.9 and (best is None or n>best[0]):best=(n,float(t))
 return best[1] if best else None
def selected_precision(s,y,t):
 if t is None:return {'threshold':None,'n':0,'precision':None,'coverage':0.0}
 use=s>=t;n=int(use.sum())
 return {'threshold':t,'n':n,'precision':float(y[use].mean()) if n else None,'coverage':n/len(y)}
def lexical(rows):
 out=[]
 for a1,b1,_ in rows:
  a2=re.findall(r'\w+',a1.lower());b2=re.findall(r'\w+',b1.lower())
  A=set(a2);B=set(b2);C=set(zip(a2,a2[1:]));D=set(zip(b2,b2[1:]))
  j=lambda x,y:len(x&y)/max(1,len(x|y))
  out.append([1,j(A,B),j(C,D),SequenceMatcher(None,a2,b2,autojunk=False).ratio(),
              min(len(a2),len(b2))/max(1,len(a2),len(b2))])
 return np.array(out)
def logitfit(x,y):
 def calc(w):
  z=x@w
  return np.logaddexp(0,z).mean()-(z*y).mean()+1e-3*(w[1:]@w[1:])/2, x.T@(expit(z)-y)/len(y)+np.r_[0,1e-3*w[1:]]
 return minimize(calc,np.zeros(x.shape[1]),jac=True,method='L-BFGS-B').x
train_pack,dev_pack=encode(train),encode(dev)
ys,yd=train_pack[1].numpy().astype(int),dev_pack[1].numpy().astype(int)
lex=logitfit(lexical(train),ys)
lexdev=expit(lexical(dev)@lex)
ltd=threshold(lexdev,yd)
fitted={}
run_start=time.monotonic()
for arm in a.arms:
 torch.manual_seed(a.seed)
 m=Pair(arm); params={n:v for n,v in m.named_parameters() if v.requires_grad}
 lr={'frozen-head':0.002,'attention-lora':0.002,'shuffled-lora':0.002,'full-finetune':0.0004}[arm]
 optim=torch.optim.AdamW(params.values(),lr=lr,weight_decay=0.01)
 gen=torch.Generator().manual_seed(a.seed+13)
 tr=train_pack if arm!='shuffled-lora' else (train_pack[0],train_pack[1][torch.randperm(len(ys),generator=torch.Generator().manual_seed(a.seed+91))])
 best=None
 for epoch in range(1,a.epochs+1):
  m.train()
  for x,y in batches(tr,torch.randperm(len(ys),generator=gen)):
   optim.zero_grad(set_to_none=True)
   loss=nn.functional.binary_cross_entropy_with_logits(m(x),y)
   loss.backward();nn.utils.clip_grad_norm_(params.values(),1.0);optim.step()
  vd=scores(m,dev_pack); vt=threshold(vd,yd); val=metrics(vd,yd,vt)
  print(json.dumps({'phase':'dev','arm':arm,'epoch':epoch,'trainable':sum(v.numel() for v in params.values()),**val,'elapsed':round(time.monotonic()-run_start,1)}),flush=True)
  if best is None or (val['balanced_accuracy'],val['auc'])>(best[0]['balanced_accuracy'],best[0]['auc']):
   best=(val,epoch,{n:v.detach().cpu().contiguous().clone() for n,v in params.items()})
 assert best is not None
 with torch.no_grad():
  for n,v in params.items():v.copy_(best[2][n])
 if arm in ('attention-lora','shuffled-lora'):
  for mod in m.modules():
   if isinstance(mod,LoRA):mod.active=False
  zero_dev=scores(m,dev_pack); zero_cut=threshold(zero_dev,yd)
  for mod in m.modules():
   if isinstance(mod,LoRA):mod.active=True
 else:zero_cut=None
 save_file(best[2],str(root/(arm+'.safetensors')),metadata={'arm':arm,'seed':str(a.seed),'epoch':str(best[1])})
 fitted[arm]=(m,best[0],best[1],zero_cut,precision_cut(scores(m,dev_pack),yd))
 del optim,params,best

# First test-label read, after every arm and cutoff has been frozen.
all_test=read('test');test=all_test[:256] if a.smoke else all_test
test_pack=encode(test);yt=test_pack[1].numpy().astype(int)
def key(row):
 return tuple(sorted(' '.join(s.lower().split()) for s in row[:2]))
seen={key(row) for row in train0+dev0}
novel=np.array([key(row) not in seen for row in test],dtype=bool)
result={'seed':a.seed,'train':len(train),'dev':len(dev),'test':len(test),'test_pairs_not_in_train_dev':int(novel.sum()),
        'data_sha256':{part:sha(f'qqp/{part}.parquet') for part in ['train','validation']},
        'model_revision':pathlib.Path('model-revision.txt').read_text().strip(),
        'base_sha256':sha('model/model.safetensors'),'metrics':{}}
pred={}
def report(arm,s,t,pc=None,**extra):
 pred[arm]=s>=t
 result['metrics'][arm]={**metrics(s,yt,t),'precision_gate':selected_precision(s,yt,pc),**extra}
 if novel.any() and len(set(yt[novel]))>1:result['metrics'][arm]['novel_pairs']=metrics(s[novel],yt[novel],t)
 print(json.dumps({'phase':'test','arm':arm,**result['metrics'][arm]}),flush=True)
report('majority',np.full(len(test),float(ys.mean()>=0.5)),0.5)
report('trained-lexical',expit(lexical(test)@lex),ltd,precision_cut(lexdev,yd))
for arm,(m,val,epoch,zero_cut,pc) in fitted.items():
 report(arm,scores(m,test_pack),val['threshold'],pc,dev_balanced=val['balanced_accuracy'],epoch=epoch)
 if zero_cut is not None:
  for mod in m.modules():
   if isinstance(mod,LoRA):mod.active=False
  report(arm+'-zeroed',scores(m,test_pack),zero_cut)
comp={}
for arm in ('attention-lora','full-finetune'):
 for base in ('trained-lexical','frozen-head','attention-lora-zeroed'):
  if arm not in pred or base not in pred:continue
  v=(pred[arm]==yt).astype(int)-(pred[base]==yt).astype(int)
  proportions=np.array([(v==-1).mean(),(v==0).mean(),(v==1).mean()])
  boot=np.random.default_rng(603).multinomial(len(v),proportions,size=10000)
  lo,hi=np.quantile((boot[:,2]-boot[:,0])/len(v),[.025,.975])
  comp[arm+' vs '+base]={'delta_accuracy':float(v.mean()),'ci95':[float(lo),float(hi)],
    'better_pairs':int((v==1).sum()),'worse_pairs':int((v==-1).sum())}
result['paired_accuracy']=comp
result['elapsed_seconds']=round(time.monotonic()-run_start,2)
(root/'result.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
np.savez_compressed(root/'predictions.npz',labels=yt,novel=novel,**pred)
print(json.dumps({'phase':'comparison','comparisons':comp,'elapsed':result['elapsed_seconds']}),flush=True)
