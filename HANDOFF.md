# HANDOFF — VentureZaxc

**The one file an agent should read first.** It is the current truth about this repo, kept under ~300 lines.
Do **not** rewrite history here, and do **not** append — replace stale lines so this stays small.

- Raw conversation logs live in `AI Sessions md/` (Sessions 1–13). They are **archive, not input** —
  the early ones are 160k–650k tokens. Grep them, never read them whole. Session 8 covers weapon select /
  settings removal / steerable attacks / the bow arrow; Session 9 the first enemy, SPAWN/back and
  `?hitboxes`; Session 10 the settings gear and the button-layout editor; Session 11 the boss power
  (`power_1` art pass, charge/blast/projectile runtime, `?bosspower`); Session 12 is journal-only
  (boss presentation); Session 13 renamed the boss art/folder and id to `first_enemy_boss`.
- One-line decision history: `AI Sessions md/journal.jsonl`.
- Agent rules: `AGENTS.md`. Enemy config reference: `docs/ENEMIES.md`.

---

## Status — 2026-12-03

- Branch `main`, HEAD **`68a3010 "Rename First Enemy boss art and runtime id"`**, on top of `30dbdda
  "Version 1.4 Bug Fixes & Design QoL"`. The layout editor (drag, opacity, Save/Load 1-2, Reset), the
  boss-power pass (`Enemy Power 1/` art, pipeline, runtime, docs), the boss-presentation pass
  (feet sink, boss name + `boss: true`, top-centre boss bar, blast→projectile handoff) and the
  boss-name pass are committed. The boss-name pass renamed the source art/folder to
  `First Enemy Boss Assets`, moved the runtime id to `first_enemy_boss`, and rebuilt `dist/` plus
  `release/VentureZaxc.html`.
- **Weapon selection screen replaces the title screen** (`src/ui/weaponSelect.ts` +
  `src/scenes/WeaponSelectScene.ts`, art `UI/Weapon/weapon selector.png`).
- **Settings is layout-only**: the gear (top-right) opens *Customize Button Layout* — nothing else.
  No audio, graphics, keybind or tuning options; `src/config/tuning.ts` stays plain constants.
  Asset Inspector is still URL-only (`?inspector`).
- **HUD defaults come from `Default Buttons.png`**: measured at 1056x624 and stored as percentages of
  `#hud-inner` in `config/hud_layout.json`. Every HUD button is absolutely positioned from that data,
  clamped on-screen, and the layout + opacity persist in `localStorage` (`vz.hud.layout.v1`, last
  saved/loaded slot restored on launch). **Only these two save slots are persisted.**
- **The three training dummies are gone.** One `first_enemy_boss` — displayed as **Vharzok, the Voidbound
  Sovereign** and marked `boss: true` — enters per room from the right, runs at the player with its
  Running frames, swings its melee weapon in range, has a themed health bar plus a screen-fixed
  top-centre boss bar (name above a 420×10 bar, shared ghost drain), dies and fades. SPAWN (or `K`)
  adds more up to 5. The player now has HP, i-frames, knockback and a defeat → weapon-select flow.
  Back button (or `Esc`) returns to the weapon selector without reloading, repeatedly.
- Live: **venturezaxc.pages.dev** — Cloudflare Pages, build `npm run build`, output `dist`
  (last verified Nov 29, Session 5 — needs a re-deploy for this pass; `dist/` was rebuilt locally).
- Offline build: `release/VentureZaxc.html` rebuilt Dec 3, **28.17 MB** (29,536,442 bytes), contains
  the boss-name pass (`npm run build:single` passes; string-checked for the new name/fields only,
  not launched from `file://`).
