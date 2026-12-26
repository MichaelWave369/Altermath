"""Measure exact serialized bytes; compact JSON has the same parsed content."""
import json
from pathlib import Path

fixture = Path(__file__).resolve().parent.parent / 'e2b' / 'fixture.json'
original = fixture.read_bytes()
data = json.loads(original)
compact = json.dumps(data, sort_keys=True, separators=(',', ':')).encode('ascii')
assert json.loads(compact) == data
request_sizes = [len(event['request'].encode('ascii')) for event in data['events']]
print(json.dumps({
    'schema': 'HL2C-cost-v1',
    'pretty_e2b_fixture_bytes': len(original),
    'compact_equivalent_json_bytes': len(compact),
    'saved_bytes': len(original) - len(compact),
    'raw_request_bytes_by_event': request_sizes,
    'raw_request_bytes_total': sum(request_sizes),
    'raw_requests_are_not_equivalent_witnesses': True,
}, indent=2, sort_keys=True))
