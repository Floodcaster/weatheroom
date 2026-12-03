# MORATORIUM — design doc
*2026-12-03 · working title · status: concept draft, uncommitted*

A mobile-first 3D geospatial game about the hardest problem in flood insurance:
**place coverage early enough to matter, inside a legal perimeter that keeps
moving — and never get penalized for it.**

Real law is the game engine. Real geography is the map. The moratorium isn't
the obstacle — it's the referee.

---

## 1. Pitch

You run the ops drone of a regional flood-insurance carrier over three real
California flood scenes — LA, San Francisco, and Pajaro. An atmospheric-river
forecast cone tightens over ~30–60 game-days while you fly coverage pods onto
parcels (premium income), mitigation pods (cheaper claims), and non-renewal
pickups (75-day legal fuse). Everything you do is refereed by the actual rules
of the US flood-insurance system, and most of the ways to lose are real
compliance failures, not monsters.

Score = book value + solvency + compliance rating.
Lose = insolvency, Commissioner penalties, or political-pressure overflow as
uninsured homes pile into the insurer of last resort.

## 2. Design pillars

1. **Real law as mechanics** — every rule the player interacts with is a real
   statute, regulation, or industry practice (§4). Nothing invented.
2. **Real geography, three flood physics** — pluvial, coastal-compound,
   levee-breach are three different water models and three different games.
3. **The map is not the water** — FEMA zones describe riverine/coastal risk;
   atmospheric-river flooding lands disproportionately in "safe" Zone X.
   Learning that the map can be wrong IS a lesson of the game.
4. **Verifiable outcomes** — claims, penalties, and activation windows are
   deterministic given (weather draw, placement, timing). A replay log can
   prove every score. (This is the RSCT-certificate instinct, game-shaped.)

## 3. The three scenes — three flood physics

### Scene A · LOS ANGELES — pluvial / flash
**Real event:** Jan–Feb 2023 atmospheric river sequence. Rain faster than
concrete drainage; LA River rises; Sepulveda Basin fills.
**Physics:** rainfall intensity field + drainage-capacity field. Water appears
where the rain falls, not where the FIRM map says. Short warning, scattered
parcels, fast onset — the "AR ignores the map" scene.
**Mechanic flavor:** coverage is cheap in Zone X — and that's where the claims
land. Forecast cone is wide and late.

### Scene B · SAN FRANCISCO — coastal compound
**Real event:** king tide + storm surge + AR rainfall arriving together
(Dec 2022–Jan 2023 sequence). Embarcadero, Mission Creek, Marina frontage.
**Physics:** tide curve (NOAA predictions) + surge residual + rainfall.
Correlated losses: one event hits the whole shoreline book at once.
**Mechanic flavor:** V-zone premiums are rich; the exposure is lumpy. Long
warning, big numbers, reinsurance pressure.

### Scene C · PAJARO (Monterey Co.) — riverine / levee breach
**Real event:** 2023-03-10/11, Pajaro River levee breached ~3 mi upstream of
town near Murphy Crossing — ~100 ft (widened to ~120 ft). Town of ~1,700,
mostly Latino farmworkers, underwater; ~60 rescues; whole-community
evacuation. FEMA declaration DR-4699-CA (already in our catalog).
**Physics:** river stage + a **levee integrity meter**. Binary system: at
breach, the entire protected SFHA floods at once. No gradient.
**Mechanic flavor:** the post-disaster scene. When the Governor declares the
emergency, the SB-824 shield drops: no non-renewals in affected ZIPs for a
year. The town is largely uninsured — the honest ending isn't "sold a lot of
policies," it's "what does a carrier do in a market that couldn't afford the
product."

*(Alternative Scene C candidates if Pajaro proves thin: Planada — whole-town
creek overtopping; Tulare Lake/Corcoran — lakebed re-emergence, a fourth
physics.)*

## 4. The real rules → the mechanics

