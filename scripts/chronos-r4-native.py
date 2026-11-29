"""Read-only reconstruction witness; no native graph inference is promoted."""
import json
import sys
from pathlib import Path
from chronolattice.models import ChronoConfig
from chronolattice.reconstruct import reconstruct
from chronolattice.receipts import emit_receipt
from chronolattice.serialization import reconstruction_to_dict, reconstruction_from_dict, receipt_to_dict, receipt_from_dict

PIN='1d70546c220ec8baa143f1c62e02729a16398ebe'
def check(ok,msg):
    if not ok: raise AssertionError(msg)

def main(path,out):
    check(path.stat().st_size<=262144,'fixture bound')
    p=json.loads(path.read_text())
    check(p['schema']=='chronos/r4-lattice-projection' and p['authority']=='NONE' and p['production']=='HELD','envelope')
    events=p['events']
    check(1<=len(events)<=128,'event bound')
    indexes={e['event_id']:e['sequence_index'] for e in events}
    check(len(indexes)==len(events),'unique events')
    parents={i:set() for i in indexes}
    for edge in p['explicitRelations']:
        a,b=edge['source'],edge['target']
        check(indexes[a]<indexes[b],'explicit edge direction')
        parents[b].add(a)
    closure={}
    for event in events:
        i=event['event_id']
        closure[i]=parents[i]|{a for parent in parents[i] for a in closure[parent]}
    direct={(a,b) for b,ps in parents.items() for a in ps}
    reachable={(a,b) for b,ps in closure.items() for a in ps}
    cfg=ChronoConfig(seed=369369,fixed_timestamp='2000-01-01T00:00:00+00:00')
    r=reconstruct(events,cfg)
    check(r==reconstruct(list(reversed(events)),cfg),'native sequence normalization and replay')
    artifact=reconstruction_to_dict(r)
    check(reconstruction_from_dict(json.loads(json.dumps(artifact)))==r,'reconstruction roundtrip')
    receipt=emit_receipt(r,cfg)
    receipt_artifact=receipt_to_dict(receipt)
    check(receipt_from_dict(json.loads(json.dumps(receipt_artifact)))==receipt,'receipt roundtrip')
    check(receipt==emit_receipt(r,cfg),'receipt determinism')
    check([e.payload_hash for e in r.events]==[e['payload_hash'] for e in events],'source digest preservation')
    check([e.provenance for e in r.events]==[e['provenance'] for e in events],'source decision preservation')
    allowed={(e.source_event_id,e.target_event_id) for e in r.causal_edges if e.allowed}
    check(reachable<=allowed,'native forward coverage')
    extra=allowed-reachable
    check(len(extra)>0,'expected sequence/explicit mismatch')
    check(('pulse-1-1','pulse-2-1') in extra,'sibling serialization witness')
    check(not any(c.contradiction_type=='timestamp_inversion' for c in r.contradictions),'synthetic timestamp order')
    out.mkdir()
    for name,obj in [('reconstruction',artifact),('receipt',receipt_artifact),('explicit-sidecar',p)]:
        (out/(name+'.json')).write_text(json.dumps(obj,indent=2,sort_keys=True))
    summary={'schema':'chronos/r4-native-witness','sourcePin':PIN,'authority':'NONE','production':'HELD',
       'projectionDigest':p['digest'],'events':len(events),'explicitDirectPairs':len(direct),
       'explicitReachablePairs':len(reachable),'nativeAllowedPairs':len(allowed),
       'nativeAllowedWithoutExplicitPath':len(extra),'nativeGraphEquivalent':False,
       'nativeCoherenceInterpretation':'UNMEASURED_PLACEHOLDERS_NOT_VALIDATED',
       'nativeReconstructionHash':r.reconstruction_hash,'nativeReceiptId':receipt.receipt_id}
    (out/'witness.json').write_text(json.dumps(summary,indent=2,sort_keys=True))
    print(json.dumps(summary,indent=2))

if __name__=='__main__':
    main(Path(sys.argv[1]),Path(sys.argv[2]))