- Main manifest: **8 actions** — `idle`, `run`, `jump`, `dash`, `bow_attack`, `claymore_attack`,
  `polearm_attack`, `sword_attack`, plus **1 projectile** (`bow_projectile`). Skills manifest: **3
  skills**. Enemies manifest: **1 enemy**, actions idle 3 / run 7 / attack 8 / jump 4 / die 6, plus
  `powers.power_1` charge 8 (body) / blast 3 (body) / projectile 3 (effect) / impact 9 (effect).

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
| **Boss power on a timer** | `?bosspower` (Power 1 every 3 s, ignores range/cooldown) | `src/enemies/powerConfig.ts` (`bossPowerTest`, `BOSS_POWER_INTERVAL`), `src/enemies/entity.ts` (`tryPower`, `land`) |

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
| `src/enemies/*` | `types` / `config` / `assets` / `entity` (state machine) / `manager` / `healthBar` / `bossBar` / `inspectorTab` |
| `src/enemies/powerConfig.ts` | power defaults, charge/blast/projectile fps, skill-3 impact timing, `?bosspower` flag |
| `src/enemies/powerSystem.ts` | pooled power projectiles (cap 8, depth 20) + impact effects, owned by the manager |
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
- **`Enemy Power N/` subfolders are scanned separately** and never as base actions, so their
  `Attack` words cannot merge into the enemy's `attack`. Folder → power id (`Enemy Power 1` →
  `power_1`), phrase → kind (`Attack Impact` first, then `Charging`/`Blasting`/`Projectile`),
  output `enemies/<id>/powers/<power>/<kind>_NN.png`, frames + boxes in `powers` of the manifest.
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
replaces the dummies**: one leaps in per room entry, chases with `run` frames, stops at
`attackRange`, plays one `attack` clip per cooldown and lands melee damage at `attackHit` if the
player is in front and in the swing band. It is hit only on its measured body box by melee, the bow
arrow and all three skills, shows a themed health bar with a ghost drain, plays Dying frames then
fades, and never respawns. SPAWN/`K` adds up to `maxEnemies` (5); allies queue ~40 px apart.
**Boss power `power_1`** pre-empts the chase when cooldown is ready, the player is alive and
220–700 px away: faces the player, charges 1.5 s (poise, pulsing glow), blasts 0.15 s, recovers
0.4 s. One projectile spawns on the blast clip's last frame at 45 % body height (jumpable), flies
at 300 px/s looping 3 frames at 12 fps, hit box = opaque bbox × 0.7. A dash through it dodges;
a real hit, the ground or leaving the screen removes it and plays the 9 impact frames at skill 3's
speed. First use is 2 s after landing; `?bosspower` fires it every 3 s. `footSink` 6 px mirrors the
player's `FOOT_SINK`; a living `boss` enemy shows the top-centre bar (`bossBar.ts`, owned by
`EnemyManager`; hides on death, retirement or room change). Player has HP, i-frames, knockback, a
red hit flash, a top-left HP bar, and a defeat fade back to the selector. A dash through a swing is
a dodge (`Dodge!` label). Enemy hurtbox outlines only draw with `?hitboxes`; jump art is loaded but
unused. Back/`Esc` tears everything down and returns to the selector; picking again starts a fresh
room 1 with no reload or duplicated listeners. DOM touch pads from `config/controls.json`, rotate
overlay, toast, room indicator. **Settings gear** opens the layout-only modal: all 11 HUD buttons
sit at measured positions, drag/clamp, cyan rim, 30–100 % opacity, Save/Load 1-2 in `localStorage`,
Reset. Gameplay pauses and input locks while open; panel drags by its title bar. `dist/` and
`release/VentureZaxc.html` were rebuilt for this pass.

---

## Open threads

1. **Weapon panel order is an assumption**: sword/bow/polearm/claymore left→right, from the brief,
   not OCR. Check `?weaponselect-debug` and edit `config/weapon_select.json` if a panel is wrong.
2. **Phone layout verified, ergonomics not**: headless Edge at 844×390 and 720×340 keeps all HUD
   buttons on-screen and Save/Load works. Still unverified: real iOS Safari, haptics, safe areas,
   fullscreen/orientation. At 390 px height Dash and Skill 1 just touch; nudge `config/hud_layout.json`.
3. **`release/VentureZaxc.html` is current** (Dec 3, 28.17 MB / 29,536,442 bytes) but only
   string-checked, not launched from `file://` — open it once to confirm offline boot.
