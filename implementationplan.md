# NeedForMouse work breakdown

## Ground truth from the checkout

**Core contract (unchanged):** vanilla JS ES modules + `three@0.187` + Vite; `main.js` orchestrates; `road.js` supplies centerline + pooled road; `car.js` procedural coupe; `world.js` pooled scenery; `stars.js` pooled collectibles + particle burst; `audio.js` WebAudio; `glow.js` sprites; `rand.js` deterministic `hash`; `window.__NFM` debug surface.  
**Core mechanic (must not change):** car autodrives forward; mouse/pointer steers laterally; no failure.  
**`SKILL.md` constraints to honor:** metres, +Y up, +Z nose; one measured chassis; reuse `CAR` dimensions + wheel anchors; damp steering; camera uses same presented pose; share player/traffic dimensions; reduce traffic detail; test oncoming, from-behind, left/right reversal, no collisions; report simulation speed separately from render FPS.

### Current values

- Camera: `CAM_BACK=9.5`, `CAM_HEIGHT=5.0`, `LOOK_AHEAD=15`, `FOV=62`, `aspect=innerWidth/innerHeight`.
- Camera lateral blend: position `offset*0.16`, look `offset*0.1`; `camPosition.lerp(..., 1-exp(-dt*6))`, `camLook.lerp(..., 1-exp(-dt*6))`, `camera.lookAt`; no separate damped yaw.
- Steering: `u=clamp(pointer.u + keySteer, -1,1)`, `targetOffset=u*ROAD.driveHalf`, `ROAD.driveHalf=5.2`, `ROAD.halfWidth=8`, offset damp `1-exp(-dt*5.5)`, `keySteer` damp `7`, `steer` damp `9`, clamp `±0.42`, `steerTarget=clamp(-lateralVelocity*0.035, -0.42,0.42)`.
- Car feedback: `visual.rotation.z=-steer*0.22`, `visual.rotation.x=-0.012*cos(time*9)`, `visual.position.y=0.014*sin(time*11)`, front wheels `pivot.rotation.y=steer*1.05`, wheel spin `speed/CAR.tireRadius`, `CAR` length `4.4`, width `2.3`, wheelbase `2.62`, track `1.96`, tire `0.5`.
- Undercar: `shadow`, additive `underglow` color `0x2fe8ff`, opacity `0.42`; no under-car sparkle emitter; no pointer-path sparkle.
- Speed: `state.speed=21 + sin(time*0.35)*1.6` ≈ **19.4–22.6**; no speed effect from edge/traffic.
- Stars: `COUNT=14`, `SPACING=52`, `FIRST=80`, `COLLECT_RADIUS=3.2`, side `±(2.2..4.7)`, `|s-s|<2.2`, gentle `drawOffset` magnetism, `burst`, `audio.chime`; no gentle arcs; `Math.random` in burst.
- Road: infinite non-closed `roadX=24 sin(s*.013+.3)+6 sin(s*.037+1.9)+9 sin(s*.0055)`, `roadSlope` analytic, `ROAD.step=4`, `ahead=760`, `behind=40`, pooled strips/dashes; `asphalt=0x262738`, edges `0x45e6ff`, dashes `0xffe9b8`.
- World: **not dark night in this checkout**; golden-hour dusk: `Fog=0xf7a97a`, horizon `#ffb17a`, sky top `#1d245c`, `mid=#8d56c4`, ground `0x2d5c49`, dark asphalt; `style.css` `background:#141338`; but figure-ground contrast is incomplete. Scenery is hashed + `InstancedMesh` pooled; scenery rebuild uses current `s`, not only chunk-quantized inputs.
- Audio: `oscA.type='sawtooth'`, `oscB.type='triangle'`, lowpass `220`, `Q=2.2`, gain `.055`, pitch `46+speed*1.2` / `92+speed*2.4`, filter `200+speed*9`, `toggleMute`, `setPaused`. **Sawtooth source remains.**
- Controls: pointer events + clamp; smooth offset; touch `touch-action:none`, `pointerType`; **no forgiving edge zones, no `pointerleave`, no `pointercancel`, no `pointerup`, no robust tab-switch reset, no width guard.**
- UI: big `GO!`, mouse hint, `kicker`, `sub`, text hints; star icon + number `#count`; mute icon; custom cursor; **start screen is text-heavy; no restart UI.**
- Simulation: one `requestAnimationFrame` does sim + render; `dt=min(...,0.05)`; no `dt>=0`; no fixed-step accumulator; no interpolation; no `lastFrame` reset; `visibilitychange` only pauses audio.
- Road/scenery pooling: `lastBase`, `lastChunk`, reset `count`, `frustumCulled=false`, `hash`; **no traffic pool.**
- Race: `state.started`, `state.time`, `state.score`; **no `RACE_SECONDS`, no finish, no restart, no score reset for new race.**
- `window.__NFM={state,car,camera,stars,road}`; preserve and may extend.
- No test script / test runner in `package.json`; no automated tests in checkout.
- `GameDesignDocument.txt`: simplified NeedForSpeed Heat toddler game; car moves with mouse; autodrives forward; toddler steers left/right; 3D.
- `SKILL.md` says read it; procedural-car workflow is guidance, not extra scope.

