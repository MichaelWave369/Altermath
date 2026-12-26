"""R07: exact synthetic gear replay and native PhiEquivalence PEC bridge."""
import argparse
from contextlib import contextmanager
import hashlib
import importlib
from pathlib import Path
import re
import sys
import tempfile

PIN = "8338efa3d6038270ba6f55242c50ade14d51ce68"
SOURCE = "92208ee93b706dbb1a9172b7dc1fcccdcc605c64"
# Exact imported runtime closure from the approved read-only PhiEquivalence pin.
MODULES = {
    "__init__.py": "ddd62e98ebb2415fec94e5e20f24eb2c8d98699d3deb314c4ff6e8c2d6f5263d",
    "wire.py": "3d19cba3ffd7d9981b28e8a1800d2ba635cd2179a3cd10852b4121b0a4217fb6",
    "objects.py": "a09321152c797e666aef9d74c64f9d173f37c137a2caa0f3b7fc2f939140b3cf",
    "lin.py": "7b9427f6ce246c3f307a8da0169b1369e0e4528693b8de52e87399b183002bc8",
    "maps.py": "9bdc21cda0b82da0eec097e7378136d2610264b7a781e95727519e40f12e0b01",
    "invariants.py": "c63aa2c52c17caa518822b88dc245b5f29e1e0cd290eb3dafaa64f5f12171a37",
    "observation.py": "94919d2d8d7c41ac8f5c13148fad3c66539e71162ec6df214c7eb9d9b54948e4",
    "relations.py": "85b001f0c773a0bce09f0874acc70b0a9519df8e83d6e13d19db66d77e30dc23",
    "certificates.py": "2cb69e906e9577e4add4c68388c77f6fd7c565bfcc6c12cbea49e084f046c413",
    "verify.py": "dc20938f8af49d1ac6cd3db79c67838a6494e69e3be23dd39860ff24478c40e5",
}
WIDTH = {"logos-evaluate":6, "logos-complement":4, "logos-compose":12, "logos-npn":8,
         "logos-mean":4, "logos-toffoli":3, "logos-pocket-encode":4, "logos-pocket-decode":5}
LAYOUT = (0,1,2,7,None,3,6,5,4)
MAX_BYTES = 256 * 1024

def refuse(message):
    raise ValueError(message)

@contextmanager
def pinned_equivalence(root):
    """Use only verified source bytes in a disposable runtime; no downloads/import from checkout."""
    if any(n == "phiequivalence" or n.startswith("phiequivalence.") for n in sys.modules):
        refuse("PhiEquivalence already loaded; use fresh isolated Python process")
    contents = {}
    for name, sha in MODULES.items():
        with (Path(root) / "phiequivalence" / name).open("rb") as f:
            raw = f.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES or hashlib.sha256(raw).hexdigest() != sha:
            refuse("PhiEquivalence source pin mismatch: " + name)
        contents[name] = raw
    with tempfile.TemporaryDirectory(prefix="logos-pec-") as tmp:
        p = Path(tmp) / "phiequivalence"
        p.mkdir()
        for name, raw in contents.items():
            (p / name).write_bytes(raw)
        sys.path.insert(0, tmp)
        try:
            wire = importlib.import_module("phiequivalence.wire")
            issue = importlib.import_module("phiequivalence.certificates").issue
            verify = importlib.import_module("phiequivalence.verify").verify
            yield wire, issue, verify
        finally:
            sys.path.remove(tmp)
            for name in tuple(sys.modules):
                if name == "phiequivalence" or name.startswith("phiequivalence."):
                    del sys.modules[name]

def fields(x, keys):
    if type(x) is not dict or set(x) != set(keys):
        refuse("unexpected or missing fields")

def bits(value, width):
    if type(value) is not str or len(value) != width or re.fullmatch("[01]+", value) is None:
        refuse("wrong exact bit width")
    return [int(x) for x in value]

def stringify(values):
    return "".join(str(x) for x in values)

