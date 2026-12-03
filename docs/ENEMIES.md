# Enemies

Three enemies: the boss `first_enemy_boss` and two hovering mobs, `voidclaw_stalker` and
`voidshard_wraith`. Each area (`config/areas.json`) spawns its own list, they chase the
player, swing when in range, take damage on the measured body box only, play a death
animation and fade out. `config/enemies.json` is the only file you edit for tuning;
everything else is generated.

## Art and mapping

Source art lives in `Enemy Character Assets/<Enemy Name> Assets/` and is never modified.
Every directory under `Enemy Character Assets/` is one enemy type, so adding a
`Second Enemy Assets/` folder needs no code change.

`Enemy Character Assets/Enemy Mobs/` is the exception: it packs several types in one
folder, so `tools/enemy-mobs.mjs` owns it as a separate step. The text before the action
word picks the type (`First Enemy Mob` → `voidclaw_stalker`, `Second Enemy Mob` →
`voidshard_wraith`) and the word picks the clip: `Attacking` → `attack`, `Crawling` →
`run`, `Levitating` → `run` (the wraith has no Crawling art), `Dying` → `die`,
`Standing`/`Idle` → `idle`, `Running` → `run`, `Jumping` → `jump`. Unknown mob names or
words go to `unmapped`. Neither mob ships idle art, so `src/enemies/assets.ts` builds an
idle from the first run frame and the hover bob supplies the motion.

File names drive the mapping:

```
First Enemy Boss Attacking Frame 3.png  ->  first_enemy_boss / attack / frame 3
```

| Word in the name | Action | FPS | Loop |
| --- | --- | --- | --- |
| `Standing` | `idle` | 6 | yes |
| `Running` | `run` | 12 | yes |
| `Attacking` | `attack` | 12 | no |
| `Jumping` | `jump` | 10 | no |
| `Dying` | `die` | 12 | no |

- The enemy id is the text before the action word (`First Enemy Boss` → `first_enemy_boss`).
  If the name has no prefix, the folder name is used. Mob ids come from the table in
  `tools/enemy-mobs.mjs`, so `First Enemy Mob` can never merge into the boss.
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

## Boss powers (`Enemy Power N/` subfolders)

A boss power set is a subfolder of the enemy folder, e.g.
`Enemy Character Assets/First Enemy Boss Assets/Enemy Power 1/`. It is scanned separately from
the base actions, so its `Attack` words can never merge into the enemy's `attack` action.
The folder name becomes the power id (`Enemy Power 1` → `power_1`) and the phrase in the
file name becomes the kind, case-insensitive:

| Phrase in the name | Kind | Default type |
| --- | --- | --- |
| `Charging` | `charge` | `body` (feet-aligned pose) |
| `Blasting` | `blast` | `body` (feet-aligned pose) |
| `Projectile` | `projectile` | `effect` (centred on its opaque box) |
| `Attack Impact` | `impact` | `effect` (centred on its opaque box) |

`Attack Impact` is checked first. Any other name lands in `unmapped`; the frame number is
the last integer and frames are sorted numerically. Cleaned frames are written to
`public/assets/enemies/<enemy_id>/powers/<power_id>/<kind>_<NN>.png`, with frame counts,
sizes and boxes in the `powers` section of `enemies_manifest.json`. The same chroma method
runs (corners sampled per frame; already-transparent frames are kept untouched), and each
power set gets its own magenta + dark-grey contact sheet in `build/enemy-debug/`.

`charge`/`blast` are the boss's own body animations: measured like the other actions and
aligned by the feet row. `projectile`/`impact` are effects: they use the full opaque box.
All four default to the enemy's runtime scale, so the pixel density matches; a per-kind
`scale` multiplies it. A downscale is baked only when the art is more than 2.5× its
on-screen size. The art faces right and is flipped when facing left.

### How a power runs

1. **Choose** — when its cooldown is ready, the player is alive, and the player is between
   `minRange` and `maxRange`; otherwise the melee chase continues. The first use waits
   `initialDelay` after the enemy lands.
2. **Charge** — faces the player and locks that facing, stands still for `chargeTime`,
   takes damage and flashes but is not knocked back (poise). The last 0.3 s shows a pulsing
   glow as the warning.
