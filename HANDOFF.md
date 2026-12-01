# HANDOFF — VentureZaxc

**The one file an agent should read first.** It is the current truth about this repo, kept under ~300 lines.
Do **not** rewrite history here, and do **not** append — replace stale lines so this stays small.

- Raw conversation logs live in `AI Sessions md/` (Sessions 1–9). They are **archive, not input** —
  the early ones are 160k–650k tokens. Grep them, never read them whole. Session 8 covers weapon select /
  settings removal / steerable attacks / the bow arrow; Session 9 covers the first enemy, SPAWN/back and
  `?hitboxes`.
- One-line decision history: `AI Sessions md/journal.jsonl`.
- Agent rules: `AGENTS.md`. Enemy config reference: `docs/ENEMIES.md`.

---

## Status — 2026-12-01

- Branch `main`, base commit **`1495a47 "Version 1.3 Bug fixes & minor addition"`**, plus uncommitted work:
  first enemy (replaces the dummies), SPAWN + back buttons, `?hitboxes`, Inspector Enemies page.
- **Weapon selection screen replaces the title screen** (`src/ui/weaponSelect.ts` +
  `src/scenes/WeaponSelectScene.ts`, art `UI/Weapon/weapon selector.png`).
- **No settings UI and no tuning persistence**: `src/config/tuning.ts` is plain constants.
  Asset Inspector is URL-only (`?inspector`).
- **The three training dummies are gone.** One `first_enemy` enters per room from the right, runs at
  the player with its Running frames, swings its melee weapon in range, has a themed health bar,
  dies and fades. SPAWN (or `K`) adds more up to 5. The player now has HP, i-frames, knockback and
  a defeat → weapon-select flow.
  Back button (or `Esc`) returns to the weapon selector without reloading, repeatedly.
- Live: **venturezaxc.pages.dev** — Cloudflare Pages, build `npm run build`, output `dist`
  (last verified Nov 29, Session 5 — needs a re-deploy for this pass).
- Offline build: `release/VentureZaxc.html` rebuilt Dec 1 (27 MB), self-contained — all 28 enemy
  frames + weapon-select art inlined as data URIs, no leftover local refs.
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

The back button is a real game feature, not a testing tool, but it shares the octagon button style.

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
| `src/ui/dom.ts` | DOM touch pads (config-driven incl. SPAWN), back button, rotate overlay, toast |
| `src/combat/target.ts` | `DamageableTarget` interface + `rectsOverlap` used by melee, arrows and skills |
| `src/enemies/*` | `types` / `config` / `assets` / `entity` (state machine) / `manager` / `healthBar` / `inspectorTab` |
| `src/config/tuning.ts` | plain feel constants (no localStorage, no debug panel) |
| `src/styles.css` | DOM UI (weapon select, pads, back/SPAWN buttons, room, rotate) |
| `config/*.json` | `controls`, `weapons`, `rooms`, `assets.override`, `skills`, `weapon_select`, `enemies` |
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
overlay, toast, room indicator. Single-file offline build is current as of Dec 1 and self-contained.

---

## Open threads

1. **Weapon panel order is an assumption**: sword/bow/polearm/claymore left→right, from the requested
   brief, not OCR. Check `?weaponselect-debug` and edit `config/weapon_select.json` if a panel is wrong.
2. **New buttons unverified on a phone**: SPAWN/back placement, touch ergonomics, fullscreen/orientation
   from the selector, haptics, safe-area insets, iOS Safari. Use `npm run phone`.
3. **`release/VentureZaxc.html` is current** but was verified by inspecting the inlined manifests, not
   by launching it from `file://` in a browser.
4. **`.gitignore` currently only ignores `build/`. `node_modules`, `dist/`, `dist-single/`, and session
   logs remain tracked** until intentionally untracked.
5. **Pages deploy**: re-deploy `dist` and verify `/assets/enemies_manifest.json`,
   `/assets/enemies/first_enemy/idle_01.png`, `/assets/ui/weapon/weapon_selection.png`.
6. **Enemy behaviours**: `melee` (chase + swing) is active and tunes through `moveSpeed`,
   `attackRange`, `attackCooldown`, `attackHit`, `damage` in `config/enemies.json`. Jump art still has
   no logic, and feet variance is idle 7 px / run 21 px — eyeball the run cycle in motion.
7. **Progression wiring**: `unlockSkill`/`lockSkill`/`isUnlocked` are ready; `unlockAllForTesting` is a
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
- **Settings removed wholesale** (Dec 1): no gear, no panel, no backtick, no saved overrides.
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

- Phone pass: SPAWN/back placement, touch, fullscreen from the selector, orientation, safe areas.
- Launch `release/VentureZaxc.html` from `file://` once to confirm the current offline build boots.
- Re-deploy `dist` to Pages and verify the enemy manifest/art URLs.
- Verify the four weapon rects in `?weaponselect-debug` and fix `config/weapon_select.json` if needed.
- Add `.gitignore` (`node_modules/`, `dist/`, `dist-single/`, `.tmp-*`, `.wrangler/`) and untrack carefully.

## Keeping this file useful

At the end of each session: update **Status**, **What works**, **Open threads**, and **Decisions**;
append one JSON line to `AI Sessions md/journal.jsonl`. Keep this file under ~300 lines.
