Code-Quality & Design-System Audit — NeedForMouse
Scope: every src/*.js module + index.html + src/style.css + all 19 tests/*.test.js, measured against code-quality-and-design-system-playbook.md (R1–R19, Part 5 token hygiene, Part 7 test traps).
Method: full read of all files, grep-verified counts (313 raw colour/px literals: style.css 248, hud.js 24, main.js 12, world.js 9, car.js 6, checkpoints.js 5, road.js 5, glow.js 4). No source changed.
Severity tally: 🔴 0 · 🟡 7 · ⚪ 4. No build-breaking or data-loss defect exists; the game is functional. Findings are maintainability/design-system debt plus one genuine logic bug.
🟡 Medium
R15 — Files past the 500-line ceiling
File
src/main.js
src/car.js
src/style.css
src/world.js
src/road.js
main.js is the real offender: it drives the renderer + composer, builds the garage DOM, holds populate*, input wiring, the race state machine, the sim loop, and the night cycle in one module. Mechanism: every new feature lands in the same file, so review/merge cost compounds. Verified, not inferred — line counts measured.
R11 — Duplicated reset/builder paths
- startGame() (main.js:711) and restartRace() (main.js:753) both reset sim state, prev/curr, audio.reset(), stepper.reset() and the race flags. Two entry paths that can silently drift (the summary already traces lap-2/showcase bugs to exactly this kind of drift).
- populateSwatches() (432), populateCustom() (453), populateVariants() (480) are three near-identical button-factory loops (create <button>, set active, aria-label, guarded click → set index → sparkle → sync).
- showcaseCam vs orbitCam in main.js are near-identical car-spin routines.
- src/fx.js RAINBOW palette ≈ duplicating the confetti hue list minus white.
Fix: one resetRunState() helper and one buildOptionButtons() factory. Verified by reading both functions.
R19 / Part 5 — No real token system; hardcoded survivors everywhere
The design system is six colour variables only (style.css:1-8):
--ink #171331 · --hot #ff2f7e · --lime #d8ff4d · --cyan #00e5ff · --sun #ffb36b · --paper #fff6e6
No spacing, radius, type, motion, z-index or breakpoint tokens exist.
Evidence the tokens are bypassed by value:
- body { background: #ffe6c2 } (style.css:22) — a literal that matches no token (--paper is #fff6e6).
- Token values repeated as raw hex: #171331 (:510,550,575,621,656,658,737), #ff2f7e (:134,493,516), #00e5ff (:321), #d8ff4d (:316).
- Near-token invented hues (drift, not accent): #36f3ff (:99,273 ≈ cyan), #ffb400 (:142 ≈ sun).
- Z-index magic numbers 9,10,11,12,15,20 at :338,398,709,534,595,783 — no named layers.
- Motion durations ad-hoc across 20 transition/animation rules (0.12s–2.2s, e.g. :44,128,300,373,685).
- Cross-surface (Part 5.2 / 6.3-C): src/hud.js canvas paints 23 hardcoded hex/rgba (161,162,166,187,188,201,202,211,212,254,255,261,262,277,299,307,317) that duplicate the palette and add near-duplicates #00d4ff #38f2ff #ff294d #ff3355 #ff4466. src/checkpoints.js canvas textures hardcode #f8fbff/#121622/#0e1424/#00e5ff plus materials 0x00e5ff and 0xd8ff4d (:193).
- index.html:6 theme-color #ffe6c2 duplicates body bg; inline SVGs hardcode #f5b800 #00e5ff #ffd23f #171331 #ffcf4d #dfe8ff; main.js icon strings hardcode fills too.
- No CSS↔JS parity test. tests/palette.test.js pins ROAD_COLORS.edge===0x00e5ff etc. to values, never asserts the CSS variable equals the JS constant, so the two drift freely.
- No stylelint/lint (Part 5.9) → nothing enforces any of the above.
Mechanism: change --hot and half the UI keeps the old pink. Verified by grep. No var(--x, fallback) chains exist (Part 5.4 clean — grep returned zero).
R12 — Inconsistent error-handling patterns
Same conceptual operation (initialise an optional feature) is handled four ways: silent catch (main.js:106,134), logged catch (audio.js:128), warnImmersive chain (main.js:315–355), and optional-call ?.. Whoever adds the next feature copies whichever neighbour is closest. Verified.
R2 — Floating promises at the audio/autoplay boundary
src/audio.js:115 if (ctx.state === 'suspended') ctx.resume(); and :383-384 ctx.suspend(); / ctx.resume(); call promise-returning WebAudio APIs without await or .catch. Under autoplay policy these reject → unhandled rejection. Mechanism verified at source. Downgraded from the rule's 🔴 because it is audio-only and non-fatal.
R1 — Two silent catches with zero diagnostic
main.js:106-108 catch { return null; } (PMREM env map) and :134-136 catch { composer = null; } (bloom). Both degrade a visual feature with no console.warn, so a real regression looks identical to "designed off." Rule minimum is log; contrast the correct pattern at audio.js:128. Possibly intentional graceful fallback — flagged, confirm with you rather than assumed a defect.
R9 / Part 7 — A meaningful slice of tests are text-greps or weak asserts
Genuinely behavioural and good: determinism pairs, finite/NaN guards, fixed-step catch-up, pool bounds (sim/steering/edge-cushion/camera). The weak subset:
- "no Math.random" source-string tests spread across palette/steering/audio/traffic/stars/world/racers/race/circuit tests — assert text, pass if randomness moves to crypto/Date.now (Part 7 "grep-zero is a statement about text").
- tests/ui.test.js is entirely html.includes(...)/css.includes(...) presence + prose-negative checks (!html.includes('kicker'), !/Move the mouse/i.test(html)).
- tests/palette.test.js: assert.ok(ROAD_COLORS) is a tautology; assert.notEqual(ROAD_COLORS.asphalt, 0x262738) proves "not the old value," not "the right value."
- tests/edge-cases.test.js:21 clampDt(Math.random() < 0 ? 1 : 0.016) — < 0 is always false, so it's the constant 0.016 and the Math.random is dead.
- void startScoreSpeed / speed0 / a / y0 / prev unused-var suppression in sim/edge-cushion/camera tests.
Calibrated 🟡, not higher: core logic is covered; this is a thin layer of low-value tests, and it leaves the populateVariants bug + palette parity + audio promises uncovered.
⚪ Low
R5 — Dead branch (and one real precedence bug)
main.js:494
btn.innerHTML = icons[variant] || '' + `<span class="variant-label">${variant}</span>`;
+ binds tighter than ||, so it parses as icons[variant] || ('' + span). Every enumerated variant has an icon ⇒ the span never renders ⇒ style.css:520 .variant-btn .variant-label is dead CSS and the "fallback label" is unreachable. The UI tests assert icon-only, so the span is almost certainly leftover. Fix: icons[variant] || '' and delete the dead CSS rule.
R18 — Narrative/numbered comments
checkpoints.js numbered section banners (// 1. Start / Finish, // 2. Procedural Visual Checkpoints), traffic.js narrative lines, // initialize deterministic spawns. (The JSDoc in sim.js is legitimate documentation, not R18.)
R4 — Defensive ?. on always-present DOM
Many el?.addEventListener / getElementById(...)? guards in main.js for elements that index.html always ships. Some are legitimate (optional overlays); some guard things that can't be absent. Confirm which are genuinely optional before trimming. Possibly intentional — downgraded.
Build artifact in VCS
dist/index.html is committed and currently modified. Not a rule violation, but a stale-bundle trap: the shipped art can lag source. Note only.
Clean / verified-good (so you don't get a false-positive plan)
- R14: no TODO/FIXME/HACK anywhere (grep clean); roadmap comment main.js:1036-1039 is accurate.
- R8: every import resolves to three ^0.187.0 or a local module; no unverified deps, no new deps.
- R13: module-load side effects live only in main.js, which is the entry point — permitted.
- Part 5.4: no var(--x, fallback) chains.
- No .skip/.only in tests; determinism/finite-guard tests are real.
- Sim design (fixed step, deterministic hash, bounded pools, finiteOr/clamp at input boundaries) is sound — those guards are justified, not R4 slop.
Framework/generator/CSS-module-specific rules (Part 3-B cascade, purge safelists, CSS-modules TS interop) have no surface in this plain-ESM + hand-written-CSS + no-codegen project; verified by absence of those constructs.
## Revalidation and implementation status

The findings above are the original audit snapshot; their line references and counts are not current measurements. Revalidation confirmed the gameplay fixes from the preceding request and addressed the remaining scoped audit items:

- **R1 / R2 / R5:** both visual-feature fallbacks report initialization failures; Web Audio resume/suspend rejections are handled; the variant icon fallback is parenthesized and the dead `.variant-label` path is gone.
- **R11:** start and restart share `resetRunState()`. The three picker builders use `buildOptionButtons()`. No duplicate showcase/orbit camera routines were found.
- **R19 / Part 5:** CSS now defines and uses color, spacing, radius, typography, motion, z-layer, control-size, and touch-target tokens. Canvas-rendered HUD, checkpoint, and effect colors use `src/palette.js`; CSS-to-JavaScript brand-color and theme-color parity is tested.
- **R9 / Part 7:** removed dead random expressions and unused-variable suppressions, and replaced source-text randomness checks with output-level deterministic tests. UI tests now assert required element uniqueness/accessibility and concrete styling contracts rather than prose absence.
- **R4:** the DOM elements used by `main.js` are required through `requireElement()` with an explicit missing-element error. Browser capability checks for fullscreen and pointer lock remain. The built page was opened and checked: every required target exists.
- **R18:** removed the trivial traffic spawn comment. Procedural car construction comments remain because they label the model's distinct geometry groups.
- **Build artifact:** rebuilt `dist/index.html` from the updated source.

Validation after these changes: `npm test` passes (110 tests) and `npm run build` succeeds. The test count is lower than the original snapshot because source-text-only checks were removed, not because test files were dropped.

### Remaining work

1. **R15 — file size:** `src/main.js` (1,178 lines), `car.js` (932), `world.js` (907), `road.js` (689), and `style.css` (858) remain over 500 lines. Splitting the controllers would require a separate behavior-preserving refactor; it is intentionally deferred rather than mixed into the token/test cleanup.
2. **Tooling:** the project still has no dedicated CSS linter. The token parity test and production build cover the changes made here; adding and configuring a linter is a separate tooling decision.

Use the current source, not the original audit's line references or raw-literal counts, for future reviews.