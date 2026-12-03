# HANDOFF — VentureZaxc

**The one file an agent should read first.** It is the current truth about this repo, kept under ~300 lines.
Do **not** rewrite history here, and do **not** append — replace stale lines so this stays small.

- Raw conversation logs live in `AI Sessions md/` (Sessions 1–16). They are **archive, not input** —
  the early ones are 160k–650k tokens. Grep them, never read them whole; `index.md` summarises each.
  Session 11 added the boss power, 13 renamed the boss to `first_enemy_boss`, 14 removed Background
  Landscape 1, 15 added the two mobs and the areas system, 16 added potions, the potion HUD buttons,
  the drink actions and the boss 25 % phase.
- One-line decision history: `AI Sessions md/journal.jsonl`.
- Agent rules: `AGENTS.md`. Enemy config reference: `docs/ENEMIES.md`.

---

## Status — 2026-12-03

- Branch `main`, HEAD **`e194cee "Version 1.5 Adding Assets first"`**. Session 16 is **uncommitted**
  (potions, drink actions, HUD buttons, boss phase, the item/phase pipeline steps, rebuilt `dist/`,
  `dist-single/` and release).
- **Settings is layout-only**: the gear opens *Customize Button Layout* — nothing else; `tuning.ts`
  stays plain constants, Inspector is `?inspector`.
- **HUD defaults come from `Default Buttons.png`**: percentages of `#hud-inner` in
  `config/hud_layout.json`, clamped on-screen; layout + opacity persist in `localStorage`
  (`vz.hud.layout.v1`, last slot restored). **12 draggable buttons** now: back, settings, left, right,
  healing_potion, stamina_potion, dash, jump, attack, skill_1–3. Potion buttons sit left of Dash at
  47.5 % / 59.5 % (87.1 % y), measured to clear every button at 844×390 and 720×340; they are round
  and 62 % of the action-button size, with the count badge overlapping the bottom-right rim.
- **Areas replaced one-enemy-per-room.** `config/areas.json` lists 5 areas: 1 × Voidclaw Stalker,
  1 × Voidshard Wraith, 2 × Voidclaw Stalker, 1 of each, then the boss `first_enemy_boss` (Vharzok,
  the Voidbound Sovereign). An uncleared area closes both edges and shows `[Area not Cleared]` when
  pushed into; cleared areas stay empty for the run. Progress resets on defeat and Back.
- **Two mobs**: `voidclaw_stalker` (120 HP, 72 px/s) walks on the ground like the player (same
  `footSink` 6); `voidshard_wraith` (84 HP, 96 px/s) hovers 14 px with a ±3 px bob over 1.6 s and a
  ground shadow. Both are 80 % of the player's body height and show their name above the floating bar;
  the boss (360 HP) keeps only the top-centre bar.
- **Potions** (`config/pickups.json`): every non-boss death rolls `drop.chance` 0.4, then
  `drop.weights` 60/40 healing/stamina, at most one per death and never above `drop.maxActive` 4 on
  the screen. Pickups bob on the ground line, glow, draw behind enemies and are collected by body-box
  overlap with a generous `pickup.radius` 26; collection increments a run-scoped inventory that the
  two HUD badges show. Drinking plays `healing_drink` / `stamina_drink` (5 frames @ 10 fps) with
  attacks/dash locked, movement at `drink.moveScale` 0.45, and the effect on the clip's last frame;
  healing is `heal.percentOfMaxHp` 0.2 of max, stamina is a config-flagged no-op with a toast. Empty
  presses refuse with `drink.rejectedToast`. Defeat cancels the drink with no effect.
- **Boss phase** (`config/enemies.json` → `phases[0]`): at `hpThreshold` 0.25 the boss goes immune
  and inert, plays `powering_up` (9 frames) for at least `poweringUp.minTime` 2 s, then `unfazed`
  (5 frames, looping) for `unfazed.hold` 5 s, then resumes normal behaviour. Exactly once per life.
- Live: **venturezaxc.pages.dev** — Cloudflare Pages, build `npm run build`, output `dist` (last
  deployed Nov 29, Session 5; `dist/` rebuilt locally since, **not deployed**).