3. **Blast** — plays the `blast` clip fast. Exactly one projectile spawns on the clip's
   **last frame** (where the art already shows the shot leaving), just beyond the hurtbox,
   at 45 % of the body height (a jump clears it) unless `spawnOffset.y` says otherwise.
   `spawnOffset.x` (140 for `power_1`) and `kinds.projectile.scale` (1.1) align that sprite
   with the blast frame 3 head, so the handoff has no visible jump or size pop. After
   `blastTime` the last frame holds through `recovery`.
4. **Projectile** — travels horizontally at `projectileSpeed`, looping its frames at
   `projectileFps`, hit area = opaque bbox × `hitboxScale`. Touching the player body calls
   `takeHit()`; a dash through it returns `false`, which counts as a dodge and the shot
   keeps flying. A real hit, the ground or leaving the room removes it and plays `impact`
   once at the contact point, at skill 3's impact speed (read from `config/skills.json`,
   `skills.skill_3.visuals.impact`, never hardcoded). Shots are pooled (cap 8) and drawn
   at depth 20, above enemies and below the HUD. Dying cancels the power and clears that
   enemy's shot; room changes and the back button clear all shots and impacts.

### Power fields (`enemies.<id>.powers[]`)

| Key | Meaning |
| --- | --- |
| `id` | Power id, must match the folder (`power_1`). |
| `chargeTime` | Seconds of charge; the charge frames are spread evenly over it (default 1.5). |
| `blastTime` | Seconds the blast clip plays (default 0.15). |
| `projectileSpeed` | Horizontal projectile speed, logical px/s (default 300). |
| `projectileFps` | Looping projectile frame rate (default 12). |
| `damage` | Damage the projectile deals (default 18). |
| `cooldown` | Seconds between power starts (default 6). |
| `initialDelay` | Seconds after landing before the first use (default 2). |
| `minRange` / `maxRange` | Distance band the player must be in, px from the enemy centre (default 220 / 700). |
| `recovery` | Seconds standing still after the blast (default 0.4). |
| `hitboxScale` | Projectile hit area = opaque bbox × this (default 0.7). |
| `spawnOffset` | `{x, y}` override: `x` = px from the centre in the facing direction, `y` = px from the feet (negative is up). `null` uses the measured default. |
| `kinds.<kind>.type` | `body` or `effect` — switch it if the guess for a kind is wrong. |
| `kinds.<kind>.scale` | Multiplier on the enemy's runtime scale for that kind (default 1). |

`powers` is a list, so a second power is a config edit plus a folder — no code change.

## config/enemies.json

| Key | Meaning |
| --- | --- |
| `maxEnemies` | Living-enemy cap (default 5); area waves respect it. |
| `spawnX` | Entrance target as a fraction of the 960 px view (default 0.85). |
| `entrance` | Default entrance: `leapIn` or `riseUp`. |
| `bodyHeightScale` | Enemy body height as a multiple of the player's body height (default 1.1). |
| `footSink` | Pixels the sprite is pushed into the ground so the feet overlap the grass like the player's `FOOT_SINK` (default 6). Per-enemy override: `enemies.<id>.footSink`. |
| `healthBar` | Bar theme: `width`, `height`, `offsetY`, `panel`, `border`, `fill`, `highlight`, `ghost`, `ghostAlpha`, `nameColor`, `nameSize`. |
| `bossBar` | Screen-fixed top-centre bar for `boss` enemies: `width`, `height`, `top`, `nameSize`, `nameColor`, `panel`, `border`, `fill`, `highlight`, `ghost`, `ghostAlpha`. |
| `enemies.<id>.name` | Display name above the floating bar and on the boss bar. |
| `enemies.<id>.boss` | `true` makes the screen-fixed `bossBar` track this enemy; the floating bar still draws. |
| `enemies.<id>.floatingName` | Draws the name above the floating bar. Defaults to on, except for `boss` enemies, which use only the top-centre bar. |
| `enemies.<id>.hover` | `{ height, bob, period }`: levitation. `height` px above the ground, `bob` px amplitude, `period` seconds per bob (14 / 3 / 1.6 for the mobs). The hurtbox, bar and a ground shadow follow; dying settles back to the ground. |
| `enemies.<id>.maxHp` | Health (default 150). |
| `enemies.<id>.behavior` | `melee` (default) chases and attacks; `stand` keeps the old statue behaviour. Jump art is loaded but has no combat logic yet. |
| `enemies.<id>.moveSpeed` | Ground-run speed while chasing, px/s (default 170). |
| `enemies.<id>.attackRange` | Centre-to-centre distance at which it stops and swings (default 96). |
| `enemies.<id>.attackCooldown` | Seconds between attack starts (default 1.05). |
| `enemies.<id>.attackHit` | Fraction of the attack clip before damage lands (default 0.45). |
| `enemies.<id>.damage` | Damage per hit to the player (default 10). Player HP and i-frames are `playerMaxHp` / `playerInvuln` in `src/config/tuning.ts`. |
| `enemies.<id>.footSink` | Pixels of extra sink for this enemy only; falls back to the top-level `footSink`. |
| `enemies.<id>.entrance` | Overrides the global entrance. `leapIn` arcs in with the Jumping frames; `riseUp` rises through the ground line with purple smoke (clipped until it lands). |
| `enemies.<id>.facing` | Direction the art itself faces (`right` here). Flip is automatic. |
| `enemies.<id>.scale` | Extra multiplier on top of the measured body-height match. |
| `enemies.<id>.hurtbox` | `{x, y, w, h}` in texture pixels, `x`/`y` relative to the sprite centre and the feet line. **A value here wins over the measured box.** Set it to `null` to let the next `npm run assets` re-measure it. |

