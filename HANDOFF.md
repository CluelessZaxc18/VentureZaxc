# HANDOFF — VentureZaxc

**The one file an agent should read first.** It is the current truth about this repo, kept under ~300 lines.
Do **not** rewrite history here, and do **not** append — replace stale lines so this stays small.

- Raw conversation logs live in `AI Sessions md/` (Sessions 1–8). They are **archive, not input** —
  the early ones are 160k–650k tokens. Grep them, never read them whole. The current pass is written up
  in prose in `AI Sessions md/Session 8.md` (weapon select, settings removal, steerable attacks, bow arrow).
- One-line decision history: `AI Sessions md/journal.jsonl`.
- Agent rules: `AGENTS.md`.

---

## Status — 2026-12-01

- Branch `main`, base commit **`1333af5 "Version 1.3"`** (2026-11-30), plus uncommitted work:
  weapon select, settings removed, first-hit projectiles, steerable attacks, real bow arrow.
- **Weapon selection screen replaces the title screen** (`src/ui/weaponSelect.ts` +
  `src/scenes/WeaponSelectScene.ts`, art `UI/Weapon/weapon selector.png`).
- **No settings UI and no tuning persistence**: `src/config/tuning.ts` is plain constants.
  Asset Inspector is URL-only (`?inspector`).
- **Three training dummies are always on**; skills 1–3 all stop on their first hit (`pierce: 0`).
- Live: **venturezaxc.pages.dev** — Cloudflare Pages, build `npm run build`, output `dist`
  (last verified Nov 29, Session 5 — needs a re-deploy for this pass).
- Offline build: `release/VentureZaxc.html`, self-contained (inlines the weapon selector art and the
  bow projectile).
- Main manifest: **8 actions** — `idle`, `run`, `jump`, `dash`, `bow_attack`, `claymore_attack`,
  `polearm_attack`, `sword_attack`, plus **1 projectile** (`bow_projectile`). Skills manifest: **3 skills**
  (`skill_1`–`skill_3`).

Stack: Vite 8 + TypeScript 5.9 + Phaser 4.2, logical resolution 960×540 (FIT), mobile-landscape first,
pixel art at NEAREST. No framework, no test suite, no linter.

---

## Build & run

```bash
npm install
npm run assets        # scan art -> public/assets + manifest.json + assets_report.txt + UI art + projectiles
npm run dev           # http://localhost:5173  (predev runs assets first)
npm run phone         # dev server on LAN, prints phone URL
npm run build         # tsc --noEmit && vite build -> dist/
npm run build:single  # -> dist-single/ and release/VentureZaxc.html (one offline file)
npm run preview       # serves dist/ on :4173
```

`?inspector` opens the Asset Inspector (hidden dev tool, no button anywhere).
`?weaponselect-debug` outlines the four weapon hit rects on the selection screen.
Do not run `git checkout HEAD -- .` or `git reset --hard` here; commit small descriptive commits instead.

---

## Where things are

| Path | What it is |
| --- | --- |
| `src/main.ts` | Phaser boot, scale config, creates `UI` + `WeaponSelect` |
| `src/scenes/BootScene.ts` | loads manifests/art, then starts `WeaponSelect` (or Inspector with `?inspector`) |
| `src/scenes/WeaponSelectScene.ts` | thin state that shows the selector and waits for `start` |
| `src/ui/weaponSelect.ts` | weapon-select DOM overlay: art layout, 4 hotspots, glow/pop, keys 1–4 / arrows / Enter |
| `src/ui/fullscreen.ts` | fullscreen + landscape lock helper (needs a user gesture) |
| `src/scenes/GameScene.ts` | rooms, player wiring, camera, bow-arrow sprite vs dummies |
| `src/scenes/InspectorScene.ts` | asset inspector (frames, anchors, feet line) |
| `src/entities/player.ts` | movement/attack state machine; sprite anchoring (`refBottom`, `frame.groundGap`, `anchorShift`) |
| `src/systems/assets.ts` | manifest loading (actions + projectiles), animation build, frame anchors |
| `src/systems/input.ts` | keyboard + touch intent (no debug key) |
| `src/ui/dom.ts` | DOM touch pads, rotate overlay, room indicator, toast |
| `src/config/tuning.ts` | plain feel constants (no localStorage, no debug panel) |
| `src/styles.css` | DOM UI (weapon select, pads, room, rotate) |
| `config/*.json` | `controls`, `weapons`, `rooms`, `assets.override`, `skills`, `weapon_select` |
| `src/skills/*` | skill config, assets, progression, dummies, pooled system, HUD, inspector tab |
| `tools/prepare-assets.mjs` | art scan → `public/assets` + manifest (incl. `projectiles`) + report + UI art + weapon debug image |
| `tools/prepare-skill-assets.mjs` | skill art mapping + `#00ff00` chroma-key/despill + downscale |
| `tools/bundle-single.mjs` | inlines JS/CSS/images/manifests into `release/VentureZaxc.html` |
| `tools/phone.mjs`, `tools/png.mjs`, `tools/clean_frames.py` | LAN URL helper, PNG reader, frame cleanup |
| `AI Sessions md/` | raw logs, `index.md`, `TEMPLATE.md`, `journal.jsonl` |

