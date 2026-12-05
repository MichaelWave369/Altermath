"""Bounded synthetic E2B state machine. No real identities or signatures."""
from dataclasses import dataclass
import hashlib
import re

MAX_EVENTS = 64
MAX_NUMBER = 9999
NUM = rb'(0|[1-9][0-9]{0,3})'
PATTERN = re.compile(
    rb'HL2B\|' + NUM + rb'\|' + NUM +
    rb'\|(relay|ori|admin)\|(set|rotate)\|([0-8]{3}|-)\|' +
    NUM + rb'\|' + NUM + rb'\|([0-9a-f]{64})'
)
POLICIES = {
    1: (('ori', '427'), ('relay', '428')),
    2: (('ori', '427'), ('ori', '428')),
}


def digest(tag, body):
    return hashlib.sha256(b'HL2B/' + tag.encode('ascii') + b'\0' + body).hexdigest()


@dataclass(frozen=True)
class State:
    seq: int
    epoch: int
    pockets: tuple  # sorted (path, version, value)
    history: str

    def roots(self):
        state = '\n'.join(f'{p}:{v}:{n}' for p, v, n in self.pockets)
        authority = '\n'.join(
            [f'epoch:{self.epoch}', 'admin:rotate'] +
            [f'{actor}:{path}:set' for actor, path in POLICIES[self.epoch]]
        )
        return (
            digest('state', state.encode('ascii')),
            digest('authority', authority.encode('ascii')),
            self.history,
        )

    def checkpoint(self):
        return digest('checkpoint', '|'.join(
            ['lab', str(self.seq), str(self.epoch), *self.roots()]
        ).encode('ascii'))


GENESIS = State(0, 1, (('427', 0, 6), ('428', 0, 9), ('430', 0, 12)),
                digest('history-empty', b''))


def request(state, actor, op, path, expected, value):
    return (f'HL2B|{state.seq+1}|{state.epoch}|{actor}|{op}|{path}|'
            f'{expected}|{value}|{state.checkpoint()}').encode('ascii')


def transition(state, raw, approvals):
    if type(raw) is not bytes or len(raw) > 256:
        raise ValueError('request size/type')
    m = PATTERN.fullmatch(raw)
    if not m:
        raise ValueError('encoding')
    seq, epoch, actor, op, path, expected, value, prior = (
        f.decode('ascii') for f in m.groups()
    )
    seq, epoch, expected, value = map(int, (seq, epoch, expected, value))
    if seq != state.seq + 1 or seq > MAX_EVENTS or prior != state.checkpoint():
        raise ValueError('stale/replay/sequence exhausted')
    if epoch != state.epoch:
        raise ValueError('epoch')
    pockets = state.pockets
    if op == 'set':
        if (actor, path) not in POLICIES[epoch]:
            raise ValueError('authority')
        records = {p: (v, n) for p, v, n in pockets}
        if path not in records or records[path][0] != expected or expected >= MAX_NUMBER:
            raise ValueError('version')
        records[path] = (expected+1, value)
        pockets = tuple((p, v, n) for p, (v, n) in sorted(records.items()))
    else:
        if (actor, path, expected, value) != ('admin', '-', epoch, epoch+1):
            raise ValueError('rotation authority/encoding')
        if value not in POLICIES:
            raise ValueError('unknown next policy')
        epoch = value
    if digest('approval', raw) not in approvals:
        raise ValueError('approval')
    history = digest('history', bytes.fromhex(state.history + digest('event', raw)))
    return State(seq, epoch, pockets, history)


# Trusted synthetic plan, NOT derived from candidate journal bytes.
PLAN = (
    ('relay', 'set', '428', 0, 27),
    ('ori', 'set', '427', 0, 18),
    ('admin', 'rotate', '-', 1, 2),
    ('ori', 'set', '428', 1, 81),
)


def fixture():
    state = GENESIS
    rows = []
    for cmd in PLAN:
        raw = request(state, *cmd)
        approval = digest('approval', raw)
        state = transition(state, raw, {approval})
        rows.append((raw, approval, state))
    return tuple(rows)


APPROVALS = frozenset(row[1] for row in fixture())
