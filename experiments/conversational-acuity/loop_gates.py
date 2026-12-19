"""Gradient-free, preserve-null input direction for an internal rank-one weight change."""
import numpy as np

def gates(finish, preserve, seed=62018, floor=0.05):
    f,p=(np.asarray(z,dtype=np.float64) for z in (finish,preserve))
    if f.ndim!=2 or p.shape!=f.shape or len(f)<2 or not np.isfinite(f).all() or not np.isfinite(p).all():
        raise ValueError("Expected paired finite activation matrices")
    _,s,vt=np.linalg.svd(p,full_matrices=False)
    if not s[0]>0: raise ValueError("Empty preserve subspace")
    basis=vt[s>s[0]*1e-7]
    delta=(f-p).mean(axis=0)
    target=delta-basis.T@(basis@delta)
    if np.linalg.norm(target)<=floor*np.linalg.norm(delta):
        raise ValueError("No separable finish gate")
    target/=np.linalg.norm(target)
    sham=np.random.default_rng(seed).standard_normal(len(target))
    sham-=basis.T@(basis@sham)+target*(target@sham)
    if np.linalg.norm(sham)<1e-8: raise ValueError("No independent preserve-null sham")
    sham/=np.linalg.norm(sham)
    return target,sham

def selftest():
    rng=np.random.default_rng(10)
    p=rng.normal(size=(10,40)); p[:,27:]=0
    f=p.copy(); f[:,27]=1
    a,b=gates(f,p)
    assert np.max(np.abs(p@a))<1e-10
    assert np.max(np.abs(p@b))<1e-10
    assert abs(a@b)<1e-10 and np.allclose(f@a,1)
    try: gates(p,p)
    except ValueError: pass
    else: raise AssertionError("No-signal fit should fail")
if __name__=="__main__":
    selftest()
    print("preserve-null synthetic gates passed")
