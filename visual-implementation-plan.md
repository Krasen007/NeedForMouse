# Visual Fidelity Implementation Plan — Concept Art to Need for Mouse

This plan translates the visual highlights from the 5 uploaded Need for Speed Heat concept screenshots (3 Neon Night Palm City / Eden Shores concepts + 2 Golden-Hour Coastal Highway concepts) into concrete, modular changes for **Need for Mouse — Miami Edition**.

**Design Guardrails Preserved:**
- **No-failure toddler mechanics unchanged:** No busting, damage penalties, speed loss, or stressful warning banners ("BUSTED" / "CHASED BY COPS" are intentionally omitted).
- **Deterministic & leak-free:** No `Math.random` in simulation/scenery; all meshes, sprites, and particles use fixed-size bounded pools (`InstancedMesh` / preallocated `BufferGeometry`).
- **Car skill compliance:** All vehicle additions honor `CAR` dimensions (`src/car.js`) and `.agents/skills/model-procedural-3d-cars/SKILL.md`.
- **Showcase isolation:** Any new world/track/HUD 3D elements are cleanly hidden during `#stage-menu` Showcase/Garage views.

---

## Visual Concept Mapping

| Concept Image(s) | Observed Visual Feature | Current State in Codebase | Planned Upgrade |
|---|---|---|---|
| **1, 2, 3** (Night) | Mirror-like wet asphalt reflecting neon magenta/cyan, storefronts, & red taillights | `buildCoastalEnvMap()` in `main.js` is day-only; no night env map or ground light reflection streaks | Dual-mode PMREM env map (`day` / `dusk`), richer puddle roughness contrast, & pooled additive wet-road reflection streaks |
| **1, 4** (Road) | Double-yellow center lines, crisp white shoulder lines, painted directional turn arrows | Single cream dashes + cyan edge strips in `road.js` | Mode-aware double-amber center markings, white shoulder curbs/lines, & periodic painted lane arrows |
| **1, 2, 3** (City) | Palm trunk fairy lights, neon-trimmed Art Deco buildings, `PALM CITY` marquee, elevated glowing cyan/violet monorail | Palms, plain Deco boxes, & glass towers exist in `world.js` without neon trim, fairy lights, marquees, or monorail | Pooled palm trunk fairy lights (night), neon cornice trim on Deco buildings, `PALM CITY` LED marquee signs, & overhead glowing monorail viaducts |
| **2, 3** (Patrol) | Black-and-white `POLICE` cruiser with flashing red/blue lightbars & road bloom | `traffic.js` only spawns single-color pastel cars | Optional friendly, non-punishing **Palm City Patrol** livery + alternating red/blue roof lightbar & ground bloom on 1–2 traffic slots |
| **4, 5** (Golden Hour) | Low golden sun casting diagonal car shadows, sun lens flare/car glint, utility poles with wires, white roadside fences, broadleaf trees | Directional `key` light has shadows off; only palm trees and red/white barriers exist | Player-centered `PCFSoftShadowMap` sun shadows in Day mode, subtle sun lens flare & car sun-glint sprite, white post-and-rail fences, utility poles + wires, & broadleaf tree variant |
| **1, 4, 5** (3D Markers & Car Detail) | Floating `3rd Ace` / `4th Viggo` racer tags, upcoming turn beacon (`200 m`), rear tire mist, side livery stripes, ring taillights | `racers.js` has no 3D nameplates; no turn beacons; no tire mist or door livery | Distance-scaled 3D `Sprite` rank/nameplates over racers, upcoming sharp-curve turn beacon, rear-tire wet spray particles, & optional door stripe / halo taillight polish |
| **1, 2, 3, 4, 5** (HUD) | Top-center neon Heat/Streak flame emblem, nitrous bottle + boost gauge on tacho, highlighted player row in standings | Top-left standings & bottom-right tacho exist without top-center streak emblem or nitrous bottle icon | Compact top-center Streak/Heat flame badge (driven by star/shortcut combo, replacing redundant lap badge clutter) & nitrous bottle icon on tachometer |

---

## Phased Implementation Breakdown

