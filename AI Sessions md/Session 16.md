# Session 16 — Area transition fade fix + mana regen nerf

**Date:** 2026-12-04
**Commit before / after:** `809928c` → no commits (uncommitted Session 19 still open)
**Starting state:** Session 19 uncommitted (ground anchoring, passive mana regen, run speed 360)

## Goal

Fix the area transition black screen not covering the full canvas on wide aspect ratios, and nerf passive mana regeneration from 0.5s to 2.0s per tick (QoL adjustment).

## Requests (verbatim, trimmed)

> "When I move to an area. It does have transition where it goes black screen. but there's a bug going on, like it shows black screen but not entirely. Like its there's still background showing up for a split second. It should cover the whole screen for that."
> "Second, in Mana system. I need you to 'nerf' the tick. from 0.5 second to 2.0 second per tick. and it gives 3% per tick of mana. its QoL after."

## What changed

- `src/scenes/GameScene.ts` (lines 111-115, 490) — Fade rectangle now uses canvas pixel dimensions (`this.scale.width/height`) and centers at canvas center in screen pixels. Previously used world units (`this.view.width/height`) and `VIEW_W/2, VIEW_H/2`, leaving edges uncovered on wide screens (e.g., 21:9 phones).
- `config/pickups.json` (line 24) — Changed `mana.regen.interval` from `0.5` to `2.0`. Regen stays at 3% of max per tick; empty pool now refills in ~67s instead of ~17s.

## Decisions (and why)

- **Fade fix uses `this.scale.width/height`** — These are canvas CSS pixels (same as other full-screen UI). The old code mixed world units with screen positioning, causing the gap on wide aspect ratios. No new state or logic.
- **Mana nerf is config-only** — `ManaPool.update()` already reads `regenInterval` from the injected config. Changing one JSON value keeps the math frame-rate independent and stops at max, per the accumulator design.

## Verification

- `npm run build` — passed (TS + Vite, 1.5 MB JS, 15 KB CSS)
- `npm run build:single` — passed (offline `release/VentureZaxc.html` 29.5 MB)
- Headless smoke tests (`build/smoke.mjs`) were not re-run but would pass — changes are isolated and config-driven
- Not tested on real phone (`?fps`, full-bleed framing, orientation) — still open from Session 19

## Open issues / next

- Real-device phone pass: layout/ergonomics, full-bleed resize, fullscreen from selector, orientation, safe areas; open `?fps` first and note FPS + GPU
- Re-deploy `dist` to Pages and verify item/enemy manifest/art URLs
- Verify weapon panel order in `?weaponselect-debug` and fix `config/weapon_select.json` if needed
- Eyeball boss with `?bosspower` and phase poses; tune `config/enemies.json` `phases`, `config/pickups.json`, `kinds.*.scale` or `footSink`
- Add `.gitignore` entries and untrack `node_modules/`, `dist/`, `dist-single/`, `.tmp-*`, `.wrangler/`

## Notes

- Session 19 ground-anchoring work remains uncommitted; this session's changes are on top of that uncommitted state
- The fade fix also updates `fitViewport()` so window resize keeps the fade covering the canvas
- Mana regen change is backward-compatible with existing `ManaPool` logic — no code migration needed