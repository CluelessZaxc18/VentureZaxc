# HANDOFF — VentureZaxc

**The one file an agent should read first.** It is the current truth about this repo, kept under ~300 lines.
Do **not** rewrite history here, and do **not** append — replace stale lines so this stays small.

- Raw conversation logs live in `AI Sessions md/` (Sessions 1–15). They are **archive, not input** —
  the early ones are 160k–650k tokens. Grep them, never read them whole; `index.md` summarises each.
  Session 11 added the boss power, 13 renamed the boss to `first_enemy_boss`, 14 removed Background
  Landscape 1, and 15 added the two mobs, the areas system and removed the Spawn button.
- One-line decision history: `AI Sessions md/journal.jsonl`.
- Agent rules: `AGENTS.md`. Enemy config reference: `docs/ENEMIES.md`.

---

## Status — 2026-12-03

- Branch `main`, HEAD **`176d5fc "Version 1.4 Changing Background Landscape"`** (Session 14 committed).
  **Uncommitted (Session 15):** the two mobs, the 5-area clear-to-progress system, the Spawn-button
  removal, the doc updates, and rebuilt `dist/` + `dist-single/` + release.
- **Settings is layout-only**: the gear opens *Customize Button Layout* — nothing else; `tuning.ts`
  stays plain constants, Inspector is `?inspector`.
- **HUD defaults come from `Default Buttons.png`**: percentages of `#hud-inner` in
  `config/hud_layout.json`, clamped on-screen; layout + opacity persist in `localStorage`
  (`vz.hud.layout.v1`, last slot restored).
- **Areas replaced one-enemy-per-room.** `config/areas.json` lists 5 areas: 1 × Voidclaw Stalker,
  1 × Voidshard Wraith, 2 × Voidclaw Stalker, 1 of each, then the boss `first_enemy_boss` (Vharzok,
  the Voidbound Sovereign). An uncleared area closes both edges and shows `[Area not Cleared]` when
  pushed into; cleared areas stay empty for the run. Progress resets on defeat and Back.
- **Two mobs**: `voidclaw_stalker` (120 HP, 72 px/s) walks on the ground like the player (same
  `footSink` 6); `voidshard_wraith` (84 HP, 96 px/s) hovers 14 px with a ±3 px bob over 1.6 s and a
  ground shadow. Both are 80 % of the player's body height and show their name above the floating bar;
  the boss (360 HP) keeps only the top-centre bar. Spawn button and `K` are gone.
- Live: **venturezaxc.pages.dev** — Cloudflare Pages, build `npm run build`, output `dist` (last verified Nov 29, Session 5; `dist/` rebuilt locally since, not deployed).
- Offline build: `release/VentureZaxc.html` rebuilt Dec 3 14:58 (Session 15), **28,892,227 bytes**
  (27.6 MB), 5 backgrounds + 3 enemies baked in, `npm run build` and `npm run build:single` pass,
  not yet launched from `file://`.
- Main manifest: **8 actions** (`idle`, `run`, `jump`, `dash`, `bow_attack`, `claymore_attack`,
  `polearm_attack`, `sword_attack`), **1 projectile** (`bow_projectile`), **5 backgrounds**
  (`background_landscape_2`..`6` in that order), **3 skills**. Enemies manifest: **3** — the boss
  (idle 3 / run 7 / attack 8 / jump 4 / die 6, `power_1` 8/3/3/9), `voidclaw_stalker` run 6 /
  attack 8 / die 5, `voidshard_wraith` run 6 / attack 8 / die 5 (its run is the Levitating art).

Stack: Vite 8 + TypeScript 5.9 + Phaser 4.2, logical 960×540 (FIT), mobile-landscape first, NEAREST pixel art. No framework, no test suite, no linter.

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
| **Weapon-rect overlay** | `?weaponselect-debug` | `src/ui/weaponSelect.ts` (`debug` class), `src/styles.css`, `config/weapon_select.json`, debug image writer in `tools/prepare-assets.mjs` |
| **Boss power on a timer** | `?bosspower` (Power 1 every 3 s, ignores range/cooldown) | `src/enemies/powerConfig.ts` (`bossPowerTest`, `BOSS_POWER_INTERVAL`), `src/enemies/entity.ts` (`tryPower`, `land`) |

The back button, the settings gear and the layout editor are real game features, not testing tools;
they share the octagon button style. The Spawn button was removed in Session 15 (button, `K`, config
entry, CSS and `spawnExtra`), so the HUD is 10 draggable buttons.

---

## Where things are