- Offline build: `release/VentureZaxc.html` rebuilt Dec 3 20:41, **31,829,687 bytes** (30.4 MB),
  5 backgrounds + 3 enemies + 2 item icons baked in; `npm run build` and `npm run build:single` pass,
  and it boots headless from `file://` with item icons inlined (not played by hand).
- Main manifest: **10 actions** (`idle`, `run`, `jump`, `dash`, `bow_attack`, `claymore_attack`,
  `polearm_attack`, `sword_attack`, `healing_drink`, `stamina_drink`), **1 projectile**
  (`bow_projectile`), **5 backgrounds** (`background_landscape_2`..`6`), **2 items**
  (`items[].icon`), **3 skills**. Enemies manifest: **3** — the boss (idle 3 / run 7 / attack 8 /
  jump 4 / die 6, `powering_up` 9, `unfazed` 5, `power_1` 8/3/3/9), `voidclaw_stalker` run 6 /
  attack 8 / die 5, `voidshard_wraith` run 6 / attack 8 / die 5.

Stack: Vite 8 + TypeScript 5.9 + Phaser 4.2, logical 960×540 (FIT), mobile-landscape first, NEAREST pixel art. No framework, no test suite, no linter.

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
`?weaponselect-debug` (weapon rect overlay). Contact sheets: `build/enemy-debug/`, `build/item-debug/`
(both git-ignored). Do not run `git checkout HEAD -- .` or `git reset --hard` here; commit small
descriptive commits instead.

---

## Testing-only tools (remove before release)

| Tool | How it opens | Files |
| --- | --- | --- |
| **Asset Inspector** (actions, skills, enemies, items tabs) | `?inspector` | `src/scenes/InspectorScene.ts`, `src/ui/inspector.ts`, `src/skills/inspectorTab.ts`, `src/enemies/inspectorTab.ts`, `src/items/inspectorTab.ts`, panel CSS in `src/styles.css`, boot hook in `src/scenes/BootScene.ts`, scene wiring in `src/main.ts`, `src/systems/bus.ts` (`inspector:*`) |
| **Hitbox overlay** | `?hitboxes` (plus dev flags `tuning.showHitboxes` / `showGround`) | `src/scenes/GameScene.ts` (`hitboxOverlay`, `drawDebug`), `src/enemies/entity.ts` + `src/enemies/manager.ts` (`drawDebug`), `src/skills/system.ts` (`drawDebug`), `src/config/tuning.ts` |
| **Weapon-rect overlay** | `?weaponselect-debug` | `src/ui/weaponSelect.ts` (`debug` class), `src/styles.css`, `config/weapon_select.json`, debug image writer in `tools/prepare-assets.mjs` |
| **Boss power on a timer** | `?bosspower` (Power 1 every 3 s, ignores range/cooldown) | `src/enemies/powerConfig.ts` (`bossPowerTest`, `BOSS_POWER_INTERVAL`), `src/enemies/entity.ts` (`tryPower`, `land`) |

The back button, the settings gear and the layout editor are real game features, not testing tools;
they share the octagon button style. The Spawn button was removed in Session 15, so the HUD is 12
draggable buttons including the two potions.

---

## Where things are

