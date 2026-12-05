# E2C — independent native Rust witness verification

Status: SYNTHETIC / unsigned / authority NONE. Based on E2B merged
commit 9506ff78dec6e14b5006039b87cc34aba33d0bc9. No modifications
to E1, E2A, E2B or production. No actual identities, keys, signatures
or PQC security claim.

The Rust executable consumes the existing E2B JSON evidence over stdin
(up to 16384 ASCII bytes) and verifies the complete prescribed four-event
scenario, using its own hardcoded genesis, policy, four approval digests
and expected terminal checkpoint. It never reads approval decisions or
trust anchors from a submitted witness. It uses the sha2 crate for SHA-256
and serde for strictly typed JSON (unknown and duplicate object fields
rejected). JSON formatting itself is not canonical; parsed values are
checked while the embedded HL2B requests must be canonical ASCII.
It requires exactly four events and the known tip, so valid shorter
prefixes are intentionally refused. This is an offline fixed-scenario
verifier, not a generalized journal reader or an external trust service.

Each event is replayed independently of Python: check request syntax,
sequence, prior checkpoint, epoch, grant, version, exact approval and
policy rotation. Derive each history root and compare every reported
field including pockets, sequence, authority root, state root, history
root and checkpoint. Verify genesis and terminal tip independently.
The input has no ability to select grants, genesis or approved commands.
An exact approved event is still rejected when out of sequence.

## Reproduction

From this directory (Rust 1.85.1, Python 3.11+):

    cargo test --locked
    cargo run --locked --quiet < ../e2b/fixture.json
    python ../e2b/evidence.py | cargo run --locked --quiet
    python measure.py > /tmp/hl2c-cost.json
    cmp cost.json /tmp/hl2c-cost.json

Six Rust test methods include positive fixture/compact JSON verification,
mutations of every event commitment field, changed requests with
recomputed witness approval, unknown/duplicate fields, truncation,
reordering, extra events, oversized and invalid encodings, and direct
policy/bounds checks with synthetic approval to isolate refusal reasons.
No claim of independent external review, exhaustive adversarial coverage
or general correctness.

## Serialized cost

The measurements in cost.json compare both versions of the same JSON
witness (3931 bytes pretty vs 2773 bytes compact, savings 1158 bytes).
Requests alone total 364 bytes but omit the witness fields; this is not
an equivalent encoding. No claim of Merkle proof compression, latency,
PQC performance or new cryptographic strength from these byte counts.

Next: E2D standardized provider evaluation, and a separate durable
monotonic trust-storage gate before any production promotion. Native
verification does not solve rollback if the external trust floor is lost.
