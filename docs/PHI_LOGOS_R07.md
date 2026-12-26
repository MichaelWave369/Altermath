# ΦLOGOS369 R07 — native PhiEquivalence certificate bridge, candidate 0.1

**Authority:** none. Public synthetic exact gear-chain output only. Candidate, not independent release verification.

## Scope freeze

Michael Wave approved continuation after R06 merge. Controlling ladder: [E0](PHI_LOGOS_E0.md) R07, [R06](PHI_LOGOS_R06.md) (blob db3ce59bbc6ab258efb94f522fabb15402f253df), pinned Altermath main `92208ee93b706dbb1a9172b7dc1fcccdcc605c64`. Peer: [PhiEquivalence R10](https://github.com/MichaelWave369/PhiEquivalence/tree/8338efa3d6038270ba6f55242c50ade14d51ce68) with its R09 native independent PEC checker. No changes to either upstream implementation, no release or external action. Only add files to Altermath; no peer write.

The first R07 bridge validates declared *computational semantics*. The fixed JS public fixture producer actually calls R06; an independently written Python array oracle replays the declared packet and ordered gear list (all eight fixed operators). Actual PhiEquivalence issues a native `phiequivalence.pec.v1` of the typed exact value relation and its native `verify` independently checks that relation. The adapter reconstructs the complete request from the claim on every replay; the question ID commits to all claim fields, so a valid but unrelated PEC cannot be substituted. Bits remain exact vectors (preserve widths and leading zeroes); mean is a typed integer ones count. No approximation or assumptions.

The receipt-head reference and source label are bound into the claim but **not** independently authenticated or replayed as an ABL execution trace. A valid certificate of a declared synthetic output does not attest that R06 was run, that actual grants were valid, that a signer was authentic, or that the result is authorized to affect external systems. The bridge intentionally does not accept arbitrary user data in its fixture producer. The CLI is an offline bounded reader; a caller can mislabel data, so public-synthetic-only is an operating constraint, not a privacy enforcement guarantee. No private data. No signatures, sandbox, real agent execution, general interpreter or performance claim.

## Peer source custody

The operator supplies a trusted local PhiEquivalence checkout or exact LF source snapshot of commit `8338efa3d6038270ba6f55242c50ade14d51ce68`. The ten-module transitive runtime closure is pinned by SHA-256 in [the adapter](../scripts/phi-logos-pec.py). It reads bounded bytes, refuses any changed/missing file before loading the package, and transiently imports only the exact verified bytes from a disposable directory. No download, installer, dynamic source substitution or dependency additions. This verifies bytes against pins, not a cryptographic identity or the complete upstream checkout. Windows CRLF checkout conversions will be refused; use an exact LF snapshot. Run Python in isolated mode (-I), in an independently trusted host process. No persistent import cache from caller path.

## Requirements

| ID | Requirement | Evidence | Status |
|---|---|---|---|
| R07-A | Native peer certificate rather than invented PEC format | exact source pins, native issue/verify | Implemented, actual local replay |
| R07-B | Recompute expected exact value independently | 4,488 actual R06 outputs compared to Python oracle | Local PASS |
| R07-C | Bind complete claim to requested relation | unrelated valid cert, changed input/gear/receipt label refused | Local PASS |
| R07-D | Fail closed on unsupported schema, bad source, malformed chain, changed peer | negative tests including altered peer bytes | Local PASS |
| R07-E | Keep verified refutation distinct from equality | wrong reported output returns CHECKED/REFUTED_IN_SCOPE, CLI code 3 | Local PASS |
| R07-F | Deterministic replay and preserved evidence | ten native positive PEC cases, checked-in sample | Local PASS |
| R08–R09 | Recursive state, memory, Infinite Home | separate review | Deferred |

## Reproduce

Node 20+ and Python 3.10+ (tested Node v24.24.0, Python 3.12.16). Replace PATH with the actual pinned peer root; no network needed once supplied.

~~~sh
node scripts/phi-logos-pec-fixture.mjs > claim.json
python -I scripts/phi-logos-pec.py issue claim.json --equivalence-root PATH > bundle.json
python -I scripts/phi-logos-pec.py verify bundle.json --equivalence-root PATH
python -I tests/phi-logos-pec-test.py --equivalence-root PATH
node --test tests/abl-belt.test.mjs tests/phi-logos.test.mjs tests/phi-logos-abl.test.mjs
~~~

Explicit verify exits 0 only for CHECKED/ESTABLISHED_IN_SCOPE, 3 for CHECKED/REFUTED_IN_SCOPE, 2 for malformed/unsupported/refused. Issuance outputs unsigned candidate data, not a positive verdict. Input JSON uses actual peer strict wire decoder; cap 256 KiB, exact integer data, duplicate keys refused. Oracle chain cap 16 and fixed packet widths. Stdout only for candidate or replay; operator is responsible for selecting a fresh redirection path. The checked-in sample is [claim](../experiments/phi-logos/r07/claim.json), [native PEC bundle](../experiments/phi-logos/r07/bundle.pec.json), and [actual replay](../experiments/phi-logos/r07/replay.json).

## Build receipts

- Local actual peer code materialized read-only from the pinned GitHub commit; ten source SHA-256s checked before import. Altermath's three R06 dependencies matched pinned repo bytes.
- Initial R07 test harness raised six TypeErrors (Python class descriptor auto-bound native issuer function as a method; the census and malformed controls passed). Corrected the test harness with staticmethod binding only; preserved the failure here. No peer source or adapter semantics changed.
- Final: 8/8 integration test groups pass; 28/28 existing targeted JS test groups pass. 4,488 R06 outputs exactly match Python oracle (64 evaluations, 256 NPN transforms, 4,096 compositions, 48 complement/mean/encode, 16 decode, eight Toffoli). Ten native PEC positive cases checked, wrong-value refutation checked, rehashed false evidence rejected, unrelated valid cert refused, tampered peer refused. Reissued bundle stdout byte-identical.
- Full repository regression and full peer suite not run locally; this is the exact runtime subset. Existing CI does not itself provision the peer or invoke the explicit Python integration test. Independent proving-ground review remains pending.

SHA-256 (LF source bytes and exact sample bytes):
- scripts/phi-logos-pec-fixture.mjs: 9ce6c3937e63b630378663209858ac91751080c2ca9b0687327b6b0e71625f4d
- scripts/phi-logos-pec.py: 8edc2cc6048d4edb2011011ec5aa44d4d9230dea5ec9e8f0c98d4dac34729d34
- tests/phi-logos-pec-test.py: c1e1de4968261d72d7b723cc1baea306a0967e48a865d095df9935542cd3c5ff
- claim.json: 434e5e41d471d3ad1c9acaab5280ebcb9f0ea9e5c33182e6df857839c6e12b27
- bundle.pec.json: 0311e43bc0832db919cd9f3693cd78f9c2944079479e89efd2877b42714615a2
- replay.json: 36f9ce1069c6f7c2565835413796589257c3d0b7f4ace0fbaab0da4e7de3a3ef

## Wayne handoff

Level 2 non-destructive verification: confirm seven additions only, original pinned producer/peer sources unchanged; reconstruct and run the peer pin; independently derive operator cases and compare; repeat positive, refutation, scope substitution, rehash and peer-tamper controls; confirm no authority promotion. Full repository checks plus explicit peer integration are separate. Preserve failures; no release claim. Rollback: abandon candidate branch/PR, no existing state changed. Candidate prepared for independent proving-ground verification. Final release authority remains human-owned.
