# WR-EXP-001 — onboarding DOE

Owner-approved 2026-12-07; [NEX-237](https://linear.app/nextshiftconsulting/issue/NEX-237/wr-exp-001-approved-onboarding-doe-and-amplitude-instrumentation). Dedicated [Amplitude project 928514](https://app.amplitude.com/analytics/red-cell-028359/home/project/928514). This branch does not launch the experiment.

| Arm | Mission intro | Guided first decision |
|---|---:|---:|
| A | 0 | 0 |
| B | 1 | 0 |
| C | 0 | 1 |
| D | 1 | 1 |

Uniform anonymous browser assignment via cryptographically random byte modulo 4, persisted in localStorage only after consent. This is browser-level, not account-level identity; different browsers or storage reset can re-enroll. No profile email, handle, invite code, free text, raw coordinates, or user ID. Amplitude may process ordinary network metadata; analytics is opt-in. Consent revocation stops future sends and clears local experiment identity; already transmitted records are not retroactively deleted. Bot training and watched bot runs are not human outcomes. The consent UI is common to all arms; the gameplay rules, storm seed, scoring and timer are unchanged.

## Deployment configuration

Cloudflare Pages **production build environment** only:
- VITE_WR_EXPERIMENT_ENABLED=true (leave unset or false until launch approved)
- VITE_WR_AMPLITUDE_API_KEY = ingestion API key belonging to project 928514 (client-visible by design; never use a secret/admin API key)
- VITE_WR_BUILD_ID = immutable deployed commit SHA

Do not commit environment values. No server-side credential, identity resource, billing or deployment change is needed in this PR. The production transport requires exact origin https://weatheroom.app, explicit enabled flag, build ID and key. Preview builds and ordinary local development send nothing. Transport POSTs only the explicit event envelope to the documented Amplitude HTTP V2 ingestion endpoint, with no cookies or referrer. HTTP receipt must indicate one event ingested. Exposure insert ID is stable and retried before later outcomes; other event sends are best-effort (no durable offline queue); quantify telemetry loss before interpreting outcomes. Concurrent tabs and storage reset may affect assignment/deduplication; analyze one browser ID and first eligible run.

## Event contract

All experiment events: experiment_id=wr_exp_001_onboarding_v1, variant, mission_intro, guided_first_decision, schema_version, build_id, environment=production, traffic_type=human, anonymous device_id, time, insert_id. Run events: run_id, track_id, scenario_seed, share_pct, elapsed_ms.
- wr_experiment_exposed: title actually rendered, first exposure per enrolled browser.
- wr_run_started: manual start only.
- wr_first_bind: first successful non-voided bind (in-force-before-flood separately recorded).
- wr_tutorial_completed: guided arms, first accepted bind milestone (scan optional).
- wr_run_completed: rendered report, premiums/claims/fines/net/coverage/bound/strikes from engine.
- wr_replay_started: subsequent manual run after a completed one; previous_run_id.
- wr_share_clicked: first share intent per completed run.
- wr_share_completed: clipboard succeeded, not evidence a recipient opened the link.
- wr_run_error: allowlisted category only; explicit runtime hook to be verified.

## QA

`node --test tests/onboardingExperiment.test.js` runs pure module tests without network.
`npm ci && npm run build` validates the application. The pre-existing darwin-specific Rollup devDependency may require a platform-compatible install; do not silently rewrite unrelated dependencies.
`npm run dev` then open localhost with `?wr_qa_variant=A` through D. Forced variants are local dev only, visibly marked QA, and cannot send to Amplitude. Verify mission content in B/D only; guide in C/D only; common title and normal game rules. Verify start, valid/voided bind, report, replay, clipboard, and bot run exclusion. Run all arms against the same track/seed, no timer pause.
 
Before launch: set project-specific env on an approved deployment, separately validate real receipt with controlled QA (exclude such traffic from analysis or use a separate test project), inspect event properties in Amplitude, add experiment comparison/funnel, confirm consent/no-key/preview controls, verify multi-tab behavior, choose MDE/sample size/horizon and independent reviewer. No claim of causal results from Ricky's qualitative QA.

Primary: completion within 24h among first exposed consenting browser IDs (intention-to-treat); secondary first bind within 5 min, median time to first bind, second run within 24h, share conversion. Monitor sample ratio mismatch, ingestion failures, missing/duplicate exposures, abandonment and bot contamination. Main effects B+D vs A+C; C+D vs A+B; interaction D-B-C+A (percentage points). No early winner.
