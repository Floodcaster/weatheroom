# MORAMORA — design doc
*2026-12-03 · v0.2 · status: design approved for slice build*

> *mora* — delay. Doubled: the law delays your coverage 30 days while the
> water delays nothing.
>
> **"Coverage binds in 30 days. The river doesn't."**

A ~90-second mobile experience: three real California flood events as
rally stages, played against a visible legal clock. Real law is the referee,
real geography is the map, the weather front is the unknown. Built to be
played once on a phone from a link and screenshot at the end.

---

## 1. What it is (v0.2 reframe)

v0.1 was a systems game. Adversarial review killed it: "bind early" was a
dominant strategy, the front's wobble was un-actionable noise, scripted
emotional beats would smell like manipulation, and there was no resource
forcing triage.

v0.2 keeps the same laws and scenes but is built around three constraints
that turn tapping into a game:

1. **Scarcity** — a finite pod budget. You cannot cover the valley. Every
   tap is a choice about a real place.
2. **One battery, four verbs** — the tool belt draws from a single daily
   action pool; choosing *what kind of move* costs as much as *where*.
3. **A legible clock** — racing-game HUD grammar: day counter, a timeline
   ribbon with every legal deadline as a checkpoint flag, sector splits.

Primary job: **viral demo / attention hook** — a 2–3 minute experience,
one emotional arc, a shareable verdict card. Low mastery ceiling by design;
the deterministic seeded spine is built now so daily-storm and ghost
comparisons bolt on later.

## 2. The loop (one stage, ~90 seconds)

1. Open on the stage intro — a real GOES-18 satellite loop of the actual
   atmospheric river, under a START SHIFT screen (doubles as the audio
   unlock tap).
2. One line of briefing: *"45 days of water coming. 18 pods. 400 homes."*
3. Days tick (day counter runs like a lap timer). The forecast cone wobbles
   and shrinks — drawn from a seeded distribution, deterministic per seed.
4. The player spends the daily battery on the tool belt (§4).
5. The binding-moratorium perimeter sweeps in behind the cone — parcels go
   dark under the player's thumb, sector flags on the ribbon turn red.
   Any bind dropped inside it is VOID + penalty strike.
6. The event resolves (per-stage physics, §3). Water rises in deck.gl 3D —
   the breach is the spectacle. Every parcel resolves at once: covered /
   bound-too-late / mitigated / uninsured.
7. Report card — built to be screenshot (§6).

## 3. The three stages — three flood physics, one rally

| | Stage 1 · LA | Stage 2 · SF | Stage 3 · Pajaro |
|---|---|---|---|
| **Physics** | Pluvial / flash | Coastal compound | Riverine / levee breach |
| **Real event** | AR sequence Jan–Feb 2023 | King tide + surge + AR Dec 2022–Jan 2023 | Levee breach 2023-03-11, DR-4699 |
| **Race format** | Sprint | Endurance | Boss stage |
| **Stage length** | ~25 game-days | ~60 game-days | ~45 game-days |
| **The unknown** | Widest cone — AR cells barely commit | Narrowest — tide math knowable, surge timing isn't | *Where* the levee gives, not *if* |
| **Time feel** | Panic early — the window can already be closed | Deceptive calm — V-zone premiums tempt lumpy correlated exposure | Long fuse, binary wall |
| **Tool unlock** | BIND | + MITIGATE | + PICKUP |

Stage-gating doubles as tutorialization — each stage adds one verb.

**LA** teaches "the window can already be closed." Rain faster than
concrete drainage; water lands where rain falls, not where the FIRM map
says — Zone X is where the claims land.
**SF** teaches "long warning ≠ safe book." Tide curve + surge residual +
rainfall; one event hits the whole shoreline book at once.
**Pajaro** is the emotional core. Binary physics: at breach the entire
protected SFHA floods at once. The Governor's declaration drops the SB-824
shield; the town is largely uninsured — the honest ending is coverage of
demand, not revenue. *(Alternates if Pajaro proves thin: Planada, Tulare
Lake/Corcoran.)*

## 4. The tool belt — one battery, four verbs

A belt is only a belt if the tools draw from the same holster. The shared
pool is a **daily battery** (drone flight-hours / desk-hours). Every verb
costs actions from it; BIND and MITIGATE additionally consume pods.

