# HANDOFF — VentureZaxc

**The one file an agent should read first.** It is the current truth about this repo, kept under ~300 lines.
Do **not** rewrite history here, and do **not** append — replace stale lines so this stays small.

- Raw conversation logs live in `AI Sessions md/` (Sessions 1–10). They are **archive, not input** —
  the early ones are 160k–650k tokens. Grep them, never read them whole. Session 8 covers weapon select /
  settings removal / steerable attacks / the bow arrow; Session 9 the first enemy, SPAWN/back and
  `?hitboxes`; Session 10 the settings gear and the button-layout editor.
- One-line decision history: `AI Sessions md/journal.jsonl`.
- Agent rules: `AGENTS.md`. Enemy config reference: `docs/ENEMIES.md`.

---

## Status — 2026-12-02

- Branch `main`, base commit **`09eb401 "Version 1.4"`**, plus uncommitted work: the HUD Settings
  button and the Customize-Button-Layout editor (drag, opacity, Save/Load 1-2, Reset).
- **Weapon selection screen replaces the title screen** (`src/ui/weaponSelect.ts` +
  `src/scenes/WeaponSelectScene.ts`, art `UI/Weapon/weapon selector.png`).
- **Settings is layout-only**: the gear (top-right) opens *Customize Button Layout* — nothing else.
  No audio, graphics, keybind or tuning options; `src/config/tuning.ts` stays plain constants.
  Asset Inspector is still URL-only (`?inspector`).
- **HUD defaults come from `Default Buttons.png`**: measured at 1056x624 and stored as percentages of
  `#hud-inner` in `config/hud_layout.json`. Every HUD button is absolutely positioned from that data,
  clamped on-screen, and the layout + opacity persist in `localStorage` (`vz.hud.layout.v1`, last
  saved/loaded slot restored on launch). **Only these two save slots are persisted.**
- **The three training dummies are gone.** One `first_enemy` enters per room from the right, runs at
  the player with its Running frames, swings its melee weapon in range, has a themed health bar,
  dies and fades. SPAWN (or `K`) adds more up to 5. The player now has HP, i-frames, knockback and
  a defeat → weapon-select flow.
  Back button (or `Esc`) returns to the weapon selector without reloading, repeatedly.
- Live: **venturezaxc.pages.dev** — Cloudflare Pages, build `npm run build`, output `dist`
  (last verified Nov 29, Session 5 — needs a re-deploy for this pass; `dist/` was rebuilt locally).
- Offline build: `release/VentureZaxc.html` rebuilt Dec 2, **26.64 MB**, contains the settings pass;
  built and string-checked but not yet launched from `file://`.
- Main manifest: **8 actions** — `idle`, `run`, `jump`, `dash`, `bow_attack`, `claymore_attack`,
  `polearm_attack`, `sword_attack`, plus **1 projectile** (`bow_projectile`). Skills manifest: **3
  skills**. Enemies manifest: **1 enemy**, actions idle 3 / run 7 / attack 8 / jump 4 / die 6.

Stack: Vite 8 + TypeScript 5.9 + Phaser 4.2, logical resolution 960×540 (FIT), mobile-landscape first,
pixel art at NEAREST. No framework, no test suite, no linter.

---

## Build & run

```bash
npm install
npm run assets        # player art + skills + enemies -> public/assets + manifests + reports
npm run dev           # http://localhost:5173  (predev runs assets first)
npm run phone         # dev server on LAN, prints phone URL
npm run build         # tsc --noEmit && vite build -> dist/
npm run build:single  # -> dist-single/ and release/VentureZaxc.html (one offline file)
npm run preview       # serves dist/ on :4173
```

URL-only tools: `?inspector` (Actions / Skills / Enemies pages), `?hitboxes` (all hit areas),
`?weaponselect-debug` (weapon rect overlay). Contact sheets: `build/enemy-debug/` (git-ignored).
Do not run `git checkout HEAD -- .` or `git reset --hard` here; commit small descriptive commits instead.

