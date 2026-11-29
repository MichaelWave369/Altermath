"""Pinned native compatibility witness, not an import or production adapter."""
import json
import re
import sys
import tempfile
from pathlib import Path

from phimemory9.living_contract import LocalIdentity, MemoryToken, Context
from phimemory9.living_store import LivingStore

PIN = 'd897308cb0af166bda9c897eac6ed03d8958577d'
OWNER = LocalIdentity('fixture:chronos-operator', b'o'*32)
READER = LocalIdentity('fixture:chronos-reader', b'r'*32)
CONTEXT = Context('chronos', 'chronos-witness', 'research', ('research',))


def check(condition, message):
    if not condition:
        raise AssertionError(message)


def refused(fn, exception, phrase):
    try:
        fn()
    except exception as exc:
        check(phrase in str(exc), 'unexpected native refusal: '+str(exc))
    else:
        raise AssertionError('expected native refusal: '+phrase)


def digest(value):
    check(type(value) is str and re.fullmatch(r'[0-9a-f]{64}', value), 'digest spelling')
    return value


def inspect(data):
    check(data['schema'] == 'chronos/r3.1-fixture' and data['authority'] == 'NONE'
          and data['evidence'] == 'SIMULATED', 'fixture envelope')
    for name, expected in [('normal', ['SUPERSEDED','RETIRED']), ('withdrawn', ['WITHDRAWN','WITHDRAWN'])]:
        row = data[name]
        for key in ('clockDigest','workDigest','carriageDigest','reportDigest'):
            digest(row[key])
        a,b = row['records']
        check([a['id'],b['id']] == ['mA','mB'] and a['parent'] is None and b['parent'] == 'mA', 'lineage')
        check([a['status'],b['status']] == expected, 'R3 terminal states')
        check([a['createdAt'],b['createdAt'],a['supersededAt'],b['retiredAt']] == [4,6,6,8], 'R3 times')
        for node in (a,b):
            check(node['domain']==2 and node['type']=='integer','fixture scope')
            for key in ('packetDigest','receptionReceipt','originReceipt','workReceipt'):
                digest(node[key])
        check(row['snapshots'][4]['active']==['mA'] and row['snapshots'][6]['active']==['mB']
              and row['snapshots'][8]['active']==[], 'R3 historical view')
        if name=='withdrawn':
            check([a['withdrawnAt'],b['withdrawnAt']]==[9,9], 'withdrawal time')
            check([x['reason'] for x in row['transitions'] if x['kind']=='WITHDRAW']
                  ==['CARRIAGE_REVOKED','ANCESTOR_WITHDRAWN'], 'R3 withdrawal closure')


def add(store, node, parent=None, suffix=''):
    gid='fixture:'+node['id']+suffix
    # Metadata commitment only; intentionally invented meaning, not packet contents.
    source='chronos:'+digest(node['packetDigest'])
    meta=dict(gene_id=gid,project='chronos',privacy='public',consent='ask_first',
              repair='clean',confidence='high',claim='fact',source_refs=[source],
              activate=['research'],suppress=[])
    tok=MemoryToken('fixture:token:'+node['id']+suffix,'chronos-fixture',
                    'fixture:chronos',node['id']+suffix,node['packetDigest'])
    return store.add_gene(gid,'invented Chronos metadata witness '+gid,meta,tok,
                          parents=[] if parent is None else [parent])


def states(store):
    r=store.reconstruct()
    check(r['engine_integrity'], 'native engine integrity')
    return {g['gene_id']:g['state'] for g in r['genes']}, r['lineage']


def evaluate(store, gid, policy):
    return store.evaluate([gid],READER,CONTEXT,'express',now=150,expected_policy=policy)


def run(data):
    inspect(data)
    a,b=data['normal']['records']
    results=[]
    with tempfile.TemporaryDirectory(prefix='chronos-r31-') as tmp:
        path,guard=Path(tmp)/'memory.db',Path(tmp)/'guard.db'
        with LivingStore.create(path,guard,OWNER,version=2) as store:
            store.register_identity(READER)
            policy=store.set_policy(1)
            ga=add(store,a); gb=add(store,b,ga.gene_id)
            check(states(store)[1]==[[gb.gene_id,ga.gene_id]], 'native lineage')
            check(not evaluate(store,gb.gene_id,policy).admitted_ids,'no implicit native expression')
            store.grant(gb.gene_id,READER,CONTEXT,'express',now=100,expires_at=200)
            check(evaluate(store,gb.gene_id,policy).admitted_ids==(gb.gene_id,),'native scoped consent')
            results.append('native_lineage_and_independent_consent')
            before=store.reconstruct()
            refused(lambda:store.repair(ga.gene_id,'supersede',replacement=gb.gene_id),
                    ValueError,'replacement depends on withdrawn ancestry')
            check(store.reconstruct()==before,'failed supersession mutated native state')
            check(store.block_action(ga.gene_id) is None and store.block_action(gb.gene_id) is None,
                  'failed supersession mutated guard')
            results.append('dependent_replacement_refused_atomically')
            # Native revoke operates on an existing active dependency chain.
            # Not a replay of the incompatible Chronos supersede operation.
            event=store.repair(ga.gene_id,'revoke')
            check(set(event.affected_ids)=={ga.gene_id,gb.gene_id},'native revoke closure')
            check(states(store)[0]=={ga.gene_id:'held',gb.gene_id:'held'},'native hold states')
            check(not evaluate(store,gb.gene_id,policy).admitted_ids,'held descendant expression')
            results.append('native_revocation_closure')
        with LivingStore.open(path,guard,OWNER) as store:
            check(states(store)[0]=={ga.gene_id:'held',gb.gene_id:'held'},'restart hold')
            check(not evaluate(store,gb.gene_id,policy).admitted_ids,'restart expression refusal')
            refused(lambda:add(store,b,ga.gene_id,suffix='-retry'),PermissionError,'held ancestry')
            results.append('restart_and_ancestry_refusal')
        # Separate compatible control. Never flatten the actual R3 lineage.
        with LivingStore.create(Path(tmp)/'control.db',Path(tmp)/'control-guard.db',OWNER,version=2) as store:
            x=add(store,a,suffix='-control'); y=add(store,b,suffix='-control')
            store.repair(x.gene_id,'supersede',replacement=y.gene_id)
            check(states(store)[0]=={x.gene_id:'superseded',y.gene_id:'active'},'independent replacement')
            store.repair(y.gene_id,'retire')
            check(states(store)[0][y.gene_id]=='retired','native retirement')
            results.append('independent_replacement_retirement_control')
    return {'schema':'chronos/r3.1-native-witness','authority':'NONE','production':'HELD',
            'sourcePin':PIN,'chronosReportDigests':[data[k]['reportDigest'] for k in ('normal','withdrawn')],
            'checks':results,'dependentRenewalMapping':'REFUSED_NATIVE_SEMANTIC_MISMATCH',
            'nativeWithdrawalMapping':'HELD_NOT_DELETED','fullLifecycleCompatible':False}


if __name__=='__main__':
    # Accept only the generated synthetic fixture in the CI invocation.
    path=Path(sys.argv[1])
    check(path.stat().st_size<=131072,'fixture size')
    print(json.dumps(run(json.loads(path.read_text(encoding='utf-8'))),indent=2))
