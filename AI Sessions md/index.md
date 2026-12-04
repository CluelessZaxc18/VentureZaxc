# Session archive â€” index

`HANDOFF.md` (repo root) is the file agents read. **This folder is the raw archive**: keep it for audit and
for looking up one specific past detail, not for loading wholesale.

| # | File | Date | Size | ~tokens | What it covers |
| --- | --- | --- | --- | --- | --- |
| 1 | `Session 1.md` | Nov 28 | 556 KB / 8.5k lines | ~140k | Built v0.1 "roam test" in one pass: Vite + TS + Phaser 4, asset pipeline + manifest + inspector, 6 rooms with detected floors, player state machine (run/jump/double jump/dash/4 weapons), DOM touch pads, debug panel, offline single-file build. |
| 2 | `Session 2.md` | Nov 28 | 521 KB / 9.3k lines | ~130k | Fixed `build:single` (title logo never inlined), inspector sprite origin, a Phaser `init()` collision (`bootGame()` rename), and the room-switch clamp. Headless-Edge smoke test passed. |
| 3 | `Session 3.md` | Nov 29 | 163 KB / 3.5k lines | ~41k | v1.1 feature/polish pass and Cloudflare Pages deployment attempts; `wrangler login` timed out, no API token on the machine. |
| 4 | `Session 4.md` | Nov 29 | 743 KB / 12.1k lines | ~186k | Audited the v1.1 tree, caught the high-res idle art scale trap (`scale: 0.434`), diagnosed Pages serving the repo root instead of `dist`, committed v1.1. |
| 5 | `Session 5.md` | Nov 29 | 606 KB / 9.8k lines | ~152k | Replaced 6-frame attacks with the 8-frame `NEW Weapon NA` sets, taught the pipeline `frames.json` per-frame anchors, fixed Pages (build `npm run build`, output `dist`). |
| 6 | `Session 6.md` | Nov 30 | 5 KB | ~1.5k | Removed the broken skills experiment without touching Nov 29's weapon work, rebuilt `release/VentureZaxc.html`, consolidated the logs, and set up `HANDOFF.md` / this index / the journal. |
| 7 | `Session 7.md` | Nov 30 | 5 KB | ~1.5k | Built the additive 3-skill system (`src/skills/`, `config/skills.json`, `tools/prepare-skill-assets.mjs`) behind `tuning.skillsEnabled`, chroma-keyed & downscaled projectiles, wired HUD arc, debug steppers, 3-dummy test setup, and Inspector Skills tab; verified `npm run build` & `build:single` (24.7 MB). |
| 8 | `Session 8.md` | Dec 1 | ~11 KB | ~3k | Weapon-select screen replaces the title, settings/debug panel and persistence removed, skills stop on first hit (`pierce: 0`), attacks can turn mid-swing, and the bow fires the real `bow_projectile.png` on the 05â†’06 frame boundary. Verified in headless Chrome. |
| 9 | `Session 9.md` | Dec 1 | ~4 KB | ~1k | First enemy replaces the dummies: name-driven enemy pipeline, chroma clean, measured hand-editable hurtbox, per-room entrance/health bar/death, SPAWN + back buttons, `?hitboxes`, Inspector Enemies tab, and a GameScene restart-state fix. |
| 10 | `Session 10.md` | Dec 2 | 4.9 KB / 64 lines | ~1.5k | Settings gear + layout-only Customize Button Layout modal: measured HUD defaults from `Default Buttons.png`, drag/clamp, opacity, Save/Load 1-2 in localStorage, pause + input lock; rebuilt `dist` and the offline single file. |
| 11 | `Session 11.md` | Dec 2 | ~6 KB / 84 lines | ~1.8k | Boss power `power_1` for the first enemy: `Enemy Power N/` art pass (charge 8 / blast 3 / projectile 3 / impact 9, power-only keys), config-driven charge → blast → pooled projectile with per-frame hitbox, dash-through dodge, impact on hit/ground/exit, `?bosspower` test aid, Inspector playback; both builds passed (28.17 MB). |
| 12 | — (journal only) | Dec 2 | — | — | Boss-presentation pass recorded in `journal.jsonl`: 6 px foot sink, Vharzok name + top-centre boss bar, blast→projectile handoff. No session file was written. |
| 13 | `Session 13.md` | Dec 3 | ~3.6 KB / 75 lines | ~1.2k | Renamed the first-enemy source folder and 51 PNGs to `First Enemy Boss`, moved the runtime id/config to `first_enemy_boss`, kept `power_1` attached, regenerated assets and both builds. |
| 14 | `Session 14.md` | Dec 3 | ~5 KB / 83 lines | ~1.5k | Deleted `Background Landscape 1.png` (theme mismatch) plus its stale published copy, dropped it from the served manifest so room 1 is now Background Landscape 2, and rebuilt `release/VentureZaxc.html` (27.1 MB); left the other agent's in-progress enemy mobs untouched. |
| 15 | `Session 15.md` | Dec 3 | ~6 KB / 96 lines | ~1.9k | Added the two mobs (`voidclaw_stalker`, `voidshard_wraith`) from `Enemy Mobs/` with their own pipeline step, hover + shadow + names, the 5-area clear-to-progress system with `[Area not Cleared]`, and removed the Spawn button. Fixed the bug where every area after 1 was pre-marked cleared during the fade, grounded the stalker, and raised HP (mobs 120/84, boss 360). |
| 16 | `Session 16.md` | Dec 4 | ~3 KB / 55 lines | ~1.2k | Fixed area transition fade to cover full canvas on wide aspects (used world units, now canvas pixels) and nerfed passive mana regen from 0.5s to 2.0s per tick in config/pickups.json. Both builds passed. |

`All Sessions.md` is a byte-for-byte concatenation of Sessions 1–15 with `====== Session N ======`
separators. Convenient for a human in one editor tab; **do not feed it to
an agent** (~650k tokens). It is regenerated by concatenation, so edit the individual session files, not it.

## Adding a session

1. Open a fresh agent session and say: *"Read `HANDOFF.md` and write this session's log to
   `AI Sessions md/Session N.md` using `AI Sessions md/TEMPLATE.md`."*
2. Append one line per decision to `journal.jsonl`.
3. Update the table above, then optionally rebuild `All Sessions.md`.