---

## Testing-only tools (remove before release)

| Tool | How it opens | Files |
| --- | --- | --- |
| **Asset Inspector** (actions, skills, enemies tabs) | `?inspector` | `src/scenes/InspectorScene.ts`, `src/ui/inspector.ts`, `src/skills/inspectorTab.ts`, `src/enemies/inspectorTab.ts`, panel CSS in `src/styles.css`, boot hook in `src/scenes/BootScene.ts`, scene wiring in `src/main.ts`, `src/systems/bus.ts` (`inspector:*`) |
| **Hitbox overlay** | `?hitboxes` (plus dev flags `tuning.showHitboxes` / `showGround`) | `src/scenes/GameScene.ts` (`hitboxOverlay`, `drawDebug`), `src/enemies/entity.ts` + `src/enemies/manager.ts` (`drawDebug`), `src/skills/system.ts` (`drawDebug`), `src/config/tuning.ts` |
| **SPAWN button** | button in the right-hand arc, or `K` | `config/controls.json` (`spawn` entry), `src/ui/dom.ts` (icon/build), `src/styles.css` (`[data-action='spawn']`), `src/systems/input.ts` (`KeyK`), `src/scenes/GameScene.ts` (`consume('spawn')`), `src/enemies/manager.ts` (`spawnExtra`) |
| **Weapon-rect overlay** | `?weaponselect-debug` | `src/ui/weaponSelect.ts` (`debug` class), `src/styles.css`, `config/weapon_select.json`, debug image writer in `tools/prepare-assets.mjs` |

The back button, the settings gear and the layout editor are real game features, not testing tools;
they share the octagon button style. SPAWN is still testing-only but is one of the draggable buttons.

---

## Where things are

| Path | What it is |
| --- | --- |
| `src/main.ts` | Phaser boot, scale config, creates `UI` + `WeaponSelect` |
| `src/scenes/BootScene.ts` | loads manifests/art (incl. enemies), builds actions + skill/enemy assets |
| `src/scenes/WeaponSelectScene.ts` | thin state that shows the selector and waits for `start` |
| `src/ui/weaponSelect.ts` | weapon-select DOM overlay: art layout, 4 hotspots, glow/pop, keys 1–4 / arrows / Enter |
| `src/ui/fullscreen.ts` | fullscreen + landscape lock helper (needs a user gesture) |
| `src/scenes/GameScene.ts` | rooms, player wiring, bow-arrow sprite, enemies, back/SPAWN, `?hitboxes` |
| `src/scenes/InspectorScene.ts` | asset inspector (frames, anchors, feet line, enemy hurtbox) |
| `src/entities/player.ts` | movement/attack state machine; sprite anchoring (`refBottom`, `frame.groundGap`, `anchorShift`) |
| `src/systems/assets.ts` | manifest loading (actions + projectiles), animation build, frame anchors |
| `src/systems/input.ts` | keyboard + touch intent (`K` spawn, `Esc` back) |
| `src/ui/dom.ts` | DOM touch pads (config-driven incl. SPAWN), back + settings buttons, rotate overlay, toast |
| `src/ui/hudLayout.ts` | HUD placement model: defaults from config, drag/clamp, opacity, Save/Load 1-2, `localStorage` |
| `src/ui/settingsModal.ts` | layout-only settings modal (drag panel, opacity slider, slots, reset, Esc/close) |
| `src/combat/target.ts` | `DamageableTarget` interface + `rectsOverlap` used by melee, arrows and skills |
| `src/enemies/*` | `types` / `config` / `assets` / `entity` (state machine) / `manager` / `healthBar` / `inspectorTab` |
| `src/config/tuning.ts` | plain feel constants (no tuning persistence, no debug panel) |
| `src/styles.css` | DOM UI (weapon select, HUD buttons, settings modal, room, rotate) |
| `config/*.json` | `controls`, `hud_layout`, `weapons`, `rooms`, `assets.override`, `skills`, `weapon_select`, `enemies` |
| `src/skills/*` | skill config, assets, progression, pooled system, HUD, inspector tab |
| `tools/prepare-assets.mjs` | art scan → `public/assets` + manifest (incl. `projectiles`) + report + UI art |
| `tools/prepare-skill-assets.mjs` | skill art mapping + `#00ff00` chroma-key/despill + downscale |
| `tools/prepare-enemy-assets.mjs` | enemy frame mapping, chroma clean, hurtbox/feet, config + contact sheets |
| `tools/bundle-single.mjs` | inlines JS/CSS/images/manifests into `release/VentureZaxc.html` |
| `docs/ENEMIES.md` | how `config/enemies.json` and the enemy pipeline work |
| `tools/phone.mjs`, `tools/png.mjs`, `tools/clean_frames.py` | LAN URL helper, PNG reader, frame cleanup |
| `AI Sessions md/` | raw logs, `index.md`, `TEMPLATE.md`, `journal.jsonl` |