---

## Requirement map

| # | Requirement in `todo.md` | Current state | Gap | Concrete change | Files |
|---|---|---|---|---|---|
| 1a | Keep car well inside frame on sharp curves; blend moderate share of car lateral offset into camera or widen framing | Partial: camera follows road; low `offset*0.16`/`offset*0.1`; `CAM_BACK=9.5`, `HEIGHT=5`, `LOOK_AHEAD=15`, `FOV=62` | Blend too low for sharp curves; car can hug/clip edge | Keep current constants; add moderate `CAM_OFFSET_SHARE` (~0.45) and `LOOK_OFFSET_SHARE` (~0.32), or modest `FOV` widen; use actual `state.offset`; preserve hero-car framing | `src/main.js`, extract `src/camera.js` |
| 1b | Instant feedback to tiny mouse movements: clear body roll, front-wheel angle, gentle glow/sparkle under car or pointer path | Partial: body roll exists; front-wheel `steer*1.05`; underglow exists; `steer` damped; small lateral movements produce `steer` | No responsive sparkle; no explicit lateral-velocity shimmer; no pure test contract | Keep roll + wheel angle; add low-rate gentle under-car sparkle / pointer-path sparkle reusing `glowTexture`, intensity tied to `|lateralVelocity|`/`steer`, capped; no full-screen noise | `src/car.js`, `src/glow.js`, `src/main.js` |
| 1c | Avoid disorienting camera whip; smoothly damp camera yaw + position | Partial: `camPosition` + `camLook` damped | No separate damped yaw; camera can derive snappy yaw from `lookAt`; no restart snap contract | Add `camYaw` smoothing, `CAM_YAW_DAMP`, damped `camLook`, `camPosition`; snap once on start/restart; update from same presented pose | `src/camera.js`, `src/main.js` |
| 2a | Figure-ground contrast; dark night/dusk less ideal; high-contrast daylight or bright golden-hour; road edges, car, collectibles separate; neon bold clean not cluttered | Partial: golden-hour dusk already; dark asphalt; neon edges; pink car; yellow stars; but road contrast not toddler-strong; `style.css` dark background | Not full daylight/golden-hour contrast; dark road + background; source is golden-hour dusk, not dark night | Use bright daylight/golden-hour palette; lighter asphalt; bold clean road edges; strong car/star separation; keep accents limited | `src/world.js`, `src/road.js`, `src/style.css`, `index.html`, `src/car.js`, `src/stars.js` |
| 2b | Failure impossible; no crash, no reset to zero, no punishing buzzers; gentle guide/cushion at road edge, not block/penalize | Satisfied no failure + no score reset; lateral clamped; no buzzer | No gentle edge cushion; car can sit at `driveHalf` edge | Add soft edge cushion near `|offset|→driveHalf`, gently guide back toward center; no score loss, no speed loss, no reset; clamp remains; restart only after finish | `src/sim.js`, `src/main.js`, `src/road.js` |
| 2c | Generous collectibles; wider pickup radii or gentle arcs across curves; bright sparkle burst + short pleasant chime | Partial: `COLLECT_RADIUS=3.2`, magnetism, burst, chime | Not wider; no gentle arcs; burst uses `Math.random`; restart reset not defined | `COLLECT_RADIUS` ~4.0; arrange stars in gentle arcs across sharp curves; keep burst + `audio.chime`; `stars.reset()`; deterministic placement where possible | `src/stars.js`, `src/audio.js`, `src/main.js` |
| 3a | Engine soft warm low-pass or gentle pitch tied to speed; easy mute | Partial: lowpass + pitch + mute; but `sawtooth` source, `Q=2.2`, gain `.055` | Sawtooth can be buzzy/grating; not "soft warm" enough | Replace `sawtooth` with sine/triangle; lower `Q`; gentle lowpass cutoff; pitch tied to speed; keep muted state; no punishing audio | `src/audio.js` |
| 3b | Mouse + trackpad/touch seamless; pointer events; smooth clamping; forgiving edge zones; no erratic jumps when hand slips off edge; cursor-leave | Partial: pointer events; clamp; smoothing; touch; `touch-action:none`; key blur reset | No edge zones; no `pointerleave`/`pointercancel`/`pointerup`; no `pointerout`; no tab-switch reset; no width guard; no `dt` reset | Add `src/input.js` pure helpers; `pointerleave`/`pointercancel` hold-last/ease-to-center; `pointerenter` restore; `blur`/`visibilitychange` clear keys + mark inactive; reset `lastFrame`/accumulator on visible; narrow/wide resize guard; keep `ROAD.driveHalf` clamp | `src/input.js`, `src/main.js`, `src/style.css` |
| 3c | Minimal icon UI; no text-heavy instructions; big icons; clear visual Play/Go; star icon + number | Partial: big `GO!`, star `#count`, mute icon; but `kicker`, hint sentence, `sub`, title text; no restart | Text-heavy start; no restart; Play/Go not icon-only | Simplify `#start`; big `#go` icon; `aria-label`; keep star + number `#count`; `#restart` icon; hide custom cursor on leave; no sentences | `index.html`, `src/style.css`, `src/main.js` |
| 4a | Decouple simulation from rendering cadence; clamp dt | Partial: single RAF; `dt=min(...,0.05)`; no lower clamp | No fixed-step accumulator; sim tied to render; no max substeps; no interpolation; no tab-switch reset | `src/sim.js`; `FIXED_DT=1/60`, `MAX_DT=0.05`, `MAX_SUBSTEPS=4`; clamp `[0,MAX_DT]`; render interpolated presented pose; `renderDt` separate | `src/sim.js`, `src/main.js`, `src/car.js`, `src/stars.js`, `src/traffic.js` |
| 4b | Road/scenery chunk updates deterministic + pooled; avoid mid-drive stutters | Partial: `hash`, `lastBase`, `lastChunk`, pools, `frustumCulled=false` | Scenery uses current `s`; not purely chunk-quantized; not tested; stars random; no restart reset | Rebuild only at chunk boundary using `chunkS`, `hash(seed)`, fixed order; no `Math.random`; bound pools; deterministic traffic; `reset()`; `road.update(0)`, `world.update(0,0)` on restart | `src/road.js`, `src/world.js`, `src/stars.js`, `src/traffic.js`, `tests/` |
| 4c | Test edge cases early: very narrow/wide windows, cursor leaves window, tab switching | Partial: `resize`, `blur`, `visibilitychange`, `touch-action`; audio pause | No explicit tests; no pointer leave; no `dt` spike reset; no aspect guard | Manual + automated edge tests; `resize` guard `width>0`, aspect clamp; `renderer.setSize`; `renderer.setPixelRatio`; `lastFrame=now`; `accumulator=0`; keys clear; no `NaN`; no failure | `src/main.js`, `src/input.js`, `src/sim.js`, `tests/` |
| 5 | Map more sprint-like + circuit-style movements | Gap: infinite gentle sinusoidal road; speed ~21; no sharper curves; no closed loop | No sharper sprint; no circuit; sharp curves stress camera | Closed `CIRCUIT_LENGTH` loop; sharper smooth C1 chicanes/hairpins; `roadPoint(s+L)=roadPoint(s)`; `roadSlope(s+L)=roadSlope(s)`; modest base speed ~24; `CIRCUIT_LENGTH ~= SPEED_BASE*RACE_SECONDS`; no failure | `src/road.js`, `src/world.js`, `src/stars.js`, `src/traffic.js`, `src/main.js` |
| 5 | Pooled 3D traffic cars; oncoming + from-behind; no collisions | Gap: no traffic | No traffic; no oncoming/from-behind; no collision contract | `src/traffic.js` pool; reuse `createCar`/`CAR`; `TRAFFIC_POOL`; deterministic `hash`; oncoming opposite lane `yaw=roadYaw+π`, `s` decreases; from-behind forward lane, spawned behind; no collision checks; no player mutation; no score/speed penalty; no `Math.random` | `src/traffic.js`, `src/car.js`, `src/road.js`, `src/main.js` |
| 6 | Race ends ~40s; restart | Gap: no timer; infinite; no restart | No `RACE_SECONDS`, finish, restart | `RACE_SECONDS=40`; `race.elapsed` in fixed sim; `phase='running'|'finished'`; stop advancing at finish; no punishment; `restartRace()` resets all; `#restart`; `stars.reset`, `traffic.reset`, camera snap; score reset only for new race | `src/race.js`, `src/main.js`, `index.html`, `src/style.css`, `src/stars.js`, `src/traffic.js`, `src/audio.js` |

