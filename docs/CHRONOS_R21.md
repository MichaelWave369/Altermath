# Chronos R2.1 — governed work and exclusive resource slots

SIMULATED / authority NONE. Builds on R2's verified clock trace and O3's nested capacity concept. Related design sources: PhiKernel constitutional time/authority separation; ABL causal belt scoped grants. No native adapter or production authorization.

## Contract
A verified R2 clock trace supplies pulse eligibility only. An independent declarative grant binds an exact domain, operation, inclusive start/exclusive end root tick, lifetime call and unit budget. No wildcard, delegation, renewal or transfer. Requests specify one grant, exact operation, local domain, root tick, unique root resource slot IDs and earlier dependencies. Slot count is cost. A slot is exclusive across the whole hierarchy at one root tick; it can be reused at the next tick. This is a one-dimensional abstract allocation, inspired by non-overlapping tile placement, not an L-tile packing algorithm or physical GPU model.

Requests canonically sort by tick and lexical ID; dependencies must precede the request in this order. This is an explicit serialization policy, not a claim of universal causal order. No retry or online admission. A request requires active local pulse, grant existence, exact scope, valid window, admitted prerequisites, remaining grant calls and units, root lifetime fuel, all ancestor per-tick caps and no occupied slot. All checks precede mutation. Refusals charge zero, preserve the same state digest, and can block dependent requests. Successful admission consumes one grant call, cost units of grant and root lifetime fuel, and cost from every ancestor per-tick cap. Ancestor counters constrain the same resource; do not sum them as physical work. Per-tick occupancy and caps reset only at a new root tick, not between siblings. No actual operation executes.

Canonical receipt chain binds the clock digest and input, before/after accounting state, decision, pulse and charge. Verify by complete recomputation. Hashes are unkeyed integrity metadata, not signatures, durable receipts or proof of real permission. Full input bounds: up to 128 grants, 512 requests, 32 dependencies per request, slot IDs within root cap, 32768 lifetime units. No external side effects. Work eligibility is simulated and never grants real authority.

## Reproduce
```sh
node --test tests/chronos-work.test.mjs
npm run check
```
Six cases: clock versus scope, nonoverlap and ancestor cap, finite independent budgets, refusal propagation, independent conservation fold and malformed input. Next R2.2: typed cross-clock evidence carriage with exact source/destination grants, provenance and revocation refusal. Separate proposed spatial tile-packing experiment from clock/authority semantics; compare conventional placement controls before claiming advantage.