Content folders at repo root stay as authored: `UI/`, `Backgrounds/`, `Characters Assets/`
(incl. `NEW Weapon NA/`, `Casting Actions/`), `Movements/`, `Effects/`, `Enemy Character Assets/`.

---

## Asset pipeline — the sharp edges

- Originals never move. `prepare-assets.mjs` copies to `public/assets/` with lowercase underscore names.
- **`UI` and `Enemy Character Assets` are skipped** by the `SKIP` set, so the weapon-select art and enemy
  frames are not mapped as player actions. Weapon art is copied by hand to
  `public/assets/ui/weapon/weapon_selection.png` and pinned in the cleanup `keep` set.
- **Filenames drive mapping.** Player weapon tokens (`sword`, `bow`, `claymore`, `polearm`, `spear`) win
  over the generic `Movements` art; action tokens are `run/jump/fall/dash/attack/idle/standing`.
- **Enemy names are parsed, never guessed** (`tools/prepare-enemy-assets.mjs`): text before
  `Standing/Running/Attacking/Jumping/Dying` = enemy id, last integer = frame, natural sort.
  Unrecognised names land in the report. One folder under `Enemy Character Assets/` = one enemy type.
- Enemy frames get the sampled green key removed (tolerance 40/channel + enclosed-pocket rule),
  green edge pixels peeled/despilled, a bake-time downscale only above 2.5× on-screen size, and a
  measured feet row + dense-body hurtbox. Output: `public/assets/enemies/<id>/<action>_NN.png`,
  `public/assets/enemies_manifest.json`, `config/enemies.json` (hand-edited hurtbox wins), magenta /
  dark-grey sheets in `build/enemy-debug/`, and an `ENEMIES` section in `assets_report.txt`.
- `SKIP` matches **directory names**, exact strings including spaces — currently `build`, `frames_clean`,
  `Casting Actions`, `Skill Projectiles`, `Skill Impact Effects`, `UI`, `Enemy Character Assets`.
- Multi-PNG actions become sorted frame lists. A single PNG is treated as a strip/grid and flagged
  `needs_confirmation` when ambiguous.
- `config/assets.override.json` keys on action id or source path. Current entries: `idle` (`resize: 0.434`,
  `offsetX: 8`) and the four `*_attack` actions at `scale: 1.43`.
- Anchors: `frames.json` per-frame `anchor` is preferred (`refBottom`/`groundGap`, `anchorX`);
  otherwise the opaque bbox bottom is used. `idle` is baked down ×0.434 so it matches movement pixels.
- **Standalone projectiles are manifest entries.** A PNG whose name contains `projectile` is recorded in
  `manifest.projectiles` and loaded as `vz:proj:<id>`, so `BootScene` and `bundle-single.mjs` need no
  special case. Enemy frames are their own manifest (`enemies_manifest.json`, key `enemy:<id>:<action>:<i>`).
