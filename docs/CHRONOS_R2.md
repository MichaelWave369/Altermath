# Operation Chronos R2 — recursive pocket clocks

SIMULATED / authority NONE. R1.4 verified study (https://github.com/MichaelWave369/Altermath/actions/runs/46206503817) selected 1879 vs staggered 1881 of 5600 offered, zero wins/35 ties/one loss, zero complete starvation for both; all 12 shifted conditions unknown. Retain the negative result and stop phase tuning at this milestone.

R2 is an additive clock evidence layer, not another scheduler. Reuses PhiOrbit O3 domain validation and its unlimited periodic convention, and Chronos R0 causal audit. Inspired by PhiKernel's TIME != AUTHORITY / TICK RATE != AUTHORITY and clock skins; not a native PhiKernel adapter or compatibility claim. No execution, real resource permission, messages, clock synchronization or persistent state.

## Three counters
Root tick is the external logical simulation index. A domain gets an opportunity iff its direct parent emitted a pulse that tick (root always gets an opportunity). Its zero-based opportunity counter increments even when a lease is exhausted. Periodic mode emits only at opportunity modulo period == phase; signal mode emits only on an explicit request at a valid opportunity. Every emitted pulse consumes one local lifetime tick lease; pulse numbers start at one and are contiguous. Zero remaining blocks the domain and hence future descendant opportunities, without affecting sibling clocks. Signals are finite declarative input, not queued/retried. A signal without a parent pulse or remaining lease receives explicit refusal. No automatic refill. Domain cap is retained as O3 metadata only; no work budget is consumed or granted by R2.

For unlimited periodic clocks, first(child) = first(parent) + phase(child)*interval(parent), interval(child) = interval(parent)*period(child). Compare independent closed-form BigInt projection, O3 clockTrace and R2 simulation. Finite leases and signals use the event-driven implementation. Root period 1 phase 0; 1–32 domains, <=512 root ticks, <=512 local lease, <=4096 signal requests. Hash covers the canonical trace; full recomputation verifies it. Hash is unkeyed, not authentication.

A pulse DAG adapter produces R0 events with local emitted-pulse sequence and explicit parent-pulse dependency. Coincident sibling pulses are not automatically ordered; clock provenance is not job causality or transfer authorization. R0 audit limited to 1–128 emitted pulses. Larger clock traces still simulate and verify but refuse DAG audit. No production integrations or physical time claims.

## Reproduce
Node 20+:
```sh
node --test tests/chronos-pocket-clocks.test.mjs
npm run check
```
Six test cases: O3 and closed-form parity, lease exhaustion, signals/refusals, root stop, parent/sibling vector relations and tampering/bounds. Next R2.1: independent explicit work grants and parent/child resource accounting; then typed cross-clock carriage with separate consent and provenance evidence, not automatic authority.
