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
p.add_argument('--train',type=int,default=12288)
p.add_argument('--epochs',type=int,default=4)
p.add_argument('--threads',type=int,default=6)
p.add_argument('--arms',nargs='+',default=['frozen-head','attention-lora','full-finetune'])
p.add_argument('--smoke',action='store_true')
p.add_argument('--rounds',type=int,default=5)
p.add_argument('--gate',type=int,default=4096)
p.add_argument('--blind',type=int,default=8192)
p.add_argument('--cal',type=int,default=6400)
p.add_argument('--cpu',action='store_true')
a=p.parse_args()
torch.set_num_threads(a.threads)
torch.set_num_interop_threads(1)
torch.use_deterministic_algorithms(True)
loc=pathlib.Path(__file__).resolve().parent
os.chdir(loc)
root=pathlib.Path(f"splice-loop-{a.seed}{'-smoke' if a.smoke else ''}")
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
# All model inference and matrix solves run on the GPU. No optimizer/autograd.
import subprocess
from safetensors.torch import load_file
device=torch.device('cuda' if not a.cpu else 'cpu')
if not a.cpu and not torch.cuda.is_available():
 raise SystemExit('CUDA was requested but unavailable; not silently falling back.')
if not a.cpu:
 torch.backends.cuda.matmul.allow_tf32=False
 torch.backends.cudnn.allow_tf32=False
torch.set_grad_enabled(False)
run=root
run.mkdir(exist_ok=True)
thermals=run/'thermals.jsonl'
def thermal(force=False):
 now=time.monotonic()
 if not force and now-thermal.last<4:return
 thermal.last=now
 try:
  raw=subprocess.check_output(['nvidia-smi','--query-gpu=temperature.gpu,utilization.gpu,memory.used',
    '--format=csv,noheader,nounits'],timeout=4,text=True).strip().splitlines()[0]
  degree,util,mem=map(int,raw.split(','))
 except Exception as e:
  if device.type=='cuda':raise RuntimeError('GPU temperature monitoring unavailable; halted') from e
  return
 row={'utc_unix':round(time.time(),2),'gpu_c':degree,'gpu_util_pct':util,'vram_mib':mem}
 with thermals.open('a',encoding='utf-8') as f:f.write(json.dumps(row)+'\n')
 if degree>=75:raise RuntimeError(f'GPU thermal stop: {degree} C')
thermal.last=0.0
thermal(True)
print(json.dumps({'phase':'setup','device':str(device),'detail':torch.cuda.get_device_name(0) if not a.cpu else 'CPU'}),flush=True)
# Hold-out rows and their complete normalized sentences are kept out of edits.
def norm(t):return ' '.join(re.findall(r'\w+',t.lower()))
def rowkey(r):return tuple(sorted((norm(r[0]),norm(r[1]))))
def names(rows):return {w for r in rows for w in rowkey(r)}
known=names(train+dev)
old_pairs={rowkey(r) for r in train+dev}
first=read('test')
official_names=names(first)
gen=np.random.default_rng(19101)
order=gen.permutation(len(train0))
blocked=known|official_names
chosen=[]
for i in order:
 row=train0[int(i)];ks=rowkey(row)
 if len(set(ks))!=2 or any(k in blocked for k in ks):continue
 chosen.append(row);blocked.update(ks)
 if len(chosen)==a.gate+a.blind:break
if len(chosen)!=a.gate+a.blind:raise RuntimeError('Could not reserve disjoint gate/locked splits')
gate=chosen[:a.gate];blind=chosen[a.gate:]
guard=names(chosen)|official_names
calpool=[]; seen=set()
for i in order:
 row=train0[int(i)];k=rowkey(row)
 if k in old_pairs or k in seen or any(s in guard for s in k):continue
 calpool.append(row);seen.add(k)
 if len(calpool)>=a.rounds*a.cal+128:break
if len(calpool)<a.rounds*a.cal:raise RuntimeError('Insufficient disjoint edit rows')
def digest(rows):
 return hashlib.sha256(json.dumps([rowkey(r) for r in rows],sort_keys=True).encode()).hexdigest()
manifest={'gate':{'n':len(gate),'sha256':digest(gate)},'blind':{'n':len(blind),'sha256':digest(blind)},
 'edit_batches':[digest(calpool[i:i+a.cal]) for i in range(0,a.rounds*a.cal,a.cal)],'initial_training':len(train),
 'included_benchmarks':{'QQP_official':len(first),'PAWS_official':pq.read_metadata('paws-test.parquet').num_rows}}
(run/'splits.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')

