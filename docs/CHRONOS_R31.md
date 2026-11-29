# Chronos R3.1 — pinned native memory compatibility witness

SIMULATED / authority NONE / production HELD. The native Python implementation is pinned to PhiMemory9 d897308cb0af166bda9c897eac6ed03d8958577d, verified checkout in CI. No upstream changes or actual store migration. Generate two complete R3 synthetic reports (normal and withdrawn), recompute them using R3 verification, and project bounded metadata into the native witness. The Python witness checks the expected fixture contract, not independent validation of the complete R3 hash chain. No payload transfer: native meanings are explicitly invented; source metadata binds packet commitments. Python uses fresh disposable main/guard SQLite paths, fixture keys, native LivingStore v2 APIs and closes/reopens them. No live credentials or existing databases.

## Crucial incompatibility

R3 RENEW creates a dependent replacement and marks its parent superseded. At the pinned native implementation, LivingStore.repair(target, 'supersede', replacement=child) rejects a replacement in the affected ancestry closure. The witness requires this refusal, unchanged native reconstruction and unchanged guard blocks. Do not delete or flatten the lineage to make integration pass. Native independent replacement is a separate positive control, not a translation of R3 RENEW. The current full lifecycle mapping is explicitly HELD.

Native consent is independent: a gene created with provenance has no expression permission by default; separate fixture grant is needed. Native revoke then holds the ancestor and descendants in an active lineage, suppresses expression, and remains held across reopen. This is a separate native experiment, not replay of the rejected supersession. R3 WITHDRAWN corresponds only conceptually to native held (not deleted). Native expiry/consent and Chronos logical root ticks are distinct; the fixture's native consent times are chosen independently. No real consent, signed authority, deletion, or general compatibility claim.

Five named witness checks: native lineage and independent consent; atomic dependent replacement refusal; native revocation closure; restart and ancestry refusal; independent replacement/retirement control. CI publishes fixture metadata and native witness JSON. Success means known agreements and incompatibility are reproduced, not integration approval.

## Reproduce
From Altermath with an adjacent pinned PhiMemory9 checkout:
```sh
node scripts/chronos-r31-fixture.mjs > chronos-r31-fixture.json
PYTHONPATH=../PhiMemory9/src python scripts/chronos-r31-native.py chronos-r31-fixture.json
```
Next: define a jointly reviewed lifecycle vocabulary separating dependent reinterpretation from independent correction; retain both behaviors until a native contract is explicitly chosen. ChronoLattice may consume temporal evidence in read-only fixture mode without implying memory mutation permission.
