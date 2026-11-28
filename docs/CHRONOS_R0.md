# Operation Chronos R0 — finite causal-time audit

Status: SIMULATED / authority NONE. Additive, offline Node.js experiment.

## Source custody
- PhiChronos [logical time contract](https://github.com/MichaelWave369/PhiChronos/blob/416f705816cabe9521bca736cbe483e10b4e4c2a/research/relational-universe-20261124/README.md) (merged PR #9).
- Altermath [Causal Pocket Machine R1](CAUSAL_POCKET_MACHINE_R1.md) and [PhiOrbit O4](PHIORBIT_O4.md).
- PhiKernel clock skins and ChronoLattice are prospective consumers, not dependencies.

R0 separates physical elapsed time, causal partial order and local computational progress. No timestamp is invented. The input is a closed synthetic batch of event ID, actor, positive contiguous local tick and dependency IDs. Local predecessor edges are inferred solely from the declared actor/tick contract and reported separately. Missing context, conflicting duplicates, gaps and cycles refuse. Identical duplicates collapse; unordered delivery yields the same canonical receipt. Lexical topological order is a replay choice, not a universal timeline. Actor-ordered vector clocks represent happens-before only within this complete modeled DAG. The digest is unkeyed integrity metadata, not authentication. No authority is granted.

The causal belt adapter observes its existing deterministic compiler order, adds per-pocket local predecessor edges, and exposes those additions. This does not retrospectively establish a dependency in the original belt graph. No gear execution, fuel, grants, or existing receipt format changes.

## Reproduce
Node 20+:
```sh
node --test tests/chronos-r0.test.mjs
npm run check
```
The nine-event fixture has two independent chains after the first root event: a three-event chain and a four-event chain, joined by the final root event. There are 35 legal interleavings. Tests compare every ordered event pair against an independent reachability oracle, enumerate all legal interleavings, check refusal and duplicate invariance, and exercise the belt adapter. Noncommutative operations are a counterexample to assuming all valid replays yield identical state. This is not a general state convergence implementation.

## Next gates
R0.1: bounded checkpoint and compensation oracle, commutative vs noncommutative replay, explicit provenance/state digests and rule epoch. R1: reuse PhiOrbit matched controls, compare fixed, evenly staggered, random, golden-angle and adaptive policies with equal workload, phase resolution and resource budgets. Include activation overhead and starvation. No production integration, physical time travel, security attestation or scheduling superiority is claimed.