| Path | What it is |
| --- | --- |
| `src/main.ts` | Phaser boot, scale config, creates `UI` + `WeaponSelect` |
| `src/scenes/BootScene.ts` | loads manifests/art (incl. enemies), builds actions + skill/enemy assets |
| `src/scenes/WeaponSelectScene.ts` | thin state that shows the selector and waits for `start` |
| `src/ui/weaponSelect.ts` | weapon-select DOM overlay: art layout, 4 hotspots, glow/pop, keys 1–4 / arrows / Enter |
| `src/ui/fullscreen.ts` | fullscreen + landscape lock helper (needs a user gesture) |
| `src/scenes/GameScene.ts` | rooms, areas+gate, player wiring, bow-arrow sprite, enemies, back, `?hitboxes` |
| `src/scenes/InspectorScene.ts` | asset inspector (frames, anchors, feet line, enemy hurtbox) |
| `src/entities/player.ts` | movement/attack state machine; sprite anchoring (`refBottom`, `frame.groundGap`, `anchorShift`) |
| `src/systems/assets.ts` | manifest loading (actions + projectiles), animation build, frame anchors |
| `src/systems/input.ts` | keyboard + touch intent (`Esc` back) |
| `src/ui/dom.ts` | DOM touch pads (config-driven), back + settings buttons, rotate overlay, toast |
| `src/ui/hudLayout.ts` | HUD placement model: defaults from config, drag/clamp, opacity, Save/Load 1-2, `localStorage` |
| `src/ui/settingsModal.ts` | layout-only settings modal (drag panel, opacity slider, slots, reset, Esc/close) |
| `src/combat/target.ts` | `DamageableTarget` interface + `rectsOverlap` used by melee, arrows and skills |
| `src/enemies/*` | `types` / `config` / `assets` / `entity` (state machine) / `manager` (area waves) / `healthBar` / `bossBar` / `inspectorTab` |
| `src/areas/config.ts` | typed `config/areas.json` (area index = room index) |
| `src/areas/progress.ts` | in-memory cleared-area set; a new `GameScene` run starts empty |
| `src/ui/areaLock.ts` | `[Area not Cleared]` line above the room indicator (1.2 s + fade, cooldown) |
| `src/enemies/powerConfig.ts` | power defaults, charge/blast/projectile fps, skill-3 impact timing, `?bosspower` flag |
| `src/enemies/powerSystem.ts` | pooled power projectiles (cap 8, depth 20) + impact effects, owned by the manager |
| `src/config/tuning.ts` | plain feel constants (no tuning persistence, no debug panel) |
| `src/styles.css` | DOM UI (weapon select, HUD buttons, settings modal, room, rotate) |
| `config/*.json` | `controls`, `hud_layout`, `weapons`, `rooms`, `assets.override`, `skills`, `weapon_select`, `enemies`, `areas` |
| `src/skills/*` | skill config, assets, progression, pooled system, HUD, inspector tab |
| `tools/prepare-assets.mjs` | art scan → `public/assets` + manifest (incl. `projectiles`) + report + UI art |
| `tools/prepare-skill-assets.mjs` | skill art mapping + `#00ff00` chroma-key/despill + downscale |
| `tools/prepare-enemy-assets.mjs` | enemy frame mapping, chroma clean, hurtbox/feet, config + contact sheets |
| `tools/enemy-mobs.mjs` | `Enemy Mobs/` type/name table and its action words (mob step of the pipeline) |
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
- **`Enemy Mobs/` has its own step** (`tools/enemy-mobs.mjs`): the base pass skips the folder, then the
  prefix before the action word picks the type from a table (`First Enemy Mob` → `voidclaw_stalker`)
  and the word picks the clip (`Crawling`/`Levitating` → `run`). Ids never come from the prefix, so
  the mobs cannot merge into `first_enemy_*`.
- **`Enemy Power N/` subfolders are scanned separately** and never as base actions, so their
  `Attack` words cannot merge into the enemy's `attack`. Folder → power id (`Enemy Power 1` → `power_1`),
  phrase → kind (`Attack Impact` first, then `Charging`/`Blasting`/`Projectile`); frames + boxes in `powers`.
- Enemy frames get the sampled green key removed (tolerance 40/channel + enclosed-pocket rule), green
  edge pixels peeled/despilled, a bake-time downscale only above 2.5× on-screen size, and a measured
  feet row + dense-body hurtbox. Output: `public/assets/enemies/<id>/<action>_NN.png`,
  `enemies_manifest.json`, `config/enemies.json` (hand-edited hurtbox wins), magenta / dark-grey sheets
  in `build/enemy-debug/`, and an `ENEMIES` section in `assets_report.txt`.