4. **Unsaved drags are session-only**: leaving without Save keeps the layout until reload, then the
   last saved slot (or defaults) returns. Deliberate; no auto-save slot.
5. **`.gitignore` only ignores `build/`**; `node_modules`, `dist/`, `dist-single/` and session logs
   remain tracked until intentionally untracked.
6. **Pages deploy**: re-deploy `dist` and verify `/assets/enemies_manifest.json`,
   `/assets/enemies/first_enemy_boss/idle_01.png`, `/assets/ui/weapon/weapon_selection.png`.
7. **Enemy behaviours / progression**: `melee` tunes through `moveSpeed`, `attackRange`,
   `attackCooldown`, `attackHit`, `damage`; jump art has no logic; feet variance idle 7 / run 21.
   `unlockSkill`/`lockSkill`/`isUnlocked` are ready; `unlockAllForTesting` is `true` for now.
8. **Boss presentation not eyeballed**: blast 339×249 at ~0.99× and charge 201×153 are large; kept
   as-is. Run `?bosspower`, check the last-frame handoff, the 420 px top bar at 960×540/phone, and
   that the floating bar's name stays hidden.
9. **Power timings unverified on device**: charge 1.5 s / blast 0.15 s / 300 px/s; pool cap 8, impact fps from skill 3.

---

## Decisions (and why)

- **Surgical revert, not a reset** (Nov 30): HEAD `1588c28` predated the Nov 29 weapon migration, so
  `git checkout HEAD -- .` would have deleted it; only the skills code was removed. Applies to any
  cleanup: no `reset --hard` / `clean -fd` here.
- **Art choices** (Nov 29–30): the 8-frame sets replace the 6-frame ones (grouping would have produced
  14-frame actions playing both); `frames.json` anchors beat bbox (feet heights vary, bbox jittered);
  idle is baked to 0.434 rather than runtime-scaled (NEAREST + 3.5:1 aliases badly).
- **Logs are archive, this file is the interface** (~650k tokens to concatenate); **Pages points at
  `dist`** with build `npm run build` — the breakage was Pages serving the repo root.
- **Pierce fix is data only** (Dec 1): the `pierce` values in `config/skills.json` and the localStorage
  reload in `src/skills/config.ts` were both removed.
- **Settings removed wholesale** (Dec 1) and still gone: the Dec 2 modal is layout-only, `tuning.ts` is
  plain constants, and only the HUD layout persists (`vz.hud.layout.v1`: Save 1/2 + last slot).
- **UI** (Dec 1–2): weapon select is a DOM overlay over one 2172×724 picture with CSS hotspots
  (`fit: contain` keeps the outer panels), the Phaser side only holds state; `?inspector` stays URL-only;
  HUD buttons are positioned from `config/hud_layout.json` percentages clamped by measured size, sizes
  and shapes left in CSS; the gear is an inline 16×16 pixel SVG (`crispEdges`, no pipeline work); the
  layout editor uses an inset cyan rim (`clip-path` clips `outline`), drags by its title bar (a 390 px
  phone would otherwise cover the skill arc), and pauses the scene + locks input so a drag is never a
  combat input.
- **Combat feel** (Dec 1): facing unlocks during attacks (swings steer, casting still locks) and the bow
  releases on the 05→06 boundary (`hitTime` 0.625); a mid-dash hit is a dodge because
  `Player.takeHit()` returns `false` before HP, so every damage source shares the rule; player HP lives
  in `tuning.ts` while enemies carry only their damage; defeat reuses the back-to-selector teardown.
- **Enemies** (Dec 1): the real enemy replaces the dummies behind a generic `DamageableTarget`
  interface; mapping is name-driven and folder-scoped (bad names reported, never guessed); one fixed
  hurtbox measured from the dense body, feet-anchored, hand-editable in config; one config-driven
  `entering → idle ↔ run → attack` brain sharing the existing body box (jump out of the swing band);
  per-enemy entrances (`leapIn` / `riseUp`, unhittable until landing); one enemy per room, cap
  `maxEnemies`; debug outlines follow `?hitboxes`; `GameScene.create()` must reset its fields because
  Phaser reuses the instance.
