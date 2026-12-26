# ΦLOGOS369 R09 — Geometric Logic Laboratory
Date: 2026-12-26 · Candidate, read-only public synthetic evidence viewer

## Scope freeze
User-approved continuation of E0 R09 (“Infinite Home visual surface / read-only trace rendering”) from merged R08 PR #75, main commit `1b243fdcb9f105460f3ccd969f3b78ae29a408e0`. Standalone offline HTML, not an installed Infinite Home/Vessie component. No new authority, native execution, live memory access, service activation, dependencies, imports, storage, network or runtime mutation. Existing files untouched. The Vite public asset is a candidate for the existing Pages deployment after owner merge and successful deployment; no deployment performed in this rung.

## Requirements and evidence
| ID | Requirement | Evidence / disposition |
|---|---|---|
| R09-01 | Exact pinned R08 input | deterministic builder and embedded byte equality; SHA-256 verified before rendering; mismatch holds |
| R09-02 | Replay all four recorded frames, 81 leaf masks | selector, previous/next, single changed leaf, root mean and counts; Node DOM harness passed |
| R09-03 | Nested pocket inspection | root nine sectors, zoom to nine leaves, four-row truth table, derived complement, exact sector mean and residuals; DOM harness passed |
| R09-04 | Show recorded PEC without implying re-verification | three historical receipts, scope, source commitments; no browser verifier |
| R09-05 | Read-only native memory lineage | five records, parent pointers, fingerprints, historical final status, stages; click-to-frame replay passed |
| R09-06 | Offline, fail-closed | CSP denies connections and external sources; no storage/live API; altered pin held in harness |
| R09-07 | Responsive browser operation | optional Playwright smoke script prepared; real Chromium test BLOCKED by missing executable in current environment, visual/layout verification pending |
| R09-08 | Deterministic standalone asset; no prior source changes | generated file and check mode, additive branch only |

## Reproduction
```sh
node scripts/build-phi-logos-r09.mjs
node scripts/build-phi-logos-r09.mjs --check
node --test tests/abl-belt.test.mjs tests/phi-logos.test.mjs tests/phi-logos-abl.test.mjs tests/phi-logos-r09.test.mjs
# Optional, using an environment with Playwright + Chromium installed:
node scripts/phi-logos-r09-browser-smoke.cjs
# Or set PHI_LOGOS_CHROMIUM to a known working binary.
```
Open `site/public/phi-logos-lab.html` locally in a modern browser supporting Web Crypto on file URLs. No server is required. If Web Crypto or the pin check fails, rendering is held. The hash binds the embedded bytes to the committed pin; it is not a signature or a defense against modification of the complete HTML and pin together.

- R08 source: `experiments/phi-logos/r08/receipt.json`, SHA-256 `a7508df2299413dd63d6267cedb5cb7551224892a980778f9c885863e684399c`.
- Generated HTML SHA-256 `8d4fd885557a558c043c5949331d670213d15f9473518c1a57e6ca59af7afb9b`.
- 34 targeted Node tests passed, including six R09 tests. The harness executes the inline JS with a small simulated DOM, not a rendering engine. Playwright launch attempted; system Chromium wrapper points to absent executable. No screenshot or browser-layout claim.
- Observed root means 67/9, 202/27, 203/27, 202/27; masks at indices 71, 0, 71 change 6→9, 3→6, 9→6. Recorded R08 PEC outcomes: 3/3 established in synthetic scope; memory 5 records, 18 events, 2 blobs. These are recorded evidence, not new native verification.

## CI correction (R09)
Both initial PR workflows ran the root `node --test`; automatic discovery selected the optional `test-phi-logos-r09-browser.cjs` and failed because Playwright is not a repository dependency. Both reported 504 passed, 1 skipped, 1 failed; all six R09 automated tests passed. The manual smoke runner is renamed `phi-logos-r09-browser-smoke.cjs` with identical contents so it is no longer auto-discovered. No assertions, workflow, package or fixture changes. Locally, bare `node --test` on the available source subset passed all 34 tests, and the builder check and smoke runner syntax check passed. Full repository CI and real-browser smoke remain separate verification gates.

## Wayne / Relay handoff
Review the additive diff, reproduce deterministic build, independently run real desktop/mobile Chromium smoke including the held tamper case and inspect layout. Verify Pages path only after owner-authorized merge/deployment. Return screenshots and browser/version evidence. Integration into Infinite Home remains a separate authorized milestone; don't connect live Vessie or PhiMemory9. If review fails, leave draft unmerged; remove/revert only these additive files under owner approval. No release claim.
