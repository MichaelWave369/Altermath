# Operation Chronos R0.1 — recovery without history rewriting

SIMULATED / authority NONE. Additive Node.js research experiment based on [R0](CHRONOS_R0.md) and the PhiChronos logical-time contract. No real store, external effect, production integration or physical time travel.

## Model
A complete observed order of up to 128 unique events has explicit source identifier, actor, contiguous local tick, dependencies and one bounded integer operation (ADD, MUL, or EXTERNAL marker). The R0 oracle validates the DAG including local predecessor edges. The observed order must obey that DAG. Each event is hash-linked to the prior receipt and binds epoch, source, operation and before/after state digests. Source labels are caller-declared, not authenticated; hashes are unkeyed and do not prove truth or persistence. This is one shared scalar, not isolated real pocket state.

A checkpoint binds an exact history head, prefix head, index and integer state. Recovery recomputes and validates the original history and checkpoint then replays the suffix. This intentionally sacrifices performance for a small reference oracle; it does not measure recovery speed or survive process loss.

Compensation produces an advisory counterfactual receipt referencing the unchanged history head. Invalidate the selected event and its transitive causal descendants, including local predecessor edges. Recompute surviving operations in their original order within explicit invalidation and replay caps. Any external marker at or after the target blocks the proposal, even if concurrent in the declared DAG, because it may have observed shared state. A prior marker is not executed or reversed. The proposal never updates the original history, executes effects, authorizes an action, or promises semantic equivalence of surviving shared-state operations. Undeclared dependencies remain a limitation; the caller must supply a complete graph. No live compensation, persistent storage, cryptographic authorization or distributed convergence is claimed.

Concurrent ADD and MUL illustrate order-dependent state even for identical causal DAGs; commutative ADD controls can agree on final state while retaining distinct observed-history digests. Replay correctness and causal order are different invariants.

## Reproduce
```sh
node --test tests/chronos-recovery.test.mjs
npm run check
```
Seven cases: all checkpoint positions, transitive invalidation, hand-derived survivor folds for every fixture target, commuting/noncommuting controls, malformed history, integrity/budget refusal and external markers. The fixture starts at 1 and performs +2, ×3, +4, +5; final 18. Removing the first addition plus its descendants retains only ×3, yielding 3. The original state and history head remain unchanged.

Next: matched phase-scheduling experiments in PhiOrbit, with conventional staggered and randomized controls; later, typed adapters to ChronoLattice/PhiMemory9 only after independent source and authority review.