**Note on "no resetting to zero":** no failure may reset score. `restartRace()` after a finished 40-second race may reset for a **new race**; it is not a punishment/failure path. Core no-failure steering remains.

---

## Proposed knobs (concrete; verify in tests)

- `CAM_BACK=9.5`, `CAM_HEIGHT=5.0`, `LOOK_AHEAD=15`, `FOV=62` unchanged; `CAM_OFFSET_SHARE=0.45`, `LOOK_OFFSET_SHARE=0.32`, `CAM_POS_DAMP=6`, `CAM_LOOK_DAMP=6`, `CAM_YAW_DAMP=4`.
- `ROAD.driveHalf=5.2`, `ROAD.halfWidth=8` unchanged; `EDGE_CUSHION_START=0.78 * driveHalf`, soft push toward center near edge; clamp `offset≤driveHalf`.
- `FIXED_DT=1/60`, `MAX_DT=0.05`, `MAX_SUBSTEPS=4`.
- `SPEED_BASE=24`, small `SPEED_VARIATION=1.0`, no speed loss for edge/traffic; `RACE_SECONDS=40`, `CIRCUIT_LENGTH ~= SPEED_BASE*RACE_SECONDS`.
- `COLLECT_RADIUS=4.0`; gentle arc spacing; star placement adapted to sharp curve.
- `TRAFFIC_POOL=8`; `TRAFFIC_ONCOMING=...`, `TRAFFIC_FROM_BEHIND=...`, `TRAFFIC_SPEED...`, no collision outputs.
- Soft engine: no `sawtooth`; `lowpass`, lower `Q`, `pitch tied to speed`, `muted`.
- No new gameplay systems beyond `todo.md`; new modules are organizational.

