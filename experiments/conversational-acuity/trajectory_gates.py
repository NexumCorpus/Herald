import numpy as np


def trajectory_gates(finish, prior_last, preserve_trajectory, seed=62018, floor=.05):
    f,last,p=[np.asarray(x,dtype=np.float64) for x in (finish,prior_last,preserve_trajectory)]
    if f.shape!=last.shape or f.ndim!=2 or p.ndim!=2 or p.shape[1]!=f.shape[1] or not len(p):
        raise ValueError("trajectory dimensions do not match")
    if any(not np.isfinite(x).all() for x in (f,last,p)):
        raise ValueError("nonfinite activation")
    # Keep rows individually: duplicates are immaterial to span but report rank.
    # Use the small Gram matrix to avoid a full width-sized SVD.
    gram=p@p.T
    values,vectors=np.linalg.eigh(gram)
    keep=values>values[-1]*1e-10
    basis=(vectors[:,keep].T@p)/np.sqrt(values[keep])[:,None]
    delta=(f-last).mean(axis=0)
    def residual(x):return x-basis.T@(basis@x)
    a=residual(delta)
    remain=float(np.linalg.norm(a)/max(np.linalg.norm(delta),1e-30))
    if remain<=floor:
        raise ValueError(f"underidentified trajectory residual: {remain:.6g}; rank={len(basis)}")
    a/=np.linalg.norm(a)
    b=residual(np.random.default_rng(seed).standard_normal(len(a)))
    b-=a*(a@b)
    if np.linalg.norm(b)<1e-8: raise ValueError("no independent null-space sham")
    b/=np.linalg.norm(b)
    support_scale=max(float(np.linalg.norm(p,axis=1).max()),1e-20)
    diagnostics=dict(trajectory_rows=len(p),trajectory_rank=len(basis),residual_fraction=remain,
        max_gate_leak=float(max(np.max(np.abs(p@a)), np.max(np.abs(p@b)))/support_scale))
    if diagnostics["max_gate_leak"]>1e-4: raise ValueError(f"trajectory null check failed: {diagnostics}")
    return a,b,diagnostics

if __name__=="__main__":
    r=np.random.default_rng(1); p=r.normal(size=(20,50)); p[:,31:]=0
    last=p[:4];f=last.copy();f[:,35]=1
    a,b,d=trajectory_gates(f,last,p)
    assert abs(a@b)<1e-10 and d["residual_fraction"]>.999 and d["max_gate_leak"]<1e-8
    try: trajectory_gates(last,last,p)
    except ValueError: pass
    else: raise AssertionError("expected null-signal rejection")
    print(d)
