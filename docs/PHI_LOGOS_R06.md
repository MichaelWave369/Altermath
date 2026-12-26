# PhiLOGOS369 R06 — ABL Logic Gear Adapter, candidate 0.1

**Scope:** deterministic offline synthetic computation; authority SIMULATED_LOCAL / NONE. Candidate, not production or independent verification.

## Controlling scope / freeze receipt

Human authority: Michael Wave approved advancing from merged E0 to R06. Controlling sources: [E0 ladder](PHI_LOGOS_E0.md), [ABL R0](ABL_BELT_R0.md), and pinned main commit `0c151a05fa2a0a501e6afa70ca0bdea22e86072d`. Their Git blob hashes are respectively `ca60684f3d3d99fe2c505528556427e9435ec44d` and `b84ab03cc29244451e0d3fc62e932d4882ace6ce`. Preserve both implementations, tests, existing docs, Causal Belt R1 and package manifest. No dependency, real service, memory write, network, private data, arbitrary code or authority grant. R07–R09 remain deferred.

Design choice: a deliberately restricted adapter using **actual** R0 parser/navigation/observation execution with separately authorized pure E0 gear evaluation. No change to R0 dispatch or existing program behavior, and no imitation of its traversal code. Reuse R0 by projecting out the new gear pairs only; full original step count is checked first. Grammar: zero or more DESCEND/ASCEND/LATERAL instructions, exactly one OBSERVE, one or more GEAR/EXECUTE pairs, then zero or more ASCEND instructions and terminal RETURN. R0 checks balanced navigation, observation, reciprocal lateral receive and ascent permissions. Adapter checks separate gear and execute grants at the actual observed address for every gear, before all pure transformations. No inherited grants, no dynamic gear registration.

This is a staged, pure transaction: R0 carries the observed value back to root before the adapter evaluates the gear chain under the recorded observation-pocket grants. There is no live action occurring at a remote location or an interleaved R0 trace of gear execution. No cross-pocket forwarding of working input between gears, repeat observations, FOLD/UNFOLD or mixing legacy gear operators. This restriction is the bounded first R06 implementation, not full ABL extension or Causal Belt integration. A later general interpreter revision would require a separate design and review.

## Fixed operators

Operands are binary strings with no separators (row order 00,01,10,11); all widths exact, leading zeros retained. NPN flags are swap, negate A, negate B, negate output, in that order. Mean output is exact ones count with implied denominator four, not a Boolean string.

| GEAR name | Packet bits | Output |
|---|---:|---|
| logos-evaluate | 6: f,a,b | 1 bit |
| logos-complement | 4: f | 4 bits |
| logos-compose | 12: f,g,h | 4 bits |
| logos-npn | 8: f,flags | 4 bits |
| logos-mean | 4: f | number 0–4 |
| logos-toffoli | 3: a,b,c | 3 bits |
| logos-pocket-encode | 4: f | 5 bits (4-bit outer index, inversion bit) |
| logos-pocket-decode | 5: index,inversion | 4 bits (center invalid) |

Full source instruction count bounded 1–128 (default 64), depth 1–12, up to 64 pockets/grant records, 64 fields per pocket, 64 links/targets per list; 16 actions per grant record, max 4096 bits per field. Data records and own enumerable data properties are snapshotted; inherited grants and accessor records are refused. Trusted in-process caller, not isolation against arbitrary hostile JavaScript proxies.

R0 navigation receipts remain unchanged; R06 gear metadata is separately hash-linked, anchored to R0's receipt head and carrying original source line numbers. These chains do not establish result correctness, authenticity, authorization by any real actor or trusted execution; metadata can reveal address, fields and operator choices. No gear result payload hash. Result is explicitly returned to the caller. Do not give real private data to this research module. Independent replay is R07.

## Requirement register

| ID | Requirement | Verification | Status |
|---|---|---|---|
| R06-A | Reuse actual pinned R0 parser, authorized navigation and observation | R0 receipt validation, lateral and local fixture tests | Implemented; local checks pass |
| R06-B | Fixed typed E0 gear family | 64 evaluations, 4096 compositions / 16384 outputs, 256 NPN, 16 complement/codecs/mean, 8 Toffoli | Implemented; local checks pass |
| R06-C | Bound full program, input width, depth and snapshots | malformed packet/shape, budget and invalid center tests | Implemented; local checks pass |
| R06-D | Separate grants, no implicit authority or cross-pocket stale input | negative controls, own-property grants, reciprocal receive | Implemented; local checks pass |
| R06-E | Deterministic metadata and immutable inputs | repeat trace, R0 chain check, no payload fields, input snapshot | Implemented; local checks pass |
| R07–R09 | Independent certificates, cross-repo fixture, visual lab | separate approval and tests | Deferred |

## Reproduce / implementation receipts

Node 20+; tested locally on v24.24.0, dependencies unchanged:

~~~sh
node --check src/phi-logos-abl.mjs
node --check scripts/phi-logos-abl-demo.mjs
node --test tests/abl-belt.test.mjs tests/phi-logos.test.mjs tests/phi-logos-abl.test.mjs
node scripts/phi-logos-abl-demo.mjs
~~~

18 baseline test groups passed before new implementation. After implementation: 28/28 groups passed (10 new, 18 unchanged); syntax checks passed; repeated demo stdout byte-identical. Demo actually computes NOR signature 1000 by composing OR(XOR,AND), then complementing; eight source instructions, observation at root/3, returns root. No timing/efficiency claims. Local checkout is a pinned subset, so full repository regression suite was not run locally. No mocks or stubs, no production/agent/visual integrations.

SHA-256 (LF bytes):
- original src/abl-belt.mjs: 3eed0a6389855d2bdf645ef6d3fd263933d19d151c6bf20c4c18a4ac0aad3a22
- original src/phi-logos.mjs: 154738cd667058627229ce1e509ee56309e59711ec14ac4bebacc81340489744
- src/phi-logos-abl.mjs: c11a39a3b6cd8fe33520543a53a15f6fbb1cae166d7d365f4a16b5131ec27f78
- tests/phi-logos-abl.test.mjs: 4834393a01b6ba90b3a5f0892c49f0e874baf67e208607e55b298061c578f131
- scripts/phi-logos-abl-demo.mjs: 091637d35b01c38d819535930296d81678043579edff55e30d4fa03a28565d4a
- demo stdout: a97ab38e55941d1b141ce1a10e786da08b83fe4766635b0b70103840f1b2af8e

## Wayne handoff

Level 2 independent non-destructive verification. Check four new files only against pinned base; rerun listed checks and full npm test/check, inspect independent array/string oracle and dispatch contract, check grant snapshot against inherited/accessor data and malformed program, confirm no effects or new permissions. Preserve failing cases and do not silently expand the grammar. No independent verification yet. Rollback: abandon candidate branch/PR; original main remains untouched. Creator retains release authority.

Candidate prepared for independent proving-ground verification. No independent verification or release claim is made by the Forge.