| Path | What it is |
| --- | --- |
| `src/main.ts` | Phaser boot, scale config, creates `UI` + `WeaponSelect` |
| `src/scenes/BootScene.ts` | loads manifests/art (incl. enemies + items), builds actions + skill/enemy/item assets |
| `src/scenes/WeaponSelectScene.ts` | thin state that shows the selector and waits for `start` |
| `src/ui/weaponSelect.ts` | weapon-select DOM overlay: art layout, 4 hotspots, glow/pop, keys 1–4 / arrows / Enter |
| `src/ui/fullscreen.ts` | fullscreen + landscape lock helper (needs a user gesture) |
| `src/scenes/GameScene.ts` | rooms, areas+gate, player wiring, bow-arrow sprite, enemies, pickups, inventory, back, `?hitboxes` |
| `src/scenes/InspectorScene.ts` | asset inspector (frames, anchors, feet line, enemy hurtbox, item icons) |
| `src/entities/player.ts` | movement/attack/drink state machine; sprite anchoring (`refBottom`, `frame.groundGap`, `anchorShift`) |
| `src/systems/assets.ts` | manifest loading (actions + projectiles + items), animation build, frame anchors |
| `src/systems/input.ts` | keyboard + touch intent (`Esc` back, `H` heal, `B` stamina) |
| `src/ui/dom.ts` | DOM touch pads (config-driven), potion buttons + badges, back + settings buttons, rotate overlay, toast |
| `src/ui/hudLayout.ts` | HUD placement model: defaults from config, drag/clamp, opacity, Save/Load 1-2, `localStorage` |
| `src/ui/settingsModal.ts` | layout-only settings modal (drag panel, opacity slider, slots, reset, Esc/close) |
| `src/combat/target.ts` | `DamageableTarget` interface + `rectsOverlap` used by melee, arrows, skills and pickups |
| `src/enemies/*` | `types` / `config` / `assets` / `entity` (state machine + phase) / `manager` (area waves, death hook) / `healthBar` / `bossBar` / `inspectorTab` |
| `src/areas/*` | typed `config/areas.json` + in-memory cleared-area set (area index = room index) |
| `src/items/*` | `config` (typed `config/pickups.json` + weighted roll), `assets` (icons), `inventory`, `pickups` (world drops), `drink` (clip timing), `inspectorTab` |
| `src/ui/areaLock.ts` | `[Area not Cleared]` line above the room indicator (1.2 s + fade, cooldown) |
| `src/enemies/powerConfig.ts` | power defaults, charge/blast/projectile fps, skill-3 impact timing, `?bosspower` flag |
| `src/enemies/powerSystem.ts` | pooled power projectiles (cap 8, depth 20) + impact effects, owned by the manager |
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
  `drinking healing potion` / `drinking stamina potion` are checked **first** and become
  `healing_drink` / `stamina_drink` (5 frames each, fps 10) so they can never fall into attack/idle.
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
  size, and a measured feet row + dense-body hurtbox. Output: `public/assets/enemies/<id>/<action>_NN.png`,
  `enemies_manifest.json`, `config/enemies.json` (hand-edited hurtbox and `phases` win), sheets in
  `build/enemy-debug/`, and an `ENEMIES` section in `assets_report.txt`.
- **The two drink clips are the only player art on `#00ff00`.** `prepare-assets.mjs` keys them after
  any resize through the shared `tools/chroma.mjs` and reports `CHROMA healing_drink: removed=…
  greenEdgeLeft=0` (and the same for `stamina_drink`); every other action is already transparent.
- Multi-PNG actions become sorted frame lists; a single PNG is treated as a strip/grid and flagged
  `needs_confirmation` when ambiguous.
- `config/assets.override.json` keys on action id or source path, plus an `items` block keyed by item id
  (`facing`, `scale`). Current entries: `idle` (`resize: 0.434`, `offsetX: 8`), the four `*_attack`
  actions at `scale: 1.43`, and both potions at `facing: right`, `scale: 1`.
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
particles. Player run, variable-height + double jump, coyote time, input buffering, ground/air dash,
4 weapons with 8-frame steerable attacks, hit-stop/shake/juice, keyboard 1–4 swap; weapon select is the
first screen. **Areas** (`config/areas.json`): entering an uncleared area spawns its list from the
right (0.4 s stagger, spaced) and both edges act as walls until every enemy there is dead; cleared
areas stay empty for the run and defeat/Back reset to area 1. Enemies chase with `run`, stop at
`attackRange`, play one `attack` clip per cooldown and land damage at `attackHit`. The wraith hovers
14 px with a bob and shadow; dying drops it. **Boss `power_1`** pre-empts the chase at 220–700 px:
charge 1.5 s (poise, pulse), blast 0.15 s, recovery 0.4 s; one projectile on the blast's last frame
at 45 % body height, 300 px/s, 3 frames at 12 fps. **Boss phase**: at ≤25 % HP, once, the boss goes
immune (melee, arrows, all skills, no numbers, no ghost drain) and inert, plays `powering_up` for
≥2 s, then loops `unfazed` for 5 s, then chases again. **Potions**: non-boss deaths can drop a
pickup at the death spot (40 %, 60/40 healing/stamina, one per death, max 4 on screen), which bobs,
glows, draws behind enemies and is auto-collected on body overlap; HUD badges show the counts.
Pressing Healing (or `H`) drinks `healing_drink` and heals 20 % of max HP on the last frame; Stamina
(`B`) is a config-flagged no-op toast; both refuse at zero with a toast, grey out when empty and are
cancelled by a lethal hit. **Settings gear** opens the layout-only modal for all 12 buttons.
Melee, the bow arrow and all three skills hit the measured body box; a themed bar with ghost drain
shows damage, then Dying frames and a fade.

