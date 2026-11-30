# HANDOFF — VentureZaxc

**The one file an agent should read first.** It is the current truth about this repo, kept under ~300 lines.
Do **not** rewrite history here, and do **not** append — replace stale lines so this stays small.

- Raw conversation logs live in `AI Sessions md/` (Sessions 1–6). They are **archive, not input** —
  each is 160k–650k tokens. Grep them, never read them whole.
- One-line decision history: `AI Sessions md/journal.jsonl`.
- Agent rules: `AGENTS.md`.

---

## Status — 2026-11-30

- Branch `main`, base commit **`9b9368d "Version 1.2 Fixes"`** (2026-11-30 17:55), plus additive skill system work.
- **Skill system implemented** behind `tuning.skillsEnabled` (default `true`) in `src/skills/`, `config/skills.json`,
  and `tools/prepare-skill-assets.mjs`. Disabling `skillsEnabled` restores baseline behavior verbatim.
- Live: **venturezaxc.pages.dev** — Cloudflare Pages, build `npm run build`, output `dist`
  (last verified Nov 29, Session 5).
- Offline build: `release/VentureZaxc.html`, self-contained (includes `skills_manifest.json` data URIs).
- Main manifest: **8 actions** — `idle`, `run`, `jump`, `dash`, `bow_attack`, `claymore_attack`,
  `polearm_attack`, `sword_attack`. Skills manifest: **3 skills** (`skill_1`–`skill_3`) with cast,
  chroma-keyed & downscaled projectile, and impact animations.

Stack: Vite 8 + TypeScript 5.9 + Phaser 4.2, logical resolution 960×540 (FIT), mobile-landscape first,
pixel art at NEAREST. No framework, no test suite, no linter.

---

## Build & run

```bash
npm install
npm run assets        # scan art -> public/assets + manifest.json + assets_report.txt
npm run dev           # http://localhost:5173  (predev runs assets first)
npm run phone         # dev server on LAN, prints phone URL
npm run build         # tsc --noEmit && vite build -> dist/
npm run build:single  # -> dist-single/ and release/VentureZaxc.html (one offline file)
npm run preview       # serves dist/ on :4173
```

`?inspector` (or the title-screen button) opens the Asset Inspector.
Do not run `git checkout HEAD -- .` or `git reset --hard` here; commit small descriptive commits instead.

---

## Where things are

| Path | What it is |
| --- | --- |
| `src/main.ts` | Phaser boot, scale config |
| `src/scenes/GameScene.ts` | rooms, player wiring, camera, HUD hooks |
| `src/scenes/InspectorScene.ts` | asset inspector (frames, anchors, feet line) |
| `src/entities/player.ts` | movement/attack state machine; sprite anchoring near the bottom (`refBottom`, `frame.groundGap`, `anchorShift`) |
| `src/systems/assets.ts` | manifest loading, animation build, frame anchors |
| `src/systems/input.ts` | keyboard + touch intent |
| `src/ui/dom.ts` | DOM touch pads, title/orientation overlays, debug panel |
| `src/config/tuning.ts` | every feel value; debug panel persists overrides to localStorage |
| `src/styles.css` | DOM UI |
| `config/*.json` | `controls`, `weapons`, `rooms`, `assets.override`, `skills` |
| `src/skills/*` | skill config, asset loader, progression hook, 3-dummy setup, pooled system, HUD/debug UI, inspector tab |
| `tools/prepare-assets.mjs` | art scan → `public/assets` + manifest + report |
| `tools/prepare-skill-assets.mjs` | skill art mapping + `#00ff00` chroma-key/despill + downscale → `public/assets/skills/` + `skills_manifest.json` |
| `tools/bundle-single.mjs` | inlines JS/CSS/images/manifests into `release/VentureZaxc.html` |
| `tools/phone.mjs`, `tools/png.mjs`, `tools/clean_frames.py` | LAN URL helper, PNG header reader, frame cleanup |
| `AI Sessions md/` | raw logs, `index.md`, `TEMPLATE.md`, `journal.jsonl` |

