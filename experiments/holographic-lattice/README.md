# Operation Holographic Lattice — E1 research intake

**Status:** SYNTHETIC / REPRODUCED LOCALLY / authority NONE. E2 and all ecosystem integration remain proposed. This isolated Altermath track is not a new cryptographic primitive or an assertion of post-quantum security.

## Research purpose

Investigate whether recursively addressable pocket geometry, compact reconstructable representations, authenticated data structures, scoped disclosure and governed transformations can work together. Separate geometric identity (logical path), content/version identity (commitment), and physical location. A pocket path is a sequence of digits 0–8; with root index 0, child index = 9 * parent + 1 + digit. A finite depth d has 9^d leaves; sparse materialization is not infinite storage.

Altermath is the implementation laboratory because its existing ABL and Causal Pocket Machine explore bounded typed transformations and receipts. [NestedBubbleGear](https://github.com/MichaelWave369/NestedBubbleGear) supplies Keyhole research; [Codex RM-369 E0](https://github.com/MichaelWave369/Codex/pull/24) supplies related recursive arithmetic and symmetry experiments; [NBGPocketMesh](https://github.com/MichaelWave369/NBGPocketMesh) supplies synthetic capability routing; [Vibe](https://github.com/MichaelWave369/Vibe) supplies intent verification; PhiMemory9, PhiVital369, PhiGenesis, PhiMadaPrime, PhiKernel, PhiFractalCity and PhiOS are potential future consumers, not dependencies or authorized integrations. PhiLattice is a provisional name for a possible standalone Rust library, not a new repository.

## Preserved E1 evidence

- [Original source](e1/phi_lattice_e1.py), SHA-256 a22235755b9d7403df464308f2319fb28b435e054ac3cf7d4308e4cb3ce49b90; Git blob e42aaed31986fe6cf8981bc8c01449079aba915f.
- [Original report](e1/phi_lattice_e1_results.json), SHA-256 e0f3343f0f7dc5117250c576d4e0769f90aa16b326636833f2fd81335c172ccc; Git blob 3878c9da8e42a57d4407d8d5d1f0558d4695ad39.
- Two local executions during intake produced byte-identical output matching the original report. This is same-code reproduction, not independent implementation verification.
- Earlier conversational E0 claims (342 assertions, 729-leaf proof tests and public polynomial arithmetic) have no source/evidence artifacts in this intake. Preserve them as historical claims, NOT independently verified results.

Run from repository root with Python 3.11 (standard library only; do not use -O):

```sh
python experiments/holographic-lattice/e1/phi_lattice_e1.py
python experiments/holographic-lattice/verify_e1.py
```

## E1 protocol and results

Seed 369; 81×81 field (6,561 synthetic leaves). Factorial comparison: row-major vs base-three recursive coordinate ordering; binary vs ternary vs nine-way Merkle trees. Six workloads, each with 100 selections per layout: aligned 3×3, arbitrary-position 3×3, aligned 9×9, arbitrary-position 9×9, random 9, random 81. Arbitrary-position regions may happen to align. Every dense proof is checked against the expected root and against a tampered leaf. Dense 7,200 assertions; sparse 400 membership/non-membership and tamper assertions plus one stale-root rejection = 7,601. These are assertions, not distinct tests of production security.

| Workload | Row binary | Pocket binary | Row ternary | Pocket ternary | Row nine-way | Pocket nine-way |
|---|---:|---:|---:|---:|---:|---:|
| Aligned 3×3 | 803.2 | 416.32 | 768 | 384 | 1792 | 768 |
| Arbitrary 3×3 | 807.04 | 664 | 977.28 | 698.88 | 1976.32 | 1267.2 |
| Aligned 9×9 | 1972.16 | 416 | 1280 | 256 | 2560 | 512 |
| Arbitrary 9×9 | 1987.2 | 1608 | 2333.44 | 1356.8 | 4851.2 | 2252.8 |
| Random 9 | 2560 | 2542.72 | 3141.12 | 3124.48 | 6003.2 | 5957.12 |
| Random 81 | 14377.28 | 14385.28 | 17740.16 | 17718.4 | 32977.92 | 32947.2 |

Mean raw sibling-hash bytes, excluding indices, payload, signatures and serialization. Aligned 9×9 ternary raw proof bytes fall 80% under pocket ordering. Random workloads show practically no ordering benefit; binary is better for those workloads. Geometry and branching are separate choices. Two ternary levels can encode one nine-pocket subdivision, but this does not establish a universally optimal tree.

Sparse depth 18: 9^18 = 150094635296999121 logical addresses; 1,000 occupied; 15,550 materialized nodes; 19 reusable empty commitments; 497,600 bytes of raw materialized hashes (not actual process memory); 743.36/746.56 mean raw membership/non-membership proof hash bytes vs 4,608 full sibling-hash bytes. One stale proof rejected against a new trusted root.

Limitations: educational custom Merkle encoding; trusted roots and public synthetic data; sparse proof verifier lacks comprehensive hostile-input validation (including explicit address bounds); no full wire-size, latency, memory, side-channel, confidentiality, key management, signatures, authorization or distributed consensus evaluation. No production security claim. Do not expose the archived verifier to untrusted input. The experiment code is unchanged for evidence preservation.

## Proposed architecture

Logical object fields: identity, address, representation, commitment, authority reference, provenance reference, version, protected key reference, relations. Representations: empty, procedural generator plus residual, materialized, sealed, or sharded. Separate externally visible UNDISCLOSED from EMPTY to avoid disclosing existence to unauthorized subjects. A digest verifies reconstruction but does not recreate arbitrary missing data. Procedural generation, erasure coding and authenticated replay are separate recovery mechanisms.

Four obligations: U(F(X)) = X; U(Tp(F(X))) = T(X); authenticated reconstruction agrees with trusted commitment; unauthorized subjects receive DENY. Use bounded, typed operations and canonical encodings with domain separation. Separate state, authority and append-only history roots in a signed checkpoint, bound to namespace, sequence, policy epoch, algorithm suite and predecessor. A signed checkpoint is not consensus or independent proof of correct behavior; freshness needs an independently trusted anchor. Commitments do not guarantee confidentiality.

Keyhole modes: verify, observe, unfold, transform. Capability must bind subject, resource, operation, epoch, expected version, expiry, delegation bounds and replay protection. Revocation cannot retract disclosed plaintext. Vibe intent verification and mandatory policy verification remain separate, with explicit approval of the exact effect. Altermath may propose a transformation; no execution until authority and state preconditions pass. PhiVital369 may observe permitted health metadata but may not rewrite state automatically.

Cryptographic boundary: use maintained implementations of [FIPS 203 ML-KEM](https://csrc.nist.gov/pubs/fips/203/final) and [FIPS 204 ML-DSA](https://csrc.nist.gov/pubs/fips/204/final), established KDF and AEAD, authenticated recipient keys and [SP 800-227](https://csrc.nist.gov/pubs/sp/800/227/final) guidance. ML-KEM establishes secret material, not bulk encryption. Protect seeds as private keys; standardized reconstruction is not arbitrary compression. Preserve parameters and secret distributions; no homegrown crypto, no production keys. ML-KEM ring Z_3329[X]/(X^256+1); rank 3 uses 3×256 coefficients, not 729. A typed coordinate representation must preserve exact arithmetic. Test public polynomial arithmetic against an independent oracle; no claim of faster or safer crypto. D4 rotations/reflections alone do not create secrecy. Assess metadata, timing, memory and access-pattern leakage independently. Later isolated research may evaluate zero knowledge, secret sharing, erasure coding and homomorphic encryption; none is implemented here.

## E2 proposal — authenticated state transitions (NOT APPROVED)

1. Pin E1, freeze threat model and canonical encoding; use synthetic data only.
2. Introduce bounded path and typed state schemas; reject malformed or oversized inputs, duplicate keys and out-of-range indices.
3. Define state/authority/history commitments and a trusted checkpoint anchor.
4. Model synthetic Keyhole capabilities, subject/resource/action constraints and epoch expiry; deny by default.
5. Bind intent and approval to exact transition and previous checkpoint; reject stale versions, replay and cross-pocket access.
6. Use atomic journal/commit simulation; inject interruption at each persistence boundary and verify recovery and no duplicated effect.
7. Build an independent Rust verifier of the canonical format, not a transliteration of the Python test; compare against fixed fixtures and independently generated negative cases.
8. Measure total serialized bytes, timings and memory with comparable controls, multiple seeds, held-out workloads and all regressions retained.
9. Independent review before any further provider experiment or integration.

Later gates: evaluate maintained PQC providers and standard vectors; protected seed reconstruction; authenticated mesh and selective disclosure; signed transition interoperability; adversarial leakage, parser abuse, rollback and compromise testing; separately authorized integration. No installation, real credentials, live routing, host changes, existing runtime changes or production use approved by this intake.

**Ledger Above Ego. Logic Above Lies. Different minds. Shared intent. Verifiable agreement.**
