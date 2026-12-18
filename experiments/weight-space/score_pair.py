"""Offline score for one pair. Does not retrieve, quote, or authorize evidence."""
import argparse, hashlib, json, os, pathlib, sys
os.environ['HF_HUB_OFFLINE']='1'
os.environ['TRANSFORMERS_OFFLINE']='1'
from safetensors.torch import load
from tokenizers import BertWordPieceTokenizer
from transformers import AutoModel
import torch
from torch import nn
from weight_overlay import OVERLAY_MAX_BYTES, TARGET, apply_overlay, verify_overlay
p=argparse.ArgumentParser()
p.add_argument('checkpoint',type=pathlib.Path)
p.add_argument('--model',type=pathlib.Path,required=True)
p.add_argument('--expect-sha256',required=True)
p.add_argument('--cuda',action='store_true')
p.add_argument('--overlay',type=pathlib.Path)
p.add_argument('--overlay-sha256')
a=p.parse_args()
if bool(a.overlay)!=bool(a.overlay_sha256):p.error('--overlay and --overlay-sha256 must be supplied together')
def check(path,expected):
 actual=hashlib.sha256(path.read_bytes()).hexdigest()
 if actual.lower()!=expected.lower():raise SystemExit('Unexpected hash: '+path.name)
with a.checkpoint.open('rb') as src:
 parent_bytes=src.read(OVERLAY_MAX_BYTES+1)
if len(parent_bytes)>OVERLAY_MAX_BYTES or hashlib.sha256(parent_bytes).hexdigest()!=a.expect_sha256.lower():
 raise SystemExit('Parent checkpoint digest or size mismatch')
check(a.model/'model.safetensors','7fb69ad9f6866d8983183c930e33828f326470bf6ad8bbb2ad4ed957a92e9414')
check(a.model/'config.json','508e1f01aae55d73355cbdd82609be2f43ba5a0d3428837adbe56cf8391f8b39')
check(a.model/'vocab.txt','07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3')
data=json.load(sys.stdin)
if not isinstance(data,list) or len(data)!=2 or not all(isinstance(s,str) and 0<len(s)<=1200 for s in data):
 raise SystemExit('Expected two nonempty strings, up to 1,200 characters each.')
device='cuda' if a.cuda else 'cpu'
if a.cuda and not torch.cuda.is_available():raise SystemExit('GPU requested but unavailable')
torch.set_num_threads(2)
enc=AutoModel.from_pretrained(str(a.model),local_files_only=True,use_safetensors=True).eval().to(device)
hidden=enc.config.hidden_size
head=nn.Sequential(nn.Linear(hidden*5,128),nn.GELU(),nn.Dropout(.10),nn.Linear(128,1)).eval().to(device)
write=load(parent_bytes)
required={n for n in ['head.0.weight','head.0.bias','head.3.weight','head.3.bias']}
required|={f'enc.encoder.layer.{i}.attention.self.{name}.weight' for i in (0,1) for name in ('query','value')}
required.add('enc.encoder.layer.1.output.dense.weight')
if set(write)!=required:raise SystemExit('Unexpected checkpoint schema')
with torch.no_grad():
 for n,pv in enc.named_parameters():
  if 'enc.'+n in write:pv.copy_(write['enc.'+n].to(device))
 head.load_state_dict({n.removeprefix('head.'):w for n,w in write.items() if n.startswith('head.')})
 tok=BertWordPieceTokenizer(str(a.model/'vocab.txt'),lowercase=True)
 if tok.get_vocab_size()!=30522:raise SystemExit('Tokenizer mismatch')
 tok.enable_truncation(max_length=96)
 z=tok.encode(*data)
 x={'input_ids':torch.tensor([z.ids],device=device),'token_type_ids':torch.tensor([z.type_ids],device=device),
    'attention_mask':torch.tensor([z.attention_mask],device=device)}
 def candidate_score():
  h=enc(**x).last_hidden_state
  def pool(seg):
   m=((x['token_type_ids']==seg)&x['attention_mask'].bool()&(x['input_ids']!=101)&(x['input_ids']!=102)).unsqueeze(-1)
   return (h*m).sum(1)/m.sum(1).clamp(min=1)
  l,r=pool(0),pool(1)
  return float(head(torch.cat([h[:,0],l,r,(l-r).abs(),l*r],dim=1)).sigmoid().item())
 before=candidate_score()
 if a.overlay is None:
  print(json.dumps({'candidate_score':before,'verified_evidence':False}))
 else:
  target,ratio=verify_overlay(a.overlay,a.overlay_sha256,write)
  parameter=dict(enc.named_parameters())[TARGET.removeprefix('enc.')]
  with apply_overlay(parameter,write[TARGET],target):
   after=candidate_score()
  restored=candidate_score()
  if not torch.equal(parameter,write[TARGET].to(device)) or abs(before-restored)>1e-7:
   raise RuntimeError('Overlay restoration did not reproduce the parent')
  print(json.dumps({'candidate_score':after,'parent_score':before,'restored_score':restored,
      'checkpoint_sha256':a.expect_sha256,'overlay_sha256':a.overlay_sha256,
      'tensor':TARGET,'relative_norm':ratio,'verified_evidence':False}))
