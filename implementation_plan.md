# Visual Fidelity Implementation Plan — Concept Art to Need for Mouse

This plan translates the visual highlights from the 5 uploaded Need for Speed Heat concept screenshots (3 Neon Night Palm City / Eden Shores concepts + 2 Golden-Hour Coastal Highway concepts) into concrete, modular changes for **Need for Mouse — Miami Edition**.

> [!IMPORTANT]
> **Design Guardrails Preserved:**
> - **No-failure toddler mechanics unchanged:** No busting, damage penalties, speed loss, or stressful warning banners ("BUSTED" / "CHASED BY COPS" are intentionally omitted).
> - **Deterministic & leak-free:** No `Math.random` in simulation/scenery; all meshes, sprites, and particles use fixed-size bounded pools (`InstancedMesh` / preallocated `BufferGeometry`).
> - **Car skill compliance:** All vehicle additions honor [`CAR`](file:///f:/AI/repos/NeedForMouse/src/car.js#L17-L24) dimensions and [`.agents/skills/model-procedural-3d-cars/SKILL.md`](file:///f:/AI/repos/NeedForMouse/.agents/skills/model-procedural-3d-cars/SKILL.md).
> - **Showcase isolation:** Any new world/track/HUD 3D elements are cleanly hidden during `#stage-menu` Showcase/Garage views.

---

## Visual Concept Mapping

| Concept Image(s) | Observed Visual Feature | Current State in Codebase | Planned Upgrade |
|---|---|---|---|
| **1, 2, 3** (Night) | Mirror-like wet asphalt reflecting neon magenta/cyan, storefronts, & red taillights | `buildCoastalEnvMap()` in `main.js` is day-only; no night env map or ground light reflection streaks | Dual-mode PMREM env map (`day` / `dusk`), richer puddle roughness contrast, & pooled additive wet-road reflection streaks |
| **1, 4** (Road) | Double-yellow center lines, crisp white shoulder lines, painted directional turn arrows | Single cream dashes + cyan edge strips in `road.js` | Mode-aware double-amber center markings (or bold dashed centerline), white shoulder curbs/lines, & periodic painted lane arrows |
| **1, 2, 3** (City) | Palm trunk fairy lights, neon-trimmed Art Deco buildings, `PALM CITY` marquee, elevated glowing cyan/violet monorail | Palms, plain Deco boxes, & glass towers exist in `world.js` without neon trim, fairy lights, marquees, or monorail | Pooled palm trunk fairy lights (night), neon cornice trim on Deco buildings, `PALM CITY` LED marquee signs, & overhead glowing monorail viaducts |
| **2, 3** (Patrol) | Black-and-white `POLICE` cruiser with flashing red/blue lightbars & road bloom | `traffic.js` only spawns single-color pastel cars | Optional friendly, non-punishing **Palm City Patrol** livery + alternating red/blue roof lightbar & ground bloom on 1–2 traffic slots |
| **4, 5** (Golden Hour) | Low golden sun casting diagonal car shadows, sun lens flare/car glint, utility poles with wires, white roadside fences, broadleaf trees | Directional `key` light has shadows off; only palm trees and red/white barriers exist | Player-centered `PCFSoftShadowMap` sun shadows in Day mode, subtle sun lens flare & car sun-glint sprite, white post-and-rail fences, utility poles + wires, & broadleaf tree variant |
| **1, 4, 5** (3D Markers & Car Detail) | Floating `3rd Ace` / `4th Viggo` racer tags, upcoming turn beacon (`200 m`), rear tire mist, side livery stripes, ring taillights | `racers.js` has no 3D nameplates; no turn beacons; no tire mist or door livery | Distance-scaled 3D `Sprite` rank/nameplates over racers, upcoming sharp-curve turn beacon, rear-tire wet spray particles, & optional door stripe / halo taillight polish |
| **1, 2, 3, 4, 5** (HUD) | Top-center neon Heat/Streak flame emblem, nitrous bottle + boost gauge on tacho, highlighted player row in standings | Top-left standings & bottom-right tacho exist without top-center streak emblem or nitrous bottle icon | Compact top-center Streak/Heat flame badge (driven by star/shortcut combo, replacing redundant lap badge clutter) & nitrous bottle icon on tachometer |

---

## Phased Implementation Breakdown

### Phase 1 — Wet-Night Mirror Reflections, Dual-Mode PMREM & Tire Spray
**Goal:** Deliver the signature wet-night Miami look from Images 1–3 where cars, buildings, and asphalt gleam with neon cyan, magenta, amber, and taillight red.

- **[src/main.js](file:///f:/AI/repos/NeedForMouse/src/main.js)**:
  - Refactor `buildCoastalEnvMap()` into `buildCoastalEnvMap(mode)` generating both a bright coastal sky/sun `PMREM` texture (`day`) and a dark teal-indigo sky with glowing cyan/magenta/amber city horizon bands (`dusk`).
  - Swap `scene.environment` inside `applyMode(nextMode)` and tune `renderer.toneMappingExposure` / `bloomPass` (`strength`, `threshold`) per mode so night neon pops without blowing out daytime readability.
- **[src/road.js](file:///f:/AI/repos/NeedForMouse/src/road.js)**:
  - Enhance `makeWetAsphaltTextures()` with higher-contrast wet puddle streaks and optional subtle normal/bump micro-grain so clearcoat reflections shimmer realistically across the lane.
  - Add a **double-yellow/amber center line** option (or crisp twin center lines) alongside white outer lane edge strips and subtle raised **sidewalk curb strips** along straight/city segments (automatically suppressed inside `branchInfoAt(s)` so gravel shortcuts stay unobstructed).
  - Add periodic **painted white lane arrows** on the asphalt (`arrowGeo` / new pooled quad slots).
- **[src/car.js](file:///f:/AI/repos/NeedForMouse/src/car.js)** & **[src/world.js](file:///f:/AI/repos/NeedForMouse/src/world.js)**:
  - Add additive **wet-road light reflection streaks** (`y = 0.03`, longitudinally stretched `glowTexture` quads) behind taillights (red streak in `dusk` mode) and beneath roadside streetlamps (cyan/magenta/warm-amber puddle pools in `dusk` mode).
- **[src/fx.js](file:///f:/AI/repos/NeedForMouse/src/fx.js)**:
  - Add `createTireSpray(scene, { count = 32 })` bounded particle pool emitting subtle translucent rooster-tail mist behind the player's rear tires at high speed (`> 22 m/s`), stronger in rainy `dusk` mode.

### Phase 2 — Palm City Neon Skyline, Elevated Monorail & Roadside Scenery
**Goal:** Bring the architectural depth of Palm City (Images 1–3) and the coastal highway details (Images 4–5) into `world.js`.

- **[src/world.js](file:///f:/AI/repos/NeedForMouse/src/world.js)** & **[src/palette.js](file:///f:/AI/repos/NeedForMouse/src/palette.js)**:
  - **Palm Trunk Fairy Lights (`dusk`):** Add a bounded `InstancedMesh` of warm-gold / cyan-pink emissive wrap rings along roadside palm trunks, visible only in `dusk` mode (Image 1).
  - **Art Deco Neon Trim & `PALM CITY` Marquee:** Add glowing cornice edge bars (`InstancedMesh`) to `houses` in `dusk` mode and a small pool (`4–6`) of dot-matrix `CanvasTexture` facade marquees (`PALM CITY`, `EDEN SHORES`, `MIAMI`) mounted on select downtown towers/buildings (Images 1–3).
  - **Elevated Glowing Monorail Viaduct:** Add a pooled overhead curved/straight beam + support pylon structure (`MONORAIL_POOL = 4`) spanning across the road (`y ~ 13.5m`) with a glowing cyan/violet neon under-rail (`toneMapped: false`), plus an animated gliding monorail train mesh (Images 2–3).
  - **Highway Scenery (`day` & `dusk`):**
    - Add a **broadleaf coastal tree crown** geometry (`InstancedMesh` pool) mixed deterministically with palms outside dense city zones (Image 4).
    - Add **white post-and-rail highway fences** (`FENCE_POOL`, skipped near `branchInfoAt(s)` shortcuts and `isTooCloseToTrack`) and **wooden utility poles with catenary wire spans** along highway stretches (Images 4–5).
  - **Dusk Sky Atmosphere:** Shift `FOG_DUSK` and night sky horizon in `makeSky('dusk')` toward deep emerald-teal/navy (`#0a1d28` -> `#143642` -> `#070d1a`) matching Images 1–2, keeping stars and rain streaks crisp.

### Phase 3 — Golden-Hour Sun Shadows, Sun Glint & Atmospheric Polish
**Goal:** Give Day mode the cinematic sunset/golden-hour depth seen in Images 4 and 5.

- **[src/main.js](file:///f:/AI/repos/NeedForMouse/src/main.js)** & **[src/world.js](file:///f:/AI/repos/NeedForMouse/src/world.js)**:
  - Enable `renderer.shadowMap.enabled = true` (`THREE.PCFSoftShadowMap`). Configure `key` `DirectionalLight` with a tight `1024x1024` shadow camera (`±36m`) that follows and texel-snaps to the player car's world position in `day` mode (and disables/fades in `dusk` mode where flat ground shadows + neon glow pools read better and cost less).
  - Enable `castShadow` on player car, racers, and nearby gantries/poles, and `receiveShadow` on road asphalt and ground plane.
  - Add a subtle multi-disc **sun lens flare** sprite rig tied to sun screen alignment and a **specular sun-glint flare** on the player car's rear quarter/shoulder when aligned with the low golden sun (Images 4–5).

### Phase 4 — Friendly Patrol Cruiser Variant & Car Detail Polish
**Goal:** Capture the iconic Palm City patrol visual (Images 2–3) and widebody racing polish (Images 1, 5) without adding any failure or hostile chase mechanics.

- **[src/car.js](file:///f:/AI/repos/NeedForMouse/src/car.js)**:
  - Add an optional `livery` / `patrol` styling support on `createCar`:
    - **Friendly Patrol Cruiser (`patrol: true`):** Crisp two-tone black & white paint, `PCPD` / `PALM CITY` side door canvas decal, and a roof-mounted **red & blue lightbar** whose beacons alternate smoothly in `update()` with additive red/blue ground glow pools at night.
    - **Coupe Taillight & Livery Polish:** Add dual recessed halo-ring taillight accents on `coupe` (Image 1) and an optional clean side racing stripe / sponsor stencil texture that tints cleanly with `setPaint(hex)`.
    - **High-Speed Wheel Blur Disc:** Add a subtle translucent spinning rim-blur ring inside each wheel that fades in smoothly above `22 m/s` (`~80 km/h`) while keeping the 5-spoke rims sharp at low/showcase speed.
- **[src/traffic.js](file:///f:/AI/repos/NeedForMouse/src/traffic.js)**:
  - Designate 1–2 deterministic `TRAFFIC_POOL` slots (e.g. one oncoming, one forward) as friendly Palm City Patrol cruisers (`patrol: true`) that obey the exact same evasive, no-collision/gentle-bump, toddler-safe traffic logic.

### Phase 5 — 3D Racer Nameplates, Turn Beacons & HUD Polish
**Goal:** Add the spatial racing readability from Images 1, 4, and 5 while keeping the HUD clean and respecting [`todo.md`](file:///f:/AI/repos/NeedForMouse/todo.md).

- **[src/racers.js](file:///f:/AI/repos/NeedForMouse/src/racers.js)**:
  - Attach a lightweight `THREE.Sprite` nameplate above each of the 3 starter racers (`Claire`, `Jack`, `Daryl`), dynamically updating its `CanvasTexture` only when the racer's rank changes (e.g., `1st Claire`), scaled cleanly by camera distance and hidden when `racers.group.visible === false` (Showcase mode).
- **[src/checkpoints.js](file:///f:/AI/repos/NeedForMouse/src/checkpoints.js)**:
  - Upgrade checkpoint pylons with tall glowing vertical light flags/ribbons (Image 5) and add a **Next-Turn / Apex Beacon** sprite (`1` reusable sprite) that samples road curvature `60–140m` ahead of the player and displays a subtle yellow/cyan turn arrow + metric distance (`110 m`) before sharp bends (Images 4–5).
- **[index.html](file:///f:/AI/repos/NeedForMouse/index.html)**, **[src/hud.js](file:///f:/AI/repos/NeedForMouse/src/hud.js)**, **[src/style.css](file:///f:/AI/repos/NeedForMouse/src/style.css)**:
  - Add a compact **Top-Center Neon Streak/Heat Flame Emblem** (`#nfs-heat`, showing `0–5` flame level tied to star streak + shortcut boosts) flanked by current/next star or lap progress (Images 1–3), consolidating the duplicate lap display so total simultaneous HUD elements do not increase.
  - Enhance `renderTachometer()` in `src/hud.js` with the **nitrous bottle icon** below the boost arc, a glowing center needle cap, and subtle redline pulse when turbo or shortcut boost is active.
  - Style the active player row in `#nfs-standings` with a translucent cyan/gold highlight bar matching Image 4.

---

## Verification & Rollout Plan

1. **Per-Phase Modular Execution:** Implement Phases 1 → 5 sequentially so each phase can be visually inspected and tested cleanly.
2. **Automated Verification (`npm test` + `npm run build`):**
   - Extend `tests/` (`world.test.js`, `racers.test.js`, `traffic.test.js`, `hud.test.js`, `car` / `smoke.test.js`) to assert:
     - All new pools (`InstancedMesh` counts, particle buffers, monorail/marquee/nameplate counts) remain strictly bounded.
     - Zero `Math.random` usage in any modified module.
     - `setShowcaseScene(true)` hides all new world/monorail/beacon/nameplate elements cleanly.
     - Patrol traffic slot preserves `CAR` dimensions, evasion, and zero failure/penalty.
   - Run `npm test` and `npm run build` after every phase.
3. **Documentation Sync (per [`AGENTS.md`](file:///f:/AI/repos/NeedForMouse/AGENTS.md)):**
   - Update [`GameDesignDocument.txt`](file:///f:/AI/repos/NeedForMouse/GameDesignDocument.txt) after each phase that changes game visuals/behavior so it stays an accurate specification of the game.
