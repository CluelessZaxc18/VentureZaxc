import rawConfig from '../../config/enemies.json';
import type { BossBarConfig, EnemiesConfig } from './types';

const DEFAULT_HEALTH_BAR = {
  width: 54,
  height: 7,
  offsetY: 14,
  panel: '#0a141d',
  border: '#c8a052',
  fill: '#b8324a',
  highlight: '#e8627a',
  ghost: '#e2d2aa',
  ghostAlpha: 0.55,
  nameColor: '#f0e2bd',
  nameSize: 9,
};

const DEFAULT_BOSS_BAR: BossBarConfig = {
  width: 420,
  height: 10,
  top: 16,
  nameSize: 13,
  nameColor: '#f0e2bd',
  panel: '#0a141d',
  border: '#c8a052',
  fill: '#b8324a',
  highlight: '#e8627a',
  ghost: '#e2d2aa',
  ghostAlpha: 0.55,
};

const DEFAULTS: EnemiesConfig = {
  maxEnemies: 5,
  spawnX: 0.85,
  entrance: 'leapIn',
  bodyHeightScale: 1.1,
  footSink: 6,
  healthBar: DEFAULT_HEALTH_BAR,
  bossBar: DEFAULT_BOSS_BAR,
  enemies: {},
};

const raw = rawConfig as unknown as Partial<EnemiesConfig>;

// config/enemies.json is the only source of truth; nothing is persisted.
export const enemiesConfig: EnemiesConfig = {
  ...DEFAULTS,
  ...raw,
  healthBar: { ...DEFAULT_HEALTH_BAR, ...(raw.healthBar ?? {}) },
  bossBar: { ...DEFAULT_BOSS_BAR, ...(raw.bossBar ?? {}) },
  enemies: raw.enemies ?? {},
};