| Tool | Verb | Real lever | Cost |
|---|---|---|---|
| **SCAN** | *Know* | Reveal parcel zone, value, bind-fuse math | 1 battery — every scan is a bind not made |
| **BIND** | *Cover* | §61.11(d) — pod lands inert, 30-day countdown ring | 1 battery + 1 pod |
| **MITIGATE** | *Soften* | Sandbag/elevation — no policy, cuts the loss, CRS credit | 1 battery + 1 pod |
| **PICKUP** | *Abandon* | §678(c) non-renewal, 75-day fuse, dead inside §675.1 shield | 1 battery — frees the pod, stains the ledger |

MITIGATE is the honest verb: when a household can't be bound (too late,
frozen, unaffordable) it's the move that isn't abandonment — "you can't
insure them, sandbag them" — scoring as partial demand-coverage.
PICKUP is the vice: its existence makes the virtue meaningful, and its
legal fuse + shield-gating is the best rule texture in the game — the
button exists, it's just dead when the law says dead.

**Critic fixes baked in (game-design-critic pass, findings F1–F3):**
SCAN is mandatory on all stages — it is the only verb that turns the
front from noise into a skill input. Bind value differentiates per parcel
(exposure weight × risk weight, both derived from real geometry + FEMA
zone fields) — scarcity without differentiated cost is cosmetic. And the
day-tick must force a decision every few seconds: battery refills daily
and unspent actions are lost — spend-or-lose pacing, not a countdown
screensaver.

## 5. The HUD — racing-game grammar

```
◂ STAGE 3 · PAJARO ▸          DAY 22/45        ⏱ 01:14
[██████████▓▓▓▓░░░░░░░░░░]     PODS 11/18
   ▲           ▲       ▲      ▲
 advisory   moratorium declare BREACH
 today      perimeter  §675.1 day 45
           closes Fri  shield
```

- **Day counter** ticks like a lap timer — the emotional metronome.
- **Timeline ribbon** renders every legal deadline as a checkpoint flag:
  moratorium close, declaration/shield attach, event day. `rules.js`
  constants become visible sector gates, not invisible math.
- **"Pit lane closed"** — the moratorium sweep goes red sector-by-sector
  on the ribbon while the map darkens under the thumb.
- **Sector splits** at stage end compare the player's pace to the
  deadlines — "you bound Ninth St day 22; the window closed day 9."

## 6. The report card

Four lines, built to be screenshot:

```
MORAMORA — Pajaro, March 2023
18 pods. 400 homes. You chose.
61% of demand covered · 840 lost to the FAIR Plan
Ninth Street: bound day 22 · in force day 52 · water day 31
Coverage binds in 30 days. The river doesn't.   [share / play again]
```

The ledger line is the Marisol mechanic done honestly: tracked households
emit sparse factual entries — dates, not prose. Bound day 22 · in force
day 52 · water day 31. The sting lands because the *player* does the
arithmetic; no scripted "6 days. SIX days."

## 7. AV spine

Real where it's free, procedural where it's responsive:

- **Video**: GOES-18 satellite loops of the actual 2023 AR events
  (NOAA/UCAR, public domain) for title + stage intros. News breach
  footage is licensed/heavy — the 3D water rise IS the footage.
- **Audio** (Web Audio API, zero asset weight): rain bed intensity tied
  to cone shrink; per-ring tick accelerating toward maturity; a dull
  thunk-squelch when the moratorium kills a drop target; all sound cuts
  for half a beat at breach, then low water rumble under the resolution.
- **Haptics**: `navigator.vibrate` when the levee goes — the phone
  physically shakes. Cheapest "oh" moment on the platform.
- **Marisol's ping is a real SMS notification sound** — your own phone's
  alert is more personal than a custom one.
- **Cinematography**: at breach the camera auto-orbits the flooding town —
  the map becomes the news-chopper shot.

## 8. The real rules → the mechanics

