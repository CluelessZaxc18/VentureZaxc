export type EnemyActionId =
  | 'idle'
  | 'run'
  | 'attack'
  | 'jump'
  | 'die'
  /** Boss phase poses (body actions, never powers). */
  | 'powering_up'
  | 'unfazed';

/** Boss power animations: two body poses and two effects. */
export type EnemyPowerKind = 'charge' | 'blast' | 'projectile' | 'impact';
/** `body` is aligned to the feet like the other actions; `effect` is centred on its box. */
export type EnemyPowerType = 'body' | 'effect';

export interface EnemyManifestFrame {
  frame: number;
  src: string;
  w: number;
  h: number;
  /** Pixels from the texture bottom to the ground contact row. */
  groundGap: number;
  bbox: { x: number; y: number; w: number; h: number };
  body: { x: number; y: number; w: number; h: number };
  bodyH: number;
  baked: boolean;
}

export interface EnemyManifestAction {
  fps: number;
  loop: boolean;
  count: number;
  frames: EnemyManifestFrame[];
}

export interface EnemyManifestPowerFrame {
  frame: number;
  src: string;
  w: number;
  h: number;
  groundGap: number;
  bbox: { x: number; y: number; w: number; h: number };
  body?: { x: number; y: number; w: number; h: number };
  bodyH?: number;
  baked: boolean;
}

export interface EnemyManifestPowerKind {
  type: EnemyPowerType;
  count: number;
  frames: EnemyManifestPowerFrame[];
}

export interface EnemyManifestPower {
  folder: string;
  kinds: Partial<Record<EnemyPowerKind, EnemyManifestPowerKind>>;
}

export interface EnemyManifestEntry {
  id: string;
  name: string;
  folder: string;
  /** Median measured body height in texture pixels (before runtime scale). */
  bodyH: number;
  /** Runtime scale the build measured for this enemy (informational). */
  runtimeScale?: number;
  /** Boss power sets keyed by power id (`power_1`); absent when none were mapped. */
  powers?: Record<string, EnemyManifestPower>;
  /** Measured hurtbox: x/y are offsets from the sprite centre / feet line, texture pixels. */
  hurtbox: { x: number; y: number; w: number; h: number };
  feetVariance: Partial<Record<EnemyActionId, number>>;
  background: number[] | null;
  actions: Partial<Record<EnemyActionId, EnemyManifestAction>>;
}

export interface EnemiesManifest {
  version: number;
  generatedAt: string;
  playerOnScreenH: number;
  targetBodyH: number;
  enemies: EnemyManifestEntry[];
  unmapped: { source: string; reason: string }[];
  conflicts: { source: string; reason: string }[];
}

export interface EnemyHealthBarConfig {
  width: number;
  height: number;
  offsetY: number;
  panel: string;
  border: string;
  fill: string;
  highlight: string;
  ghost: string;
  ghostAlpha: number;
  nameColor: string;
  nameSize: number;
}

/** Screen-fixed boss bar at the top centre, with the name above it. */
export interface BossBarConfig {
  width: number;
  height: number;
  /** Y of the name's top edge; the bar sits below it. */
  top: number;
  nameSize: number;
  nameColor: string;
  panel: string;
  border: string;
  fill: string;
  highlight: string;
  ghost: string;
  ghostAlpha: number;
}

export interface EnemyPowerKindConfig {
  type?: EnemyPowerType;
  /** Multiplier on the enemy's runtime scale; 1 keeps the same pixel density. */
  scale?: number;
}

export interface EnemyPowerConfig {
  id: string;
  /** Seconds the charge pose plays; the 8 frames are spread evenly over it. */
  chargeTime?: number;
  /** Seconds the blast pose plays (fast). */
  blastTime?: number;
  /** Horizontal projectile speed, logical px/s. */
  projectileSpeed?: number;
  /** Looping projectile frame rate. */
  projectileFps?: number;
  /** Damage the projectile deals to the player. */
  damage?: number;
  /** Seconds between power starts. */
  cooldown?: number;
  /** Seconds after landing before the first use. */
  initialDelay?: number;
  /** Only fire when the player is at least this far away. */
  minRange?: number;
  /** Only fire when the player is at most this far away. */
  maxRange?: number;
  /** Seconds of standing still after the blast. */
  recovery?: number;
  /** Projectile hit area = opaque bbox x this. */
  hitboxScale?: number;
  /** Spawn point relative to the feet; null/absent picks the measured default. */
  spawnOffset?: { x?: number | null; y?: number | null };
  /** Per-kind type/scale overrides, so a wrong body/effect guess is a config edit. */
  kinds?: Partial<Record<EnemyPowerKind, EnemyPowerKindConfig>>;
}

