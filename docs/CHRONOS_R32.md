# Chronos R3.2 — separate lifecycle, lineage and preference

SIMULATED / authority NONE / production HELD. R3.1 native witness run 46218295373 passed all five checks; dependent replacement explicitly refused. Original R3 RENEW and native PhiMemory9 unchanged. This is an alternative synthetic vocabulary and a source-pinned compatibility witness, not a production adapter.

| Operation | Dependency | Lifecycle / preference |
| --- | --- | --- |
| ENTER | none | active, preferred |
| REINTERPRET | existing active preferred target | target stays active but loses preference; new dependent interpretation active/preferred |
| CORRECT | no dependency on target in declared memory graph | target superseded, dependent closure held; new separate root active/preferred; noncausal replaces reference |
| RETIRE | target and its dependency closure | target retired, descendants held |
| WITHDRAW | declared carriage revocation / dependency closure | withdrawn, no preference |

All mutations require distinct admitted work receipt with exact operation/domain; creation needs prior admitted same-domain reception, unused packet and valid grants. R3.2 action IDs are new record IDs except retirement. Strict earlier target, matching types, canonical root tick/ID order. Revocations applied before actions each tick; never downgrade WITHDRAWN. No auto-fallback to a previous preferred record. Preference is advisory, not consent, exclusivity across unrelated roots, or a truth judgment. Correction uses a fresh packet and creates no dependency edge to the old memory; this is only structural independence in the declared memory graph, not proof of independent sources, absence of shared upstream work dependencies, or truth. Replacement relation retained separately and never propagates withdrawal. The model accepts only a single target and does not support multi-parent or multi-source independence checks.

Five authored scenarios compared against actual pinned PhiMemory9 d897308cb0af166bda9c897eac6ed03d8958577d. Native REINTERPRET maps to add_gene with parent; no repair of parent. Preference is external, not a native state or expression permission. Native correction uses a distinct root with no parent, retire and revoke use existing repair API. Native held maps both HELD and WITHDRAWN; not deletion. Native consent tested separately. Reopen disposable databases to check state and lineage. Native evidence only tests these specific scenarios; not full lifecycle interoperability, import permission, persistent preference, real source independence or actual memory transfer. Native work timestamps are independent of Chronos logical ticks. Raw upstream declared values remain; historical metadata is not present recall permission. Hashes unkeyed; verification by full replay.

Run node --test tests/chronos-lifecycle.test.mjs, then node scripts/chronos-r32-study.mjs > chronos-r32-fixture.json. With the pinned adjacent checkout, PYTHONPATH=../PhiMemory9/src python scripts/chronos-r32-native.py chronos-r32-fixture.json. CI exports both reports. Six JS tests and five native scenarios planned. Next: R4 read-only ChronoLattice temporal evidence reconstruction; no live memory integration.
