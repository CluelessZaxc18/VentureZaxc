export type EnemyActionId = 'idle' | 'run' | 'attack' | 'jump' | 'die';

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

export interface EnemyManifestEntry {
  id: string;
  name: string;
  folder: string;
  /** Median measured body height in texture pixels (before runtime scale). */
  bodyH: number;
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

export interface EnemyConfigEntry {
  name?: string;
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
}

export interface EnemiesConfig {
  maxEnemies: number;
  spawnX: number;
  entrance: 'leapIn' | 'riseUp';
  bodyHeightScale: number;
  healthBar: EnemyHealthBarConfig;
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

export interface EnemyRuntime {
  id: string;
  name: string;
  bodyH: number;
  hurtbox: { x: number; y: number; w: number; h: number };
  actions: Partial<Record<EnemyActionId, EnemyActionRuntime>>;
  /** Runtime scale: matches the measured body to the player's body height. */
  scale: number;
  config: EnemyConfigEntry;
}
