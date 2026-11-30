import { tuning } from '../config/tuning';
import { bus } from '../systems/bus';
import type { SkillId } from './types';

const STORAGE_KEY = 'vz.skills.unlocked.v1';

function loadUnlocked(): Set<SkillId> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((v): v is SkillId => typeof v === 'string') as SkillId[]);
  } catch {
    return new Set();
  }
}

const unlocked = loadUnlocked();

function persist(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...unlocked]));
  } catch {
    /* storage blocked */
  }
}

export function isUnlocked(id: SkillId): boolean {
  return unlocked.has(id);
}

export function canUseSkill(id: SkillId): boolean {
  return tuning.skillsEnabled && (tuning.unlockAllForTesting || unlocked.has(id));
}

export function unlockSkill(id: SkillId): void {
  const added = !unlocked.has(id);
  unlocked.add(id);
  persist();
  if (added) bus.emit('skill:unlock', id);
  bus.emit('skills:hud');
}

export function lockSkill(id: SkillId): void {
  if (!unlocked.delete(id)) return;
  persist();
  bus.emit('skills:hud');
}