Content folders at repo root stay as authored: `Backgrounds/`, `Characters Assets/` (incl. `NEW Weapon NA/`,
`Casting Actions/`), `Movements/`, `Effects/`.

---

## Asset pipeline — the sharp edges

- Originals never move. `prepare-assets.mjs` copies to `public/assets/` with lowercase underscore names.
- **Filenames drive mapping.** Weapon tokens (`sword`, `bow`, `claymore`, `polearm`, `spear`) win over the
  generic `Movements` art; action tokens are `run/jump/fall/dash/attack/idle/standing`.
- `SKIP` is matched against **directory names**, exact strings including spaces —
  currently `build`, `frames_clean`, `Casting Actions`, `Skill Projectiles`, and `Skill Impact Effects`.
  Skill art is handled separately by `tools/prepare-skill-assets.mjs` (runs in `npm run assets`).
- Multi-PNG actions become sorted frame lists. A single PNG is treated as a strip/grid and flagged
  `needs_confirmation` when ambiguous.
- `config/assets.override.json` keys on action id or source path. Current entries: `idle` (`resize: 0.434`, `offsetX: 8`)
  and the four `*_attack` actions at `scale: 1.43`.
- Anchors: `frames.json` per-frame `anchor` is preferred (`refBottom`/`groundGap`, `anchorX`);
  otherwise the opaque bbox bottom is used. `idle` is baked down ×0.434 (`resize: 0.434`) so the
  high-res standing art matches movement pixels.
- `assets_report.txt` now shows **0 unmapped** files (`Skill *` folders moved to `skills_manifest.json`).

---

## What works

6 rooms with pixel-detected floors, lazy loading ±1, parallax/sway/ambient particles. Player run,
variable-height jump, double jump, coyote time, input buffering, ground/air dash, 4 weapons with
8-frame attacks, hit-stop/shake/juice toggles. Additive skill system (`skill_1`–`skill_3`, U/I/O +
second-arc touch buttons with cooldown sweep, cast pose/bar, dash-cancel, input buffer, pooled
swept-collision projectiles, fast timed impacts, floating damage, 3-dummy test toggle, Skills debug
section, Inspector Skills tab, and `unlockSkill`/`lockSkill`/`isUnlocked` progression hook). DOM touch
pads from `config/controls.json`, debug panel with persistence, orientation overlay, Asset Inspector.
Single-file offline build runs from `file://`.

---

## Open threads

1. **Phone-only behaviours unverified**: touch ergonomics (including the new 3-button skill arc),
   fullscreen/orientation lock, haptics, safe-area insets, iOS Safari. Use `npm run phone`.
2. **`.gitignore` currently only ignores `build/`** (`build/skill-debug/`). `node_modules`, `dist/`,
   `dist-single/`, and session logs remain tracked until intentionally untracked.
3. **`release/VentureZaxc.html` size & `file://` limits**: `file://` blocks fullscreen/orientation lock
   on some browsers; `npm run preview` is the fallback for testing.
4. **Pages deploy**: re-deploy `dist` to Cloudflare Pages and verify `/bundle/*.js` returns JavaScript
   and `/manifest.webmanifest` returns JSON after this skill addition.
5. **Progression wiring**: `unlockSkill`/`lockSkill`/`isUnlocked` are ready (`unlockAllForTesting` defaults
   to `true` until a story/encounter flow unlocks skills).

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

---

## Next steps (pick one, then say so)

- Add `.gitignore` (`node_modules/`, `dist/`, `dist-single/`, `.tmp-*`, `.wrangler/`) and untrack what it
  covers — careful, history keeps the blobs.
- Re-deploy `dist` to Pages and verify the three URLs.
- Phone pass: touch, fullscreen, orientation, safe areas.
- Design a skill system around `Casting Actions` + `Effects/` behind the existing action/override model.

---

## Keeping this file useful

At the end of each session: update **Status**, **What works**, **Open threads**, and **Decisions**;
append one JSON line to `AI Sessions md/journal.jsonl`; if a full log is wanted, follow
`AI Sessions md/TEMPLATE.md` and save as `AI Sessions md/Session N.md`. Keep this file under ~300 lines.