---

## Open threads

1. **Weapon panel order is an assumption**: sword/bow/polearm/claymore left→right, from the brief,
   not OCR. Check `?weaponselect-debug` and edit `config/weapon_select.json` if a panel is wrong.
2. **Phone layout verified, ergonomics not**: headless DOM at 844×390 and 720×340 keeps all 12 buttons
   on-screen with no potion overlap and Save/Load works. Unverified: real iOS Safari, haptics, safe
   areas, fullscreen/orientation; Dash and Skill 1 still touch at 390 px height.
3. **Not eyeballed in a browser**: mob hover/shadow/names, area gate, the boss (`?bosspower`), the
   potion grayscale/badge art, the phase poses, drink animation and the pickup glow. Session 16
   verified them headlessly (state, counts, timing, rects), not visually.
4. **Potions tuned by config only**: drop 0.4, weights 60/40, cap 4, radius 26, icon height 30,
   heal 20 %, drink fps 10 and move scale 0.45 are first guesses; change `config/pickups.json`.
5. **Unsaved drags are session-only**: leaving without Save keeps the layout until reload, then the
   last saved slot (or defaults) returns. Deliberate; no auto-save slot.
6. **`.gitignore` only ignores `build/`**; `node_modules`, `dist/`, `dist-single/` and session logs
   remain tracked until intentionally untracked (plus the untracked ~100 MB `changes.txt` to delete).
7. **Pages deploy**: `dist/` is rebuilt (5 backgrounds, 3 enemies, 2 items) — deploy it and verify
   `/assets/items/healing_potion/icon.png`, `/assets/enemies_manifest.json`,
   `/assets/enemies/first_enemy_boss/powering_up_01.png`.
8. **Enemy behaviours / progression**: `melee` tunes through `moveSpeed`, `attackRange`,
   `attackCooldown`, `attackHit`, `damage`; jump art has no logic; feet variance idle 7 / run 21;
   `unlockSkill`/`lockSkill`/`isUnlocked` ready, `unlockAllForTesting` is `true` for now.
9. **Stamina is a no-op**: `config/pickups.json` `items.stamina_potion.effect.enabled` is `false`;
   when stamina exists, read that block instead of the toast.
10. **Boss phase is one entry**: `phases[0]` only; a second threshold would need a loop in
    `src/enemies/entity.ts` (`startPhase` / `updatePhase`) and more art.
11. `config/rooms.json` keeps a dead `"background_landscape_1"` override; harmless, no room has that id.

---

## Decisions (and why)

- **Surgical revert, not a reset** (Nov 30): HEAD `1588c28` predated the Nov 29 weapon migration, so
  `git checkout HEAD -- .` would have deleted it. Any cleanup: no `reset --hard` / `clean -fd` here.
- **Logs are archive, this file is the interface**; **Pages points at `dist`** with build `npm run build`.
- **Settings stays removed** (Dec 1–2): the modal is layout-only, `tuning.ts` is plain constants, and
  only the HUD layout persists (`vz.hud.layout.v1`: Save 1/2 + last slot).
- **UI** (Dec 1–2): weapon select is a DOM overlay over one 2172×724 picture with CSS hotspots;
  `?inspector` stays URL-only; HUD buttons come from measured `config/hud_layout.json` percentages;
  the layout editor uses an inset cyan rim, drags by its title bar, and pauses the scene + locks input.
- **Combat feel** (Dec 1): facing unlocks during attacks (swings steer, casting still locks) and the bow
  releases on the 05→06 boundary (`hitTime` 0.625); a mid-dash hit is a dodge because
  `Player.takeHit()` returns `false` before HP; player HP is `tuning.ts`, enemies carry only damage.
