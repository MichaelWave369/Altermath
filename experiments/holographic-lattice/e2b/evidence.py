"""Deterministic cross-language handoff fixture (not an approval source)."""
import json
from model import GENESIS, fixture


def record(s):
    state, authority, history = s.roots()
    return dict(sequence=s.seq, epoch=s.epoch, pockets=s.pockets,
                state_root=state, authority_root=authority, history_root=history,
                checkpoint=s.checkpoint())


if __name__ == '__main__':
    print(json.dumps({
        'schema': 'HL2B',
        'genesis': record(GENESIS),
        'events': [dict(request=raw.decode('ascii'), approval=approval, **record(s))
                   for raw, approval, s in fixture()],
    }, indent=2, sort_keys=True))
