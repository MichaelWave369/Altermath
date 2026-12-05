"""Synthetic research only. Python 3 standard library; no production crypto."""
from hashlib import sha256
from random import Random
from statistics import mean
import json

def H(x): return sha256(x).digest()
def leaf(i): return H(b'L'+i.to_bytes(8,'big'))
def node(children): return H(b'N'+bytes([len(children)])+b''.join(children))
D=4; W=3**D; N=W*W

def morton(x,y):
    a=0
    for e in reversed(range(D)):
        a=9*a+3*((y//3**e)%3)+(x//3**e)%3
    return a

def layout(order):
    return sorted(range(N),key=lambda i: morton(i%W,i//W)) if order=='pocket' else list(range(N))

def build(b,order):
    ids=layout(order); pos={i:j for j,i in enumerate(ids)}
    cap=1
    while cap<N: cap*=b
    levels=[[leaf(i) for i in ids]+[H(b'padding')]*(cap-N)]
    while len(levels[-1])>1:
        a=levels[-1]; levels.append([node(a[j:j+b]) for j in range(0,len(a),b)])
    return levels,pos

def prove(levels,b,indices):
    active=set(indices); proof={}
    for h in range(len(levels)-1):
        parents={i//b for i in active}
        for p in parents:
            for i in range(p*b,p*b+b):
                if i not in active: proof[h,i]=levels[h][i]
        active=parents
    return proof

def verify(root,b,height,claims,proof):
    # Top-down verification; rejects extra witnesses and out-of-range claims.
    if not claims or any(i<0 or i>=b**height for i in claims): return False
    paths=[{i//b**h for i in claims} for h in range(height+1)]
    used=set()
    def visit(h,i):
        if i not in paths[h]:
            k=(h,i); used.add(k); return proof[k]
        if h==0: return claims[i]
        return node([visit(h-1,i*b+j) for j in range(b)])
    try: return visit(height,0)==root and used==set(proof)
    except (KeyError,ValueError): return False

def region(x,y,w): return [(y+j)*W+x+i for j in range(w) for i in range(w)]

def main():
    rng=Random(369)
    workloads={}
    for w in (3,9):
        workloads[f'aligned_{w}']=[region(rng.randrange(W//w)*w,rng.randrange(W//w)*w,w) for _ in range(100)]
        workloads[f'offset_{w}']=[region(rng.randrange(W-w+1),rng.randrange(W-w+1),w) for _ in range(100)]
    workloads['random_9']=[rng.sample(range(N),9) for _ in range(100)]
    workloads['random_81']=[rng.sample(range(N),81) for _ in range(100)]
    output={}; passed=0
    for order in ('row','pocket'):
        for b in (2,3,9):
            lv,pos=build(b,order); root=lv[-1][0]; stats={}
            for name,sets in workloads.items():
                sizes=[]
                for ids in sets:
                    claims={pos[i]:leaf(i) for i in ids}; proof=prove(lv,b,claims)
                    assert verify(root,b,len(lv)-1,claims,proof); passed+=1
                    bad=dict(claims); bad[next(iter(bad))]=H(b'tamper')
                    assert not verify(root,b,len(lv)-1,bad,proof); passed+=1
                    sizes.append(len(proof)*32)
                stats[name]={'mean_bytes':round(mean(sizes),2),'min':min(sizes),'max':max(sizes)}
            output[f'{order}_{b}']=stats
    # Sparse 9-way tree: fixed defaults per height, populated nodes only.
    d=18; count=1000; rng=Random(369); cap=9**d
    occupied={i:leaf(j) for j,i in enumerate(rng.sample(range(cap),count))}
    defaults=[H(b'empty')]
    for _ in range(d): defaults.append(node([defaults[-1]]*9))
    def sparse(values):
        levels=[dict(values)]
        for h in range(d):
            a=levels[-1]; levels.append({p:node([a.get(p*9+j,defaults[h]) for j in range(9)]) for p in {i//9 for i in a}})
        return levels
    levels=sparse(occupied); root=levels[-1][0]
    def path(i):
        p={}; j=i
        for h in range(d):
            for k in range(j//9*9,j//9*9+9):
                if k!=j and k in levels[h]: p[h,k]=levels[h][k]
            j//=9
        return p
    def check(i,value,p,root):
        j=i; used=set()
        for h in range(d):
            c=[]
            for k in range(j//9*9,j//9*9+9):
                if k==j: c.append(value)
                else:
                    if (h,k) in p: used.add((h,k))
                    c.append(p.get((h,k),defaults[h]))
            value=node(c); j//=9
        return value==root and used==set(p)
    member=list(occupied)[:100]; absent=[]
    while len(absent)<100:
        i=rng.randrange(cap)
        if i not in occupied and i not in absent: absent.append(i)
    for i in member+absent:
        v=occupied.get(i,defaults[0]); p=path(i)
        assert check(i,v,p,root); passed+=1
        assert not check(i,H(b'tamper'),p,root); passed+=1
    i=member[0]; new=dict(occupied); new[i]=H(b'update'); newroot=sparse(new)[-1][0]
    assert not check(i,occupied[i],path(i),newroot); passed+=1
    report={'seed':369,'grid':W,'assertions':passed,'proofs':output,'sparse':{'depth':d,'logical_leaves':cap,'occupied':count,'stored_nodes':sum(map(len,levels)),'default_hashes':len(defaults),'member_mean_hash_bytes':mean(len(path(i))*32 for i in member),'absent_mean_hash_bytes':mean(len(path(i))*32 for i in absent),'uncompressed_hash_bytes':d*8*32,'stale_proof_rejected':True}}
    print(json.dumps(report,indent=2))
if __name__=='__main__': main()
