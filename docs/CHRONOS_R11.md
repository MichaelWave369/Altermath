# Chronos R1.1 — robustness under skew and constrained activation fuel

SIMULATED / authority NONE. Extends R1's existing scheduler, compiler and QC2 state fold; default R1 options are retained. No runtime integration or physical timing measurement.

Frozen stress matrix: seeds 123 and 789 (not R1's three seeds); hot-leaf mixed arrivals (four in five jobs target leaf 3) and minority-burst arrivals (one in eight targets leaf 6); quotas 10/15/20 per leaf per 60 ticks; root caps 4/6; static offsets 0/7; six variants. 288 rows, 48 matched conditions per variant. Each variant sees the same offered jobs, deadlines, explicit and inferred dependencies, ancestor caps and exact per-condition activation quota and tax. Root cap at least four covers all four leaf activations; at cap four a synchronized window leaves no execution fuel. No fallback. This is a deliberately adverse control, not evidence of real GPU contention.

New golden-block variant starts each leaf/frame at a quota-sized offset in the same quantized golden rotation. It does not guarantee disjoint windows. Static offsets rotate the quantized window sets; random uses the same seed per paired offset. Adaptive Fibonacci has no static origin: its two offset rows intentionally repeat the same reference, not independent replicates. All results are descriptive; no selection or significance claim. Two seeds and synthetic workloads do not establish generalization.

The summary preserves wins/ties/losses and signed completion/overlap deltas against the exact staggered control, worst minimum-leaf completion difference, and the count of offered leaf-condition pairs with zero completions. Every row includes per-domain metrics and trace digest. Wait times remain conditional on completed jobs. No wall-clock scheduler overhead, actual starvation guarantees or production savings are measured.

```sh
node --test tests/chronos-robust.test.mjs
node --input-type=module -e "import {studyRobust} from './src/chronos-robust.mjs'; console.log(JSON.stringify(studyRobust(),null,2))" > chronos-r11-results.json
npm run check
```
CI unit tests print the compact aggregate summary; the command exports all rows. Next: separate host-side measured overhead, independent held-out traces and quota/phase policies selected before holdout evaluation.
