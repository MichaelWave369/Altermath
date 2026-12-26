"""R08: exact synthetic recursive formations and native ephemeral memory lineage."""
import argparse
from contextlib import contextmanager
from fractions import Fraction
import hashlib
import importlib
import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]
INF="96824403dc68f0d978a45dddf57abd29669db81e"
MEM="a5fad3c4c4e6e5c0f6225741daffbb1d91f8c13b"
MEM_MODULES={"__init__.py":"0e394d6bb732be1f17a67193277014fd291837949546574d4025a5fb0029ea5d",
             "core.py":"c0faa75274c2287a30a866cac0171d28128164721b308442449dc11bc45f1530"}
spec=importlib.util.spec_from_file_location("logos_pec_r07",ROOT/"scripts/phi-logos-pec.py")
pec=importlib.util.module_from_spec(spec)
spec.loader.exec_module(pec)

def need(ok,msg):
    if not ok:raise ValueError(msg)

@contextmanager
def pinned_memory(root):
    need(not any(n=="phimemory9" or n.startswith("phimemory9.") for n in sys.modules),"memory peer already imported")
    files={}
    for n,h in MEM_MODULES.items():
        with (Path(root)/"src"/"phimemory9"/n).open("rb") as f:raw=f.read(262145)
        need(hashlib.sha256(raw).hexdigest()==h,"PhiMemory9 source pin mismatch: "+n)
        files[n]=raw
    with tempfile.TemporaryDirectory(prefix="logos-memory-") as tmp:
        p=Path(tmp)/"phimemory9";p.mkdir()
        for name,raw in files.items():(p/name).write_bytes(raw)
        sys.path.insert(0,tmp)
        try:yield importlib.import_module("phimemory9")
        finally:
            sys.path.remove(tmp)
            for n in tuple(sys.modules):
                if n=="phimemory9" or n.startswith("phimemory9."):del sys.modules[n]

def rational(s):
    need(type(s) is str and len(s)<=64,"invalid rational text")
    q=Fraction(s)
    need(str(q)==s,"noncanonical rational")
    return q

def restore(packet):
    """Independent row-major exact reconstruction; no native JS implementation."""
    pec.fields(packet,("schema","depth","common","pockets"))
    need(packet["schema"]=="phiinfinitum.pocket-square.v1" and type(packet["depth"]) is int and packet["depth"]==2,"unexpected pocket packet")
    records=packet["pockets"]
    need(type(records) is list and len(records)==10,"wrong internal record count")
    raster=[None]*81;cursor=0
    def visit(row,col,size,mean):
        nonlocal cursor
        if size==1:
            raster[row*9+col]=mean;return
        rec=records[cursor];cursor+=1
        need(type(rec) is list and len(rec)==8,"wrong residual count")
        offsets=[rational(x) for x in rec];offsets.append(-sum(offsets))
        for d,offset in enumerate(offsets):
            w=size//3;visit(row+d//3*w,col+d%3*w,w,mean+offset)
    visit(0,0,9,rational(packet["common"]))
    need(cursor==len(records),"unused residual records")
    return raster

def validate_formation(data,wire,issue,verify):
    pec.fields(data,("schema","authority","scope","infinitum_commit","depth","states","transitions"))
    need((data["schema"],data["authority"],data["scope"],data["infinitum_commit"],data["depth"])==
         ("phi-logos.r08.formation.v1","none","PUBLIC_SYNTHETIC_ONLY",INF,2),"wrong formation scope")
    states,transitions=data["states"],data["transitions"]
    need(type(states) is list and len(states)==4 and type(transitions) is list and len(transitions)==3,"wrong fixture size")
    expected=[(i*5+3)%16 for i in range(81)]
    expected_plan=[([8,5],["logos-complement"],""),([0,0],["logos-compose"],"01100001"),([8,5],["logos-complement"],"")]
    certificates=[]
    for i,state in enumerate(states):
        pec.fields(state,("raster","packet","receipt"))
        need(type(state["raster"]) is list and all(type(x) is int and 0<=x<=15 for x in state["raster"]),"invalid mask raster")
        need(state["raster"]==expected,"unexpected raster change")
        need(restore(state["packet"])==expected,"independent residual reconstruction mismatch")
        need(rational(state["packet"]["common"])==Fraction(sum(expected),81),"mean mismatch")
        need(state["receipt"]=={"schema":"phiinfinitum.pocket-square-receipt.v1","evidence":"exact-reference-evaluation",
             "depth":2,"cellCount":81,"internalPocketCount":10,"storedScalarCount":81,"exactMatch":True},"native receipt mismatch")
        if i==3:break
        event=transitions[i];pec.fields(event,("path","index","before","after","claim"))
        path,gears,suffix=expected_plan[i]
        row=path[0]//3*3+path[1]//3;col=path[0]%3*3+path[1]%3;index=row*9+col
        need(event["path"]==path and event["index"]==index and event["before"]==expected[index],"address or source mismatch")
        claim=event["claim"]
        need(claim["packet"]==format(expected[index],"04b")+suffix and claim["gears"]==gears,"transition not bound to exact current state")
        bundle=pec.issue_bundle(claim,wire,issue);replay=pec.replay_bundle(bundle,wire,verify)
        verdict=replay["pec_replay"]
        need(verdict["verification"]=="CHECKED" and verdict["verdict"]=="ESTABLISHED_IN_SCOPE","transition PEC refused or refuted")
        after=int(claim["reported"]["value"],2)
        need(type(event["after"]) is int and event["after"]==after,"transition output mismatch")
        expected[index]=after
        certificates.append({"bundle":bundle,"replay":replay})
    return certificates

