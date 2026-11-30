import type Phaser from 'phaser';
import type { ActionRuntime, FrameInfo } from '../systems/assets';
import type { SkillId, SkillRuntimeAssets, SkillTextureFrame, SkillsManifest } from './types';

declare global {
  interface Window {
    __VZ_SKILLS_MANIFEST__?: SkillsManifest;
  }
}

export async function loadSkillsManifest(): Promise<SkillsManifest | null> {
  if (window.__VZ_SKILLS_MANIFEST__) return window.__VZ_SKILLS_MANIFEST__;
  try {
    const res = await fetch('assets/skills_manifest.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    return (await res.json()) as SkillsManifest;
  } catch {
    return null;
  }
}

export function skillFrameKey(skillId: string, kind: 'cast' | 'projectile' | 'impact', idx: number): string {
  return `sk:${skillId}:${kind}:${idx}`;
}

export function allSkillFiles(m: SkillsManifest): { key: string; url: string }[] {
  const out: { key: string; url: string }[] = [];
  for (const s of m.skills) {
    for (const kind of ['cast', 'projectile', 'impact'] as const) {
      s[kind].frames.forEach((f, i) => {
        if (f.src) out.push({ key: skillFrameKey(s.id, kind, i), url: f.src });
      });
    }
  }
  return out;
}

export function buildSkillAssets(scene: Phaser.Scene, m: SkillsManifest): Map<SkillId, SkillRuntimeAssets> {
  const map = new Map<SkillId, SkillRuntimeAssets>();
  for (const s of m.skills) {
    const castFrames: FrameInfo[] = [];
    s.cast.frames.forEach((f, i) => {
      const key = skillFrameKey(s.id, 'cast', i);
      if (!scene.textures.exists(key)) return;
      castFrames.push({
        key,
        texW: f.w,
        texH: f.h,
        bbox: f.bbox,
        groundGap: f.groundGap,
        anchorX: f.anchorX,
      });
    });

    const castBottoms = castFrames.map((f) => f.groundGap).sort((a, b) => a - b);
    const refBottom = castBottoms.length ? castBottoms[Math.floor(castBottoms.length / 2)] : 0;

    const castAction: ActionRuntime = {
      id: `${s.id}_cast`,
      label: `Skill ${s.number} Cast`,
      weapon: null,
      action: 'cast',
      source: 'frames',
      files: s.cast.frames.map((f) => ({ src: f.src, w: f.w, h: f.h, anchorBottom: f.groundGap, anchorX: f.anchorX })),
      frameSize: [s.cast.frames[0]?.w ?? 384, s.cast.frames[0]?.h ?? 512],
      columns: castFrames.length,
      rows: 1,
      frameCount: castFrames.length,
      fps: 18,
      loop: false,
      needsConfirmation: false,
      align: 'action',
      facing: 'right',
      scale: s.cast.scale || 0.63,
      offsetX: 0,
      offsetY: 0,
      frames: castFrames,
      refBottom,
    };

    const toTexFrames = (kind: 'projectile' | 'impact'): SkillTextureFrame[] => {
      const list: SkillTextureFrame[] = [];
      s[kind].frames.forEach((f, i) => {
        const key = skillFrameKey(s.id, kind, i);
        if (!scene.textures.exists(key)) return;
        list.push({ key, w: f.w, h: f.h, bbox: f.bbox });
      });
      return list;
    };

    map.set(s.id, {
      id: s.id,
      number: s.number,
      castAction,
      projectileScale: s.projectile.scale || 1,
      projectileFrames: toTexFrames('projectile'),
      impactScale: s.impact.scale || 1,
      impactFrames: toTexFrames('impact'),
    });
  }
  return map;
}
