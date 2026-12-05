# E2B — bounded transition journal and interruption recovery

Status: SYNTHETIC / unsigned / authority NONE. Based on E2A merged commit
d9cccf449bd1b8d26a3ae64d7660c41bd68a750d. New wire domain HL2B is deliberately
not compatible with HL2A; E1 and E2A are unchanged. This is a laboratory
state machine, not production identity, PQC, authorization or storage.

## Fixed lab scenario

| Sequence | Epoch after | Actor label | Operation | Result |
|---|---:|---|---|---|
| 0 | 1 | — | genesis | 427=6, 428=9, 430=12; all versions 0 |
| 1 | 1 | relay | set 428 | 27, version 1 |
| 2 | 1 | ori | set 427 | 18, version 1 |
| 3 | 2 | admin | rotate | revoke relay/428; grant ori/428 |
| 4 | 2 | ori | set 428 | 81, version 2 |

Pocket 430 never changes. Epoch 1 grants ori/427 and relay/428; epoch 2 grants
ori/427 and ori/428. Both grant admin rotation (only 1→2 is defined).
A rotation changes authority and history roots, but not the state root.
The actor labels are neither identities nor credentials.

## Canonical contract

ASCII request, no newline, at most 256 bytes:

    HL2B|sequence|epoch|actor|op|path|expected|value|prior_checkpoint

Every integer uses canonical unsigned decimal (0 or nonzero with up to
four digits); sequence starts at 1 and stops at 64, epochs are 1 and 2,
path is three base-nine digits for set and '-' for rotate. Actor is relay,
ori or admin; op is set or rotate. For set, expected is the existing
version, value is 0–9999; versions increment without wrap. For rotate,
expected is the old epoch and value is its successor, which must be a
known policy. Prior checkpoint is 64 lowercase hexadecimal digits. Refuse
noncanonical bytes, stale sequence/checkpoint, old epoch, out-of-grant paths,
unapproved commands and exhausted counters. No implicit rollover.

All digests are SHA-256 over ASCII HL2B/ + tag + NUL + body:

- state: sorted path:version:value records separated by LF (no final LF).
- authority: epoch:N, admin:rotate, then actor:path:set grants in sorted
  actor/path order, separated by LF (no final LF).
- history-empty: empty body.
- event: raw request.
- history: previous 32-byte history digest followed by 32-byte event digest.
- checkpoint: ASCII lab|sequence|epoch|state_root|authority_root|history_root,
  roots represented in lowercase hex.
- approval: raw request. The default synthetic approval set is generated
  from the prescribed PLAN, never supplied by an evidence file.

The deterministic fixture JSON contains genesis and the four accepted
requests with their expected roots/checkpoints and approval digests.
It is a test witness, NOT an externally trusted approval source. An
independent verifier must obtain the genesis, allowed policy and approvals
from its own trusted configuration.

## Journal and recovery

Local SQLite, rollback journal mode DELETE, synchronous FULL. Initialization
refuses an existing path; open never creates missing stores. Each append
takes a write transaction (BEGIN IMMEDIATE), replays the bounded history
against the trusted genesis/approval configuration and a caller-provided
floor, validates the new request, inserts the event and its checkpoint,
updates the head, and commits both updates together. Recovery holds a read
transaction and independently reconstructs all roots, compares every stored
checkpoint and the head, and checks the floor against the replayed prefix.
A refused operation must not change committed state.

The floor is a trusted (sequence, checkpoint) pair supplied OUTSIDE the
database. A floor at sequence N rejects a history missing or disagreeing
with N; it does not detect rollback to a valid prefix at or above N.
The test simulates this with an older closed database copy and a newer
floor. Secure durable storage / atomic publication of an external floor,
full crash consistency across a trust service and this DB, and rollback
protection when the caller loses its floor are NOT implemented. A
post-commit interruption is ambiguous to the caller; recover the head
before deciding whether to retry. Exact replay is refused; no automatic
retry or idempotency token is implemented.

## Reproduce

From this directory, using Python 3.11+ standard library:

    python -m unittest -v test_e2b
    python evidence.py > /tmp/hl2b-fixture.json
    cmp fixture.json /tmp/hl2b-fixture.json

Seven test methods cover the four-event sequence, separate roots, grants,
revocation, bounds, exact approval, duplicate concurrent writers, tamper,
and rollback. Twenty subprocess hard exits (os._exit, not exceptions)
cover before_begin, after_validate, after_event, after_head and after_commit
for each of the four events. Each case checks expected recovery and retry
behavior. Faults during SQLite's internal commit, storage hardware/power
loss, filesystem damage, malicious DB schema, resource exhaustion and
external trust-store failures are not covered by this laboratory. No
general ACID or cryptographic security proof is claimed.

## Next gates

E2C: independent native Rust implementation of the canonical verifier,
fixed trusted fixture configuration, negative corpus, cross-language
checkpoint agreement and measured serialized size. E2D: standardized PQC
provider evaluation; no geometry-derived entropy, homegrown signatures
or claim of quantum security from this journal. Before production use,
require independent review, authenticated trust anchors and approvals,
durable monotonic trust, and separate storage fault testing.