- Weapon-select regions: `config/weapon_select.json` wins over auto-detection; `npm run assets` writes
  `build/ui-debug/weapon-select.png` with the rects drawn and numbered.

---

## What works

6 rooms with pixel-detected floors, lazy loading ±1, parallax/sway/ambient particles. Player run,
variable-height jump, double jump, coyote time, input buffering, ground/air dash, 4 weapons with
8-frame attacks, hit-stop/shake/juice, keyboard 1–4 weapon swap. Attacks are steerable. Weapon
selection is the first screen; last pick is only remembered for the highlight. **The first enemy
replaces the dummies**: exactly one leaps in from the right on every room entry (including room 1),
chases the player (`run` frames), stops at `attackRange`, plays one `attack` clip per cooldown and
lands melee damage at `attackHit` if the player body is in front and in the swing band. It is hit
only on its measured body box (never the spear or empty space) by melee, the real bow arrow and all
three skills, shows a themed health bar with a ghost drain, plays its Dying frames then fades, and
never respawns. SPAWN/`K` adds up to `maxEnemies` (5); allies queue ~40 px apart. The player has
`playerMaxHp` HP with i-frames, knockback and a red hit flash, a top-left HP bar, and a defeat fade
back to the weapon selector. A dash through a swing is a dodge: no damage, and a small `Dodge!`
label pops beside the player and dissolves. Enemy hurtbox outlines only draw with `?hitboxes`. Jump art is loaded but unused by the brain. The back button
/`Esc` tears the game down (enemies, projectiles, arrows, particles, bus subs, player) and returns to
the weapon selector; picking again starts a fresh room 1 with no reload and no duplicated listeners.
DOM touch pads from `config/controls.json` (move + action + 3-button skill arc + SPAWN), rotate
overlay, toast, room indicator. **Settings gear (top-right) opens a layout-only modal**: all 11 HUD
buttons (Back, Setting, Spawn, Move L/R, Skill 1-3, Jump, Dash, Basic Attack) sit at the positions
measured from `Default Buttons.png`, can be dragged (clamped on-screen, resizable/rotatable), get a
cyan edit rim, and share a live 30-100 % opacity slider. Save 1 / Save 2 persist position + opacity in
`localStorage`; Load 1 / Load 2 re-apply instantly; Reset restores the measured defaults. Gameplay is
paused (`scene.pause`) and input locked (`input.lock`) while the modal is open, so no swing, dash,
skill or movement fires. The panel itself is draggable by its title bar so buttons underneath stay
reachable on short phones. `dist/` and the offline release were rebuilt Dec 2.

---

## Open threads

1. **Weapon panel order is an assumption**: sword/bow/polearm/claymore left→right, from the requested
   brief, not OCR. Check `?weaponselect-debug` and edit `config/weapon_select.json` if a panel is wrong.
2. **Phone layout verified, ergonomics not**: in headless Edge at 844×390 and 720×340 no HUD button
   leaves the screen, the panel drags, the slider taps and Load/Save work. Still unverified: real iOS
   Safari, haptics, safe-area insets, fullscreen/orientation from the selector. Use `npm run phone`.
   At 390 px height the Dash and Skill 1 boxes just touch (percent Y compresses the arc); watch it on
   a real phone and nudge `config/hud_layout.json` if it reads badly.
3. **`release/VentureZaxc.html` is current** (Dec 2, 26.64 MB) but was only string-checked, not launched
   from `file://` — open it once to confirm it boots offline.
4. **Unsaved drags are session-only**: leaving the editor without Save keeps the layout until reload,
   then the last saved slot (or defaults) comes back. This is deliberate; no auto-save slot exists.
5. **`.gitignore` currently only ignores `build/`. `node_modules`, `dist/`, `dist-single/`, and session
   logs remain tracked** until intentionally untracked.