# Recover the exact winning QQP parent; merge the four Q/V matrices into a copy.
model=Pair('attention-lora').eval()
original=load_file(str(loc/'run-743-qqp'/'attention-lora.safetensors'))
params=dict(model.named_parameters())
for key,value in original.items():params[key].copy_(value)
for layer in model.enc.encoder.layer:
 for field in ('query','value'):
  mod=getattr(layer.attention.self,field)
  mod.base.weight.add_(2*(mod.B.weight @ mod.A.weight))
  setattr(layer.attention.self,field,mod.base)
model=model.to(device).eval()
initial={n:v.detach().cpu().contiguous().clone() for n,v in model.named_parameters()
 if n.startswith('head.') or n.endswith(('query.weight','value.weight'))}
last=model.enc.encoder.layer[-1].output
ff=last.dense.weight
head=model.head[-1].weight
bias=model.head[-1].bias
initial['enc.encoder.layer.1.output.dense.weight']=ff.detach().cpu().contiguous().clone()
def feed(pack):
 for x,y in batches(pack,torch.arange(len(pack[1]))):
  thermal()
  yield {k:v.to(device) for k,v in x.items()},y.to(device)
def predict(m,pack):
 out=[]
 with torch.no_grad():
  for x,_ in feed(pack):out.append(m(x).float().cpu().numpy())
 return np.concatenate(out)
def ps(z):return expit(z.astype(np.float64))
def auc(z,y):
 ranks=rankdata(z)
 num=y.sum(); den=len(y)-num
 return float((ranks[y==1].sum()-num*(num+1)/2)/(num*den))
def records(stats):
 print(json.dumps(stats),flush=True)
 with (run/'events.jsonl').open('a',encoding='utf-8') as f:f.write(json.dumps(stats)+'\n')
def save_state(name):
 d={n:p.detach().cpu().contiguous().clone() for n,p in model.named_parameters() if n in initial}
 delta=sum(float((d[n]-initial[n]).square().sum()) for n in d)**.5
 save_file(d,str(run/(name+'.safetensors')),
  metadata={'method':'no autograd; projected direct numerical solve','initial':'QQP rank-16 merged parent'})
 return delta
def capture(pack):
 stash={}
 def before_dense(_m,x):stash['features']=x[0]
 def before_ln(_m,x):stash['pre_ln']=x[0]
 h1=last.dense.register_forward_pre_hook(before_dense)
 h2=last.LayerNorm.register_forward_pre_hook(before_ln)
 try:
  for x,y in feed(pack):
   h=model.enc(**x).last_hidden_state
   a=stash['features'];pre=stash['pre_ln']
   masks=[((x['token_type_ids']==seg)&x['attention_mask'].bool()&(x['input_ids']!=101)&(x['input_ids']!=102)).unsqueeze(-1).float() for seg in (0,1)]
   l,r=[(h*m).sum(1)/m.sum(1).clamp(min=1) for m in masks]
   v=torch.cat([h[:,0],l,r,(l-r).abs(),l*r],1)
   raw=model.head[0](v); hidden=model.head[1](raw)
   z=model.head[-1](hidden).squeeze(1);p=z.sigmoid()
   # Explicit directional sensitivity, not autograd or gradient descent.
   dgelu=.5*(1+torch.erf(raw*.7071067811865476))+raw*torch.exp(-.5*raw.square())*.3989422804014327
   gf=(dgelu*head) @ model.head[0].weight
   c1,gl,gr,gd,gp=gf.chunk(5,1); sign=(l-r).sign()
   gl=gl+gd*sign+gp*r;gr=gr-gd*sign+gp*l
   gy=masks[0]*gl[:,None]/masks[0].sum(1,keepdim=True).clamp(min=1)+masks[1]*gr[:,None]/masks[1].sum(1,keepdim=True).clamp(min=1)
   gy[:,0]+=c1
   xcenter=pre-pre.mean(-1,keepdim=True)
   inv=(xcenter.square().mean(-1,keepdim=True)+last.LayerNorm.eps).rsqrt()
   xhat=xcenter*inv
   g=gy*last.LayerNorm.weight
   gx=inv*(g-g.mean(-1,keepdim=True)-xhat*(g*xhat).mean(-1,keepdim=True))
   yield a,gx,hidden,p,y
 finally:h1.remove();h2.remove()
def ridge(j,p,y,lam):
 weight=(p*(1-p)).clamp(min=.03)
 g=j.T @ (y-p)
 h=j.T @ (j*weight[:,None])
 penalty=h.diag().mean().clamp(min=1e-6)*lam
 return torch.linalg.solve(h+penalty*torch.eye(h.size(0),device=device),g)
