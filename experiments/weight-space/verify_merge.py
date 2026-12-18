"""Verify that the trained attention adapter is a concrete weight delta.
The original checkpoint is opened read-only. The merged overlay is separate.
"""
import argparse, json, pathlib, hashlib, copy
import torch
from torch import nn
import pyarrow.parquet as pq
from transformers import AutoModel
from tokenizers import BertWordPieceTokenizer
from safetensors.torch import load_file, save_file
p=argparse.ArgumentParser()
p.add_argument('--run',default='run-743-pinned')
p.add_argument('--arm',default='attention-lora')
args=p.parse_args()
root=pathlib.Path(__file__).resolve().parent
torch.set_num_threads(4)
target=root/args.run
base=root/'model'
digest=lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
original=digest(base/'model.safetensors')
adapter=load_file(str(target/(args.arm+'.safetensors')))
wrapped=AutoModel.from_pretrained(str(base),use_safetensors=True,local_files_only=True).eval()
merged=copy.deepcopy(wrapped).eval()
hidden=wrapped.config.hidden_size
pairpool='head.0.weight' in adapter
h=nn.Sequential(nn.Linear(hidden*5,128),nn.GELU(),nn.Dropout(.10),nn.Linear(128,1)) if pairpool else nn.Linear(hidden,1)
h.load_state_dict({n.removeprefix('head.'):w for n,w in adapter.items() if n.startswith('head.')})
h.eval()
def logits(model,x):
 states=model(**x).last_hidden_state
 if not pairpool:return h(states[:,0])
 def pool(segment):
  selected=((x['token_type_ids']==segment)&x['attention_mask'].bool()&(x['input_ids']!=101)&(x['input_ids']!=102)).unsqueeze(-1)
  return (states*selected).sum(1)/selected.sum(1).clamp(min=1)
 l,r=pool(0),pool(1)
 return h(torch.cat([states[:,0],l,r,(l-r).abs(),l*r],dim=1))
state={}
modules=dict(merged.named_modules())
layers=sorted(k.removesuffix('.A.weight') for k in adapter if k.endswith('.A.weight'))
handles=[]
for fullname in layers:
 name=fullname.removeprefix('enc.')
 A=adapter[fullname+'.A.weight'];B=adapter[fullname+'.B.weight']
 def hook(_mod, inp, out, A=A, B=B):
  return out+2*nn.functional.linear(nn.functional.linear(inp[0],A),B)
 handles.append(dict(wrapped.named_modules())[name].register_forward_hook(hook))
 with torch.no_grad():
  modules[name].weight.add_(2*(B @ A))
 state[fullname+'.weight']=modules[name].weight.detach().contiguous()
state.update({k:v for k,v in adapter.items() if k.startswith('head.')})
tok=BertWordPieceTokenizer(str(base/'vocab.txt'),lowercase=True)
tok.enable_truncation(max_length=96)
tok.enable_padding(length=96)
rows=pq.read_table(root/'paws-test.parquet').slice(1000,128).to_pylist()
encoded=tok.encode_batch([(r['sentence1'],r['sentence2']) for r in rows])
x={'input_ids':torch.tensor([z.ids for z in encoded]),'token_type_ids':torch.tensor([z.type_ids for z in encoded]),'attention_mask':torch.tensor([z.attention_mask for z in encoded])}
with torch.no_grad():
 y1=logits(wrapped,x)
 y2=logits(merged,x)
 y0=logits(AutoModel.from_pretrained(str(base),use_safetensors=True,local_files_only=True).eval(),x)
for handle in handles:handle.remove()
err=float((y1-y2).abs().max())
changed=float((y1-y0).abs().max())
assert err<2e-5,err
assert changed>0.001,changed
assert original==digest(base/'model.safetensors')
file=target/'merged-attention-overlay.safetensors'
save_file(state,str(file),metadata={'base_sha256':original,'formula':'W = W + 2 * B @ A'})
report={'rows':len(rows),'edited_attention_matrices':len(layers),'max_logit_delta_adapter_vs_direct_edit':err,
        'max_logit_delta_vs_unedited_same_head':changed,'base_sha256':original,'overlay_sha256':digest(file)}
(target/'merge-check.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report),flush=True)
