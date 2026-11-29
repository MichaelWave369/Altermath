"""Native fixture-only witness of R3.2 vocabulary; no production import."""
import json
import sys
import tempfile
from pathlib import Path

from phimemory9.living_contract import LocalIdentity, MemoryToken, Context
from phimemory9.living_store import LivingStore

PIN='d897308cb0af166bda9c897eac6ed03d8958577d'
OWNER=LocalIdentity('fixture:chronos-r32-owner',b'o'*32)
READER=LocalIdentity('fixture:chronos-r32-reader',b'r'*32)
CTX=Context('chronos','chronos-witness','research',('research',))

def check(ok, msg):
    if not ok: raise AssertionError(msg)

def add(store, node):
    gid='fixture:'+node['id']
    meta=dict(gene_id=gid,project='chronos',privacy='public',consent='ask_first',
              repair='clean',confidence='high',claim='fact',
              source_refs=['chronos:'+node['packetDigest']],activate=['research'],suppress=[])
    token=MemoryToken('fixture:token:'+node['id'],'chronos-fixture','fixture:chronos-r32',
                      node['id'],node['packetDigest'])
    return store.add_gene(gid,'invented lifecycle fixture '+gid,meta,token,
                          parents=[] if node['parent'] is None else ['fixture:'+node['parent']])

def states(store):
    out=store.reconstruct()
    check(out['engine_integrity'],'native engine integrity')
    return {g['gene_id']:g['state'] for g in out['genes']},out['lineage']

def run(data):
    check(data['schema']=='chronos/r3.2-witness' and data['authority']=='NONE' and data['production']=='HELD','envelope')
    expected_names={'reinterpret','correct','retire','withdraw','correctThenWithdraw'}
    check(set(data['scenarios'])==expected_names,'scenario set')
    results=[]
    translate={'ACTIVE':'active','SUPERSEDED':'superseded','RETIRED':'retired','HELD':'held','WITHDRAWN':'held'}
    for name,report in sorted(data['scenarios'].items()):
        records={n['id']:n for n in report['records']}
        check(report['authority']=='NONE' and report['production']=='HELD','report boundary')
        with tempfile.TemporaryDirectory(prefix='chronos-r32-') as tmp:
            p,g=Path(tmp)/'memory.db',Path(tmp)/'guard.db'
            with LivingStore.create(p,g,OWNER,version=2) as store:
                store.register_identity(READER)
                policy=store.set_policy(1)
                a=add(store,records['mA'])
                b=add(store,records['mB'])
                check(states(store)[1]==[[b.gene_id,a.gene_id]],'dependent lineage')
                # REINTERPRET is native add_gene, NOT repair of the parent.
                check(states(store)[0]=={a.gene_id:'active',b.gene_id:'active'},'support stays active')
                check(not store.evaluate([b.gene_id],READER,CTX,'express',now=150,expected_policy=policy).admitted_ids,'no implicit consent')
                store.grant(b.gene_id,READER,CTX,'express',now=100,expires_at=200)
                check(store.evaluate([b.gene_id],READER,CTX,'express',now=150,expected_policy=policy).admitted_ids==(b.gene_id,),'scoped consent')
                if name in ('correct','correctThenWithdraw'):
                    c=add(store,records['mC'])
                    check(records['mC']['parent'] is None and records['mC']['replaces']=='mA','separate replacement edge')
                    event=store.repair(a.gene_id,'correct',replacement=c.gene_id)
                    check(set(event.affected_ids)=={a.gene_id,b.gene_id},'correction closure')
                elif name=='retire':
                    store.repair(a.gene_id,'retire')
                if name in ('withdraw','correctThenWithdraw'):
                    store.repair(a.gene_id,'revoke')
                expected={'fixture:'+key:translate[n['status']] for key,n in records.items()}
                check(states(store)[0]==expected,'native state mismatch '+name)
                preferred=report['snapshots'][-1]['preferred']
                check(all(records[k]['status']=='ACTIVE' for k in preferred),'preferred subset')
                if name=='reinterpret':
                    check(preferred==['mB'],'external preference projection')
                elif name in ('correct','correctThenWithdraw'):
                    check(preferred==['mC'],'replacement preference')
                else:
                    check(not preferred,'held preference')
                if name!='reinterpret':
                    check(not store.evaluate([b.gene_id],READER,CTX,'express',now=150,expected_policy=policy).admitted_ids,'held descendant denied')
            with LivingStore.open(p,g,OWNER) as store:
                check(states(store)[0]==expected,'restart states '+name)
                check(states(store)[1]==[['fixture:mB','fixture:mA']],'restart lineage')
            results.append({'scenario':name,'nativeStates':expected,'externalPreferred':preferred})
    return {'schema':'chronos/r3.2-native-witness','sourcePin':PIN,'authority':'NONE','production':'HELD',
            'checks':results,'preferenceNative':False,'fullLifecycleCompatible':False}

if __name__=='__main__':
    p=Path(sys.argv[1])
    check(p.stat().st_size<=524288,'fixture bound')
    print(json.dumps(run(json.loads(p.read_text(encoding='utf-8'))),indent=2))