export interface EnemyPhaseConfig {
  /** Fraction of max HP at or below which the phase starts (0.25 = 25%). */
  hpThreshold: number;
  /** `powering_up` plays at its fps but never for less than `minTime` seconds. */
  poweringUp?: { minTime?: number };
  /** How long the `unfazed` loop holds before normal behaviour resumes. */
  unfazed?: { hold?: number };
}

export interface EnemyHoverConfig {
  /** Pixels the body floats above the ground at rest. */
  height?: number;
  /** Peak-to-peak bob amplitude, px. */
  bob?: number;
  /** Seconds for one full bob cycle. */
  period?: number;
}

export interface EnemyConfigEntry {
  name?: string;
  /** Marks a boss: the screen-fixed boss bar tracks it. */
  boss?: boolean;
  /** Draws the name above the floating health bar; bosses default to off. */
  floatingName?: boolean;
  /** Levitation: floats the body, its hurtbox, bar and shadow above the ground. */
  hover?: EnemyHoverConfig;
  /** Pixels the sprite is pushed into the ground (default: top-level `footSink`). */
  footSink?: number;
  maxHp?: number;
  /** `stand` keeps the old statue behaviour; anything else (default `melee`) chases and attacks. */
  behavior?: string;
  /** Ground-run speed chasing the player, px/s. */
  moveSpeed?: number;
  /** Centre-to-centre distance at which it stops and swings. */
  attackRange?: number;
  /** Seconds between attack starts. */
  attackCooldown?: number;
  /** Fraction of the attack clip before the hit lands (0-1). */
  attackHit?: number;
  /** Damage dealt to the player per hit. */
  damage?: number;
  entrance?: 'leapIn' | 'riseUp';
  /** Direction the art itself faces. */
  facing?: 'left' | 'right';
  /** Extra multiplier on top of the measured body-height match. */
  scale?: number;
  /** Hand-edited box wins over the measured one. */
  hurtbox?: { x: number; y: number; w: number; h: number } | null;
  /** Boss powers; a new entry works without code changes. */
  powers?: EnemyPowerConfig[];
  /** One-time HP phase transition (art + timings live in config). */
  phases?: EnemyPhaseConfig[];
}

export interface EnemiesConfig {
  maxEnemies: number;
  spawnX: number;
  entrance: 'leapIn' | 'riseUp';
  bodyHeightScale: number;
  /** Default pixels of sprite pushed into the ground so the feet overlap it like the player. */
  footSink: number;
  healthBar: EnemyHealthBarConfig;
  bossBar: BossBarConfig;
  enemies: Record<string, EnemyConfigEntry>;
}

export interface EnemyFrameInfo {
  key: string;
  frame?: string;
  texW: number;
  texH: number;
  groundGap: number;
}

export interface EnemyActionRuntime {
  frames: EnemyFrameInfo[];
  fps: number;
  loop: boolean;
}

export interface EnemyPowerFrameRuntime {
  key: string;
  texW: number;
  texH: number;
  groundGap: number;
  bbox: { x: number; y: number; w: number; h: number };
}

export interface EnemyPowerClipRuntime {
  kind: EnemyPowerKind;
  type: EnemyPowerType;
  frames: EnemyPowerFrameRuntime[];
  /** Frames per second, derived from the config timings (impact follows skill 3). */
  fps: number;
  loop: boolean;
}

export interface EnemyPowerRuntime {
  id: string;
  config: EnemyPowerConfig;
  kinds: Partial<Record<EnemyPowerKind, EnemyPowerClipRuntime>>;
}

export interface EnemyRuntime {
  id: string;
  name: string;
  bodyH: number;
  hurtbox: { x: number; y: number; w: number; h: number };
  actions: Partial<Record<EnemyActionId, EnemyActionRuntime>>;
  /** Boss powers in config order; empty when the enemy has none. */
  powers: EnemyPowerRuntime[];
  /** Runtime scale: matches the measured body to the player's body height. */
  scale: number;
  config: EnemyConfigEntry;
}
