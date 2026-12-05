"""E2A bounded synthetic transition model; no credentials or signatures."""
import hashlib
import re

MAX = 4096
GRANTS = b'actor=relay;path=428;action=set;epoch=1'
GENESIS = {'428': (0, 9), '427': (0, 6)}  # version, value

def digest(tag, data):
    return hashlib.sha256(b'HL2A/' + tag + b'\0' + data).hexdigest()

def state_root(state):
    return digest(b'state', '\n'.join(f'{p}:{v}:{n}' for p,(v,n) in sorted(state.items())).encode('ascii'))

AUTH = digest(b'authority', GRANTS)
EMPTY = digest(b'history-empty', b'')

def checkpoint(state, history, seq):
    return digest(b'checkpoint', f'lab|{seq}|1|{state_root(state)}|{AUTH}|{history}'.encode('ascii'))

ANCHOR = checkpoint(GENESIS, EMPTY, 0)
PATTERN = re.compile(rb'HL2A\|([1-9][0-9]{0,3})\|1\|(relay|ori)\|([0-8]{3})\|(0|[1-9][0-9]{0,3})\|(0|[1-9][0-9]{0,3})\|([0-9a-f]{64})')

def request(seq, actor, path, version, value, prior):
    return f'HL2A|{seq}|1|{actor}|{path}|{version}|{value}|{prior}'.encode('ascii')

# Synthetic external approval fixture, defined independently of submitted bytes.
APPROVED = frozenset([digest(b'approval', request(1, 'relay', '428', 0, 27, ANCHOR))])

def transition(state, history, seq, raw, approvals=APPROVED):
    if type(raw) is not bytes or len(raw)>MAX: raise ValueError('size/type')
    m=PATTERN.fullmatch(raw)
    if m is None: raise ValueError('encoding')
    s, actor, path, version, value, prior = [x.decode('ascii') for x in m.groups()]
    s,version,value=map(int,(s,version,value))
    if s!=seq+1 or prior!=checkpoint(state,history,seq): raise ValueError('stale/replay')
    if actor!='relay' or path!='428': raise ValueError('authority')
    if path not in state or state[path][0]!=version: raise ValueError('version')
    if digest(b'approval',raw) not in approvals: raise ValueError('approval')
    result=dict(state); result[path]=(version+1,value)
    h=digest(b'history', bytes.fromhex(history)+bytes.fromhex(digest(b'event',raw)))
    return result,h,s

def fixture():
    raw=request(1,'relay','428',0,27,ANCHOR)
    state,h,s=transition(GENESIS,EMPTY,0,raw)
    return b'\n'.join([ANCHOR.encode(),raw,checkpoint(state,h,s).encode()])+b'\n'

if __name__=='__main__':
    import sys
    sys.stdout.buffer.write(fixture())