6. **Pages deploy**: re-deploy `dist` and verify `/assets/enemies_manifest.json`,
   `/assets/enemies/first_enemy/idle_01.png`, `/assets/ui/weapon/weapon_selection.png`.
7. **Enemy behaviours**: `melee` (chase + swing) is active and tunes through `moveSpeed`,
   `attackRange`, `attackCooldown`, `attackHit`, `damage` in `config/enemies.json`. Jump art still has
   no logic, and feet variance is idle 7 px / run 21 px — eyeball the run cycle in motion.
8. **Progression wiring**: `unlockSkill`/`lockSkill`/`isUnlocked` are ready; `unlockAllForTesting` is a
   code constant set to `true` until a story/encounter flow unlocks skills.

---

## Decisions (and why)

- **Surgical revert, not a reset** (Nov 30): HEAD `1588c28` predated the Nov 29 weapon migration, so
  `git checkout HEAD -- .` would have deleted it. Only the skills code was removed.
- **New 8-frame attacks replace the old 6-frame sets** rather than merging: name-token grouping would
  otherwise have produced 14-frame actions playing both animations.
- **`frames.json` anchors over bbox**: per-frame feet heights vary, and bbox alignment jittered.
- **Idle art baked to 0.434** instead of runtime downscale: NEAREST + 3.5:1 aliases badly.
- **Cloudflare Pages points at `dist`** with build `npm run build`; the earlier breakage was Pages
  serving the repo root (`/src/main.ts` as `video/mp2t`).
- **Logs are archive; this file is the interface.** Concatenating transcripts costs ~650k tokens.
- **Pierce fix is data + persistence, not a code path** (Dec 1): `skill_2/3` had `pierce: 1/3` and
  `src/skills/config.ts` reloaded old pierce values from localStorage. Both sources removed.
- **Settings removed wholesale** (Dec 1): the tuning panel, gear, backtick and saved overrides were
  deleted; that still holds — the Dec 2 settings modal is layout-only, no tuning controls.
- **HUD positions are data, not flexbox** (Dec 2): every button is absolutely positioned from
  `config/hud_layout.json` (percentages of `#hud-inner`, measured off `Default Buttons.png` at
  1056×624) and clamped by its own measured size. Sizes/shapes stay in CSS so no button art changed.
- **The gear is an inline pixel SVG** (Dec 2): a 16×16 rect-run path with `crispEdges`, so it stays
  sharp at every `--btn` size and needs no asset-pipeline or single-file-build handling.
- **The editor pauses the scene and locks input** (Dec 2): `scene.pause()` + `input.lock()` stop the
  enemy, skills and keys; `hudLayout.editing` also short-circuits the HUD press handlers so a drag is
  never a combat input. Closing resumes and clears queued presses.
- **Only the HUD layout is persisted** (Dec 2): `localStorage` key `vz.hud.layout.v1` holds Save 1/2 +
  the last loaded slot; `tuning.ts` stays plain constants, so the Dec 1 "no saved settings" rule holds
  for everything except button positions/opacity.
- **The editor panel is draggable by its title bar** (Dec 2): on a 390 px-tall phone the bottom-centre
  panel covers part of the skill arc, and dragging is the cheapest way to keep buttons reachable.
- **Edit affordance is a rim + glow, not `outline`** (Dec 2): `clip-path` on the octagon buttons clips
  outlines entirely, so the editor uses an inset cyan rim on `.vz-face` plus a pulsing drop-shadow.
- **Weapon select is a DOM overlay, not a Phaser scene** (Dec 1): one 2172×724 picture, CSS hotspots,
  smooth filtering; the Phaser scene is only the state. `fit: contain` keeps the outer panels.
- **`?inspector` only** (Dec 1): the Inspector stays a hidden developer tool with no UI entry point.
- **Facing unlocks during attacks** (Dec 1): dropping the `facing` freeze makes swings steerable;
  casting still locks facing.
