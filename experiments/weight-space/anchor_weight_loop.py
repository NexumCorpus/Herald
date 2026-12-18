"""PAWS same-anchor, GPU direct weight solve with Quora replay and sham."""
import argparse, hashlib, json, os, pathlib, re, time
import numpy as np
import pyarrow.parquet as pq
import torch
from torch import nn
from scipy.special import expit
from scipy.stats import rankdata
from transformers import AutoModel
from tokenizers import BertWordPieceTokenizer
from safetensors.torch import save_file

p=argparse.ArgumentParser()
p.add_argument('--seed',type=int,default=743)
p.add_argument('--train',type=int,default=12288)
p.add_argument('--threads',type=int,default=6)
p.add_argument('--smoke',action='store_true')
p.add_argument('--rounds',type=int,default=5)
p.add_argument('--gate',type=int,default=4096)
p.add_argument('--blind',type=int,default=8192)
p.add_argument('--cal',type=int,default=6400)
p.add_argument('--cpu',action='store_true')
p.add_argument('--overlay-replay')
p.add_argument('--overlay-sha256')
p.add_argument('--countercheck-export',action='store_true')
p.add_argument('--cascade-export',action='store_true')
a=p.parse_args()
if bool(a.overlay_replay)!=bool(a.overlay_sha256):p.error('Provide both overlay replay arguments')
torch.set_num_threads(a.threads)
torch.set_num_interop_threads(1)
torch.use_deterministic_algorithms(True)
loc=pathlib.Path(__file__).resolve().parent
os.chdir(loc)
label="cascade" if a.cascade_export else ("countercheck" if a.countercheck_export else ("overlay-replay" if a.overlay_replay else "anchor-loop"))
if (a.countercheck_export or a.cascade_export) and not a.overlay_replay:p.error("Countercheck needs a verified overlay")
root=pathlib.Path(f"{label}-{a.seed}{'-smoke' if a.smoke else ''}")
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
 return max(np.r_[np.linspace(.01,.99,99),.99999,1.01],key=lambda t:(balanced(s,y,t),-abs(t-.5)))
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
def overlap(r):
 x=set(norm(r[0]).split());y=set(norm(r[1]).split());return len(x&y)/max(1,len(x|y))




if a.cascade_export:
 from weight_overlay import apply_overlay, verify_overlay
 p=loc/'direct-loop-743'/'parent.safetensors'
 o=pathlib.Path(a.overlay_replay)
 parent=load_file(str(p))
 for name, parameter in model.named_parameters():
  if name in parent:parameter.copy_(parent[name].to(device))
 target,_=verify_overlay(o,a.overlay_sha256,parent)
 blocks=names(train+dev+gate+blind+calpool)|official_names
 fresh=[]
 for index in np.random.default_rng(111707).permutation(len(train0)):
  row=train0[int(index)]; keys=rowkey(row)
  if keys[0]==keys[1] or any(k in blocks for k in keys):continue
  blocks.update(keys)
  fresh.append(row)
  if len(fresh)==12288:break
 if len(fresh)!=12288:raise RuntimeError('Could not construct disjoint confirmation set')
 def summarize(rows):
  rev=[(v,u,y) for u,v,y in rows]
  f=ps(predict(model,encode(rows)))
  r=ps(predict(model,encode(rev)))
  out=[]
  for (left,right,label),x,y in zip(rows,f,r,strict=True):
   # Match JavaScript's exact code-unit order; do not alter original inputs.
   a,b=(t.encode('utf-16-be','surrogatepass') for t in (left,right))
   apos=len(a)<len(b) or (len(a)==len(b) and a<=b)
   bpos=len(a)>len(b) or (len(a)==len(b) and a<=b)
   punct=lambda s:sum(c in '?!.;:' for c in s)
   p1,p2=punct(left),punct(right)
   out.append([label,float(x),float(y),a<=b,apos,bpos,
               p1<p2 or (p1==p2 and a<=b),a==b])
  return out
 paws=[(r['sentence1'],r['sentence2'],int(r['label'])) for r in pq.read_table('paws-test.parquet').to_pylist()]
 panels={'gate':gate,'freshQQP':fresh,'priorQQP':blind,'officialQQP':first,'officialPAWS':paws}
 with apply_overlay(ff,parent['enc.encoder.layer.1.output.dense.weight'],target):
  out={k:summarize(rows) for k,rows in panels.items()}
 thermal(True)
 out['receipt']={'dataset_splits':{k:digest(rows) for k,rows in panels.items()},
   'fresh_exclusions':'Normalized sentences in initial train/dev, prior gate/holdout, all direct edit/replay calibration, and official QQP holdout',
   'overlay_sha256':a.overlay_sha256,'parent_sha256':sha(p),'cutoff':.30,
   'gpu_max_c':max(json.loads(line)['gpu_c'] for line in thermals.read_text().splitlines())}
 (run/'cascade-scores.json').write_text(json.dumps(out),encoding='utf-8')
 print(json.dumps(out['receipt']),flush=True)
 raise SystemExit(0)

