# VentureZaxc v1.1 — roam test

Mobile-landscape 2D pixel side-view action test built with Vite + TypeScript + Phaser.
No build step is needed for assets: `npm run assets` scans the folders in the project root
and writes `public/assets/manifest.json`.

## Commands

```bash
npm install
npm run assets      # scan art -> public/assets + manifest.json + assets_report.txt
npm run dev         # local dev server
npm run phone       # dev server on the LAN + prints the phone URL
npm run build       # typecheck + production build in dist/
npm run build:single# one offline file: release/VentureZaxc.html (send via Telegram)
```

Open `http://localhost:5173/?inspector` (or the title-screen button) for the Asset Inspector.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | A / D or arrows | left pad |
| Jump / double jump | W / Space / Up (hold for height) | JUMP |
| Dash | Shift | DASH |
| Attack | J | ATK |
| Weapon 1–4 | 1 2 3 4 | debug panel |
| Debug panel | ` | ⚙ (top-right) |

## Config files

- `config/controls.json` — touch button id, label, action, group (`move` = left pad, `act` = right pad), icon and disabled.
- `config/weapons.json` — per-weapon reach, duration, hit time, hit-stop, shake, damage, bow arrow speed.
- `config/rooms.json` — per-room `groundY` / `groundOffset` / wall overrides and global defaults.
- `config/assets.override.json` — per-action overrides (`frameSize`, `columns`, `rows`, `fps`, `loop`, `align`, `facing`, `scale`, `offsetX`, `offsetY`, `name`, `resize`). Key by action id (`sword_attack`) or source path. `resize` bakes a downscale into the copied frames, so art authored at a different resolution keeps the same pixel density as the rest.

All feel values live in `src/config/tuning.ts` and are editable live in the debug panel
(persisted to localStorage). Every juice effect has a toggle.

## Asset rules

- Originals stay where they are. `tools/prepare-assets.mjs` copies them to `public/assets/`
  with lowercase underscore names and reads PNG sizes from the header.
- Filenames drive mapping: weapon tokens (sword/bow/claymore/polearm/spear) and action tokens
  (run/jump/fall/dash/attack/idle). Weapon art wins over the generic `Movements` art.
- Multi-PNG actions become sorted frame lists. A single PNG is treated as a strip/grid, with
  `needs_confirmation` when the grid is ambiguous.
- Sprites are anchored at the frame bottom-centre with an opaque-bbox ground reference, so the
  run bob survives and the feet land on the detected grass line.
- The floor is detected per room from canvas pixels (bottom 40%, strongest brightness drop),
  with a fallback at 81% height. `config/rooms.json` can override it.

## Notes

- Logical resolution is 960×540, scaled with FIT. Sprites are nearest-neighbour; backgrounds
  are pre-scaled with smooth filtering into canvas textures.
- Rooms load lazily (current ± 1) and release the rest.
- The single-file build inlines the manifest, JS, CSS and every image as data URIs, so it runs
  from `file://` after Telegram downloads it. On iOS, open it from Files in a real browser;
  "Add to Home Screen" only works from the hosted `dist/` build.