- `SKIP` matches **directory names**, exact strings including spaces — currently `build`, `frames_clean`,
  `Casting Actions`, `Skill Projectiles`, `Skill Impact Effects`, `UI`, `Enemy Character Assets`.
- Multi-PNG actions become sorted frame lists; a single PNG is treated as a strip/grid and flagged
  `needs_confirmation` when ambiguous.
- `config/assets.override.json` keys on action id or source path. Current entries: `idle` (`resize: 0.434`,
  `offsetX: 8`) and the four `*_attack` actions at `scale: 1.43`.
- Anchors: `frames.json` per-frame `anchor` is preferred (`refBottom`/`groundGap`, `anchorX`);
  otherwise the opaque bbox bottom is used. `idle` is baked down ×0.434 so it matches movement pixels.
- **Standalone projectiles are manifest entries.** A PNG whose name contains `projectile` goes into
  `manifest.projectiles` and loads as `vz:proj:<id>`, so `BootScene` and `bundle-single.mjs` need no
  special case; enemy frames are their own manifest (`enemies_manifest.json`, `enemy:<id>:<action>:<i>`).
- Weapon-select regions: `config/weapon_select.json` wins over auto-detection; `npm run assets` writes
  `build/ui-debug/weapon-select.png` with the rects drawn and numbered.

---

## What works

5 rooms (Background Landscape 2–6) with pixel-detected floors, lazy loading ±1, parallax/sway/ambient
particles. Player run, variable-height + double jump, coyote time, input buffering, ground/air dash,
4 weapons with 8-frame steerable attacks, hit-stop/shake/juice, keyboard 1–4 swap; weapon select is the
first screen (last pick only drives the highlight). **Areas** (`config/areas.json`): entering an
uncleared area spawns its list from the right (0.4 s stagger, spaced) and both edges act as walls until
every enemy there is dead — pushing into one shows `[Area not Cleared]` above the room indicator;
cleared areas stay empty for the run and defeat/Back reset to area 1. Enemies chase with `run`, stop at
`attackRange`, play one `attack` clip per cooldown and land damage at `attackHit` when the player is in
front and in the swing band. The Voidclaw Stalker stands on the ground like the player; the Voidshard
Wraith hovers 14 px with a ±3 px bob and a ground shadow, and dying drops it. Both show their name
above the floating bar (the boss keeps only the top-centre bar). Melee, the bow arrow
and all three skills hit the measured body box; a themed bar with ghost drain shows damage, then Dying
frames and a fade. **Boss power `power_1`** pre-empts the chase when ready and the player is 220–700 px
away: charge 1.5 s (poise, pulse), blast 0.15 s, recovery 0.4 s; one projectile on the blast's last frame
at 45 % body height (jumpable), 300 px/s, 3 frames at 12 fps, hitbox = opaque bbox × 0.7; a dash through
it dodges, otherwise hit/ground/off-screen plays the 9 impacts at skill 3's speed; first use 2 s after
landing, `?bosspower` every 3 s. `footSink` 6 mirrors `FOOT_SINK`. Player HP, i-frames, knockback, red
flash, top-left HP bar, defeat fade to the selector; a dash through a swing shows `Dodge!`; hurtbox
outlines only with `?hitboxes`. Back/`Esc` tears down to the selector; picking again starts a fresh
area 1 with no reload. DOM touch pads from `config/controls.json`, rotate overlay, toast, room
indicator. **Settings gear** opens the layout-only modal: 10 HUD buttons, drag/clamp, cyan rim,
30–100 % opacity, Save/Load 1-2 in `localStorage`, Reset; scene paused and input locked while open.

---

## Open threads

1. **Weapon panel order is an assumption**: sword/bow/polearm/claymore left→right, from the brief,
   not OCR. Check `?weaponselect-debug` and edit `config/weapon_select.json` if a panel is wrong.
2. **Phone layout verified, ergonomics not**: headless Edge at 844×390 and 720×340 keeps all HUD
   buttons on-screen and Save/Load works. Unverified: real iOS Safari, haptics, safe areas,
   fullscreen/orientation; at 390 px height Dash and Skill 1 just touch (`config/hud_layout.json`).
3. **`release/VentureZaxc.html` is current** (Dec 3 14:58, 28,892,227 bytes) but only string-checked,
   not launched from `file://` — open it once to confirm offline boot.