- **Enemies** (Dec 1): one `DamageableTarget` interface, name-driven folder-scoped mapping, one measured
  feet-anchored hand-editable hurtbox, a config-driven `entering → idle ↔ run → attack` brain.
- **Projectiles are manifest entries** (Dec 1), keeping `unmapped=0`; **testing-only tools are listed
  with their files** so they can be stripped before release.
- **Boss powers are a subfolder + manifest section, not more actions** (Dec 2); `kinds.<kind>.type`
  and `.scale` make a wrong guess a one-line JSON edit. Impact speed is read from skill 3, charge is
  poise (damage + flash, no knockback), and power projectiles live in the EnemyManager so teardown is
  one call. `footSink: 6` mirrors the player.
- **Areas are data, progress is memory** (Dec 3): `config/areas.json` maps area 1–5 to
  `{name, enemies: [{id, count}]}` and `src/areas/progress.ts` owns the cleared set; a new
  `GameScene.create()` makes a fresh instance, so reset needs no explicit call. Only an area whose
  wave was queued (`engaged`) can be marked cleared.
- **Mob ids come from a table, not the file prefix** (Dec 3); **Levitating is the wraith's run**, with
  idle synthesised from run frame 1 and the hover bob as motion. Hover is a render offset so the box,
  bar and shadow move with the sprite.
- **Phase poses are actions, not powers** (Dec 3): `powering_up`/`unfazed` live inside `Enemy Power 1/`
  but become base actions measured and anchored at the feet; separate ids mean they can never merge
  into `attack`/`die`, and `config/enemies.json` `phases` carries the threshold and timings.
- **Phase immunity is `hittable`/`targetable`** (Dec 3): `hit()` returns before HP, flash and
  `noteDamage`, and `getTargets()` skips the boss, so melee/arrows/skills show no number and the bar
  keeps its ghost value. `phaseDone` makes it one-shot; teardown resets it with the manager.
- **Items are a flat manifest section like projectiles** (Dec 3): `manifest.items` + one `allItemFiles`
  loader and one inline pass in `bundle-single.mjs`, instead of a third top-level manifest file.
- **Item art is referenced, not duplicated** (Dec 3): `Item/` ships only bottle icons here, so the drink
  clips are the `Movements/` actions (`healing_drink`/`stamina_drink`) and `items[].drinkAction` records
  the link; the report flags the fallback so a future `Item/.../Drinking*.png` is picked up automatically.
- **Drops hang off one manager hook** (Dec 3): `Enemy.die()` calls `onDeath(id, x, isBoss)`,
  `EnemyManager.onDeath` forwards it, and `PickupManager` owns the roll, cap and the boss filter, so
  the enemy brain never knows about potions.
- **The drink owns no new art or pose space** (Dec 3): `DrinkState` reads the real action's frame count
  and fps, `Player` blocks attack/dash/jump bias but keeps movement at `drinkMoveScale`, applies the
  effect on the last frame, and cancels on death. HUD potion buttons emit `item:use` instead of an
  input action, so the layout editor (which pauses the scene) can never drink.

---

## Next steps (pick one, then say so)

- Play areas 1–5 in a browser: mob spawns, hover/feet, gate text, potion drops/drinking, boss phase.
- Phone pass: real-device layout/ergonomics, fullscreen from the selector, orientation, safe areas.
- Re-deploy `dist` to Pages and verify the item/enemy manifest/art URLs.
- Verify the four weapon rects in `?weaponselect-debug` and fix `config/weapon_select.json` if needed.
- Eyeball the boss with `?bosspower` and the phase poses; tune `config/enemies.json` `phases`,
  `config/pickups.json`, `kinds.*.scale` or `footSink`.
- Add `.gitignore` (`node_modules/`, `dist/`, `dist-single/`, `.tmp-*`, `.wrangler/`) and untrack carefully.

## Keeping this file useful

End of session: update **Status**, **What works**, **Open threads**, **Decisions**, append to
`journal.jsonl`, rewrite stale lines (never append), and stay under ~300 lines.
