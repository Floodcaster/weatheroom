# Breadcrumbs

Dated snapshots of work in progress, so a session that is interrupted, compacted or
restarted can pick up where it stopped. They are a recovery aid, not a record of
decisions: decisions live on the NEX issue (NEX-174 for this project), the design in
`docs/DESIGN.md`, rules in `src/rules.js`.

- `YYYYMMDD-HHMMZ.md`: one snapshot (UTC). What changed since the last one, the current
  task and its exact next step, open decisions with links, and where any state outside the
  repo lives. Snapshots are written about every 30 minutes while a session is working
  (`scripts/breadcrumb.sh`, fired by a session-only loop at :13 and :43).
- `plans/`: a copy of each active plan, refreshed with every snapshot. The canonical plan
  is `docs/DESIGN.md`. The copy is here so the latest text survives even if it was not yet
  committed there.

Rules: no absolute local paths (write `$HOME/<path>` or a host name), no secrets, no AI
attribution (P-04). Convention lifted from `NextShiftConsulting/xsim` PR #14.

## Active plans

| Plan | Issue | Lane |
| --- | --- | --- |
| `docs/DESIGN.md` | NEX-174 (data requests) | weatheroom / Rudy session |