4. **Unsaved drags are session-only**: leaving without Save keeps the layout until reload, then the
   last saved slot (or defaults) returns. Deliberate; no auto-save slot.
5. **`.gitignore` only ignores `build/`**; `node_modules`, `dist/`, `dist-single/` and session logs
   remain tracked until intentionally untracked (plus the untracked ~100 MB `changes.txt` to delete).
6. **Pages deploy**: `dist/` was rebuilt in Session 15 (5 backgrounds, 3 enemies) — deploy it and
   verify `/assets/enemies_manifest.json`, `/assets/enemies/voidclaw_stalker/run_01.png`,
   `/assets/enemies/first_enemy_boss/idle_01.png`, `/assets/ui/weapon/weapon_selection.png`.
7. **Enemy behaviours / progression**: `melee` tunes through `moveSpeed`, `attackRange`,
   `attackCooldown`, `attackHit`, `damage`; jump art has no logic; feet variance idle 7 / run 21;
   `unlockSkill`/`lockSkill`/`isUnlocked` ready, `unlockAllForTesting` is `true` for now.
8. **Not eyeballed in a browser**: mob hover/shadow/names/dying drop, `[Area not Cleared]`, the
   stalker's grounded feet, and the boss (`?bosspower`, blast 339×249, top bar at 960×540/phone).
9. **Timings and tuning unplayed**: power charge 1.5 s / blast 0.15 s / 300 px/s, pool cap 8; HP 360
   boss / 120-84 mobs at 72/96 px/s are guesses. The wraith's `run` is its Levitating art (no
   Crawling shipped) — check the crawl reads right. `greenEdgeLeft` 22 on the wraith, 0 on the stalker.
10. **Area gate is code-verified only**: it reads `manager.remaining + pending`; needs a real pass.
11. `config/rooms.json` keeps a dead `"background_landscape_1"` override; harmless, no room has that id.

---

## Decisions (and why)

- **Surgical revert, not a reset** (Nov 30): HEAD `1588c28` predated the Nov 29 weapon migration, so
  `git checkout HEAD -- .` would have deleted it. Any cleanup: no `reset --hard` / `clean -fd` here.
- **Logs are archive, this file is the interface**; **Pages points at `dist`** with build `npm run build`.
- **Settings stays removed** (Dec 1–2): the modal is layout-only, `tuning.ts` is plain constants, and
  only the HUD layout persists (`vz.hud.layout.v1`: Save 1/2 + last slot).
- **UI** (Dec 1–2): weapon select is a DOM overlay over one 2172×724 picture with CSS hotspots, the
  Phaser side only holds state; `?inspector` stays URL-only; HUD buttons come from measured
  `config/hud_layout.json` percentages, sizes/shapes left in CSS; the gear is an inline 16×16 pixel SVG;
  the layout editor uses an inset cyan rim (`clip-path` clips `outline`), drags by its title bar, and
  pauses the scene + locks input so a drag is never a combat input.
- **Combat feel** (Dec 1): facing unlocks during attacks (swings steer, casting still locks) and the bow
  releases on the 05→06 boundary (`hitTime` 0.625); a mid-dash hit is a dodge because `Player.takeHit()`
  returns `false` before HP, so every source shares the rule; player HP is `tuning.ts`, enemies carry
  only their damage; defeat reuses the back-to-selector teardown.
- **Enemies** (Dec 1): one generic `DamageableTarget` interface, name-driven folder-scoped mapping
  (bad names reported, never guessed), one measured feet-anchored hand-editable hurtbox, a config-driven
  `entering → idle ↔ run → attack` brain sharing the body box (jump out of the swing band), and
  per-enemy entrances (`leapIn` / `riseUp`, unhittable until landing). `GameScene.create()` must reset
  its fields because Phaser reuses the instance.
- **Projectiles are manifest entries** (Dec 1), keeping `unmapped=0` and the art out of the cleanup
  sweep; **testing-only tools are listed with their files** so they can be stripped before release.

- **Boss powers are a subfolder + manifest section, not more actions** (Dec 2): `Enemy Power N/` is
  scanned separately so its `Attack` words cannot merge into `attack`; frames get a `powers` block +
  `enemy:<id>:<power>:<kind>:<i>` keys, and `powers` is a list so a new power is data + art only.
  `kinds.<kind>.type` (`body`/`effect`) and `.scale` make a wrong guess a one-line JSON edit.
- **Impact speed is read from skill 3** (Dec 2): `powerConfig.ts` uses `skills.skill_3.visuals.impact`
  with `SkillSystem.spawnImpact`'s clamp, so the boss impact never drifts from a hardcoded number.