| Real rule | Source | Mechanic |
|---|---|---|
| NFIP coverage binds **30 days** after application+payment | 44 CFR §61.11(d) | Coverage pods land INERT with a countdown ring; they activate on day 30 |
| **1-day** wait during the 13 months after a FIRM map revision | §61.11(a) | "Remap windows" — a district flips to fast-bind; scramble play |
| **Instant** binding when coverage is tied to a loan closing | §61.11(b) | Escrow parcels: the only instant-coverage pickups on the board |
| Insurer **binding moratorium** once a storm is imminent | industry practice | No-fly perimeter forms around the forecast cone; drop button disabled inside it |
| **SB 824 / Ins. Code §675.1**: no cancel/non-renew of residential policies in disaster-adjacent ZIPs for **1 year** post-declaration (commercial added 1/1/2026, SB 547 §675.55) | CA DOI | The shield: post-event, pickup is *disabled* on protected parcels; violating = Commissioner fine |
| **75-day** non-renewal notice | Ins. Code §678(c) | Pickups have a 75-day fuse — you cannot dump risk last-minute |
| FEMA zones: SFHA (A/AE/AO/AR/V) vs X | FEMA FIRMs | Premium pricing; mandatory-purchase zones on mortgaged parcels |
| FAIR Plan = insurer of last resort | CA | Uncovered homes drift to the backstop → political-pressure meter |