| Real rule | Source | Mechanic |
|---|---|---|
| NFIP coverage binds **30 days** after application+payment | 44 CFR §61.11(d) | BIND pods land inert; countdown ring activates on day 30 |
| **1-day** wait inside 13 months after a FIRM map revision | §61.11(a) | Remap windows — a district flips to fast-bind (post-slice) |
| **Instant** binding tied to a loan closing | §61.11(b) | Escrow parcels — the only instant coverage (post-slice) |
| Insurer **binding moratorium** once a storm is imminent | industry practice | Perimeter sweeps behind the cone; drop dies inside it; binding inside = VOID + strike |
| **SB 824 / §675.1**: no cancel/non-renew in disaster-adjacent ZIPs for **1 year** post-declaration (commercial added 1/1/2026, SB 547 §675.55) | CA DOI | Shield: post-declaration, PICKUP disabled on protected parcels; violating = Commissioner fine |
| **75-day** non-renewal notice | Ins. Code §678(c) | PICKUP fuse — cannot dump risk last-minute |
| FEMA zones SFHA (A/AE/AO/AR/V) vs X | FEMA FIRMs | The existing ZCTA fill layer = risk texture; premium weighting |
| FAIR Plan = insurer of last resort | CA | Uncovered homes drift to the backstop — the report-card counter |

**Penalty ledger:** binding inside moratorium → VOID + strike; non-renew
inside shield → Commissioner fine; claims drain reserves → insolvency =
game over; binds maturing after the water → "in force: too late" + an
adverse-selection hit.

**Economy (thin for the slice):** pods + battery are the real currencies.
Premium/claims/reserves stay implicit — score = % of demand covered,
penalties, and pods deployed. Full economy is post-slice.

## 9. Deterministic spine

Everything resolves from `(seed, ordered inputs)` → same outcome, provable.
The front's path is a seeded draw inside the cone; breach location is a
seeded draw over candidate crossings. Required now because daily-storm
and ghost splits depend on it later — retrofit would break replays.

## 10. What is deliberately OUT of the slice

Advisory schedule & cone-distribution narrowing, full economy
(premiums/reserves/reinsurance),
remap windows, escrow instant-binds, leaderboard/daily-seed rotation,
multi-day "week of shifts" meta, parcel-grain geometry (slice is
ZCTA-grain), account/persistence beyond a single session.

## 11. Data requirements (maps to estate gap analysis)

Live check against `s3://swarm-floodrsct-data`, 2026-12-03:

**In repo now:** three PMTiles scene packs + GeoJSON (ZCTA grain FEMA
zone coverage + TIGER boundaries) — `public/packs/scene-{sf,la,pajaro}-v1`,
archived at `processed/weatheroom-packs/v1/` with sha256-pinned manifests.

**Already in catalog — reuse:** NFIP claims incl. dr4699, disaster
declarations, ZCTA adjacency (moratorium perimeters), USACE levees and
NSI v2 (need CA AOI reruns), DEM/3DEP, NLCD, NHDPlus, MRMS/HRRR/SLOSH/
tides, SMAP, MTBS, 311, sewersheds, JRC/S1F11 observed extents.

**Filed on NEX-49** (comment `e2fe777b`, requester NEX-174): NFHL CA,
NLD, NSI, NOAA tides, FEMA community-status (FIRM dates), Overture
buildings, NFIP policies-in-force (needs paged-API adapter). Each maps to
a `sources/<juris>/<source>/source.toml` under the etl() contract v0.1.

**Slice needs:** pod budget + event timeline per stage (authored constants);
nothing fetched. Parcel grain and live perimeters arrive with the etl lane.

## 12. Platform

Client-only Svelte PWA on MapLibre GL + PMTiles + deck.gl
(`MapboxOverlay` interleaved). Game state in IndexedDB. Deploys to
weatheroom.app on Cloudflare Pages. No auth, no backend — rides
`mvp1-mobile`'s proven client lane.

## 13. Open questions

- Pod budget tuning per stage (18/400 for Pajaro is a guess — tune on feel)
- Real-time pacing: game-day ≈ 2s? Should Act III slow down for dread?
- Water model per stage for the slice: cell-fill by ZCTA coverage, or
  imported depth grid? (Cell-fill is honest at ZCTA grain)
- Whether SCAN earns its slot in a 90-second game or lands in stage 2
- Whether the daily seed ships in the slice (cheap: seed = date hash)

## Truth-pack status

Verified: Pajaro breach facts (AP/LAT/CBS, 2023-03-11); OpenFEMA
`FimaNfipPolicies` endpoint + fields; 44 CFR §61.11 wait rules; SB 824 /
§675.1 / §675.55 / §678(c); DR-4699 in our catalog; GOES loops public
domain (NOAA/UCAR); `navigator.vibrate` support on target browsers.
UNVERIFIED / to fill: NLD entry specifics for the Pajaro levee segment;
Pajaro NFIP take-up rate; LA/SF SFHA coverage stats; RL dataset grain;
MSC map-date API surface; FAIR Plan ZIP granularity.