- **Charge is poise, not a stun lock** (Dec 2): `Enemy.hit()` zeroes knockback during `charge` but still
  applies damage and the flash, so interrupting is rewarded without moving it.
- **Power projectiles live in the EnemyManager** (Dec 2): `PowerSystem` owns the pool (cap 8, depth 20)
  and its impacts, so room change, defeat and teardown all clear through `manager.clear()`.
- **Enemy feet use the player's sink** (Dec 2): enemy frames already land their lowest pixel on
  `groundY`, while the player adds `FOOT_SINK = 6`, so `footSink: 6` mirrors it; per-enemy override
  stays in config.
- **Blast fires on the last frame, aligned on X + size only** (Dec 2): the art already shows the shot
  leaving, so the shot spawns at `blastTime×(n-1)/n`; `spawnOffset.x` 140 + projectile scale 1.1 line up
  with that head, while `y` stays at 45 % body height so it stays jumpable (matching the art's ~139 px
  head height would have made dash the only dodge, which the user declined).
- **Boss gets both bars** (Dec 2): the top-centre bar sits alongside the floating mini-bar;
  `floatingName: false` keeps the boss's name off the mini-bar while mobs show theirs. `boss: true` is
  config, so any extra boss inherits the top bar (lowest-uid living boss owns it).
- **Areas are data, progress is memory** (Dec 3): `config/areas.json` maps area 1–5 to `{id, count}`
  lists and `src/areas/progress.ts` owns the cleared set; a new `GameScene.create()` (defeat or Back)
  makes a fresh instance, so reset needs no explicit call. The gate reads `remaining + pending` so an
  enemy still queued behind the 0.4 s stagger keeps the edges closed.
- **Only an engaged area can be marked cleared** (Dec 3): during the 180 ms fade into the next area,
  `rooms.index` already points at it while its wave has not spawned, so an unguarded empty check
  marked it cleared and it never spawned. `GameScene.engaged` records the areas whose wave was queued,
  and clearing now emits `AREA CLEARED` so the state is visible.
- **Mob ids come from a table, not the file prefix** (Dec 3): `First Enemy Mob` normalises to
  `first_enemy_mob`, which would sit beside the boss `first_enemy_*`; `tools/enemy-mobs.mjs` maps the
  prefix to `voidclaw_stalker` / `voidshard_wraith` and owns the folder as its own pipeline step.
- **Levitating is the wraith's run** (Dec 3): it ships no Crawling art, and the brief's idle rule is
  "first movement frame", so `run` = Levitating frames and idle is synthesised from run frame 1
  (`src/enemies/assets.ts`) with the hover bob as motion.
- **Hover is a render offset, not a new hitbox** (Dec 3): `hoverY` moves the sprite, `box`, bar and
  shadow together, so melee/arrows/skills all see the body where it is drawn; 14 px keeps the mob box
  inside the player's attack band (−19.5…−122.5 px above the feet). The stalker has no `hover` block,
  so it uses the player's ground contact (`footSink` 6) instead.
- **Background 1 was removed at the manifest, not by a rebuild** (Dec 3): the game reads
  `public/assets/manifest.json`, not `Backgrounds/`; the offline HTML needed the rebuild because it
  inlines every image. Its `rooms.json` override is left as dead config.

---

## Next steps (pick one, then say so)

- Play areas 1–5 in a browser: mob spawns, hover/feet, gate text, cleared areas staying empty.
- Phone pass: real-device layout/ergonomics, fullscreen from the selector, orientation, safe areas.
- Launch the current `release/VentureZaxc.html` from `file://` and confirm it boots offline.
- Re-deploy `dist` to Pages and verify the enemy manifest/art URLs.
- Verify the four weapon rects in `?weaponselect-debug` and fix `config/weapon_select.json` if needed.
- Eyeball the boss in motion with `?bosspower`: charge warning, blast size, jump/dash fairness,
  the frame-3→projectile handoff, feet on the grass (`?hitboxes`) and the top-centre bar; tune
  `config/enemies.json` `powers[0]`, `kinds.*.scale`, `footSink` or `bossBar`.
- Add `.gitignore` (`node_modules/`, `dist/`, `dist-single/`, `.tmp-*`, `.wrangler/`) and untrack carefully.

## Keeping this file useful

End of session: update **Status**, **What works**, **Open threads**, **Decisions**, append to
`journal.jsonl`, rewrite stale lines (never append), and stay under ~300 lines.