if a.countercheck_export:
 from weight_overlay import TARGET, apply_overlay, verify_overlay
 p=loc/'direct-loop-743'/'parent.safetensors'
 o=pathlib.Path(a.overlay_replay)
 parent=load_file(str(p))
 for name, parameter in model.named_parameters():
  if name in parent:parameter.copy_(parent[name].to(device))
 target,_=verify_overlay(o,a.overlay_sha256,parent)
 def serialized_scores(rows):
  revision=[(v,u,y) for u,v,y in rows]
  p0,p1=encode(rows),encode(revision)
  base=np.column_stack((ps(predict(model,p0)),ps(predict(model,p1))))
  with apply_overlay(ff,parent[TARGET],target):
   changed=np.column_stack((ps(predict(model,p0)),ps(predict(model,p1))))
  return np.column_stack((np.array([r[2] for r in rows]),base,changed)).tolist()
 paws=[(r['sentence1'],r['sentence2'],int(r['label'])) for r in pq.read_table('paws-test.parquet').to_pylist()]
 panels={'gate':gate,'lockedQQP':blind,'officialQQP':first,'officialPAWS':paws}
 out={k:serialized_scores(rows) for k,rows in panels.items()}
 thermal(True)
 out['receipt']={'dataset_splits':{k:digest(rows) for k,rows in panels.items()},
   'overlay_sha256':a.overlay_sha256,'parent_sha256':sha(p),'cutoff':0.30,
   'gpu_max_c':max(json.loads(line)['gpu_c'] for line in thermals.read_text().splitlines())}
 (run/'countercheck-scores.json').write_text(json.dumps(out),encoding='utf-8')
 print(json.dumps(out['receipt']),flush=True)
 raise SystemExit(0)

if a.overlay_replay:
 from weight_overlay import TARGET, apply_overlay, verify_overlay
 p=loc/'direct-loop-743'/'parent.safetensors'
 o=pathlib.Path(a.overlay_replay)
 parent=load_file(str(p))
 for name, parameter in model.named_parameters():
  if name in parent:parameter.copy_(parent[name].to(device))
 target,relative=verify_overlay(o,a.overlay_sha256,parent)
 qpack=encode(blind)
 y=np.array([r[2] for r in blind])
 gate_logits=predict(model,encode(gate))
 cutoff=threshold(ps(gate_logits),np.array([r[2] for r in gate]))
 base=predict(model,qpack)
 with apply_overlay(ff,parent[TARGET],target):
  edit=predict(model,qpack)
 restored=predict(model,qpack)
 if not np.array_equal(base,restored):
  raise RuntimeError('Restored scorer predictions differ from the parent')
 thermal(True)
 receipt={'method':'verified request-scoped weight overlay, same held-out input and head',
   'panel':'Existing frozen QQP holdout, repeated to verify delivery, not a new efficacy holdout',
   'split_sha256':digest(blind),'overlay_sha256':a.overlay_sha256,'parent_sha256':sha(p),
   'relative_norm':relative,'model_tensor':TARGET,'parent':metrics(ps(base),y,cutoff),
   'overlay':metrics(ps(edit),y,cutoff),'restored_logits_exact':True,
   'n_examples_changed':int(((ps(base)>=cutoff)!=(ps(edit)>=cutoff)).sum()),
   'gpu_max_c':max(json.loads(line)['gpu_c'] for line in thermals.read_text().splitlines())}
 (run/'overlay-replay.json').write_text(json.dumps(receipt,indent=2),encoding='utf-8')
 print(json.dumps(receipt),flush=True)
 raise SystemExit(0)


from collections import defaultdict

# The previous mixed run optimized isolated labels. Here supervision is the
# ordering of two alternatives to the *same* anchor. Preserve Quora logits as
# a separate constraint, and test a matched sign-shuffled direction.
if a.seed != 743:
 raise SystemExit('Only seed 743 has a pinned parent and source partitions.')
winner_path=loc/'direct-loop-743'/'winner.safetensors'
previous=load_file(str(winner_path))
for name,weight in model.named_parameters():
 if name in previous:weight.copy_(previous[name].to(device))
initial={k:v.clone() for k,v in previous.items()}

def pull_paws(split):
 return [(r['sentence1'],r['sentence2'],int(r['label'])) for r in pq.read_table(f'paws-{split}.parquet').to_pylist()]

