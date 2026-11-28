# Chronos R1.2 — measured host overhead

R1.1's verified CI summary (run 46194698714, exact head e84141148ece91ab6b26fecb96239e0643cf8a8c) recorded completed jobs out of 6,804 offered per strategy: staggered 2,082; golden-block 1,809; adaptive Fibonacci 1,446; random 1,214; golden adjacent 677; synchronized 530. Golden-block wins/ties/losses vs staggered: 13/14/21. Zero-service leaf-condition counts: staggered 0, golden-block 0, adaptive 0, random 4, adjacent 36, synchronized 99. Source: https://github.com/MichaelWave369/Altermath/actions/runs/46194698714 . PR #56 merged into its research base rather than main; this PR carries the exact four R1.1 files into main (phase source additionally receives opt-in instrumentation).

## Measurement contract
Actual monotonic host nanoseconds for a **synthetic** QC2 simulation, not GPU or production scheduler performance. Two predeclared R1.1 stress conditions; six strategies; six measured rounds, one warmup round per strategy/mode, both profiled and unprofiled (144 measured samples, 24 warmups, 12 untimed reference runs). Inputs constructed outside timed regions. Per fixture each strategy occupies each ordinal position once across six rounds; profile/plain order alternates. No timing thresholds or claimed winner. JIT, GC, runner load and clock-call overhead remain uncontrolled; results are descriptive.

Outer elapsed time includes compilation, scheduling, execution, reference fold, metrics, hashing and instrumentation if enabled. Internal phase time includes frame-plan construction, adaptive demand scans and activation bookkeeping; selection time measures candidate scans including unsuccessful searches; execution time measures executeCube only. Other costs are not attributed. Timers add overhead; the plain/profiled median difference is a noisy descriptive estimate, not a calibrated correction. Median and extrema are retained alongside all raw samples. Timing and environment never enter the deterministic digest; every measured run must match its untimed reference digest. No selection or holdout claim. No actual GPU activity, agent concurrency, authority or production integration.

Run:
```sh
node --test tests/chronos-host-bench.test.mjs
node scripts/chronos-host-bench.mjs > chronos-host-results.json
npm run check
```
Unit tests verify instrumentation equivalence and measurement structure, not speed. A dedicated workflow step runs the full benchmark and uploads raw JSON; inspect actual completed artifacts before discussing measured results. Future work: independently frozen holdout conditions, separate optimized scheduling kernel, cost-normalized comparison and nested-clock adapters only after further evidence.
