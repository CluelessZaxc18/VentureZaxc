# HANDOFF — VentureZaxc

**The one file an agent should read first.** It is the current truth about this repo, kept under ~300 lines.
Do **not** rewrite history here, and do **not** append — replace stale lines so this stays small.

- Raw conversation logs live in `AI Sessions md/` (files for 1–11 and 13–15; 12 and 16–19 are
  journal-only). They are **archive, not input** — the early ones are 160k–650k tokens. Grep them,
  never read them whole; `index.md` summarises each. Session 11 added the boss power, 13 renamed the
  boss to `first_enemy_boss`, 14 removed Background Landscape 1, 15 added the two mobs and the areas
  system, 16 added potions, the potion HUD buttons, the drink actions and the boss 25 % phase, 17
  fixed the phase art sizing/timings and the drink scale and added the 60 fps cap + `?fps`, 18
  replaced Stamina with Mana and made the view full-bleed, 19 anchored the ground, added `?ground` +
  the headless ground check, passive mana regen and a slower run.
- One-line decision history: `AI Sessions md/journal.jsonl`.
- Agent rules: `AGENTS.md`. Enemy config reference: `docs/ENEMIES.md`.

---

## Status — 2026-12-04

- Branch `main`, HEAD **`809928c "Version 1.6"`**, level with `origin/main`; sessions 17–18 are in it
  (phase sizing/timings, drink resize, 60 fps + `?fps`, stamina→mana, full-bleed camera).
- **Session 19 is uncommitted**: the background is now ground-anchored at every view width (the
  phone-only floating fix), `?ground` + `tools/check-ground.mjs`, passive mana regen, run speed
  430→360, rebuilt `dist/`, `dist-single/` and release.
- **Settings is layout-only**: the gear opens *Customize Button Layout* — nothing else; `tuning.ts`
  stays plain constants, Inspector is `?inspector`.
- **HUD defaults come from `Default Buttons.png`**: percentages of `#hud-inner` in
  `config/hud_layout.json`, clamped, layout + opacity in `localStorage` (`vz.hud.layout.v1`). **12
  draggable buttons** (back, settings, left, right, both potions, dash, jump, attack, skill_1–3);
  potions sit left of Dash (47.5/59.5 %, 87.1 % y), round, 62 % size, badge on the rim.
- **Areas replaced one-enemy-per-room.** `config/areas.json` lists 5 areas ending with the boss
  `first_enemy_boss` (Vharzok, the Voidbound Sovereign); progress is in-memory and resets on defeat/Back.
- **Two mobs**: `voidclaw_stalker` (120 HP, 72 px/s, `footSink` 6) and `voidshard_wraith` (84 HP,
  96 px/s, 14 px hover + bob); both 80 % of the player's height, boss 360 HP with a top-centre bar.
- **Potions & mana** (`config/pickups.json`): drops, cap, radius, drink timing and effects are all
  config; healing restores 20 % HP, mana refills the 100-point pool and starts a 60 s 10 % cost cut.
  Passive regen is `mana.regen` there: 3 % of max every 0.5 s. See What works for the behaviour.
- **Full-bleed camera** (`src/systems/viewport.ts`): `RESIZE` canvas, each scene zooms so 540 world
  units fill the window height and the 960 playfield stays centred; wide screens show more background.
  HP/mana bars stay at the playfield's left edge (the DOM back button owns the screen corner).
- **Ground is world-anchored** (`src/systems/rooms.ts`): the baked background is placed so its grass
  row is painted on the room's `groundY` at every view width. The row is the `config/rooms.json`
  `groundY` mapped at the reference 16:9 scale, so `bg.y` at 16:9 is still exactly 270 (desktop
  framing untouched) and `paintedGroundY` equals `groundY` on every aspect.
- **Boss phase** (`phases[0]` in `config/enemies.json`): at 25 % HP the boss goes immune/inert, plays
  `powering_up` (9 frames @ 6 fps = 1.5 s, idle→Unfazed body size), then loops `unfazed` (5 frames,
  `unfazed.hold` 8 s) before resuming. Exactly once per life.
- **Performance pass (Steps 0–2)**: 60 fps cap, `?fps` overlay, dirty HP/boss bars, pooled `Juice`,
  batched motes. Visuals unchanged; real-phone FPS still unmeasured.