def contrasts(rows):
 # Dedupe pairs within each anchor; ignore contradictory duplicate labels.
 g=defaultdict(dict)
 for row in rows:
  x,y=map(norm,row[:2])
  if x!=y:
   if y not in g[x]:g[x][y]=row
   elif g[x][y] is not None and g[x][y][2]!=row[2]:g[x][y]=None
 out=[]
 for x,ys in sorted(g.items()):
  pos=[r for _,r in sorted(ys.items()) if r is not None and r[2]==1]
  neg=[r for _,r in sorted(ys.items()) if r is not None and r[2]==0]
  if pos and neg:
   # Select closest bag-of-words adversary, then closest true paraphrase.
   out.append((max(pos,key=overlap),max(neg,key=overlap)))
 return out

Pdev,Ptest=pull_paws('validation'),pull_paws('test')
# Keep entire normalized sentence strings disjoint between calibration,
# selection and final PAWS panels, and report how much remains.
test_names=names(Ptest)
Pdev=[r for r in Pdev if not set(rowkey(r))&test_names]
dev_names=names(Pdev)
blocked_paws=test_names|dev_names
Ptrain=[r for r in pull_paws('train') if not set(rowkey(r))&blocked_paws]
gfit=contrasts(Ptrain)
gdev=contrasts(Pdev)
gtest=contrasts(Ptest)
rng2=np.random.default_rng(6211)
ix=rng2.permutation(len(gfit))[:3200]
gfit=[gfit[i] for i in ix]
def flat(g):return [r for pair in g for r in pair]
def wp(z):
 d=z[::2]-z[1::2]
 return (d>1e-6).astype(float)+.5*(abs(d)<=1e-6)
def gstat(z,g):
 w=wp(z)
 equal=np.array([sorted(norm(n[0]).split())==sorted(norm(n[1]).split()) for _,n in g])
 return {'pair_win':float(w.mean()),'n':len(w),'same_multiset_negative_n':int(equal.sum()),
         'same_multiset_negative_pair_win':float(w[equal].mean()) if equal.any() else None}
edit=encode(flat(gfit))
pres_rows=calpool[:2048]
pres=encode(pres_rows)
gpack=encode(flat(gdev))
qpack=encode(gate);qy=np.array([r[2] for r in gate])
q0=predict(model,qpack);g0=predict(model,gpack)
base_g=float(wp(g0).mean());base_q=auc(q0,qy)
F=ff.detach().clone()
records({'phase':'split-and-baselines','fit':len(gfit),'gate':len(gdev),'test':len(gtest),
         'fit_digest':digest(flat(gfit)),'gate_digest':digest(flat(gdev)),'test_digest':digest(flat(gtest)),
         'qqp_gate_digest':digest(gate),'qqp_replay_digest':digest(pres_rows),'qqp_holdout_digest':digest(blind),
         'gate_parent_pair_win':base_g,'gate_parent_qqp_auc':base_q})
def fit_delta(sham):
 # Finite task contrast in the score; local analytical sensitivity in weights.
 z=predict(model,edit)
 delta=z[::2]-z[1::2]
 signs=np.ones(len(delta),dtype=np.float32)
 if sham:
  signs[1::2]=-1
  np.random.default_rng(5150).shuffle(signs)
 D=torch.from_numpy(signs).to(device)
 margin=torch.from_numpy(delta).to(device)
 w=D*(-D*margin).sigmoid()
 coeff=torch.stack([w,-w],1).flatten()
 cross=torch.zeros_like(ff)
 offset=0
 for act,gx,_,p,_ in capture(edit):
  k=len(p);weighted=gx*coeff[offset:offset+k,None,None]
  cross+=weighted.flatten(0,1).T@act.flatten(0,1)
  offset+=k
 U,_,Vh=torch.linalg.svd(cross,full_matrices=False)
 U=U[:,:6];V=Vh[:16].T.contiguous()
 def project(pack):
  return torch.cat([torch.einsum('bti,btj->bij',g@U,x@V).flatten(1)
              for x,g,_,_,_ in capture(pack)])
 j=project(edit);J=j[::2]-j[1::2];K=project(pres)
 prob=margin.sigmoid()
 A=J.T@(J*(prob*(1-prob)).clamp(min=.05)[:,None])/len(J)
 B=K.T@K/len(K)
 rhs=J.T@w/len(J)
 penalty=A.diag().mean().clamp(min=1e-9)*.30
 return [U@torch.linalg.solve(A+replay*B+penalty*torch.eye(A.size(0),device=device),rhs).reshape(6,16)@V.T
         for replay in (.0,.25,2.,8.)]