---

## Ordered atomic work units

Every unit is one logical change. **TDD order inside each unit:** write/red `node:test` → run red → minimal implementation → run green → `npm test && npm run build`. Committed state is green. No code edits are made in this planning answer.

| Unit | Requirement | Files: changes | TDD verification | Atomic commit | Depends | Parallelizable |
|---|---|---|---|---|---|---|
| **U0** Add test harness + baseline contracts | 4 | `package.json`: `"test":"node --test"`; `tests/smoke.test.js`; no production change | smoke `roadPoint(0)`, `hash`, `CAR`, `RACE_SECONDS` when added; `npm test` | `test: add node test harness` | none | foundation |
| **U1** Camera readability + damped yaw | 1a,1c; `SKILL` camera pose | new `src/camera.js`; `src/main.js`: replace inline `updateCamera`, keep `CAM_BACK=9.5`, `CAM_HEIGHT=5`, `LOOK_AHEAD=15`, `FOV=62`, `camPosition`+`camLook`, add `camYaw`, `CAM_OFFSET_SHARE`, `LOOK_OFFSET_SHARE`, `camYawDamp`, `cameraReady`; call after presented pose | `tests/camera.test.js`: sharp curve + `offset`, car inside frame; lateral blend `>0.16`; yaw no snap/overshoot; damped position; dt clamp; snap on reset; same presented pose; finite | `feat(camera): blend car offset and damp yaw` | U0, road API | yes after U0 |
| **U2** Steering feedback + gentle under-car sparkle | 1b; `SKILL` one steering value | `src/car.js`: keep roll + front-wheel angle; add capped sparkle/shimmer reusing `glowTexture`, intensity from `steer`/lateral velocity; `src/main.js`: pass lateral velocity; `src/glow.js` no change unless reuse | `tests/steering.test.js`: tiny movement produces feedback; clamp roll/wheel; no `NaN`; sparkle capped; no punishment; camera/roll same `steer` | `feat(steering): add responsive roll wheel sparkle` | U0; can reuse current `car.update` | yes after U0 |
| **U3** Toddler contrast + no-failure edge cushion | 2a,2b | `src/world.js`: daylight/bright golden-hour; lighter contrast; `src/road.js`: lighter asphalt + bold edges; `src/style.css`: background; `src/car.js`/`src/stars.js`: contrast; `src/sim.js`/`src/main.js`: soft `EDGE_CUSHION` near `driveHalf`, clamp, no score/speed loss | `tests/edge-cushion.test.js`: near edge returns toward center; never beyond `driveHalf`; no score reset; no speed loss; no failure; finite; `tests/palette.test.js` no `Math.random` in road/scenery | `feat(toddler): improve contrast and edge cushion` | U0; cushion best after U5 | contrast yes; cushion after U5 |
| **U4** Soft warm engine | 3a | `src/audio.js`: `oscA` not `sawtooth`; triangle/sine; lowpass; lower `Q`; gentle cutoff; pitch tied speed; `muted`; safe no-`AudioContext`; `setPaused` | `tests/audio.test.js` with mock `AudioContext`: not sawtooth; lowpass; Q; monotonic pitch; `toggleMute`; no throw; `setPaused`; no `Math.random` | `feat(audio): soften engine keep mute` | U0 | yes after U0 |
| **U5** Robust pointer + smooth clamping + forgiving edges | 3b;4c | new `src/input.js`; `src/main.js`: window `pointermove`, `pointerdown`, `pointerup`, `pointercancel`, `pointerleave`, `pointerenter`, `blur`, `visibilitychange`; `pointerleave` hold-last/ease; `blur` clear keys; reset `lastFrame`/accumulator on visible; `touching`; no `NaN`; `resize` guard; `src/style.css`: `touch-action:none`; hide cursor on leave | `tests/input.test.js`: clamp `[-1,1]`; edge zones; narrow width; `innerWidth=0`; `pointerleave` no snap; `pointercancel`; `pointerType`; `blur`; `visibilitychange`; `u` finite | `feat(input): robust pointer edges` | U0 | yes after U0 |
| **U6** Fixed-step simulation + clamp dt + interpolation | 4a;4b;4c; `SKILL` camera same pose | new `src/sim.js`; `src/main.js`: RAF render; `rawDt=clamp(...,0,MAX_DT)`, `lastFrame=now`, `accumulator`, `MAX_SUBSTEPS`, `FIXED_DT`; `stepSim(FIXED_DT)`; `alpha`; `prev`/`curr`; `renderDt` separate; `simTime`; `car.update` render-only; wheel spin from simulated distance; `road/world/stars/traffic` fixed; `window.__NFM` keep + extend | `tests/sim.test.js`: same total dt same result across render chunking; `MAX_DT`; `MAX_SUBSTEPS`; no spiral; `dt=0`; `lastFrame` reset; tab switch; no `NaN`; deterministic; `state.speed` separate from FPS | `refactor(sim): fixed timestep decouple rendering` | U0; before U7-U10 | base for U3 cushion/U7-U10 |
| **U7** Sharper sprint + closed circuit + deterministic pooling | 5;4b;1 on sharp curves | `src/road.js`: `CIRCUIT_LENGTH`, closed C1 `roadX`/`roadSlope`/`roadPoint`, sharper smooth chicanes/hairpins, periodic; `src/world.js`: `chunkS`, `hash`, fixed order, bounded pools, no `Math.random`, reset; `src/main.js`: `SPEED_BASE=24`, small variation, `road.update`, `world.update`; `src/stars.js`/`src/traffic.js` adapt | `tests/circuit.test.js`: `roadPoint(s+L)=roadPoint(s)`; `roadSlope(s+L)=roadSlope(s)`; slope matches `roadX`; no discontinuity; sharper curvature; deterministic rebuild; pools bounded; no `Math.random`; `s+L` | `feat(road): sharper circuit and deterministic pools` | U6 | U9/U8 can follow; camera U1 should be retested |
| **U8** Pooled 3D traffic; oncoming + from-behind; no collisions | 5; `SKILL` shared dims/detail | new `src/traffic.js`; `src/car.js`: factory supports traffic detail + `CAR` reuse; `src/main.js`: create + update + `window.__NFM.traffic`; `src/road.js` no change; no collision code; `traffic.reset()` | `tests/traffic.test.js`: pool constant; no add/remove; deterministic; oncoming `yaw+π`, `s` decreases, opposite lane; from-behind `yaw`, `s` behind, forward; no `Math.random`; no player mutation; no collision output; no score/speed effect; no `NaN`; `reset` | `feat(traffic): pooled oncoming and from-behind` | U6,U7 | yes after U6/U7; independent of U9 |
| **U9** Generous deterministic stars + sparkle/chime | 2c;4b | `src/stars.js`: `COLLECT_RADIUS=4.0`, gentle arcs across curves, adapt to `CIRCUIT_LENGTH`, `stars.reset()`, fixed-step, no `Math.random`, bounded burst pool, `COUNT` reset; `src/audio.js` reuse `chime`; `src/main.js` count `#count` | `tests/stars.test.js`: wider pickup; arc; no penalty; `onCollect` once; burst+chime once; deterministic; `reset`; no `Math.random`; no score reset on edge; `state.offset` clamp | `feat(stars): generous arcs and reset` | U6,U7; audio U4 | independent of U8 after U7 |
| **U10** 40-second race + restart | 6;2 no-failure | new `src/race.js`; `src/main.js`: `RACE_SECONDS=40`, `race`, `startRace`, `restartRace`, finish, no advance after finish, no score reset on failure, `#restart`, `audio`, `cameraReady`, `stars`, `traffic`, `road`, `world`, `sim` reset; `src/audio.js` `reset` if needed | `tests/race.test.js`: `RACE_SECONDS=40`; fixed-step `elapsed`; `finished`; no advance; `restartRace` resets `s`,`offset`,`steer`,`score`,`time`,`race`, pools, camera, `keySteer`, accumulator, `lastFrame`; no `Math.random`; no `NaN`; `started` | `feat(race): 40s race with restart` | U6,U7,U8,U9 | after U6-U9 |
| **U11** Minimal icon UI + Play/Go + star counter + restart | 3c;3a;6 | `index.html`: simplify `#start`; big `#go`, no `kicker`, no sentence hints, no `sub`; `aria-label`; `#mute`; `#restart`; `#score` star `#count`; `#end`; `src/style.css`: minimal icons, sizes, `aria`; `src/main.js`: `startGame`, `restartRace`; no extra text | build + DOM smoke: `#go`, `#count`, `#mute`, `#restart`; icon-only; no text instructions; `aria-live`; no failure UI | `style(ui): minimal icons play star restart` | U4,U10 | after U10; can draft CSS earlier |
| **U12** Edge-case hardening + final verification | 4c;5 no-collisions;6 | `src/main.js`, `src/input.js`, `src/sim.js`, `src/road.js`, `src/world.js`, `src/stars.js`, `src/traffic.js`, `src/audio.js`; `tests/edge-cases.test.js`; no new features | `npm test`, `npm run build`; manual matrix; preserve `window.__NFM`; no `NaN`; pools bounded; no collisions; `CAM_*`, speed, `COLLECT_RADIUS`, `RACE_SECONDS` sanity | `test(edge): narrow wide cursor tab traffic race` | U1-U11 | final gate |