def record_lineage(data,certificates,wire,memory):
    """Only new in-memory SQLite; no path parameter or external store."""
    payloads=[]
    for i,state in enumerate(data["states"]):
        frame={"schema":"phi-logos.r08.memory-frame.v1","ordinal":i,"state":state,
               "previous_frame_sha256":wire.digest(payloads[-1]) if i else None,
               "transition":data["transitions"][i-1] if i else None,
               "certificate_sha256":certificates[i-1]["bundle"]["certificate"]["sha256"] if i else None}
        payloads.append(frame)
    content=[wire.canonical(f).decode("utf-8") for f in payloads]
    source="fixture:phi-logos-r08:"+wire.digest(data)
    with memory.MemoryEngine(":memory:") as engine:
        blob=engine.create_blob("PhiLOGOS R08 public synthetic")
        first=engine.enter(blob,content[0],source)
        step=engine.loop(first,"inward");child=step["child_memory_id"]
        need(child is not None and engine.depth(step["target_blob_id"])==1,"native inward route failed")
        ids=[first,child]
        for text in content[1:]:ids.append(engine.renew(ids[-1],text," verified synthetic formation revision"))
        need(len(set(ids))==5 and engine.lineage(ids[-1])==ids,"native lineage mismatch")
        expected_content=[content[0],*content]
        records=[]
        for i,mid in enumerate(ids):
            m=engine.memory(mid)
            need(m["content"]==expected_content[i] and m["source_ref"]==source,"memory content/provenance mismatch")
            need(m["parent_memory_id"]==(ids[i-1] if i else None),"memory parent mismatch")
            need(m["status"]==("active" if i in (0,4) else "retired"),"memory status mismatch")
            need(m["fingerprint"]==hashlib.sha256(expected_content[i].encode()).hexdigest(),"memory fingerprint mismatch")
            stages=[e["stage"] for e in engine.events(mid)]
            records.append({"ordinal":i,"parent_ordinal":i-1 if i else None,"frame_ordinal":max(0,i-1),
                            "status":m["status"],"fingerprint":m["fingerprint"],"stages":stages,
                            "blob_depth":engine.depth(m["blob_id"])})
        before=engine.verify()
        need(before["ok"] and before["memories"]==5 and before["blobs"]==2 and before["events"]==18,"native integrity/count mismatch")
        try:engine.enter(step["target_blob_id"],content[-1],source)
        except memory.MemoryError9:duplicate_refused=True
        else:duplicate_refused=False
        need(duplicate_refused and engine.verify()==before,"duplicate changed native state")
        return {"native_integrity":before,"records":records,"source_ref":source,"duplicate_refused":True,
                "normalization":"actual UUIDs and wall timestamps omitted; ordinals preserve validated native ancestry",
                "database":"in-memory only; closed after verification"}

def execute(inf_root,mem_root,eq_root):
    with pec.pinned_equivalence(eq_root) as (wire,issue,verify):
        raw=subprocess.check_output(["node",str(ROOT/"scripts/phi-logos-r08-formation.mjs"),"--infinitum-root",str(inf_root)],timeout=30,cwd=ROOT)
        data=wire.loads(raw)
        certificates=validate_formation(data,wire,issue,verify)
        with pinned_memory(mem_root) as mem:
            lineage=record_lineage(data,certificates,wire,mem)
        result={"schema":"phi-logos.r08.receipt.v1","authority":"none","scope":"PUBLIC_SYNTHETIC_ONLY",
                "pins":{"PhiInfinitum":INF,"PhiMemory9":MEM,"PhiEquivalence":pec.PIN},
                "formation":data,"certificates":certificates,"memory":lineage}
        return wire.canonical(result)+b"\n"

def cli():
    p=argparse.ArgumentParser(description=__doc__)
    for n in ("infinitum","memory","equivalence"):p.add_argument("--"+n+"-root",required=True,type=Path)
    a=p.parse_args()
    try:
        sys.stdout.buffer.write(execute(a.infinitum_root,a.memory_root,a.equivalence_root));return 0
    except (ValueError,TypeError,KeyError,IndexError,ImportError,OSError,subprocess.SubprocessError) as exc:
        print("REFUSED:",exc,file=sys.stderr);return 2

if __name__=="__main__":raise SystemExit(cli())