chosen=None;matches=[];trace=[]
for sham in (False,True):
 edits=fit_delta(sham)
 for replay,dw in zip((.0,.25,2.,8.),edits):
  dw=dw/dw.norm().clamp(min=1e-9)*F.norm()
  for scale in (.015,.05,.12,.25):
   ff.copy_(F+scale*dw)
   s=predict(model,gpack);q=predict(model,qpack)
   pwin=float(wp(s).mean());qa=auc(q,qy)
   eligible=(pwin>=base_g+.012 and qa>=base_q-.003)
   rec={'sham':sham,'replay_penalty':replay,'relative_norm':scale,
        'paws_gate_pair_win':pwin,'qqp_gate_auc':qa,'eligible':bool(eligible)}
   trace.append(rec)
   if sham:matches.append((rec,(scale*dw).clone()))
   elif eligible and (chosen is None or (pwin,qa)>(chosen[0]['paws_gate_pair_win'],chosen[0]['qqp_gate_auc'])):
    chosen=(rec,(scale*dw).clone())
  ff.copy_(F)
records({'phase':'candidate-gate','candidates':trace,'selected':chosen[0] if chosen else None})
out={'hypothesis':'Same-anchor margins teach order-sensitive ranking; replay protects Quora logits.',
     'method':'No optimizer or autograd. Fixed output head. Last FFN matrix only. Margin solve with replay penalty.',
     'status':'gate_rejected','selection':chosen[0] if chosen else None,'candidates':trace,
     'parent_sha256':sha(winner_path),'device':torch.cuda.get_device_name(0) if device.type=='cuda' else 'CPU',
     'split':{'fit_digest':digest(flat(gfit)),'gate_digest':digest(flat(gdev)),'test_digest':digest(flat(gtest)),
     'qqp_gate_digest':digest(gate),'qqp_replay_digest':digest(pres_rows),'qqp_holdout_digest':digest(blind)},
     'counts':{'paws_fit_anchors':len(gfit),'paws_gate_anchors':len(gdev),'paws_reserved_anchors':len(gtest)},
     'baseline_gate':{'paws_pair_win':base_g,'qqp_auc':base_q}}
if chosen is not None:
 # Match the control to the selected dose and replay strength, before testing.
 selected,dw=chosen
 sham_rec,sham_dw=next((r,d) for r,d in matches if all(r[k]==selected[k] for k in ('replay_penalty','relative_norm')))
 nominal=threshold(ps(q0),qy)
 ds={'PAWS_same_anchor':encode(flat(gtest)),'PAWS_official':encode(Ptest),
     'QQP_fresh':encode(blind),'QQP_official':encode(first)}
 all_z={}
 for arm,delta in [('parent',torch.zeros_like(F)),('edit',dw),('norm_matched_sham',sham_dw)]:
  ff.copy_(F+delta)
  all_z[arm]={panel:predict(model,pack) for panel,pack in ds.items()}
 y={'PAWS_official':np.array([r[2] for r in Ptest]),'QQP_fresh':np.array([r[2] for r in blind]),
    'QQP_official':np.array([r[2] for r in first])}
 report={}
 for arm,scores in all_z.items():
  report[arm]={k:metrics(ps(scores[k]),labels,nominal) for k,labels in y.items()}
  report[arm]['PAWS_same_anchor']=gstat(scores['PAWS_same_anchor'],gtest)
 def ci(arm):
  d=wp(all_z['edit']['PAWS_same_anchor'])-wp(all_z[arm]['PAWS_same_anchor'])
  rng=np.random.default_rng(412)
  vals=np.array([rng.choice(d,len(d),replace=True).mean() for _ in range(4000)])
  return [float(np.quantile(vals,k)) for k in (.025,.975)]
 pa=report['edit']['PAWS_same_anchor']['pair_win']-report['parent']['PAWS_same_anchor']['pair_win']
 qd=min(report['edit'][k]['auc']-report['parent'][k]['auc'] for k in ('QQP_fresh','QQP_official'))
 pa_ci=ci('parent');sham_ci=ci('norm_matched_sham')
 accepted=pa>=.012 and pa_ci[0]>0. and sham_ci[0]>0. and qd>=-.003
 out.update(status='accepted' if accepted else 'holdout_rejected',panels=report,
    paired_anchor_bootstrap_ci={'edit_minus_parent':pa_ci,'edit_minus_sham':sham_ci},
    promotion_rule='PAWS pair win +.012, positive intervals against parent AND sham, and both QQP AUC deltas >= -.003')
 ff.copy_(F+dw)
 if accepted:save_state('winner')
 else:save_state('candidate-not-promoted')
else:
 save_state('parent-retained')
thermal(True)
out['gpu_max_c']=max(json.loads(line)['gpu_c'] for line in thermals.read_text().splitlines())
(run/'result.json').write_text(json.dumps(out,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in out.items() if k!='candidates'}),flush=True)
