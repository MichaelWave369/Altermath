"""Independent standard-library audit of bounded synthetic Chronomorph exports."""
import collections
import hashlib
import json
import math
import sys

def require(ok, message):
    if not ok:
        raise ValueError(message)

def graph_data(g):
    ticks = {n["id"]: n["tick"] for n in g["nodes"]}
    require(g["schema"] == "chronomorph.v1" and len(ticks) == len(g["nodes"]), "nodes")
    edges = {(e["from"], e["to"], e["type"]) for e in g["edges"]}
    require(len(edges) == len(g["edges"]), "duplicate edges")
    require(all(a in ticks and b in ticks and ticks[a] < ticks[b] and t in ("lineage","causal","material") for a,b,t in edges), "edges")
    return ticks, edges

def identity(g):
    ticks, edges = graph_data(g)
    encode = lambda v: json.dumps(v, ensure_ascii=False, separators=(",",":"))
    return hashlib.sha256(encode([g["schema"], sorted([k,v] for k,v in ticks.items()), sorted(encode(list(e)) for e in edges)]).encode()).hexdigest()

def audit_graph(g):
    ticks, edges = graph_data(g)
    parents = {n:set() for n in ticks}
    children = {n:set() for n in ticks}
    for a,b,_ in edges:
        parents[b].add(a)
        children[a].add(b)
    terminals = [n for n in ticks if not children[n]]
    def ancestry(n):
        seen = set()
        stack = list(parents[n])
        while stack:
            p = stack.pop()
            if p not in seen:
                seen.add(p)
                stack.extend(parents[p])
        return len(seen)
    def paths(n):
        return sum(paths(p) for p in parents[n]) if parents[n] else 1
    shared = set()
    for group in children.values():
        for a in group:
            for b in group:
                if a < b and ticks[a] == ticks[b]:
                    shared.add((a,b))
    return dict(nodes=len(ticks),edges=len(edges),roots=sum(not p for p in parents.values()),terminals=len(terminals),convergences=sum(len(p)>1 for p in parents.values())), dict(meanTerminalAncestors=sum(map(ancestry,terminals))/len(terminals),meanTerminalPaths=sum(map(paths,terminals))/len(terminals),sharedParentPairs=len(shared))

def audit_packet(packet,g):
    nodes,edges=[],[]
    def walk(p,id):
        require(p["id"]==id,"pocket id")
        local=p["edges"]
        edges.extend(local)
        if "children" not in p:
            require(len(p["nodes"])<=1 and not local,"leaf")
            nodes.extend(p["nodes"])
            return {n["id"] for n in p["nodes"]}
        require(len(p["children"])==2,"children")
        a=walk(p["children"][0],id+"0")
        b=walk(p["children"][1],id+"1")
        require(not a&b and len(a)<=len(b)<=len(a)+1,"partition")
        require(all((e["from"] in a and e["to"] in b) or (e["from"] in b and e["to"] in a) for e in local),"edge placement")
        return a|b
    require(packet["schema"]=="chronomorph.pockets.v1","packet schema")
    walk(packet["root"],"p")
    require(identity(dict(schema=g["schema"],nodes=nodes,edges=edges))==identity(g)==packet["graphHash"],"packet identity")

def audit_projection(g,p,m):
    ticks,edges=graph_data(g)
    xy={v["id"]:(v["x"],v["y"]) for v in p["points"]}
    require(set(xy)==set(ticks) and len(xy)==len(p["points"]) and p["graphHash"]==identity(g),"projection identity")
    adj={n:set() for n in ticks}
    for a,b,_ in edges:
        adj[a].add(b);adj[b].add(a)
    lengths=[math.dist(xy[a],xy[b]) for a,b,_ in edges]
    mean=sum(lengths)/len(lengths)
    cv=math.sqrt(sum((v-mean)**2 for v in lengths)/len(lengths))/mean
    hops,dist=[],[]
    unreachable=collisions=0
    ids=list(ticks)
    for i,a in enumerate(ids):
        d={a:0}; frontier={a}
        while frontier:
            nxt=set().union(*(adj[v] for v in frontier))-d.keys()
            for v in nxt:d[v]=d[next(iter(adj[v]&frontier))]+1
            frontier=nxt
        for b in ids[i+1:]:
            e=math.dist(xy[a],xy[b])
            collisions+=e<=1e-12
            if b not in d:unreachable+=1;continue
            hops.append(d[b]);dist.append(e)
    scale=sum(a*b for a,b in zip(hops,dist))/sum(b*b for b in dist)
    stress=math.sqrt(sum((a-scale*b)**2 for a,b in zip(hops,dist))/sum(a*a for a in hops))
    require(abs(stress-m["normalizedStress"])<1e-7 and abs(cv-m["edgeLengthCV"])<1e-10,"projection metrics")
    require((len(hops),unreachable,collisions)==(m["reachablePairs"],m["unreachablePairs"],m["coordinateCollisions"]),"pair counts")

def audit(data):
    require(data["schema"]=="chronomorph.oracle.v1","schema")
    require({(r["depth"],r["converge"]) for r in data["rows"]}=={(d,c) for d in [1,2,3,5,6,8] for c in [False,True]} and len(data["rows"])==12,"coverage")
    counts=collections.Counter()
    for r in data["rows"]:
        g=r["graph"]; ticks,edges=graph_data(g)
        m,d=audit_graph(g)
        require(m==r["metrics"] and d==r["descriptors"],"graph descriptors")
        depth=r["depth"]
        require(m["nodes"]==2**(depth+1)-1 and m["convergences"]==(2**(depth-1)-1 if r["converge"] else 0),"fixture oracle")
        audit_packet(r["packet"],g);counts["graphs"]+=1;counts["packets"]+=1
        require({v["projection"]["layout"] for v in r["projections"]}=={"cartesian","radial","jellyfish","mycelium"} and len(r["projections"])==4,"layouts")
        for v in r["projections"]:
            audit_projection(g,v["projection"],v["assessment"]);counts["projections"]+=1
        def degrees(t,e):
            return collections.Counter((a,"out",t[b],k) for a,b,k in e)+collections.Counter((b,"in",t[a],k) for a,b,k in e)
        require({v["seed"] for v in r["controls"]}=={369,636,963} and len(r["controls"])==3,"seeds")
        for v in r["controls"]:
            t,e=graph_data(v["graph"])
            require(t==ticks and degrees(t,e)==degrees(ticks,edges),"null degrees")
            require(audit_graph(v["graph"])[1]==v["descriptors"],"null descriptors")
            require(abs(len(e&edges)/len(edges)-v["edgeOverlap"])<1e-12,"overlap")
            counts["controls"]+=1
    return dict(status="PASS",authority="NONE",**counts)

if __name__=="__main__":
    print(json.dumps(audit(json.load(sys.stdin)),sort_keys=True))
