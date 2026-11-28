# Chronos R1.3 — frozen workload-conditioned rhythm selection

SIMULATED / authority NONE. R1.2 host measurement (https://github.com/MichaelWave369/Altermath/actions/runs/46198747487) showed adaptive Fibonacci completed 26 vs staggered 24 on concentrated seed 123, but 29 vs 68 on minority burst seed 789. Host runtime also varied with work completed. These are two descriptive scenarios, not speedup certification.

R1.3 tests a deliberately simple offline selector. Train on seeds 123/789/246/864, evaluate on disjoint seeds 147/258/951. Known workload labels hot-leaf/minority-burst, quotas 15/20, caps 4/6, static offset zero. Six existing R1.1 variants, same jobs, budgets and activation tax. Training 192 runs (32 contexts × six); holdout 216 runs (36 contexts × six), including a rotating-hot workload absent from training. The latter changes the hot leaf every 24 release ticks. These are authored workload families, not real data or genuinely blinded external trials.

Select a policy per declared workload/quota/cap before any evaluation run; only promote a non-staggered policy with strictly higher aggregate training completion and no larger aggregate zero-service count. Ties use fixed candidate order after completion and zero-service sorting. Unknown labels/quotas/caps fall back to staggered. Also freeze one global fixed policy by the same rule. No job trace, seed or evaluation outcomes enter selection. Train and holdout partitions are explicit, not secret; no hyperparameter search or post-hoc selection. Caller-declared workload labels are not inferred, authenticated or verified. Hash is unkeyed integrity metadata. This is not an online controller.

Compare selected policy against staggered, the fixed training policy, and a retrospective per-condition max-completion oracle (not deployable). Keep every row, signed delta, regret, wins/ties/losses and zero-service counts; report known and shifted groups separately. Training fairness constraint does not guarantee holdout fairness. No measured overhead for selector, wall-clock savings, GPU use or live integration claim. Next rung should freeze new traces and test causal online features or prefix observations only after this baseline is inspected.

Reproduce:
```sh
node --test tests/chronos-selector.test.mjs
node scripts/chronos-selector-study.mjs > chronos-selector-results.json
```
CI prints summary and archives complete JSON. No timing threshold or success requirement for beating staggered; negative results remain valid.