---

## Parallelization for ultrawork execution

- **Sequential foundation:** `U0 → U6`. `U6` fixed-step must precede `U7-U10`. `U1` can be developed against current `road.js` but must be re-verified after `U7`.
- **Parallel after `U0`:** `U1`, `U2`, `U4`, `U5`, `U3` contrast-only. Keep `src/main.js` edits as a final integration patch per lane; avoid simultaneous `main.js` writes.
- **Parallel after `U6` + `U7`:** `U8` traffic and `U9` stars. `U10` waits for `U8`/`U9` reset APIs. `U11` can draft `index.html`/CSS while `U8-U10` proceed, but wire `#restart` after `U10`.
- **No feature invention:** traffic is visual pooling + `SKILL` detail; circuit + 40s are `todo.md`; no extra modes, collisions, laps UI, scoring changes, or new controls.
- **Shared resources:** `src/main.js` integration last per lane; no `package-lock.json` changes; no `three` version change; no asset additions.
- **Ultrawork commit cadence:** each `U#` is a separate green atomic commit; no `as any`, no swallowed errors, no skipped/failing tests; no commit unless explicitly requested in actual implementation; no generated `dist/` edits.

---

## Atomic commit strategy

1. **One concern per commit; committed state always green.** `npm test && npm run build`.
2. **TDD local order, squashed into atomic commit:** add failing test → red → minimal code → green → commit test + implementation together. Pure refactor commits must pass before and after. Do **not** commit red tests.
3. **Ordered commits:**
   - `test: add node test harness`
   - `feat(camera): blend car offset and damp yaw`
   - `feat(steering): add responsive roll wheel sparkle`
   - `feat(toddler): improve contrast and edge cushion` *(split contrast vs cushion if independent)*
   - `feat(audio): soften engine keep mute`
   - `feat(input): robust pointer edges`
   - `refactor(sim): fixed timestep decouple rendering`
   - `feat(road): sharper circuit and deterministic pools`
   - `feat(traffic): pooled oncoming and from-behind`
   - `feat(stars): generous arcs and reset`
   - `feat(race): 40s race with restart`
   - `style(ui): minimal icons play star restart`
   - `test(edge): narrow wide cursor tab traffic race`
