import rawSkillsJson from '../../config/skills.json';
import { bus } from '../systems/bus';
import type { SkillDef, SkillId, SkillsConfig } from './types';

const STORAGE_KEY = 'vz.skills.cfg.v1';

function cloneDefaults(): SkillsConfig {
  return JSON.parse(JSON.stringify(rawSkillsJson)) as SkillsConfig;
}

function mergeSkill(base: SkillDef, patch?: Partial<SkillDef>): SkillDef {
  if (!patch) return base;
  return {
    ...base,
    ...patch,
    spawnOffset: { ...base.spawnOffset, ...(patch.spawnOffset ?? {}) },
    visuals: {
      cast: { ...base.visuals.cast, ...(patch.visuals?.cast ?? {}) },
      projectile: { ...base.visuals.projectile, ...(patch.visuals?.projectile ?? {}) },
      impact: { ...base.visuals.impact, ...(patch.visuals?.impact ?? {}) },
    },
  };
}

function load(): SkillsConfig {
  const def = cloneDefaults();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const p = JSON.parse(raw) as Partial<SkillsConfig>;
    for (const id of def.order) {
      def.skills[id] = mergeSkill(def.skills[id], p.skills?.[id]);
    }
    return {
      ...def,
      globalCooldown: p.globalCooldown ?? def.globalCooldown,
      inputBuffer: p.inputBuffer ?? def.inputBuffer,
      maxProjectiles: p.maxProjectiles ?? def.maxProjectiles,
      projectileScale: p.projectileScale ?? def.projectileScale,
      impactScale: p.impactScale ?? def.impactScale,
      impactDuration: p.impactDuration ?? def.impactDuration,
      impactSpeed: p.impactSpeed ?? def.impactSpeed,
      projectileFps: p.projectileFps ?? def.projectileFps,
      skills: def.skills,
    };
  } catch {
    return def;
  }
}

export const skillsConfig: SkillsConfig = load();

export function saveSkillsConfig(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(skillsConfig));
  } catch {
    /* storage blocked */
  }
  bus.emit('skills:config');
}

export function resetSkillsConfig(): void {
  const def = cloneDefaults();
  Object.assign(skillsConfig, def);
  saveSkillsConfig();
}

export function exportSkillsJson(): string {
  return JSON.stringify(skillsConfig, null, 2);
}

export function getSkillDef(id: SkillId): SkillDef {
  return skillsConfig.skills[id];
}
