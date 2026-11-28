# Operation Chronos R1 — matched phase windows

SIMULATED / authority NONE. Uses the existing PhiOrbit O3 compiler, frozen domain/job fixtures and QC2 execution algebra. Does not replace O0–O4. Study tests the distribution of activation opportunities, not physical time, GPU load or optimality.

## Protocol

Nine frozen traces (three seeds 369/636/963 × mixed/burst/tight), 120 ticks, two 60-tick frames, four leaf domains. Every matched policy receives exactly 15 active windows per leaf per frame, identical ancestor caps, deadlines, dependencies, job cost and EDF ordering among eligible jobs. Each window costs one root fuel even if idle. Fixture root cap 6 covers all possible four simultaneous activations; code reports uncovered costs if other domains exceed capacity (no execution at that tick). No fallback outside windows. Intermediate ancestors are always available as capacity constraints; their O3 periodic alignment is not imposed. This isolates leaf phase distribution.

- Synchronized: all leaves activate at slots 0,4,...,56.
- Staggered: deterministic four-phase offsets.
- Random: seeded without-replacement slot sampling per leaf/frame.
- Golden: integer rotation 22918/60000 turns, quantized to 60 bins; discard duplicate bins until exactly 15. This is a finite rational approximation, not truly irrational timing. Frame/leaf offset changes the start.
- Adaptive Fibonacci: causal ready queue controls 1/3/5/8 tick spacing; exact remaining quota forced near frame end. This is a new budget-matched comparator inspired by O4, not the O4 controller itself.

Separate flat EDF reference executes existing O3 unrestricted policy, without activation tax or quota. It is explicitly unmatched and must not be interpreted as a phase-only comparison. No tuned parameters, holdout advantage, or physical performance claim.

Record offered/completed/expired/blocked/outstanding, per-leaf completion, max and mean successful waits, active windows, idle windows, simultaneous leaf pairs, root fuel, activation fuel and uncovered cost, final QC2 state hashes. Simultaneous pairs count coincident activation windows, not real contention. Wait excludes failed jobs; interpret alongside completion. Reference fold independently checks ordering of admitted operations but shares QC2 algebra.

## Reproduce

Node 20+:
```sh
node --test tests/chronos-phase.test.mjs
node --input-type=module -e "import {studyPhase} from './src/chronos-phase.mjs'; console.log(JSON.stringify(studyPhase(),null,2))"
npm run check
```

54 rows: 45 matched runs and nine unmatched references. Six tests cover exact quotas, causality, deadlines, caps, accounting, known overlap controls, no anticipation, reproducibility and malformed inputs. No measured result claimed until execution. Next: multi-seed phase sensitivity, alternative quotas, skewed/starvation workloads, measured scheduling overhead and independent baselines before any real runtime proposal.
