import skillsRaw from '../../config/skills.json';
import type { EnemyPowerConfig, EnemyPowerKind } from './types';

export const POWER_KIND_ORDER: EnemyPowerKind[] = ['charge', 'blast', 'projectile', 'impact'];

/** Fallback numbers; config/enemies.json always wins. */
export const POWER_DEFAULTS = {
  chargeTime: 1.5,
  blastTime: 0.15,
  projectileSpeed: 300,
  projectileFps: 12,
  damage: 18,
  cooldown: 6,
  initialDelay: 2,
  minRange: 220,
  maxRange: 700,
  recovery: 0.4,
  hitboxScale: 0.7,
};

/** The projectile spawns at 45% of the enemy body height, so a jump clears it. */
export const SPAWN_HEIGHT_RATIO = 0.45;

/**
 * ?bosspower — testing-only: Power 1 fires every 3 s regardless of range or
 * cooldown so the charge/blast/projectile can be inspected in motion.
 */
export const BOSS_POWER_INTERVAL = 3;
export const bossPowerTest =
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('bosspower');

interface SkillsFile {
  impactDuration?: number;
  impactSpeed?: number;
  skills?: { skill_3?: { visuals?: { impact?: { targetDuration?: number; impactSpeed?: number } } } };
}

const skills = skillsRaw as SkillsFile;
const skill3Impact = skills.skills?.skill_3?.visuals?.impact;

/**
 * Impact timing is read from skill 3 (config/skills.json), not hardcoded: the
 * same frames-over-targetDuration formula and speed multiplier the skill system
 * uses, so a boss impact reads exactly as fast as skill 3's.
 */
export function impactFps(count: number): number {
  const dur = Math.max(0.08, skill3Impact?.targetDuration ?? skills.impactDuration ?? 0.3);
  const speed = Math.max(0.25, (skill3Impact?.impactSpeed ?? 1) * (skills.impactSpeed ?? 1));
  return Math.min(60, Math.max(24, count / dur)) * speed;
}

/** Frames per second for one power clip, from the configured timings. */
export function powerFps(kind: EnemyPowerKind, count: number, cfg: EnemyPowerConfig): number {
  if (kind === 'charge') return count / Math.max(0.05, cfg.chargeTime ?? POWER_DEFAULTS.chargeTime);
  if (kind === 'blast') return count / Math.max(0.02, cfg.blastTime ?? POWER_DEFAULTS.blastTime);
  if (kind === 'projectile') return Math.max(1, cfg.projectileFps ?? POWER_DEFAULTS.projectileFps);
  return impactFps(count);
}

export interface ResolvedPower {
  chargeTime: number;
  blastTime: number;
  projectileSpeed: number;
  projectileFps: number;
  damage: number;
  cooldown: number;
  initialDelay: number;
  minRange: number;
  maxRange: number;
  recovery: number;
  hitboxScale: number;
  spawnOffset: { x: number | null; y: number | null };
}

export function resolvePower(cfg: EnemyPowerConfig): ResolvedPower {
  return {
    chargeTime: cfg.chargeTime ?? POWER_DEFAULTS.chargeTime,
    blastTime: cfg.blastTime ?? POWER_DEFAULTS.blastTime,
    projectileSpeed: cfg.projectileSpeed ?? POWER_DEFAULTS.projectileSpeed,
    projectileFps: cfg.projectileFps ?? POWER_DEFAULTS.projectileFps,
    damage: cfg.damage ?? POWER_DEFAULTS.damage,
    cooldown: cfg.cooldown ?? POWER_DEFAULTS.cooldown,
    initialDelay: cfg.initialDelay ?? POWER_DEFAULTS.initialDelay,
    minRange: cfg.minRange ?? POWER_DEFAULTS.minRange,
    maxRange: cfg.maxRange ?? POWER_DEFAULTS.maxRange,
    recovery: cfg.recovery ?? POWER_DEFAULTS.recovery,
    hitboxScale: cfg.hitboxScale ?? POWER_DEFAULTS.hitboxScale,
    spawnOffset: { x: cfg.spawnOffset?.x ?? null, y: cfg.spawnOffset?.y ?? null },
  };
}