- Live **venturezaxc.pages.dev** (Cloudflare Pages, build `npm run build`, output `dist`; last deployed
  Nov 29, **not since**). Offline `release/VentureZaxc.html` rebuilt Dec 4, **30,979,249 bytes**
  (29.5 MB); `npm run build` and `npm run build:single` both pass. Headless checks: boot → weapon
  select → game, mana drink + surge, skill cost, enemies/death/back/restart (`build/smoke.mjs`), and
  `tools/check-ground.mjs` (painted ground and feet on `groundY` at 2340×1080, 844×390, 1280×720,
  including after a resize); mana regen 40→52 in 2.5 s, clamped at max, no tick while paused. Not
  played by hand.
- Main manifest: **10 actions** (`idle`, `run`, `jump`, `dash`, the four `*_attack`, `healing_drink`,
  `mana_drink`), **1 projectile**, **5 backgrounds**, **2 items** (`healing_potion`, `mana_potion`),
  **3 skills** (cost 5 / 10 / 15 % max mana). Enemies: **3** — the boss (idle 3 /
  run 7 / attack 8 / jump 4 / die 6, `powering_up` 9, `unfazed` 5, `power_1` 8/3/3/9), Stalker
  run 6 / attack 8 / die 5, Wraith run 6 / attack 8 / die 5.

Stack: Vite 8 + TypeScript 5.9 + Phaser 4.2, 960×540 playfield on a `RESIZE` canvas (camera fit), mobile-landscape first, NEAREST pixel art. No framework, no test suite, no linter.

---

## Build & run

```bash
npm install
npm run assets        # player art + skills + enemies + items -> public/assets + manifests + reports
npm run dev           # http://localhost:5173  (predev runs assets first)
npm run phone         # dev server on LAN, prints phone URL
npm run build         # tsc --noEmit && vite build -> dist/
npm run build:single  # -> dist-single/ and release/VentureZaxc.html (one offline file)
npm run preview       # serves dist/ on :4173
```

