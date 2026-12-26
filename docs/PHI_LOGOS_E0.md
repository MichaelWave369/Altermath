# Operation ΦLOGOS369 — E0 candidate (R00–R05)

**Status:** bounded local candidate; exact finite Boolean computation. **Authority:** NONE. No production integration, deployment, or new mathematical/physical claim.

## Controlling scope / freeze receipt

Authority: Michael Wave's acceptance of the ΦLOGOS369 discussion and its proposed R00–R09 ladder. This file freezes the first milestone R00–R05 only, as a faithful operational transcription. No separately versioned signed spec was supplied. Base repository reference inspected: Altermath commit `9506ff78dec6e14b5006039b87cc34aba33d0bc9`. Preserve ABL R0, Causal Belt R1, research labs, package manifest and existing code unchanged. Only add the files in this candidate. No dependencies, network, secrets, model calls, execution permission or external events.

Inputs use row order 00,01,10,11, mask 0–15 (most significant bit is row 00). NPN operations are input swap, input negations in the transformed coordinates, and output negation. The geometric distance is Hamming distance, not a Euclidean metric on a displayed 16-gon. The inversion relation in the 3×3 arrangement is pair-local, not rotation of the square. Eight outside cells encode base masks 0–7 and their bitwise complements; center index 4 is reserved context with no executable mask. Two-input composition uses f(g(a,b),h(a,b)); this is not enumeration of arbitrary multi-input circuits.

The mean Keyhole stores the exact numerator (ones count; denominator 4). A row Keyhole reads selected ordered truth-table entries; the family Keyhole exposes an NPN canonical mask. Conditional identity entropy uses a uniform prior over the sixteen functions; logarithms are floating-point approximations. Full tables remain available; no compression is measured. Undefined and invalid inputs throw, not confer permission. The reversible gate retains a,b,c via (a,b,c XOR (a AND b)); ordinary AND is not reversible.

## Requirement-to-build register

| ID | Requirement | Target | Verification | Status |
|---|---|---|---|---|
| R00 | Canonical complete alphabet | src/phi-logos.mjs | 64 row evaluations and signatures | Implemented; local checks passed |
| R01 | Complement, Hamming distance, NPN symmetry | same | 120 pairs, 256 transformations, four orbit sizes | Implemented; local checks passed |
| R02 | Lossless nine-pocket codec | same | All 16 round trips, center refused | Implemented; local checks passed |
| R03 | Compositional two-input gears | same | 4096 triples, 16384 row results versus array oracle | Implemented; local checks passed |
| R04 | Keyhole partition census | same | All 15 nonempty row subsets; mean, full, family census | Implemented; local checks passed |
| R05 | Exact reversible gate | same | All 8 Toffoli inputs, inverse/bijection | Implemented; local checks passed |
| R06 | ABL adapter | not started | Typed/budget/refusal tests | Deferred |
| R07 | PhiEquivalence adapter | not started | Replayable certificates | Deferred |
| R08 | PhiInfinitum/PhiMemory9 fixture | not started | Reconstruction/lineage | Deferred |
| R09 | Infinite Home visual surface | not started | Read-only trace rendering | Deferred |

All six in-scope requirements have automated checks in `tests/phi-logos.test.mjs`. Oracle is a separately written array-based implementation within the same development session; not an independent proving-ground review.

## Reproduce

Node 20+ (local checks used Node v24.24.0):

```sh
node --check src/phi-logos.mjs
node --check scripts/phi-logos-demo.mjs
node --test tests/phi-logos.test.mjs
node scripts/phi-logos-demo.mjs
```

Expected: seven passing test groups, zero failures. Distance histogram for d=1..4: 32,48,32,8. NPN orbit sizes: 2,8,4,2. Mean Keyhole cells: 1,4,6,4,1; 27 unordered collisions; conditional identity entropy ~1.9693609377704335 bits. Full Keyhole: no collision. Toffoli: eight unique outputs. Demo rerun is byte-identical on the local environment.

## Forge implementation / handoff receipt

No package changes. New files only: source, test, demo, this document. Candidate check output: 7/7 passed, no failures; syntax checks and deterministic demo comparison succeeded. The full repository regression suite was **not** run: only the isolated candidate files were local. A first local pass was followed by stricter malformed-input validation and a successful rerun. No abandoned external operations or dependencies.

SHA-256 of final files (LF bytes):
- src/phi-logos.mjs: 154738cd667058627229ce1e509ee56309e59711ec14ac4bebacc81340489744
- tests/phi-logos.test.mjs: 782b997c8ab9e969e6f0f09f646fe1a4bfa9575709c4d471551efa7de1fc9577
- scripts/phi-logos-demo.mjs: 2519113d89a49b5f48da8346d6510d953b378a881056310cfd1060f17bf625b7
- demo stdout: e56999d70244d36e4a45a88b00ef168d661f4f9760a5561726609a3982c9b0bd (Node v24.24.0; last-bit log variations across platforms are possible)

Design choices: exact mean numerator instead of decimal to avoid rounding; context kept outside the pure codec; finite array oracle; no general interpreter, visual rendering, or dynamic glyph mutation yet. No approved scope deviation; R06–R09 explicitly deferred to later milestones. Computational work is exact finite synthetic research, with no mock adapters, privacy/authorization mechanism, external effect handler or production authority.

**Wayne handoff:** Level 2 non-destructive verification. Confirm base diff contains only new candidate files; independently derive truth tables, test all pair distances and NPN orbits; check full/partial observations, malformed inputs, round trips and composition; run existing repository tests and check scripts against the pinned base; verify deterministic demo and preserve any failures. Confirm no live integrations or permissions. Do not merge or release without human decision. Rollback: abandon candidate branch/PR; original main files are untouched.

Candidate prepared for independent proving-ground verification. No independent verification or release claim is made by the Forge. Final release authority remains human-owned.