**Penalty ledger (the "don't get penalized" goal):**
- Binding inside a moratorium → policies VOID + penalty strike
- Non-renew inside the SB-824 shield → Commissioner fine (heavy)
- Non-renew inside 75 days of term → fine
- Claims correlation drains reserves → insolvency = game over
- Over-concentration in one SFHA → reinsurance capacity penalty
- Coverage placed <30 days before the flood → not in force → no claim paid,
  but an **adverse-selection score hit** (you bought risk you couldn't keep)

**Economy (single-player):** premium income per active policy-day; claims =
depth × structure value × coverage; reserves are a visible pool; reinsurance
absorbs the correlated tail up to a limit; CRS community rating improves with
mitigation pods → discount → score multiplier.

## 5. The drone

- **Coverage pod** (drop): writes a policy on a parcel. Inert 30 days. Premium
  accrues after activation.
- **Mitigation pod** (drop): elevation/sandbag — reduces claim severity at that
  parcel; raises community rating.
- **Non-renewal pickup**: legal fuse 75 days; disabled inside SB-824 shield.
- **Scan**: reveals parcel FEMA zone, BFE, structure value, occupancy class
  (residential vs commercial — legally distinct post-2026), in-force status.
- **Battery/fuel**: action budget per game-day; forces prioritization.
- **Forecast cone**: NHC-style cone of uncertainty shrinking as the event
  nears; binding-moratorium perimeter derived from it.

## 6. Win / lose / scoring

- **Score** = book value (premiums banked) − claims − penalties, × compliance
  rating multiplier (0.5–1.5).
- **Insolvency** (reserves < 0) = instant loss.
- **Political pressure** (uninsured homes → FAIR Plan + press events) is a
  second fail meter — the Pajaro lesson made legible.
- Each scene ends with a **report card**: coverage placed, activated in time,
  voided bindings, illegal pickups, solvency path, unmet-demand count.
  Deterministic replay: same seed + same inputs → same outcome.

## 7. Data requirements (maps to estate gap analysis)

The game is a forcing function for what flood-*insurance* needs beyond
weather data. Cross-checked against `s3://swarm-floodrsct-data` (live, 2026-12-03):

**Already in catalog — reuse, don't re-source:**
- FEMA flood zones (ZCTA grain), NFIP claims incl. **dr4699 = the Pajaro
  declaration itself**, disaster declarations, ZCTA adjacency (→ derivable
  moratorium perimeters)
- USACE levees (4 cities — **needs CA AOI rerun for Pajaro**)
- NSI v2 structures (3 metros — **needs CA AOI rerun**)
- DEM/3DEP, NLCD, NHDPlus, MRMS/HRRR/SLOSH/tides, SMAP soil moisture, MTBS
  burn scars, subsidence, 311 ×3, sewersheds, observed extents (JRC, S1F11)

**Genuinely new fetches:**
- `FimaNfipPolicies` (OpenFEMA, monthly, v3) — policies-in-force: coverage
  amounts, deductibles, occupancy type, **per-policy BFE**, construction
  dates. The exposure denominator our claims data lacks.
- FEMA repetitive-loss properties (public grain TBD)
- FIRM effective-date/version history via FEMA MSC/NFHL (feeds remap windows)
- CA FAIR Plan counts by ZIP (CDI publishes)
- Parcel polygons for CA counties (FDOR-parcels pipeline precedent exists —
  fetch-lane pattern; CA county assessors vary)

**Derivables (compute, don't fetch):** moratorium ZIP perimeters
(declarations × adjacency), binding-freeze footprints (cone × SFHA), forecast
cones themselves.

**Sourcing path:** filed as `fc-etl` source candidates on NEX-49 (comment
`e2fe777b`), requester [NEX-174](https://linear.app/nextshiftconsulting/issue/NEX-174).
Each maps to a `sources/<juris>/<source>/source.toml` under the etl() contract
v0.1 — NFHL/NLD/NSI/tides are adapter-reuse, `us/fema-nfip-policies` needs a
paged-API adapter. PostGIS is authority; Snowflake stays a sink.

## 8. Platform — rides the DOA project's live lane

`mvp1-mobile`'s blocked side is everything server-side (Cognito, Aurora,
discovery role). Its **proven** side is exactly what a game needs: responsive
Svelte PWA, MapLibre GL, PMTiles packs in OPFS, IndexedDB — and this game is
deliberately **client-only**: no auth, no reconciliation, no backend.

- MapLibre GL JS 3D (terrain + extruded parcels) on PMTiles scene packs —
  one pack per scene, same PackManager discipline
- Game state in IndexedDB (the journal pattern is already proven)
- Replay log = the evidence-artifact instinct: input digests + draw seed →
  reproducible report card
- If it ever graduates: leaderboard/certificate = the platform's actual
  business; the game becomes the public demo of the same machinery

## 9. MVP slice

Scene B (SF) is the smallest honest first build: compact shoreline, mature
tide data, dramatic visuals, one flood physics. Then Pajaro (the emotional
core), then LA (the hardest water model).

Walking skeleton = one playable day-cycle: forecast cone → drop pods →
30-day activation → storm resolves → claims → report card. No drone flight
yet — a planning-table view proves the loop before any 3D polish.

## 10. Open questions

- Timer density: how many game-days per scene (30-day wait needs ≥ ~45 days
  of runway to be meaningful vs the moratorium window)?
- Flood depth model per scene: simple cell-fill vs imported depth grids?
- Where does difficulty come from — forecast uncertainty only, or economy
  tuning too?
- The honest Pajaro question: can a game about selling insurance respectfully
  handle a town that couldn't afford it? (Yes — by scoring *coverage of
  demand*, not just revenue — but it's a design decision to own, not dodge.)
- Commit home for this doc + any prototype (geofoundry spike? new repo?)

## Truth-pack status

Verified: Pajaro breach facts (AP/LAT/CBS, 2023-03-11); OpenFEMA
`FimaNfipPolicies` endpoint + fields; 44 CFR §61.11 wait rules; SB 824 /
§675.1 / §675.55 / §678(c); DR-4699 in our catalog.
UNVERIFIED / to fill: NLD entry specifics for the Pajaro levee segment;
Pajaro NFIP take-up rate; LA/SF SFHA coverage stats; RL dataset grain; MSC
map-date API surface; FAIR Plan ZIP granularity.
