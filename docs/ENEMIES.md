# Enemies

The first enemy (`first_enemy`) replaces the old training dummies. One enters per
room, chases the player with its Running frames, swings its melee weapon when in range,
takes damage on its measured body box only, plays a death animation and fades out.
`config/enemies.json` is the only file you edit for tuning; everything else is generated.

## Art and mapping

Source art lives in `Enemy Character Assets/<Enemy Name> Assets/` and is never modified.
Every directory under `Enemy Character Assets/` is one enemy type, so adding a
`Second Enemy Assets/` folder needs no code change.

File names drive the mapping:

```
First Enemy Attacking Frame 3.png  ->  first_enemy / attack / frame 3
```

| Word in the name | Action | FPS | Loop |
| --- | --- | --- | --- |
| `Standing` | `idle` | 6 | yes |
| `Running` | `run` | 12 | yes |
| `Attacking` | `attack` | 12 | no |
| `Jumping` | `jump` | 10 | no |
| `Dying` | `die` | 12 | no |

- The enemy id is the text before the action word (`First Enemy` → `first_enemy`).
  If the name has no prefix, the folder name is used.
- The frame number is the last integer in the name; frames are sorted numerically.
- Names without an action word, without a number, or with a duplicate frame number
  are reported as unmapped/conflicts, never guessed.

`npm run assets` (or `npm run dev` / `npm run build`, which run it first) calls
`tools/prepare-enemy-assets.mjs`, which:

1. copies cleaned frames to `public/assets/enemies/<enemy_id>/<action>_<NN>.png`;
2. removes the flat green key from the copies only (corners are sampled per frame,
   so `#00ff00` does not have to be exact): pixels within 40/channel of the sampled
   green, plus enclosed strong-green pockets, become transparent; green-tinted edge
   pixels are peeled or despilled. Purple, magenta and the dark outline are preserved;
3. bakes a downscale only when the art is more than 2.5× its on-screen size, so
   NEAREST filtering does not alias;
4. measures each frame's feet row, the largest connected opaque piece, and the dense
   central body box (40 % row/column threshold, 10 % shrink, bottom kept on the feet);
5. writes `public/assets/enemies_manifest.json`, updates `config/enemies.json`
   (measured hurtbox only when you have not set one), appends the `ENEMIES` section to
   `assets_report.txt`, and writes magenta + dark-grey contact sheets to
   `build/enemy-debug/` (git-ignored).

The report also prints per-action feet variance and the chroma counts
(`removed`, `greenEdgeLeft`). Frames are aligned by their feet row; canvas centres are
kept as authored, so the art is never re-centred horizontally.

## config/enemies.json

| Key | Meaning |
| --- | --- |
| `maxEnemies` | Living-enemy cap (default 5). SPAWN/K respects it. |
| `spawnX` | Entrance target as a fraction of the 960 px view (default 0.85). |
| `entrance` | Default entrance: `leapIn` or `riseUp`. |
| `bodyHeightScale` | Enemy body height as a multiple of the player's body height (default 1.1). |
| `healthBar` | Bar theme: `width`, `height`, `offsetY`, `panel`, `border`, `fill`, `highlight`, `ghost`, `ghostAlpha`, `nameColor`, `nameSize`. |
| `enemies.<id>.name` | Display name above the bar. |
| `enemies.<id>.maxHp` | Health (default 150). |
| `enemies.<id>.behavior` | `melee` (default) chases and attacks; `stand` keeps the old statue behaviour. Jump art is loaded but has no combat logic yet. |
| `enemies.<id>.moveSpeed` | Ground-run speed while chasing, px/s (default 170). |
| `enemies.<id>.attackRange` | Centre-to-centre distance at which it stops and swings (default 96). |
| `enemies.<id>.attackCooldown` | Seconds between attack starts (default 1.05). |
| `enemies.<id>.attackHit` | Fraction of the attack clip before damage lands (default 0.45). |
| `enemies.<id>.damage` | Damage per hit to the player (default 10). Player HP and i-frames are `playerMaxHp` / `playerInvuln` in `src/config/tuning.ts`. |
| `enemies.<id>.entrance` | Overrides the global entrance. `leapIn` arcs in with the Jumping frames; `riseUp` rises through the ground line with purple smoke (clipped until it lands). |
| `enemies.<id>.facing` | Direction the art itself faces (`right` here). Flip is automatic. |
| `enemies.<id>.scale` | Extra multiplier on top of the measured body-height match. |
| `enemies.<id>.hurtbox` | `{x, y, w, h}` in texture pixels, `x`/`y` relative to the sprite centre and the feet line. **A value here wins over the measured box.** Set it to `null` to let the next `npm run assets` re-measure it. |

Damage is only tested against that hurtbox — never the sprite bounds, the spear or
the flames. Melee swings, bow arrows and all three skills use the same
`DamageableTarget` interface (`src/combat/target.ts`).

## Runtime

- `src/enemies/manager.ts` keeps the room's enemies, spawns exactly one when a room is
  entered (including room 1 at game start), fades them out when the room is left, and
  enforces `maxEnemies`.
- `src/enemies/entity.ts` is the state machine: `entering → idle ↔ run → attack`, flash +
  knockback when hit, `dying → dead` (Dying frames ≈12 fps, then a 0.4 s fade). The melee
  brain faces the player, runs until `attackRange`, waits for its cooldown, and plays one
  attack clip; damage lands at `attackHit` of the clip only if the player body is still in
  front and vertically in the swing band (jumping over a swing avoids it). Enemies keep a
  ~40 px gap from an ally ahead so SPAWN stacks queue up. It cannot be hit until it lands/
  rises; it does not respawn.
- The player carries HP (`tuning.playerMaxHp`), i-frames (`tuning.playerInvuln`), knockback
  and a hit flash. HP 0 fades to black and returns to the weapon selector; the HP bar is
  drawn by `GameScene.updateHpBar()`.
- **Dashing is a dodge.** If a swing would connect while the player's state is `dash`,
  `Player.takeHit()` returns `false` without damage or knockback, and `GameScene` pops a
  small `Dodge!` label beside the player that scales in, drifts up and dissolves. The enemy
  skips its hit shake/ring when `takeHit()` reports no damage. Idle standing still takes
  the hit as normal.
- `src/enemies/healthBar.ts` draws the themed bar and the slowly draining ghost segment
  at whole-pixel positions; it follows the enemy and disappears on death.
- `src/enemies/assets.ts` matches the measured body to `bodyHeightScale` and loads frames
  from `enemies_manifest.json`.

## Checking it

- `?inspector` → **ENEMIES** tab: plays every action, draws the hurtbox and feet line.
- `?hitboxes`: enemy hurtboxes (orange), player body/attack boxes, arrow and skill
  projectile hit areas. Enemy outlines are debug-only and never draw during normal play.
- `build/enemy-debug/<id>_magenta.png` and `_darkgray.png`: cleaned frame sheets.
- **SPAWN** button (or `K`) adds one more enemy; the back button (or `Esc`) returns to
  the weapon selector.