### Phase 1 — Wet-Night Mirror Reflections, Dual-Mode PMREM & Tire Spray
- **`src/main.js`**: Refactor `buildCoastalEnvMap()` into `buildCoastalEnvMap(mode)` for both `day` and `dusk` (dark teal sky + neon cyan/magenta/amber city horizon bands), switching `scene.environment` inside `applyMode(nextMode)` and tuning `bloomPass` / `toneMappingExposure` per mode.
- **`src/road.js`**: Upgrade `makeWetAsphaltTextures()` puddle contrast; add double-amber center lines, white shoulder edge strips, raised roadside curbs (suppressed inside `branchInfoAt(s)`), and periodic painted lane arrows.
- **`src/car.js` & `src/world.js`**: Add pooled additive wet-road reflection streaks behind taillights (red streak in `dusk`) and beneath streetlamps (colored puddle pools in `dusk`).
- **`src/fx.js`**: Add `createTireSpray(scene, { count = 32 })` bounded particle pool behind rear wheels at high speed (`> 22 m/s`) in `dusk` mode.

### Phase 2 — Palm City Neon Skyline, Elevated Monorail & Roadside Scenery
- **`src/world.js` & `src/palette.js`**:
  - Palm trunk string/fairy lights (`InstancedMesh`, active in `dusk`).
  - Art Deco neon cornice trim (`InstancedMesh`) + dot-matrix `PALM CITY` / `EDEN SHORES` marquee signs (`CanvasTexture`).
  - Elevated glowing cyan/violet monorail viaduct arches (`MONORAIL_POOL = 4`) + gliding monorail train.
  - Broadleaf coastal tree crown variant alongside palms, white post-and-rail highway fences (skipping shortcuts and track), and wooden utility poles with overhead power wire spans.
  - Refined `dusk` sky/fog teal-navy palette matching concept art.

### Phase 3 — Golden-Hour Sun Shadows, Sun Glint & Atmospheric Polish
- **`src/main.js` & `src/world.js`**:
  - Enable `renderer.shadowMap.enabled = true` (`PCFSoftShadowMap`, `1024x1024`, texel-snapped `±36m` frustum around the player car in `day` mode).
  - Subtle multi-ring sun lens flare in `day` sky + specular sun-glint sprite on the player car's rear quarter/shoulder.

### Phase 4 — Friendly Patrol Cruiser Variant & Car Detail Polish
- **`src/car.js` & `src/traffic.js`**:
  - Add optional friendly `patrol` livery (black-and-white two-tone, `PCPD` door decal, alternating red/blue roof lightbar + wet-road glow) on 1–2 `TRAFFIC_POOL` slots while keeping 100% evasive, no-failure behavior.
  - Dual recessed halo-ring taillight accents on `coupe`, optional clean side racing stripe texture, and speed-dependent wheel-spoke motion-blur disc (`> 22 m/s`).

### Phase 5 — 3D Racer Nameplates, Turn Beacons & HUD Polish
- **`src/racers.js`**: Floating distance-scaled `Sprite` rank + nameplates (`1st Claire`, `2nd Jack`, `3rd Daryl`), hidden in Showcase mode.
- **`src/checkpoints.js`**: Tall glowing vertical checkpoint light ribbons + reusable **Next-Turn Beacon** sprite (`< 120m` curved arrow + metric distance ahead of sharp curves).
- **`index.html`, `src/hud.js`, `src/style.css`**:
  - Compact top-center **Streak/Heat Neon Flame Emblem** (`0–5` based on combo/shortcuts, consolidating duplicate lap display to stay within `todo.md` HUD budget).
  - Nitrous bottle icon + glowing needle cap on tachometer + highlighted player row in `#nfs-standings`.

---

## Verification & Rollout Plan
1. Implement sequentially Phases 1 → 5.
2. Add/update unit tests in `tests/` for bounded pools, zero `Math.random`, Showcase visibility isolation, patrol traffic no-failure invariants, and HUD helpers; run `npm test` and `npm run build` after each phase.
3. Update `GameDesignDocument.txt` after every game-changing phase per `AGENTS.md`.
