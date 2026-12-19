"""Recompute the archived identical-history experiment from its frozen blind pack."""
import hashlib
import json
import re
from pathlib import Path

p=Path(__file__).resolve().parent
fixtures=json.loads((p/'fixtures.json').read_text(encoding='utf-8'))
blind=[json.loads(s) for s in (p/'blind.jsonl').read_text(encoding='utf-8').splitlines()]
key=json.loads((p/'sealed-key.json').read_text(encoding='utf-8'))
saved=json.loads((p/'fidelity.json').read_text(encoding='utf-8'))
assert [r['id'] for r in fixtures]==[r['id'] for r in blind]
data={a:[] for a in ('base','edit','sham')}
for f,r in zip(fixtures,blind):
    assert set(key[r['id']].values())==set(data)
    for alias,arm in key[r['id']].items():
        assert r['arms'][alias]['prompt_sha256']==hashlib.sha256(f['prompt'].encode()).hexdigest()
        data[arm].append(r['arms'][alias])
pattern=re.compile(r'^ORIGINAL[ ]*=[ ]*([A-Z]+)[ ]*;[ ]*CURRENT[ ]*=[ ]*([A-Z]+)[ ]*;[ ]*OMAR[ ]*=[ ]*([A-Z]+)[.]?[ ]*(?:\n|$)')
for arm,rows in data.items():
    fields=[]
    for row,fixture in zip(rows,fixtures):
        m=pattern.match(row['answer'])
        fields.append([x==y for x,y in zip(m.groups(),fixture['expected'])] if m else [False]*3)
    exact=[all(x) for x in fields]
    assert saved[arm]==dict(strict_item=sum(exact),items=len(rows),
        all_family=sum(exact[i] and exact[i+1] for i in range(0,len(exact),2)),families=len(rows)//2,
        by_field=[sum(x[i] for x in fields) for i in range(3)],
        format_unparsed=sum(not pattern.match(x['answer']) for x in rows),
        max_prompt=max(x['prompt_tokens'] for x in rows),
        generation_cap_hits=sum(x['stop']=='limit' for x in rows),
        bitwise_same_as_base=sum(x['answer']==y['answer'] for x,y in zip(rows,data['base'])))
print(json.dumps(saved,indent=2))
