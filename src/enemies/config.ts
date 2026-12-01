import rawConfig from '../../config/enemies.json';
import type { EnemiesConfig } from './types';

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

const DEFAULTS: EnemiesConfig = {
  maxEnemies: 5,
  spawnX: 0.85,
  entrance: 'leapIn',
  bodyHeightScale: 1.1,
  healthBar: DEFAULT_HEALTH_BAR,
  enemies: {},
};

const raw = rawConfig as unknown as Partial<EnemiesConfig>;

// config/enemies.json is the only source of truth; nothing is persisted.
export const enemiesConfig: EnemiesConfig = {
  ...DEFAULTS,
  ...raw,
  healthBar: { ...DEFAULT_HEALTH_BAR, ...(raw.healthBar ?? {}) },
  enemies: raw.enemies ?? {},
};
