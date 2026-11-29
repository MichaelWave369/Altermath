# Chronos R2.2 — cross-clock evidence carriage

SIMULATED / authority NONE. Builds on verified R2 clock and R2.1 work reports. Inspired by PhiKernel clock skins, carriage and contradiction, but not a native adapter. No real transport, execution, signed consent, storage or security boundary.

One declared typed packet (bounded integer or lowercase SHA-256 string) per admitted produce-evidence work receipt. The payload is caller supplied, NOT a measured or computed output; the model binds the declared value and origin receipt, source domain, root tick and local pulse in a packet digest. A packet does not imply truth or permission. No forwarding, recursive packet lineage or contradiction resolution yet.

A transfer names one packet, a different destination, independent send and receive grants and strictly increasing root ticks. The origin work must strictly precede send. Exact grants bind role, source, destination, type, inclusive start/exclusive end, finite transfer count, optional revocation root tick. Send checks source pulse and send grant; reception checks admitted send, destination pulse, receive grant and sender revocation at receive time. Sender grant expiry after valid send does not retroactively cancel transit; explicit revocation does. Revocation is a predeclared simulation input, not a live mechanism. Each successful stage consumes one corresponding grant count; a refused receive does not refund an admitted send. Duplicate packet/destination sends refuse after first admitted send, even if delivery fails; no retry or queue. Different destinations require separately scoped grants. Same-tick send and receive are deliberately disallowed.

Canonical event order root tick then transfer ID. Same root tick is not proof of causality. Receipt chain binds origin receipt and packet digest, stage, local pulse, decision, grant, prior hash, before/after accounting state and admitted send receipt index for reception. Refusals do not change accounting state. Recompute full work and clock evidence and carriage report for verification. Hashes are unkeyed integrity metadata, not signatures or proof of authority. Transfer budgets count packets only; no transport bytes, execution fuel or bandwidth allocation modeled. Bounds 128 packets/grants, 256 transfers, inherited clock/work bounds. No live permissions are created.

Reproduce:
```sh
node --test tests/chronos-carriage.test.mjs
npm run check
```
Six cases: origin and separate grants, clock/causal refusals, revocation in transit, replay/finite counts, canonical verification and tamper refusal. Next R2.3: independent geometric resource placement study inspired by mirrored L tiles, with ordinary first-fit and rectangular controls; keep geometry separate from authority.