4. **Keep generated artifacts out:** do not commit `dist/`, `node_modules/`, `.playwright-mcp/`, `.omo/run-continuation/`.
5. **No source-code edits in this planning task.** This file records the plan only.

---

## Verification steps

### Per atomic unit

1. Write pure `node:test` first for pure modules: `src/camera.js`, `src/input.js`, `src/sim.js`, `src/road.js`, `src/world.js`, `src/stars.js`, `src/traffic.js`, `src/race.js`, `src/audio.js`.
2. Run `npm test`; confirm red for missing behavior; implement minimal; run green.
3. Run `npm test && npm run build`.
4. Keep no-failure, no `NaN`, clamped `u`, clamped `offset`, bounded pools, no `Math.random` in road/scenery/traffic.
5. Preserve `window.__NFM`; extend with `world`, `audio`, `input`, `sim`, `traffic`, `race`, `renderInfo` if useful; `renderer.info.render` separate from `state.speed`.

### Required test cases

- **Camera/1a/1c:** `CAM_BACK=9.5`, `CAM_HEIGHT=5`, `LOOK_AHEAD=15`, `FOV=62`, current `0.16` replaced by moderate blend; sharp curve + wide `offset`; car inside frame; `camYaw` damped; no whip; no snap except reset; `camPosition` damped; `dt` clamped; same presented pose; body roll; `steer*1.05`; gentle sparkle capped.
- **Toddler/2a/2b:** figure-ground; daylight/golden-hour; `driveHalf=5.2`; edge cushion; no score reset; no speed loss; no punishing audio; `COLLECT_RADIUS=4.0`; star arcs; sparkle + `chime`; no reset-to-zero on failure; restart only after finish.
- **Audio/3a:** not `sawtooth`; soft warm lowpass; `Q` lower; pitch tied to speed; mute; no audio available safe; `setPaused`.
- **Controls/3b:** pointer events; clamp; smooth damping; forgiving edges; `pointerleave`/`pointercancel`; `pointerenter`; `pointerup`; `blur`; `visibilitychange`; touch; trackpad; mouse; narrow/wide; `innerWidth=0`; no erratic jump; no `NaN`.
- **UI/3c:** minimal icons; `#go`; `#mute`; `#count`; `#restart`; no text-heavy instructions; `aria-label`; `aria-live`.
- **Architecture/4a/4b/4c:** fixed `1/60`; `MAX_DT=0.05`; `MAX_SUBSTEPS=4`; no render-cadence dependence; no spiral; interpolation; `lastFrame` reset; accumulator reset; `visibilitychange`; `resize`; `renderDt` separate; `road`/`world` pooled + hashed + chunk-quantized; no `Math.random`; no mid-drive stutters.
- **Traffic/5:** pooled `createCar`; shared `CAR`; oncoming + from-behind; no collisions; no player mutation; no score/speed effect; `reset`; deterministic; no `Math.random`.
- **Circuit/5:** closed `CIRCUIT_LENGTH`; periodic; C1; sharper curves; `roadPoint(s+L)=roadPoint(s)`; `roadSlope(s+L)=roadSlope(s)`; `SPEED_BASE=24`; no failure; `CAM_*` recheck.
- **Race/6:** `RACE_SECONDS=40`; `elapsed`; `finished`; no advance; `restartRace`; `#restart`; reset `s`,`offset`,`steer`,`score`,`time`,`race`,`stars`,`traffic`,`road`,`world`,`camera`,`keySteer`,`accumulator`,`lastFrame`; no `Math.random`; no `NaN`.
- **Stars reset:** `COUNT=14`, `SPACING=52`, `FIRST=80`, `furthest`, `seed`, `drawOffset`, `phase`, burst pool reset.

### Commands / manual matrix

- `npm test`
- `npm run build`
- `npm run dev`; `npm run preview`
- widths: `320x568`, `800x600`, `1920x1080`, `3440x1440`; `resize`; no `NaN`
- mouse, trackpad, touch; small wiggle; left/right reversal; cursor leave/re-enter; `pointercancel`; `blur`; `visibilitychange`; hidden tab; restore; no `dt` spike; no key stuck; no score reset
- sharp curve; no collisions; oncoming; from-behind; no traffic effect
- `window.__NFM` sanity; `state.speed` vs render FPS; bounded pools
- `npm run build` exits 0; no `as any`; no `@ts-ignore`; no swallowed errors; no skipped/failing tests