- **Projectiles are manifest entries** (Dec 1), which keeps `unmapped=0` and stops the cleanup sweep
  deleting the art; **testing-only tools are listed with their files** (`?inspector`, `?hitboxes`,
  SPAWN, `?weaponselect-debug`) so they can be stripped before release.

- **Boss powers are a subfolder + manifest section, not more actions** (Dec 2): `Enemy Power N/` is
  scanned separately so its `Attack` words cannot merge into `attack`, and the frames get their own
  `powers` block + `enemy:<id>:<power>:<kind>:<i>` keys. `powers` is a list in config, so a new
  power is data + art, no code change.
- **Body vs effect is per-kind config** (Dec 2): `kinds.<kind>.type` (`body` feet-aligned /
  `effect` centred) plus `kinds.<kind>.scale` mean a wrong guess is a one-line JSON edit, not code.
- **Impact speed is read from skill 3** (Dec 2): `src/enemies/powerConfig.ts` uses
  `skills.skill_3.visuals.impact.targetDuration` + `impactSpeed` with the same clamp/formula as
  `SkillSystem.spawnImpact`, so the boss impact matches skill 3 and never drifts from a hardcoded number.
- **Charge is poise, not a stun lock** (Dec 2): `Enemy.hit()` zeroes knockback while `state === 'charge'`
  but still applies damage and the white flash, so interrupting a charge is rewarded without moving it.
- **Power projectiles live in the EnemyManager** (Dec 2): `PowerSystem` owns the pool (cap 8, depth 20,
  whole-pixel draws) and its impacts, so room change, retirement, defeat and the back-button teardown
  all clear through `manager.clear()` / `manager.destroy()` instead of per-enemy bookkeeping.
- **Enemy feet use the player's sink, not a new measurement** (Dec 2): every enemy frame's lowest
  opaque pixel already lands on `groundY`, while the player adds `FOOT_SINK = 6` so the soles sit in
  the grass. `footSink: 6` mirrors that exact value rather than re-measuring feet; per-enemy override
  stays available in config. No asset rebuild was needed.
- **Blast fires on the last frame, aligned on X + size only** (Dec 2): `blast_03`'s art already shows
  the shot leaving, so spawning at frame 1 duplicated it; the shot now spawns at `blastTime×(n-1)/n`
  (~0.1 s for 3 frames). `spawnOffset.x` 140 + `kinds.projectile.scale` 1.1 line up with that head,
  but `y` stays the default 45 % body height so the shot remains jumpable — matching the art's head
  height (~139 px up) would have made dash the only dodge, which the user declined.
- **Boss gets both bars** (Dec 2): the screen-fixed top-centre bar (`bossBar` config, name above it)
  is added alongside the existing floating mini-bar; the mini-bar's own name auto-hides because the
  new name is wider than its budget. `boss: true` is config, so extras spawned with SPAWN inherit the
  top bar too (lowest-uid living boss owns it). The boss-name pass moved the id to
  `first_enemy_boss` and renamed the source folder to `First Enemy Boss Assets`.

---

## Next steps (pick one, then say so)

- Phone pass: real-device layout/ergonomics, fullscreen from the selector, orientation, safe areas.
- Launch the current `release/VentureZaxc.html` from `file://` and confirm it boots offline.
- Re-deploy `dist` to Pages and verify the enemy manifest/art URLs.
- Verify the four weapon rects in `?weaponselect-debug` and fix `config/weapon_select.json` if needed.
- Eyeball the boss in motion with `?bosspower`: charge warning, blast size, jump/dash fairness,
  the frame-3→projectile handoff, feet on the grass (`?hitboxes`) and the top-centre bar; tune
  `config/enemies.json` `powers[0]`, `kinds.*.scale`, `footSink` or `bossBar`.
- Add `.gitignore` (`node_modules/`, `dist/`, `dist-single/`, `.tmp-*`, `.wrangler/`) and untrack carefully.

## Keeping this file useful

At the end of each session: update **Status**, **What works**, **Open threads**, and **Decisions**;
append one JSON line to `AI Sessions md/journal.jsonl`. Keep this file under ~300 lines.