URL-only tools: `?inspector` (Actions / Skills / Enemies / Items pages), `?hitboxes` (all hit areas),
`?weaponselect-debug` (weapon rect overlay), `?fps` (FPS/GPU/canvas overlay), `?ground` (world ground
line + a tick at every character's feet).
Contact sheets: `build/enemy-debug/`, `build/item-debug/` (both git-ignored). Do not run `git checkout HEAD -- .` or `git reset --hard` here; commit small
descriptive commits instead.

---

## Testing-only tools (remove before release)

| Tool | How it opens | Files |
| --- | --- | --- |
| **Asset Inspector** (actions, skills, enemies, items tabs) | `?inspector` | `src/scenes/InspectorScene.ts`, `src/ui/inspector.ts`, `src/skills/inspectorTab.ts`, `src/enemies/inspectorTab.ts`, `src/items/inspectorTab.ts`, panel CSS in `src/styles.css`, boot hook in `src/scenes/BootScene.ts`, scene wiring in `src/main.ts`, `src/systems/bus.ts` (`inspector:*`) |
| **Hitbox overlay** | `?hitboxes` (plus dev flags `tuning.showHitboxes` / `showGround`) | `src/scenes/GameScene.ts` (`hitboxOverlay`, `drawDebug`), `src/enemies/entity.ts` + `src/enemies/manager.ts` (`drawDebug`), `src/skills/system.ts` (`drawDebug`), `src/config/tuning.ts` |
| **Weapon-rect overlay** | `?weaponselect-debug` | `src/ui/weaponSelect.ts` (`debug` class), `src/styles.css`, `config/weapon_select.json`, debug image writer in `tools/prepare-assets.mjs` |
| **Boss power on a timer** | `?bosspower` (Power 1 every 3 s, ignores range/cooldown) | `src/enemies/powerConfig.ts` (`bossPowerTest`, `BOSS_POWER_INTERVAL`), `src/enemies/entity.ts` (`tryPower`, `land`) |
| **FPS / GPU overlay** | `?fps` | `src/dev/fps.ts` (`installFpsOverlay`), installed from `src/main.ts` |
| **Ground line + feet ticks** | `?ground` | `src/dev/ground.ts` (`drawGroundOverlay`), drawn from `src/scenes/GameScene.ts` (`drawDebug`), feet from `src/entities/player.ts` (`footY`) and `src/enemies/entity.ts` + `manager.ts` (`footY`, `feetMarks`); checked by `tools/check-ground.mjs` |

The back button, the settings gear and the layout editor are real features sharing the octagon style;
the Spawn button was removed in Session 15, so the HUD is 12 draggable buttons.

---

## Where things are

| Path | What it is |
| --- | --- |
| `src/main.ts` | Phaser boot, 60 fps cap, `RESIZE` scale config, creates `UI` + `WeaponSelect`, `?fps` hook |
| `src/dev/fps.ts` | `?fps` diagnostic badge: actual FPS, renderer/GPU, canvas vs CSS size |
| `src/dev/ground.ts` | `?ground` overlay: world ground line + a 1 px cross at each character's feet |
| `src/systems/viewport.ts` | `fitView(cam)`: full-bleed camera zoom, playfield-centring scroll, visible world rect |
| `src/combat/mana.ts` | `ManaPool`: 100 max, skill cost fractions, potion refill + timed cost-reduction buff |
| `src/scenes/BootScene.ts` | loads manifests/art (incl. enemies + items), builds actions + skill/enemy/item assets |
| `src/scenes/WeaponSelectScene.ts` + `src/ui/weaponSelect.ts` | selector state, then DOM overlay: art layout, 4 hotspots, glow/pop, keys 1–4 / arrows / Enter |
| `src/ui/fullscreen.ts` | fullscreen + landscape lock helper (needs a user gesture) |
| `src/scenes/GameScene.ts` | rooms, areas+gate, player wiring, bow-arrow sprite, enemies, pickups, inventory, mana + bars, camera fitting, back, `?hitboxes` |
| `src/scenes/InspectorScene.ts` | asset inspector (frames, anchors, feet line, enemy hurtbox, item icons) |
| `src/entities/player.ts` | movement/attack/drink state machine; sprite anchoring (`refBottom`, `frame.groundGap`, `anchorShift`) |
| `src/systems/assets.ts` | manifest loading (actions + projectiles + items), animation build, frame anchors |
| `src/systems/input.ts` | keyboard + touch intent (`Esc` back, `H` heal, `B` mana) |
| `src/ui/dom.ts` | DOM touch pads (config-driven), potion buttons + badges, back + settings buttons, rotate overlay, toast |
| `src/ui/hudLayout.ts` | HUD placement model: defaults from config, drag/clamp, opacity, Save/Load 1-2, `localStorage` |
| `src/ui/settingsModal.ts` | layout-only settings modal (drag panel, opacity slider, slots, reset, Esc/close) |
| `src/combat/target.ts` | `DamageableTarget` interface + `rectsOverlap` used by melee, arrows, skills and pickups |
| `src/enemies/*` | `types` / `config` / `assets` / `entity` (state machine + phase) / `manager` (area waves, death hook) / `healthBar` / `bossBar` / `inspectorTab` |
| `src/areas/*` | typed `config/areas.json` + in-memory cleared-area set (area index = room index) |
| `src/items/*` | `config` (typed `config/pickups.json` + weighted roll), `assets` (icons), `inventory`, `pickups` (world drops), `drink` (clip timing), `inspectorTab` |
| `src/ui/areaLock.ts` | `[Area not Cleared]` line above the room indicator (1.2 s + fade, cooldown) |
| `src/enemies/powerConfig.ts` + `powerSystem.ts` | power defaults/timings and `?bosspower`; pooled projectiles (cap 8) + impacts, owned by the manager |
| `src/config/tuning.ts` | plain feel constants (no tuning persistence, no debug panel) |
| `src/styles.css` | DOM UI (weapon select, HUD buttons, potion badge, settings modal, room, rotate) |
| `config/*.json` | `controls`, `hud_layout`, `weapons`, `rooms`, `assets.override`, `skills`, `weapon_select`, `enemies`, `areas`, `pickups` |
| `src/skills/*` | skill config, assets, progression, pooled system, HUD, inspector tab |
| `tools/prepare-assets.mjs` | art scan → `public/assets` + manifest (incl. `projectiles`) + report + UI art; owns the drink actions |
| `tools/prepare-skill-assets.mjs` | skill art mapping + `#00ff00` chroma-key/despill + downscale |
| `tools/prepare-enemy-assets.mjs` | enemy frame mapping, chroma clean, hurtbox/feet, power + phase groups, config + contact sheets |
| `tools/prepare-item-assets.mjs` | `Item/` step: chroma clean, icon/drink groups, `manifest.items`, `ITEMS` report, contact sheets |
| `tools/enemy-mobs.mjs` | `Enemy Mobs/` type/name table and its action words (mob step of the pipeline) |
| `tools/bundle-single.mjs` | inlines JS/CSS/images/manifests (incl. items) into `release/VentureZaxc.html` |
| `docs/ENEMIES.md` | how `config/enemies.json` and the enemy pipeline work |
| `tools/check-ground.mjs` | headless CDP check: painted ground + feet on `groundY` at 2340×1080, 844×390 and 1280×720, before and after a resize (needs `npm run preview`) |
| `tools/phone.mjs`, `tools/png.mjs`, `tools/clean_frames.py` | LAN URL helper, PNG reader/writer, frame cleanup |
| `AI Sessions md/` | raw logs, `index.md`, `TEMPLATE.md`, `journal.jsonl` |

Content folders at repo root stay as authored: `UI/`, `Backgrounds/`, `Characters Assets/`
(incl. `NEW Weapon NA/`, `Casting Actions/`), `Movements/`, `Effects/`, `Item/`, `Enemy Character Assets/`.

---

## Asset pipeline — the sharp edges

- Originals never move. `prepare-assets.mjs` copies to `public/assets/` with lowercase underscore names.
- **`UI`, `Item` and `Enemy Character Assets` are skipped** by the `SKIP` set (exact directory names),
  so the player-action mapping never sees those files. Weapon art is copied by hand to
  `public/assets/ui/weapon/weapon_selection.png` and pinned in the cleanup `keep` set.
- **Filenames drive mapping.** Player weapon tokens (`sword`, `bow`, `claymore`, `polearm`, `spear`) win
  over the generic `Movements` art; action tokens are `run/jump/fall/dash/attack/idle/standing`.
  `drinking healing potion` / `drinking mana potion` are checked **first** and become
  `healing_drink` / `mana_drink` (5 frames each, fps 10) so they can never fall into attack/idle.
- **Enemy names are parsed, never guessed** (`tools/prepare-enemy-assets.mjs`): text before
  `Standing/Running/Attacking/Jumping/Dying` = enemy id, last integer = frame, natural sort.
  Unrecognised names land in the report. One folder under `Enemy Character Assets/` = one enemy type.
- **`Enemy Power N/` folders** are scanned separately and never as base actions. Inside them,
  `Powering Up` / `Unfazed` are matched **before** the power kinds and become the boss phase actions
  `powering_up` (9 frames) / `unfazed` (5 frames), body poses measured and feet-anchored like idle.
  Everything else maps to `charge/blast/projectile/impact` (`Attack Impact` first).
- **`Enemy Mobs/` has its own step** (`tools/enemy-mobs.mjs`): the prefix before the action word picks
  the type from a table (`First Enemy Mob` → `voidclaw_stalker`) and the word picks the clip.
- **`Item/` has its own step** (`tools/prepare-item-assets.mjs`): one subfolder per item, or one flat
  `Item/<Thing>.png`; names containing `Drink` are the drink group, everything else the icon
  (first file wins). The current tree is **two flat PNGs, no Drink group**, so each item's
  `drinkAction` points at the `Movements/` player action and the report records the fallback.
  Frames are ordered by the integer in the name. Output: `public/assets/items/<id>/icon.png`,
  `manifest.items`, an `ITEMS` report section and `build/item-debug/` sheets.
- Enemy frames get the sampled green key removed (tolerance 40/channel + enclosed-pocket rule), green
  edge pixels peeled/despilled (3 passes; 14 on powers), a bake-time downscale only above 2.5× on-screen
  size, and a measured feet row + dense-body hurtbox. Phase clips get an extra step **before** that bake:
  every frame is resized from the original art to `phaseBodyTarget()` (`PHASE_BODY` in
  `tools/prepare-enemy-assets.mjs`), so `powering_up` ramps 1.0→1.5× `targetBodyH` and `unfazed` holds
  1.5×. Output: `public/assets/enemies/<id>/<action>_NN.png`, `enemies_manifest.json`,
  `config/enemies.json` (hand-edited hurtbox and `phases` win), sheets in `build/enemy-debug/`, and an
  `ENEMIES` section in `assets_report.txt`.
- **The two drink clips are the only player art on `#00ff00`.** `prepare-assets.mjs` keys them after
  any resize through the shared `tools/chroma.mjs` and reports `CHROMA healing_drink: removed=…
  greenEdgeLeft=0` (and the same for `mana_drink`); every other action is already transparent.
- Multi-PNG actions become sorted frame lists; a single PNG is treated as a strip/grid and flagged
  `needs_confirmation` when ambiguous.
- `config/assets.override.json` keys on action id or source path, plus an `items` block keyed by item id
  (`facing`, `scale`). Current entries: `idle` (`resize: 0.434`, `offsetX: 8`), both drink actions at
  `resize: 0.78`, the four `*_attack` actions at `scale: 1.43`, and both potions at `facing: right`,
  `scale: 1`.
- Anchors: `frames.json` per-frame `anchor` is preferred (`refBottom`/`groundGap`, `anchorX`);
  otherwise the opaque bbox bottom is used. `idle` is baked down ×0.434 so it matches movement pixels.
- **Standalone projectiles and items are manifest entries.** A PNG whose name contains `projectile`
  goes into `manifest.projectiles`; item icons/drink frames go into `manifest.items`, all loaded as
  `vz:proj:<id>` / `item:<id>:icon` / `item:<id>:drink:<i>`, so `BootScene` and `bundle-single.mjs`
  need no extra manifest file. Enemy frames are their own manifest (`enemies_manifest.json`).
- Weapon-select regions: `config/weapon_select.json` wins over auto-detection; `npm run assets` writes
  `build/ui-debug/weapon-select.png` with the rects drawn and numbered.

---

## What works

5 rooms (Background Landscape 2–6) with pixel-detected floors, lazy loading ±1, parallax/sway/ambient
particles, drawn edge-to-edge by the full-bleed camera (the 960-wide playfield stays centred; the world
is not scaled up on wide screens, they simply see more art; the painted floor stays on `groundY` at
every aspect). Player run at 360 px/s (~2.67 s per screen), variable-height + double jump, coyote time, input buffering, ground/air dash,
4 weapons with 8-frame steerable attacks, hit-stop/shake/juice, keyboard 1–4 swap; weapon select is the
first screen. **Areas** (`config/areas.json`): entering an uncleared area spawns its list from the
right (0.4 s stagger, spaced) and both edges act as walls until every enemy there is dead; cleared
areas stay empty for the run and defeat/Back reset to area 1. Enemies chase with `run`, stop at
`attackRange`, play one `attack` clip per cooldown and land damage at `attackHit`. The wraith hovers
14 px with a bob and shadow; dying drops it. **Boss `power_1`** pre-empts the chase at 220–700 px:
charge 1.5 s (poise, pulse), blast 0.15 s, recovery 0.4 s; one projectile on the blast's last frame
at 45 % body height, 300 px/s, 3 frames at 12 fps. **Boss phase**: at ≤25 % HP, once, the boss goes
immune (melee, arrows, all skills, no numbers, no ghost drain) and inert, plays `powering_up` (6 fps,
growing smoothly from idle to Unfazed size), goes straight into the `unfazed` loop for 8 s, then chases
again. **Potions**: non-boss deaths can drop a
pickup at the death spot (40 %, 60/40 healing/mana, one per death, max 4 on screen), which bobs, glows,
draws behind enemies and is auto-collected on body overlap; HUD badges show the counts. Pressing
Healing (or `H`) drinks `healing_drink` and heals 20 % of max HP on the last frame; Mana (`B`) drinks
`mana_drink`, refills the pool and starts a 60 s surge that cuts every skill cost by 10 % (a second
mana potion is refused while the surge runs). Both refuse at zero with a toast, grey out when empty and
are cancelled by a lethal hit. Skills cost 5 / 10 / 15 % of the 100-point pool, charged when the cast
lands; in between, the pool regains 3 % of max every 0.5 s while the run is live (it stops at max and
pauses with the layout editor / game over). The mana bar sits under HP, with the potion icon and surge
countdown beneath it, and redraws only when its width changes. **Settings gear** opens the layout-only modal for all 12 buttons.
Melee, the bow arrow and all three skills hit the measured body box; a themed bar with ghost drain
shows damage, then Dying frames and a fade. **Performance**: the loop is capped at 60 fps; HP and boss
bars redraw only on visible change, `Juice` reuses pooled sprites, and ambient motes batch as `vz:dust`.
`?fps` shows whether a phone is GPU-bound or just running uncapped.

---

## Open threads

1. **Weapon panel order is an assumption**: sword/bow/polearm/claymore left→right, from the brief,
   not OCR. Check `?weaponselect-debug` and edit `config/weapon_select.json` if a panel is wrong.
2. **Phone layout verified, ergonomics not**: headless DOM at 844×390 and 720×340 keeps all 12 buttons
   on-screen with no potion overlap and Save/Load works; real iOS Safari, haptics, safe areas,
   fullscreen/orientation unverified, and Dash/Skill 1 still touch at 390 px height.
3. **Partly eyeballed in a browser**: headless CDP screenshots checked the boss `powering_up` → `unfazed`
   ramp, both drink clips and the full-bleed game view (wide + 4:3). Still unverified visually: mob
   hover/shadow/names, area gate, potion grayscale/badge art, pickup glow.
4. **Potions and mana tuned by config only**: drop 0.4, weights 60/40, cap 4, radius 26, icon height 30,
   heal 20 %, mana refill 100 % / 10 % cut / 60 s, skill costs 5/10/15 %, drink fps 10 and move
   scale 0.45 are first guesses; change `config/pickups.json` and `config/skills.json`.
5. **Unsaved drags are session-only**: leaving without Save keeps the layout until reload, then the
   last saved slot (or defaults) returns. Deliberate; no auto-save slot.
6. **`.gitignore` only ignores `build/`**; `node_modules`, `dist/`, `dist-single/` and session logs
   remain tracked until intentionally untracked (plus the untracked ~100 MB `changes.txt` to delete).
7. **Pages deploy**: rebuilt `dist/` — deploy and verify `/assets/items/mana_potion/icon.png`,
   `/assets/movements/drinking_mana_potion_frame_1.png`, `/assets/enemies_manifest.json`,
   `/assets/enemies/first_enemy_boss/powering_up_01.png`.
8. **Enemy behaviours / progression**: `melee` tunes through `moveSpeed`, `attackRange`,
   `attackCooldown`, `attackHit`, `damage`; jump art has no logic; feet variance idle 7 / run 21;
   `unlockSkill`/`lockSkill`/`isUnlocked` ready, `unlockAllForTesting` is `true` for now.
9. **Full-bleed needs a real-device pass**: the ground contact is now proven headless at 2340×1080,
   844×390 and 1280×720 (before and after a resize) with `tools/check-ground.mjs`, but a real phone,
   orientation changes in Safari/Chrome, the camera during play and the boss (area 5) are still
   unverified by hand. Screens narrower than 16:9 get a centred 16:9 camera while the DOM HUD spans
   the whole window. Art bottom coverage at 20:9+ is ~10 px of margin; re-run the check after any
   background or camera change.
10. **Boss phase is one entry**: `phases[0]` only; a second threshold would need a loop in
    `src/enemies/entity.ts` (`startPhase` / `updatePhase`) and more art.
11. **Boss shrinks back to idle size after the phase**: phase art is normalised to 1.5×`targetBodyH`,
    but the boss returns to idle scale when it ends; accepted, would need per-state scale in `Enemy.render`.
12. `config/rooms.json` keeps a dead `"background_landscape_1"` override; harmless, no room has that id.
13. **Phone FPS still unmeasured**: headless Chrome uses SwiftShader (13–36 fps), which says nothing
    about a real phone. Open the game with `?fps` on Android Chrome/Brave (Battery Saver off) and
    record the FPS line + GPU before deciding whether a mobile effects tier is needed.
14. **The mana surge locks out a second mana potion for its full 60 s** (deliberate); mana now also
    regens 3 % / 0.5 s, so an empty pool refills in ~17 s instead of blocking until a drop. Tune
    `mana.regen` / `costReduction` / `duration` / `refill` in `config/pickups.json` if that is too
    generous or too strict.
15. **The asset scan walks the repo root**, so any stray PNG/JPG there lands in the manifest's
    `unmapped` list (its copy is then removed by the keep set). Keep screenshots/temp images out of
    the root; the deleted `Screenshot_20261204-110209.jpg` was one such entry.

---

## Decisions (and why)

- **Surgical revert, not a reset** (Nov 30): HEAD `1588c28` predated the Nov 29 weapon migration, so
  `git checkout HEAD -- .` would have deleted it. Any cleanup: no `reset --hard` / `clean -fd` here.
- **Logs are archive, this file is the interface**; **Pages points at `dist`** with build `npm run build`.
- **Settings stays removed** (Dec 1–2): the modal is layout-only, `tuning.ts` is plain constants, and
  only the HUD layout persists (`vz.hud.layout.v1`: Save 1/2 + last slot).
- **UI** (Dec 1–2): weapon select is a DOM overlay (one 2172×724 picture, CSS hotspots); HUD comes from
  measured `config/hud_layout.json` percentages; the layout editor drags by its title bar and pauses the
  scene + locks input.
- **Combat feel** (Dec 1): facing unlocks during attacks (swings steer, casting still locks) and the bow
  releases on the 05→06 boundary (`hitTime` 0.625); a mid-dash hit is a dodge because
  `Player.takeHit()` returns `false` before HP; player HP is `tuning.ts`, enemies carry only damage.
- **Enemies** (Dec 1): one `DamageableTarget` interface, name-driven folder-scoped mapping, one measured
  feet-anchored hand-editable hurtbox, a config-driven `entering → idle ↔ run → attack` brain.
- **Projectiles and items are flat manifest sections** (Dec 1–3), keeping `unmapped=0`:
  `manifest.projectiles` / `manifest.items` + one loader and one inline pass in `bundle-single.mjs`;
  **testing-only tools are listed with their files** so they can be stripped before release.
- **Boss powers are a subfolder + manifest section, not more actions** (Dec 2); `kinds.<kind>.type`
  and `.scale` make a wrong guess a one-line JSON edit. Charge is poise, impact speed comes from skill 3,
  power projectiles live in the EnemyManager, and `footSink: 6` mirrors the player.
- **Areas are data, progress is memory** (Dec 3): `config/areas.json` maps area 1–5 to
  `{name, enemies: [{id, count}]}`; `src/areas/progress.ts` owns the cleared set and a new GameScene
  resets it. Only an area whose wave was queued (`engaged`) can be marked cleared.
- **Mob ids come from a table, not the file prefix** (Dec 3); **Levitating is the wraith's run**, with
  idle synthesised from run frame 1 and the hover bob as motion. Hover is a render offset so the box,
  bar and shadow move with the sprite.
- **Phase poses are actions, not powers** (Dec 3): `powering_up`/`unfazed` live inside `Enemy Power 1/`
  but become base actions measured and anchored at the feet; separate ids mean they can never merge
  into `attack`/`die`, and `config/enemies.json` `phases` carries the threshold and timings.
- **Phase immunity is `hittable`/`targetable`** (Dec 3): `hit()` returns before HP, flash and
  `noteDamage`, and `getTargets()` skips the boss, so melee/arrows/skills show no number and the bar
  keeps its ghost value. `phaseDone` makes it one-shot; teardown resets it with the manager.
- **Item art is referenced, not duplicated** (Dec 3): `Item/` ships only bottle icons here, so the drink
  clips are the `Movements/` actions (`healing_drink`/`mana_drink`) and `items[].drinkAction` records
  the link; the report flags the fallback so a future `Item/.../Drinking*.png` is picked up automatically.
- **Drops hang off one manager hook** (Dec 3): `Enemy.die()` calls `onDeath(id, x, isBoss)`,
  `EnemyManager.onDeath` forwards it, and `PickupManager` owns the roll, cap and the boss filter, so
  the enemy brain never knows about potions.
- **The drink owns no new art or pose space** (Dec 3): `DrinkState` reads the real action's frame count
  and fps, `Player` blocks attack/dash/jump bias but keeps movement at `drinkMoveScale`, applies the
  effect on the last frame, and cancels on death. HUD potion buttons emit `item:use` instead of an
  input action, so the layout editor (which pauses the scene) can never drink.
- **Phase art is normalised in the pipeline, not scaled at runtime** (Dec 4): the source `powering_up`
  frames range 250–573 px tall, so the 2.5× bake shrank only some of them and the boss popped. Every
  phase frame is now resized once from the original art to `PHASE_BODY` (`powering_up` 1.0→1.5×
  `targetBodyH`, `unfazed` flat 1.5×) with the area filter, then the threshold bake is skipped when that
  resize already happened (`sized` in the manifest).
- **Powering Up ends on its own frame count** (Dec 4): `poweringUp.minTime` is 0 because the 9 frames
  at 6 fps already run 1.5 s; `Math.max(minTime, clip)` then transitions on the last frame instead of
  holding it for ~1 s. `unfazed.hold` went 5 → 8 s.
- **Drink clips are baked to idle pixel density** (Dec 4): both drink actions measured ≈0.78× too large
  (body 214–246 px vs idle 172 px), so `config/assets.override.json` resizes them ×0.78 at bake time —
  same approach as `idle`, and it keeps the runtime scale uniform.
- **Cap the loop at 60 fps and diagnose with `?fps`** (Dec 4): the art is authored for 60 Hz, so
  `fps: { target: 60, limit: 60 }` in `src/main.ts` stops 90/120 Hz phones from running update+render
  twice as often (`smoothStep`, `deltaHistory: 10`); `src/dev/fps.ts` prints actual FPS, ANGLE/GPU and
  canvas vs CSS size, URL-only, so phone lag is attributed instead of guessed.
- **Remove per-frame work, not visuals** (Dec 4): HP/boss bars redraw only on visible change (parsed
  colors, reused points), `Juice` reuses pooled sprites, and motes batch as `vz:dust`. Same look, less
  allocation — the cheaper step before any mobile effects tier.
- **Stamina became Mana** (Dec 4): the stamina potion was a no-op and its art already fit a blue bottle;
  the source PNGs/action/config were renamed to `Mana Potion` / `mana_drink` / `mana_potion`, and the
  effect is now `type: 'mana'` with `refill`, `costReduction` and `duration` (config, not code).
- **Mana is scene state, skills only see an interface** (Dec 4): `GameScene` owns `ManaPool` (fresh per
  run, like the potion inventory), `SkillSystem` takes an optional `ManaPoolLike`, and the Inspector
  passes none so skills still cost nothing there. Costs are fractions of max, so tuning `playerMaxMana`
  moves every price together.
- **Mana is charged when the cast lands** (Dec 4): affordability is re-checked in `isReady`, but the pool
  is only debited on the frame the projectile spawns, so an interrupted cast costs nothing.
- **Full-bleed is a camera change, not canvas scaling** (Dec 4): `Scale.RESIZE` covers the window and
  `fitView` zooms so 540 units always equal the window height; the 960-wide playfield stays centred, so
  wide screens expose more background instead of stretching art. Narrower than 16:9 keeps a centred
  16:9 camera viewport (the old letterbox, done by the camera). Room backgrounds re-bake at the wider
  cover scale, and the camera scroll is re-applied every frame so screen shake still works.
- **HUD bars belong to the playfield, not the screen edge** (Dec 4): anchoring HP/mana to `view.left`
  put them underneath the DOM back button on wide phones; they stay at world x 16, where the camera
  scroll places them 16 px inside the playfield like before.
- **The art moved, not the characters, on phones** (Dec 4): the full-bleed cover scale grows with the
  view width and the baked background was centred, so `offsetY + row·scale` painted the grass 39–72
  world units *below* the pinned `groundY` at 2340×1080 / 844×390 while 16:9 landed on it — that was
  the "phone-only floating". The camera was measured and cleared (world view is exactly y 0–540 at
  every aspect); the fix anchors the image so its ground row sits on `groundY`, with the row derived
  from `config/rooms.json` so 16:9 is pixel-identical (`bg.y` = 270). `?ground` + `tools/check-ground.mjs`
  prove 0 px error at both phone aspects and after a resize.
- **Passive mana regen is config, not a new system** (Dec 4): `mana.regen` in `config/pickups.json`
  (3 % per 0.5 s) is fed into the existing `ManaPool` as a delta accumulator, so it is frame-rate
  independent, stops at max, ignores the surge's cost cut, and rides the existing once-per-frame
  `mana.update(dt)` call that GameScene already skips while paused or defeated. No new scene state.
- **Run speed 430 → 360** (Dec 4): a screen crossing went from 2.23 s to 2.67 s; `accel` 2600 → 2300,
  `airAccel` 2100 → 1900 and `stopSlide` 1500 → 1280 came down just enough to keep the start/stop
  crisp. Jump (`jumpApex`, `airTime`), dash distance/time and attack timings untouched.

---

## Next steps (pick one, then say so)

- Play areas 1–5 in a browser: mob spawns, hover/feet, gate text, potion drops/drinking (both kinds),
  mana spend on skills, boss phase.
- Phone pass: real-device layout/ergonomics, full-bleed framing and resize, fullscreen from the
  selector, orientation, safe areas; open `?fps` first and note FPS + GPU on the actual device.
- Re-deploy `dist` to Pages and verify the item/enemy manifest/art URLs.
- Verify the four weapon rects in `?weaponselect-debug` and fix `config/weapon_select.json` if needed.
- Eyeball the boss with `?bosspower` and the phase poses; tune `config/enemies.json` `phases`,
  `config/pickups.json`, `kinds.*.scale` or `footSink`.
- Add `.gitignore` (`node_modules/`, `dist/`, `dist-single/`, `.tmp-*`, `.wrangler/`) and untrack carefully.

## Keeping this file useful

End of session: update **Status**, **What works**, **Open threads**, **Decisions**, append to
`journal.jsonl`, rewrite stale lines (never append), and stay under ~300 lines.
