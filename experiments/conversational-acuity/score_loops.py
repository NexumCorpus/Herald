"""Score exact paired output and runaway runs. No inference or model loading."""
import argparse,json,re
from pathlib import Path

def words(text):
    return re.findall(r"\S+", text.strip())

def score(rows, outputs):
    expected={(r["family"],r["intent"]):r for r in rows}
    if len(outputs)!=len(expected) or {(o["family"],o["intent"]) for o in outputs}!=expected.keys():
        raise ValueError("Require exactly one outcome for each family and intent")
    scored={};runaway=0;caps=0
    for o in outputs:
        k=(o["family"],o["intent"]);r=expected[k]
        target=words(r["needle"]);pieces=words(o["text"])
        maxrun=0
        for start in range(len(pieces)):
            count=0
            while pieces[start+count*len(target):start+(count+1)*len(target)]==target:
                count+=1
            maxrun=max(maxrun,count)
        capped=bool(o["capped"]); caps+=capped
        runaway+=maxrun>max(5,3 if r["intent"]=="preserve" else 1)
        scored[k]=(o["text"].strip()==r["expected"] and not capped)
    families={r["family"] for r in rows}
    return {"joint_family_exact":sum(scored[i,"finish"] and scored[i,"preserve"] for i in families),
            "families":len(families),"finish_exact":sum(scored[i,"finish"] for i in families),
            "preserve_exact":sum(scored[i,"preserve"] for i in families),"runaways":runaway,"cap_hits":caps}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("outputs",type=Path)
    p.add_argument("--split",choices=["calibration","fresh_dev"],default="fresh_dev")
    a=p.parse_args()
    rows=json.loads(Path(__file__).with_name("loop_pairs.json").read_text(encoding="utf-8-sig"))
    outputs=json.loads(a.outputs.read_text(encoding="utf-8-sig"))
    print(json.dumps(score([r for r in rows if r["split"]==a.split],outputs),indent=2))

if __name__=="__main__":main()
