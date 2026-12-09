# NEX-237 — gameplay remediation before WR-EXP-001

This PR is independent of the onboarding experiment branch. It changes common game behavior only; no analytics, variant assignment, deployment or infrastructure changes. The findings are from QA-01 and QA-02 at abe6cbc8, with Mac QA-05 REFUTED for launch.

## Defect mapping and design choices

| Finding | Proposed correction | Validation |
|---|---|---|
| QA-01 high: first decision misses useful bind window | All manual players get a bounded 45-second day-zero planning interval, ending on first timely bind or timeout. Preserve the 30-game-day wait, storm seed, and subsequent 1.5s/day clock. | Mobile test waits 26s, scans, binds, and checks nonzero coverage. Repeat full 12-session novice protocol on corrected head. |
| QA-01 mobile scan overlay / dropped tool taps / HUD overlap | Scan panel in normal layout, dedicated bind-this-area action, keyed tool buttons, minimum 44px target, HUD and telemetry own grid rows. | 412x915 smoke checks hit testing; real-device touch verification still required. |
| QA-01 missing immediate feedback | Separate timely pending, active, too late and expired exposure; map labels and report use shared lifecycle. | Unit tests and browser report. |
| QA-02 F1 voided duplicate bind still pays claims | Reject duplicate existing-policy binds without altering policy. A new frozen bind is voided and fined, with no coverage. Shared inForce predicate controls claims, premium and ledger. | Rebind, invalid new bind and late bind regression tests. |
| QA-02 F2 economically mismatched window | Compare annual written premium ($800 per active modeled insured home, once) to modeled single-event loss; claim incidence is provisionally 5% of homes in flooded insured areas, rounded to whole homes, at least one per flooded insured area. Preserve mean loss severity and mitigation credit. | Fixture test, real-pack sensitivity and balance review. |
| QA-02 F3/F4 inaccurate difficulty and shield copy | Inclusive bind-window count; last useful day LA 10, SF 30, Pajaro 15; moratoria retain authored historical scenario timing; SF shield described as context only. | Unit tests; copy review. |
| QA-02 F5 whole-area book overshoot / medal | Show selected target and actual book share; mark Ninth Street unavailable if outside book. | Seeded share regression. |
| QA-02 F6/F9 mitigation hides uninsured exposure / mixed units | Count all uninsured flooded homes including mitigated, explicitly distinguish homes and areas; retain legacy fairPlan API field for compatibility only (uncovered flooded areas, not actual referrals). | Regression test. |
| QA-02 F7/F8 pickup cancels immediately / fines nonexistent policy | Schedule nonrenewal after 75 game-days; only active in-book policies can be requested; shield rejects eligible requests. | Regression test. |
| QA-02 F10 seed and timing | Preserve daily seed in engine and pin it in regression fixtures; future DOE analysis must stratify by track and scenario_seed. | Deterministic fixture; DOE analysis remains in PR #1. |

## Model caveats and launch gates

The $800 and 5% values are illustrative game-balance assumptions, not a calibrated insurance tariff or claim-incidence estimate. Annual written premium less event claims is a scenario-level book result, not accounting profit; no full annual event distribution, capital, expenses, taxes or reinsurance modeled. Model choice needs product/economics review. Underwriting is a coverage-versus-risk trade-off, not guaranteed profitability: claim severity and location still matter. The existing leaderboard's coverage metric and historical weather physics remain unchanged. Legal labels are simplified game mechanics, not legal guidance. No real moratorium/shield dates were changed.

Run engine unit tests and isolated mobile Playwright smoke via CI. Mac must review the exact head and the swarm must rerun its original protocol on the corrected game. Confirm no regression in bot training, seed, report, actual share, coverage and scoring. No launch or merge authorization follows from this PR. Once independently accepted, rebase/reconcile instrumentation PR #1 onto the corrected game and address its separate QA/governance/privacy issues. Existing historical game scores are not directly comparable across this economics change; do not mix financial metrics across build versions.
