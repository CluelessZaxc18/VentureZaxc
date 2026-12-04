import type { ActionRuntime, BBox } from '../systems/assets';
import type { DamageableTarget } from '../combat/target';

export type SkillId = 'skill_1' | 'skill_2' | 'skill_3';

export interface SkillManifestFrame {
  src: string;
  source: string;
  frame: number;
  w: number;
  h: number;
  origW: number;
  origH: number;
  bbox: BBox;
  groundGap: number;
  anchorX?: number;
}

export interface SkillManifestGroup {
  count: number;
  resizeFactor: number;
  scale: number;
  medianBBox: [number, number];
  frames: SkillManifestFrame[];
}

export interface SkillManifestEntry {
  id: SkillId;
  number: number;
  cast: SkillManifestGroup;
  projectile: SkillManifestGroup;
  impact: SkillManifestGroup;
}

export interface SkillsManifest {
  version: number;
  generatedAt: string;
  charOnScreenH: number;
  targetProjectileH: number;
  targetImpactH: number;
  sharedCast: boolean;
  skills: SkillManifestEntry[];
  unmapped: { kind: string; source: string; reason: string }[];
  conflicts: { kind: string; source: string; reason: string }[];
}

export interface SkillDef {
  id: SkillId;
  name: string;
  button: string;
  castTime: number;
  cooldown: number;
  moveWhileCasting: number;
  cancelableByDash: boolean;
  speed: number;
  lifetime: number;
  pierce: number;
  hitInterval: number;
  hitboxScale: number;
  spawnOffset: { x: number; y: number };
  damage: number;
  /** Fraction of max mana spent when the cast completes. */
  manaCost: number;
  hitStop: number;
  screenShake: number;
  visuals: {
    cast: { fps: number };
    projectile: { fps: number; loopStart: number; loopEnd: number; scale: number; facing: 'right' | 'left' };
    impact: { targetDuration: number; impactSpeed: number; scale: number };
  };
}

export interface SkillsConfig {
  globalCooldown: number;
  inputBuffer: number;
  maxProjectiles: number;
  projectileScale: number;
  impactScale: number;
  impactDuration: number;
  impactSpeed: number;
  projectileFps: number;
  order: SkillId[];
  skills: Record<SkillId, SkillDef>;
}

export interface SkillTextureFrame {
  key: string;
  w: number;
  h: number;
  bbox: BBox;
}

export interface SkillRuntimeAssets {
  id: SkillId;
  number: number;
  castAction: ActionRuntime;
  projectileScale: number;
  projectileFrames: SkillTextureFrame[];
  impactScale: number;
  impactFrames: SkillTextureFrame[];
}

export type SkillBtnState = 'ready' | 'casting' | 'cooldown' | 'blocked';

/** What the skill system needs from the player's mana; `ManaPool` implements it. */
export interface ManaPoolLike {
  canSpend(baseFraction: number): boolean;
  spend(baseFraction: number): boolean;
}

export interface SkillHudSlot {
  id: SkillId;
  button: string;
  visible: boolean;
  state: SkillBtnState;
  cooldownLeft: number;
  cooldownTotal: number;
  castProgress: number;
}

// Skills hit the generic damageable-target interface, implemented by enemies.
export type SkillTarget = DamageableTarget;