def direct_candidates(pack,round_n):
 cross=torch.zeros(ff.shape,device=device);features=[];probs=[];ys=[]
 for act,gx,hidden,p,y in capture(pack):
  cross+=(gx*(y-p)[:,None,None]).flatten(0,1).T @ act.flatten(0,1)
  features.append(hidden);probs.append(p);ys.append(y)
 h=torch.cat(features);P=torch.cat(probs);Y=torch.cat(ys)
 headJ=torch.cat([h,torch.ones(h.shape[0],1,device=device)],1)
 dh=ridge(headJ,P,Y,.10)
 # Text-derived left/right basis. Fit a new cut through that subspace.
 U,S,Vh=torch.linalg.svd(cross,full_matrices=False)
 k=3 if round_n%2 else 4
 U=U[:,:k];V=Vh[:12].T.contiguous()
 J=[]
 for act,gx,_,_,_ in capture(pack):
  xg=gx@U;xa=act@V
  J.append(torch.einsum('btk,btj->bkj',xg,xa).flatten(1))
 J=torch.cat(J)
 dc=ridge(J,P,Y,.25).reshape(k,12)
 dw=U@dc@V.T
 # Bound magnitudes so a bad local approximation cannot make a huge edit.
 dw*=min(1.,.045*float(ff.norm())/max(1e-9,float(dw.norm())))
 dh*=min(1.,.35*float(head.norm())/max(1e-9,float(dh[:-1].norm())))
 return dw,dh
def overlap(r):
 x=set(norm(r[0]).split());y=set(norm(r[1]).split());return len(x&y)/max(1,len(x|y))
src=load_file(str(loc/'direct-loop-743'/'winner.safetensors'))
for n,w in model.named_parameters():
 if n in src:w.copy_(src[n].to(device))
with open(loc/'direct-loop-743'/'result.json',encoding='utf-8') as f:
 assert json.load(f)['accepted']>0
edit=load_file(str(loc/'run-743-pinned'/'attention-lora.safetensors'))
pp=pq.read_table('paws-validation.parquet').to_pylist()
pawsdev=[(r['sentence1'],r['sentence2'],int(r['label'])) for r in pp]
pgpack=encode(pawsdev);qgpack=encode(gate)
py=np.array([x[2] for x in pawsdev]);qy=np.array([x[2] for x in gate])
basep=predict(model,pgpack);baseq=predict(model,qgpack)
ap,aq=auc(basep,py),auc(baseq,qy)
best=None; trials=[]
params=dict(model.named_parameters())
projectors={}
for key in sorted(edit):
 if not key.endswith('.A.weight'):continue
 pre=key[:-9];n=pre+'.weight'
 projectors[n]=2*(edit[pre+'.B.weight']@edit[key]).to(device)
assert len(projectors)==4
for scope in ['first','last','both']:
 for w in [-.5,-.25,.25,.5,1.]:
  for n,delta in projectors.items():
   use=scope=='both' or (scope=='first' and '.layer.0.' in n) or (scope=='last' and '.layer.1.' in n)
   params[n].copy_(src[n].to(device)+(w*delta if use else 0))
  q=predict(model,qgpack);p=predict(model,pgpack)
  newq,newp=auc(q,qy),auc(p,py)
  allow=newq>=aq-.003 and newp>=ap+.004
  t={'scope':scope,'coefficient':w,'qqp_dev_auc':newq,'paws_dev_auc':newp,'accepted_candidate':bool(allow)}
  trials.append(t);records({'phase':'splice-trial',**t})
  if allow and (best is None or newq+newp>best[0]):best=(newq+newp,t,{n:params[n].detach().cpu().clone() for n in projectors})
for n in projectors:params[n].copy_(src[n].to(device))
if best:
 for n,w in best[2].items():params[n].copy_(w.to(device))
 win=dict(src);win.update(best[2])
 save_file(win,str(run/'winner.safetensors'),metadata={'method':'PAWS attention-vector splice without training'})
 ptest=[(r['sentence1'],r['sentence2'],int(r['label'])) for r in pq.read_table('paws-test.parquet').to_pylist()]
 evals={}
 for name,rows in [('official_PAWS',ptest),('fresh_QQP',blind),('official_QQP',first)]:
  pack2=encode(rows);labels=np.array([r[2] for r in rows]);z=predict(model,pack2)
  for n in projectors:params[n].copy_(src[n].to(device))
  base=predict(model,pack2)
  for n in projectors:params[n].copy_(win[n].to(device))
  evals[name]={'n':len(labels),'before_auc':auc(base,labels),'after_auc':auc(z,labels)}
else:evals={}
result={'method':'preexisting learned task vectors spliced by matrix addition; no optimization',
 'accepted':bool(best),'parent_gate_auc':{'QQP':aq,'PAWS':ap},'trials':trials,
 'winner':best[1] if best else None,'heldout_evaluation':evals}
(run/'result.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
records({'phase':'splice-result','accepted':bool(best),'winner':result['winner'],'heldout':evals})
