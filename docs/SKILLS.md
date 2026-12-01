# VentureZaxc Skill System (`config/skills.json`)

All skill definitions live in `config/skills.json`, and skill code is gated behind `tuning.skillsEnabled` in `src/config/tuning.ts` (default `true`). When `skillsEnabled` is `false`, the game runs identically to baseline without skill UI, casts, or projectiles.

## Top-Level Fields

| Field | Type | Description |
| --- | --- | --- |
| `globalCooldown` | number (s) | Shared recovery window applied after any skill fires (`0.2` s). |
| `inputBuffer` | number (s) | Input queue window when pressing a skill during GCD, cast, or late cooldown (`0.15` s). |
| `maxProjectiles` | number | Pre-allocated pooled projectile count (`32`). |
| `projectileScale` | number | Global multiplier applied to every skill's projectile visual and hitbox size. |
| `impactScale` | number | Global multiplier applied to every skill's impact effect size. |
| `impactDuration` | number (s) | Default target duration to play impact frames (`0.30` s, clamped 24–60 fps). |
| `impactSpeed` | number | Global playback speed multiplier for impact animations (`1.0`). |
| `projectileFps` | number | Fallback travel animation frame rate (`24` fps). |
| `order` | string[] | Skill button / slot order (`["skill_1", "skill_2", "skill_3"]`). |
| `skills` | object | Map of `skill_1`–`skill_3` definitions. |

## Per-Skill Fields (`skills.<id>`)

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Unique skill id (`skill_1`, `skill_2`, `skill_3`). |
| `name` | string | Display name shown in the Skills debug HUD and Inspector tab. |
| `button` | string | Short button label (`S1`, `S2`, `S3`). |
| `castTime` | number (s) | Cast duration; cast frames play evenly over this time and cooldown starts on fire. |
| `cooldown` | number (s) | Per-skill cooldown started when the projectile launches. |
| `moveWhileCasting` | number (0–1) | Movement speed multiplier allowed while casting; facing stays locked at cast start. |
| `cancelableByDash` | boolean | Whether pressing Dash interrupts the cast without consuming cooldown. |
| `speed` | number (px/s) | Horizontal projectile speed in logical pixels per second. |
| `lifetime` | number (s) | Maximum flight time before returning the projectile to the pool. |
| `pierce` | number | Extra targets a projectile passes through **after** its first hit (`0` = stop on the first target). All three skills currently use `0`. |
| `hitInterval` | number (s) | Minimum delay before a piercing projectile can hit the same target again. |
| `hitboxScale` | number | Multiplier on the measured opaque projectile frame size (default `~0.70`–`0.88`). |
| `spawnOffset` | `{ x, y }` | Spawn position relative to player feet (`x` flips with facing). |
| `damage` | number | Placeholder damage number shown in floating damage text and applied to dummies. |
| `hitStop` | number (ms) | Freeze-frame hit-stop duration on impact. |
| `screenShake` | number | Camera shake amplitude on impact (scaled by `tuning.shakeAmount`). |
| `visuals.cast` | `{ fps }` | Preview fps for the Inspector (`castTime` controls in-game frame timing). |
| `visuals.projectile` | `{ fps, loopStart, loopEnd, scale, facing }` | Travel fps, 0-based loop frame slice, per-skill scale, and source facing. |
| `visuals.impact` | `{ targetDuration, impactSpeed, scale }` | Target playback duration, speed multiplier, and scale multiplier. |

## Progression & Asset Pipeline

- **No persistence**: `config/skills.json` is the only source of truth. `src/skills/config.ts` no longer reads or writes `localStorage`, so a stale saved `pierce` value cannot resurrect itself. Edit the JSON, then reload.
- **Progression (`src/skills/progression.ts`)**: `unlockSkill(id)`, `lockSkill(id)`, and `isUnlocked(id)` persist to `localStorage` and emit `skill:unlock` on `bus`. `tuning.unlockAllForTesting` is a code constant set to `true` (there is no settings UI any more).
- **Asset pipeline (`tools/prepare-skill-assets.mjs`)**: Runs inside `npm run assets`, maps files by `skill <N>` in path/filename, chroma-keys `#00ff00` backgrounds with despill, bakes oversized projectiles down at asset time, and outputs `public/assets/skills_manifest.json` + `docs/skills_mapping.txt`.