- **Projectiles are manifest entries, not hand-copied files** (Dec 1): keeps `unmapped=0` and stops the
  cleanup sweep from deleting the art.
- **Bow releases on the 05→06 boundary** (Dec 1): `hitTime` is `0.625`.
- **The real enemy replaces the training dummies** (Dec 1): a generic `DamageableTarget` interface now
  drives melee/arrow/skill hits, so nothing depends on dummy-specific code. Dummy HP bars, respawn and
  patrol were deleted with `src/skills/dummies.ts`.
- **Enemy mapping is name-driven and folder-scoped** (Dec 1): `First Enemy Attacking Frame 3` →
  `first_enemy/attack/3`; a future `Second Enemy Assets/` folder works with no code change. Bad names
  are reported, not guessed.
- **One fixed hurtbox measured from the dense body, anchored at the feet** (Dec 1): largest opaque
  component + 40 % row/column density + 10 % shrink excludes the spear shaft/tip and flames. The box is
  written to `config/enemies.json`; a hand-edited box wins (`null` re-measures).
- **Entrances are per-enemy config** (Dec 1): `leapIn` (default, Jumping frames on a short arc) and
  `riseUp` (masked rise from below ground with purple smoke). The enemy is unhittable until it lands.
- **Enemy per room, not persistent** (Dec 1): entering a room spawns a fresh one after the transition,
  leaving fades out the old one, and the cap is `maxEnemies` (5). SPAWN is the testing-only exception.
- **GameScene resets its fields in `create()`** (Dec 1): Phaser reuses the scene instance, so `ready`,
  `transitioning`, arrows and managers must be cleared or the old destroyed player renders on restart.
- **Testing-only tools are listed with their files** (Dec 1): `?inspector`, `?hitboxes`, SPAWN,
  `?weaponselect-debug` — so they can be stripped before release.
- **Enemy brain is a config-driven melee state machine** (Dec 1): the same `entering → idle ↔ run →
  attack` code serves every enemy; per-enemy `behavior`, speed, range, cooldown, hit fraction and
  damage live in `config/enemies.json`. Damage uses the existing body box and player `bodyRect`, so
  jumping out of the swing band avoids it.
- **Player HP lives in `tuning.ts`, not the enemy config** (Dec 1): `playerMaxHp` / `playerInvuln`
  are player feel constants; enemies only carry the damage they deal. Defeat reuses the existing
  back-to-selector teardown instead of adding a game-over scene.
- **A hit that lands mid-dash is a dodge** (Dec 1): `Player.takeHit()` checks `state === 'dash'`
  before HP and returns `false`, so every damage source gets the same rule. `GameScene` owns the
  `Dodge!` pop; the enemy only skips its hit feedback when `takeHit()` reports no damage.
- **Enemy debug outlines are opt-in** (Dec 1): `GameScene.drawDebug()` used to call
  `enemies.drawDebug()` unconditionally, so the orange hurtbox was always on screen. It now follows
  `?hitboxes` / `tuning.showHitboxes` like every other debug box.

---

## Next steps (pick one, then say so)

- Phone pass: real-device layout/ergonomics, fullscreen from the selector, orientation, safe areas.
- Rebuild `release/VentureZaxc.html` (`npm run build:single`) and launch it from `file://`.
- Re-deploy `dist` to Pages and verify the enemy manifest/art URLs.
- Verify the four weapon rects in `?weaponselect-debug` and fix `config/weapon_select.json` if needed.
- Add `.gitignore` (`node_modules/`, `dist/`, `dist-single/`, `.tmp-*`, `.wrangler/`) and untrack carefully.

## Keeping this file useful

At the end of each session: update **Status**, **What works**, **Open threads**, and **Decisions**;
append one JSON line to `AI Sessions md/journal.jsonl`. Keep this file under ~300 lines.