Content folders at repo root stay as authored: `UI/`, `Backgrounds/`, `Characters Assets/`
(incl. `NEW Weapon NA/`, `Casting Actions/`), `Movements/`, `Effects/`.

---

## Asset pipeline — the sharp edges

- Originals never move. `prepare-assets.mjs` copies to `public/assets/` with lowercase underscore names.
- **`UI` is skipped** by the `SKIP` set. The weapon-select art is copied by hand to
  `public/assets/ui/weapon/weapon_selection.png` and pinned in the cleanup `keep` set, otherwise the
  unreferenced-file sweep deletes it on the next run.
- The source file is `UI/Weapon/weapon selector.png` (a 2172×724 three-panel-high strip). The exporter
  normalises the name; it matches `UI/**/*.png` and prefers a file with "select" in the name.
- **Filenames drive mapping.** Weapon tokens (`sword`, `bow`, `claymore`, `polearm`, `spear`) win over the
  generic `Movements` art; action tokens are `run/jump/fall/dash/attack/idle/standing`.
- `SKIP` matches **directory names**, exact strings including spaces — currently `build`, `frames_clean`,
  `Casting Actions`, `Skill Projectiles`, `Skill Impact Effects`, and `UI`.
- Multi-PNG actions become sorted frame lists. A single PNG is treated as a strip/grid and flagged
  `needs_confirmation` when ambiguous.
- `config/assets.override.json` keys on action id or source path. Current entries: `idle` (`resize: 0.434`,
  `offsetX: 8`) and the four `*_attack` actions at `scale: 1.43`.
- Anchors: `frames.json` per-frame `anchor` is preferred (`refBottom`/`groundGap`, `anchorX`);
  otherwise the opaque bbox bottom is used. `idle` is baked down ×0.434 so it matches movement pixels.
- **Standalone projectiles are manifest entries.** A PNG whose name contains `projectile` (e.g.
  `bow_projectile.png`) is not an action: `prepare-assets.mjs` records it in `manifest.projectiles`
  (`id`, `weapon`, `src`, size) and pins it in the cleanup `keep` set. `assets.ts` loads each as
  `vz:proj:<id>` via `allActionFiles()`, so `BootScene` needs no special case and `bundle-single.mjs`
  base64-inlines it for `file://`.
- `assets_report.txt` shows **0 unmapped** plus `UI:` and `PROJECTILES` lines.
- Weapon-select regions: `config/weapon_select.json` (four `{weapon, rect}` fractions) wins over
  auto-detection; detection falls back to four equal columns. `npm run assets` writes
  `build/ui-debug/weapon-select.png` (gitignored) with the rects drawn and numbered.

---

## What works

6 rooms with pixel-detected floors, lazy loading ±1, parallax/sway/ambient particles. Player run,
variable-height jump, double jump, coyote time, input buffering, ground/air dash, 4 weapons with
8-frame attacks, hit-stop/shake/juice, keyboard 1–4 weapon swap. Attacks are steerable: holding the
opposite direction mid-swing flips the character and re-aims the hit/arrow up to the release frame.
Weapon selection is the first screen: full-bleed art, four rect hotspots, glow + scale pop, ~0.3 s then
the game starts with that weapon; last pick is only remembered for the highlight. Three training dummies
(100/120/150 HP, one patrolling, HP bars, hit flash, 1.8 s respawn) react to melee, bow arrows and all
three skills. The bow fires the real `bow_projectile.png` art (flipped to face left) exactly on the
05→06 frame boundary (`hitTime: 0.625`). Skills 1–3 stop and spawn their impact on the first target
(`pierce: 0`), with cast pose/bar, dash-cancel, input buffer, pooled swept-collision projectiles,
floating damage. DOM touch pads from `config/controls.json`
(incl. the 3-button skill arc), rotate overlay, toast, room indicator. Single-file offline build runs
from `file://`.