Damage is only tested against that hurtbox — never the sprite bounds, the spear or
the flames. Melee swings, bow arrows and all three skills use the same
`DamageableTarget` interface (`src/combat/target.ts`).

## Runtime

- `src/enemies/manager.ts` keeps the area's enemies and spawns its list as a wave on
  first entry (0.4 s stagger, 0.11 screen-widths further left each time), fades them out
  when the area is left, and enforces `maxEnemies`.
- **Areas** — `config/areas.json` maps area 1–5 to `{ id, count }` lists; area 5 is the
  boss. `src/areas/progress.ts` remembers cleared areas in memory only. While an area has
  a living (or queued) enemy, both edges act as walls and pushing into one shows
  `[Area not Cleared]`; clearing it opens them. Progress resets on defeat and on returning
  to the weapon selector.
- `src/enemies/entity.ts` is the state machine: `entering → idle ↔ run → attack`, flash +
  knockback when hit, `dying → dead` (Dying frames ≈12 fps, then a 0.4 s fade). The melee
  brain faces the player, runs until `attackRange`, waits for its cooldown, and plays one
  attack clip; damage lands at `attackHit` of the clip only if the player body is still in
  front and vertically in the swing band (jumping over a swing avoids it). Enemies keep a
  ~40 px gap from an ally ahead so a wave spaces out. It cannot be hit until it lands/
  rises; a cleared area does not respawn.
- The player carries HP (`tuning.playerMaxHp`), i-frames (`tuning.playerInvuln`), knockback
  and a hit flash. HP 0 fades to black and returns to the weapon selector; the HP bar is
  drawn by `GameScene.updateHpBar()`.
- **Dashing is a dodge.** If a swing would connect while the player's state is `dash`,
  `Player.takeHit()` returns `false` without damage or knockback, and `GameScene` pops a
  small `Dodge!` label beside the player that scales in, drifts up and dissolves. The enemy
  skips its hit shake/ring when `takeHit()` reports no damage. Idle standing still takes
  the hit as normal.
- `src/enemies/healthBar.ts` draws the themed bar and the slowly draining ghost segment
  at whole-pixel positions; it follows the enemy (hover included) and disappears on death.
  `bossBar.ts` is
  the same idea but screen-fixed at the top centre with the name above it; the manager
  shows it for the lowest-uid living `boss` enemy and hides it on death, retirement or
  area change.
- `src/enemies/assets.ts` matches the measured body to `bodyHeightScale` and loads frames
  from `enemies_manifest.json` (including power frames).
- `src/enemies/powerConfig.ts` holds the power defaults, the charge/blast/projectile frame
  rates and skill 3's impact timing. `src/enemies/powerSystem.ts` is the pooled projectile
  + impact layer owned by the manager.

## Checking it

- `?inspector` → **ENEMIES** tab: plays every action, draws the hurtbox and feet line.
- `?hitboxes`: enemy hurtboxes (orange), player body/attack boxes, arrow and skill
  projectile hit areas, and boss power projectile boxes (pink). Enemy outlines are
  debug-only and never draw during normal play.
- `?bosspower` (testing only): the enemy uses Power 1 every 3 s regardless of range or
  cooldown, for inspecting the charge warning, blast and projectile in motion.
- `build/enemy-debug/<id>_magenta.png` and `_darkgray.png`: cleaned frame sheets.
- The back button (or `Esc`) returns to the weapon selector and resets area progress.
