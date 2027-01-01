# ΦVacuum369 E0 — First Transition

Status: research candidate; no experimental replication. Original code follows the host repository license.

## Run
From repository root: `node --test research/vacuum369/model.test.mjs`
and `node --input-type=module -e "import {action} from './research/vacuum369/model.mjs'; console.log(JSON.stringify(action()))"`.

## Model
Dimensionless Euclidean action S = integral (x'²/2 + V(x)) dt, V=(1-x²)²/2. The analytic stationary path x=tanh(t) satisfies x''=2x(x²-1). Infinite interval action is 4/3; finite interval action is 2(u-u³/3), u=tanh(T). Midpoint quadrature evaluates the analytic path, not a numerical boundary-value solver. Endpoint charge is a normalized displacement, not QCD topological charge. The separate circle winding routine assumes shortest-arc interpolation and rejects antipodal edges; it cannot recover undersampled windings.

## Evidence
- https://arxiv.org/abs/2611.22092 — ATLAS preprint, reported 3.5 sigma excess relative to background model, not discovery.
- https://www.atlas.cern/Updates/Briefing/Vacuum-Tunnelling — collaboration briefing.
- https://arxiv.org/abs/2612.25277 — proposed charm discriminator; not confirmed measurement.

QCD instantons do not themselves change net baryon number. This scalar toy is not Yang-Mills, a collision generator, or evidence for a new physical theory.

## Crosswalk (README-level review only)
Altermath owns simulation; PhiLemma can check polynomial identities (not differential equations); PhiAtomic is a nuclear benchmark companion; PhiInfinitum provides exploratory geometry; PhiDissent can host independently authored claims; PaperGhost can preserve source anchors; Helioscope369 can display evidence labels. No adapters activated. AQLEN is hardware-specific and not required.

## Gates
E0: analytic checks, reversal, grid convergence, winding controls. E1: independent boundary-value solver and discretization error study. E2: separate synthetic isotropy/background stress tests, blinded seeds and false-positive reporting. E3: gauge-theory model only after specialist review. No experimental significance inferred from synthetic data. No production changes or cross-repo imports.