---

## Open threads

1. **Weapon panel order is an assumption**: sword/bow/polearm/claymore left→right, from the requested
   brief, not OCR. Check `?weaponselect-debug` (or `build/ui-debug/weapon-select.png`) and edit
   `config/weapon_select.json` if a panel is labelled wrongly.
2. **Phone-only behaviours unverified**: touch ergonomics (3-button skill arc), fullscreen/orientation
   lock from the selector tap, haptics, safe-area insets, iOS Safari. Use `npm run phone`.
3. **`.gitignore` currently only ignores `build/`. `node_modules`, `dist/`, `dist-single/`, and session
   logs remain tracked** until intentionally untracked.
4. **Pages deploy**: re-deploy `dist` and verify `/bundle/*.js`, `/manifest.webmanifest`,
   `/assets/ui/weapon/weapon_selection.png`, and `/assets/characters_assets/new_weapon_na/bow_projectile.png` after this pass.
5. **Progression wiring**: `unlockSkill`/`lockSkill`/`isUnlocked` are ready; `unlockAllForTesting` is a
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
- **Logs are archive; this file is the interface.** Concatenating transcripts costs ~650k tokens and
  invites partial reads.
- **Pierce fix is data + persistence, not a code path** (Dec 1): the removal branch in
  `system.ts` was already identical for all skills; `skill_2/3` had `pierce: 1/3`, and
  `src/skills/config.ts` reloaded old pierce values from localStorage. Both sources removed.
- **Settings removed wholesale** (Dec 1): no gear button, no panel, no backtick, no saved overrides,
  so the game always runs `tuning.ts` defaults and can't drift between devices.
- **Legacy single dummy deleted** (Dec 1): it overlapped the three skill dummies and was gated by a
  setting. Melee and bow now hit the skill dummies instead.
- **Weapon select is a DOM overlay, not a Phaser scene** (Dec 1): the art is one 2172×724 picture with
  CSS positioning, smooth filtering, and glow/pop transitions; the Phaser scene is only the state.
- **`fit: "contain"` rather than "cover"** (Dec 1): the art is 3:1 on a ~16:9 screen, so cover crops
  ~20 % per side and cuts the outer two weapon panels. Contain fills the width and leaves dark
  letterbox bars that match the art's own padding. One-word change in `config/weapon_select.json`.
- **`?inspector` only** (Dec 1): the Inspector stays as a hidden developer tool with no UI entry point.
- **Facing unlocks during attacks** (Dec 1): `player.ts` only froze `facing` in `attack`; movement was
  already allowed. Dropping that guard makes the swing steerable and re-aims the hit box before the
  release frame. Casting still locks facing.
- **Projectiles are manifest entries, not hand-copied files** (Dec 1): any PNG named `*projectile*`
  becomes `manifest.projectiles` (`id`, `weapon`, `src`, size), loaded as `vz:proj:<id>`. This keeps
  `unmapped=0` and stops the cleanup sweep from deleting the art.
- **Bow releases on the 05→06 boundary** (Dec 1): `bow_attack_05` still has the arrow nocked and `06`
  is released, so `hitTime` is `0.625` (5/8 of the 8-frame clip).

---

## Next steps (pick one, then say so)

- Verify the four weapon rects in `?weaponselect-debug` and fix `config/weapon_select.json` if the
  weapon order is wrong.
- Re-deploy `dist` to Pages and verify the three URLs (plus the new UI asset).
- Phone pass: touch, fullscreen from the selector, orientation, safe areas.
- Add `.gitignore` (`node_modules/`, `dist/`, `dist-single/`, `.tmp-*`, `.wrangler/`) and untrack what it
  covers — careful, history keeps the blobs.

---

## Keeping this file useful

At the end of each session: update **Status**, **What works**, **Open threads**, and **Decisions**;
append one JSON line to `AI Sessions md/journal.jsonl`; if a full log is wanted, follow
`AI Sessions md/TEMPLATE.md` and save as `AI Sessions md/Session N.md`. Keep this file under ~300 lines.