def oracle(packet, gears):
    """Independent Python sequence semantics. No ABL/E0 JS calls or mask evaluator."""
    if type(gears) is not list or not 1 <= len(gears) <= 16:
        refuse("gear chain bound")
    value = packet
    for gear in gears:
        if type(gear) is not str or gear not in WIDTH:
            refuse("unsupported operator")
        x = bits(value, WIDTH[gear])
        if gear == "logos-evaluate":
            value = str(x[2*x[4] + x[5]])
        elif gear == "logos-complement":
            value = stringify(1-v for v in x)
        elif gear == "logos-compose":
            value = stringify(x[2*g+h] for g,h in zip(x[4:8],x[8:12]))
        elif gear == "logos-npn":
            swap,na,nb,no = x[4:]
            out = []
            for a,b in [(0,0),(0,1),(1,0),(1,1)]:
                if swap:
                    a,b = b,a
                out.append((x[2*(a^na)+(b^nb)])^no)
            value = stringify(out)
        elif gear == "logos-mean":
            value = sum(x)
        elif gear == "logos-toffoli":
            a,b,c = x
            value = stringify((a,b,1-c if a and b else c))
        elif gear == "logos-pocket-encode":
            inv = x[0]
            base = int(stringify(v^inv for v in x), 2)
            value = format(LAYOUT.index(base),"04b")+str(inv)
        else:
            index = int(value[:4],2)
            if index >= len(LAYOUT) or LAYOUT[index] is None:
                refuse("invalid outer pocket")
            value = stringify(int(v)^x[4] for v in format(LAYOUT[index],"04b"))
    return {"type":"number" if type(value) is int else "bits", "value":value}

def object_wire(value, role, kind, units):
    return {"schema":"phiequivalence.object.v1","id":role,
            "source":"logos-python-oracle" if role=="expected" else "abl-r06-declared",
            "kind":kind,"units":units,"value":value}

def build_request(claim, wire):
    fields(claim, ("schema","scope","authority","producer","source_commit","packet","gears","reported","receipt_head"))
    if (claim["schema"],claim["scope"],claim["authority"],claim["producer"],claim["source_commit"]) != (
        "phi-logos.r07.claim.v1","PUBLIC_SYNTHETIC_ONLY","none","PhiLOGOS369.ABL.R06",SOURCE):
        refuse("unsupported claim scope or provenance label")
    if type(claim["receipt_head"]) is not str or re.fullmatch("[0-9a-f]{64}",claim["receipt_head"]) is None:
        refuse("invalid receipt reference")
    expected = oracle(claim["packet"],claim["gears"])
    report=claim["reported"]
    fields(report,("type","value"))
    if report["type"]!=expected["type"]:
        refuse("reported type mismatch")
    if expected["type"]=="number":
        if type(report["value"]) is not int or not 0<=report["value"]<=4:
            refuse("invalid reported count")
        a,b,kind,units=expected["value"],report["value"],"integer","ones-count"
    else:
        a=bits(expected["value"],len(expected["value"]))
        b=bits(report["value"],len(a))
        kind,units="vector","bit-vector"
    # Bind the full declared claim, not only the two values, to the native question.
    return {"schema":"phiequivalence.request.v1","id":"logos-"+wire.digest(claim),
            "relation":"exact_value","source":object_wire(a,"expected",kind,units),
            "target":object_wire(b,"reported",kind,units),"options":{},"budget":200,"assumptions":[]}

def issue_bundle(claim, wire, issue):
    return {"schema":"phi-logos.r07.bundle.v1","equivalence_commit":PIN,"claim":claim,
            "certificate":issue(build_request(claim,wire))}

def replay_bundle(bundle, wire, verify):
    fields(bundle,("schema","equivalence_commit","claim","certificate"))
    if bundle["schema"]!="phi-logos.r07.bundle.v1" or bundle["equivalence_commit"]!=PIN:
        refuse("wrong bundle or peer pin")
    request=build_request(bundle["claim"],wire)
    cert=bundle["certificate"]
    if type(cert) is not dict or wire.canonical(cert.get("request"))!=wire.canonical(request):
        refuse("certificate not bound to independent claim replay")
    result=verify(cert)
    return {"schema":"phi-logos.r07.replay.v1","equivalence_commit":PIN,
            "claim_sha256":wire.digest(bundle["claim"]),"scope":"declared synthetic gear-chain output only",
            "receipt_head_verified":False,"authority":"none","pec_replay":result}

def cli():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("command",choices=("issue","verify"))
    p.add_argument("input",type=Path)
    p.add_argument("--equivalence-root",required=True,type=Path)
    a=p.parse_args()
    try:
        with pinned_equivalence(a.equivalence_root) as (wire,issue,verify):
            with a.input.open("rb") as f:
                data=wire.loads(f.read(MAX_BYTES+1))
            if a.command=="issue":
                result=issue_bundle(data,wire,issue)
                code=0
            else:
                result=replay_bundle(data,wire,verify)
                replay=result["pec_replay"]
                code=0 if replay.get("verification")=="CHECKED" and replay.get("verdict")=="ESTABLISHED_IN_SCOPE" else 3 if replay.get("verification")=="CHECKED" and replay.get("verdict")=="REFUTED_IN_SCOPE" else 2
            sys.stdout.buffer.write(wire.canonical(result)+b"\n")
            return code
    except (OSError,ValueError,TypeError,KeyError,ImportError,RecursionError,OverflowError) as exc:
        print("REFUSED:",exc,file=sys.stderr)
        return 2

if __name__=="__main__":
    raise SystemExit(cli())
